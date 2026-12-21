"""Verify a single signed, renderer-neutral snapshot. No Core access or secrets."""
from datetime import datetime, timezone
import json
from hashlib import sha256
import re
import subprocess
import unicodedata

from avatar_release import checked_avatar
from character_data import read_json, require, timestamp

# Pinned in repository settings, never read from a PR's snapshot or its keys.
VERIFY = """
const crypto = require('node:crypto');
const [key,signature] = process.argv.slice(1);
const pub = crypto.createPublicKey({key:Buffer.from(key,'base64'),type:'spki',format:'der'});
const body = require('node:fs').readFileSync(0);
if (pub.asymmetricKeyType !== 'ed25519' ||
    !crypto.verify(null,body,pub,Buffer.from(signature,'base64'))) process.exit(1);
"""
LINK = re.compile(r"https://(?:doi\.org/10\.[0-9]{4,9}/[A-Za-z0-9_./():-]+"
                  r"|arxiv\.org/abs/[0-9]{4}\.[0-9]{4,5}(?:v[0-9]+)?"
                  r"|patents\.google\.com/patent/[A-Z]{2}[A-Z0-9]+(?:/[a-z]{2})?)")
# Navigation links only. Neither the service nor the build fetches these URLs.
_TOOL_URL = re.compile(r"https://([a-z0-9.-]{3,253})(/[A-Za-z0-9._~/-]*)?")
_HOST_LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
_RESERVED = {"internal", "local", "localhost", "lan", "test", "example", "invalid",
             "home", "corp", "onion", "arpa", "private", "intranet", "localdomain"}


def tool_url(value):
    if not isinstance(value, str) or len(value) > 300:
        return False
    match = _TOOL_URL.fullmatch(value)
    if not match or PRIVATE.search(value[8:]):
        return False
    host, path = match.groups()
    labels = host.split(".")
    return (len(labels) >= 2 and re.fullmatch("[a-z]{2,63}", labels[-1]) is not None
            and not _RESERVED.intersection(labels)
            and all(_HOST_LABEL.fullmatch(label) and not label.startswith("xn--") for label in labels)
            and "//" not in (path or "") and not {".", ".."}.intersection((path or "").split("/")))


PRIVATE = re.compile(
    r"@|://|[\\<>]|(?:\d{1,3}\.){3}\d{1,3}|\b(?:localhost|[\w.-]+\.(?:local|internal|test))\b"
    r"|(?:myl_|github_pat_|gh[pousr]_|sk-|bearer\s+)[\w-]{8,}|PRIVATE KEY|PRIVATE_CANARY"
    r"|(?:password|token|secret|密码|密钥)\s*[:=：]", re.I,
)
DISTRICTS = {"papers": "sakura-library", "patents": "invention-workshop", "projects": "mountain-hall",
             "resources": "greenhouse", "tools": "starport", "travel": "lighthouse"}


def exact(obj, *names):
    require(isinstance(obj, dict) and set(obj) == set(names), "Unexpected public fields")


def check_signature(raw, key):
    envelope = read_json(raw)
    exact(envelope, "data", "signature")
    sig, data = envelope["signature"], envelope["data"]
    require(isinstance(key, str) and re.fullmatch(r"[a-zA-Z0-9+/]{59}=", key)
            and isinstance(sig, str) and re.fullmatch(r"[a-zA-Z0-9+/]{86}==", sig), "Missing/invalid release key or signature")
    encoded = json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    result = subprocess.run(["node", "-e", VERIFY, key, sig], timeout=10, capture_output=True,
                            input=("MoyLab/lab-town/public-v2\n" + encoded + "\n").encode())
    require(result.returncode == 0, "Invalid publisher signature")
    return data


