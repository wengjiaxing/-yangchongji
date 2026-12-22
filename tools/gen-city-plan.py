# -*- coding: utf-8 -*-
"""生成无文字主城规划示意图（分层、可编辑 SVG）。

唯一数据真源：city-plan-data.json
用法：python tools/gen-city-plan.py [full|detail]
  full   -> city-plan-v1.svg (1800x1300)
  detail -> city-plan-v1-detail.svg (中心区放大)

输出中每个图层为 <g id="layer-xxx" data-layer="xxx">，每个可编辑对象为
<g id="obj-xxx" data-id="xxx" data-layer="xxx" transform="translate(dx,dy)">，
可直接拖入 Ardot / Figma / Illustrator 按层编辑，也可由 city-plan-editor.html 拖拽改坐标。
"""
import json
import math
import os
import random
import sys

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(BASE, 'city-plan-data.json'), encoding='utf-8') as f:
    PLAN = json.load(f)

W, H = PLAN['canvas']['w'], PLAN['canvas']['h']
MODE = sys.argv[1] if len(sys.argv) > 1 else 'full'
if MODE == 'detail':
    OUT_W, OUT_H = 1680, 1080
    VIEW = (340, 260, 1120, 720)
    OUT_NAME = 'city-plan-v1-detail.svg'
else:
    OUT_W, OUT_H = W, H
    VIEW = (0, 0, W, H)
    OUT_NAME = 'city-plan-v1.svg'

random.seed(20261215)
P = []
LAYER_BUF = {}
CURRENT_LAYER = None

INK = "#2c3a38"
GRASS = "#dbe7c8"
ROAD = "#e9dfc7"
ROAD_D = "#cdbf9e"
STONE = "#d6ddd2"
WALL = "#efe2bf"
WATER = "#8fc1c9"
WATER_D = "#6fa7b2"
GOLD = "#d4af37"


def add(s):
    P.append(s)


def layer_add(s):
    LAYER_BUF.setdefault(CURRENT_LAYER, []).append(s)


def ellipse(cx, cy, rx, ry, fill, opacity=1, stroke=None, sw=0, extra=""):
    st = ' stroke="%s" stroke-width="%s"' % (stroke, sw) if stroke else ''
    return '<ellipse cx="%.1f" cy="%.1f" rx="%.1f" ry="%.1f" fill="%s" opacity="%.2f"%s %s/>' % (
        cx, cy, rx, ry, fill if fill is not None else 'none', opacity, st, extra)


def rect(x, y, w, h, fill, opacity=1, stroke=None, sw=0, rx=0):
    st = ' stroke="%s" stroke-width="%s"' % (stroke, sw) if stroke else ''
    rr = ' rx="%s"' % rx if rx else ''
    return '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" opacity="%.2f"%s%s/>' % (
        x, y, w, h, fill if fill is not None else 'none', opacity, st, rr)


def path(d, fill="none", stroke=None, sw=0, opacity=1, extra=""):
    st = ' stroke="%s" stroke-width="%s"' % (stroke, sw) if stroke else ''
    return '<path d="%s" fill="%s"%s opacity="%.2f" %s/>' % (d, fill, st, opacity, extra)


def circle(cx, cy, r, fill, opacity=1, stroke=None, sw=0, extra=""):
    st = ' stroke="%s" stroke-width="%s"' % (stroke, sw) if stroke else ''
    return '<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" opacity="%.2f"%s %s/>' % (
        cx, cy, r, fill if fill is not None else 'none', opacity, st, extra)


def polygon(pts, fill, stroke=None, sw=0, opacity=1):
    st = ' stroke="%s" stroke-width="%s"' % (stroke, sw) if stroke else ''
    d = ' '.join('%.1f,%.1f' % p for p in pts)
    return '<polygon points="%s" fill="%s"%s opacity="%.2f"/>' % (d, fill, st, opacity)


def shadow(cx, cy, rx, ry, op=0.14):
    return ellipse(cx, cy + 8, rx, ry, INK, op)


