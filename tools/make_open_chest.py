"""Build the open chest picture from the closed one, so both have the same body and the same curved lid.

The lid is a half cylinder hinged on the back edge: it is turned in 3D about that edge and drawn with the closed chest's
own end piece and wood.  Run alone to rebuild assets/icons/chest_open.png (process_assets.py also calls build()).  Pillow only."""
import math, os
from PIL import Image, ImageDraw, ImageChops, ImageEnhance, ImageFilter

K = 3                                                   # supersampling
# corners of the body's top, read off assets/icons/chest_closed.png (256 wide): back-left, front, front-right, back-right
A, B, C = (5, 86), (127, 101), (248, 70)
D = (A[0] + C[0] - B[0], A[1] + C[1] - B[1])
W = (C[0] - B[0], C[1] - B[1])                          # along the chest
DV = (B[0] - A[0], B[1] - A[1])                         # from the back edge to the front edge
DEPTH, HIGH = 130.0, 64.0                               # lid cross-section, in pixels of height
TURN = math.radians(102)
END_ARCH = [(3, 90), (7, 62), (20, 42), (40, 28), (64, 23), (90, 28), (112, 42), (128, 64), (137, 86), (135, 99), (127, 102), (66, 94)]


def rot(t, h):
    return t * math.cos(TURN) - h * math.sin(TURN), t * math.sin(TURN) + h * math.cos(TURN)


