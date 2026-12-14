"""The doors of each level: a plank door in an arch of that level's own stone. A carved arrow above says whether it
leads down or back up. Open, it shows darkness with a glimpse of what comes next in the middle (cut from the story
painting of arriving there).

    <comfy .venv python> tools/make_doors.py     writes every texture size and the manifest (no image model needed)
"""
import json
import math
import os
import random

HERE = os.path.dirname(os.path.abspath(__file__))
# only the helper functions and settings: everything above the part that starts processing
exec(open(os.path.join(HERE, "process_assets.py"), encoding="utf-8").read().split("\nmanifest = ")[0])
from PIL import ImageDraw  # noqa: E402

N = 768
CX, HALF, SPRING = 384, 206, 330            # the opening: centre, half width, height where the arch starts to curve


def wall(i):
    """The level's plain wall, processed like the game's own wall texture."""
    im = grade(seamless(Image.open(os.path.join(RAW, f"tex_wall_{SLUGS[i]}.png"))), hexrgb(THEMES[i]["wall"][0]) * 1.1, 0.55, 1.0)
    return im.resize((N, N), Image.LANCZOS)


def arch(half, spring=SPRING, bottom=N):
    pts = [(CX - half, bottom), (CX - half, spring)]
    pts += [(CX - half * math.cos(math.pi * k / 30), spring - half * math.sin(math.pi * k / 30)) for k in range(31)]
    return pts + [(CX + half, spring), (CX + half, bottom)]


def mask(poly, blur=0):
    m = Image.new("L", (N, N), 0)
    ImageDraw.Draw(m).polygon(poly, fill=255)
    return m.filter(ImageFilter.GaussianBlur(blur)) if blur else m


def shade_im(im, k):
    return Image.fromarray((np.asarray(im).astype(np.float32) * k).clip(0, 255).astype(np.uint8))


def frame(i, up):
    """The wall with a stone arch in it and the arrow carved over the door."""
    base = wall(i)
    mortar = tuple(int(v * 0.6) for v in hexrgb(THEMES[i]["mortar"]))
    out = base.copy()
    out.paste(shade_im(base, 0.45), (0, 0), mask(arch(HALF + 76), 16))          # shadow round the frame
    out.paste(shade_im(base, 1.2), (0, 0), mask(arch(HALF + 56)))              # the frame stones
    d = ImageDraw.Draw(out)
    for k in range(10):
        a = math.pi * k / 9
        d.line([CX - HALF * math.cos(a), SPRING - HALF * math.sin(a), CX - (HALF + 56) * math.cos(a), SPRING - (HALF + 56) * math.sin(a)], fill=mortar, width=7)
    for y in range(SPRING + 92, N, 92):
        for s in (-1, 1):
            d.line([CX + s * HALF, y, CX + s * (HALF + 56), y], fill=mortar, width=7)
    d.line(arch(HALF + 56), fill=mortar, width=8, joint="curve")
    # keystone with the arrow
    top = SPRING - HALF - 66
    stone = tuple(int(v) for v in np.minimum(hexrgb(THEMES[i]["wall"][0]) * 1.35, 255))
    d.polygon([(CX - 46, top), (CX + 46, top), (CX + 34, top + 74), (CX - 34, top + 74)], fill=stone, outline=mortar)
    tip, base_y = (top + 16, top + 56) if up else (top + 58, top + 18)
    d.polygon([(CX - 22, base_y), (CX + 22, base_y), (CX, tip)], fill=(28, 20, 16), outline=(255, 214, 120))
    return out