def icon_mark(kind, x, y, col):
    if kind == 'sword':
        add(polygon([(x - 3, y - 11), (x + 3, y - 11), (x + 2, y + 4), (x - 2, y + 4)], '#f5f2e6', stroke=INK, sw=1))
        add(path('M%d %d H%d' % (x - 8, y + 5, x + 8), stroke='#f5f2e6', sw=3))
    elif kind == 'needle':
        add(path('M%d %d L%d %d' % (x - 8, y + 9, x + 7, y - 10), stroke='#f5f2e6', sw=3))
        add(ellipse(x - 9, y + 10, 4, 3, 'none', stroke='#f5f2e6', sw=2))
    elif kind == 'ring':
        add(circle(x, y, 10, 'none', stroke='#f5f2e6', sw=4))
        add(circle(x, y - 11, 3, '#f5f2e6'))
    elif kind == 'sack':
        add(polygon([(x - 10, y + 10), (x - 7, y - 5), (x + 7, y - 5), (x + 10, y + 10)], '#f5f2e6', stroke=INK, sw=1))
        add(path('M%d %d Q%d %d %d %d' % (x - 6, y - 5, x, y - 15, x + 6, y - 5), stroke='#f5f2e6', sw=2))
    elif kind == 'potion':
        add(rect(x - 7, y - 10, 14, 6, '#f5f2e6', stroke=INK, sw=1))
        add(polygon([(x - 10, y - 3), (x + 10, y - 3), (x + 7, y + 11), (x - 7, y + 11)], '#f5f2e6', stroke=INK, sw=1))
        add(rect(x - 7, y + 4, 14, 7, col))
    elif kind == 'cup':
        add(rect(x - 9, y - 6, 15, 16, '#f5f2e6', stroke=INK, sw=1))
        add(path('M%d %d Q%d %d %d %d' % (x + 6, y - 2, x + 15, y + 2, x + 6, y + 8), stroke='#f5f2e6', sw=3))
    elif kind == 'hammer':
        add(path('M%d %d L%d %d' % (x - 8, y + 10, x + 7, y - 8), stroke='#f5f2e6', sw=3))
        add(rect(x + 1, y - 15, 15, 8, '#f5f2e6', stroke=INK, sw=1))


def draw_road(o):
    x1, y1, x2, y2, w = o['x1'], o['y1'], o['x2'], o['y2'], o['w']
    add(path('M%d %d L%d %d' % (x1, y1, x2, y2), stroke=ROAD_D, sw=w + 12, extra='stroke-linecap="round"'))
    add(path('M%d %d L%d %d' % (x1, y1, x2, y2), stroke='url(#road)', sw=w, extra='stroke-linecap="round"'))


def draw_gate(o):
    gx, gy, rot = o['x'], o['y'], o.get('rot', 0)
    if rot:
        add(rect(gx - 46, gy - 74, 92, 148, '#dccda7', stroke=INK, sw=4, rx=5))
        add(polygon([(gx - 62, gy - 62), (gx - 62, gy + 62), (gx - 92, gy + 40), (gx - 92, gy - 40)], '#9c5b48', INK, 3))
    else:
        add(rect(gx - 74, gy - 46, 148, 92, '#dccda7', stroke=INK, sw=4, rx=5))
        add(polygon([(gx - 66, gy - 58), (gx + 66, gy - 58), (gx + 44, gy - 88), (gx - 44, gy - 88)], '#9c5b48', INK, 3))
    add(circle(gx, gy, 16, '#6b4a35', opacity=0.85))


