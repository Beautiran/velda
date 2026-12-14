"""Puts the chosen story paintings in place and adds by hand what the image model could not: darkness over bright
openings (a picture shows a way down or the dark, never a way up), soldiers inside the ice. Coordinates are those of the
768x525 picture the game shows. Run tools/process_story.py afterwards. Needs Pillow (ComfyUI's venv has it).
    python tools/touch_story.py
"""
import os

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

RAW = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "art_raw")
DARK = (7, 6, 10)
PICKS = {"intro3": "cand16_intro3_c", "arrive1": "cand17_arrive1_g", "arrive2": "cand15_arrive2_b",
         "arrive4": "cand16_arrive4_c", "nameless1": "cand17_nameless1_f",
         "release6": "cand19_release6_b"}


def load(name):
    return Image.open(os.path.join(RAW, name + ".png")).convert("RGB")


def save(name, im):
    im.save(os.path.join(RAW, f"story_{name}.png"))


def scaled(im, pts):
    return [(x * im.width / 768, y * im.height / 525) for x, y in pts]


def darken(im, poly, blur=6, strength=1.0):
    m = Image.new("L", im.size, 0)
    ImageDraw.Draw(m).polygon(scaled(im, poly), fill=int(255 * strength))
    m = m.filter(ImageFilter.GaussianBlur(blur * im.width / 768))
    im.paste(Image.new("RGB", im.size, DARK), (0, 0), m)
    return im


def arch(cx, top, bottom, half):
    spring = top + half
    return [(cx - half, bottom), (cx - half, spring), (cx - half * 0.7, spring - half * 0.7), (cx, top),
            (cx + half * 0.7, spring - half * 0.7), (cx + half, spring), (cx + half, bottom)]


def soldier(cx, top, h):
    """A figure caught mid-stride: helmet, cloak and spread legs, as polygons."""
    u = h / 100
    p = lambda pts: [(cx + x * u, top + y * u) for x, y in pts]
    return [p([(-7, 6), (-4, 1), (3, 0), (8, 5), (7, 16), (-6, 16)]),                      # helmet
            p([(-13, 18), (12, 17), (17, 34), (13, 55), (-12, 57), (-20, 38)]),            # body and cloak
            p([(-12, 52), (0, 54), (-10, 78), (-17, 99), (-26, 98), (-19, 74)]),           # back leg
            p([(0, 54), (12, 52), (20, 74), (21, 96), (30, 100), (13, 100), (10, 77)]),    # front leg
            p([(11, 22), (26, 36), (30, 48), (24, 50), (14, 36)]),                         # leading arm
            p([(27, 6), (30, 6), (26, 72), (23, 72)])]                                     # spear


def frozen(im, figures):
    m = Image.new("L", im.size, 0)
    d = ImageDraw.Draw(m)
    for cx, top, h in figures:
        for part in soldier(cx, top, h):
            d.polygon(scaled(im, part), fill=165)
    m = m.filter(ImageFilter.GaussianBlur(2.2 * im.width / 768))
    # the ice's own facets stay on top of the figures
    tone = Image.blend(Image.new("RGB", im.size, (16, 38, 66)), im.convert("L").convert("RGB"), 0.18)
    im.paste(tone, (0, 0), m)
    return im


def faded_banners(im):
    """The goblin banners, faded to brown."""
    m = Image.new("L", im.size, 0)
    d = ImageDraw.Draw(m)
    for poly in ([(82, 143), (148, 151), (148, 255), (117, 286), (86, 255)], [(169, 179), (206, 187), (203, 281), (187, 262), (171, 281)],
                 [(216, 198), (241, 204), (241, 255), (228, 271), (218, 255)], [(241, 206), (258, 212), (257, 271), (243, 270)],
                 [(651, 139), (721, 110), (719, 280), (701, 256), (682, 291), (652, 270)], [(588, 172), (623, 158), (621, 238), (607, 256), (589, 235)],
                 [(551, 192), (578, 183), (578, 270), (551, 270)], [(529, 208), (549, 200), (548, 260), (529, 260)]):
        d.polygon(scaled(im, poly), fill=255)
    m = m.filter(ImageFilter.GaussianBlur(im.width / 768))
    brown = ImageOps.colorize(im.convert("L"), (38, 24, 14), (176, 140, 98))
    im.paste(brown, (0, 0), m)
    return im


