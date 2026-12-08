"""Prepare the public map without the local demo entry points."""
from pathlib import Path
import shutil
import sys


def build(source, destination):
    shutil.copytree(
        source, destination,
        ignore=shutil.ignore_patterns("town-demo.js", "preview.html", "orchard-result.html"),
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


if __name__ == "__main__":
    build(Path("site"), Path(sys.argv[1]))
