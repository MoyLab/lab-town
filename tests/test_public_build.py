from pathlib import Path
import importlib.util
import sys
import tempfile
import shutil
import unittest
import re

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / '.github'))
spec = importlib.util.spec_from_file_location('town_build', ROOT / '.github/build-pages.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class PublicBuildTest(unittest.TestCase):
    def test_only_signed_builds_can_enter_production(self):
        workflow = (ROOT / ".github/workflows/pages.yml").read_text()
        validate, deploy = workflow.split("\n  deploy:\n")
        self.assertIn('has_snapshot: ${{ steps.snapshot.outputs.present }}', validate)
        self.assertIn("hashFiles('public/snapshot.json') != ''", validate)
        self.assertIn("steps.snapshot.outputs.present == 'true' && vars.MOYLAB_PAGES_KEY", validate)
        self.assertIn("--diff-filter=D HEAD^1 HEAD -- public/snapshot.json", validate)
        self.assertIn("github.event.pull_request.base.sha || github.event.before || 'HEAD^1'", validate)
        self.assertEqual(workflow.count('--previous-main "$PREVIOUS_MAIN"'), 2)
        self.assertEqual(workflow.count('fetch-depth: 0'), 2)
        self.assertNotIn("actions/upload-pages-artifact", validate)
        self.assertIn("needs: validate", deploy)
        self.assertIn("needs.validate.outputs.has_snapshot == 'true'", deploy.split("steps:")[0])
        self.assertIn("python .github/build-pages.py _site --production", deploy)

    def test_deploy_checks_current_main_and_keeps_pr_validation_out_of_its_queue(self):
        workflow = (ROOT / ".github/workflows/pages.yml").read_text()
        self.assertIn("github.event.pull_request.number", workflow)
        self.assertIn("github.ref == 'refs/heads/main'", workflow)
        self.assertEqual(workflow.count("persist-credentials: false"), 2)
        verify = workflow.index("git ls-remote --exit-code origin refs/heads/main")
        self.assertIn("GITHUB_SHA", workflow[verify:workflow.index("actions/deploy-pages@")])

    def test_missing_script_and_animation_fail_before_creating_site(self):
        for asset in ("engine/town-map.js", "assets/characters/custom/member-334454412-sleep.png"):
            with self.subTest(asset=asset), tempfile.TemporaryDirectory() as folder:
                source = shutil.copytree(ROOT / "site", Path(folder) / "site")
                (source / asset).unlink()
                target = Path(folder) / "dist"
                with self.assertRaisesRegex(ValueError, "Missing"):
                    module.build(source, target)
                self.assertFalse(target.exists())

    def test_snapshot_pr_cannot_mix_source_or_unapproved_files(self):
        module.check_changes([b"site/index.html", b"tests/fixture.py"])
        module.check_changes([b"public/snapshot.json"])
        for paths in ([b"public/other.json"], [b"public/snapshot.json", b"site/index.html"],
                      [b"public/snapshot.json", b"unusual\nname"]):
            with self.assertRaises(ValueError):
                module.check_changes(paths)

    def test_built_entrypoint_loads_all_rendering_layers_under_a_subpath(self):
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / "lab-town"
            module.build(ROOT / "site", target)
            scripts = re.findall(r'<script[^>]* src="([^"?]+)', (target / "index.html").read_text())
            for layer in ["engine", "modules", "characters", "effects", "atlas"]:
                self.assertTrue(any(s.startswith(layer + "/") for s in scripts), layer)
            for name in scripts:
                self.assertTrue((target / name).is_file(), name)
                self.assertTrue((target / name).resolve().is_relative_to(target.resolve()))
            for name in ["terrain", "buildings", "characters", "decorations"]:
                self.assertTrue(any((target / "assets" / name).glob("*.png")), name)

    def test_public_runtime_keeps_final_assets_and_omits_local_previews(self):
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / 'site'
            module.build(ROOT / 'site', target)
            index = (target / 'index.html').read_text(encoding='utf-8')
            self.assertIn('characters/member-appearance.js', index)
            self.assertIn('characters/character-control.js', index)
            self.assertTrue((target / 'character-destinations.json').is_file())
            self.assertNotIn('town-demo.js', index)
            self.assertIn('id="open-atlas"', index)
            self.assertNotIn('atlas/examples.js', index)
            self.assertFalse((target / 'atlas/examples.js').exists())
            for script in ['regions', 'journey', 'teleport', 'atlas']:
                self.assertIn(f'atlas/{script}.js', index)
                self.assertTrue((target / f'atlas/{script}.js').is_file())
            for asset in ['valley', 'papers', 'patents', 'projects', 'resources', 'tools', 'travel']:
                self.assertTrue((target / f'atlas/assets/{asset}-map.webp').is_file())
            self.assertTrue((target / 'atlas/assets/teleport-spire.png').is_file())
            self.assertTrue((target / 'characters/member-appearance.js').is_file())
            self.assertFalse((target / 'assets/characters/custom').exists(),
                             'An empty bootstrap must not publish unlisted member artwork')
            for pattern in ['*preview*', '*before-tea*', 'local-cat*', '*-source.png', '*-prompt.txt', 'local-niangkou-sansan*']:
                self.assertEqual(list(target.rglob(pattern)), [], pattern)

if __name__ == '__main__':
    unittest.main()
