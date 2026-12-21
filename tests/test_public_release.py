import json
import hashlib
from pathlib import Path
import shutil
import subprocess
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

    def test_tool_links_are_exact_and_resource_only(self):
        row = dict(self.paper, kind="resource", url="https://www.modelgo.li/")
        for bad in [dict(row, kind="paper"), dict(row, url=row["url"] + "internal")]:
            with self.assertRaises(ValueError):
                self.build(*sign({**self.data, "entries": [bad]}))
        self.build(*sign({**self.data, "entries": [row]}))
        self.assertEqual(json.loads((self.target / "public.json").read_bytes())["entries"], [row])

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
