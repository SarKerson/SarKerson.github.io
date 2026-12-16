"""Build the standalone Pages workbench from a sibling jianpu-eval checkout."""
import inspect
import sys
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED, ZipInfo

import numpy as np

site = Path(__file__).resolve().parents[2]
src = site.parent / 'jianpu-eval'
out = site / 'pages/jianpu'
sys.path.insert(0, str(src))
import line_read
import web_app

# Only include the inference path, without the desktop CLI and Ollama imports.
model = line_read.train_templates(src / 'runs/line_dataset/manifest.jsonl')
features = BytesIO()
np.savez(features, **{f'{name}:{label}': examples
                      for name, bank in model.items()
                      for label, examples in bank.examples.items()})
compiler = """from collections import Counter, defaultdict
from fractions import Fraction
from protocol import Event, KEYS, Score, parse
"""
for key in ('MARKS', 'METERS'):
    compiler += f'{key} = {sorted(getattr(line_read, key))!r}\n'
for fn in (line_read.midpoint, line_read._body_bars, line_read.complete,
           line_read.resolve, web_app.add_notation):
    compiler += '\n' + inspect.getsource(fn)

with ZipFile(out / 'engine.zip', 'w') as archive:
    def put(name, data):
        archive.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED)
    protocol = (src / 'protocol.py').read_text()
    put('protocol.py', protocol[:protocol.index('def _move(')])
    vision = (src / 'line_vision.py').read_text()
    put('line_vision.py', vision[:vision.index('def _add_header(')] + vision[vision.index('def read_header('):])
    for module in ('layout.py', 'line_page.py'):
        put(module, (src / module).read_bytes())
    put('line_read.py', compiler)
    put('templates.npz', features.getvalue())
    put('engine.py', Path(__file__).with_name('engine.py').read_bytes())

web = src / 'web'
# The public two-bar example is typeset separately from the desktop sample.
(out / 'styles.css').write_text((web / 'styles.css').read_text().replace(
    'url("/sample.png") -22px -49px / 430px', 'url("sample.png?v=autumn") -8px -17px / 300px'))
html = (web / 'index.html').read_text().replace('/styles.css', 'styles.css?v=autumn').replace('/app.js', 'app.js?v=autumn')
html = html.replace('src="/trace.html"', '').replace('href="/" aria-label="谱笺首页"', 'href="/tools/" aria-label="返回工具箱"')
html = html.replace('<div class="trace-tools">', '<div class="trace-tools"><a class="quiet-button" href="/tools/">返回工具箱</a>')
html = html.replace('上传一页简谱，逐行核对音符和演奏记号，导出可编辑的乐谱。',
                    '上传单声部简谱，逐行核对并导出 JPT。首次使用需联网加载识别引擎，图片留在浏览器内。')
html = html.replace('<span>单声部简谱</span>', '<a href="/2026/12/16/jianpu-in-browser/">阅读技术报告 ↗</a>')
html = html.replace('《小舟》 · 原创四行简谱', 'Autumn in New York · 前两小节')
(out / 'index.html').write_text(html)
js = (web / 'app.js').read_text()
start = js.index('    const response = await fetch("/api/recognize"')
end = js.index('    trace = reading.trace;', start)
js = js[:start] + """    const reading = await recognizeLocally(file, signal);
    if (operation !== current) return;
""" + js[end:]
js = js.replace('/sample.png', 'sample.png?v=autumn').replace('无法连接本机识别服务，请确认服务已启动后重试。', '加载失败，请检查网络后重试。')
js = js.replace('小舟.png', 'Autumn in New York.png')
(out / 'app.js').write_text(js + '\n' + Path(__file__).with_name('client.js').read_text())