def build(closed):
    closed = closed.convert("RGBA")
    base = closed.resize((closed.width * K, closed.height * K), Image.LANCZOS)
    s0 = 256 / closed.width                              # coordinates above are for a 256-wide picture
    cw, ch = base.size
    padx, pady = 130 * K, 110 * K
    size = (cw + 2 * padx, ch + pady)
    out = Image.new("RGBA", size, (0, 0, 0, 0))

    def scr(p):                                          # picture coordinates -> canvas
        return (p[0] / s0 * K + padx, p[1] / s0 * K + pady)

    def proj(s, t, h):
        return (A[0] + W[0] * s + DV[0] * t / DEPTH, A[1] + W[1] * s + DV[1] * t / DEPTH - h)

    def lid(s, a, grow=1.0):                             # point of the OPEN lid: s along the chest, a around the arch 0..pi
        t = DEPTH / 2 * (1 - math.cos(a) * grow)
        h = HIGH * math.sin(a) * grow
        return proj(s, *rot(t, h))

    def mask_of(poly):
        m = Image.new("L", size, 0)
        ImageDraw.Draw(m).polygon([scr(p) for p in poly], fill=255)
        return m

    def paint(layer, mask):
        out.alpha_composite(Image.composite(layer, Image.new("RGBA", size, (0, 0, 0, 0)), mask))

    def affine(src, o, u, v):                            # lay the rectangle src onto the parallelogram o, o+u, o+v (canvas units)
        tw, th = src.size
        a, b, c, d, e, f = u[0] / tw, v[0] / th, o[0], u[1] / tw, v[1] / th, o[1]
        det = a * e - b * d
        inv = (e / det, -b / det, (b * f - c * e) / det, -d / det, a / det, (c * d - a * f) / det)
        return src.transform(size, Image.AFFINE, inv, resample=Image.BICUBIC)

    # a flat piece of the chest's own front planks
    o, u, v = scr((139, 128)), scr((180, 117)), scr((139, 170))          # clean wood: no strap, lock or corner
    wood = base.transform((300, 150), Image.AFFINE, ((u[0] - o[0]) / 300, (v[0] - o[0]) / 150, o[0] - padx,
                                                       (u[1] - o[1]) / 300, (v[1] - o[1]) / 150, o[1] - pady), resample=Image.BICUBIC)
    wood = wood.convert("RGB")
    board = Image.new("RGB", (900, 150))
    for i in range(3):
        board.paste(wood if i % 2 == 0 else wood.transpose(Image.FLIP_LEFT_RIGHT), (i * 300, 0))
    wood = board.convert("RGBA")

    def shade(img, f):
        a = img.getchannel("A")
        r = ImageEnhance.Brightness(img.convert("RGB")).enhance(f).convert("RGBA")
        r.putalpha(a)
        return r

    def face(p0, p1, p2, p3, f):                         # planks on a four-cornered face p0 p1 p2 p3
        c0, c1, c3 = scr(p0), scr(p1), scr(p3)
        layer = affine(wood, c0, (c1[0] - c0[0], c1[1] - c0[1]), (c3[0] - c0[0], c3[1] - c0[1]))
        flat = Image.new("RGBA", size, (84, 52, 24, 255))
        flat.alpha_composite(layer)
        paint(shade(flat, f), mask_of([p0, p1, p2, p3]))

    N = 14
    arc = [math.pi * i / N for i in range(N + 1)]
    d = ImageDraw.Draw(out)
    iron, iron_hi, brass = (52, 44, 40, 255), (128, 112, 92, 255), (222, 178, 74, 255)

    def line(p, q, col, width):
        d.line([scr(p), scr(q)], fill=col, width=int(width * K / s0))
        for e in (p, q):
            x, y = scr(e); r = width * K / s0 / 2
            d.ellipse([x - r, y - r, x + r, y + r], fill=col)

    def rivet(p, r=2.6):
        x, y = scr(p); r *= K / s0
        d.ellipse([x - r, y - r, x + r, y + r], fill=brass, outline=(80, 56, 20, 255), width=2)

    depth_of = lambda i: rot(DEPTH / 2 * (1 - math.cos((arc[i] + arc[i + 1]) / 2)), HIGH * math.sin((arc[i] + arc[i + 1]) / 2))[0]
    order = sorted(range(N), key=depth_of)               # farthest first
    # 1. the lid's outside, seen only as a rim around the inside
    for i in order:
        d.polygon([scr(lid(0, arc[i], 1.1)), scr(lid(1, arc[i], 1.1)), scr(lid(1, arc[i + 1], 1.1)), scr(lid(0, arc[i + 1], 1.1))], fill=(70, 45, 24, 255))
    # 2. the far end piece, seen from inside
    end = [lid(1, a) for a in arc]

    m = mask_of(end)
    flat = Image.new("RGBA", size, (84, 52, 24, 255))
    bx = m.getbbox()
    flat.alpha_composite(affine(wood, (bx[0], bx[1]), (bx[2] - bx[0], 0), (0, bx[3] - bx[1])))
    paint(shade(flat, 0.36), m)
    # 3. the hollow of the lid
    for i in order:
        a0, a1 = arc[i], arc[i + 1]
        lit = 0.46 + 0.3 * math.sin((a0 + a1) / 2)
        face(lid(0, a0), lid(1, a0), lid(1, a1), lid(0, a1), lit)
        if i % 3 == 0:
            line(lid(0, a0), lid(1, a0), (38, 22, 10, 255), 1.2)        # plank joints
        for s in (0.035, 0.52, 0.97):                                     # iron straps
            line(lid(s, a0), lid(s, a1), iron, 7)
    for s in (0.035, 0.52, 0.97):
        for a in (0.45, math.pi / 2, math.pi - 0.45):
            rivet(lid(s, a), 2.0)
    for a0, a1 in zip(arc, arc[1:]):                     # rim of the far end
        line(lid(1, a0), lid(1, a1), iron, 7)
    # 4. the near end piece: the closed chest's own, turned with the lid
    def turned(p):                                       # a point of the closed end piece -> where it is when open
        t = (p[0] - A[0]) * DEPTH / DV[0]
        h = (A[1] + DV[1] * t / DEPTH) - p[1]
        return proj(0, *rot(t, h))
    src0, src1, src2 = scr((A[0], A[1])), scr((A[0] + 100, A[1])), scr((A[0], A[1] - 100))
    dst0, dst1, dst2 = scr(turned((A[0], A[1]))), scr(turned((A[0] + 100, A[1]))), scr(turned((A[0], A[1] - 100)))
    du1, dv1 = (dst1[0] - dst0[0]), (dst1[1] - dst0[1])
    du2, dv2 = (dst2[0] - dst0[0]), (dst2[1] - dst0[1])
    det = du1 * dv2 - du2 * dv1
    sx1, sy1, sx2, sy2 = src1[0] - src0[0], src1[1] - src0[1], src2[0] - src0[0], src2[1] - src0[1]
    a_, b_ = (sx1 * dv2 - sx2 * dv1) / det, (sx2 * du1 - sx1 * du2) / det
    d_, e_ = (sy1 * dv2 - sy2 * dv1) / det, (sy2 * du1 - sy1 * du2) / det
    inv = (a_, b_, src0[0] - padx - a_ * dst0[0] - b_ * dst0[1], d_, e_, src0[1] - pady - d_ * dst0[0] - e_ * dst0[1])
    cap = base.transform(size, Image.AFFINE, inv, resample=Image.BICUBIC)
    m = ImageChops.multiply(mask_of([turned(p) for p in END_ARCH]), cap.getchannel("A"))
    paint(shade(cap, 0.86), m)
    line(lid(0, math.pi), lid(1, math.pi), iron, 9)      # the lid's front lip, now at the top
    line(lid(0, math.pi), lid(1, math.pi), iron_hi, 2)
    for s in (0.035, 0.52, 0.97):
        rivet(lid(s, math.pi))
    hx, hy = lid(0.52, math.pi)
    d.rounded_rectangle([scr((hx - 5, hy - 2)), scr((hx + 5, hy + 9))], radius=2 * K, fill=iron, outline=brass, width=K)

    # 5. the body, straight from the closed picture
    canvas = Image.new("RGBA", size, (0, 0, 0, 0))
    canvas.paste(base, (padx, pady))
    body = ImageChops.multiply(mask_of([(-2, A[1] - 1), (B[0], B[1] - 1), (258, C[1] - 2), (258, 240), (-2, 240)]), canvas.getchannel("A"))
    paint(canvas, body)

    # 6. the opening: dark inside, back and far walls
    mouth = mask_of([A, B, C, D])
    inside = Image.new("RGBA", size, (24, 14, 8, 255))
    for p0, p1, f in ((A, D, 0.42), (D, C, 0.3)):
        c0, c1 = scr(p0), scr(p1)
        layer = affine(wood, c0, (c1[0] - c0[0], c1[1] - c0[1]), (0, 34 * K / s0))
        m = mask_of([p0, p1, (p1[0], p1[1] + 34), (p0[0], p0[1] + 34)])
        inside.alpha_composite(Image.composite(shade(layer, f), Image.new("RGBA", size, (0, 0, 0, 0)), m))
    paint(inside, mouth)
    d = ImageDraw.Draw(out)
    for p, q in ((A, B), (B, C)):                        # the thickness of the walls, seen from the front
        d.polygon([scr(p), scr(q), scr((q[0], q[1] + 6)), scr((p[0], p[1] + 6))], fill=(78, 46, 22, 255))
    for p, q in ((A, D), (D, C), (A, B), (B, C)):        # iron-bound rim
        line(p, q, iron, 8)
        line((p[0], p[1] - 2.5), (q[0], q[1] - 2.5), iron_hi, 1.6)
    for p in (A, B, C, D):
        x, y = scr(p); r = 7 * K / s0
        d.rectangle([x - r, y - r * 0.8, x + r, y + r * 0.8], fill=iron, outline=iron_hi, width=2)
        rivet(p)

    # crop: the body stays in the middle, so both pictures sit on the same spot in the game
    box = out.getbbox()
    mid = padx + cw / 2
    half = max(mid - box[0], box[2] - mid)
    out = out.crop((int(mid - half), box[1], int(mid + half), pady + ch))
    return out.resize((round(out.width / K), round(out.height / K)), Image.LANCZOS)


if __name__ == "__main__":
    icons = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "icons")
    closed = Image.open(os.path.join(icons, "chest_closed.png"))
    im = build(closed)
    im.save(os.path.join(icons, "chest_open.png"), optimize=True)
    print("open", im.size, "closed", closed.size, "height ratio", round(im.height / closed.height * 1.0, 4))
