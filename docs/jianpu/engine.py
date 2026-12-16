import json
from io import BytesIO

import numpy as np
from PIL import Image, ImageOps

from line_page import read_page
from line_read import add_notation
from line_vision import Templates

templates = {}
with np.load('templates.npz', allow_pickle=False) as data:
    for key in data.files:
        name, label = key.split(':', 1)
        templates.setdefault(name, Templates()).examples[label] = list(data[key])


def recognize(buffer):
    try:
        with Image.open(BytesIO(buffer.to_bytes()), formats=('PNG', 'JPEG')) as raw:
            if raw.width * raw.height > 24_000_000:
                return json.dumps(dict(error='图片不能超过 2400 万像素。'))
            if getattr(raw, 'n_frames', 1) != 1:
                return json.dumps(dict(error='请选择单张 PNG 或 JPEG 图片。'))
            image = ImageOps.exif_transpose(raw).convert('RGB')
    except (Image.DecompressionBombError, OSError, ValueError, SyntaxError):
        return json.dumps(dict(error='无法读取图片，请选择有效的 PNG 或 JPEG。'))
    result = read_page(image, templates)
    add_notation(result)
    return json.dumps(dict(result, image_size=image.size))
