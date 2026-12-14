"""Records all the spoken parts into assets/voice/ with the local speech model in D:\\AI\\Saya\\voice: the scene pages,
what the bosses say, and the notes and books. Needs node on PATH (to read js/story.js).
    D:\\AI\\Saya\\voice\\.venv\\Scripts\\python.exe tools/make_voice.py            everything
    D:\\AI\\Saya\\voice\\.venv\\Scripts\\python.exe tools/make_voice.py note_ boss3  only files starting so
Run it again after changing any words in story.js.
"""
import json
import os
import re
import subprocess
import sys

import numpy as np
import soundfile as sf

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
VOICE_DIR = os.environ.get("VOICE_DIR", r"D:\AI\Saya\voice")
sys.path.insert(0, VOICE_DIR)
from say import model, speak          # noqa: E402

OUT = os.path.join(ROOT, "assets", "voice")
SAY = {"Maren": "mˈæɹən", "Ilse": "ˈɪlsə", "Lich": "lˈɪtʃ"}   # names the model would read oddly

NARRATOR = ("bf_emma", 0.92)
HESK, FENN, GRISHA, ILSE = ("bm_george", 0.92), ("bm_lewis", 0.88), ("af_kore", 0.95), ("bf_isabella", 0.9)
BRANNOC, ROWAN, MARIT, VELDA = ("am_onyx", 0.82), ("am_puck", 0.9), ("bf_alice", 0.95), ("bf_lily", 0.88)
LICH = ("am_fenrir", 0.82)
# boss of level 1..8; `pitch` (below 1 = deeper) applies to the waking line only: they sound themselves again as they fall
BOSSES = [(HESK, 0.9), (FENN, 0.88), (GRISHA, 0.92), (ILSE, 0.94), (BRANNOC, 0.8), (ROWAN, 0.94), (MARIT, 0.92), (LICH, 0.72)]
# who wrote each note and book
AUTHORS = {"1a": HESK, "1b": NARRATOR, "1c": HESK, "2a": FENN, "2b": FENN, "2c": FENN, "3a": GRISHA, "3b": NARRATOR,
           "3c": GRISHA, "4a": ILSE, "4b": ILSE, "4c": ILSE, "5a": BRANNOC, "5b": VELDA, "5c": BRANNOC, "6a": ROWAN,
           "6b": ROWAN, "6c": ROWAN, "7a": MARIT, "7b": MARIT, "7c": NARRATOR, "8a": NARRATOR, "8b": VELDA, "8c": VELDA}


def spoken(text):
    """The text as it should be said: capitals would be spelled out letter by letter, and "? ? ?" is a silence."""
    def calm(line):
        letters = [c for c in line if c.isalpha()]
        if len(letters) > 1 and all(c.isupper() for c in letters):
            line = line.lower().capitalize()
            line = re.sub(r"\bi\b", "I", line)
            line = re.sub(r"\b(brannoc|bran|pudding|aurel|vel|liss|maren)\b", lambda m: m.group(1).capitalize(), line)
            line = re.sub(r"\ba\.(?=,)", "A.", line)
            line = "Aw" if line == "Au" else line
        return line
    text = text.replace("? ? ?", "...")
    text = text.replace("HIS NAME IS AUREL", "His name is Aurel").replace("REMEMBER MAREN", "Remember Maren")
    return "\n".join(calm(line) for line in text.split("\n"))


def voice_of(name):
    """A voice name, or two joined with + for an even blend of both."""
    if "+" not in name:
        return name
    a, b = (model().get_voice_style(n) for n in name.split("+"))
    return (a + b) / 2


def record(name, text, who, pitch=1.0, pause=0.7):
    voice, speed = who
    path = os.path.join(OUT, name + ".mp3")
    lang = "en-gb" if voice.startswith("b") else "en-us"
    speak(spoken(text), path, voice=voice_of(voice), speed=speed / pitch, lang=lang, say=SAY, pause=pause)
    audio, rate = sf.read(path, dtype="float32")
    if pitch != 1.0:                       # slower playback lowers the voice; a short echo puts it in a stone room
        audio = np.interp(np.arange(0, len(audio), pitch), np.arange(len(audio)), audio).astype("float32")
        wet = np.concatenate([audio, np.zeros(int(rate * 0.4), dtype="float32")])
        for delay, level in ((0.09, 0.32), (0.19, 0.16)):
            d = int(rate * delay)
            wet[d:d + len(audio)] += audio * level
        audio = wet
    audio = audio * (0.9 / max(0.01, float(np.abs(audio).max())))
    sf.write(path, audio, rate)
    print(f"{name}: {len(audio) / rate:.1f} s", flush=True)


story = json.loads(subprocess.run(["node", "-e", "console.log(JSON.stringify(require('./js/story.js').STORY))"],
                                  cwd=ROOT, capture_output=True, encoding="utf-8", check=True).stdout)
jobs = []
scenes = story["intro"] + [p for level in story["levels"] for p in level["after"]]
for page in scenes + story["endingNamed"] + story["endingNameless"]:
    jobs.append((page["voice"], page["text"], NARRATOR))
for i, level in enumerate(story["levels"]):
    who, pitch = BOSSES[i]
    jobs.append((f"boss{i + 1}_wake", level["boss"]["wake"], who, pitch))
    jobs.append((f"boss{i + 1}_fall", level["boss"]["fall"], who))
    for r in level["readables"]:                                   # a short pause between the lines of a note
        jobs.append((f"note_{r['id']}", re.sub(r"\n+", "\n\n", r["text"]), AUTHORS[r["id"]], 1.0, 0.5))

only = tuple(sys.argv[1:])
for job in jobs:
    if not only or job[0].startswith(only):
        record(*job)
print("done")
