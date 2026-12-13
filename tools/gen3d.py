"""包装 3D 生成：从本地图片读 base64，直接调官方脚本内部函数，
绕开命令行长度限制；提交后轮询到完成并把 GLB/预览下载到 assets/g3d/。
用法: MM_TOKEN=<token> python tools/gen3d.py <图片路径> <输出名> [模型版本] [生成类型]
"""
import sys, os, base64, importlib.util, json, time

SKILL = r"E:/Program Files/WorkBuddy/versions/5.12.3/resources/app.asar.unpacked/resources/plugins/workbuddy-builtin/skills/buddy-multimodal-generation/scripts/buddy-multimodal-generation.py"
TOKEN = os.environ.get("MM_TOKEN", "")
if not TOKEN:
    print("MM_TOKEN 未设置", file=sys.stderr); sys.exit(2)

spec = importlib.util.spec_from_file_location("mmgen", SKILL)
mm = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mm)

img_path, out_name = sys.argv[1], sys.argv[2]
model = sys.argv[3] if len(sys.argv) > 3 else "3.0"
gtype = sys.argv[4] if len(sys.argv) > 4 else "LowPoly"
prompt = sys.argv[5] if len(sys.argv) > 5 else ""

OUTDIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "g3d")
os.makedirs(OUTDIR, exist_ok=True)

with open(img_path, "rb") as f:
    b64 = base64.b64encode(f.read()).decode("ascii")

body = mm._build_3d_body(prompt=prompt, model=model, image_base64=b64,
                         generate_type=gtype, result_format=None)
cfg = mm._PROVIDER_MAP["3d"]
ep = mm._DEFAULT_ENDPOINT
submit = mm._call_api(ep, cfg["provider"], cfg["service"], cfg["version"],
                      cfg["submit_action"], body, TOKEN)
job_id = submit.get("JobId")
print("[INFO] job_id =", job_id, file=sys.stderr)
if not job_id:
    print(json.dumps(submit, ensure_ascii=False)); sys.exit(1)

result = mm._poll_job(ep, cfg["provider"], cfg["service"], cfg["version"],
                      cfg["query_action"], job_id, TOKEN, 5, 600)
out = mm._format_output(result, job_id=job_id)
print("[RESULT]", json.dumps(out, ensure_ascii=False)[:800], file=sys.stderr)

# 提取下载 URL 并存 GLB
urls = out.get("result_url")
if isinstance(urls, str): urls = [urls]
if not urls:
    print(json.dumps(out, ensure_ascii=False)); sys.exit(0)

import requests
saved = []
for i, u in enumerate(urls):
    u = u.get("Url") or u.get("url") if isinstance(u, dict) else u
    if not isinstance(u, str) or not u.startswith("http"): continue
    ext = ".glb" if ".glb" in u.lower() else (".obj" if ".obj" in u.lower() else ".png")
    name = out_name + ("_preview" if ext == ".png" else "") + ext
    dst = os.path.join(OUTDIR, name)
    try:
        r = requests.get(u, timeout=120); r.raise_for_status()
        with open(dst, "wb") as f: f.write(r.content)
        saved.append({"file": dst, "bytes": len(r.content)})
    except Exception as e:
        saved.append({"file": dst, "error": str(e)})

print(json.dumps({"job_id": job_id, "saved": saved}, ensure_ascii=False))
