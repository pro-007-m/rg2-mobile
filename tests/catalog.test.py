"""Verify committed application data using only Python's standard library.

Run from any working directory: python tests/catalog.test.py
"""

from hashlib import sha256
from html import unescape
from html.parser import HTMLParser
import json
from pathlib import Path, PurePosixPath
import re
import sys
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
sys.path.insert(0, str(ROOT / "tools"))
import materials


def read_json(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def local_file(value):
    """Reject remote, absolute and traversal paths before checking a resource."""
    assert isinstance(value, str) and value, "Empty resource path"
    url = urlsplit(value)
    assert not url.scheme and not url.netloc, "Nonlocal resource: " + value
    decoded = unquote(url.path)
    relative = PurePosixPath(decoded)
    assert not relative.is_absolute() and ".." not in relative.parts, "Unsafe resource path: " + value
    assert "\\" not in decoded, "Resource path must use forward slashes: " + value
    result = (DATA / decoded).resolve()
    assert DATA.resolve() in result.parents, "Resource escapes data directory: " + value
    assert result.is_file(), "Missing resource: " + value
    return result


class Images(HTMLParser):
    def __init__(self):
        super().__init__()
        self.sources = []

    def handle_starttag(self, tag, attributes):
        if tag == "img":
            source = dict(attributes).get("src")
            assert source, "HTML image has no src"
            self.sources.append(source)


def normalized_text(value):
    return re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]*>", " ", value))).strip()


def main():
    catalog = read_json("catalog.json")
    trainer = read_json("trainer-data.json")
    reference = materials.check()
    originals = reference["lessons"]
    manifest = json.loads((ROOT / "tests/reference/assets/original-assets-manifest.json").read_text(encoding="utf-8"))

    phases = {phase["id"]: phase for phase in catalog["phases"]}
    assert len(phases) == len(catalog["phases"]), "Duplicate phase IDs"
    items = [item for phase in phases.values() for item in phase["items"]]
    records = items + catalog.get("extraPages", [])
    ids = [item["id"] for item in records]
    assert all(isinstance(value, str) and value for value in ids), "Empty item ID"
    assert len(ids) == len(set(ids)), "Duplicate item IDs"
    for phase in phases.values():
        assert [item["index"] for item in phase["items"]] == list(range(len(phase["items"]))), phase["id"]
    for category in catalog["categories"]:
        assert category["target_phase"] in phases, "Missing category target"
    assert catalog["defaultPhase"] in phases
    for alias, target in catalog.get("phaseAliases", {}).items():
        assert alias and target in phases, "Invalid phase alias: " + alias

    assert len(records) == 745
    assert sum(bool(item.get("four")) for item in records) == 30
    assert sum(bool(item.get("five")) for item in records) == 33
    assert len(phases["BLIND_5X5"]["items"]) == 8
    assert sum(bool(i.get("nxn")) for i in records) == 35
    assert len(phases["BLIND_NXN"]["items"]) == 9
    pocket = [p for p in phases.values() if p.get("pocket")]
    assert len(pocket) == 14 and sum(len(p["items"]) for p in pocket) == 181
    assert all(i["module"] == "TwistForge" and i["summary"].strip() for p in pocket for i in p["items"])
    assert not any(i["path"].startswith("images/main_2x2/") for i in manifest)
    retired = reference.get("retired", [])
    assert sum(item.get("module") == "TwistForge" for item in records) == 443 + len(retired)
    blind_entry = phases["MAIN3X3"]["items"][4]
    assert blind_entry["id"] == "MAIN3X3-4" and blind_entry["target_phase"] == "BLIND"
    assert blind_entry["module"] == "TwistForge"
    lessons = phases["BLIND"]["items"]
    assert [item["id"] for item in lessons] == [f"BLIND-{i}" for i in range(39)]
    assert all(item["kind"] == "article" and item["module"] == "TwistForge" and item["summary"].strip() for item in lessons)
    pages = []
    image_count = 0
    for item in records:
        assert item["title"].strip(), "Empty item title: " + item["id"]
        if item.get("module") == "TwistForge":
            assert not {"html", "icon", "videoId", "source_offset", "source_html_sha256"} & item.keys(), item["id"]
            if item["kind"] == "submenu":
                assert item["target_phase"] in phases
            continue
        local_file(item["icon"])
        if item["kind"] == "submenu":
            assert item["target_phase"] in phases, "Missing submenu target: " + item["id"]
            continue
        assert item.get("html"), "Empty content: " + item["id"]
        offset = item["source_offset"]
        assert isinstance(offset, int) and item["id"] in originals, "Missing source: " + item["id"]
        text_hash = sha256(normalized_text(item["html"]).encode("utf-8")).hexdigest()
        assert text_hash == originals[item["id"]]["visibleTextSha256"], "Source text changed: " + item["id"]
        parser = Images()
        parser.feed(item["html"])
        for image in parser.sources:
            local_file(image)
            image_count += 1
        if item.get("videoId"):
            assert re.fullmatch(r"[A-Za-z0-9_-]{11}", item["videoId"]), "Invalid video ID: " + item["id"]
        pages.append(item)

    reached = set()
    pending = [category["target_phase"] for category in catalog["categories"]]
    pending.append(catalog["toolsPhase"])
    while pending:
        phase_id = pending.pop()
        if phase_id in reached:
            continue
        reached.add(phase_id)
        pending.extend(item["target_phase"] for item in phases[phase_id]["items"] if item["kind"] == "submenu")
    assert reached == set(phases), "Unreachable phases: " + repr(sorted(set(phases) - reached))

    # The independent record hashes in materials.check cover the original content
    # hashes, offsets, titles, markup, video links, navigation and icon paths.
    # Several menu entries deliberately reuse a single source page.
    by_offset = {page["source_offset"]: page["source_html_sha256"] for page in pages}
    assert all(by_offset[page["source_offset"]] == page["source_html_sha256"] for page in pages)
    assert len(pages) == sum("visibleTextSha256" in row for row in originals.values())
    assert len(originals) + len(retired) == 302
    assert all(not row["path"].startswith(("images/main3x3/blind/", "images/azbuka/"))
               and row["path"] != "images/main3x3/main_5.png" for row in manifest)
    for entry in trainer["pll"]:
        local_file(entry["image"])
    for layer in trainer["azbuka"]["layerPaths"]:
        local_file(layer)

    groups = trainer["notation"]
    assert len(groups) == 11 and len({group["id"] for group in groups}) == 11
    assert [len(group["items"]) for group in groups] == [36, 45, 57, 2, 8, 4, 16, 22, 4, 12, 6]
    moves = 0
    for group in groups:
        for item in group["items"]:
            assert isinstance(item["move"], str) and item["move"].strip() and "@string/" not in item["move"], "Unresolved notation move"
            assert set(item) == {"move"}, "Remove imported labels and icons from 3D notation"
            moves += 1
    assert moves == 212
    print(f"Catalog tests passed: {len(phases)} phases, {len(records)} records, {len(by_offset)} HTML pages, 181 pocket entries and 39 original blind lessons, {len(manifest)} asset hashes, {image_count} image references, {moves} notation moves.")


if __name__ == "__main__":
    main()
