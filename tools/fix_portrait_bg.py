"""Repaint the background of a few portraits with a dark painted backdrop (local ComfyUI inpaint).
Run with ComfyUI's Python.  Keeps the person: only the outside of a hand-drawn outline is repainted."""
import io, json, os, ssl, sys, time, urllib.request
ssl._create_default_https_context = lambda *a, **k: ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)   # this PC's OpenSSL aborts otherwise; only http://127.0.0.1 is used
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import comfy_gen as G

RAW = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "art_raw")
# outlines are in a 576x768 frame laid over the original picture; crop = (x0,y0,x1,y1) in that frame
JOBS = {
    "fighter_7": dict(crop=(0, 0, 576, 768), hole=[(407,152),(417,127),(450,115),(480,120),(490,140),(487,170),(465,185),(430,185),(415,172)],
        poly=[(155,125),(160,95),(195,82),(235,100),(255,110),(275,92),(290,76),(305,72),(335,74),(345,85),(350,98),(380,70),(430,57),(480,55),(515,70),(530,100),(532,140),(520,185),(490,212),(450,212),(425,190),(422,210),(425,250),(435,290),(455,330),(480,342),(505,368),(576,378),(576,768),(28,768),(75,590),(78,500),(110,468),(150,440),(172,400),(180,340),(178,318),(170,300),(178,262),(180,235),(172,218),(153,215),(150,198),(176,203),(165,170)]),
    "mage_4": dict(erode=19, crop=(16, 16, 560, 742), hole=None,
        poly=[(200,125),(240,105),(300,102),(345,118),(378,148),(388,215),(388,245),(372,335),(356,356),(352,388),(385,405),(440,470),(490,560),(525,740),(560,760),(14,760),(20,700),(30,640),(60,520),(95,450),(150,415),(185,388),(168,310),(165,250),(172,190)]),
    "cleric_1": dict(erode=11, crop=(16, 0, 560, 726), hole=None,
        poly=[(215,128),(240,106),(290,98),(340,108),(372,132),(395,215),(430,320),(465,400),(545,510),(562,600),(560,780),(14,780),(20,610),(60,520),(125,410),(150,380),(175,280),(192,175)]),
}
TONE = {"fighter_7": (52, 56, 62), "mage_4": (40, 50, 58), "cleric_1": (44, 52, 64)}
PROMPT = "oil painting portrait, dark mottled slate backdrop, soft painterly edges, moody studio lighting"
NEG = "extra horn, extra helmet, extra person, face, frame, border, picture frame, objects, text, watermark, bright, colorful, trees, leaves, window, sun"


