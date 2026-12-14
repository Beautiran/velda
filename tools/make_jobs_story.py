"""Writes tools/jobs_11_story.json: one painting for each story scene. The names match the `art` keys in js/story.js.
    python tools/make_jobs_story.py
"""
import json
import os

STYLE = ("fantasy storybook illustration, oil painting, painterly, dark fantasy, warm lamplight against cool shadow, "
         "rich colors, detailed background, wide shot, masterpiece")
NEGATIVE = ("photo, photograph, photorealistic, 3d render, text, letters, watermark, signature, logo, frame, border, "
            "blurry, lowres, deformed, extra limbs, extra fingers, nsfw, nude, naked, cleavage, bare shoulders, bare chest, "
            "revealing clothes, child, loli, shota, anime, chibi, caricature, gore, blood, paintbrush, computer, screen")
NOBODY = ", no humans, scenery"

SCENES = {
    "intro1": "a small medieval town on a winter night seen from a hill, snow on roofs, a lit lantern in every window, a few windows gone dark, tall bell tower" + NOBODY,
    "intro2": "2girls, two adult women in a cottage doorway at night, one woman with brown skin and a grey braid and blue wool coat looking heartbroken, the other with red hair and cream shawl smiling politely and puzzled, an oil lamp between them, fully clothed, long sleeves",
    "intro3": "1girl, adult woman with brown skin, grey braid, blue wool coat, holding a lantern and a large old iron key, standing at an ancient wooden door in the stone foot of a bell tower, stairs going down into darkness, fully clothed",
    "arrive1": "ancient crypt cellar, stone tombs, melted cold candles, an empty suit of armour leaning on a pillar, a descending stair, dusty blue light" + NOBODY,
    "arrive2": "flooded old stone sewer tunnel, black water flowing in channels, arched brickwork, green mist, faint pale wisps rising from the water" + NOBODY,
    "arrive3": "underground fortress of red stone walls, faded brown war banners, big war drums, braziers, empty battlements" + NOBODY,
    "arrive4": "deep natural cavern strung with spider silk, small keepsakes tied into the webs, a button, a ribbon, a little shoe, soft amber light" + NOBODY,
    "arrive5": "frozen underground hall, white frost on pillars, silhouettes of armoured figures frozen mid step inside blocks of blue ice, a stair turned into a slope of ice" + NOBODY,
    "arrive6": "underground grotto of giant violet mushrooms, drifting glowing spores, soft warm purple light, garden beds, a ring of carved runes in the rock" + NOBODY,
    "arrive7": "underground blacksmith forge, anvil and hammer, glowing embers, a whole wall covered with hundreds of hanging iron keys" + NOBODY,
    "arrive8": "a homely kitchen grown huge and crooked in darkness, a wooden table, two chairs, a single low oil lamp burning in a window, a closed door with light under it" + NOBODY,
    "release1": "1boy, solo, tired old knight captain, weathered face, grey beard, dented dark armour and black cloak, kneeling in a crypt and holding out an iron key with a gentle smile",
    "release2": "1boy, solo, thin old east asian man, wet grey hair, simple brown robe, sitting in shallow clear sunlit water in a sewer tunnel, holding out an iron key, relieved, fully clothed",
    "release3": "1girl, solo, older goblin woman general, green skin, pointed ears, grey braids, scarred dented red armour, lowering a large axe, proud sad eyes, red stone wall behind, fully clothed",
    "release4": "1girl, solo, adult woman tracker, olive skin, long dark hair, brown hooded leather coat, kneeling among spider silk, open hand holding a blue button and an iron key, small friendly cave spiders around",
    "release5": "1boy, solo, enormous frost giant with a long white beard, fur clothes, sitting heavily on the floor of an ice cave as the ice melts, gentle small smile, eyes closing, an iron key on the floor",
    "release6": "1other, solo, androgynous adult healer, freckled, short silver hair with small violet mushroom caps in it, long green robe with high collar, holding an iron key and a cloth mask, fading purple mushrooms around, fully clothed",
    "release7": "1girl, solo, strong adult black woman blacksmith, short coiled hair, leather apron over a long sleeved shirt, holding a tiny silver ring up to the forge light, tears and a soft smile, fully clothed",
    "end1": "a golden crown far too small to fill the darkness, lying on a wooden floor beside a warm oil lamp, a soft halo of light, pale motes rising, a quiet crooked kitchen" + NOBODY,
    "end2": "1girl, solo, gentle translucent spirit of a tall adult woman with very long hair and a long high collared dress, sitting on the floor beside an oil lamp, holding out her hand, warm golden glow, fully clothed",
    "end3": "bright spring morning in a medieval town square under a tall bell tower, two adult women in long wool dresses embracing and laughing, lanterns in windows, blossom, warm sunshine, fully clothed",
    "nameless1": "hundreds of small glowing birds made of light rushing upward from an empty throne and a fallen crown in a dark sanctum" + NOBODY,
    "nameless2": "a single oil lamp burning in a frosted cottage window on a quiet winter night, snow, dark town beyond" + NOBODY,
}

jobs = [{"name": "story_" + k, "w": 1216, "h": 832, "seed": 9100 + i, "steps": 26, "prompt": p} for i, (k, p) in enumerate(SCENES.items())]
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "jobs_11_story.json")
with open(path, "w", encoding="utf-8") as f:
    json.dump({"style": STYLE, "negative": NEGATIVE, "jobs": jobs}, f, indent=1)
print(len(jobs), "jobs written")
