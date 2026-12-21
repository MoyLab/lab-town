import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime, timedelta, timezone

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / ".github"))
import character_data as data


def load_script(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), ROOT / ".github" / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class CharacterDataTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.site = self.root / "site"
        (self.site / "member-status").mkdir(parents=True)
        self.now = datetime.now(timezone.utc).replace(microsecond=0)
        self.expires = (self.now + timedelta(hours=2)).strftime("%Y-%m-%dT%H:%M:%SZ")
        self.old = (self.now - timedelta(hours=2)).strftime("%Y-%m-%dT%H:%M:%SZ")
        self.put("member-status/roster.json", {"123": {"role": "mario", "sprite": 2}, "456": {"role": "other", "sprite": 0}})
        self.put("member-status/mario.json", {"activities": [{"kind": "writing", "expiresAt": self.expires}]})
        self.put("member-status/other.json", {"activities": []})
        self.put("town-catalog.json", {"projects": [], "outputs": [], "resources": []})
        self.put("character-destinations.json", {"version": 1, "destinations": [
            {"id": "town-square", "label": "小镇广场", "approach": [[33, 20.7]], "roamRoute": [[33, 20.7], [34, 20.7]]},
            {"id": "library", "label": "图书馆", "approach": [[33, 20.7], [21.25, 20.7]], "roamRoute": [[21.25, 20.7], [21.25, 19]]},
        ]})
        (self.site / "index.html").write_text("<script src=characters/character-control.js></script>\n<!-- local-demo-start -->\n<button>demo</button>\n<!-- local-demo-end -->\n")
        (self.site / "character-preview.html").write_text("preview")
        for name in load_script("build-pages").ASSETS:
            path = self.site / name
            if not path.exists():
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text("asset")

    def tearDown(self):
        self.temp.cleanup()

    def put(self, name, value):
        (self.site / name).write_text(json.dumps(value, ensure_ascii=False), encoding="utf-8")

    def cli(self, action, *args):
        result = subprocess.run([sys.executable, str(ROOT / "scripts/character-control.py"), action, "--root", str(self.root), *args], capture_output=True, text=True)
        return result.returncode, json.loads(result.stdout)

    def mutate(self, action, commands, github_id="123"):
        return self.cli(action, "--github-id", github_id, "--commands", json.dumps(commands))

    def test_legacy_activities_and_expired_data_remain_legal(self):
        original = {"activities": [{"kind": "study", "expiresAt": self.old}]}
        self.assertEqual(data.validate_status(original, self.now), original)
        self.assertEqual(data.validate_status({"activities": []}, self.now), {"activities": []})

    def test_presence_is_independent_and_historical_destination_is_legal(self):
        value = {"activities": [{"kind": "writing", "expiresAt": self.expires}], "presence": {"destinationId": "project-withdrawn", "behavior": "roam", "expiresAt": self.old}}
        self.assertEqual(data.validate_status(value, self.now), value)

    def test_rejects_untrusted_fields_invalid_times_and_duplicate_kinds(self):
        invalid = [
            {"activities": [], "role": "other"},
            {"activities": [{"kind": "study", "expiresAt": self.expires, "label": "secret"}]},
            {"activities": [{"kind": "study", "expiresAt": self.expires}] * 2},
            {"activities": [{"kind": "study", "expiresAt": "2026-13-01T00:00:00Z"}]},
            {"activities": [{"kind": "study", "expiresAt": (self.now + timedelta(days=31)).strftime("%Y-%m-%dT%H:%M:%SZ")}]},
            {"activities": [{"kind": "travel", "expiresAt": self.expires, "projectId": "public"}]},
            {"activities": [], "presence": {"destinationId": "../../secret", "behavior": "stay", "expiresAt": self.expires}},
            {"activities": [], "presence": {"destinationId": "library", "behavior": "teleport", "expiresAt": self.expires}},
            {"activities": [], "presence": {"destinationId": "library", "behavior": "stay", "expiresAt": self.expires, "x": 1}},
        ]
        for value in invalid:
            with self.subTest(value=value), self.assertRaises(ValueError):
                data.validate_status(value, self.now)

    def test_project_activity_requires_registered_id(self):
        value = {"activities": [{"kind": "project", "expiresAt": self.expires, "projectId": "p1"}]}
        self.assertEqual(data.validate_status(value, self.now, {"p1"}), value)
        with self.assertRaises(ValueError):
            data.validate_status(value, self.now)

    def test_capabilities_and_destinations_discover_current_public_projects(self):
        projects = [{"id": "live", "name": "Live", "plotId": "C01", "building": 1, "stage": "finished", "visible": True}, {"id": "hidden", "name": "Hidden", "plotId": "C02", "building": 1, "stage": "finished", "visible": False}]
        self.put("town-catalog.json", {"projects": projects, "outputs": [], "resources": []})
        code, output = self.cli("destinations")
        self.assertEqual(code, 0)
        self.assertEqual({entry["id"] for entry in output["destinations"]}, {"library", "town-square", "project-live"})
        code, output = self.cli("capabilities")
        self.assertEqual(code, 0)
        self.assertEqual({entry["action"] for entry in output["commands"]}, {"set_activity", "clear_activity", "move_to", "set_behavior", "return_home", "cancel"})

    def test_plan_is_read_only_and_preserves_unrelated_activity(self):
        before = (self.site / "member-status/mario.json").read_bytes()
        code, output = self.mutate("plan", [{"action": "move_to", "destinationId": "library", "expiresAt": self.expires}, {"action": "set_behavior", "behavior": "roam"}])
        self.assertEqual(code, 0, output)
        self.assertEqual(output["status"], "planned")
        self.assertEqual(output["after"]["activities"][0]["kind"], "writing")
        self.assertEqual(output["after"]["presence"]["behavior"], "roam")
        self.assertEqual((self.site / "member-status/mario.json").read_bytes(), before)

    def test_apply_writes_only_bound_member_and_never_reports_arrival(self):
        before = {str(p.relative_to(self.root)): p.read_bytes() for p in self.site.rglob("*") if p.is_file()}
        code, output = self.mutate("apply", [{"action": "move_to", "destinationId": "library", "behavior": "stay", "expiresAt": self.expires}])
        self.assertEqual(code, 0, output)
        self.assertEqual(output["status"], "written")
        after = {str(p.relative_to(self.root)): p.read_bytes() for p in self.site.rglob("*") if p.is_file()}
        self.assertEqual({name for name in before if before[name] != after[name]}, {"site/member-status/mario.json"})
        self.assertEqual(set(before), set(after))
        self.assertNotIn("arrived", output.values())

    def test_invalid_batch_has_zero_writes(self):
        before = (self.site / "member-status/mario.json").read_bytes()
        code, output = self.mutate("apply", [{"action": "clear_activity"}, {"action": "move_to", "destinationId": "papers", "expiresAt": self.expires}])
        self.assertNotEqual(code, 0)
        self.assertFalse(output["ok"])
        self.assertEqual((self.site / "member-status/mario.json").read_bytes(), before)

    def test_commands_reject_extra_fields_missing_expiry_and_missing_presence(self):
        for command in [{"action": "move_to", "destinationId": "library"}, {"action": "return_home"}, {"action": "set_behavior", "behavior": "stay"}, {"action": "cancel", "role": "other"}, {"action": "unknown"}]:
            with self.subTest(command=command):
                code, output = self.mutate("apply", [command])
                self.assertNotEqual(code, 0, output)

    def test_cancel_and_clear_activity_affect_independent_fields(self):
        code, output = self.mutate("apply", [{"action": "move_to", "destinationId": "library", "expiresAt": self.expires}, {"action": "clear_activity"}])
        self.assertEqual(code, 0, output)
        self.assertEqual(output["after"]["activities"], [])
        code, output = self.mutate("apply", [{"action": "set_activity", "kind": "study", "expiresAt": self.expires}, {"action": "cancel"}])
        self.assertEqual(code, 0, output)
        self.assertNotIn("presence", output["after"])
        self.assertEqual(output["after"]["activities"][0]["kind"], "study")

    def test_return_home_and_inspect_by_role(self):
        code, output = self.mutate("apply", [{"action": "return_home", "behavior": "roam", "expiresAt": self.expires}])
        self.assertEqual(code, 0, output)
        self.assertEqual(output["after"]["presence"]["destinationId"], "town-square")
        code, output = self.cli("inspect", "--role", "mario")
        self.assertEqual(code, 0)
        self.assertEqual(output["role"], "mario")
        self.assertIn("configured", output)

    def test_unknown_account_and_symlink_cannot_write(self):
        code, _ = self.mutate("apply", [{"action": "cancel"}], "999")
        self.assertNotEqual(code, 0)
        status = self.site / "member-status/mario.json"
        status.unlink()
        external = self.root / "untouched.json"
        external.write_text('{"activities":[]}')
        status.symlink_to(external)
        code, _ = self.mutate("apply", [{"action": "set_activity", "kind": "study", "expiresAt": self.expires}])
        self.assertNotEqual(code, 0)
        self.assertEqual(external.read_text(), '{"activities":[]}')

    def test_commands_file_and_malformed_json_use_structured_errors(self):
        commands = self.root / "commands.json"
        commands.write_text(json.dumps([{"action": "cancel"}]))
        code, output = self.cli("plan", "--github-id", "123", "--commands-file", str(commands))
        self.assertEqual(code, 0, output)
        code, output = self.cli("plan", "--github-id", "123", "--commands", "[")
        self.assertNotEqual(code, 0)
        self.assertEqual(output["status"], "error")

    def test_removed_destination_does_not_block_activity_update_or_build(self):
        self.put("member-status/mario.json", {"activities": [], "presence": {"destinationId": "project-withdrawn", "behavior": "stay", "expiresAt": self.expires}})
        code, output = self.mutate("apply", [{"action": "set_activity", "kind": "study", "expiresAt": self.expires}])
        self.assertEqual(code, 0, output)
        self.assertEqual(output["after"]["presence"]["destinationId"], "project-withdrawn")
        load_script("build-pages").build(self.site, self.root / "public")
        self.assertFalse((self.root / "public/character-preview.html").exists())
        code, _ = self.mutate("plan", [{"action": "move_to", "destinationId": "project-withdrawn", "expiresAt": self.expires}])
        self.assertNotEqual(code, 0)

    def test_build_allows_missing_status_and_rejects_bad_registered_state(self):
        (self.site / "member-status/other.json").unlink()
        load_script("build-pages").build(self.site, self.root / "public-ok")
        self.put("member-status/other.json", {"activities": [], "secret": "not allowed"})
        with self.assertRaises(ValueError):
            load_script("build-pages").build(self.site, self.root / "public-bad")
        self.assertFalse((self.root / "public-bad").exists())

    def test_final_serialization_limit_is_checked_before_plan_or_apply(self):
        value = {"activities": [], "presence": {"destinationId": "a", "behavior": "stay", "expiresAt": self.expires}}
        overhead = len(json.dumps(value, ensure_ascii=False).encode("utf-8")) - 1
        value["presence"]["destinationId"] = "a" * (data.STATUS_LIMIT - overhead)
        self.put("member-status/mario.json", value)
        path = self.site / "member-status/mario.json"
        before = path.read_bytes()
        self.assertEqual(len(before), data.STATUS_LIMIT)
        self.assertGreater(len((json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8")), data.STATUS_LIMIT)
        data.validate_status(before, self.now)
        for operation in ("plan", "apply"):
            with self.subTest(operation=operation):
                code, output = self.mutate(operation, [{"action": "set_behavior", "behavior": "roam"}])
                self.assertNotEqual(code, 0, output)
                self.assertIn("4096", output["error"]["message"])
                self.assertEqual(path.read_bytes(), before)
        code, output = self.mutate("apply", [{"action": "cancel"}])
        self.assertEqual(code, 0, output)
        data.validate_status(path.read_bytes(), self.now)

    def test_destination_routes_must_be_usable_before_discovery(self):
        invalid = [[], [[1]], [[1, 2, None]], [[True, 2]], [[1, "2"]],
                   [[1, float("inf")]], [[1, 2, None, -1]], [[1, 2, 3, 0]], [[1, 2, None, True]]]
        for field in ("approach", "roamRoute"):
            for route in invalid:
                with self.subTest(field=field, route=route):
                    entry = {"id": "library", "label": "图书馆", "approach": [[1, 2]], "roamRoute": [[1, 2]]}
                    entry[field] = route
                    self.put("character-destinations.json", {"version": 1, "destinations": [entry]})
                    code, output = self.cli("destinations")
                    self.assertNotEqual(code, 0, output)
                    self.assertNotIn("destinations", output)
        self.put("character-destinations.json", {"version": 1, "destinations": [
            {"id": "library", "label": "图书馆", "approach": [[1, 2]], "roamRoute": [[1, 2, None, 0], [2, 3, "study", 1.5]]}
        ]})
        code, output = self.cli("destinations")
        self.assertEqual(code, 0, output)

    def test_local_input_validation_and_no_direct_status_deploy(self):
        self.assertFalse((ROOT / ".github/workflows/member-status.yml").exists())
        self.assertFalse((ROOT / ".github/workflows/member-status-intake.yml").exists())
        self.assertFalse((ROOT / ".github/merge-member-status.py").exists())
        good = {"activities": [], "presence": {"destinationId": "library", "behavior": "roam", "expiresAt": self.expires}}
        data.validate_status(json.dumps(good), self.now)
        bad = {**good, "position": [1, 2]}
        with self.assertRaises(ValueError):
            data.validate_status(json.dumps(bad), self.now)


if __name__ == "__main__":
    unittest.main()
