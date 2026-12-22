# -*- coding: utf-8 -*-
"""从 city-plan-data.json 重建分层 SVG 与可拖拽规划编辑器（单文件）。

用法：python tools/build-city-plan-editor.py
链路：city-plan-data.json -> gen-city-plan.py (full/detail) -> city-plan-editor.html
"""
import json
import os
import subprocess
import sys

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(BASE, 'tools'))

subprocess.check_call([sys.executable, os.path.join(BASE, 'tools', 'gen-city-plan.py'), 'full'], cwd=BASE)
subprocess.check_call([sys.executable, os.path.join(BASE, 'tools', 'gen-city-plan.py'), 'detail'], cwd=BASE)

with open(os.path.join(BASE, 'city-plan-data.json'), encoding='utf-8') as f:
    plan = json.load(f)
with open(os.path.join(BASE, 'city-plan-v1.svg'), encoding='utf-8') as f:
    svg = f.read()
with open(os.path.join(BASE, 'tools', 'city-plan-editor.template.html'), encoding='utf-8') as f:
    tpl = f.read()

html = tpl.replace('__PLAN_JSON__', json.dumps(plan, ensure_ascii=False)).replace('__PLAN_SVG__', svg)
assert '__PLAN_JSON__' not in html and '__PLAN_SVG__' not in html
out = os.path.join(BASE, 'city-plan-editor.html')
with open(out, 'w', encoding='utf-8') as f:
    f.write(html)
print('city-plan-editor.html %d bytes | %d layers | %d objects' % (
    len(html.encode('utf-8')), len(plan['layers']), len(plan['objects'])))