def draw_plaza(o):
    cx, cy, r = o['x'], o['y'], o.get('r', 236)
    add(shadow(cx, cy + 6, r + 10, r - 4, 0.16))
    add(circle(cx, cy, r, 'url(#stone)', stroke=INK, sw=6))
    add(circle(cx, cy, 210, None, stroke='#b6c2b6', sw=4))
    add(circle(cx, cy, 150, '#e5e9dc', stroke='#b6c2b6', sw=3))
    for a in range(0, 360, 45):
        rad = math.radians(a)
        add(path('M%.1f %.1f L%.1f %.1f' % (cx + 152 * math.cos(rad), cy + 152 * math.sin(rad),
                                              cx + 208 * math.cos(rad), cy + 208 * math.sin(rad)),
                 stroke='#b6c2b6', sw=3))
    add(ellipse(cx, cy + 12, 82, 42, INK, 0.15))
    add(circle(cx, cy, 66, '#efe8d4', stroke=INK, sw=4))
    add(circle(cx, cy, 48, '#d9e3d8', stroke='#9bb09f', sw=3))
    add(polygon([(cx - 74, cy - 6), (cx + 74, cy - 6), (cx + 52, cy - 44), (cx - 52, cy - 44)], '#a95846', INK, 3))
    add(path('M%d %d L%d %d' % (cx - 52, cy - 26, cx + 52, cy - 26), stroke='#e2b08f', sw=3))
    for dx in (-38, 0, 38):
        add(rect(cx + dx - 5, cy + 2, 10, 40, '#b98a5c', stroke=INK, sw=2))
    add(circle(cx, cy + 24, 13, '#7fb3a6', stroke=INK, sw=3))
    for fx, fy in [(cx - 200, cy - 200), (cx + 200, cy - 200), (cx - 200, cy + 200), (cx + 200, cy + 200)]:
        add(ellipse(fx, fy, 40, 24, '#b9cf9f', stroke=INK, sw=2))
        for _ in range(7):
            add(circle(fx + random.uniform(-30, 30), fy + random.uniform(-15, 15), random.uniform(3, 6),
                       random.choice(['#e79aa6', '#f0c86b', '#e8e3d0', '#c6a1d6'])))


def draw_sect_yard(o):
    x, y, w, h = o['x'], o['y'], o['w'], o['h']
    add(rect(x, y, w, h, '#f0e6cb', stroke=INK, sw=5, rx=8))
    add(rect(x + 14, y + 14, w - 28, h - 28, 'url(#stone)', stroke='#c4b68f', sw=3))
    for yy in (y + 32, y + 87, y + 142):
        add(path('M%d %d H%d' % (x + 14, yy, x + w - 14), stroke='#c2cbbd', sw=2, opacity=0.6))
    add(rect(x + w / 2 - 20, y + h, 40, 30, '#8a6b45', stroke=INK, sw=3))
    add(circle(x + w / 2, y + h + 14, 5, GOLD))


def draw_hall(o):
    x, y, w, h = o['x'], o['y'], o['w'], o['h']
    roof, emblem = o['roof'], o['emblem']
    add(shadow(x + w / 2, y + h, w * 0.58, 16))
    add(rect(x, y + 16, w, h - 16, '#f3e8d0', stroke=INK, sw=3))
    add(polygon([(x - 12, y + 22), (x + w + 12, y + 22), (x + w - 6, y - 4), (x + 6, y - 4)], roof, INK, 3))
    add(path('M%d %d L%d %d' % (x + 6, y + 8, x + w - 6, y + 8), stroke='#f0d3b5', sw=2))
    add(rect(x + w / 2 - 12, y + h - 30, 24, 30, '#7b5b3c', stroke=INK, sw=2))
    for k in (0.2, 0.8):
        add(rect(x + w * k - 8, y + 34, 16, 16, '#cfe0d4', stroke=INK, sw=2))
    add(circle(x + w / 2, y + 34, 8, emblem, stroke=INK, sw=2))


def draw_building(o):
    x, y, w, h = o['x'], o['y'], o['w'], o['h']
    roof, emblem, kind = o['roof'], o.get('emblem'), o.get('kind')
    add(shadow(x + w / 2, y + h, w * 0.62, 18))
    add(rect(x, y + 18, w, h - 18, '#f2e7cf', stroke=INK, sw=3))
    add(polygon([(x - 14, y + 24), (x + w + 14, y + 24), (x + w - 4, y - 6), (x + 4, y - 6)], roof, INK, 3))
    add(path('M%d %d L%d %d' % (x + 4, y + 9, x + w - 4, y + 9), stroke='#f0d2b2', sw=2))
    for k in range(1, 5):
        xx = x + w * k / 5
        add(path('M%.1f %.1f L%.1f %.1f' % (xx, y + 1, xx, y + 22), stroke='#7b4b3b', sw=1, opacity=0.45))
    add(rect(x + w / 2 - 14, y + h - 34, 28, 34, '#8a6342', stroke=INK, sw=2))
    for k in (0.18, 0.82):
        add(rect(x + w * k - 9, y + 40, 18, 18, '#cfe0d4', stroke=INK, sw=2))
        add(path('M%.1f %.1f V%.1f' % (x + w * k, y + 41, y + 57), stroke='#8fa99a', sw=1.5))
    if kind:
        add(circle(x + w / 2, y + 33, 15, emblem or roof, stroke=INK, sw=2))
        icon_mark(kind, x + w / 2, y + 33, '#f5f2e6')
    for lx in (x + 16, x + w - 16):
        add(path('M%.1f %.1f V%.1f' % (lx, y + 24, y + 38), stroke=INK, sw=2))
        add(circle(lx, y + 43, 7, '#d85b45', stroke=INK, sw=2))
    if o.get('chimney'):
        add(rect(x + w - 30, y - 30, 16, 34, '#8d6a55', stroke=INK, sw=2))
    add(rect(x + w / 2 - 24, y + h, 48, 10, '#c8c4b0', stroke=INK, sw=1.5))


