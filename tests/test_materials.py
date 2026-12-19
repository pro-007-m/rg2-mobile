"""Exercise retirement and failure paths without modifying the checkout."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import materials


def write(path, value):
    path.write_bytes(materials.encode(value))


class Retirement(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.data = self.root / "data"
        self.assets = self.data / "assets"
        self.assets.mkdir(parents=True)
        self.reference = self.root / "tests/reference"
        (self.reference / "assets").mkdir(parents=True)
        files = []
        for name in ("onlyA.png", "shared.png", "reserve.png"):
            blob = name.encode()
            (self.assets / name).write_bytes(blob)
            files.append(dict(path=name, bytes=len(blob), sha256=materials.digest(blob)))
        write(self.reference / "assets/original-assets-manifest.json", files)
        self.a = dict(id="A", index=0, kind="article", title="A", icon="assets/onlyA.png",
                      html='<img src="assets/shared.png">')
        self.b = dict(id="B", index=1, kind="article", title="B", icon="assets/shared.png")
        self.items = [self.a, self.b]
        self.catalog = dict(phases=[dict(id="P", items=self.items)])
        write(self.data / "catalog.json", self.catalog)
        self.trainer = dict(notation=[dict(id="g", items=[dict(move="R")])])
        write(self.data / "trainer-data.json", self.trainer)
        lessons = {i["id"]: dict(sha256=materials.digest(materials.encode(i)),
                                  assets=sorted(materials.REF.findall(materials.encode(i).decode())))
                   for i in self.items}
        write(self.reference / "lessons.json", dict(lessons=lessons, reserved=["reserve.png"]))
        self.file = self.assets / "onlyA.png"
        self.shared = self.assets / "shared.png"

    def convert(self, *indices):
        for index in indices:
            self.items[index] = dict(id=self.items[index]["id"], index=index, module="TwistForge",
                                     title="New lesson", kind="article", summary="Demo")
        write(self.data / "catalog.json", self.catalog)

    def verify_blocked(self):
        with self.assertRaises(ValueError):
            materials.check(self.root, apply=True)
        self.assertTrue(self.file.exists() and self.shared.exists())

    def test_only_retire_after_last_use(self):
        self.assertEqual(len(materials.check(self.root)["lessons"]), 2)
        self.convert(0)
        with self.assertRaisesRegex(ValueError, "--apply"):
            materials.check(self.root)
        self.assertTrue(self.file.exists())
        baseline = materials.check(self.root, apply=True)
        self.assertEqual(baseline["retired"], ["A"])
        self.assertFalse(self.file.exists())
        self.assertTrue(self.shared.exists())
        self.assertEqual(materials.check(self.root, apply=True), baseline)
        self.convert(1)
        self.assertEqual(materials.check(self.root, apply=True)["retired"], ["A", "B"])
        self.assertFalse(self.shared.exists())
        self.assertTrue((self.assets / "reserve.png").exists())
        self.items.pop()
        write(self.data / "catalog.json", self.catalog)
        with self.assertRaisesRegex(ValueError, "Missing migrated IDs"):
            materials.check(self.root)

    def test_other_folder_same_basename(self):
        manifest = self.reference / "assets/original-assets-manifest.json"
        files = json.loads(manifest.read_bytes())
        kept = self.assets / "other" / "onlyA.png"
        kept.parent.mkdir()
        kept.write_bytes(b"other")
        files.append(dict(path="other/onlyA.png", bytes=5, sha256=materials.digest(b"other")))
        write(manifest, files)
        self.convert(0)
        self.trainer["additional"] = "assets/other/onlyA.png"
        self.trainer["computed"] = "onlyA.png"
        write(self.data / "trainer-data.json", self.trainer)
        with self.assertRaisesRegex(ValueError, "remaining reference"):
            materials.check(self.root, apply=True)
        del self.trainer["computed"]
        write(self.data / "trainer-data.json", self.trainer)
        materials.check(self.root, apply=True)
        self.assertFalse(self.file.exists())
        self.assertEqual(kept.read_bytes(), b"other")

    def test_trainer_still_uses_image(self):
        self.convert(0)
        self.trainer["additional"] = "assets/onlyA.png"
        write(self.data / "trainer-data.json", self.trainer)
        materials.check(self.root, apply=True)
        self.assertTrue(self.file.exists())

    def test_no_deletion_for_changed_or_missing_lessons(self):
        self.a["title"] = "Unfinished"
        write(self.data / "catalog.json", self.catalog)
        self.verify_blocked()
        self.a["module"] = "TwistForge"
        write(self.data / "catalog.json", self.catalog)
        self.verify_blocked()
        self.items.pop(0)
        write(self.data / "catalog.json", self.catalog)
        self.verify_blocked()

    def test_unknown_and_modified_resources(self):
        self.convert(0)
        extra = self.assets / "new.png"
        extra.write_bytes(b"new")
        self.verify_blocked()
        extra.unlink()
        self.file.write_bytes(b"changed")
        self.verify_blocked()

    def test_static_reference_in_module(self):
        self.convert(0)
        (self.data / "view.mjs").write_text("const icon = 'onlyA.png';", encoding="utf-8")
        self.verify_blocked()

    def test_shared_file_on_disk(self):
        self.convert(0)
        (self.root / "another.png").hardlink_to(self.file)
        self.verify_blocked()

    def test_retired_fields_and_metadata_cannot_return(self):
        raw = self.data / "original-apk-strings.json"
        write(raw, [])
        self.verify_blocked()
        raw.unlink()
        self.trainer["notation"][0]["items"][0]["icon"] = "old.png"
        write(self.data / "trainer-data.json", self.trainer)
        self.verify_blocked()

    def test_rollback_on_partial_failure(self):
        self.convert(0, 1)
        before = {p: p.read_bytes() for p in self.root.rglob("*") if p.is_file()}
        unlink = Path.unlink

        def fail_second(path):
            if path == self.shared:
                raise PermissionError("locked")
            unlink(path)

        with patch.object(Path, "unlink", fail_second):
            with self.assertRaises(PermissionError):
                materials.check(self.root, apply=True)
        self.assertEqual(before, {p: p.read_bytes() for p in self.root.rglob("*") if p.is_file()})


if __name__ == "__main__":
    unittest.main()
