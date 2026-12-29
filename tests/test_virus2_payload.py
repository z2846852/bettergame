from pathlib import Path
import sys
import tempfile
import unittest
import warnings
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from check_virus2_payload import PREFIX, check_payload


class Virus2Payload(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name) / "source"
        self.root.mkdir()
        (self.root / "index.html").write_bytes(b'<script src="runs.js"></script>')
        (self.root / "runs.js").write_bytes(b"// tested content")
        self.apk = Path(tmp.name) / "fixture.apk"

    def package(self, code):
        with zipfile.ZipFile(self.apk, "w") as archive:
            archive.writestr(PREFIX + "index.html", (self.root / "index.html").read_bytes())
            for content in code:
                archive.writestr(PREFIX + "runs.js", content)
            archive.writestr("assets/other/index.html", b"other game")

    def test_offline_game_is_present_without_constraining_other_games(self):
        self.package([b"// tested content"])
        self.assertEqual(check_payload(self.apk, self.root), 2)

    def test_missing_runtime_script_fails(self):
        self.package([])
        with self.assertRaisesRegex(ValueError, "runs.js.*found 0"):
            check_payload(self.apk, self.root)

    def test_stale_or_replaced_module_fails(self):
        self.package([b"// different content"])
        with self.assertRaisesRegex(ValueError, "runs.js.*differs"):
            check_payload(self.apk, self.root)

    def test_duplicate_script_fails_even_if_the_last_copy_matches(self):
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", UserWarning)
            self.package([b"// stale", b"// tested content"])
        with self.assertRaisesRegex(ValueError, "runs.js.*found 2"):
            check_payload(self.apk, self.root)

    def test_empty_source_is_not_a_passing_check(self):
        with self.assertRaisesRegex(ValueError, "index.html"):
            check_payload(self.apk, self.root / "absent")

    def test_referenced_art_must_exist_in_source(self):
        (self.root / "index.html").write_text('<img src="art/home.webp">', encoding="utf-8")
        self.package([b"// tested content"])
        with self.assertRaisesRegex(ValueError, "referenced artwork is absent: art/home.webp"):
            check_payload(self.apk, self.root)

    def test_nested_binary_art_requires_exact_signed_payload(self):
        sprite = self.root / "art" / "sprite.png"
        sprite.parent.mkdir()
        sprite.write_bytes(b"\x89PNG\r\n\x1a\noriginal")
        (self.root / "runs.js").write_bytes(b'const image = "art/sprite.png";')
        self.package([(self.root / "runs.js").read_bytes()])
        with self.assertRaisesRegex(ValueError, "sprite.png.*found 0"):
            check_payload(self.apk, self.root)
        with zipfile.ZipFile(self.apk, "a") as archive:
            archive.writestr(PREFIX + "art/sprite.png", sprite.read_bytes())
        self.assertEqual(check_payload(self.apk, self.root), 3)
        sprite.write_bytes(b"\x89PNG\r\n\x1a\nnew illustration")
        with self.assertRaisesRegex(ValueError, "sprite.png.*differs"):
            check_payload(self.apk, self.root)
