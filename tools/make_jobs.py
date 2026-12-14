"""Write the ComfyUI job lists and the guide images for every Velda asset.
Run with ComfyUI's Python (it has Pillow + numpy):   <comfy .venv python> tools/make_jobs.py
Produces tools/jobs_*.json and art_raw/init/*.png.  Then:  python tools/run_batch.py
"""
import json
import math
import os
import random

from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "..", "art_raw")
INIT = os.path.join(RAW, "init")
os.makedirs(INIT, exist_ok=True)
T = json.load(open(os.path.join(HERE, "themes.json"), encoding="utf-8"))["themes"]

PAINT = ("fantasy illustration, oil painting, painterly, visible brush strokes, traditional media, "
         "dark fantasy, dramatic lighting, rich colors, concept art")
NEG = ("photo, photograph, photorealistic, realistic, 3d render, text, watermark, signature, logo, frame, border, "
       "multiple characters, cropped, blurry, lowres, deformed, extra limbs, nsfw, anime, chibi, computer, monitor, "
       "screen, keyboard, desk, room, furniture, glow, halo")
NEG_CUT = NEG + ", scenery, detailed background, background, wall, floor, ground, pipe, tunnel, grass, shadow, cast shadow"
NEG_TEX = NEG + ", perspective, scene, building, arch, window, door, people, creature, text, object, lamp"


def hexrgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def jit(c, rnd, a=14):
    return tuple(max(0, min(255, v + rnd.randint(-a, a))) for v in c)


