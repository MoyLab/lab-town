"""Shared public character-intent schema and deterministic command interpreter."""
from copy import deepcopy
from datetime import datetime, timedelta, timezone
import json
import math
import re

KINDS = frozenset({"study", "writing", "project", "travel"})
BEHAVIORS = frozenset({"stay", "roam"})
STATUS_LIMIT = 4096
ID = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
UTC_TIME = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z")
COMMAND_FIELDS = {
    "set_activity": ({"action", "kind", "expiresAt"}, {"projectId"}),
    "clear_activity": ({"action"}, {"kind"}),
    "move_to": ({"action", "destinationId", "expiresAt"}, {"behavior"}),
    "set_behavior": ({"action", "behavior"}, set()),
    "return_home": ({"action", "expiresAt"}, {"behavior"}),
    "cancel": ({"action"}, set()),
}


class CharacterDataError(ValueError):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


def require(condition, message, code="invalid_data"):
    if not condition:
        raise CharacterDataError(code, message)


def read_json(raw):
    def pairs(items):
        result = {}
        for key, value in items:
            require(key not in result, "Duplicate JSON object key: " + key)
            result[key] = value
        return result
    def constant(value):
        raise CharacterDataError("invalid_data", "Non-finite JSON value: " + value)
    return json.loads(raw, object_pairs_hook=pairs, parse_constant=constant)


def timestamp(value, now, *, max_days=30):
    require(isinstance(value, str) and UTC_TIME.fullmatch(value), "Use a UTC timestamp with second precision ending in Z.")
    try:
        result = datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    except ValueError:
        raise CharacterDataError("invalid_data", "Invalid UTC calendar timestamp.") from None
    require(result <= now + timedelta(days=max_days), f"Expiry exceeds {max_days} days from now.")
    return result


def validate_status(raw, now, project_ids=()):
    """Historical expired values and well-formed removed destinations remain legal.

    New movement commands resolve current destinations separately. This allows a
    catalog project to be withdrawn without rewriting every member's old intent.
    """
    if isinstance(raw, (str, bytes, bytearray)):
        size = len(raw.encode("utf-8") if isinstance(raw, str) else raw)
        require(size <= STATUS_LIMIT, "Status exceeds 4096 bytes.")
        value = read_json(raw)
    else:
        value = deepcopy(raw)
        require(len(json.dumps(value, ensure_ascii=False).encode("utf-8")) <= STATUS_LIMIT, "Status exceeds 4096 bytes.")
    require(isinstance(value, dict) and set(value) in ({"activities"}, {"activities", "presence"}), "Expected activities and optional presence only.")
    activities = value["activities"]
    require(isinstance(activities, list) and len(activities) <= len(KINDS), "Invalid activity list.")
    seen = set()
    for activity in activities:
        require(isinstance(activity, dict) and set(activity) in ({"kind", "expiresAt"}, {"kind", "expiresAt", "projectId"}), "Expected kind, expiresAt and optional projectId.")
        kind = activity["kind"]
        require(isinstance(kind, str) and kind in KINDS and kind not in seen, "Unknown or duplicate activity.")
        timestamp(activity["expiresAt"], now)
        if "projectId" in activity:
            require(kind == "project" and isinstance(activity["projectId"], str) and activity["projectId"] in project_ids, "projectId must refer to a registered project and only be used with project activities.")
        seen.add(kind)
    if "presence" in value:
        presence = value["presence"]
        require(isinstance(presence, dict) and set(presence) == {"destinationId", "behavior", "expiresAt"}, "Expected destinationId, behavior and expiresAt in presence.")
        require(isinstance(presence["destinationId"], str) and ID.fullmatch(presence["destinationId"]), "Invalid destination ID.")
        require(isinstance(presence["behavior"], str) and presence["behavior"] in BEHAVIORS, "Behavior must be stay or roam.")
        timestamp(presence["expiresAt"], now)
    return value


def serialize_status(value):
    """Check the exact representation the CLI will write, including whitespace."""
    payload = json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n"
    require(len(payload.encode("utf-8")) <= STATUS_LIMIT, "Status exceeds 4096 bytes after serialization.")
    return payload


def finite_number(value):
    if type(value) not in (int, float):
        return False
    try:
        return math.isfinite(value)
    except OverflowError:
        return False


def validate_route(route):
    require(isinstance(route, list) and len(route) > 0, "Destination routes must be nonempty arrays.")
    for point in route:
        require(isinstance(point, list) and len(point) in (2, 4), "Route points need x, y and optional action, hold.")
        require(finite_number(point[0]) and finite_number(point[1]), "Route coordinates must be finite numbers.")
        if len(point) == 4:
            require(point[2] is None or isinstance(point[2], str), "Route action must be null or a string.")
            require(finite_number(point[3]) and point[3] >= 0, "Route hold must be a nonnegative finite number.")


def active_status(value, now):
    result = {"activities": [deepcopy(item) for item in value["activities"] if timestamp(item["expiresAt"], now) > now]}
    if "presence" in value and timestamp(value["presence"]["expiresAt"], now) > now:
        result["presence"] = deepcopy(value["presence"])
    return result


