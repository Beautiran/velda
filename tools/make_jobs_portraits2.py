"""Second set of hero portraits: more races, ages, builds, abilities and androgynous faces."""
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
base = json.load(open(os.path.join(HERE, "jobs_4_portraits.json"), encoding="utf-8"))
NEG = base["negative"] + ", nude, naked, cleavage, bare shoulders, bare chest, revealing clothes, child, loli, shota, caricature"
TAIL = "adult, fully clothed, high collar, dignified, portrait, upper body, front view, simple background, dark blue-grey background"
P = {
 "fighter_9":  "1girl, fighter, east asian woman, 35 years old, black hair in a topknot, lamellar plate armor, calm and determined",
 "fighter_10": "1boy, fighter, black man, african, very dark brown skin, bald head, short beard, 40 years old, heavy steel plate armor",
 "fighter_11": "1girl, fighter, polynesian woman, brown skin, heavyset broad strong build, plus size, thick curly black hair, 45 years old, chainmail and steel pauldrons",
 "fighter_12": "1boy, fighter, native american man, brown skin, long grey hair, eyepatch over one eye, old veteran, 60 years old, leather and steel armor",
 "mage_9":     "1boy, wizard, black man, african, dark brown skin, very old, short white hair and white beard, deep blue embroidered robe",
 "mage_10":    "1girl, wizard, east asian old woman, 70 years old, wrinkles, grey hair in a bun, round spectacles, dark purple robe",
 "mage_11":    "1other, androgynous wizard, indigenous features, warm brown skin, one long black braid, 30 years old, teal hooded robe",
 "mage_12":    "1boy, wizard, middle eastern man, olive skin, curly dark hair, full dark beard, heavyset build, 40 years old, crimson embroidered robe",
 "cleric_8":   "1boy, cleric, filipino man, southeast asian, tan skin, chubby, round face, kind smile, short black hair, white and gold vestments",
 "cleric_9":   "1girl, cleric, black old woman, african, dark brown skin, 65 years old, short white hair, white hooded vestments, wooden holy symbol",
 "cleric_10":  "1girl, cleric, middle eastern woman, olive skin, dark eyes, cream headscarf, blue vestments, 40 years old",
 "cleric_11":  "1boy, cleric, blind priest, closed eyes, white cloth blindfold, east asian man, 28 years old, grey vestments",
 "rogue_8":    "1boy, rogue, korean man, east asian, black hair, 25 years old, dark green hood and leather armor",
 "rogue_9":    "1other, androgynous rogue, vitiligo, patches of pale and brown skin, short cropped hair, 30 years old, grey hood and leather armor",
 "rogue_10":   "1girl, rogue, vietnamese woman, southeast asian, tan skin, burn scar on one side of the face, 40 years old, short black hair, dark leather armor",
 "rogue_11":   "1boy, rogue, black man, dark brown skin, dreadlocks, scar through the eyebrow, 30 years old, brown leather armor and a dark scarf",
}
jobs = [{"name": "por_" + k, "w": 768, "h": 1024, "seed": 4000 + i, "steps": 24, "negative": NEG, "prompt": v + ", " + TAIL}
        for i, (k, v) in enumerate(P.items())]
json.dump({"style": base["style"], "negative": NEG, "jobs": jobs}, open(os.path.join(HERE, "jobs_6_portraits.json"), "w", encoding="utf-8"), indent=1)
print(len(jobs), "jobs")