def draw_home(o):
    x, y, w, h, roof = o['x'], o['y'], 74, 64, o['roof']
    add(shadow(x + w / 2, y + h, w * 0.6, 12))
    add(rect(x, y + 12, w, h - 12, '#f0e6d2', stroke=INK, sw=2))
    add(polygon([(x - 9, y + 16), (x + w + 9, y + 16), (x + w - 3, y - 4), (x + 3, y - 4)], roof, INK, 2))
    add(rect(x + w / 2 - 9, y + h - 22, 18, 22, '#8a6342', stroke=INK, sw=1.5))
    for k in (0.22, 0.78):
        add(rect(x + w * k - 6, y + 28, 12, 12, '#cfe0d4', stroke=INK, sw=1.5))


def draw_npc(o):
    x, y, color = o['x'], o['y'], o['color']
    add(circle(x, y, 30, color, opacity=0.16, extra='filter="url(#glow)"'))
    add(circle(x, y, 22, color, stroke='#ffffff', sw=3))
    add(circle(x, y - 6, 5.5, '#fffaf0'))
    add(polygon([(x - 8, y + 13), (x + 8, y + 13), (x + 6, y + 2), (x - 6, y + 2)], '#fffaf0'))
    add(circle(x, y, 27, 'none', stroke=color, sw=2, opacity=0.7))


def draw_portal(o):
    x, y, col, accent = o['x'], o['y'], o['col'], o['accent']
    add(circle(x, y, 52, col, opacity=0.15, extra='filter="url(#glow)"'))
    add(path('M%d %d L%d %d L%d %d L%d %d Z' % (x - 36, y + 34, x - 36, y - 8,
                                                 x, y - 52, x + 36, y - 8), '#e9e0c6', stroke=INK, sw=4))
    add(path('M%d %d L%d %d L%d %d L%d %d' % (x - 24, y + 32, x - 24, y - 4,
                                               x, y - 38, x + 24, y - 4), stroke=col, sw=5))
    add(ellipse(x, y + 16, 24, 12, col, opacity=0.85))
    for r in (10, 18, 26):
        add(circle(x, y + 10, r, 'none', stroke=accent, sw=2, opacity=0.75))


def draw_stall(o):
    x, y, col = o['x'], o['y'], o['col']
    add(shadow(x, y + 14, 30, 10, 0.12))
    add(rect(x - 28, y, 56, 28, '#e5d6b4', stroke=INK, sw=2))
    add(polygon([(x - 36, y - 2), (x + 36, y - 2), (x + 28, y - 20), (x - 28, y - 20)], col, INK, 2))
    for k in range(4):
        add(rect(x - 28 + k * 15, y - 19, 7, 17, '#f6ebd4', opacity=0.7))
    for k in range(3):
        add(circle(x - 16 + k * 16, y + 10, 5, random.choice(['#c9845f', '#9dbf7d', '#d9b45c'])))


def draw_pin(o):
    x, y = o['x'], o['y']
    add(circle(x, y, 20, GOLD, opacity=0.18, extra='filter="url(#glow)"'))
    add(circle(x, y, 14, 'none', stroke=GOLD, sw=4))
    add(circle(x, y, 5, '#f7f1df', stroke=INK, sw=2))


