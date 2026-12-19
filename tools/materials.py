"""Audit imported teaching assets. Only --apply retires verified replacements."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import stat
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[1]
RETIRED = {"original-apk-strings.json", "migration-report.json", "snapshot-array-evidence.json",
           "notation-vm-reference-evidence.json", "original-assets-manifest.json"}
PATH = re.compile(r"[A-Za-z0-9_./-]+")
REF = re.compile(r"assets/([A-Za-z0-9_./-]+)")


def digest(blob):
    return hashlib.sha256(blob).hexdigest()


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def plain(root, path):
    require(path.is_relative_to(root) and path.resolve(strict=True) == path, f"Unsafe path: {path}")
    for part in (path, *path.parents):
        if part == root:
            break
        info = part.lstat()
        require(not stat.S_ISLNK(info.st_mode) and not getattr(info, "st_file_attributes", 0) & 1024,
                f"Linked path: {part}")


def check_model(data, trainer):
    for name in RETIRED:
        require(not (data / name).exists(), f"Import metadata in runtime: {name}")
    for group in trainer["notation"]:
        require(set(group) == {"id", "items"}, f"Unexpected notation fields: {group['id']}")
        for item in group["items"]:
            require(set(item) == {"move"} and item["move"].strip(), "Legacy notation entry")
    require(not (data / "assets/images/azbuka").exists(), "Replaced notation images found")


def check(root=ROOT, apply=False):
    data = root / "data"
    assets = data / "assets"
    records_path = root / "tests/reference/lessons.json"
    manifest_path = root / "tests/reference/assets/original-assets-manifest.json"
    for path in (records_path, manifest_path, assets, data / "catalog.json", data / "trainer-data.json"):
        plain(root, path)

    def read(path):
        return json.loads(path.read_text(encoding="utf-8"))

    catalog, trainer = read(data / "catalog.json"), read(data / "trainer-data.json")
    check_model(data, trainer)
    baseline, manifest = read(records_path), read(manifest_path)
    known = baseline["lessons"]
    retired = set(baseline.get("retired", []))
    inventory = {row["path"]: row for row in manifest}
    require(len(inventory) == len(manifest), "Duplicate resource")
    require({p.relative_to(assets).as_posix() for p in assets.rglob("*") if p.is_file()} == inventory.keys(),
            "Unexpected or missing imported asset")
    for name, row in inventory.items():
        require(PATH.fullmatch(name) and all(part not in ("", ".", "..") for part in name.split("/")),
                f"Invalid resource name: {name}")
        path = assets / name
        plain(root, path)
        require(path.is_file() and path.stat().st_size == row["bytes"] and digest(path.read_bytes()) == row["sha256"],
                f"Changed resource: {name}")

    entries = [item for phase in catalog["phases"] for item in phase["items"]] + catalog.get("extraPages", [])
    by_id = {item["id"]: item for item in entries}
    require(len(by_id) == len(entries), "Duplicate lesson ID")
    # Removing a lesson ID or merely changing its text is not a replacement.
    require(known.keys() <= by_id.keys(), f"Missing legacy IDs: {known.keys() - by_id.keys()}")
    require(retired <= by_id.keys(), f"Missing migrated IDs: {retired - by_id.keys()}")
    replaced = []
    for key, item in by_id.items():
        if item.get("module") != "TwistForge":
            require(key in known and digest(encode(item)) == known[key]["sha256"], f"Changed original lesson: {key}")
        elif key in known:
            require(item.get("title", "").strip() and item.get("kind") in {"article", "tool", "submenu"}
                    and isinstance(item.get("index"), int)
                    and (item["kind"] != "submenu" or item.get("target_phase") in {g["id"] for g in catalog["phases"]})
                    and not {"html", "icon", "source_offset", "source_html_sha256", "videoId"} & item.keys(),
                    f"Incomplete replacement: {key}")
            replaced.append(key)

    live = set(REF.findall(unquote(encode([catalog, trainer]).decode())))
    protected = set(baseline["reserved"])
    require((live | protected) <= inventory.keys(), f"Missing resource: {(live | protected) - inventory.keys()}")
    removed_refs = {name for key in replaced for name in known[key]["assets"]}
    still_owned = {name for key in known.keys() - set(replaced) for name in known[key]["assets"]}
    candidates = removed_refs - live - protected - still_owned
    require(candidates <= inventory.keys(), "Unknown asset in replacement list")
    require(set(inventory) == live | protected | candidates, "Unreviewed orphaned asset")
    if not replaced:
        return baseline
    # Fail closed on references from custom modules and direct/dynamic basename lookups.
    for path in data.rglob("*"):
        if (path.suffix not in {".js", ".mjs", ".json", ".css", ".html", ".svg"}
                or path.is_relative_to(assets)):
            continue
        text = unquote(path.read_text(encoding="utf-8-sig"))
        # Fully qualified paths in these data files were checked above. A
        # different directory can contain a live asset with the same basename.
        # Bare names and dynamic references still require inspection.
        if path in (data / "catalog.json", data / "trainer-data.json"):
            text = REF.sub(lambda m: "" if m[1] in live else m[0], text)
        for name in candidates:
            require(name not in text and Path(name).name not in text, f"Inspect remaining reference: {path} → {name}")
    for path in [records_path, manifest_path, *(assets / name for name in candidates)]:
        require(path.stat().st_nlink == 1, f"Shared file: {path}")
    print(f"Replaced IDs: {', '.join(replaced)}. Retiring {len(candidates)} unused files.")
    require(apply, "Run python tools/materials.py --apply before shipping these replacements")

    # Preflight the entire set before changing anything. Never recursively remove directories.
    for key in replaced:
        del known[key]
    baseline["retired"] = sorted(retired.union(replaced))
    backups = {path: path.read_bytes() for path in (records_path, manifest_path)}
    files = {}
    for name in sorted(candidates):
        path = assets / name
        plain(root, path)
        files[path] = path.read_bytes()
        require(digest(files[path]) == inventory[name]["sha256"], f"Resource changed: {name}")
    try:
        kept = [m for m in manifest if m["path"] not in candidates]
        for path, obj in ((records_path, baseline), (manifest_path, kept)):
            path.write_bytes((json.dumps(obj, ensure_ascii=False, indent=2) + "\n").encode())
        for path in files:
            path.unlink()
        return check(root)
    except Exception:
        for path, blob in files.items():
            if not path.exists():
                with path.open("xb") as restored:
                    restored.write(blob)
        for path, blob in backups.items():
            if path.read_bytes() != blob:
                path.write_bytes(blob)
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true", help="Retire only assets of explicitly converted lesson IDs")
    result = check(apply=parser.parse_args().apply)
    print(f"Verified {len(result['lessons'])} unchanged entries and {len(result['reserved'])} protected assets")
