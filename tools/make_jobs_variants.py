"""More wall / floor / ceiling variants per level theme (repainted from the first texture of each theme),
plus the two pale ice monsters painted on a dark background so they can be cut out cleanly.
Run with ComfyUI's Python:  <comfy python> tools/make_jobs_variants.py   then   python tools/comfy_gen.py tools/jobs_5_variants.json
"""
import json
import os
HERE = os.path.dirname(os.path.abspath(__file__))
SL = ["crypt", "sewers", "keep", "caverns", "frozen", "grotto", "forge", "sanctum"]
NEG = ("photo, photograph, photorealistic, realistic, 3d render, text, watermark, signature, logo, frame, border, multiple characters, "
       "blurry, lowres, deformed, nsfw, anime, chibi, perspective, scene, building, arch, window, door, people, creature, object, lamp, "
       "computer, monitor, screen")
WALL = ["old grey-blue stone brick wall", "mossy green-grey brick wall", "red brick castle wall", "brown rough cave rock wall",
        "frozen pale blue stone brick wall", "purple rocky cave wall", "black basalt brick wall", "black obsidian brick wall"]
W2 = ["heavily cracked and chipped, missing mortar, weathered", "heavily cracked, dripping water stains, weathered", "cracked, chipped, missing bricks, weathered",
      "deep cracks and crevices, loose stones", "cracked and chipped, frost damage", "cracked, broken stones, dusty", "cracked, broken, chipped, ash and soot", "cracked and chipped, scratches"]
W3 = ["dusty with cobwebs and dark stains", "heavy moss, slime and wet stains", "scorched with soot stains and burn marks", "mineral veins and damp patches",
      "thick frost and ice crystals", "faint glowing purple moss and spore dust, no mushrooms", "glowing orange lava cracks and soot", "faint glowing red occult runes carved in the stone"]
FLOOR = ["cracked broken grey flagstones with small debris", "wet mossy flagstones with puddles and slime", "cracked broken ochre flagstones with dust and debris",
         "dirt floor with pebbles, rocks and small cracks", "icy frosted flagstones with cracks", "dark purple stone floor with moss and roots, no mushrooms",
         "dark stone floor with ash, cinders and glowing cracks", "black polished stone floor with faint red runes and cracks"]
CEIL = ["dark stone ceiling with cobwebs", "damp stone ceiling with dripping moss", "dark wooden ceiling planks with beams and cobwebs",
        "dark rock ceiling with stalactites", "frosted stone ceiling with icicles", "dark rock ceiling with hanging roots, no mushrooms",
        "soot black stone ceiling with iron beams", "dark obsidian ceiling with faint red cracks"]
jobs = []
for i, s in enumerate(SL):
    for tag, prompt, den, kind in (("wall2", f"{WALL[i]}, {W2[i]}", 0.5, "wall"), ("wall3", f"{WALL[i]}, {W3[i]}", 0.52, "wall"),
                                   ("floor2", FLOOR[i], 0.5, "floor"), ("ceil2", CEIL[i], 0.5, "ceil")):
        jobs.append({"name": f"tex_{tag}_{s}", "w": 768, "h": 768, "seed": 6000 + i * 10 + len(jobs) % 7, "steps": 26, "denoise": den,
                     "init": f"art_raw/tex_{kind}_{s}.png", "negative": NEG,
                     "prompt": prompt + ", flat texture, front view, even lighting, no objects"})
json.dump({"style": "painting, textured, painterly", "negative": NEG, "jobs": jobs}, open(os.path.join(HERE, "jobs_5_variants.json"), "w", encoding="utf-8"), indent=1)
print(len(jobs))
