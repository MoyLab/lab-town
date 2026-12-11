#!/usr/bin/env python3
"""Prepare or write one member's public intent; never publish or claim arrival."""
import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import sys
import tempfile

REPOSITORY = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPOSITORY / ".github"))
from character_data import (BEHAVIORS, COMMAND_FIELDS, KINDS, CharacterDataError,
                            active_status, apply_commands, load_site_context,
                            member_path, read_json, read_status, require, serialize_status)


class Parser(argparse.ArgumentParser):
    def error(self, message):
        raise CharacterDataError("invalid_arguments", message)


def arguments(argv=None):
    parser = Parser(description=__doc__)
    parser.add_argument("--root", type=Path, default=REPOSITORY, help="Repository to inspect or update.")
    sub = parser.add_subparsers(dest="operation", required=True)
    for name in ("capabilities", "destinations", "inspect", "plan", "apply"):
        child = sub.add_parser(name)
        child.add_argument("--root", type=Path, default=argparse.SUPPRESS)
        if name == "inspect":
            identity = child.add_mutually_exclusive_group(required=True)
            identity.add_argument("--role")
            identity.add_argument("--github-id")
        if name in {"plan", "apply"}:
            child.add_argument("--github-id", required=True)
            source = child.add_mutually_exclusive_group(required=True)
            source.add_argument("--commands", help="JSON array of commands.")
            source.add_argument("--commands-file", type=Path)
    return parser.parse_args(argv)


def atomic_write(path, value):
    # The caller has validated the complete batch and resolved the bound role.
    payload = serialize_status(value)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, prefix="." + path.name + ".", delete=False) as stream:
            temporary = Path(stream.name)
            stream.write(payload)
            stream.flush()
            os.fsync(stream.fileno())
        os.chmod(temporary, 0o644)
        os.replace(temporary, path)
    finally:
        if temporary is not None and temporary.exists():
            temporary.unlink()


def run(args):
    now = datetime.now(timezone.utc)
    site = args.root.resolve() / "site"
    if args.operation == "capabilities":
        return {"ok": True, "status": "discovered", "version": 1,
                "commands": [{"action": action, "required": sorted(required - {"action"}), "optional": sorted(optional)} for action, (required, optional) in COMMAND_FIELDS.items()],
                "activityKinds": sorted(KINDS), "behaviors": sorted(BEHAVIORS),
                "resultScope": "local-public-intent", "publishes": False}
    context = load_site_context(site)
    if args.operation == "destinations":
        return {"ok": True, "status": "discovered", "destinations": context["destinations"]}
    github_id = getattr(args, "github_id", None)
    if github_id is not None:
        require(github_id in context["roster"], "GitHub account is not registered in this repository.", "member_not_found")
        member = context["roster"][github_id]
    else:
        matches = [(identity, entry) for identity, entry in context["roster"].items() if entry["role"] == args.role]
        require(len(matches) == 1, "Role is not registered in this repository.", "member_not_found")
        github_id, member = matches[0]
    role = member["role"]
    path = member_path(site, role)
    before = read_status(site, role, now, context["project_ids"])
    if args.operation == "inspect":
        return {"ok": True, "status": "inspected", "githubId": github_id, "role": role,
                "configured": before, "active": active_status(before, now),
                "resultScope": "configured-intent-not-live-position"}
    raw = args.commands if args.commands is not None else args.commands_file.read_text(encoding="utf-8")
    commands = read_json(raw)
    after = apply_commands(before, commands, now, context["project_ids"], {entry["id"] for entry in context["destinations"]})
    if args.operation == "apply":
        atomic_write(path, after)
    return {"ok": True, "status": "written" if args.operation == "apply" else "planned", "githubId": github_id,
            "role": role, "path": "site/member-status/" + role + ".json", "before": before, "after": after,
            "changed": before != after, "resultScope": "local-public-intent", "publishes": False}


def main(argv=None):
    try:
        result = run(arguments(argv))
    except (ValueError, OSError, UnicodeError) as error:
        print(json.dumps({"ok": False, "status": "error", "error": {"code": getattr(error, "code", "invalid_data"), "message": str(error)}}, ensure_ascii=False))
        return 1
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
