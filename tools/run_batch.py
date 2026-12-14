"""Run every job list in order through ComfyUI; finished images are skipped, so it can be stopped and resumed.
    python tools/run_batch.py
"""
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
for name in ("jobs_1_monsters", "jobs_2_textures", "jobs_3_icons", "jobs_4_portraits"):
    print("== " + name, flush=True)
    subprocess.run([sys.executable, os.path.join(HERE, "comfy_gen.py"), os.path.join(HERE, name + ".json")], check=False)
print("BATCH COMPLETE", flush=True)
