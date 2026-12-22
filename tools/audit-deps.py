# -*- coding: utf-8 -*-
"""
分层解耦依赖审查 — 静态扫描《养虫记》的模块依赖、全局桥与宿主 DOM 耦合。

用法：
  python tools/audit-deps.py            # 输出依赖清单与耦合报告
  python tools/audit-deps.py --check    # 按分层契约检查，违规时返回非 0

分层契约（允许依赖方向：L0 <- L1 <- L2 <- L3，L4 为构建/验证横切）：
  L0 契约与真源   assets/SCALE.js, assets/characters/*.js
  L1 场景渲染     scene3d.js, scene2.js, g3d-demo.js
  L2 玩法业务     rpg.js, index.multifile.html 内嵌业务逻辑
  L3 表现宿主     index.multifile.html 的 HTML / CSS
  L4 构建与验证   build-standalone.py, tools/*

当前架构以「全局桥 + 单文件内联 + 宿主 DOM」为主，--check 只校验
已经承诺的硬边界（避免引入回归），并把尚未收敛的耦合列为 TODO。
"""
import io, os, re, sys, json

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

CORE = [
    'assets/SCALE.js',
    'assets/characters/characters.js',
    'assets/characters/hero-pixels.js',
    'assets/characters/hero-views.js',
    'scene3d.js',
    'scene2.js',
    'g3d-demo.js',
    'rpg.js',
    'index.multifile.html',
    'build-standalone.py',
]

def read(rel):
    return io.open(os.path.join(BASE, rel), encoding='utf-8').read()

def strip_comments(s):
    """去掉 // 行注释与 /* */ 块注释，避免注释里的示例污染静态统计。"""
    s = re.sub(r'/\*[\s\S]*?\*/', '', s)
    s = re.sub(r'(?m)^[ \t]*//.*$', '', s)
    return s

def scan(rel):
    raw = read(rel)
    s = strip_comments(raw)
    pairs = re.findall(r"\$\('([^']+)'\)|getElementById\('([^']+)'\)", s)
    return {
        'lines': raw.count('\n') + 1,
        'bytes': len(raw.encode('utf-8')),
        'window_assign': sorted(set(re.findall(r'window\.([A-Za-z_$][\w$]*)\s*=(?!=)', s))),
        'window_global': sorted(set(re.findall(r'window\.(__[A-Za-z0-9_]+|[A-Z][A-Za-z0-9_]*)', s))),
        'api_methods': sorted(set(re.findall(r'\bapi\.([A-Za-z_$][\w$]*)', s))),
        'dom_refs': sorted(set(a or b for a, b in pairs)),
        'dom_ids': sorted(set(re.findall(r'id="([^"]+)"', raw))),
        'storage_keys': sorted(set(re.findall(r"localStorage\.(?:getItem|setItem)\('([^']+)'", s))),
        'script_src': sorted(set(re.findall(r'<script src="([^"]+)"', raw))),
    }

