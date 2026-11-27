import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from PIL import Image


class ImageInfoTests(unittest.TestCase):
    def test_dimensions_without_creating_tiles(self):
        with tempfile.TemporaryDirectory() as folder:
            image = Path(folder) / "sample.jpg"
            Image.new("RGB", (1600, 1200), "white").save(image)
            script = Path(__file__).resolve().parents[1] / "tiles.py"
            result = subprocess.check_output([sys.executable, "-I", str(script), str(image), "--info"])
            self.assertEqual(json.loads(result), {"W": 1600, "H": 1200})


if __name__ == "__main__":
    unittest.main()
