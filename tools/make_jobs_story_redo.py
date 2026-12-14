"""Second round for the story paintings that missed: two candidates each, written to tools/jobs_12_story_redo.json.
    python tools/make_jobs_story_redo.py
"""
import json
import os

from make_jobs_story import NEGATIVE

STYLE = ("(oil painting \\(medium\\):1.2), painterly, fantasy book illustration, medieval, dark fantasy, "
         "deep shadows, warm lantern light, rich colors, masterpiece")
NEG = NEGATIVE + (", (photorealistic:1.3), modern, modern clothes, electric lamp, lampshade, kitchen sink, stove, mask on face, "
                  "surgical mask, santa claus")
NOBODY = ", (no humans:1.3), still scenery"

SCENES = {
    "intro2": "2girls, at a cottage doorway at night, snow, left woman has (dark brown skin:1.4) and (long grey braid:1.3) and (blue wool cloak:1.3), sad worried face, holding an oil lamp, right woman has (curly red hair:1.3) and cream knitted shawl, polite puzzled smile, medieval peasant dresses, long sleeves",
    "intro3": "1girl, solo, adult woman with (dark brown skin:1.4), (long grey braid:1.3), (blue wool cloak:1.3), medieval, holding up a (large old iron key:1.4) and a lantern, small arched ancient door at the foot of a stone bell tower, dark stairs going down, night, snow",
    "arrive2": "(black water:1.5), dark flooded stone sewer tunnel, inky black canal, ghostly pale green wisps rising from the water, green mist, dripping arches, gloomy" + NOBODY,
    "arrive3": "huge underground goblin fortress hall, (red brick walls:1.4), tattered brown war banners, (giant war drums:1.4) with leather skins and drumsticks on wooden stands, iron braziers" + NOBODY,
    "arrive4": "rough natural cave, (thick white spider silk strung between rocks:1.3), small keepsakes hanging knotted in the silk threads, (buttons, coloured ribbons, a small leather child shoe:1.2), amber light" + NOBODY,
    "arrive7": "underground blacksmith forge, anvil with hammer, roaring furnace, (wall covered with hundreds of hanging old keys:1.5), skeleton keys on hooks in rows, sparks" + NOBODY,
    "arrive8": "surreal giant kitchen in darkness, (oversized towering wooden table and two huge chairs:1.3), crooked leaning walls, a child's chalk drawing on the wall, one small oil lamp burning low in a black window, closed door with a line of light under it, night" + NOBODY,
    "release4": "1girl, solo, adult woman ranger, brown leather hooded coat, kneeling in a cave, (open palm showing a small blue button:1.4), sad grateful face looking at her hand, (white spider silk threads all around:1.3), small friendly spiders, close view",
    "release5": "1boy, solo, (colossal giant:1.4) filling an ice cavern, towering over tiny pine trees and barrels, frost giant with pale blue skin, long white beard, fur and leather, sitting slumped, eyes closed, small content smile, melting icicles dripping, low angle view",
    "release6": "1other, solo, androgynous healer, freckles, short silver hair with (small violet mushrooms growing in hair:1.4), long green high collared robe, bare face, gentle regretful eyes, holding out an iron key, dim grotto of fading purple mushrooms, close view",
    "release7": "1girl, solo, strong adult woman blacksmith with (very dark brown skin:1.5) and short black coily hair, linen shirt and leather apron, holding up a (tiny silver ring between finger and thumb:1.4) in orange forge light, tearful soft smile, anvil, close view",
    "end1": "still life, a (small golden crown:1.5) resting on a wooden floor beside a lit (old brass oil lantern:1.3), pale glowing motes rising, darkness all around, close view" + NOBODY,
    "end2": "1girl, solo, (translucent glowing spirit:1.3) of a tall woman with very long pale hair, long high collared medieval dress, kneeling on a wooden floor beside an oil lantern, reaching out one hand tenderly, golden particles, dark room",
    "end3": "2girls, only two women, embracing tightly and laughing with joy, one has (dark brown skin:1.4) long grey braid and blue wool cloak, the other (curly red hair:1.3) and cream shawl, medieval town square, tall bell tower behind, spring morning, blossom",
    "nameless1": "(hundreds of small glowing white birds made of light:1.5) flying upward in a spiral from a fallen golden crown on the steps of an empty black throne, dark cathedral-like sanctum" + NOBODY,
    "nameless2": "close view of a frosted cottage window from outside at night, a single (lit oil lamp on the windowsill:1.5) glowing behind the glass, falling snow, dark blue night" + NOBODY,
}

jobs = [{"name": f"story_{k}_{c}", "w": 1024, "h": 704, "seed": 9400 + 10 * i + n, "steps": 26, "prompt": p}
        for n, c in enumerate("bc") for i, (k, p) in enumerate(SCENES.items())]
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "jobs_12_story_redo.json")
with open(path, "w", encoding="utf-8") as f:
    json.dump({"style": STYLE, "negative": NEG, "jobs": jobs}, f, indent=1)
print(len(jobs), "jobs written")
