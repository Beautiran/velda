"""Turn the raw ComfyUI images in art_raw/ into small game-ready files in assets/.
Run with ComfyUI's Python (Pillow + numpy):   <comfy .venv python> tools/process_assets.py
Safe to re-run at any time; it processes whatever exists and writes assets/manifest.json.
"""
import json
import os

import numpy as np
from PIL import Image, ImageChops, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
RAW = os.path.join(ROOT, "art_raw")
OUT = os.path.join(ROOT, "assets")
THEMES = json.load(open(os.path.join(HERE, "themes.json"), encoding="utf-8"))["themes"]
SLUGS = ["crypt", "sewers", "keep", "caverns", "frozen", "grotto", "forge", "sanctum"]
for sub in ("monsters", "tex", "icons", "portraits"):
    os.makedirs(os.path.join(OUT, sub), exist_ok=True)


def hexrgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)


def cutout(im, step_tol=12, bright_min=140, pockets=True, bg=None):
    """Background removal for pictures painted on a (nearly) white background. Region-growing from the
    border: the background spreads only through light pixels whose colour changes slowly, so white
    teeth, bones and eyes inside the figure survive, and soft gradients / ground shadows are removed."""
    mode = bg
    small = im.convert("RGB")
    sw, sh = small.width // 2, small.height // 2
    a = np.asarray(small.resize((sw, sh), Image.BILINEAR)).astype(np.int16)
    if mode == "dark":                                   # background colour = median of the picture's border
        border = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
        bgc = np.median(border, axis=0)
        light = np.abs(a - bgc).max(axis=2) <= 70
        pockets = False
    elif mode == "green":                                # painted on a bright green screen: key the green out
        light = (a[:, :, 1] > a[:, :, 0] + 25) & (a[:, :, 1] > a[:, :, 2] + 25) & (a[:, :, 1] > 90)
        pockets = False
    else:
        light = a.min(axis=2) >= bright_min
    def step(shift_axis, direction):
        b = np.roll(a, direction, axis=shift_axis)
        return np.abs(a - b).max(axis=2) <= step_tol
    ok = {"u": step(0, 1) , "d": step(0, -1), "l": step(1, 1), "r": step(1, -1)}
    bg = np.zeros((sh, sw), bool)
    bg[0, :] = light[0, :]; bg[-1, :] = light[-1, :]; bg[:, 0] |= light[:, 0]; bg[:, -1] |= light[:, -1]
    # big pure-white pockets (between legs, inside an arm loop) are background too, even when a shadow walls them in
    if pockets:
        vw = Image.fromarray(np.where(a.min(axis=2) >= 236, 255, 0).astype(np.uint8)).filter(ImageFilter.MinFilter(9))
        bg |= np.asarray(vw) > 0
    if mode == "green":                                # a colour key needs no spreading: every green pixel is background
        bg = light.copy()
    for _ in range(0 if mode == "green" else 3000):
        n = bg.copy()
        n[1:, :] |= bg[:-1, :] & ok["u"][1:, :]
        n[:-1, :] |= bg[1:, :] & ok["d"][:-1, :]
        n[:, 1:] |= bg[:, :-1] & ok["l"][:, 1:]
        n[:, :-1] |= bg[:, 1:] & ok["r"][:, :-1]
        n &= light
        if (n == bg).all():
            break
        bg = n
    alpha = Image.fromarray(np.where(bg, 0, 255).astype(np.uint8)).resize(im.size, Image.BILINEAR)
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.0))
    out = im.convert("RGBA")
    out.putalpha(alpha)
    return out


def drop_islands(im, grow=0.06, min_share=0.004, far_share=0.03):
    """Remove stray pieces that sit away from the main figure (a pole beside it, a frame fragment).
    Pieces inside the main figure's box (weapons, wings, spores) stay."""
    from scipy import ndimage
    a = np.asarray(im.getchannel("A")) > 24
    lab, n = ndimage.label(a)
    if n < 2:
        return im
    sizes = ndimage.sum(a, lab, range(1, n + 1))
    main = int(np.argmax(sizes)) + 1
    ys, xs = np.where(lab == main)
    gx, gy = (xs.max() - xs.min()) * grow, (ys.max() - ys.min()) * grow
    x0, x1, y0, y1 = xs.min() - gx, xs.max() + gx, ys.min() - gy, ys.max() + gy
    keep = np.zeros_like(a)
    reach = np.asarray(Image.fromarray(((lab == main) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(25))) > 0   # ~12 px around the main piece
    for i in range(1, n + 1):
        if i == main:
            keep |= lab == i
            continue
        yy, xx = np.where(lab == i)
        inside = x0 <= xx.mean() <= x1 and y0 <= yy.mean() <= y1
        share = sizes[i - 1] / sizes[main - 1]
        touches = bool(reach[lab == i].any())
        if inside and share >= min_share and (touches or share >= far_share):
            keep |= lab == i
    al = np.asarray(im.getchannel("A")).copy()
    al[~keep] = 0
    out = im.copy()
    out.putalpha(Image.fromarray(al))
    return out


def crop_alpha(im, pad=2):
    bb = im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
    if not bb:
        return im
    x0, y0, x1, y1 = bb
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


def fit(im, maxd):
    s = maxd / max(im.size)
    return im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)