def planks(i):
    """The door itself: planks and iron, stained toward the colour of the level's stone."""
    rng = random.Random(70 + i)
    stone = hexrgb(THEMES[i]["wall"][0])
    wood = np.array([128, 82, 46], np.float32) * 0.62 + stone * 0.38
    im = Image.new("RGB", (N, N))
    d = ImageDraw.Draw(im)
    w = 2 * HALF / 6
    for k in range(6):
        x = CX - HALF + k * w
        tone = rng.uniform(0.85, 1.12)
        d.rectangle([x, 0, x + w, N], fill=tuple(int(v) for v in np.minimum(wood * tone, 255)))
        for _ in range(26):                                    # grain
            gx, gy = x + rng.uniform(6, w - 6), rng.uniform(80, N)
            d.line([gx, gy, gx + rng.uniform(-3, 3), gy + rng.uniform(30, 150)],
                   fill=tuple(int(v) for v in wood * tone * rng.uniform(0.6, 0.82)), width=rng.choice((2, 3)))
        d.line([x, 0, x, N], fill=(20, 12, 8), width=6)
    # a little of the stone's own mottling, so door and wall belong together
    mottled = np.asarray(wall(i).convert("L").filter(ImageFilter.GaussianBlur(3))).astype(np.float32)
    a = np.asarray(im).astype(np.float32) * (0.78 + 0.3 * mottled / max(1.0, mottled.mean())).clip(0.7, 1.2)[:, :, None]
    im = Image.fromarray(a.clip(0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    for y in (262, 660):                                       # iron bands with studs
        d.rectangle([0, y, N, y + 34], fill=(40, 38, 44))
        d.line([0, y + 4, N, y + 4], fill=(116, 112, 124), width=4)
        for x in range(CX - HALF + 30, CX + HALF, 68):
            d.ellipse([x - 9, y + 8, x + 9, y + 26], fill=(150, 142, 148), outline=(20, 18, 22))
    return im


def closed(i, up):
    out = frame(i, up)
    out.paste(planks(i), (0, 0), mask(arch(HALF), 1))
    d = ImageDraw.Draw(out)
    d.line(arch(HALF), fill=(14, 10, 10), width=12, joint="curve")
    d.arc([CX - 34, 410, CX + 34, 492], 180, 360, fill=(128, 124, 132), width=16)         # the padlock
    d.rounded_rectangle([CX - 52, 450, CX + 52, 540], 14, fill=(184, 138, 46), outline=(70, 48, 12), width=6)
    d.rectangle([CX - 44, 458, CX + 44, 470], fill=(236, 200, 100))
    d.ellipse([CX - 12, 478, CX + 12, 502], fill=(24, 16, 8))
    d.polygon([(CX - 6, 494), (CX + 6, 494), (CX + 10, 526), (CX - 10, 526)], fill=(24, 16, 8))
    return out


def dark_with(glimpse):
    """Darkness, with the picture showing faintly in the middle and losing itself toward the edges."""
    y, x = np.mgrid[0:N, 0:N].astype(np.float32)
    far = np.hypot((x - CX) / (HALF * 0.98), (y - 470) / 250)
    fade = np.clip((1.05 - far) / 0.6, 0, 1)
    fade = (fade * fade * (3 - 2 * fade))[:, :, None]
    black = np.array([7, 5, 9], np.float32)
    return Image.fromarray((black + (np.asarray(glimpse).astype(np.float32) - black) * fade).clip(0, 255).astype(np.uint8))


def arrival(level):
    """The middle of the painting shown on arriving at a level, set where the eye falls through the door."""
    pic = Image.open(os.path.join(OUT, "story", f"arrive{level}.jpg")).convert("RGB")
    h = pic.height
    pic = pic.crop(((pic.width - h) // 2, 0, (pic.width + h) // 2, h)).resize((500, 500), Image.LANCZOS)
    canvas = Image.new("RGB", (N, N))
    canvas.paste(pic, (CX - 250, 220))
    return canvas


def daylight():
    canvas = Image.new("RGB", (N, N), (150, 190, 235))
    d = ImageDraw.Draw(canvas)
    for r in range(330, 0, -6):
        k = 1 - r / 330
        d.ellipse([CX - r, 420 - r, CX + r, 420 + r], fill=(int(190 + 65 * k), int(205 + 45 * k), int(225 - 40 * k)))
    y = 720
    for s in range(9):                                        # steps climbing into the light
        w, h = 200 - s * 17, 34 - s * 3
        d.rectangle([CX - w, y - h, CX + w, y], fill=(120 + s * 13, 100 + s * 13, 78 + s * 11))
        d.line([CX - w, y - h, CX + w, y - h], fill=(255, 238, 190), width=4)
        y -= h
    return canvas


def opened(i, up, glimpse):
    out = frame(i, up)
    out.paste(dark_with(glimpse), (0, 0), mask(arch(HALF), 1))
    leaf = planks(i)
    for s in (-1, 1):                                         # the two halves of the door, swung away from us
        edge = CX + s * HALF
        poly = [(edge, SPRING - 40), (edge - s * 46, SPRING + 6), (edge - s * 46, N - 62), (edge, N)]
        out.paste(shade_im(leaf, 0.55), (0, 0), mask(poly))
        ImageDraw.Draw(out).line(poly + [poly[0]], fill=(14, 10, 10), width=6)
    ImageDraw.Draw(out).line(arch(HALF), fill=(14, 10, 10), width=12, joint="curve")
    return out


manifest_path = os.path.join(OUT, "manifest.json")
manifest = json.load(open(manifest_path, encoding="utf-8"))
made = []
for i, slug in enumerate(SLUGS):
    if i < 7:                                                 # the last level has nothing below it
        made += [(f"door_locked_{slug}", closed(i, False)), (f"door_open_{slug}", opened(i, False, arrival(i + 2)))]
    made.append((f"up_locked_{slug}", closed(i, True)))
made.append((f"up_open_{SLUGS[7]}", opened(7, True, daylight())))          # only the last way up is ever opened
for key, im in made:
    im.save(os.path.join(RAW, f"tex_{key}.png"))
    im.resize((128, 128), Image.LANCZOS).save(os.path.join(OUT, "tex", key + ".png"), optimize=True)
    im.resize((256, 256), Image.LANCZOS).save(os.path.join(OUT, "tex256", key + ".png"), optimize=True)
    im.resize((64, 64), Image.LANCZOS).save(os.path.join(OUT, "lo", "tex", key + ".png"), optimize=True)
    im.resize((512, 512), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.0, percent=60, threshold=2)).save(
        os.path.join(OUT, "tex512", key + ".jpg"), quality=90, optimize=True)
    if key not in manifest["tex"]:
        manifest["tex"].append(key)
json.dump(manifest, open(manifest_path, "w"), indent=1)
print(len(made), "door textures written")