def tree(x, y, s=1.0):
    layer_add(shadow(x, y + 6 * s, 16 * s, 6 * s, 0.12))
    layer_add(rect(x - 3 * s, y - 16 * s, 6 * s, 18 * s, '#8a6b4d'))
    layer_add(circle(x, y - 24 * s, 16 * s, '#6f9d6c'))
    layer_add(circle(x - 9 * s, y - 16 * s, 11 * s, '#82ae79'))
    layer_add(circle(x + 8 * s, y - 17 * s, 10 * s, '#90b880'))


DRAW = {
    'gate': draw_gate, 'road': draw_road, 'plaza': draw_plaza,
    'sect_yard': draw_sect_yard, 'hall': draw_hall, 'building': draw_building,
    'home': draw_home, 'npc': draw_npc, 'portal': draw_portal,
    'stall': draw_stall, 'pin': draw_pin
}
BY_LAYER = {}
for o in PLAN['objects']:
    BY_LAYER.setdefault(o['layer'], []).append(o)


# ----------  SVG 头与 defs ----------
add('<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="%d %d %d %d">' % (
    OUT_W, OUT_H, VIEW[0], VIEW[1], VIEW[2], VIEW[3]))
add('<defs>')
add('<pattern id="grass" width="28" height="28" patternUnits="userSpaceOnUse">'
    '<rect width="28" height="28" fill="%s"/><circle cx="5" cy="7" r="1.4" fill="#9fbf8f" opacity=".5"/>'
    '<circle cx="19" cy="20" r="1.1" fill="#a9c79a" opacity=".45"/></pattern>' % GRASS)
add('<pattern id="road" width="36" height="36" patternUnits="userSpaceOnUse">'
    '<rect width="36" height="36" fill="%s"/><path d="M0 35.5H36M35.5 0V36" stroke="#c7b897" stroke-width="1" opacity=".5"/></pattern>' % ROAD)
add('<pattern id="stone" width="34" height="34" patternUnits="userSpaceOnUse">'
    '<rect width="34" height="34" fill="%s"/><path d="M0 33.5H34M33.5 0V34" stroke="#a8b6ad" stroke-width="1.2" opacity=".55"/></pattern>' % STONE)
add('<linearGradient id="waterg" x1="0" y1="0" x2="0" y2="1">'
    '<stop offset="0" stop-color="%s"/><stop offset="1" stop-color="%s"/></linearGradient>' % (WATER, WATER_D))
add('<filter id="glow" x="-60%" y="-60%" width="220%" height="220%">'
    '<feGaussianBlur stdDeviation="7" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>')
add('<filter id="soft" x="-30%" y="-30%" width="160%" height="160%">'
    '<feGaussianBlur stdDeviation="2"/></filter>')
add('</defs>')


def flush_layer(lid):
    visible = next((l['visible'] for l in PLAN['layers'] if l['id'] == lid), True)
    disp = '' if visible else ' display="none"'
    out = ['<g id="layer-%s" data-layer="%s"%s>' % (lid, lid, disp)]
    out.extend(LAYER_BUF.get(lid, []))
    for o in BY_LAYER.get(lid, []):
        dx, dy = o.get('dx', 0), o.get('dy', 0)
        out.append('<g id="obj-%s" data-id="%s" data-layer="%s" data-type="%s" data-label="%s" transform="translate(%d,%d)">' % (
            o['id'], o['id'], lid, o['type'], o.get('label', ''), dx, dy))
        saved = P[:]
        del P[:]
        DRAW[o['type']](o)
        out.extend(P)
        del P[:]
        P.extend(saved)
        out.append('</g>')
    out.append('</g>')
    return '\n'.join(out)


# ----------  各层静态装饰 ----------
def decor_base():
    layer_add(rect(0, 0, W, H, '#eef3e4'))
    layer_add(rect(28, 28, W - 56, H - 56, 'url(#grass)', stroke='#b6c7a6', sw=3, rx=26))