# ---------------------------------------------------------------- guide images
def guide_bricks(pal, mortar, bw, size=768, seed=1):
    rnd = random.Random(seed)
    im = Image.new("RGB", (size, size), hexrgb(mortar))
    d = ImageDraw.Draw(im)
    bh = size // 8
    bw = bw * (size // 64)
    for r in range(8):
        off = (r % 2) * bw // 2
        for x in range(-off, size, bw):
            d.rectangle([x + 5, r * bh + 5, x + bw - 5, r * bh + bh - 5], fill=jit(hexrgb(rnd.choice(pal)), rnd))
    return im


def guide_rocks(pal, mortar, size=768, seed=1):
    rnd = random.Random(seed)
    im = Image.new("RGB", (size, size), hexrgb(mortar))
    d = ImageDraw.Draw(im)
    for _ in range(70):
        x, y, rad = rnd.randint(0, size), rnd.randint(0, size), rnd.randint(40, 110)
        c = jit(hexrgb(rnd.choice(pal)), rnd, 18)
        for dx in (-size, 0, size):
            for dy in (-size, 0, size):
                d.ellipse([x + dx - rad, y + dy - rad * 0.8, x + dx + rad, y + dy + rad * 0.8], fill=c)
    return im.filter(ImageFilter.GaussianBlur(2))


def guide_flags(pal, grout, cells=3, size=768, seed=1):
    rnd = random.Random(seed)
    im = Image.new("RGB", (size, size), hexrgb(grout))
    d = ImageDraw.Draw(im)
    s = size // cells
    for r in range(cells):
        for c in range(cells):
            d.rectangle([c * s + 6, r * s + 6, c * s + s - 6, r * s + s - 6], fill=jit(hexrgb(rnd.choice(pal)), rnd))
    return im


def guide_planks(pal, seed=1, size=768):
    rnd = random.Random(seed)
    im = Image.new("RGB", (size, size), (20, 10, 8))
    d = ImageDraw.Draw(im)
    w = size // 6
    for i in range(6):
        d.rectangle([i * w + 4, 0, i * w + w - 4, size], fill=jit(hexrgb(rnd.choice(pal)), rnd))
    return im


# ---------------------------------------------------------------- texture jobs
TEXT = [
    ("old grey-blue stone brick wall, cracked, dusty, weathered", "grey flagstone floor, worn cracked stone tiles, dust", "dark grey rough stone masonry ceiling"),
    ("mossy green-grey brick wall, damp, slimy, moss patches", "wet mossy flagstones, puddles, green slime", "dark damp stone ceiling covered in moss"),
    ("red brick castle wall, weathered, cracked mortar", "tan ochre flagstone floor, worn and dusty", "dark red-brown wooden ceiling planks"),
    ("brown rough cave rock wall, natural stone, cracks", "brown dirt and pebbles cave floor", "dark brown rough cave rock ceiling"),
    ("frozen pale blue stone brick wall, frost, ice crystals", "pale blue frosted flagstones, ice", "frosted blue stone ceiling, ice"),
    ("purple rocky cave wall with faint glowing purple moss, flat rock surface, no mushrooms, no plants", "dark purple stone floor with moss patches, flat surface, no mushrooms", "dark purple rock ceiling, flat rock surface, no mushrooms"),
    ("black basalt brick wall with glowing orange cracks, soot", "dark stone floor with ash and glowing embers", "black soot covered stone ceiling"),
    ("black obsidian brick wall with faint red glowing lines", "black polished stone floor with red runes", "dark obsidian ceiling with red glow"),
]
THEME_SLUG = ["crypt", "sewers", "keep", "caverns", "frozen", "grotto", "forge", "sanctum"]


def texture_jobs():
    jobs = []
    for i, th in enumerate(T):
        slug = THEME_SLUG[i]
        wall = guide_rocks(th["wall"], th["mortar"], seed=i) if th["kind"] == "rock" else guide_bricks(th["wall"], th["mortar"], th["bw"], seed=i)
        wall.save(os.path.join(INIT, f"wall_{slug}.png"))
        fl = guide_flags(th["floor"], th["mortar"], 3, seed=i + 20) if th["kind"] != "rock" else guide_rocks(th["floor"], th["mortar"], seed=i + 20)
        fl.save(os.path.join(INIT, f"floor_{slug}.png"))
        ce = guide_planks(th["ceil"], seed=i + 40) if i == 2 else guide_flags(th["ceil"], th["mortar"], 2, seed=i + 40)
        ce.save(os.path.join(INIT, f"ceil_{slug}.png"))
        for kind, prompt, ini, den in (("wall", TEXT[i][0], f"wall_{slug}", 0.62), ("floor", TEXT[i][1], f"floor_{slug}", 0.6), ("ceil", TEXT[i][2], f"ceil_{slug}", 0.6)):
            jobs.append({"name": f"tex_{kind}_{slug}", "w": 768, "h": 768, "seed": 300 + i, "init": f"art_raw/init/{ini}.png", "denoise": den,
                         "steps": 26, "prompt": prompt + ", flat texture, front view, even lighting, no objects", "negative": NEG_TEX})
    # doors and stairs: full cell images
    jobs += [
        {"name": "tex_door_locked", "w": 768, "h": 768, "seed": 401, "steps": 26, "negative": NEG,
         "prompt": "no humans, heavy wooden dungeon door with iron bands and a big iron padlock set in a stone archway, flat front view, centered, symmetrical, stone wall around it"},
        {"name": "tex_door_open", "w": 768, "h": 768, "seed": 402, "steps": 26, "negative": NEG,
         "prompt": "no humans, open stone archway doorway with stone stairs leading down into warm golden light, flat front view, centered, symmetrical, stone wall around it"},
        {"name": "tex_stairs_up", "w": 768, "h": 768, "seed": 403, "steps": 26, "negative": NEG,
         "prompt": "no humans, stone archway with a stone staircase going up into cool blue daylight, flat front view, centered, symmetrical, stone wall around it"},
    ]
    return jobs


# ---------------------------------------------------------------- monsters
WIDE = (1024, 768)
TALL = (768, 1024)
MON = {
    "rat": ("giant rat, huge sewer rat with brown fur, red eyes, bared yellow fangs, hunched, no humans", WIDE),
    "skeleton": ("undead skeleton warrior, bare bones, rusty sword and cracked round shield, glowing orange eyes, tattered cloth", TALL),
    "kobold": ("kobold, small reptilian dog-faced humanoid, red-brown scaly skin, ragged clothes, holding a wooden club, snarling", TALL),
    "boneWarden": ("skeleton warden boss, large skeleton in rusted horned iron helmet with a crown, huge greatsword, tattered black cloak, glowing red eyes, imposing", TALL),
    "slime": ("a single amorphous mound of dark murky green acidic slime, low blobby heap, glossy, bubbling, dripping, a few tiny glowing yellow eyes floating inside the goo, ominous, no humans", WIDE),
    "ratman": ("ratman, humanoid rat in ragged leather armor holding a rusty short sword, yellow eyes, standing upright", TALL),
    "zombie": ("rotting zombie, grey-green decaying skin, ragged torn brown clothes, mouth open, arms hanging forward, standing upright, feet on plain white", TALL),
    "oozeKing": ("a huge amorphous mound of dark swamp-green acidic slime, a rusted iron crown on top of the goo, many tiny glowing eyes floating inside, ominous, dungeon boss monster, no humans", WIDE),
    "goblin": ("goblin, small green skin, big pointed ears, leather armor, wooden club, grinning", TALL),
    "hobgoblin": ("hobgoblin soldier, orange-red skin, iron helmet, red armor, axe, disciplined", TALL),
    "wolf": ("dire wolf, huge grey wolf, snarling, fangs, front view, no humans", WIDE),
    "cavespider": ("giant cave spider, brown and black hairy, eight legs, red eyes, fangs, front view, no humans", WIDE),
    "bear": ("cave bear, huge brown bear, roaring, claws, front view, no humans", WIDE),
    "troglodyte": ("troglodyte, grey scaly humanoid cave dweller with a head crest, claws, loincloth, hunched", TALL),
    "broodmother": ("giant spider queen, huge dark purple spider with golden markings, many yellow eyes, egg sac, no humans", WIDE),
    "icewraith": ("ice wraith, ghostly spirit made of frost, pale blue hooded robe, glowing white eyes, ethereal, floating", TALL),
    "frostwolf": ("frost wolf, white and blue fur, icy fangs, glowing blue eyes, front view, no humans", WIDE),
    "frozenDead": ("frozen skeleton warrior covered in ice and frost, blue glow in eye sockets, rusty sword", TALL),
    "frostGiant": ("frost giant, huge blue-skinned giant with a white beard, fur and iron armor, great axe, icicles", TALL),
    "sporeSlime": ("purple spore slime, gelatinous blob with glowing mushrooms growing on it, no humans", WIDE),
    "myconid": ("myconid mushroom man, humanoid fungus creature with a purple mushroom cap head, pale body, floating spores", TALL),
    "venomspider": ("venomous green spider, toxic green body with yellow markings, dripping fangs, magenta eyes, front view, no humans", WIDE),
    "sporeLord": ("mushroom lord, giant fungal humanoid king with a huge magenta mushroom cap crown, floating spores", TALL),
    "fireImp": ("fire imp, small red demon with horns and bat wings, flames on its body, yellow eyes, grinning", TALL),
    "lavaSlime": ("lava slime, molten orange magma blob, glowing, cracks of fire, dripping, no humans", WIDE),
    "golem": ("iron golem, giant animated iron statue, rivets, glowing orange eyes, heavy fists", TALL),
    "forgeTyrant": ("forge tyrant, huge fire demon blacksmith lord, molten skin, black armor, horned helmet, giant hammer", TALL),
    "wraith": ("wraith, hooded purple shadow spirit, glowing red eyes, tattered robe, floating, no legs", TALL),
    "demon": ("horned demon, crimson skin, bat wings, big sword, glowing yellow eyes", TALL),
    "watcher": ("floating eyeball monster, one giant green eye, many small eyestalks, tentacles, fangs, no humans", WIDE),
    "lichKing": ("lich king, skeletal sorcerer king, golden crown, purple robes, staff with green flame, glowing green eyes", TALL),
}


def monster_jobs():
    jobs = []
    for i, (mid, (desc, (w, h))) in enumerate(MON.items()):
        jobs.append({"name": f"mon_{mid}", "w": w, "h": h, "seed": 500 + i, "steps": 24, "negative": NEG_CUT,
                     "prompt": "(white background:1.4), (simple background:1.3), isolated on white, " + desc + ", full body, solo, front view facing the viewer"})
    return jobs


# ---------------------------------------------------------------- icons
ICON = {
    "weapon_dagger": "a single steel dagger with a leather wrapped grip",
    "weapon_sword": "a single steel longsword with a brass crossguard and leather grip",
    "weapon_rapier": "a single slender rapier with an ornate swept hilt guard",
    "weapon_axe": "a single battle axe with a wooden handle and a broad steel blade",
    "weapon_mace": "a single flanged steel mace with a wooden handle",
    "weapon_spear": "a single long spear with a steel head and wooden shaft",
    "weapon_bow": "a single wooden longbow with a string",
    "weapon_staff": "a single wizard's wooden staff topped with a glowing blue crystal",
    "weapon_wand": "a single short magic wand with a glowing tip",
    "armor_hat": "a pointed blue wizard hat with a brim",
    "armor_helm": "a steel helmet with a nose guard",
    "armor_horned": "a steel viking helmet with two curved horns",
    "armor_greathelm": "a steel full-face great helm with a visor slit and a red plume",
    "armor_robe": "a folded blue cloth mage robe with gold trim",
    "armor_leather": "a brown leather cuirass with straps and studs",
    "armor_chain": "a chainmail hauberk shirt made of steel rings",
    "armor_plate": "a shining steel plate armor breastplate with pauldrons",
    "armor_buckler": "a small round steel buckler shield",
    "armor_round": "a round wooden shield with a steel rim and boss",
    "armor_kite": "a steel kite shield with a red cross",
    "armor_tower": "a large rectangular steel tower shield with a red stripe",
    "ring_might": "a gold ring with a large red ruby",
    "ring_vitality": "a gold ring with a large green emerald",
    "ring_mind": "a gold ring with a large blue sapphire",
    "ring_ward": "a gold ring with a large yellow topaz",
    "ring_swift": "a gold ring with a large cyan aquamarine",
    "ring_regen": "a gold ring with a large lime green peridot",
    "ring_clarity": "a gold ring with a large clear white diamond",
    "ring_vampire": "a dark gold ring with a large purple amethyst",
    "ring_fortune": "a gold ring with a large bright yellow citrine and tiny gold coins",
    "potion_health": "a glass flask with a cork stopper filled with glowing red liquid",
    "potion_mana": "a glass flask with a cork stopper filled with glowing blue liquid",
    "key_level": "an ornate golden key with a decorative bow",
}


def icon_jobs():
    jobs = [{"name": f"icon_{k}", "w": 640, "h": 640, "seed": 700 + i, "steps": 22, "negative": NEG_CUT,
             "prompt": "(white background:1.4), (simple background:1.3), isolated on white, no humans, " + d + ", game inventory item, object focus, centered"}
            for i, (k, d) in enumerate(ICON.items())]
    extra = [("icon_chest_closed", 768, 640, 801, "a closed wooden treasure chest with iron bands and a golden lock, front view"),
             ("icon_chest_open", 768, 640, 802, "an open wooden treasure chest overflowing with gold coins and gems, front view"),
             ("icon_torch", 640, 768, 803, "a wall mounted iron torch sconce with a burning flame, front view")]
    for n, w, h, seed, d in extra:
        jobs.append({"name": n, "w": w, "h": h, "seed": seed, "steps": 22, "negative": NEG_CUT,
                     "prompt": "(white background:1.4), (simple background:1.3), isolated on white, no humans, " + d + ", object focus, centered"})
    return jobs


# ---------------------------------------------------------------- hero portraits
PORT = {
    "fighter": ["steel plate armor and a red tabard, scar on the cheek", "chainmail coif and a round helmet, stern", "heavy plate armor with a plumed helmet, grim",
                "leather and steel armor, battered, scar, short hair", "silver plate armor, noble, confident", "dwarf-like stocky warrior with a braided beard and iron helm",
                "plate armor with a blue cloak, determined", "viking style warrior with a horned helmet and a fur cloak"],
    "cleric": ["white and gold robes with a holy symbol, kind face", "chainmail under a white tabard with a sun symbol, calm", "hooded green and gold priest robes, serene",
               "plate armor with a holy symbol and a white cloak, devout", "elderly priest with a white beard and blue robes", "young acolyte in white robes with a golden circlet",
               "grey robes with a silver holy symbol, wise", "battle priest in chainmail and a hood, stern"],
    "mage": ["blue wizard robes and a pointed hat, long beard", "purple hooded robes, glowing eyes, mysterious", "red robes with gold embroidery, circlet, confident",
             "dark grey robes with a high collar, pale, intense", "green robes with leaves and a wooden amulet, nature mage", "elderly wizard with white hair and a starry cloak",
             "young apprentice in blue robes holding a glowing orb", "black robes with silver runes, sharp features"],
    "rogue": ["dark hooded leather armor, half-covered face, sharp eyes", "green leather armor with a hood, smirking", "black leather with a scarf over the face, dark skin",
              "brown leather armor with a feathered cap, cheerful", "grey hooded cloak with daggers on the shoulders, grim", "red bandana and leather vest, scar, grin",
              "dark purple hood and leather, pale, calm", "ragged hood with a mask, lean face, intense"],
}
PEOPLE = [("1girl", "light skin", "long brown hair"), ("1boy", "dark skin", "short black hair"), ("1girl", "tan skin", "red hair"), ("1boy", "light skin", "blond hair"),
          ("1girl", "dark skin", "black braided hair"), ("1boy", "tan skin", "dark curly hair"), ("1girl", "light skin", "short silver hair"), ("1boy", "light skin", "grey hair")]


def portrait_jobs():
    jobs = []
    n = 0
    for cls, descs in PORT.items():
        for k, desc in enumerate(descs):
            who, skin, hair = PEOPLE[k]
            jobs.append({"name": f"por_{cls}_{k}", "w": 768, "h": 1024, "seed": 900 + n, "steps": 24, "negative": NEG,
                         "prompt": f"{who}, {cls}, {skin}, {hair}, {desc}, portrait, upper body, front view, simple background, dark blue-grey background"})
            n += 1
    return jobs


if __name__ == "__main__":
    style = PAINT
    sets = {"jobs_1_monsters": monster_jobs(), "jobs_2_textures": texture_jobs(), "jobs_3_icons": icon_jobs(), "jobs_4_portraits": portrait_jobs()}
    for name, jobs in sets.items():
        json.dump({"style": style if name != "jobs_2_textures" else "painting, textured, painterly", "negative": NEG, "jobs": jobs},
                  open(os.path.join(HERE, name + ".json"), "w", encoding="utf-8"), indent=1)
        print(name, len(jobs))
