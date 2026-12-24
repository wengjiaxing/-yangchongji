#!/usr/bin/env python3
"""Compress assets/v4 into WeChat Mini Game whitelist formats and split main/subpackages.

Outputs under assets/wx/:
  main/courtyard.jpg                     background JPEG, <= 600 KB
  main/manifest.json                     package manifest with byte sizes
  subpackages/art-bugs/bugs-atlas.png    PNG-8 atlas of 36 bug sprites
  subpackages/art-bugs/atlas-map.json    bug id -> atlas cell
  subpackages/art-props/props-atlas.png  PNG-8 atlas of 18 prop sprites
  subpackages/art-props/atlas-map.json   prop id -> atlas cell
  game.subpackages.draft.json            game.json subpackages declaration draft
"""
import json
import os
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "assets" / "v4"
OUT = ROOT / "assets" / "wx"
MAIN = OUT / "main"
SUB_BUGS = OUT / "subpackages" / "art-bugs"
SUB_PROPS = OUT / "subpackages" / "art-props"
WHITELIST = {".png", ".jpg", ".jpeg", ".gif", ".svg", ".js", ".json", ".mp3", ".wav", ".ttf", ".fnt", ".gz"}


def build_atlas(paths, cell, cols, dest, map_dest, key_fn):
    rows = (len(paths) + cols - 1) // cols
    atlas = Image.new("RGBA", (cell * cols, cell * rows), (0, 0, 0, 0))
    mapping = {}
    for i, p in enumerate(paths):
        im = Image.open(p).convert("RGBA")
        if im.size != (cell, cell):
            im = im.resize((cell, cell), Image.Resampling.LANCZOS)
        x, y = (i % cols) * cell, (i // cols) * cell
        atlas.alpha_composite(im, (x, y))
        mapping[key_fn(p)] = {"x": x, "y": y, "w": cell, "h": cell, "src": str(p.relative_to(ROOT)).replace("\\", "/")}
    quantized = atlas.quantize(colors=256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    quantized.save(dest, format="PNG", optimize=True)
    with open(map_dest, "w", encoding="utf-8") as f:
        json.dump({"cell": cell, "cols": cols, "rows": rows, "items": mapping}, f, ensure_ascii=False, indent=2)
    return dest.stat().st_size


def main():
    for d in (MAIN, SUB_BUGS, SUB_PROPS):
        d.mkdir(parents=True, exist_ok=True)

    # 1. Background: JPEG, adaptive size/quality to <= 600 KB
    bg = Image.open(SRC / "concept-courtyard.png").convert("RGB")
    bg_path = MAIN / "courtyard.jpg"
    best = None
    for width, quality in [(1536, 82), (1536, 76), (1280, 82), (1280, 76), (1024, 80), (960, 76)]:
        height = round(bg.height * width / bg.width)
        bg.resize((width, height), Image.Resampling.LANCZOS).save(
            bg_path, format="JPEG", quality=quality, optimize=True, progressive=True
        )
        size = bg_path.stat().st_size
        best = {"width": width, "height": height, "quality": quality, "bytes": size}
        if size <= 600 * 1024:
            break
    assert best["bytes"] <= 600 * 1024, f"background too large: {best}"

    # 2. Bug sprites: 36 x 128px -> 6x6 PNG-8 atlas
    bugs = sorted((SRC / "bugs").glob("bug-*.png"), key=lambda p: int(p.stem.split("-")[1]))
    assert len(bugs) == 36, f"expected 36 bugs, got {len(bugs)}"
    bugs_bytes = build_atlas(
        bugs, 128, 6, SUB_BUGS / "bugs-atlas.png", SUB_BUGS / "atlas-map.json",
        lambda p: str(int(p.stem.split("-")[1]))
    )

    # 3. Prop sprites: 18 x 160px -> 6x3 PNG-8 atlas
    props = sorted((SRC / "props").glob("*.png"), key=lambda p: p.name)
    assert len(props) == 18, f"expected 18 props, got {len(props)}"
    props_bytes = build_atlas(
        props, 160, 6, SUB_PROPS / "props-atlas.png", SUB_PROPS / "atlas-map.json",
        lambda p: p.stem
    )

    # 4. Manifest and game.json subpackages draft
    files = sorted(p for p in OUT.rglob("*") if p.is_file() and p.name != "manifest.json" and not p.name.startswith("game."))
    manifest = {
        "main": [],
        "subpackages": {"art-bugs": [], "art-props": []},
        "total_bytes": 0,
    }
    for p in files:
        rel = str(p.relative_to(ROOT)).replace("\\", "/")
        size = p.stat().st_size
        assert p.suffix.lower() in WHITELIST, f"non-whitelist extension: {rel}"
        if rel.startswith("assets/wx/subpackages/art-bugs/"):
            manifest["subpackages"]["art-bugs"].append({"path": rel, "bytes": size})
        elif rel.startswith("assets/wx/subpackages/art-props/"):
            manifest["subpackages"]["art-props"].append({"path": rel, "bytes": size})
        else:
            manifest["main"].append({"path": rel, "bytes": size})
        manifest["total_bytes"] += size
    manifest["main_bytes"] = sum(x["bytes"] for x in manifest["main"])
    manifest["background"] = best
    manifest["bug_atlas_bytes"] = bugs_bytes
    manifest["prop_atlas_bytes"] = props_bytes
    with open(MAIN / "manifest.json", "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    draft = {"subpackages": [
        {"name": "art-bugs", "root": "assets/wx/subpackages/art-bugs/"},
        {"name": "art-props", "root": "assets/wx/subpackages/art-props/"},
    ]}
    with open(OUT / "game.subpackages.draft.json", "w", encoding="utf-8") as f:
        json.dump(draft, f, ensure_ascii=False, indent=2)

    print(json.dumps({
        "background": best,
        "bug_atlas_bytes": bugs_bytes,
        "prop_atlas_bytes": props_bytes,
        "main_bytes": manifest["main_bytes"],
        "total_bytes": manifest["total_bytes"],
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
