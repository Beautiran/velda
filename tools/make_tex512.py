"""Close-up textures for big screens: assets/tex512/*.jpg, made from the 768 px paintings in art_raw/ with the same
steps as process_assets.py (run that one for the other sizes).   <comfy .venv python> tools/make_tex512.py
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
# only the helper functions and settings: everything above the part that starts processing
exec(open(os.path.join(HERE, "process_assets.py"), encoding="utf-8").read().split("\nmanifest = ")[0])

os.makedirs(os.path.join(OUT, "tex512"), exist_ok=True)
KINDS = (("wall", "wall", 0.55, 1.0), ("wall2", "wall", 0.55, 1.0), ("wall3", "wall", 0.55, 1.0),
         ("floor", "floor", 0.6, 0.95), ("floor2", "floor", 0.6, 0.95), ("ceil", "ceil", 0.6, 0.9), ("ceil2", "ceil", 0.6, 0.9))


def save(im, name):
    im = im.resize((512, 512), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.0, percent=60, threshold=2))
    im.save(os.path.join(OUT, "tex512", name + ".jpg"), quality=90, optimize=True)


done = 0
for i, th in enumerate(THEMES):
    slug = SLUGS[i]
    for kind, key, strength, gain in KINDS:
        p = os.path.join(RAW, f"tex_{kind}_{slug}.png")
        if not os.path.exists(os.path.join(OUT, "tex256", f"{kind}_{slug}.png")) or not os.path.exists(p):
            continue
        im = grade(seamless(Image.open(p)), hexrgb(th[key][0]) * 1.1, strength, gain)
        if kind.startswith(("floor", "ceil")):
            guide = os.path.join(RAW, "init", f"{'floor' if kind.startswith('floor') else 'ceil'}_{slug}.png")
            if os.path.exists(guide):
                im = crisp(im, guide, th["mortar"])
        save(im, f"{kind}_{slug}")
        done += 1
for k in ("door_locked", "door_open", "stairs_up"):
    p = os.path.join(RAW, f"tex_{k}.png")
    if os.path.exists(p):
        save(Image.open(p).convert("RGB"), k)
        done += 1
print(done, "close-up textures written")
