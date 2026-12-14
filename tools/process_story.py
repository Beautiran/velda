"""Turns the story paintings in art_raw/ into the small files the game loads: assets/story/ and assets/lo/story/.
Needs Pillow (ComfyUI's venv has it).
    python tools/process_story.py
"""
import glob
import os

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SIZES = (("assets/story", (768, 525), 86), ("assets/lo/story", (480, 328), 80))

files = sorted(glob.glob(os.path.join(ROOT, "art_raw", "story_*.png")))
for path in files:
    name = os.path.basename(path)[len("story_"):-len(".png")]
    pic = Image.open(path).convert("RGB")
    for folder, size, quality in SIZES:
        os.makedirs(os.path.join(ROOT, folder), exist_ok=True)
        pic.resize(size, Image.LANCZOS).save(os.path.join(ROOT, folder, name + ".jpg"), quality=quality, optimize=True)
print(len(files), "story pictures processed")
