"""Installs one monster picture from art_raw/mon_<name>.png without reprocessing every asset. A picture that already has
transparency (tools/trace_tyrant.py) is used as it is; one painted on white is cut out.
    <comfy .venv python> tools/place_monster.py warlord
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
# only the helper functions and settings of the asset script
exec(open(os.path.join(HERE, "process_assets.py"), encoding="utf-8").read().split("\nmanifest = ")[0])

CUT = {"warlord": dict(pockets=False, bright_min=225, step_tol=8)}      # bright steel must not count as background

for mid in sys.argv[1:]:
    src = Image.open(os.path.join(RAW, f"mon_{mid}.png"))
    done = src.mode == "RGBA" and src.getextrema()[3][0] < 255
    im = crop_alpha(drop_islands(src if done else cutout(src, **CUT.get(mid, {}))))
    fit(im, 420).save(os.path.join(OUT, "monsters", mid + ".png"), optimize=True)
    fit(im, 176).save(os.path.join(OUT, "lo", "monsters", mid + ".png"), optimize=True)
    print(mid, "placed", im.size)