def decor_walls():
    layer_add(rect(270, 240, 1260, 850, None, stroke=INK, sw=20, opacity=0.9))
    layer_add(rect(286, 256, 1228, 818, None, stroke='#f6ecd2', sw=7, opacity=0.8))
    for x in range(300, 1510, 62):
        layer_add(rect(x, 228, 34, 26, WALL, stroke=INK, sw=2))
        layer_add(rect(x, 1076, 34, 26, WALL, stroke=INK, sw=2))
    for y in range(270, 1060, 62):
        layer_add(rect(248, y, 26, 34, WALL, stroke=INK, sw=2))
        layer_add(rect(1526, y, 26, 34, WALL, stroke=INK, sw=2))
    for tx, ty in [(270, 240), (1530, 240), (270, 1090), (1530, 1090)]:
        layer_add(shadow(tx, ty + 20, 52, 20, 0.18))
        layer_add(rect(tx - 42, ty - 42, 84, 84, '#d9c9a2', stroke=INK, sw=4, rx=6))
        layer_add(polygon([(tx - 55, ty - 38), (tx + 55, ty - 38), (tx + 38, ty - 66), (tx - 38, ty - 66)], '#9c5b48', INK, 3))
        layer_add(path('M%d %d L%d %d' % (tx - 38, ty - 52, tx + 38, ty - 52), stroke='#e3b79a', sw=3))


def decor_sect():
    for lx in (876, 924):
        layer_add(rect(lx - 6, 418, 12, 36, '#a88455', stroke=INK, sw=2))
        layer_add(circle(lx, 442, 9, '#d85b45', stroke=INK, sw=2))


def decor_npcs():
    for tx, ty, tc in [(620, 700, '#9d8b70'), (1080, 700, '#9d8b70'), (760, 590, '#8d9a80'),
                       (1040, 770, '#8d9a80'), (590, 840, '#9d8b70'), (1210, 740, '#9d8b70')]:
        layer_add(circle(tx, ty, 12, tc, opacity=0.75))
        layer_add(circle(tx, ty - 3, 3.5, '#fffaf0'))


def decor_production():
    for i in range(46):
        bx = random.uniform(60, 240)
        by = random.uniform(280, 690)
        if abs(by - 470) < 70 and bx > 130:
            continue
        layer_add(shadow(bx, by, 8, 4, 0.1))
        layer_add(rect(bx - 2, by - 34, 4, 34, '#6f9e6a'))
        for k in range(3):
            layer_add(polygon([(bx - 2, by - 12 - k * 9), (bx - 15, by - 22 - k * 9), (bx + 9, by - 20 - k * 9)],
                              '#7fae72', opacity=0.9))
    layer_add(rect(60, 1010, 200, 230, 'url(#grass)', stroke=INK, sw=3, rx=6))
    for row in range(5):
        for col in range(4):
            fx, fy = 72 + col * 46, 1022 + row * 43
            layer_add(rect(fx, fy, 40, 36, '#a98a5d', stroke='#7e6847', sw=1.5))
            for k in range(4):
                layer_add(path('M%.1f %.1f V%.1f' % (fx + 6 + k * 9, fy + 5, fy + 31),
                               stroke=random.choice(['#8fbd72', '#a8c97e', '#d0b96b']), sw=2.5))
    for i in range(34):
        tx = random.uniform(1570, 1750)
        ty = random.uniform(280, 690)
        if abs(ty - 470) < 70 and tx < 1650:
            continue
        layer_add(shadow(tx, ty, 20, 8, 0.12))
        layer_add(rect(tx - 3, ty - 18, 6, 20, '#7b6247'))
        layer_add(circle(tx, ty - 28, 18, '#6d9468'))
        layer_add(circle(tx - 9, ty - 20, 13, '#7fa676'))
        layer_add(circle(tx + 9, ty - 22, 12, '#87ae79'))
    layer_add(path('M280 1152 C520 1120, 640 1180, 880 1150 S1240 1120, 1520 1160',
                   stroke=INK, sw=96, opacity=0.18, extra='stroke-linecap="round"'))
    layer_add(path('M280 1150 C520 1118, 640 1178, 880 1148 S1240 1118, 1520 1158',
                   stroke='url(#waterg)', sw=84, extra='stroke-linecap="round"'))
    for k in range(26):
        wx = 320 + k * 46
        wy = 1150 + 22 * math.sin(k * 0.7)
        layer_add(path('M%d %d q10 -5 20 0' % (wx, wy), stroke='#d7eef0', sw=2, opacity=0.7))
    layer_add(rect(846, 1110, 108, 82, '#c9b18a', stroke=INK, sw=4, rx=4))
    for k in range(7):
        layer_add(path('M%d 1114 V1190' % (854 + k * 15), stroke='#a88e68', sw=2))
    layer_add(circle(900, 1024, 26, '#7ba7c9', opacity=0.25, extra='filter="url(#glow)"'))
    layer_add(circle(900, 1024, 15, '#5f8fb8', stroke='#fff', sw=3))
    layer_add(polygon([(898, 1024), (898, 1012), (914, 1018), (898, 1025)], '#fffaf0'))


