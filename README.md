# Velda - Dungeons of Velda

A first-person dungeon crawler in the spirit of the classic party-based games: four heroes, eight
generated levels, a boss on every level who holds the key to the next one. The art is painted, with pixel art drawn in
code as a fallback; sounds and music are made in the browser, and the story is read by recorded voices.

## Run it

```
python server.py            # http://localhost:8000  (this PC only)
python server.py --lan      # also reachable from a phone on the same Wi-Fi
python server.py --port 8001
```

`server.py` serves the game **and** keeps four shared save slots in `saves/velda_slot1.json` .. `velda_slot4.json`, so you can
start on the PC, continue on the phone and take it back on the PC (newest copy of each slot wins; when you come
back to a device it offers to load the newer save). The title screen lists the four slots; Continue, start a New
game in an empty slot, or Delete a slot. The old single save becomes slot 1. It uses only the Python standard library.

There is no login. With `--lan`, anyone on that network can open the game and replace the save, so
use it on a network you trust, or reach the server through a private tunnel (e.g. Tailscale).

A plain static server (`python -m http.server`) also works, but then saves stay in that browser.

## Playing

- **Party**: pick name, class (Fighter, Cleric, Mage, Rogue), skin, hair and beard for four heroes.
  Heroes in slots 1-2 are the front row, 3-4 the back row. The paperdoll shows what each wears. Its hair, eyes and skin follow the painted portrait, and you pick Body A or B for each hero (same armours); the table describing each face is `PORTRAIT_INFO` in `js/art.js`.
- **Gear**: head, body, weapon, off hand and two rings per hero. The bag is shared by the party.
  Rings give powers to any class (might, vitality, mind, warding, swiftness, regeneration, clarity,
  vampirism, fortune).
- **Magic**: casters spend mana. Cleric: Heal, Smite, Raise (level 3). Mage: Missile, Fireball
  (level 3). Potions (health and mana) drop from monsters and chests.
- **Goal**: each level's boss stands far from the stairs and carries the key. Take it back to the
  locked door (a dead end near the start). Beat level 8's boss, then answer them, or leave by the door you came in through.

### Controls (PC)

| Key | Action |
|-----|--------|
| W / S or Up / Down | forward / back |
| A / D | step left / right |
| Q / E or Left / Right | turn |
| 1-4 or click the weapon | hero attacks |
| click a spell, then a portrait | cast Heal / Raise on that hero |
| I, B or Space | bag and equipment |
| M | map |
| Esc | camp menu |

PC combat is real time (each hero has a delay after acting). On a phone, **Auto** is on by
default: heroes attack, cast, heal and drink potions by themselves. Toggle it with the Auto button.

Auto combat only fires at monsters within 2 steps, and only after a monster has stood in front of the party for about half a second, so you get to see them first. **Game speed** (Camp menu: Normal, Relaxed, Slow) stretches monster and recharge timers; phones start on Relaxed.

The layout switches by itself between landscape (PC) and portrait (phone). Between levels the party rests at a camp: gear can be changed or handed from hero to hero first (tap a worn item, then Give to); spare gear can be melted down to improve worn gear by one tier, and each mage and cleric may learn one new spell (mage: Freeze, Lightning; cleric: Renewal, Might). The bag screen sets which spells auto combat uses. In auto combat the game pauses and asks before spending a Scroll of Reanimation. In the bag, drag an item to another square (or press Move, then tap a square); potions show their strength (I-VI), and dropping one strength on another pours them together. On PC a live minimap sits under the party cards (click it for the big map).

## Story, notes and books

The game opens with a short scene, shows another on arriving at each level, and ends one of two ways. Three notes or books lie on every level (a floating page or book; cream marks on the map). Walk onto one to read it; the Journal (J, or the Camp menu) keeps them. In a scene, Space or Enter goes on and Esc skips. Each scene has a painting (`assets/story/`, made by `tools/make_jobs_story*.py`, then `tools/process_story.py`) The scenes, endings and boss speeches are spoken, and each note or book has a Read aloud button (`assets/voice/`, made by `tools/make_voice.py` with the local model in `D:\AI\Saya\voice`; Sound OFF silences it). After changing any words, record them again. The footsteps, monster and fighting sounds (`js/audio.js`) and the music (`js/music.js`) are made in the browser, no files: each level has its own music, which changes for fights, bosses, camp and the story, and has its own Music switch on the title screen and in the Camp menu. All the words are in `js/story.js`; after changing them, `node tools/make_story_doc.js` refreshes `STORY.md`, which is the full script (spoilers).

## Painted art (optional)

`assets/` holds painted monsters, wall/floor/ceiling textures, item icons and hero portraits made with
ComfyUI. If a file is missing the game falls back to the pixel art drawn in `js/art.js`, so it always runs.
To regenerate or extend the art (needs ComfyUI on `127.0.0.1:8188` with an SDXL checkpoint; everything
stays on this PC):

```
<comfy python> tools/make_jobs.py        # writes tools/jobs_*.json and the guide images
python tools/run_batch.py                # generates into art_raw/ (resumable, skips finished images)
<comfy python> tools/process_assets.py   # cut-outs, seamless tiles, icons, portraits -> assets/
```

The picture size adapts: phones that cannot keep up drop automatically to a smaller view. The Camp menu and the title screen have a **High quality graphics** switch (ON = sharp, OFF = low quality: smaller files and a smaller picture).

## Files

- `index.html`, `styles.css` - screens
- `js/data.js` - classes, items, spells, monsters, levels
- `js/art.js` - pixel art: textures, paperdolls, monsters, icons
- `js/dungeon.js` - level generator (boss placed in the far part of the maze)
- `js/engine.js` - raycaster; `js/audio.js` - sound effects
- `js/game.js` - rules; `js/ui.js` - interface; `js/save.js` - saving and sync
- `server.py` - game server with shared save

On a big screen the view is drawn at up to 1280x800 with 512 px textures on near walls (`assets/tex512/`, made by `tools/make_tex512.py`); a device that cannot keep up steps down by itself.

Every level has its own doors, made by `tools/make_doors.py`: the one down opens with the boss's key and shows a glimpse of the next level; the one back up stays locked until the last boss is beaten.

## Licence

Free to download and play. Copying, reusing, redistributing, commercial use and offensive use need written permission:
see `LICENSE`. How the game was made, and with what, is in `CREDITS.md`.