def seamless(im):
    """Blend the image with a half-shifted copy so the left/right and top/bottom edges meet."""
    a = np.asarray(im.convert("RGB")).astype(np.float32)
    h, w, _ = a.shape
    r = np.roll(a, (h // 2, w // 2), axis=(0, 1))
    y = 1 - np.abs(np.linspace(-1, 1, h))
    x = 1 - np.abs(np.linspace(-1, 1, w))
    m = np.clip(np.minimum.outer(y, x) * 2.2, 0, 1)[:, :, None]
    m = m * m * (3 - 2 * m)                        # smoothstep
    return Image.fromarray((a * m + r * (1 - m)).clip(0, 255).astype(np.uint8))


def crisp(im, guide_path, mortar_hex):
    """Floors and ceilings come out of the painter soft. Sharpen them and put the dark joints of the guide image
    (flagstone grid) back on top, so the pattern reads as stone tiles."""
    im = im.filter(ImageFilter.UnsharpMask(radius=2.2, percent=170, threshold=2))
    g = np.asarray(Image.open(guide_path).convert("RGB").resize(im.size, Image.LANCZOS)).astype(np.float32)
    joint = np.abs(g - hexrgb(mortar_hex)).max(axis=2) < 38
    m = np.asarray(Image.fromarray((joint * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32)[:, :, None] / 255
    a = np.asarray(im.convert("RGB")).astype(np.float32)
    return Image.fromarray((a * (1 - 0.6 * m)).clip(0, 255).astype(np.uint8))


def grade(im, target, strength=0.6, gain=1.0):
    a = np.asarray(im.convert("RGB")).astype(np.float32)
    shift = (target - a.reshape(-1, 3).mean(axis=0)) * strength
    return Image.fromarray(((a + shift) * gain).clip(0, 255).astype(np.uint8))


manifest = {"monsters": [], "tex": [], "icons": [], "portraits": {}}


def each(prefix):
    for f in sorted(os.listdir(RAW)):
        if f.startswith(prefix) and f.endswith(".png"):
            yield f[:-4], os.path.join(RAW, f)


# monsters with big white parts of their own (a pale mushroom stalk) must not lose them as 'white pockets'
KEEP_ALL = {"icewraith"}                              # its robe splits into pieces where the cut-out ate dark folds: keep every piece
RIM = {"icewraith", "frostwolf", "frozenDead"}
CUT = {"sporeLord": dict(bg="green", step_tol=60), "frostwolf": dict(bg="green", step_tol=60), "icewraith": dict(bg="green", step_tol=60),
       "warlord": dict(pockets=False, bright_min=225, step_tol=8)}   # bright steel must not count as background
for name, path in each("mon_"):
    mid = name[4:]
    src = Image.open(path)
    done = src.mode == "RGBA" and src.getextrema()[3][0] < 255          # already cut out by hand
    im = src if done else cutout(src, **CUT.get(mid, {}))
    if mid not in KEEP_ALL:
        im = drop_islands(im)
    im = crop_alpha(im)
    if mid in RIM:                                       # pale monsters get a thin dark edge so they stand out on pale walls
        a = im.getchannel("A")
        grown = a.filter(ImageFilter.MaxFilter(5))
        edge = ImageChops.subtract(grown, a).point(lambda v: min(255, v * 230 // 255))
        rim = Image.new("RGBA", im.size, (14, 22, 40, 0))
        rim.putalpha(edge)
        rim.alpha_composite(im)
        im = rim
    fit(im, 420).save(os.path.join(OUT, "monsters", mid + ".png"), optimize=True)
    manifest["monsters"].append(mid)

for name, path in each("icon_"):
    k = name[5:]
    im = crop_alpha(drop_islands(cutout(Image.open(path)), grow=0.0) if k.startswith("chest") or k == "torch" else cutout(Image.open(path)))
    if k.startswith("chest") or k == "torch":
        fit(im, 256).save(os.path.join(OUT, "icons", k + ".png"), optimize=True)
    else:
        sq = max(im.size)
        canvas = Image.new("RGBA", (sq, sq), (0, 0, 0, 0))
        canvas.paste(im, ((sq - im.width) // 2, (sq - im.height) // 2))
        canvas.resize((112, 112), Image.LANCZOS).save(os.path.join(OUT, "icons", k + ".png"), optimize=True)
    manifest["icons"].append(k)

# the open chest is built from the closed one (same body, same curved lid) instead of being generated on its own
_closed = os.path.join(OUT, "icons", "chest_closed.png")
if os.path.exists(_closed):
    from make_open_chest import build as build_open_chest
    build_open_chest(Image.open(_closed)).save(os.path.join(OUT, "icons", "chest_open.png"), optimize=True)

os.makedirs(os.path.join(OUT, "tex256"), exist_ok=True)
SKIP_TEX = {"wall3_grotto"}
TEX_KINDS = (("wall", "wall", 0.55, 1.0), ("wall2", "wall", 0.55, 1.0), ("wall3", "wall", 0.55, 1.0),
             ("floor", "floor", 0.6, 0.95), ("floor2", "floor", 0.6, 0.95), ("ceil", "ceil", 0.6, 0.9), ("ceil2", "ceil", 0.6, 0.9))
for i, th in enumerate(THEMES):
    slug = SLUGS[i]
    for kind, key, strength, gain in TEX_KINDS:
        p = os.path.join(RAW, f"tex_{kind}_{slug}.png")
        if not os.path.exists(p) or f"{kind}_{slug}" in SKIP_TEX:      # SKIP_TEX: variants with an object that would repeat on every cell
            continue
        target = hexrgb(th[key][0]) * 1.1
        im = grade(seamless(Image.open(p)), target, strength, gain)
        if kind.startswith(("floor", "ceil")):
            guide = os.path.join(RAW, "init", f"{'floor' if kind.startswith('floor') else 'ceil'}_{slug}.png")
            if os.path.exists(guide):
                im = crisp(im, guide, th["mortar"])
        im.resize((128, 128), Image.LANCZOS).save(os.path.join(OUT, "tex", f"{kind}_{slug}.png"), optimize=True)
        im.resize((256, 256), Image.LANCZOS).save(os.path.join(OUT, "tex256", f"{kind}_{slug}.png"), optimize=True)
        manifest["tex"].append(f"{kind}_{slug}")
for k in ("door_locked", "door_open", "stairs_up"):
    p = os.path.join(RAW, f"tex_{k}.png")
    if os.path.exists(p):
        im = Image.open(p).convert("RGB")
        im.resize((128, 128), Image.LANCZOS).save(os.path.join(OUT, "tex", k + ".png"), optimize=True)
        im.resize((256, 256), Image.LANCZOS).save(os.path.join(OUT, "tex256", k + ".png"), optimize=True)
        manifest["tex"].append(k)

for name, path in each("por_"):
    _, cls, k = name.split("_")
    im = Image.open(path).convert("RGB").resize((288, 384), Image.LANCZOS)
    im.save(os.path.join(OUT, "portraits", f"{cls}_{k}.jpg"), quality=86, optimize=True)
    manifest["portraits"].setdefault(cls, []).append(int(k))
for v in manifest["portraits"].values():
    v.sort()

# ---- light set for phones and slow connections: same names, much smaller files, in assets/lo/
LO = os.path.join(OUT, "lo")
for sub in ("monsters", "tex", "icons", "portraits"):
    os.makedirs(os.path.join(LO, sub), exist_ok=True)
    for f in sorted(os.listdir(os.path.join(OUT, sub))):
        src, dst = os.path.join(OUT, sub, f), os.path.join(LO, sub, f)
        im = Image.open(src)
        if sub == "monsters":
            fit(im.convert("RGBA"), 176).save(dst, optimize=True)
        elif sub == "tex":
            im.convert("RGB").resize((64, 64), Image.LANCZOS).save(dst, optimize=True)
        elif sub == "icons":
            (fit(im.convert("RGBA"), 128) if f.startswith(("chest", "torch")) else im.convert("RGBA").resize((64, 64), Image.LANCZOS)).save(dst, optimize=True)
        else:
            im.convert("RGB").resize((144, 192), Image.LANCZOS).save(dst, quality=80, optimize=True)


def folder_mb(path):
    return sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(path) for f in fs) / 1e6


print("full set %.1f MB, light set %.1f MB" % (folder_mb(OUT) - folder_mb(LO), folder_mb(LO)))
json.dump(manifest, open(os.path.join(OUT, "manifest.json"), "w"), indent=1)
print({k: (len(v) if not isinstance(v, dict) else {c: len(x) for c, x in v.items()}) for k, v in manifest.items()})
