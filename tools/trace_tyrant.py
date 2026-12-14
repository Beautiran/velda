"""The Forge Tyrant was painted on a scene, not on white, so her outline is traced by hand and her flames are kept by
colour. Writes art_raw/mon_forgeTyrant.png with transparency (from art_raw/cand20_forgeTyrant_e.png).
    <comfy .venv python> tools/trace_tyrant.py
"""
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RAW = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "art_raw")

FIGURE = [(388, 62), (415, 78), (445, 61), (468, 68), (476, 88), (468, 115), (450, 125), (448, 103), (456, 88), (445, 90), (434, 110),
          (434, 128), (440, 165), (445, 203), (470, 200), (500, 235), (518, 270), (523, 303), (505, 306), (523, 350), (548, 353),
          (550, 410), (568, 485), (569, 505), (566, 522),                                                      # right arm and hand
          (550, 540), (580, 650), (603, 760), (623, 786), (638, 795), (648, 905), (618, 915), (600, 900), (575, 800), (594, 786),
          (586, 758), (558, 625), (538, 545), (524, 528), (510, 515),                                          # right tool
          (518, 630), (496, 636), (481, 670), (484, 695), (486, 730), (480, 780), (473, 850), (479, 900), (495, 936), (478, 944),
          (440, 943), (425, 925), (420, 870), (413, 740), (410, 700), (404, 650), (408, 612), (390, 604),     # right leg
          (375, 610), (363, 650), (355, 685), (345, 710), (343, 750), (329, 825), (330, 890), (328, 922), (295, 936), (228, 948),
          (222, 938), (246, 915), (270, 880), (278, 780), (270, 740), (267, 680), (265, 640), (280, 575), (290, 520),  # left leg
          (265, 522), (255, 548), (194, 748), (197, 762), (188, 782), (156, 894), (132, 902), (110, 898), (164, 748), (176, 744),
          (241, 545), (230, 520),                                                                              # left tool
          (228, 495), (245, 450), (243, 400), (245, 353), (270, 360), (280, 320), (295, 305), (264, 310), (273, 270), (280, 235),
          (315, 200), (334, 204), (325, 186), (338, 160), (343, 130), (320, 130), (300, 110), (297, 85), (310, 68), (335, 63),
          (360, 78)]
GAPS = [[(304, 360), (319, 312), (333, 366), (329, 386), (309, 418)], [(458, 322), (469, 312), (488, 362), (495, 398), (466, 374)]]

im = Image.open(os.path.join(RAW, "cand20_forgeTyrant_e.png")).convert("RGB")
a = np.asarray(im).astype(np.float32)
sat = a.max(axis=2) - a.min(axis=2)
warm = (a[:, :, 0] > 150) & (a[:, :, 0] > a[:, :, 2] + 30)
fade = np.clip((515 - np.arange(im.height)) / 45, 0, 1)[:, None]                  # the flames end above the canyon
flames = np.clip((sat - 45) * 3.2, 0, 255) * warm * fade
flames[:, :105] = 0
flames[:, 660:] = 0

mask = Image.new("L", im.size, 0)
d = ImageDraw.Draw(mask)
d.polygon(FIGURE, fill=255)
for gap in GAPS:
    d.polygon(gap, fill=0)
mask = mask.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
alpha = np.maximum(np.asarray(mask).astype(np.float32), flames).astype(np.uint8)
# slivers of pale sky left inside the outline go too (the glowing blade, lower left, is pale in its own right)
sky = (a.min(axis=2) > 170) & (sat < 70)
sky[740:, :210] = False
alpha = np.asarray(Image.fromarray((alpha * ~sky).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6)))
out = im.convert("RGBA")
out.putalpha(Image.fromarray(alpha))
out.save(os.path.join(RAW, "mon_forgeTyrant.png"))
print("traced")
