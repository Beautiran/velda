"""Make flat 'guide' images (brick walls, flagstones) that ComfyUI repaints into detailed textures.
Run with ComfyUI's Python (it has Pillow + numpy):  <comfy .venv python> tools/make_inits.py
"""
import os
import random
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "art_raw", "init")
os.makedirs(OUT, exist_ok=True)


def bricks(name, palette, mortar, bw=128, bh=64, size=768, seed=1):
    rnd = random.Random(seed)
    im = Image.new("RGB", (size, size), mortar)
    d = ImageDraw.Draw(im)
    rows = size // bh
    for r in range(rows):
        off = (r % 2) * bw // 2
        for x in range(-off, size, bw):
            c = rnd.choice(palette)
            c = tuple(max(0, min(255, v + rnd.randint(-14, 14))) for v in c)
            d.rectangle([x + 4, r * bh + 4, x + bw - 4, r * bh + bh - 4], fill=c)
    return im


if __name__ == "__main__":
    bricks("redbrick", [(138, 58, 48), (160, 74, 58), (114, 44, 40)], (68, 32, 30)).save(os.path.join(OUT, "redbrick.png"))
    print("ok")