def backdrop(size, tone, seed):
    """Dark mottled painted backdrop: three scales of blurred noise over a slate colour, a soft light behind the head."""
    import numpy as np
    W, H = size
    rng = np.random.default_rng(seed)
    acc = np.zeros((H, W), np.float32)
    for sigma, amp in ((60, 16), (20, 10), (5, 4)):
        n = Image.fromarray((rng.random((H // 4, W // 4)) * 255).astype("uint8")).resize((W, H), Image.BICUBIC).filter(ImageFilter.GaussianBlur(sigma))
        a = np.asarray(n, np.float32); acc += (a - a.mean()) / (a.std() + 1e-3) * amp
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    glow = np.exp(-(((xx - W * 0.5) / (W * 0.55)) ** 2 + ((yy - H * 0.25) / (H * 0.45)) ** 2)) * 26
    img = np.stack([acc + glow + c for c in tone], -1)
    return Image.fromarray(np.clip(img, 0, 255).astype("uint8"))


def mask_for(j, size):
    W, H = size
    x0, y0, x1, y1 = j["crop"]
    sx, sy = W / (x1 - x0), H / (y1 - y0)
    t = lambda pts: [((x - x0) * sx, (y - y0) * sy) for x, y in pts]
    sub = Image.new("L", size, 0)
    d = ImageDraw.Draw(sub)
    d.polygon(t(j["poly"]), fill=255)
    if j["hole"]:
        d.polygon(t(j["hole"]), fill=0)
    sub = sub.filter(ImageFilter.MinFilter(j.get('erode', 5)))          # bg grows ~2px into the edge so the old fringe goes
    return sub.point(lambda v: 255 - v)


def upload_img(im, name):
    buf = io.BytesIO(); im.save(buf, "PNG"); data = buf.getvalue()
    b = "----vf"
    body = (f"--{b}\r\nContent-Disposition: form-data; name=\"image\"; filename=\"{name}\"\r\nContent-Type: image/png\r\n\r\n").encode() + data + \
        f"\r\n--{b}\r\nContent-Disposition: form-data; name=\"overwrite\"\r\n\r\ntrue\r\n--{b}--\r\n".encode()
    req = urllib.request.Request(G.HOST + "/upload/image", data=body, headers={"Content-Type": "multipart/form-data; boundary=" + b})
    return json.loads(urllib.request.urlopen(req, timeout=60).read())["name"]


def run(name, seed):
    j = JOBS[name]
    src = os.path.join(RAW, f"por_{name}.png")
    orig = os.path.join(RAW, "old", f"por_{name}_origbg.png")
    if not os.path.exists(orig):
        Image.open(src).save(orig)
    im = Image.open(orig).convert("RGB")
    W, H = im.size
    x0, y0, x1, y1 = j["crop"]
    im = im.crop((int(x0 * W / 576), int(y0 * H / 768), int(x1 * W / 576), int(y1 * H / 768))).resize((W, H), Image.LANCZOS)
    hard = mask_for(j, (W, H))
    init = Image.composite(backdrop((W, H), TONE[name], 3), im, hard.filter(ImageFilter.GaussianBlur(1.2)))
    from PIL import ImageChops
    band = ImageChops.subtract(hard.filter(ImageFilter.MaxFilter(17)), hard.filter(ImageFilter.MinFilter(17))).filter(ImageFilter.GaussianBlur(4))
    band = band.point(lambda v: min(255, v * 2))
    mi = upload_img(init, f"pbg_{name}.png")
    mm = upload_img(Image.merge("RGB", (band, band, band)), f"pbgm_{name}.png")
    wf = {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": G.CKPT}},
        "2": {"class_type": "CLIPTextEncode", "inputs": {"text": PROMPT, "clip": ["1", 1]}},
        "3": {"class_type": "CLIPTextEncode", "inputs": {"text": NEG, "clip": ["1", 1]}},
        "8": {"class_type": "LoadImage", "inputs": {"image": mi}},
        "9": {"class_type": "LoadImageMask", "inputs": {"image": mm, "channel": "red"}},
        "10": {"class_type": "VAEEncode", "inputs": {"pixels": ["8", 0], "vae": ["1", 2]}},
        "4": {"class_type": "SetLatentNoiseMask", "inputs": {"samples": ["10", 0], "mask": ["9", 0]}},
        "5": {"class_type": "KSampler", "inputs": {"model": ["1", 0], "positive": ["2", 0], "negative": ["3", 0], "latent_image": ["4", 0],
              "seed": seed, "steps": 24, "cfg": 5, "sampler_name": "euler_ancestral", "scheduler": "normal", "denoise": 0.55}},
        "6": {"class_type": "VAEDecode", "inputs": {"samples": ["5", 0], "vae": ["1", 2]}},
        "7": {"class_type": "SaveImage", "inputs": {"images": ["6", 0], "filename_prefix": "velda_pbg"}},
    }
    pid = G.call("/prompt", {"prompt": wf})["prompt_id"]
    while True:
        h = G.call("/history/" + pid)
        if pid in h: break
        time.sleep(2)
    st = h[pid].get("status", {})
    if st.get("status_str") == "error":
        print("FAILED", name, json.dumps(st)[:500]); return
    f = next(iter(h[pid]["outputs"].values()))["images"][0]
    gen = Image.open(io.BytesIO(urllib.request.urlopen(f"{G.HOST}/view?filename={f['filename']}&subfolder={f['subfolder']}&type={f['type']}").read())).convert("RGB")
    out = Image.composite(gen, init, band)                  # person from the original, backdrop from the inpaint
    out.save(os.path.join(RAW, f"por_{name}.png"))
    print("done", name)


if __name__ == "__main__":
    for n in (sys.argv[1:] or JOBS):
        run(n, 7)
