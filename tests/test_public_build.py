from pathlib import Path
import importlib.util
import sys
import tempfile
import unittest
import re

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / '.github'))
spec = importlib.util.spec_from_file_location('town_build', ROOT / '.github/build-pages.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class PublicBuildTest(unittest.TestCase):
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
            for name in ['characters/member-appearance.js', 'assets/characters/custom/member-334454412.png',
                         'assets/characters/custom/member-334454412-tea.png', 'assets/characters/custom/member-334454412-sleep.png',
                         'assets/characters/custom/member-53003663.png']:
                self.assertTrue((target / name).is_file(), name)
            for pattern in ['*preview*', '*before-tea*', 'local-cat*', '*-source.png', '*-prompt.txt', 'local-niangkou-sansan*']:
                self.assertEqual(list(target.rglob(pattern)), [], pattern)

if __name__ == '__main__':
    unittest.main()
