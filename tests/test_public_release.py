import json
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone

from test_public_build import ROOT, module


def sign(data):
    # Independent producer in the public repository. No secrets on disk.
    script = """
const crypto=require("node:crypto");
const pair=crypto.generateKeyPairSync("ed25519");
const bytes=Buffer.concat([Buffer.from("MoyLab/lab-town/public-v2\\n"),require("fs").readFileSync(0)]);
console.log(JSON.stringify([pair.publicKey.export({type:"spki",format:"der"}).toString("base64"),
  crypto.sign(null,bytes,pair.privateKey).toString("base64")]));
"""
    raw = json.dumps(data, sort_keys=True, ensure_ascii=False, separators=(",", ":")) + "\n"
    key, signature = json.loads(subprocess.check_output(["node", "-e", script], input=raw.encode()))
    return key, {"data": data, "signature": signature}


class PublicReleaseTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name)
        self.target = self.path / "_site"
        self.source = self.path / "site"
        shutil.copytree(ROOT / "site", self.source)
        self.file = self.path / "snapshot.json"
        self.end = (datetime.now(timezone.utc) + timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%SZ")
        self.paper = dict(kind="paper", title="研究成果", url="https://arxiv.org/abs/2401.12345",
                          expiresAt=self.end, id="a"*32)
        self.person = dict(id="member-236174621", activity=dict(kind="study", expiresAt=self.end),
                           presence=dict(regionId="community", placeId="library", behavior="stay", expiresAt=self.end))
        self.member = dict(id=self.person["id"],name="签名昵称",memberType="student")
        self.data = dict(version=2, members=[self.member], entries=[self.paper], characters=[self.person])

    def build(self, key, envelope):
        self.file.write_text(json.dumps(envelope))
        module.build(self.source, self.target, release=self.file, key=key)

    def test_signed_publication_is_the_only_feed(self):
        self.data["entries"].append(dict(self.paper, id="b"*32, expiresAt="2020-01-01T00:00:00Z"))
        for name in ("secret.env", "private.json", "debug.js", "member-status/other.json"):
            (self.source / name).write_text("PRIVATE_CANARY")
        self.build(*sign(self.data))
        self.assertEqual(json.loads((self.target / "public.json").read_bytes()), {
            "version": 2, "members": [self.member], "entries": [self.paper], "characters": [self.person]})
        roster = json.loads((self.target / "member-status/roster.json").read_text())
        self.assertEqual(list(roster), ["236174621"])
        self.assertEqual(roster["236174621"]["name"], "签名昵称")
        self.assertEqual(roster["236174621"]["role"], "ruguoh")
        self.assertIn("data-public", (self.target / "index.html").read_text())
        for name in ("secret.env", "private.json", "debug.js", "town-catalog.json",
                     "member-status/ruguoh.json", "member-status/other.json"):
            self.assertFalse((self.target / name).exists(), name)

    def test_data_manifest_is_stable_per_module_and_tracks_the_signed_release(self):
        self.build(*sign(self.data))
        directory = self.target / "data"
        manifest = json.loads((directory / "manifest.json").read_text())
        self.assertEqual(set(manifest["modules"]), {"members", "activities", "papers", "patents",
                                                   "projects", "resources", "tools"})
        for name, info in manifest["modules"].items():
            blob = (directory / (name+".json")).read_bytes()
            self.assertEqual(hashlib.sha256(blob).hexdigest(), info["sha256"])
            self.assertEqual(len(json.loads(blob)), info["count"])
        self.target = self.path / "next"
        self.data["entries"] = []
        self.build(*sign(self.data))
        next_manifest = json.loads((self.target / "data/manifest.json").read_text())
        self.assertNotEqual(next_manifest["sourceSha256"], manifest["sourceSha256"])
        self.assertEqual([k for k in manifest["modules"] if manifest["modules"][k] != next_manifest["modules"][k]], ["papers"])

    def test_cannot_override_or_publish_extra_fields(self):
        key, envelope = sign(self.data)
        for bad in ["", sign(self.data)[0]]:
            with self.assertRaises(ValueError):
                self.build(bad, envelope)
        self.paper["title"] = "Changed after approval"
        with self.assertRaises(ValueError):
            self.build(key, envelope)
        for row in [dict(self.paper, token="oops"), dict(self.paper, url="https://localhost/resource"),
                    dict(self.paper, url="https://doi.org/10.1234/a?secret=x"),
                    dict(self.paper, title="mail me at secret@example.org"), dict(self.paper, title="myl_" + "u"*42)]:
            with self.assertRaises(ValueError):
                self.build(*sign({**self.data, "entries": [row]}))
        for person in [dict(self.person, id="member-999"), dict(self.person, email="oops"),
                       dict(self.person, presence=dict(self.person["presence"], placeId="lighthouse"))]:
            with self.assertRaises(ValueError):
                self.build(*sign({**self.data, "characters": [person]}))
        with self.assertRaises(ValueError):
            self.build(*sign(dict(self.data, version=3)))
        for members in [[], [dict(self.member, email="x")], [self.member]*2, [dict(self.member,name="a@b.c")]]:
            with self.assertRaises(ValueError):
                self.build(*sign(dict(self.data, members=members)))
        with self.assertRaises(ValueError):
            module.build(self.source, self.target, key=key)
        self.assertFalse(self.target.exists())

    def test_tool_number_and_public_https_are_required(self):
        def expiry(days):
            return (datetime.now(timezone.utc) + timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%SZ")

        row = dict(self.paper, kind="tool", number=8, url="https://directory.moylab.org/v1", expiresAt=expiry(365))
        for invalid in [dict(self.paper, expiresAt=expiry(31)), dict(row, expiresAt=expiry(366))]:
            with self.assertRaises(ValueError):
                self.build(*sign({**self.data, "entries": [invalid]}))
        for bad in [dict(row, kind="paper"), dict(row, kind="resource"), dict(row, number=True),
                    dict(row, number=0), dict(row, number=1000), dict(row, url="https://127.0.0.1/"),
                    dict(row, url="https://lab.org/ghp_A01234567890"), dict(row, url="https://a.org/192.168.1.3"),
                    dict(row, url="https://lab.local/"), dict(row, url="https://user@lab.org/"),
                    dict(row, url="https://lab.org/?token=x"), dict(row, url="https://lab.org/%2e")]:
            with self.assertRaises(ValueError):
                self.build(*sign({**self.data, "entries": [bad]}))
        for copy in [dict(row, id="c"*32, number=9), dict(row, id="c"*32, url="https://two.moylab.org")]:
            with self.assertRaises(ValueError):
                self.build(*sign({**self.data, "entries": [row,copy]}))
        avatar = {"sprite": 1, "effect": "stars", "route": "town-roam", "png": None}
        self.build(*sign({**self.data, "entries": [row], "members": [dict(self.member, avatar=avatar)]}))
        self.assertEqual(json.loads((self.target / "data/tools.json").read_bytes()), [row])
        roster = json.loads((self.target / "member-status/roster.json").read_bytes())
        self.assertEqual(roster["236174621"]["footstepEffect"], "stars")
        self.assertFalse((self.target / "assets/characters/custom").exists())

    def test_no_key_bootstrap_does_not_ingest_local_activity(self):
        module.build(self.source, self.target)
        manifest = json.loads((self.target / "data/manifest.json").read_bytes())
        self.assertEqual(manifest, {"version": 2, "sourceSha256": None, "modules": {
            name: {"count": 0, "sha256": hashlib.sha256(b"[]\n").hexdigest()}
            for name in ("members", "activities", "papers", "patents", "projects", "resources", "tools")
        }})
        self.assertEqual(json.loads((self.target / "public.json").read_bytes()),
                         {"version": 2, "members": [], "entries": [], "characters": []})
        self.assertEqual(json.loads((self.target / "member-status/roster.json").read_text()), {})
        self.assertFalse(list(self.target.rglob("ruguoh.json")))

    def test_production_requires_snapshot_but_accepts_explicit_signed_withdrawal(self):
        command = [sys.executable, "-B", str(ROOT / ".github/build-pages.py"), "_site", "--production"]
        env = {**os.environ, "MOYLAB_PAGES_KEY": ""}
        missing = subprocess.run(command, cwd=self.path, env=env, capture_output=True)
        self.assertNotEqual(missing.returncode, 0)
        self.assertFalse(self.target.exists())

        data = dict(version=2, members=[], entries=[], characters=[])
        key, envelope = sign(data)
        release = self.path / "public/snapshot.json"
        release.parent.mkdir()
        release.write_text(json.dumps(envelope))
        unsigned = subprocess.run(command, cwd=self.path, env=env, capture_output=True)
        self.assertNotEqual(unsigned.returncode, 0)
        self.assertFalse(self.target.exists())
        subprocess.run(command, cwd=self.path, env={**env, "MOYLAB_PAGES_KEY": key}, check=True)
        manifest = json.loads((self.target / "data/manifest.json").read_text())
        self.assertRegex(manifest["sourceSha256"], r"^[a-f0-9]{64}$")
        self.assertTrue(all(item["count"] == 0 for item in manifest["modules"].values()))
        self.assertFalse((self.target / "assets/characters/custom").exists())

    def test_production_does_not_restore_legacy_art_when_avatar_is_missing(self):
        key, envelope = sign(self.data)
        release = self.path / "public/snapshot.json"
        release.parent.mkdir()
        release.write_text(json.dumps(envelope))
        subprocess.run([sys.executable, "-B", str(ROOT / ".github/build-pages.py"), "_site", "--production"],
                       cwd=self.path, env={**os.environ, "MOYLAB_PAGES_KEY": key}, check=True)
        roster = json.loads((self.target / "member-status/roster.json").read_bytes())
        self.assertEqual(roster["236174621"], dict(role="ruguoh", sprite=0, name="签名昵称", memberType="student"))
        self.assertFalse((self.target / "assets/characters/custom").exists())

    def test_first_cutover_uses_the_reviewed_base_and_never_invents_members_or_tools(self):
        from base64 import b64encode
        from test_public_avatar import sheet

        def git(*args):
            return subprocess.check_output(["git", *args], cwd=self.path, text=True).strip()

        git("init", "--quiet")
        roster_path = self.source / "member-status/roster.json"
        roster = json.loads(roster_path.read_bytes())
        git("add", "site/member-status/roster.json")
        before = git("write-tree")
        # Use an isolated tree as the trusted main revision. No local branch or commit is altered.
        image = dict(sprite=0, effect="none", route="default", png=b64encode(sheet()).decode())
        members = [dict(self.member, id="member-" + account, avatar=image) for account in roster]
        returning = dict(self.member, avatar=image)
        newcomer = dict(self.member, id="member-73", avatar=image)
        tools = [dict(self.paper, kind="tool", number=i, id=str(i)*32, url=f"https://tools.moylab.org/{i}")
                 for i in range(1, 6)]
        release = self.path / "public/snapshot.json"
        release.parent.mkdir()

        def check(base, people, entries, target, *, allowed=False, production=True):
            key, envelope = sign(dict(version=2, members=people, entries=entries, characters=[]))
            release.write_text(json.dumps(envelope))
            result = subprocess.run([sys.executable, "-B", str(ROOT / ".github/build-pages.py"),
                                     target, *(["--production"] if production else []), "--previous-main", base],
                                    cwd=self.path, env={**os.environ, "MOYLAB_PAGES_KEY": key}, capture_output=True)
            self.assertEqual(result.returncode == 0, allowed, result.stderr)
            self.assertEqual((self.path / target).exists(), allowed)
            if not allowed:
                self.assertIn(b"First snapshot", result.stderr)

        for bad in ({}, {"invalid": {"role": "demo"}}, {"0": {"role": "demo"}},
                    {"73": {}}, {"73": {"role": "member-74"}},
                    {"73": {"role": "demo"}, "74": {"role": "demo"}}):
            with self.subTest(previous_roster=bad):
                roster_path.write_text(json.dumps(bad))
                git("add", "site/member-status/roster.json")
                roster_path.write_text(json.dumps(roster))
                check(git("write-tree"), [newcomer], tools, "_bad")
        git("add", "site/member-status/roster.json")

        check(before, [], [], "_site")
        check(before, [], tools, "_site")
        check(before, [dict(returning, avatar=dict(image, png=None)), newcomer], [], "_site")
        check(before, [newcomer, self.member], [], "_site", production=False)
        with self.subTest("a new account also needs its own signed image"):
            check(before, [*members, dict(self.member, id="member-73")], tools, "_missing")

        with self.subTest("one returning member and no tools"):
            check(before, [returning], [], "_one", allowed=True)
            dest = self.path / "_one"
            self.assertEqual(list(json.loads((dest / "member-status/roster.json").read_bytes())), ["236174621"])
            self.assertEqual(json.loads((dest / "data/tools.json").read_bytes()), [])
            self.assertEqual(json.loads((dest / "data/activities.json").read_bytes()), [])
            custom = dest / "assets/characters/custom"
            self.assertEqual([p.name for p in custom.iterdir()], ["ruguoh.png"])
            self.assertEqual((custom / "ruguoh.png").read_bytes(), sheet())

        with self.subTest("only signed and active tools"):
            check(before, members, [tools[3], dict(tools[0], expiresAt="2020-01-01T00:00:00Z")],
                  "_sparse", allowed=True, production=False)
            self.assertEqual(json.loads((self.path / "_sparse/data/tools.json").read_bytes()), [tools[3]])

        check(before, members, tools, "_full", allowed=True)
        check(before, [newcomer], [], "_launch", allowed=True)
        dest = self.path / "_launch"
        self.assertEqual(list(json.loads((dest / "member-status/roster.json").read_bytes())), ["73"])
        self.assertEqual([p.name for p in (dest / "assets/characters/custom").iterdir()], ["member-73.png"])
        git("add", "public/snapshot.json")
        after = git("write-tree")
        account = next(key for key, row in roster.items() if row.get("footstepEffect") and row.get("idleRoute"))
        check(after, [dict(self.member, id="member-" + account)], [], "_next", allowed=True, production=False)
        record = json.loads((self.path / "_next/member-status/roster.json").read_bytes())[account]
        self.assertFalse({"appearance", "footstepEffect", "idleRoute"} & record.keys())
        self.assertFalse((self.path / "_next/assets/characters/custom").exists())
        check(after, [dict(returning, avatar=dict(image, png=None))], [], "_preset", allowed=True)
        self.assertFalse((self.path / "_preset/assets/characters/custom").exists())
        check(after, [], [], "_withdrawn", allowed=True)
        self.assertEqual(json.loads((self.path / "_withdrawn/member-status/roster.json").read_bytes()), {})
        self.assertFalse((self.path / "_withdrawn/assets/characters/custom").exists())
