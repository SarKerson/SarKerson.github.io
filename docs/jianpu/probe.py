"""Replay the article's position sweep and three occlusion tests with the Pages engine.

Run python docs/jianpu/probe.py > probe.json with NumPy, Pillow and OpenCV.
The sweep samples candidate dot centres on a 4 px grid, one copy per full page.
"""
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import cv2
import numpy as np
from PIL import Image, ImageOps


def experiment(engine, assets):
    from line_vision import _parts, _feature

    cv2.setNumThreads(1)
    image = Image.open(assets / 'sample.png').convert('RGB')
    original = np.array(image)

    def read(page):
        return engine.read_page(Image.fromarray(page), engine.templates)

    baseline = read(original)
    row = baseline['row_boxes'][0]
    # Reproduce the padded coordinate system in line_page._objects_in_row.
    ink, _ = _parts(ImageOps.expand(image.crop(row).convert('L'), 12, 255), bias=22)
    x, y, right, bottom = next(o['box_xyxy'] for o in baseline['objects']
                                if o['kind'] == 'digit' and o['events'] == [4])
    feature = _feature(ink, (x-row[0]+12, y-row[1]+12, right-row[0]+12, bottom-row[1]+12))
    scores = {k: round(float(max(np.dot(f, feature) for f in examples)), 5)
              for k, examples in engine.templates['glyph'].examples.items() if k.isdigit()}

    cases = {}
    for name, region in [('original', None), ('underline', (296, 396, 449, 402)),
                         ('hold', (646, 358, 695, 364)), ('lower', (422, 416, 431, 425))]:
        page = original.copy()
        if region:
            x, y, right, bottom = region
            page[y:bottom, x:right] = 255
        result = read(page)
        cases[name] = dict(bar=result['body_jpt'].split('|')[1].split(), status=result['status'])

    blank = original.copy()
    blank[416:425, 422:431] = 255
    dot = original[416:425, 422:431]
    codes = {'6@0:1/8': '.', '6@-1:1/8': 'L', '6@1:1/8': 'H', '6@0:3/16': 'D'}

    def measure(x, y):
        trial = blank.copy()
        patch = trial[y-4:y+5, x-4:x+5]
        if patch.min() < 128:
            return ' '  # Avoid overwriting existing strokes.
        patch[:] = dot
        text = read(trial)['body_jpt']
        bar = text.split('|')[1].split() if text else []
        return codes.get(bar[3], 'x') if len(bar) == 5 else 'x'

    sweep = [''.join(measure(x, y) for x in range(354, 503, 4)) for y in range(296, 449, 4)]
    return dict(scores=scores, cases=cases, codes=codes, sweep=sweep)


if __name__ == '__main__':
    assets = Path(__file__).resolve().parents[2] / 'pages/jianpu'
    with TemporaryDirectory() as tmp:
        with ZipFile(assets / 'engine.zip') as archive:
            archive.extractall(tmp)
        sys.path.insert(0, tmp)
        previous = os.getcwd()
        try:
            os.chdir(tmp)
            import engine
            print(json.dumps(experiment(engine, assets), indent=2))
        finally:
            os.chdir(previous)
