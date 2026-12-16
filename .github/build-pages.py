"""Prepare the public map without the local demo entry points."""
from pathlib import Path
import json
import shutil
import sys

from town_catalog import validate_catalog
from character_data import validate_site


def build(source, destination):
    catalog = validate_catalog((source / "town-catalog.json").read_text(encoding="utf-8"))
    validate_site(source)
    shutil.copytree(
        source, destination,
        ignore=shutil.ignore_patterns(
            "town-demo.js", "examples.js", "preview.html", "orchard-result.html", "effects-preview.html",
            "cat-preview.html", "local-cat*", "tea-preview.js", "tea-animation.js",
            "character-preview.html", "appearance-preview.html", "appearance-preview.js", "character-preview.js", "*.before-tea",
            "local-niangkou-sansan*", "*-prompt.txt", "*-source.png",
        ),
    )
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
    index.write_text("".join(public_lines), encoding="utf-8")
    public_catalog = {group: [record for record in records if record["visible"]] for group, records in catalog.items()}
    (destination / "town-catalog.json").write_text(json.dumps(public_catalog, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    build(Path("site"), Path(sys.argv[1]))