def public_feed(release, key, context, *, metadata=None, images=None):
    feed = {"version": 2, "members": [], "entries": [], "characters": []}
    if release is None:
        require(not key, "Once a key is configured, even an empty release must be signed")
        return feed
    require(not release.is_symlink() and release.is_file() and release.stat().st_size <= 1024 * 1024,
            "Invalid release file")
    data = check_signature(release.read_bytes(), key)
    if metadata is not None:
        metadata["sourceSha256"] = sha256(encode(data)).hexdigest()
    exact(data, "version", "members", "entries", "characters")
    require(type(data["version"]) is int and data["version"] == 2 and isinstance(data["members"], list) and isinstance(data["entries"], list)
            and isinstance(data["characters"], list), "Unsupported public protocol")
    now = datetime.now(timezone.utc)
    seen = set()
    numbers, urls = set(), set()
    for row in data["entries"]:
        is_tool = isinstance(row, dict) and row.get("kind") == "tool"
        exact(row, "id", "title", "kind", "url", "expiresAt", *(("number",) if is_tool else ()))
        title, url = row["title"], row["url"]
        require(isinstance(row["id"], str) and re.fullmatch("[a-f0-9]{32}", row["id"]) and row["id"] not in seen,
                "Invalid or repeated public identifier")
        seen.add(row["id"])
        require(row["kind"] in ("project", "paper", "patent", "resource", "tool"), "Unknown publication type")
        require(isinstance(title, str) and title.strip() == title and 0 < len(title) <= 160
                and not PRIVATE.search(unicodedata.normalize("NFKC", title))
                and all(not unicodedata.category(c).startswith("C") for c in title), "Invalid public title")
        if is_tool:
            number = row["number"]
            require(type(number) is int and 1 <= number <= 999 and number not in numbers
                    and len(title) <= 60 and tool_url(url) and url not in urls, "Invalid or duplicate tool")
            numbers.add(number)
            urls.add(url)
        else:
            require(isinstance(url, str) and len(url) <= 300 and LINK.fullmatch(url)
                    and ".." not in url and "//" not in url[8:], "Invalid public link")
        if timestamp(row["expiresAt"], now, max_days=365 if is_tool else 30) > now:
            feed["entries"].append(row)

    members = set()
    for row in data["members"]:
        required = {"id", "name", "memberType"}
        require(isinstance(row, dict) and set(row) in (required, required | {"avatar"}), "Unexpected member fields")
        ident, name = row["id"], row["name"]
        require(isinstance(ident, str) and re.fullmatch(r"member-[1-9][0-9]{0,18}", ident)
                and ident not in members and row["memberType"] in ("student", "teacher")
                and isinstance(name, str) and name.strip() == name and 0 < len(name) <= 32
                and not PRIVATE.search(unicodedata.normalize("NFKC", name))
                and all(not unicodedata.category(c).startswith("C") for c in name), "Invalid member profile")
        members.add(ident)
        if "avatar" in row:
            summary, image = checked_avatar(row["avatar"])
            if image and images is not None:
                images[ident[7:]] = image
            row = {**row, "avatar": summary}
        feed["members"].append(row)
    fixed = {place["id"] for place in context["destinations"] if place["source"] == "fixed"}
    for row in data["characters"]:
        exact(row, "id", "activity", "presence")
        role = row["id"]
        require(isinstance(role, str) and role in members
                and role not in seen, "Unregistered or repeated public character")
        seen.add(role)
        activity, presence = row["activity"], row["presence"]
        if activity is not None:
            exact(activity, "kind", "expiresAt")
            require(activity["kind"] in ("study", "project", "writing", "travel"), "Unexpected activity")
            if timestamp(activity["expiresAt"], now) <= now:
                activity = None
        if presence is not None:
            exact(presence, "regionId", "placeId", "behavior", "expiresAt")
            region, place = presence["regionId"], presence["placeId"]
            require(isinstance(place, str) and isinstance(region, str) and presence["behavior"] in ("stay", "roam")
                    and (place in fixed if region == "community" else DISTRICTS.get(region) == place),
                    "Invalid public destination")
            if timestamp(presence["expiresAt"], now) <= now:
                presence = None
        if activity or presence:
            feed["characters"].append({"id": role, "activity": activity, "presence": presence})
    return feed


def encode(value):
    return (json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n").encode()


def split_modules(destination, feed, metadata):
    directory = destination / "data"
    directory.mkdir()
    parts = dict(members=feed["members"], activities=feed["characters"], papers=[], patents=[],
                 projects=[], resources=[], tools=[])
    for row in feed["entries"]:
        name = row["kind"] + "s"
        parts[name].append(row)
    modules = {}
    for name, rows in parts.items():
        raw = encode(rows)
        (directory / (name + ".json")).write_bytes(raw)
        modules[name] = dict(count=len(rows), sha256=sha256(raw).hexdigest())
    (directory / "manifest.json").write_bytes(encode(dict(version=2, modules=modules, **metadata)))
