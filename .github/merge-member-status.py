"""Merge an eligible status-only PR using the trusted base checkout."""
import base64
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import re
import subprocess
from urllib.parse import urlencode

KINDS = {"study", "writing", "project", "travel"}
STATUS_BRANCH_PREFIX = "codex/member-status/"


def api(path, payload=None):
    command = ["gh", "api", path]
    if payload is not None:
        command += ["--method", "PUT", "--input", "-"]
    result = subprocess.run(
        command, input=json.dumps(payload) if payload is not None else None,
        text=True, check=True, capture_output=True,
    )
    return json.loads(result.stdout)


def validate(raw, now, project_ids=()):
    data = json.loads(raw)
    if not isinstance(data, dict) or set(data) != {"activities"}:
        raise ValueError("Expected an activities object.")
    activities = data["activities"]
    if not isinstance(activities, list) or len(activities) > len(KINDS):
        raise ValueError("Invalid activity list.")
    seen = set()
    for item in activities:
        if not isinstance(item, dict) or set(item) not in ({"kind", "expiresAt"}, {"kind", "expiresAt", "projectId"}):
            raise ValueError("Expected kind, expiresAt and an optional projectId.")
        kind, expires = item["kind"], item["expiresAt"]
        if not isinstance(kind, str) or kind not in KINDS or kind in seen:
            raise ValueError("Unknown or duplicate activity.")
        if "projectId" in item and (kind != "project" or not isinstance(item["projectId"], str) or item["projectId"] not in project_ids):
            raise ValueError("projectId must refer to a registered project and may only be used with project activities.")
        if not isinstance(expires, str) or not re.fullmatch(
            r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z", expires
        ):
            raise ValueError("Use a UTC timestamp ending in Z.")
        if datetime.fromisoformat(expires) > now + timedelta(days=30):
            raise ValueError("Activity expires more than 30 days from now.")
        seen.add(kind)


def delete_status_branch(pr, repo):
    head = pr["head"]
    head_repo = head.get("repo")
    branch = head["ref"]
    if not head_repo or head_repo["full_name"].lower() != repo.lower():
        return
    if not branch.startswith(STATUS_BRANCH_PREFIX):
        return

    ref = f"refs/heads/{branch}"
    # The lease checks the ref during the push, including concurrent updates.
    result = subprocess.run([
        "git", "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential",
        "push", f"--force-with-lease={ref}:{head['sha']}", "origin", f":{ref}",
    ], text=True, capture_output=True)
    if result.returncode:
        print("::warning::Status branch cleanup did not complete.", flush=True)


def main():
    event = json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    run = event["workflow_run"]
    repo = os.environ["GITHUB_REPOSITORY"]
    root = f"repos/{repo}"
    head_repo = run.get("head_repository")
    if not head_repo:
        return
    query = {
        "base": "main",
        "head": f"{head_repo['owner']['login']}:{run['head_branch']}",
        "state": "open",
    }
    candidates = api(f"{root}/pulls?{urlencode(query)}")
    matches = [
        pr for pr in candidates
        if not pr["draft"] and pr["head"]["sha"] == run["head_sha"]
        and pr["head"]["repo"] and pr["head"]["repo"]["id"] == head_repo["id"]
    ]
    if len(matches) != 1:
        return
    pr = api(f"{root}/pulls/{matches[0]['number']}")
    if pr["head"]["sha"] != run["head_sha"] or pr["base"]["sha"] != os.environ["GITHUB_SHA"]:
        raise ValueError("PR or base changed before validation.")
    roster = json.loads(Path("site/member-status/roster.json").read_text())
    member = roster.get(str(pr["user"]["id"]))
    if pr["changed_files"] != 1:
        print("Only single-file status PRs are eligible.")
        return
    endpoint = f"{root}/pulls/{pr['number']}"
    head = pr["head"]["sha"]
    base = pr["base"]["sha"]
    files = api(f"{root}/compare/{base}...{head}?per_page=1")["files"]
    if not any(f["filename"].startswith("site/member-status/") for f in files):
        return
    if not member or not re.fullmatch(r"[a-z0-9-]+", member["role"]):
        raise ValueError("PR author is not enrolled for status updates.")
    expected = f"site/member-status/{member['role']}.json"
    if len(files) != 1 or files[0]["filename"] != expected or files[0]["status"] not in {"added", "modified"}:
        raise ValueError("PR must only add or update the author's status file.")
    permission = api(f"{root}/collaborators/{pr['user']['login']}/permission")
    if permission["permission"] not in {"write", "maintain", "admin"}:
        raise ValueError("PR author must have repository write access.")
    commit = api(f"{root}/git/commits/{head}")
    tree = api(f"{root}/git/trees/{commit['tree']['sha']}?recursive=1")
    entries = [entry for entry in tree["tree"] if entry["path"] == expected]
    if tree["truncated"] or len(entries) != 1 or entries[0]["mode"] != "100644":
        raise ValueError("Status must be a regular data file.")
    blob = api(f"{root}/git/blobs/{entries[0]['sha']}")
    if blob["size"] > 4096 or blob["encoding"] != "base64":
        raise ValueError("Invalid status blob.")
    catalog = json.loads(Path("site/town-catalog.json").read_text(encoding="utf-8"))
    validate(base64.b64decode(blob["content"]), datetime.now(timezone.utc), {record["id"] for record in catalog["projects"]})

    # Reject metadata from a different head and detect changes since validation.
    current = api(endpoint)
    if current["head"]["sha"] != pr["head"]["sha"] or current["base"]["sha"] != pr["base"]["sha"]:
        raise ValueError("PR or base changed during validation. Rerun against the current PR.")
    if current["draft"] or current["base"]["ref"] != "main" or current["changed_files"] != 1:
        raise ValueError("PR is no longer eligible.")
    result = api(f"{endpoint}/merge", {"sha": pr["head"]["sha"], "merge_method": "squash"})
    if not result["merged"]:
        raise ValueError("GitHub did not merge the PR.")
    # Pushes made with GITHUB_TOKEN do not trigger the Pages push workflow.
    try:
        subprocess.run(["gh", "workflow", "run", "pages.yml", "--ref", "main"], check=True)
    finally:
        delete_status_branch(current, repo)


if __name__ == "__main__":
    try:
        main()
    except subprocess.CalledProcessError as error:
        raise SystemExit(error.stderr or str(error)) from None