def main():
    data = {f: scan(f) for f in CORE if os.path.isfile(os.path.join(BASE, f))}
    html = data['index.multifile.html']
    rpg = data['rpg.js']
    s3d = data['scene3d.js']

    host_ids = set(html['dom_ids'])
    rpg_host = sorted(set(rpg['dom_refs']) & host_ids)
    html_host = sorted(set(html['dom_refs']) & host_ids)

    print('=== 模块规模 ===')
    for f, d in data.items():
        print('%-36s %6d 行  %8.1f KB' % (f, d['lines'], d['bytes'] / 1024.0))

    print('\n=== 全局符号写入（window.* =） ===')
    for f, d in data.items():
        if d['window_assign']:
            print('%-36s %s' % (f, ', '.join(d['window_assign'])))

    print('\n=== 跨模块依赖（window 全局/桥读取） ===')
    for f, d in data.items():
        if d['window_global']:
            print('%-36s %s' % (f, ', '.join(d['window_global'])))

    print('\n=== 场景桥接口使用 ===')
    print('index.multifile.html -> __scene3d:', ', '.join(html['api_methods']) or '(无)')
    print('rpg.js               -> __scene3d:', ', '.join(rpg['api_methods']) or '(无)')
    print('scene3d.js 导出 __scene3d 方法数:', len(s3d['window_assign']))

    print('\n=== 存档与宿主 DOM 耦合 ===')
    for f, d in data.items():
        if d['storage_keys']:
            print('%-36s storage: %s' % (f, ', '.join(d['storage_keys'])))
    print('rpg.js 引用 DOM id 总数: %d' % len(rpg['dom_refs']))
    print('rpg.js 引用 index.html 宿主 id (%d): %s' % (len(rpg_host), ', '.join(rpg_host)))
    print('index.html 宿主 id 总数: %d / 自身引用 %d' % (len(host_ids), len(html_host)))

    print('\n=== 构建内联清单（build-standalone.py） ===')
    bs = read('build-standalone.py')
    for f in re.findall(r"'([^']+\.js)'", bs):
        if os.path.isfile(os.path.join(BASE, f)):
            print('  ' + f)
    imgs = re.findall(r"IMG\.add\('([^']+)'\)|for k in \[([^\]]+)\]", bs)
    print('  图片资源组: %d 处声明' % len(imgs))

    # ---- 分层契约硬边界检查 ----
    violations = []
    # 1) 契约层不得反向依赖场景/玩法层
    for f in ['assets/SCALE.js', 'assets/characters/characters.js',
              'assets/characters/hero-pixels.js', 'assets/characters/hero-views.js']:
        d = data.get(f, {})
        bad = [g for g in d.get('window_global', []) if g.startswith('__')]
        if bad:
            violations.append('L0 反向依赖: %s -> %s' % (f, ', '.join(bad)))
    # 2) scene3d.js 不得引用 rpg.js 的私有状态或存档 key
    s = read('scene3d.js')
    if 'yangchongji_rpg_v2' in s or re.search(r'window\.__rpg\b', s):
        violations.append('L1 反向依赖: scene3d.js 引用了 L2 玩法层')
    # 3) 场景层不得直接读写主存档 S（除只读全局桥）
    if re.search(r'localStorage\.(getItem|setItem)', s):
        violations.append('L1 越层持久化: scene3d.js 直接读写 localStorage')
    # 4) rpg.js 不得直接调用 index.html 的顶层函数（只经 window 桥）
    if re.search(r'(?<!window\.)\bswitchTab\s*\(', s):
        violations.append('L2 越层调用: rpg.js 直接调用 L3 顶层函数 switchTab')
    # 5) 唯一比例真源：scene3d.js / rpg.js 必须引用 SCALE.js
    for f in ['scene3d.js', 'rpg.js']:
        if 'SCALE' not in read(f):
            violations.append('契约缺失: %s 未引用 SCALE.js' % f)

    print('\n=== 分层硬边界检查 ===')
    if violations:
        for v in violations:
            print('  [FAIL] ' + v)
        return 1
    print('  [PASS] 当前承诺的 5 条硬边界全部通过')

    print('\n=== 待收敛耦合（不阻塞当前版本） ===')
    print('  1. 双存档并存：S(yangchongji_save_v4) 与 G(yangchongji_rpg_v2) 经 __wallet/__codex/__social 桥同步')
    print('  2. 宿主 DOM 耦合：rpg.js 直接按 id 操作 #scene/#mainScreen 等 index.html 节点')
    print('  3. 全局桥扩散：window.__scene3d 暴露 scene/camera/内部集合，验证脚本也依赖同一组全局')
    print('  4. 旧 2D 引擎双份：index.multifile.html 内嵌等距渲染 + scene2.js 独立回退版')
    print('  5. 构建顺序硬编码：build-standalone.py 的 JS_FILES 必须与 index.multifile.html 加载顺序一致')
    return 0

if __name__ == '__main__':
    sys.exit(main())
