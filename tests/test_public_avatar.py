"""Offline verification of signed member artwork, including removal and renderer input."""
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
import struct
import tempfile
import unittest
import zlib

from test_public_build import ROOT, module
from test_public_release import sign


def chunk(kind, body=b""):
    return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind+body))


def sheet(*, frames=13, extra=b"", padding=b"", hidden=False):
    # Synthetic structurally valid atlas with exactly one opaque pixel per occupied frame.
    data = bytearray(320 * 769)
    for i in range(frames):
        start = (i // 3 * 64) * 769 + 1 + i % 3 * 256
        data[start:start+4] = b"\x12\xab\x34\xff"
    if hidden:
        data[6] = 1
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 192, 320, 8, 6, 0, 0, 0))
            + extra + chunk(b"IDAT", zlib.compress(data + padding)) + chunk(b"IEND"))


def member(account, **fields):
    return dict(id="member-" + account, name="预览", memberType="student", **fields)


class PublicAvatarTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.png = sheet()
        self.art = dict(sprite=3, effect="stars", route="town-roam", png=b64encode(self.png).decode())

    def build(self, members, target="site"):
        dest = self.root / target
        path = self.root / "test.json"
        key, envelope = sign(dict(version=2, members=members, entries=[], characters=[]))
        path.write_text(json.dumps(envelope, ensure_ascii=False))
        module.build(ROOT / "site", dest, release=path, key=key)
        return json.loads((dest / "member-status/roster.json").read_text())

    def test_only_consented_profiles_are_built_and_legacy_art_still_matches(self):
        accounts = ["236174621", "334454412", "53003663", "101260001", "173225601"]
        records = self.build([member(account) for account in accounts])
        self.assertEqual(records["236174621"]["role"], "ruguoh")
        self.assertEqual(records["173225601"]["footstepEffect"], "mushrooms")
        self.assertEqual(records["334454412"]["characterScale"], 2 / 3)
        self.assertTrue(records["53003663"]["poseControls"])
        custom = self.root / "site/assets/characters/custom"
        self.assertTrue((custom / "member-334454412-tea.png").is_file())
        self.assertTrue((custom / "member-334454412-sleep.png").is_file())
        self.assertEqual(len(list(custom.glob("*.png"))), 7)
        self.build([member("236174621")], "only")
        self.assertEqual([p.name for p in (self.root / "only/assets/characters/custom").glob("*.png")],
                         ["ruguoh.png"])

    def test_new_member_alias_and_art_bytes_are_bound_to_signed_member(self):
        person = member("73", avatar=self.art)
        records = self.build([person, member("236174621", avatar=self.art)])
        self.assertEqual(records["73"]["role"], "member-73")
        self.assertEqual(records["73"]["footstepEffect"], "stars")
        self.assertEqual(records["73"]["idleRoute"], "town-roam")
        self.assertEqual(records["73"]["appearance"], "custom")
        self.assertEqual(records["73"]["sprite"], 3)
        self.assertEqual(records["236174621"]["role"], "ruguoh")
        target = self.root / "site"
        for role in ("member-73", "ruguoh"):
            self.assertEqual((target / f"assets/characters/custom/{role}.png").read_bytes(), self.png)
        for relative in ("public.json", "data/members.json", "member-status/roster.json"):
            self.assertNotIn(self.art["png"], (target / relative).read_text())
        view = json.loads((target / "data/members.json").read_text())
        self.assertEqual(view[0]["avatar"], dict(sprite=3, effect="stars", route="town-roam",
                                                 sha256=sha256(self.png).hexdigest()))
        self.assertEqual(json.loads((target / "public.json").read_text())["members"], view)
        self.assertEqual(self.build([], "removed"), {})
        self.assertFalse((self.root / "removed/assets/characters/custom").exists())

    def test_changing_avatar_after_signing_cannot_reuse_signature(self):
        record = member("9", avatar=self.art)
        key, envelope = sign(dict(version=2, members=[record], entries=[], characters=[]))
        record["avatar"] = {**self.art, "png":None}
        path = self.root / "snapshot.json"
        path.write_text(json.dumps(envelope))
        with self.assertRaisesRegex(ValueError, "signature"):
            module.build(ROOT / "site", self.root / "dist", release=path, key=key)
        self.assertFalse((self.root / "dist").exists())

    def test_avatar_batch_limits_cover_entire_signed_envelope(self):
        key, envelope = sign(dict(version=2, members=[member("7", avatar=self.art)], entries=[], characters=[]))
        path = self.root / "snapshot.json"
        path.write_bytes(json.dumps(envelope).encode().ljust(1024 * 1024, b" "))
        module.build(ROOT / "site", self.root / "dist", release=path, key=key)
        path.write_bytes(path.read_bytes() + b" ")
        with self.assertRaisesRegex(ValueError, "release file"):
            module.build(ROOT / "site", self.root / "oversize", release=path, key=key)

    def test_explicit_preset_revokes_legacy_art_effect_and_route(self):
        preset = dict(sprite=1, effect="none", route="default", png=None)
        records = self.build([member("173225601", avatar=preset), member("334454412", avatar=preset)])
        for account, entry in records.items():
            self.assertEqual(entry["sprite"], 1)
            self.assertFalse({"footstepEffect", "idleRoute", "characterScale", "animationSet", "appearance"} & entry.keys())
        self.assertFalse((self.root / "site/assets/characters/custom").exists())

    def test_different_custom_sheet_must_not_publish_previous_supplementary_art(self):
        row = self.build([member("334454412", avatar=self.art)])["334454412"]
        self.assertNotIn("animationSet", row)
        self.assertFalse((self.root / "site/assets/characters/custom/member-334454412-tea.png").exists())

    def test_reject_undocumented_avatar_fields_and_corrupt_content_before_output(self):
        bad = [None, {}, {**self.art, "role":"ruguoh"}, {**self.art, "url":"https://example.org"},
               {**self.art, "sprite": True}, {**self.art, "sprite": 4}, {**self.art, "effect":"script"},
               {**self.art, "route": [1, 2]}, {**self.art, "png":"!"}, {**self.art, "png":False}]
        bad.extend({**self.art, "png":b64encode(raw).decode()} for raw in (
            self.png + b"trailing", self.png[:-1], b"x" * (256 * 1024 + 1), sheet(frames=12),
            sheet(frames=14), sheet(extra=chunk(b"tEXt", b"private")), sheet(hidden=True),
            sheet(padding=b"\0" * 1000000)))
        for i, avatar in enumerate(bad):
            with self.subTest(case=i), self.assertRaises(ValueError):
                self.build([member("9", avatar=avatar)])
        self.assertFalse((self.root / "site").exists())
