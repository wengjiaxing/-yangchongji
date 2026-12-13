"""查询已有 3D job 直到完成，下载结果文件到 assets/g3d/。
用法: MM_TOKEN=<token> python tools/fetch3d.py <job_id> <输出名>
"""
import sys, os, importlib.util, json, time

SKILL = r"E:/Program Files/WorkBuddy/versions/5.12.3/resources/app.asar.unpacked/resources/plugins/workbuddy-builtin/skills/buddy-multimodal-generation/scripts/buddy-multimodal-generation.py"
TOKEN = os.environ.get("MM_TOKEN", "")
job_id, out_name = sys.argv[1], sys.argv[2]

spec = importlib.util.spec_from_file_location("mmgen", SKILL)
mm = importlib.util.module_from_spec(spec); spec.loader.exec_module(mm)
cfg = mm._PROVIDER_MAP["3d"]; ep = mm._DEFAULT_ENDPOINT

def query():
    return mm._call_api(ep, cfg["provider"], cfg["service"], cfg["version"],
                        cfg["query_action"], {"JobId": job_id}, TOKEN)

deadline = time.time() + 600
last = None
while time.time() < deadline:
    r = query()
    st = r.get("Status", "")
    last = r
    print("[STATUS]", job_id, st, "files=", len(r.get("ResultFile3Ds") or []), file=sys.stderr)
    if st in ("DONE", "FAIL") or r.get("JobStatusCode") in (5, 4):
        break
    time.sleep(5)

print("[FINAL]", json.dumps(last, ensure_ascii=False)[:1500], file=sys.stderr)

files = last.get("ResultFile3Ds") or []
if not files:
    print(json.dumps({"job_id": job_id, "status": last.get("Status"), "error": "no files"})); sys.exit(0)

OUTDIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "g3d")
os.makedirs(OUTDIR, exist_ok=True)
import requests
saved = []
for i, f in enumerate(files):
    url = f.get("Url") or f.get("url") or f.get("FileUrl")
    if not url: continue
    name = f.get("FileName", "") or ""
    ext = ".glb" if ".glb" in (name + url).lower() else (".obj" if ".obj" in (name+url).lower() else (".png" if ".png" in (name+url).lower() else ".bin"))
    dst = os.path.join(OUTDIR, out_name + ("_p%d" % i if ext not in (".glb",) else "") + ext)
    try:
        resp = requests.get(url, timeout=120); resp.raise_for_status()
        with open(dst, "wb") as fh: fh.write(resp.content)
        saved.append({"file": dst, "bytes": len(resp.content)})
    except Exception as e:
        saved.append({"file": dst, "error": str(e), "url": url[:120]})
print(json.dumps({"job_id": job_id, "status": last.get("Status"), "saved": saved}, ensure_ascii=False))