def validate_roster(roster):
    require(isinstance(roster, dict), "Roster must be keyed by GitHub numeric ID.")
    roles = set()
    for github_id, member in roster.items():
        require(isinstance(github_id, str) and re.fullmatch(r"[1-9][0-9]{0,18}", github_id), "Invalid GitHub numeric ID.")
        require(isinstance(member, dict) and isinstance(member.get("role"), str) and ID.fullmatch(member["role"]), "Invalid role binding.")
        require(len(member["role"]) <= 80 and (not member["role"].startswith("member-")
                or member["role"] == "member-" + github_id), "Mismatched role binding.")
        require(member["role"] not in roles, "A role may only be bound to one account.")
        roles.add(member["role"])


def load_site_context(site):
    from town_catalog import validate_catalog
    roster = read_json((site / "member-status/roster.json").read_text(encoding="utf-8"))
    validate_roster(roster)
    catalog = validate_catalog((site / "town-catalog.json").read_text(encoding="utf-8"))
    registry = read_json((site / "character-destinations.json").read_text(encoding="utf-8"))
    require(isinstance(registry, dict) and set(registry) == {"version", "destinations"} and type(registry["version"]) is int and registry["version"] == 1, "Unsupported destination registry.")
    require(isinstance(registry["destinations"], list), "Destinations must be an array.")
    destinations, ids = [], set()
    for entry in registry["destinations"]:
        require(isinstance(entry, dict) and isinstance(entry.get("id"), str) and ID.fullmatch(entry["id"]), "Invalid destination ID.")
        require(entry["id"] not in ids, "Duplicate destination ID.")
        require(isinstance(entry.get("label"), str) and entry["label"].strip(), "Destination label is required.")
        validate_route(entry.get("approach"))
        validate_route(entry.get("roamRoute"))
        ids.add(entry["id"])
        destinations.append({"id": entry["id"], "label": entry["label"], "source": "fixed"})
    for project in catalog["projects"]:
        if project["visible"] and re.fullmatch(r"C(?:0[1-9]|10)", project["plotId"]):
            destination_id = "project-" + project["id"]
            require(destination_id not in ids, "Project destination collides with a fixed destination.")
            ids.add(destination_id)
            destinations.append({"id": destination_id, "label": project["name"], "source": "project", "projectId": project["id"]})
    return {"roster": roster, "catalog": catalog, "project_ids": {entry["id"] for entry in catalog["projects"]}, "destinations": destinations}


def member_path(site, role):
    require(isinstance(role, str) and ID.fullmatch(role), "Invalid role.")
    path = site / "member-status" / (role + ".json")
    require(not path.is_symlink(), "Status must be a regular data file.")
    require(path.parent.resolve().is_relative_to(site.resolve()), "Status directory must remain inside the site.")
    require(not path.exists() or path.is_file(), "Status must be a regular data file.")
    return path


def read_status(site, role, now, project_ids=()):
    path = member_path(site, role)
    return validate_status(path.read_bytes(), now, project_ids) if path.exists() else {"activities": []}


def validate_site(site, now=None):
    now = now or datetime.now(timezone.utc)
    context = load_site_context(site)
    for member in context["roster"].values():
        read_status(site, member["role"], now, context["project_ids"])
    return context


def apply_commands(before, commands, now, project_ids, destination_ids):
    require(isinstance(commands, list) and len(commands) > 0, "Commands must be a nonempty JSON array.", "invalid_command")
    after = active_status(validate_status(before, now, project_ids), now)
    for command in commands:
        require(isinstance(command, dict), "Each command must be an object.", "invalid_command")
        action = command.get("action")
        require(isinstance(action, str) and action in COMMAND_FIELDS, "Unknown action.", "invalid_command")
        required, optional = COMMAND_FIELDS[action]
        require(required <= set(command) <= required | optional, "Missing or unknown fields for " + action + ".", "invalid_command")
        if "expiresAt" in command:
            require(timestamp(command["expiresAt"], now) > now, "New commands need a future expiry.", "invalid_command")
        if "behavior" in command:
            require(isinstance(command["behavior"], str) and command["behavior"] in BEHAVIORS, "Behavior must be stay or roam.", "invalid_command")
        if "kind" in command:
            require(isinstance(command["kind"], str) and command["kind"] in KINDS, "Unknown activity kind.", "invalid_command")
        if action == "set_activity":
            entry = {key: command[key] for key in ("kind", "expiresAt", "projectId") if key in command}
            after["activities"] = [item for item in after["activities"] if item["kind"] != command["kind"]] + [entry]
        elif action == "clear_activity":
            after["activities"] = [item for item in after["activities"] if "kind" in command and item["kind"] != command["kind"]]
        elif action in {"move_to", "return_home"}:
            destination = "town-square" if action == "return_home" else command["destinationId"]
            require(isinstance(destination, str) and destination in destination_ids, "Destination is not currently available.", "destination_unavailable")
            after["presence"] = {"destinationId": destination, "behavior": command.get("behavior", "stay"), "expiresAt": command["expiresAt"]}
        elif action == "set_behavior":
            require("presence" in after, "set_behavior requires an active presence.", "presence_required")
            after["presence"]["behavior"] = command["behavior"]
        elif action == "cancel":
            after.pop("presence", None)
        validate_status(after, now, project_ids)
    serialize_status(after)
    return after