def decor_nature():
    for x in range(360, 1460, 96):
        for yy in (565, 795):
            if abs(x - 900) < 245 or abs(x - 485) < 80 or abs(x - 1255) < 80:
                continue
            tree(x + random.uniform(-8, 8), yy + random.uniform(-6, 6), random.uniform(0.8, 1.1))
    for y in range(310, 1040, 92):
        for xx in (510, 1290):
            if abs(y - 680) < 230 or abs(y - 650) < 80 or abs(y - 920) < 80:
                continue
            tree(xx + random.uniform(-8, 8), y + random.uniform(-6, 6), random.uniform(0.75, 1.0))
    layer_add(ellipse(1360, 390, 108, 62, '#b9cf9f', stroke=INK, sw=2))
    layer_add(ellipse(1360, 390, 84, 44, 'url(#waterg)', stroke=INK, sw=2))
    for k in range(5):
        layer_add(path('M%d %d q12 -6 24 0' % (1310 + k * 22, 390 + (k % 2) * 12), stroke='#d7eef0', sw=2, opacity=0.8))
    for tx, ty in [(1270, 340), (1450, 340), (1265, 440), (1455, 445), (1360, 320)]:
        tree(tx, ty, 0.9)
    for bx in range(320, 1490, 84):
        for by in (300, 1040):
            layer_add(circle(bx, by, 12, '#8ab17b', opacity=0.85))
            layer_add(circle(bx + 8, by + 4, 9, '#9cbd8b', opacity=0.85))
    for lx in range(340, 1470, 104):
        if abs(lx - 900) < 230:
            continue
        for ly in (610, 750):
            layer_add(path('M%d %d V%d' % (lx, ly, ly - 18), stroke=INK, sw=2))
            layer_add(circle(lx, ly - 22, 6, '#e8bd63', stroke=INK, sw=1.5))


def decor_compass():
    layer_add(circle(1680, 128, 58, '#f7f1df', stroke=INK, sw=3, opacity=0.95))
    layer_add(circle(1680, 128, 46, 'none', stroke='#b3a684', sw=2))
    layer_add(polygon([(1680, 74), (1692, 128), (1680, 118), (1668, 128)], '#c05748', INK, 2))
    layer_add(polygon([(1680, 182), (1692, 128), (1680, 138), (1668, 128)], '#8fa98b', INK, 2))
    layer_add(polygon([(1626, 128), (1680, 116), (1670, 128), (1680, 140)], '#d8bd77', INK, 2))
    layer_add(polygon([(1734, 128), (1680, 116), (1690, 128), (1680, 140)], '#d8bd77', INK, 2))
    layer_add(circle(1680, 128, 7, INK))
    layer_add(rect(28, 28, W - 56, H - 56, None, stroke=INK, sw=3, opacity=0.4, rx=26))


DECOR = {
    'base': decor_base, 'walls': decor_walls, 'sect': decor_sect,
    'npcs': decor_npcs, 'production': decor_production,
    'nature': decor_nature, 'compass': decor_compass
}

for l in PLAN['layers']:
    CURRENT_LAYER = l['id']
    if l['id'] in DECOR:
        DECOR[l['id']]()
    add(flush_layer(l['id']))

add('</svg>')
svg = '\n'.join(P)
assert '<text' not in svg and '>文字<' not in svg
with open(os.path.join(BASE, OUT_NAME), 'w', encoding='utf-8') as f:
    f.write(svg)
print('%s %d bytes | %d layers | %d editable objects' % (
    OUT_NAME, len(svg.encode('utf-8')), len(PLAN['layers']), len(PLAN['objects'])))