# outlines traced on cand18_release5_l
GIANT = [(380, 63), (400, 78), (412, 102), (413, 136), (416, 160), (433, 156), (430, 169), (445, 181), (460, 205), (470, 219),
         (489, 236), (505, 255), (529, 272), (540, 291), (540, 320), (533, 330), (521, 399), (549, 411), (547, 419), (531, 421),
         (561, 439), (559, 447), (496, 449), (466, 444), (469, 421), (440, 420), (400, 440), (360, 420), (336, 440), (330, 471),
         (282, 471), (285, 440), (241, 439), (197, 425), (199, 410), (228, 392), (241, 360), (251, 309), (251, 290), (264, 290),
         (229, 279), (221, 231), (240, 191), (268, 145), (305, 125), (322, 105), (335, 100), (346, 75), (364, 67)]
LANTERN = [(105, 329), (140, 325), (150, 310), (165, 301), (180, 312), (181, 325), (194, 340), (189, 385), (193, 412),
           (187, 435), (131, 435), (137, 413), (130, 396), (139, 345), (106, 341)]


def giant_in_the_dark(im):
    """Everything round the giant and his lantern sinks into the dark of the cave."""
    w, h = im.size
    k = w / 768
    m = Image.new("L", im.size, 238)
    d = ImageDraw.Draw(m)
    for y in range(int(415 * k), h):                                   # the ice underfoot stays faintly lit
        d.line([0, y, w, y], fill=int(238 - 80 * min(1.0, (y / k - 415) / 70)))
    glow = Image.new("L", im.size, 0)
    ImageDraw.Draw(glow).ellipse([60 * k, 290 * k, 260 * k, 480 * k], fill=110)
    glow = glow.filter(ImageFilter.GaussianBlur(40 * k))
    m = ImageChops.subtract(m, glow)
    d = ImageDraw.Draw(m)
    d.polygon(scaled(im, GIANT), fill=0)
    d.polygon(scaled(im, LANTERN), fill=0)
    m = m.filter(ImageFilter.GaussianBlur(1.1 * k))
    im.paste(Image.new("RGB", im.size, DARK), (0, 0), m)
    return im


