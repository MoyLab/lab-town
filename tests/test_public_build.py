from pathlib import Path
import importlib.util
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / '.github'))
spec = importlib.util.spec_from_file_location('town_build', ROOT / '.github/build-pages.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class PublicBuildTest(unittest.TestCase):
    def test_public_runtime_keeps_final_assets_and_omits_local_previews(self):
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / 'site'
            module.build(ROOT / 'site', target)
            index = (target / 'index.html').read_text(encoding='utf-8')
            self.assertIn('member-appearance.js', index)
            self.assertIn('character-control.js', index)
            self.assertTrue((target / 'character-destinations.json').is_file())
            self.assertNotIn('town-demo.js', index)
            for name in ['member-appearance.js', 'member-characters/member-334454412.png',
                         'member-characters/member-334454412-tea.png', 'member-characters/member-334454412-sleep.png',
                         'member-characters/member-53003663.png']:
                self.assertTrue((target / name).is_file(), name)
            for pattern in ['*preview*', '*before-tea*', 'local-cat*', '*-source.png', '*-prompt.txt', 'local-niangkou-sansan*']:
                self.assertEqual(list(target.rglob(pattern)), [], pattern)

if __name__ == '__main__':
    unittest.main()
