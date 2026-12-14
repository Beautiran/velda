"""Batch image generation through a local ComfyUI server (http://127.0.0.1:8188 by default).

    python tools/comfy_gen.py tools/pilot.json            # run every job in the file
    python tools/comfy_gen.py tools/pilot.json --only goblin

A job file is JSON: {"style": "...", "negative": "...", "jobs": [{"name": "x", "prompt": "...", "w": 768, "h": 1024,
"steps": 24, "cfg": 5.5, "seed": 1}]}.  Results go to art_raw/<name>.png.  Jobs whose PNG already exists are skipped.
Only talks to the local ComfyUI; nothing leaves this PC.
"""
import argparse
import json
import os
import sys
import time
import urllib.request

HOST = os.environ.get("COMFY_URL", "http://127.0.0.1:8188")
CKPT = os.environ.get("COMFY_CKPT", "realismIllustriousBy_v50FP16.safetensors")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "art_raw")


def call(path, data=None):
    req = urllib.request.Request(HOST + path, data=None if data is None else json.dumps(data).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read() or b"{}")


def upload(path):
    """Put a local image into ComfyUI's input folder and return its name."""
    name = "velda_" + os.path.basename(path)
    boundary = "----veldaform"
    with open(path, "rb") as f:
        data = f.read()
    body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"image\"; filename=\"{name}\"\r\nContent-Type: image/png\r\n\r\n").encode() \
        + data + f"\r\n--{boundary}\r\nContent-Disposition: form-data; name=\"overwrite\"\r\n\r\ntrue\r\n--{boundary}--\r\n".encode()
    req = urllib.request.Request(HOST + "/upload/image", data=body, headers={"Content-Type": "multipart/form-data; boundary=" + boundary})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())["name"]


def workflow(prompt, negative, w, h, steps, cfg, seed, sampler="euler_ancestral", init=None, denoise=1.0):
    wf = {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": CKPT}},
        "2": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["1", 1]}},
        "3": {"class_type": "CLIPTextEncode", "inputs": {"text": negative, "clip": ["1", 1]}},
        "5": {"class_type": "KSampler", "inputs": {"model": ["1", 0], "positive": ["2", 0], "negative": ["3", 0],
                                                    "latent_image": ["4", 0], "seed": seed, "steps": steps, "cfg": cfg,
                                                    "sampler_name": sampler, "scheduler": "normal", "denoise": denoise}},
        "6": {"class_type": "VAEDecode", "inputs": {"samples": ["5", 0], "vae": ["1", 2]}},
        "7": {"class_type": "SaveImage", "inputs": {"images": ["6", 0], "filename_prefix": "velda"}},
    }
    if init:
        wf["8"] = {"class_type": "LoadImage", "inputs": {"image": init}}
        wf["9"] = {"class_type": "ImageScale", "inputs": {"image": ["8", 0], "upscale_method": "lanczos", "width": w, "height": h, "crop": "center"}}
        wf["4"] = {"class_type": "VAEEncode", "inputs": {"pixels": ["9", 0], "vae": ["1", 2]}}
    else:
        wf["4"] = {"class_type": "EmptyLatentImage", "inputs": {"width": w, "height": h, "batch_size": 1}}
    return wf


def run_job(job, style, negative):
    name = job["name"]
    dest = os.path.join(OUT, name + ".png")
    if os.path.exists(dest):
        print(f"skip {name} (exists)")
        return
    init = upload(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", job["init"])) if job.get("init") else None
    wf = workflow(job["prompt"] + ", " + style if style else job["prompt"], job.get("negative", negative),
                  job.get("w", 768), job.get("h", 1024), job.get("steps", 24), job.get("cfg", 5.5), job.get("seed", 1),
                  init=init, denoise=job.get("denoise", 1.0))
    t0 = time.time()
    pid = call("/prompt", {"prompt": wf})["prompt_id"]
    while True:
        hist = call("/history/" + pid)
        if pid in hist:
            break
        time.sleep(2)
    st = hist[pid].get("status", {})
    if st.get("status_str") == "error":
        print("FAILED", name, json.dumps(st)[:400])
        return
    img = next(iter(hist[pid]["outputs"].values()))["images"][0]
    url = f"{HOST}/view?filename={img['filename']}&subfolder={img['subfolder']}&type={img['type']}"
    os.makedirs(OUT, exist_ok=True)
    with urllib.request.urlopen(url, timeout=60) as r, open(dest, "wb") as f:
        f.write(r.read())
    print(f"done {name} in {time.time() - t0:.0f}s -> {dest}")
    sys.stdout.flush()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("jobfile")
    ap.add_argument("--only", help="comma separated job names")
    a = ap.parse_args()
    cfg = json.load(open(a.jobfile, encoding="utf-8"))
    only = set(a.only.split(",")) if a.only else None
    for j in cfg["jobs"]:
        if only and j["name"] not in only:
            continue
        run_job(j, cfg.get("style", ""), cfg.get("negative", ""))