def kitchen(im):
    """The last depth: night in the window with one low lamp standing in it, and the child's drawing on the wall."""
    im = im.resize((1536, 1050), Image.LANCZOS)                        # twice the shown size, to draw cleanly
    s = 2
    pts = lambda p: [(x * s, y * s) for x, y in p]
    # night outside: the bright panes turn deep blue, the bars stay dark
    m = Image.new("L", im.size, 0)
    ImageDraw.Draw(m).polygon(pts(arch(376, 119, 293, 44)), fill=255)
    night = ImageOps.colorize(im.convert("L"), (6, 6, 12), (22, 32, 62))
    im.paste(night, (0, 0), m.filter(ImageFilter.GaussianBlur(2)))
    d = ImageDraw.Draw(im)
    for x, y in ((356, 160), (396, 148), (402, 205), (350, 232), (388, 186)):
        d.ellipse(pts([(x, y), (x + 2, y + 2)]), fill=(186, 196, 224))
    im = Image.blend(im, Image.new("RGB", im.size, DARK), 0.3)         # gloom
    # the lamp's glow, then the lamp, on the sill
    glow = Image.new("L", im.size, 0)
    ImageDraw.Draw(glow).ellipse(pts([(318, 200), (434, 320)]), fill=150)
    glow = glow.filter(ImageFilter.GaussianBlur(36))
    im = Image.composite(ImageChops.screen(im, Image.new("RGB", im.size, (210, 132, 46))), im, glow)
    lantern = load("cand18_release5_l").resize((768, 525), Image.LANCZOS).crop((104, 300, 196, 436))
    cut = Image.new("L", lantern.size, 0)
    ImageDraw.Draw(cut).polygon([(x - 104, y - 300) for x, y in LANTERN], fill=255)
    size = (int(92 * 0.6 * s), int(136 * 0.6 * s))
    im.paste(lantern.resize(size, Image.LANCZOS), (376 * s - size[0] // 2, 296 * s - size[1]),
             cut.resize(size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(1)))
    # the drawing: two stick people holding one lantern, the tall one with long hair
    paper = Image.new("RGBA", (236, 204), (0, 0, 0, 0))
    g = ImageDraw.Draw(paper)
    g.rectangle([4, 4, 231, 199], fill=(214, 196, 156, 255), outline=(110, 88, 58, 255), width=3)
    ink, red = (48, 36, 30, 255), (150, 56, 40, 255)
    line = lambda p, c=ink, t=5: g.line(p, fill=c, width=t, joint="curve")
    g.ellipse([46, 38, 82, 76], outline=ink, width=5)                  # the tall one
    for p in ([(48, 46), (34, 70), (36, 104)], [(52, 40), (38, 58), (26, 92)], [(78, 44), (92, 70), (88, 104)], [(74, 40), (96, 60), (100, 88)]):
        line(p, red)
    line([(64, 76), (62, 134)]); line([(62, 134), (44, 176)]); line([(62, 134), (82, 175)]); line([(63, 94), (36, 116)])
    line([(63, 94), (114, 108)])
    g.ellipse([166, 80, 198, 112], outline=ink, width=5)               # the small one
    line([(182, 112), (180, 148)]); line([(180, 148), (164, 178)]); line([(180, 148), (197, 177)]); line([(181, 124), (206, 138)])
    line([(181, 124), (134, 108)])
    g.ellipse([102, 92, 146, 146], fill=(240, 200, 70, 110))           # one lantern between them
    line([(114, 108), (134, 108)])
    g.rectangle([112, 112, 136, 140], fill=(240, 192, 60, 255), outline=ink, width=4)
    line([(116, 112), (124, 100), (132, 112)], ink, 4)
    g.ellipse([112, 8, 124, 20], fill=(70, 60, 60, 255))               # the pin
    paper = paper.rotate(4, expand=True, resample=Image.BICUBIC)
    a = paper.split()[3]
    dim = ImageChops.multiply(paper.convert("RGB"), Image.new("RGB", paper.size, (190, 170, 140)))
    at = (444 * s, 186 * s)
    shadow = Image.new("L", im.size, 0)
    shadow.paste(a, (at[0] + 6, at[1] + 10))
    im.paste(Image.new("RGB", im.size, DARK), (0, 0), shadow.filter(ImageFilter.GaussianBlur(6)).point(lambda v: v * 0.6))
    im.paste(dim, at, a)
    return im.resize((1024, 700), Image.LANCZOS)


if __name__ == "__main__":
    for name, source in PICKS.items():
        save(name, load(source))
    save("release2", darken(load("orig_story_release2"), arch(268, 176, 240, 29), 3))
    im = load("orig_story_release4")
    lantern = im.crop(tuple(int(v) for p in scaled(im, [(30, 80), (124, 345)]) for v in p))
    darken(im, [(122, 190), (150, 170), (215, 195), (235, 300), (215, 400), (122, 400)], 14, 0.96)
    im.paste(lantern, tuple(int(v) for v in scaled(im, [(30, 80)])[0]))
    save("release4", im)
    save("arrive7", darken(load("orig_story_arrive7"), arch(358, 232, 372, 46), 5, 0.98))
    save("arrive5", frozen(load("cand17_arrive5_f"), [(408, 150, 215), (640, 250, 135), (203, 296, 110)]))
    save("arrive3", faded_banners(load("cand18_arrive3_k")))
    save("release5", giant_in_the_dark(load("cand18_release5_l")))
    save("arrive8", kitchen(load("cand16_arrive8_e")))
    print("story paintings placed")
