"""Repaints for story pictures that did not show what their words say: two candidates each, written to
tools/jobs_15_story_match.json. Candidates land in art_raw/cand15_*.png; copy the chosen one to art_raw/story_<name>.png.
    python tools/make_jobs_story_match.py
"""
import json
import os

from make_jobs_story import NEGATIVE

STYLE = ("(oil painting \\(medium\\):1.2), painterly, fantasy book illustration, medieval, dark fantasy, "
         "deep shadows, warm lantern light, rich colors, masterpiece")
NEG = NEGATIVE + ", (photorealistic:1.3), modern, electric lamp, floating objects"
NOBODY = ", (no humans:1.3), still scenery"
MAREN = ("1girl, solo, adult woman with (dark brown skin:1.4), (long black braided hair:1.3), "
         "(tan brown wool winter coat with cream fur collar:1.3)")

# name: (prompt, extra negative)
SCENES = {
    "intro3": (MAREN + ", serious worried face, holding up (one large old iron key:1.4) in her hand, lantern in the other hand, "
               "standing at an (ancient arched wooden door:1.3) in the stone foot of a bell tower, night, snow", "two keys, giant key, hood up, black robe"),
    "arrive1": ("dark ancient crypt, (rows of stone tombs with carved lids:1.4), (melted cold candles:1.3), "
                "an empty suit of armour, worn stone stairs coming down, dusty blue light" + NOBODY, "windows, daylight"),
    "arrive2": ("(underground sewer tunnel:1.4), (inky black water:1.5) in a brick channel, ghostly pale green wisps rising from the water, "
                "dripping arches, total darkness beyond, gloomy green mist" + NOBODY, "daylight, sky, sunlight, plants, grass, flowers, outdoors, exit"),
    "arrive3": ("underground fortress hall, (deep red stone walls:1.5), (tattered faded brown war banners hanging:1.4), "
                "(large war drums with leather skins on wooden stands:1.3), iron braziers, battlements" + NOBODY, "taiko, barrels, windows"),
    "arrive4": ("rough natural cave, (thick white spider silk strung from wall to wall:1.3), (small keepsakes knotted into the silk threads:1.4), "
                "(a small leather child's shoe hanging:1.3), (coloured ribbons:1.3), (big buttons:1.2), amber light, close view" + NOBODY, "window, gate, door"),
    "arrive5": ("frozen underground hall, white frost on pillars, (armoured soldiers frozen mid-step inside tall blocks of clear blue ice:1.5), "
                "a stone staircase frozen into a smooth white slope of ice" + NOBODY.replace("(no humans:1.3), ", ""), "windows, daylight"),
    "arrive7": ("underground blacksmith forge, (anvil with a hammer in the foreground:1.4), (roaring furnace with glowing embers:1.4), "
                "(one wall covered with racks of hundreds of old iron keys:1.4), sparks, ash" + NOBODY, "windows, daylight, chapel"),
    "arrive8": ("(oversized giant wooden kitchen table:1.4) and (two huge tall wooden chairs:1.4) towering in a dark crooked kitchen, "
                "leaning walls, (bare empty plaster wall on the left:1.3), (a single low oil lamp on the windowsill of a black night window:1.4), "
                "low angle view, a closed wooden door at the back" + NOBODY, "framed paintings, picture frames, landscape painting, daylight"),
    "release5": ("1boy, solo, enormous frost giant with pale blue skin and long white beard, brown fur cloak, sitting heavily on the floor "
                 "of a dark (underground ice cavern:1.4), (eyes closed:1.4), small content smile, melting water dripping, stone ceiling overhead, "
                 "an iron key lying on the floor", "sky, trees, forest, mountains, outdoors, open eyes"),
    "release7": ("1girl, solo, adult woman blacksmith with brown skin and dark hair tied in a low bun, white linen shirt and leather apron, "
                 "(holding a tiny silver ring between finger and thumb:1.4) up to the light of a (glowing forge:1.4), (anvil:1.3) beside her, "
                 "soft sad smile, underground smithy, medium shot", "doorway, ring worn on finger"),
}

jobs = [{"name": f"cand15_{k}_{c}", "w": 1024, "h": 704, "seed": 9900 + 10 * i + n, "steps": 26, "prompt": p, "negative": NEG + ", " + extra}
        for n, c in enumerate("ab") for i, (k, (p, extra)) in enumerate(SCENES.items())]
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "jobs_15_story_match.json")
with open(path, "w", encoding="utf-8") as f:
    json.dump({"style": STYLE, "negative": NEG, "jobs": jobs}, f, indent=1)
print(len(jobs), "jobs written")
