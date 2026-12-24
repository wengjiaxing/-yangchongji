"""把 E1 产出的 JSON 清单内联为浏览器预览用的 JS 映射，避免 file:// 下 fetch 的 CORS 限制。
仅 wx-game/browser-only/ 使用，不进入微信代码包（project.config.json packOptions.ignore）。"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WX = ROOT / "wx-game"
OUT = WX / "browser-only" / "json-shim.js"
PATHS = [
    "assets/wx/main/manifest.json",
    "assets/wx/subpackages/art-bugs/atlas-map.json",
    "assets/wx/subpackages/art-props/atlas-map.json",
]

data = {}
for rel in PATHS:
    p = WX / rel
    data[rel] = json.loads(p.read_text(encoding="utf-8"))

OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(
    "/* 自动生成：浏览器预览 JSON 映射，不进入微信代码包 */\n"
    "window.YCJ_JSON = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n",
    encoding="utf-8",
)
print("wrote", OUT, OUT.stat().st_size, "bytes")
