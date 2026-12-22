# -*- coding: utf-8 -*-
"""
把多文件版重新打包成单文件 index.html（手机 WorkBuddy 内置预览可直接打开）。

用法：  python build-standalone.py

流程：
  1. 从 assets/manifest.js 读取唯一 JS 清单（与多文件版 document.write 同源）
  2. 从 index.multifile.html 读取原始 HTML，把清单内 JS 内联替换 document.write 块
  3. 注入「资源内联层」：运行时图片转 base64 data URL，拦截 Image.src
  4. 输出 index.html

改完 rpg.js / scene3d.js / index.multifile.html 后，务必重跑本脚本。
"""
import io, os, base64, json, re

BASE = os.path.dirname(os.path.abspath(__file__))

def read(rel):
    return io.open(os.path.join(BASE, rel), encoding='utf-8').read()

# 唯一真源：assets/manifest.js（多文件版运行时加载与单文件版内联共用）
_manifest = read('assets/manifest.js')
JS_FILES = re.findall(r"'([^']+\.js)'", _manifest.split('window.__BUILD_MANIFEST__', 1)[1])
assert JS_FILES, 'assets/manifest.js 未声明 window.__BUILD_MANIFEST__'

# 运行时会加载的图片（scene3d.js 动态 + index.html 静态 + NPC）
IMG = set()
for k in ['osmanthus', 'bamboo', 'ferns', 'rocks']:
    IMG.add('assets/nature/' + k + '.png')
IMG.add('assets/ghibli/sky.jpg')
for k in ['house', 'hero', 'tree']:
    IMG.add('assets/ghibli/' + k + '.png')
for k in ['house1', 'house2', 'house3']:
    IMG.add('assets/ghibli/houses/' + k + '.png')
for k in ['front', 'back', 'side']:
    IMG.add('assets/ghibli/views/' + k + '.png')
for k in ['npc_boy', 'npc_grandma', 'npc_dog', 'npc_cat']:
    IMG.add('assets/ghibli/npc/' + k + '.png')
for k in ['caiyuan', 'daotian', 'laoqiang', 'chitang', 'guanmu']:
    IMG.add('assets/spots/' + k + '.jpg')
IMG.add('assets/tiles/kenney-town.png')
IMG.add('assets/g3d/ground-watercolor.jpg')

MIME = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp'}

def build():
    html = read('index.multifile.html')
    # 单文件版不依赖外部清单脚本（清单已用于内联）
    html = html.replace('<script src="assets/manifest.js"></script>\n', '')

    # ---- 1. 内联 JS ----
    chunks = []
    for f in JS_FILES:
        s = read(f)
        assert '</script' not in s.lower(), '不安全的内联（含 </script）：' + f
        chunks.append('/* ===== ' + f + ' (inlined) ===== */\n' + s)
    inline = '\n'.join(chunks)

    start = '<script>\n// 场景引擎开关：默认 2.5D'
    i = html.find(start)
    assert i >= 0, '找不到 document.write 脚本块起点'
    end = '})();\n</script>'
    j = html.find(end, i)
    assert j >= 0, '找不到 document.write 脚本块终点'
    j += len(end)
    new_block = (
        '<script>\n/* ===== 场景引擎与RPG逻辑已内联：单文件版，手机内置预览直接打开即可运行 ===== */\n'
        + inline + '\n</script>\n'
        + '<script>\n/* 可选实验功能按需外部加载，默认关闭，不影响单文件运行 */\n'
        + '(function(){\n'
        + '  var q=new URLSearchParams(location.search);\n'
        + '  if(q.get("g3d")==="1"){\n'
        + '    document.write(\'<script src="assets/vendor/three/GLTFLoader.js"><\\/script>\');\n'
        + '    document.write(\'<script src="g3d-demo.js"><\\/script>\');\n'
        + '  }\n'
        + '})();\n</script>'
    )
    html = html[:i] + new_block + html[j:]

    # ---- 2. 图片内联层 ----
    mapping, total, missing = {}, 0, []
    for p in sorted(IMG):
        full = os.path.join(BASE, p)
        if not os.path.isfile(full) or os.path.getsize(full) == 0:
            missing.append(p)
            continue
        ext = os.path.splitext(p)[1].lower()
        b64 = base64.b64encode(open(full, 'rb').read()).decode('ascii')
        mapping[p] = 'data:' + MIME.get(ext, 'image/png') + ';base64,' + b64
        total += len(mapping[p])
    payload = json.dumps(mapping, ensure_ascii=False, separators=(',', ':'))
    patch = '''<script>
/* ===== 资源内联层：外部图片映射为 data URL，手机直接打开也能显示 ===== */
(function(){
  var MAP=%s;
  var proto=Image.prototype;
  var desc=Object.getOwnPropertyDescriptor(proto,'src');
  if(desc && desc.set){
    Object.defineProperty(proto,'src',{
      configurable:true, enumerable:true,
      get:function(){ return desc.get.call(this); },
      set:function(v){
        try{ if(typeof v==='string' && MAP[v]) v=MAP[v]; }catch(e){}
        desc.set.call(this,v);
      }
    });
  }
  window.__INLINE_ASSETS__=MAP;
})();
</script>
''' % payload
    idx = html.find('<script')
    assert idx > 0, '找不到插入点'
    html = html[:idx] + patch + html[idx:]

    out = os.path.join(BASE, 'index.html')
    io.open(out, 'w', encoding='utf-8').write(html)
    print('OK: index.html %.2f MB | 内联图片 %d 张 (%.2f MB) | 缺失 %d' % (
        len(html.encode('utf-8')) / 1048576.0, len(mapping), total / 1048576.0, len(missing)))
    if missing:
        for m in missing:
            print('  MISSING:', m)

if __name__ == '__main__':
    build()
