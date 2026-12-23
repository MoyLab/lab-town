"""Prepare the public map without the local demo entry points."""
from pathlib import Path
import argparse
import json
import os
import re
import shutil
import subprocess
import sys

from avatar_release import published_art
from character_data import read_json, validate_roster, validate_site
from public_release import public_feed, split_modules


# Reviewed rendering inputs only. Never recursively publish arbitrary source files.
ASSETS = set("""
index.html moylab-parchment.svg characters/character-control.js character-destinations.json
modules/town-catalog.js engine/town-header.js engine/town-map.js engine/town-layout-default.js engine/town-editor.js engine/town-plan.js
modules/town-coffee.js modules/town-farm.js modules/town-orchard.js characters/member-appearance.js characters/member-status.js
effects/member-effects.js effects/footstep-effects.js
atlas/atlas.css atlas/atlas.js atlas/journey.js atlas/regions.js atlas/teleport.css atlas/teleport.js
atlas/assets/teleport-spire.png assets/terrain/terrain-16.json assets/terrain/terrain-16.png
assets/terrain/buildings-and-props.png assets/terrain/scenery-v2.png assets/buildings/buildings.js
assets/buildings/project-buildings.png assets/characters/actors.js assets/characters/members-v2.png assets/characters/status-icons.png
assets/decorations/coffee-shop.png assets/decorations/orchard-trees.png assets/decorations/resource-crops.png
assets/decorations/seedling.png assets/decorations/travel-landmarks.png
""".split())
ASSETS.update(f"atlas/assets/{name}-map.webp" for name in
              ("valley", "papers", "patents", "projects", "resources", "tools", "travel"))


def check_changes(files):
    if any(name.startswith(b"public/") for name in files) and files != [b"public/snapshot.json"]:
        raise ValueError("Publish only public/snapshot.json in a dedicated pull request")


def check_cutover(feed, previous_main):
    # The reviewed base establishes the transition, never the list of consenting members.
    if previous_main != "HEAD^1" and not re.fullmatch(r"[0-9a-f]{40}", previous_main):
        raise ValueError("Expected a full previous main revision")
    prior = subprocess.check_output(["git", "ls-tree", "--name-only", previous_main, "--", "public/snapshot.json"])
    if prior:
        return  # A later signed release may withdraw any or all content.
    try:
        roster = read_json(subprocess.check_output(["git", "show", previous_main + ":site/member-status/roster.json"]))
        validate_roster(roster)
    except ValueError as exc:
        raise ValueError("First snapshot requires a reviewed previous roster") from exc
    if not roster:
        raise ValueError("First snapshot requires a reviewed previous roster")
    if not feed["members"]:
        raise ValueError("First snapshot requires at least one signed member profile")
    if any(not member.get("avatar", {}).get("sha256") for member in feed["members"]):
        raise ValueError("First snapshot requires a signed custom image for every included member")


def build(source, destination, *, release=None, key="", previous_main=None, allow_legacy_art=True):
    context = validate_site(source)
    metadata = {"sourceSha256": None}
    images = {}
    feed = public_feed(release, key, context, metadata=metadata, images=images)
    if release is not None and previous_main is not None:
        check_cutover(feed, previous_main)
    roster, selected, embedded = published_art(context["roster"], feed["members"], images,
                                               allow_legacy_art=allow_legacy_art and previous_main is None)
    # Check the reviewed local art library even for unsigned bootstrap builds.
    # Only files needed by visible signed profiles may reach the output.
    library = set()
    for member in context["roster"].values():
        if set(member) - {"role", "sprite", "appearance", "characterScale",
                          "footstepEffect", "idleRoute", "animationSet", "poseControls"}:
            raise ValueError("Unexpected roster fields")
        if member.get("appearance") == "custom":
            suffixes = ("", "-sleep", "-tea") if member.get("animationSet") == "calico" else ("",)
            for suffix in suffixes:
                library.add(f"assets/characters/custom/{member['role']}{suffix}.png")
    if not selected <= library:
        raise ValueError("Unknown artwork")
    for name in sorted(ASSETS | library):
        path = source / name
        if path.resolve() != source.resolve() / name:
            raise ValueError("Do not publish symlinks")
        if not path.is_file() or not path.stat().st_size:
            raise ValueError("Missing or empty Pages asset: " + name)
    destination.mkdir(parents=True, exist_ok=False)
    for name in sorted(ASSETS | selected):
        (destination / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source / name, destination / name)
    for name, raw in embedded.items():
        (destination / name).parent.mkdir(parents=True, exist_ok=True)
        (destination / name).write_bytes(raw)
    index = destination / "index.html"
    public_lines = []
    in_demo_section = False
    for line in index.read_text(encoding="utf-8").splitlines(keepends=True):
        if "<!-- local-demo-start -->" in line:
            in_demo_section = True
        elif "<!-- local-demo-end -->" in line:
            in_demo_section = False
        elif not in_demo_section and "<!-- local-demo -->" not in line:
            public_lines.append(line)
    if in_demo_section:
        raise ValueError("Unclosed local demo section")
    html = "".join(public_lines).replace('<html lang="zh-CN">', '<html lang="zh-CN" data-public>')
    index.write_text(html, encoding="utf-8")
    (destination / "member-status").mkdir(exist_ok=True)
    (destination / "member-status/roster.json").write_text(json.dumps(roster, ensure_ascii=False), encoding="utf-8")
    split_modules(destination, feed, metadata)
    (destination / "public.json").write_text(json.dumps(feed, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    if sys.argv[1:] == ["--check-pr"]:
        check_changes([name for name in sys.stdin.buffer.read().split(b"\0") if name])
        sys.exit(0)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--production", action="store_true", help="Require a signed snapshot, even for withdrawal")
    parser.add_argument("--previous-main", help="Check the first signed release against this reviewed Git revision")
    args = parser.parse_args()
    release = Path("public/snapshot.json")
    if args.production and not release.is_file():
        parser.error("Production requires public/snapshot.json")
    build(Path("site"), args.destination, release=release if os.path.lexists(release) else None,
          key=os.environ.get("MOYLAB_PAGES_KEY", ""), previous_main=args.previous_main,
          allow_legacy_art=not args.production)
