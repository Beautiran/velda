'use strict';
// Velda - game rules: movement, monsters, combat, spells, loot, levels and saving.
// The screen (cards, bag, menus) lives in ui.js; it is called through the UI object.

const WINDUP = 0.4;              // a monster rears back this long before it strikes
const HIT_TIME = 0.34, DIE_TIME = 0.95;
const MOVE_RATE = 16;            // camera easing speed
const PAINT_SCALE = 0.92;         // painted monsters fill their whole picture, so draw them a touch smaller
const HP_BOOST = 1.3;            // monsters are 30% tougher...
const DMG_BOOST = 1.2;           // ...and hit 20% harder than the base tables
const Opt = { auto: false, sound: true, music: true, speed: 1 };      // speed: 1 normal, 0.75 relaxed, 0.55 slow (monsters, delays, recharge)
const AUTO_RANGE = 2;            // auto combat only fires at monsters this close, so you see them first
const AUTO_DELAY = 0.55;         // ...and only after a monster has stood in front of the party this long
let S = null;                    // saved state: party, bag, level number, flags
let D = null;                    // the level being played
let view = null;
let paused = false;
const held = new Set();
let autoPotT = 0, saveT = 0, clock = 0;

const Game = {
    get S() { return S; }, get D() { return D; },
    get paused() { return paused; }, set paused(v) { paused = v; },
    held
};

function dirVec(d) { return DIRS[(d + 4) & 3]; }

// ---------------------------------------------------------------- new game, levels
function newGame(party, slot) {
    S = {
        v: 1, slot: slot || 1, party, level: 1, seed: 0, hasKey: false, kills: 0, won: false,
        inv: [I('potion', 'health', 1, 3), I('potion', 'mana', 1, 2),
              I('ring', pick(Math.random, Object.keys(RINGS)), 1), I('ring', pick(Math.random, Object.keys(RINGS)), 1)]
    };
    enterLevel(1);
    S.seen = []; S.found = [];
    UI.log('You descend into the dungeons of Velda. Find the boss and take the key.');
    saveNow(true);
}

function enterLevel(L, seed, restore) {
    S.level = L;
    S.seed = seed || ((Math.random() * 4e9) | 0);
    const def = LEVELS[L - 1];
    const gen = generateLevel(L, S.seed, def);
    const n = gen.n;
    D = {
        gen, n, def, grid: gen.grid.map((r) => r.slice()),
        T: buildTextures(def.theme, S.seed),
        killed: new Set(restore ? restore.killed : []), opened: new Set(restore ? restore.opened : []),
        explored: new Uint8Array(n * n), dist: new Int16Array(n * n),
        enemies: [], chests: [], px: gen.start.x, py: gen.start.y, dir: gen.start.dir,
        cam: { x: 0, y: 0, a: 0, tx: 0, ty: 0, ta: 0 }, dying: [], shake: 0, bossWoke: false, time: 0
    };
    D.drops = restore && restore.drops ? restore.drops.map((d) => ({ x: d.x, y: d.y, items: d.items.slice() })) : [];   // loot lying on the floor
    D.T.doorFrom = gen.exit;                       // the cell the exit door can be seen and opened from
    if (L >= MAX_LEVEL) { D.grid[gen.exit.dy][gen.exit.dx] = 1; D.T.doorFrom = null; }   // nothing lies below the last level
    if (restore && restore.pos) { D.px = restore.pos.x; D.py = restore.pos.y; D.dir = restore.pos.dir; }
    if (restore && restore.explored) for (let i = 0; i < restore.explored.length && i < D.explored.length; i++) D.explored[i] = restore.explored[i] === '1' ? 1 : 0;
    S.hasKey = restore ? !!restore.hasKey : false;
    for (const e of gen.enemies) {
        if (D.killed.has(e.id)) continue;
        const ed = ENEMIES[e.type], k = 1 + 0.45 * (L - 1), kd = 1 + 0.33 * (L - 1);
        D.enemies.push({
            id: e.id, type: e.type, def: ed, boss: !!ed.boss, x: e.x, y: e.y, fx: e.x, fy: e.y,
            hp: Math.round(ed.hp * k * HP_BOOST * (ed.boss ? 5 : 1)), maxHp: Math.round(ed.hp * k * HP_BOOST * (ed.boss ? 5 : 1)),
            dmg: Math.round(ed.dmg * kd * DMG_BOOST * (ed.boss ? 1.5 : 1)), defense: ed.def + Math.floor(L / 3),
            cdT: 1 + Math.random(), moveT: Math.random(), aggro: false, flash: 0, lunge: 0, seed: Math.random() * 9
        });
    }
    // Chest contents are fixed by the level seed (so a saved game finds the same things); one random chest per level holds a
    // Scroll of Reanimation. What is still inside a chest that was only half emptied is kept in the save (restore.chestLeft).
    const scrollChest = gen.chests.length ? Math.floor(mulberry32((S.seed ^ 0x5c01) >>> 0)() * gen.chests.length) : -1;
    gen.chests.forEach((c, i) => {
        let loot = [];
        if (!D.opened.has(c.id)) {
            if (restore && restore.chestLeft && restore.chestLeft[c.id]) loot = restore.chestLeft[c.id];
            else {
                const r = mulberry32(((S.seed * 31 + i * 977 + 13) ^ 0xc4e57) >>> 0);
                const n = 2 + (r() < 0.5 ? 1 : 0);
                for (let k = 0; k < n; k++) loot.push(rollItem(L, ['potion', 'potion', 'weapon', 'armor', 'ring'], r));
                if (i === scrollChest) loot.push(I('scroll', 'reanimate', 1, 1));
            }
        }
        D.chests.push({ id: c.id, x: c.x, y: c.y, open: D.opened.has(c.id), loot });
    });
    S.found = S.found || [];
    D.notes = placeReadables(gen, S.seed, L);        // the notes and books of this level
    const a = (D.dir - 1) * Math.PI / 2;
    D.cam = { x: D.px + 0.5, y: D.py + 0.5, a, tx: D.px + 0.5, ty: D.py + 0.5, ta: a };
    computeDist();
    markExplored();
    UI.onLevel();
}

function nextLevel() {
    Sfx.play('door');
    for (const h of S.party) {
        const st = heroStats(h);
        delete h.fx; delete h.asked;
        if (h.dead) { h.dead = false; h.hp = Math.ceil(st.maxHp * 0.3); }
        else h.hp = Math.min(st.maxHp, h.hp + Math.ceil((st.maxHp - h.hp) * 0.4));
        h.mana = Math.min(st.maxMana, h.mana + Math.ceil((st.maxMana - h.mana) * 0.5));
    }
    enterLevel(S.level + 1);
    UI.log(`Level ${S.level}: ${D.def.name}.`);
    S.camp = true;                                    // rest at the camp before exploring: forge and new spells
    saveNow(true);
    UI.openCamp();
    UI.storyCheck();                                  // the scene between the levels, over the camp
}

// ---------------------------------------------------------------- map helpers
function computeDist() {
    const { n, grid, dist } = D;
    dist.fill(-1);
    const q = [D.px + D.py * n];
    dist[q[0]] = 0;
    for (let i = 0; i < q.length; i++) {
        const c = q[i], x = c % n, y = (c / n) | 0, d = dist[c];
        if (d >= 18) continue;
        for (const [dx, dy] of DIRS) {
            const nx = x + dx, ny = y + dy, ni = nx + ny * n;
            if (grid[ny][nx] === 0 && dist[ni] < 0) { dist[ni] = d + 1; q.push(ni); }
        }
    }
}
function markExplored() {
    const { n, grid, explored } = D;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = D.px + dx, y = D.py + dy;
        if (x >= 0 && y >= 0 && x < n && y < n) explored[y * n + x] = 1;
    }
    for (const [dx, dy] of DIRS) {
        let x = D.px, y = D.py;
        for (let k = 0; k < 20; k++) {
            x += dx; y += dy;
            if (x < 0 || y < 0 || x >= n || y >= n) break;
            explored[y * n + x] = 1;
            if (grid[y][x] !== 0) break;
        }
    }
}
const enemyAt = (x, y) => D.enemies.find((e) => e.x === x && e.y === y);
const chestAt = (x, y) => D.chests.find((c) => c.x === x && c.y === y);
const dropAt = (x, y) => D.drops.find((d) => d.x === x && d.y === y);

// An enemy counts as "in front" only when it stands in a cell on the straight line the party faces,
// with no wall between, AND it has finished walking into that cell on screen (so you never hit
// something that is still drawn off to the side).
const settled = (e) => Math.abs(e.fx - e.x) < 0.35 && Math.abs(e.fy - e.y) < 0.35;
function enemyInFront(x, y) {
    const e = enemyAt(x, y);
    return e && settled(e) ? e : null;
}
// first enemy straight ahead, within range; it blocks everything behind it
function frontEnemy(range) {
    const [dx, dy] = dirVec(D.dir);
    for (let k = 1; k <= range; k++) {
        const x = D.px + dx * k, y = D.py + dy * k;
        if (D.grid[y][x] !== 0) return null;
        const e = enemyInFront(x, y);
        if (e) return { e, k };
        if (enemyAt(x, y)) return null;      // an enemy that is still moving into the cell blocks the shot
    }
    return null;
}
// every enemy in the straight line ahead (used by Fireball)
function lineEnemies(range) {
    const out = [], [dx, dy] = dirVec(D.dir);
    for (let k = 1; k <= range; k++) {
        const x = D.px + dx * k, y = D.py + dy * k;
        if (D.grid[y][x] !== 0) break;
        const e = enemyInFront(x, y);
        if (e) out.push(e);
    }
    return out;
}
// can the party see this enemy right now? In front, inside the view cone, nothing solid in between.
function enemyVisible(e) {
    const dx = e.x - D.px, dy = e.y - D.py, [fx, fy] = dirVec(D.dir);
    const fwd = dx * fx + dy * fy, side = Math.abs(dx * -fy + dy * fx);
    if (fwd <= 0 || side > fwd * 0.9 + 0.4 || Math.hypot(dx, dy) > 9) return false;
    const steps = Math.ceil(Math.hypot(dx, dy) * 4);
    for (let i = 1; i < steps; i++) {
        const x = Math.floor(D.px + 0.5 + dx * i / steps), y = Math.floor(D.py + 0.5 + dy * i / steps);
        if (D.grid[y][x] !== 0) return false;
    }
    return true;
}

// ---------------------------------------------------------------- moving
function busy() {
    const c = D.cam;
    return Math.abs(c.tx - c.x) > 0.04 || Math.abs(c.ty - c.y) > 0.04 || Math.abs(c.ta - c.a) > 0.06;
}
function doAction(a) {
    if (!S || !D || paused || S.over) return;
    if (a === 'tl' || a === 'tr') {
        D.dir = (D.dir + (a === 'tl' ? 3 : 1)) & 3;
        D.cam.ta += a === 'tl' ? -Math.PI / 2 : Math.PI / 2;
        Sfx.step(D.def.theme, true);
        UI.compass();
        return;
    }
    const v = a === 'f' ? dirVec(D.dir) : a === 'b' ? dirVec(D.dir + 2) : a === 'l' ? dirVec(D.dir + 3) : dirVec(D.dir + 1);
    const tx = D.px + v[0], ty = D.py + v[1], cell = D.grid[ty][tx];
    if (cell === 3 && D.px === D.gen.exit.cx && D.py === D.gen.exit.cy) { tryExit(); return; }
    if (cell === 4) { tryUp(); return; }
    if (cell !== 0) { Sfx.play('bump'); return; }
    const e = enemyAt(tx, ty);
    if (e) { UI.log(`${e.def.name} blocks the way!`); Sfx.play('bump'); return; }
    D.px = tx; D.py = ty;
    D.cam.tx = tx + 0.5; D.cam.ty = ty + 0.5;
    Sfx.step(D.def.theme);
    computeDist();
    markExplored();
    const c = chestAt(tx, ty);
    if (c && !c.open) openChest(c);
    const loot = dropAt(tx, ty);
    if (loot) takeDrop(loot);
    for (const m of D.enemies) wakeCheck(m);
    findReadable();
}
// stepping on a note or book picks it up and opens it
function findReadable() {
    const note = D.notes.find((q) => q.x === D.px && q.y === D.py && !S.found.includes(q.id));
    if (!note) return;
    S.found.push(note.id);
    Sfx.play('pickup');
    UI.log(`You find ${note.kind === 'book' ? 'a book' : 'a note'}: ${readableById(note.id).title}.`);
    saveNow();
    UI.openReader(note.id, note.id === '8c' ? () => UI.askName() : null);
}
function tryExit() {
    if (S.hasKey) {
        nextLevel();
    } else {
        Sfx.play('locked');
        UI.log('The door is locked. The level boss carries the key.');
    }
}
// the end: from the open door, or from answering the last keeper
function winGame() { S.won = true; Sfx.play('win'); saveNow(true); UI.playEnding(() => UI.showVictory()); }
// the door the party came in by: shut behind them, until the last keeper's key opens the way home
function tryUp() {
    if (S.level >= MAX_LEVEL && S.hasKey) { winGame(); return; }
    Sfx.play('locked');
    UI.log('The way up is locked behind you. Only the last keeper can open it.');
}
function wakeCheck(e) {
    if (e.aggro) return;
    const d = D.dist[e.x + e.y * D.n];
    if (d >= 0 && d <= (e.boss ? 9 : 6)) {
        e.aggro = true;
        if (!e.boss || !D.bossWoke) Sfx.wake(e.def);
        if (e.boss && !D.bossWoke) { D.bossWoke = true; UI.log(`${e.def.name} rises to meet you!`); view.tint('#ff2020', 0.5); UI.speak(e.type, 'wake'); }
    }
}

// ---------------------------------------------------------------- bag
function addItem(it) {
    it = Object.assign({}, it);
    delete it.pos;                              // where it sits in the bag is chosen when the bag is next shown
    if (isStackable(it)) {
        const ex = S.inv.find((x) => itemKey(x) === itemKey(it));
        if (ex) { ex.n += it.n || 1; return true; }
        it.n = it.n || 1;
    } else delete it.n;
    if (S.inv.length >= BAG_SIZE) return false;
    S.inv.push(it);
    return true;
}
function itemLabel(it) { return itemInfo(it).name + (it.n > 1 ? ` x${it.n}` : ''); }
function giveLoot(it, from) {
    if (addItem(it)) UI.log(`${from} ${itemLabel(it)}.`);
    else UI.log(`The bag is full. You leave behind ${itemLabel(it)}.`);
    Sfx.play('pickup');
}
// Take what fits from a chest. Whatever does not fit stays inside and the chest stays closed; it is taken later,
// as soon as the party stands on the chest with room in the bag (see update).
function openChest(c, quiet) {
    const first = !c.touched;
    c.touched = true;
    let took = 0;
    while (c.loot.length) {
        const it = c.loot[0];
        if (!addItem(it)) break;
        c.loot.shift(); took++;
        UI.log(`${first || !quiet ? 'You find' : 'You take'} ${itemLabel(it)}.`);
    }
    if (took) Sfx.play('pickup');
    if (!c.loot.length) {
        c.open = true; D.opened.add(c.id);
        Sfx.play('chest');
        if (first) UI.log('You open a treasure chest!');
    } else if (!quiet) {
        UI.log(`The bag is full: ${c.loot.length} ${c.loot.length > 1 ? 'items stay' : 'item stays'} in the chest. Make room and step on it again.`);
        Sfx.play('locked');
    }
    saveNow();
}
let chestWatchT = 0;
function watchChest(dt) {                      // standing on a chest that still holds things: take them once there is room
    chestWatchT -= dt;
    if (chestWatchT > 0) return;
    chestWatchT = 0.5;
    const c = chestAt(D.px, D.py);
    if (c && !c.open && c.loot.length && addableNow(c.loot[0])) openChest(c, true);
    const loot = dropAt(D.px, D.py);
    if (loot && addableNow(loot.items[0])) takeDrop(loot, true);
}
// pick up what lies on the floor; what does not fit in the bag stays there
function takeDrop(d, quiet) {
    let took = 0;
    while (d.items.length && addItem(d.items[0])) { UI.log(`You pick up ${itemLabel(d.items.shift())}.`); took++; }
    if (took) Sfx.play('pickup');
    if (!d.items.length) D.drops.splice(D.drops.indexOf(d), 1);
    else if (!quiet) { UI.log('The bag is full: the rest stays on the floor. Make room and step on it again.'); Sfx.play('locked'); }
    saveNow();
}
// what a monster carries: now and then a potion, more rarely a weapon, armour or ring
function monsterLoot() {
    const r = Math.random();
    if (r < 0.3) return I('potion', Math.random() < 0.7 ? 'health' : 'mana', clamp(Math.ceil(S.level / 1.6), 1, 6), 1);
    if (r < 0.4) return rollItem(S.level, ['weapon', 'armor', 'ring']);
    return null;
}
// with the boss freed the others come to their senses and fade away: the party still gets their experience, and what
// they carried is left where they stood
function releaseRest() {
    const rest = D.enemies.filter((e) => !e.boss);
    if (!rest.length) return;
    let xp = 0, sacks = 0;
    for (const e of rest) {
        xp += Math.round(e.def.xp * (1 + 0.15 * (S.level - 1)));
        D.killed.add(e.id);
        D.dying.push({ type: e.type, def: e.def, x: e.fx, y: e.fy, t: 0, sign: 1, seed: e.seed, sp: {}, calm: true });
        const it = monsterLoot();
        if (!it) continue;
        const d = dropAt(e.x, e.y);
        if (d) d.items.push(it); else D.drops.push({ x: e.x, y: e.y, items: [it] });
        sacks++;
    }
    D.enemies = D.enemies.filter((e) => e.boss);
    UI.log(`The other creatures of this level lose their anger and fade away (+${xp} experience).`);
    if (sacks) UI.log('What they carried lies on the floor: look for the purple marks on the map.');
    giveXp(xp);
    saveNow();
}
function addableNow(it) {
    return S.inv.length < BAG_SIZE || (isStackable(it) && S.inv.some((x) => itemKey(x) === itemKey(it)));
}
function equipItem(invIdx, heroIdx) {
    const it = S.inv[invIdx], h = S.party[heroIdx];
    if (!it || !h) return false;
    const f = itemInfo(it);
    if (!f.slot) return false;
    if (f.cls && !f.cls.includes(h.cls)) { UI.toast(`A ${CLASSES[h.cls].name} cannot use that.`); return false; }
    let slot = f.slot;
    if (slot === 'ring') slot = !h.equip.ring1 ? 'ring1' : !h.equip.ring2 ? 'ring2' : 'ring1';
    const old = h.equip[slot], place = it.pos;
    delete it.pos;
    h.equip[slot] = it;
    S.inv.splice(invIdx, 1);
    if (old) S.inv.push(Object.assign(old, { pos: place }));      // the old gear goes where the new one was
    clampHero(h);
    Sfx.play('equip');
    return true;
}
function unequip(heroIdx, slot) {
    const h = S.party[heroIdx], it = h.equip[slot];
    if (!it) return;
    if (!addItem(it)) { UI.toast('The bag is full.'); return; }
    delete h.equip[slot];
    clampHero(h);
    Sfx.play('equip');
}
function dropItem(invIdx) { S.inv.splice(invIdx, 1); }
// Hand a worn item straight to another hero. What they wore in that place goes back to the giver when the giver can
// use it (a swap), otherwise into the bag.
function giveGear(fromIdx, slot, toIdx) {
    const a = S.party[fromIdx], b = S.party[toIdx], it = a && a.equip[slot];
    if (!it || !b || a === b) return false;
    const f = itemInfo(it);
    if (f.cls && !f.cls.includes(b.cls)) { UI.toast(`A ${CLASSES[b.cls].name} cannot use that.`); return false; }
    const dest = f.slot === 'ring' ? (!b.equip.ring1 ? 'ring1' : !b.equip.ring2 ? 'ring2' : 'ring1') : f.slot;
    const old = b.equip[dest], swap = !!old && canUse(a, old);
    if (old && !swap && S.inv.length >= BAG_SIZE) { UI.toast('The bag is full.'); return false; }
    b.equip[dest] = it;
    if (swap) a.equip[slot] = old;
    else { delete a.equip[slot]; if (old) S.inv.push(old); }
    clampHero(a); clampHero(b);
    Sfx.play('equip');
    return true;
}
// The bag is one shared list; each item also remembers its square (pos), so the player can arrange it.
function bagLayout() {
    const taken = new Set();
    for (const it of S.inv) {
        if (Number.isInteger(it.pos) && it.pos >= 0 && it.pos < BAG_SIZE && !taken.has(it.pos)) taken.add(it.pos);
        else delete it.pos;
    }
    let free = 0;
    for (const it of S.inv) {
        if (it.pos !== undefined) continue;
        while (taken.has(free)) free++;
        it.pos = free; taken.add(free);
    }
}
// Pouring weaker potions into stronger ones of the same colour: whole bottles only, no more healing than went in.
function potionMix(a, b) {
    const [weak, strong] = a.tier < b.tier ? [a, b] : [b, a];
    const w = itemInfo(weak).amount, s = itemInfo(strong).amount;
    const made = Math.floor((weak.n * w) / s);
    return { weak, strong, made, used: Math.ceil((made * s) / w), need: Math.ceil(s / w) };
}
const canMix = (a, b) => a.kind === 'potion' && b.kind === 'potion' && a.base === b.base && a.tier !== b.tier;
// move the item at S.inv[invIdx] to square `to`. Returns false if nothing changed.
function moveBagItem(invIdx, to, ask = (q) => confirm(q)) {
    bagLayout();
    const it = S.inv[invIdx];
    if (!it || to < 0 || to >= BAG_SIZE || it.pos === to) return false;
    const other = S.inv.find((x) => x.pos === to);
    if (other && canMix(it, other)) {
        const m = potionMix(it, other);
        if (!m.made) { UI.toast(`It takes ${m.need} ${itemInfo(m.weak).name} to make one ${itemInfo(m.strong).name}.`); return false; }
        if (ask(`Pour ${m.used} x ${itemInfo(m.weak).name} into ${m.made} x ${itemInfo(m.strong).name}?`)) {
            m.strong.n += m.made; m.weak.n -= m.used;
            if (m.weak.n <= 0) S.inv.splice(S.inv.indexOf(m.weak), 1);
            Sfx.play('potion');
            return true;
        }
    }
    if (other) other.pos = it.pos;
    it.pos = to;
    return true;
}
function clampHero(h) {
    const st = heroStats(h);
    h.hp = Math.min(h.hp, st.maxHp); h.mana = Math.min(h.mana, st.maxMana);
}
function usePotion(invIdx, heroIdx) {
    const it = S.inv[invIdx], h = S.party[heroIdx];
    if (!it || it.kind !== 'potion' || !h) return false;
    if (h.dead) { UI.toast(`${h.name} has fallen. Only Raise can help.`); return false; }
    const st = heroStats(h), amt = itemInfo(it).amount;
    if (it.base === 'health') {
        if (h.hp >= st.maxHp) { UI.toast(`${h.name} is already healthy.`); return false; }
        const got = Math.round(Math.min(amt, st.maxHp - h.hp)); h.hp += got;
        UI.log(`${h.name} drinks a potion (+${got} health).`); UI.cardFlash(heroIdx, '#40d060');
    } else {
        if (!st.maxMana || h.mana >= st.maxMana) { UI.toast(`${h.name} has no use for mana.`); return false; }
        const got = Math.round(Math.min(amt, st.maxMana - h.mana)); h.mana += got;
        UI.log(`${h.name} drinks a potion (+${got} mana).`); UI.cardFlash(heroIdx, '#4080ff');
    }
    it.n -= 1;
    if (it.n <= 0) S.inv.splice(invIdx, 1);
    Sfx.play('potion');
    return true;
}
// Scroll of Reanimation: anyone can read it, so a party without a living cleric (or without enough mana) can still bring a hero back
function useScroll(invIdx, heroIdx) {
    const it = S.inv[invIdx], t = S.party[heroIdx];
    if (!it || it.kind !== 'scroll' || !t) return false;
    if (!t.dead) { UI.toast(`${t.name} is not fallen.`); return false; }
    revive(t, 0.5);
    UI.log(`The scroll crumbles to dust. ${t.name} returns to life!`);
    Sfx.play('heal'); Sfx.play('level'); UI.cardFlash(heroIdx, '#ffd860');
    it.n = (it.n || 1) - 1;
    if (it.n <= 0) S.inv.splice(invIdx, 1);
    UI.cards.forEach((c) => (c.sig = ''));
    return true;
}
function revive(t, share) {
    t.dead = false; t.hp = Math.max(1, Math.ceil(heroStats(t).maxHp * share));
    delete t.asked;
}
// who a resurrection should go to first: a fallen cleric, because the cleric can then raise the others
function reviveOrder() {
    const raiser = (h) => (CLASSES[h.cls].spells.includes('raise') ? 1 : 0);
    return S.party.map((h, i) => ({ h, i })).filter((o) => o.h.dead).sort((a, b) => raiser(b.h) - raiser(a.h) || a.i - b.i);
}
const findPotion = (base) => S.inv.findIndex((it) => it.kind === 'potion' && it.base === base);

// ---------------------------------------------------------------- hero actions
function giveXp(amount) {
    const alive = S.party.filter((h) => !h.dead);
    if (!alive.length) return;
    const each = Math.ceil(amount / alive.length);
    for (const h of alive) {
        h.xp += each;
        while (h.level < 20 && h.xp >= xpForNext(h.level)) {
            h.xp -= xpForNext(h.level);
            h.level++;
            const C = CLASSES[h.cls];
            h.maxHp += C.hpGain; h.hp += C.hpGain; h.maxMana += C.manaGain; h.mana += C.manaGain;
            Sfx.play('level');
            UI.log(`${h.name} reaches level ${h.level}!`);
            const st = heroStats(h);
            const sp = CLASSES[h.cls].spells.find((id) => SPELLS[id].level === h.level);
            if (sp) UI.log(`${h.name} learns ${SPELLS[sp].name}.`);
            h.hp = Math.min(h.hp, st.maxHp);
        }
    }
}
function floatAt(e, text, color) {
    const sp = e.sp;
    if (sp && sp.vis) view.float(text, sp.sx, sp.sy + sp.sh * 0.3, color);
}
function hurtEnemy(e, dmg, color = '#ffffff') {
    e.hp -= dmg; e.flash = 1; e.aggro = true;
    e.hitT = HIT_TIME; e.hitDir = Math.random() < 0.5 ? -1 : 1;
    if (e.wind > 0 && dmg >= e.maxHp * 0.12) { e.wind = 0; e.cdT = Math.max(e.cdT, 0.5); }      // a solid hit spoils the strike
    floatAt(e, String(dmg), color);
    if (e.hp <= 0) killEnemy(e);      // it has its own death cry
    else Sfx.yelp(e.def);
}
function killEnemy(e) {
    e.hp = 0;
    D.dying.push({ type: e.type, def: e.def, x: e.fx, y: e.fy, t: 0, sign: e.hitDir || 1, seed: e.seed, sp: {} });
    D.enemies.splice(D.enemies.indexOf(e), 1);
    D.killed.add(e.id);
    S.kills++;
    if (e.boss) Sfx.play('heal'); else Sfx.die(e.def);      // the keepers are set free, not killed
    UI.log(e.boss ? (S.level < MAX_LEVEL ? `${e.def.name} is set free!` : `${e.def.name} falls.`) : `${e.def.name} is slain.`);
    giveXp(Math.round(e.def.xp * (1 + 0.15 * (S.level - 1))));
    if (e.boss) {
        S.hasKey = true;
        Sfx.play('key');
        UI.log(S.level < MAX_LEVEL ? 'You have the KEY to the next level!' : 'The way up, where you came in, is open.');
        if (S.level < MAX_LEVEL) UI.bossFreed(); else UI.askName();
        view.tint('#ffe060', 0.6);
        giveLoot(rollItem(S.level + 1, ['weapon', 'armor', 'ring']), 'You also receive');
        giveLoot(I('potion', 'health', clamp(Math.ceil(S.level / 1.6), 1, 6), 2), 'You also receive');
        UI.keyChanged();
        saveNow();
    } else {
        const it = monsterLoot();
        if (it) giveLoot(it, `${e.def.name} drops`);
    }
}
function healHero(idx, amt) {
    const h = S.party[idx], st = heroStats(h);
    const got = Math.max(0, Math.round(Math.min(amt, st.maxHp - h.hp)));
    h.hp += got;
    return got;
}
function heroAttack(i, silent) {
    const h = S.party[i];
    if (!h || h.dead || h.cd > 0 || !D || paused) return false;
    const st = heroStats(h), t = frontEnemy(st.range);
    const boost = h.fx && h.fx.might > 0 ? MIGHT_BOOST : 1;
    if (!t) { if (!silent) UI.log(`${h.name} swings at nothing.`); return false; }
    h.cd = h.cdMax = st.cd * (1 - st.swift);
    Sfx.swing(h.equip.hand1 && h.equip.hand1.base);
    UI.cardAttack(i);
    const e = t.e;
    const chance = clamp(0.82 + h.level * 0.01 - e.defense * 0.03, 0.35, 0.97);
    if (Math.random() < chance) {
        let dmg = st.dmg + Math.floor(Math.random() * (st.dmg * 0.35 + 1));
        const crit = Math.random() < st.crit;
        if (crit) dmg *= 2;
        dmg = Math.max(1, Math.round(dmg * boost) - Math.floor(e.defense * 0.5));
        Sfx.strike(h.equip.hand1 && h.equip.hand1.base, e.def, crit);
        e.aggro = true;
        hurtEnemy(e, dmg, crit ? '#ffe060' : '#ffffff');
        if (st.lifesteal && !h.dead) { const g = healHero(i, Math.max(1, Math.round(dmg * st.lifesteal))); if (g) UI.cardFlash(i, '#a030c0'); }
    } else {
        Sfx.play('miss'); e.aggro = true;
        floatAt(e, 'MISS', '#c0c0c0');
    }
    return true;
}
function castSpell(i, id, targetIdx) {
    const h = S.party[i], sp = SPELLS[id];
    if (!h || h.dead || !sp || h.cd > 0 || !D || paused) return false;
    if (!knownSpells(h).includes(id)) return false;
    if (h.mana < sp.cost) { UI.toast(`${h.name} has too little mana.`); return false; }
    const st = heroStats(h), power = st.spellPower;
    const spend = () => { h.mana -= sp.cost; h.cd = h.cdMax = 1.4 * (1 - st.swift); UI.cardAttack(i); };
    if (sp.target === 'ally' || sp.target === 'dead') {
        let ti = targetIdx;
        if (ti === undefined || ti === null) {
            if (sp.target === 'dead') {
                const first = reviveOrder()[0];
                if (!first) return false;
                ti = first.i;
            } else {
                const pool = S.party.map((x, k) => ({ x, k })).filter((o) => !o.x.dead);
                if (!pool.length) return false;
                ti = pool.sort((a, b) => a.x.hp / heroStats(a.x).maxHp - b.x.hp / heroStats(b.x).maxHp)[0].k;
            }
        }
        const t = S.party[ti];
        if (sp.target === 'ally') {
            if (t.dead) { UI.toast('Heal cannot help the fallen. Use Raise.'); return false; }
            if (t.hp >= heroStats(t).maxHp) { UI.toast(`${t.name} is already healthy.`); return false; }
            spend();
            UI.castFx(i, id);
            const got = healHero(ti, 14 + power * 2 + h.level);
            UI.log(`${h.name} casts Heal on ${t.name} (+${got}).`);
            Sfx.play('heal'); UI.cardFlash(ti, '#58e070');
        } else {
            if (!t.dead) { UI.toast(`${t.name} is not fallen.`); return false; }
            spend();
            UI.castFx(i, id);
            revive(t, 0.35);
            UI.log(`${h.name} raises ${t.name} from the dead!`);
            Sfx.play('heal'); Sfx.play('level'); UI.cardFlash(ti, '#ffd860');
        }
        return true;
    }
    if (sp.target === 'party') {
        const kind = id === 'regen' ? 'regen' : 'might', alive = S.party.filter((x) => !x.dead);
        if (alive.every((x) => x.fx && x.fx[kind] > 3)) { if (!Opt.auto) UI.toast(`${sp.name} is already active.`); return false; }
        spend();
        UI.castFx(i, id);
        for (const x of alive) {
            x.fx = x.fx || {};
            x.fx[kind] = id === 'regen' ? 12 : 15;
            if (id === 'regen') x.fx.rate = (26 + power * 3 + h.level * 2) / 12;
        }
        S.party.forEach((x, k) => { if (!x.dead) UI.cardFlash(k, sp.color); });
        view.spell(id, []);
        Sfx.play(id === 'regen' ? 'heal' : 'level');
        UI.log(`${h.name} casts ${sp.name} on the party.`);
        return true;
    }
    let targets;
    if (sp.target === 'area') targets = lineEnemies(3);
    else { const t = frontEnemy(id === 'smite' ? 2 : 4); targets = t ? [t.e] : []; }
    if (id === 'lightning' && targets.length) {              // jumps to the nearest enemies standing close by
        while (targets.length < 3) {
            const from = targets[targets.length - 1];
            const near = D.enemies.filter((e) => !targets.includes(e) && Math.max(Math.abs(e.x - from.x), Math.abs(e.y - from.y)) <= 2 && enemyVisible(e))
                .sort((p, q) => Math.hypot(p.x - from.x, p.y - from.y) - Math.hypot(q.x - from.x, q.y - from.y))[0];
            if (!near) break;
            targets.push(near);
        }
    }
    if (!targets.length) { if (!Opt.auto) UI.toast('No enemy in front of you.'); return false; }
    spend();
    UI.castFx(i, id);
    const base = { fire: 12 + power * 1.8, missile: 7 + power * 1.5, smite: 8 + power * 1.6, freeze: 4 + power, lightning: 10 + power * 1.4 }[id];
    const boost = h.fx && h.fx.might > 0 ? MIGHT_BOOST : 1;
    Sfx.play(id === 'fire' ? 'fire' : 'zap');
    view.tint(sp.color, id === 'freeze' ? 0.16 : 0.22);
    view.spell(id, targets.map((e) => e.sp).filter((s) => s && s.vis).map((s) => ({ x: s.sx, y: s.sy + s.sh * 0.5, h: s.sh })));
    targets.slice().forEach((e, k) => {
        if (id === 'freeze') { e.frozen = e.boss ? 2 : 4; e.wind = 0; }
        const share = id === 'lightning' ? [1, 0.7, 0.5][k] : 1;
        hurtEnemy(e, Math.max(1, Math.round(base * share * boost) + Math.floor(Math.random() * 4) - Math.floor(e.defense / 3)), sp.color);
    });
    UI.log(`${h.name} casts ${sp.name}.`);
    return true;
}

// ---------------------------------------------------------------- monsters
function enemyAttack(e) {
    const dx = e.x - D.px, dy = e.y - D.py, [fx, fy] = dirVec(D.dir);
    const dot = dx * fx + dy * fy;
    const alive = S.party.map((h, i) => ({ h, i })).filter((o) => !o.h.dead);
    if (!alive.length) return;
    const frontP = dot > 0 ? 0.78 : dot < 0 ? 0.22 : 0.5;
    const wantFront = Math.random() < frontP;
    let pool = alive.filter((o) => (o.i < 2) === wantFront);
    if (!pool.length) pool = alive;
    const hits = e.boss && alive.length > 1 ? 2 : 1;
    e.lunge = 0.3;
    Sfx.lunge(e.def);
    if (e.boss) D.shake = 0.32;
    for (let k = 0; k < hits; k++) {
        if (!pool.length) break;
        const idx = Math.floor(Math.random() * pool.length), o = pool.splice(idx, 1)[0];
        const st = heroStats(o.h), chance = clamp(0.8 - st.armor * 0.022, 0.25, 0.92);
        if (Math.random() < chance) {
            const dmg = Math.max(1, Math.round(e.dmg * (0.85 + Math.random() * 0.3) * (k ? 0.6 : 1) - st.armor * 0.4));
            heroDamage(o.i, dmg);
        } else { UI.cardMiss(o.i); Sfx.play('miss'); }
    }
}
function heroDamage(i, dmg) {
    const h = S.party[i];
    h.hp -= dmg;
    Sfx.play('hurt');
    UI.cardHit(i, dmg);
    D.shake = 0.18;
    view.tint('#c01010', 0.12);
    if (h.hp <= 0) {
        h.hp = 0; h.dead = true;
        Sfx.play('death');
        UI.log(`${h.name} has fallen!`);
        if (S.party.every((x) => x.dead)) { S.over = true; UI.showGameOver(); }
    }
}
function updateEnemies(dt) {
    const { n, grid, dist } = D;
    const ahead = frontEnemy(4);                      // how long has each monster been standing in front of the party?
    for (const e of D.enemies) e.frontT = ahead && ahead.e === e ? (e.frontT || 0) + dt : 0;
    for (const e of D.enemies) {
        e.flash = Math.max(0, e.flash - dt * 5);
        e.lunge = Math.max(0, e.lunge - dt);
        if (!e.aggro) e.hitT = Math.max(0, (e.hitT || 0) - dt);
        e.fx += (e.x - e.fx) * (1 - Math.exp(-dt * 9));
        e.fy += (e.y - e.fy) * (1 - Math.exp(-dt * 9));
        if (!e.aggro) continue;
        if (e.frozen > 0) { e.frozen -= dt; e.wind = 0; e.hitT = Math.max(0, (e.hitT || 0) - dt); continue; }      // cannot move or strike
        e.cdT -= dt; e.moveT -= dt;
        const d = dist[e.x + e.y * n];
        e.hitT = Math.max(0, (e.hitT || 0) - dt);
        if (d === 1) {
            if (e.wind > 0) {
                e.wind -= dt;
                if (e.wind <= 0) { e.wind = 0; enemyAttack(e); e.cdT = e.def.cd * (0.9 + Math.random() * 0.2); }
            } else if (e.cdT <= 0) { e.wind = WINDUP; Sfx.windup(e.def); }
        } else if (e.wind > 0) { e.wind = 0; e.cdT = 0.4; }
        if (d > 1 && e.moveT <= 0) {
            for (const [dx, dy] of DIRS.slice().sort(() => Math.random() - 0.5)) {
                const nx = e.x + dx, ny = e.y + dy;
                if (grid[ny][nx] !== 0 || dist[nx + ny * n] !== d - 1) continue;
                if (enemyAt(nx, ny) || (nx === D.px && ny === D.py)) continue;
                e.x = nx; e.y = ny;
                break;
            }
            e.moveT = e.def.move * (0.9 + Math.random() * 0.25);
            if (dist[e.x + e.y * n] === 1) e.cdT = Math.max(e.cdT, 0.6);
        }
    }
}

// ---------------------------------------------------------------- auto combat (phone mode)
function autoCombat(dt) {
    autoPotT -= dt;
    const P = S.party;
    // a fallen hero and nobody able to Raise right now: ask (the game waits) before spending a Scroll of Reanimation
    if (P.some((x) => x.dead) && !UI.anyOverlay() && S.inv.some((x) => x.kind === 'scroll') &&
        !P.some((x) => !x.dead && knownSpells(x).includes('raise') && x.mana >= SPELLS.raise.cost && allowed(x, 'raise'))) {
        const first = reviveOrder().find((o) => !o.h.asked);
        if (first) { UI.askReanimate(first.i); return; }
    }
    // potions for the badly hurt
    if (autoPotT <= 0) {
        const inFight = D.enemies.some((e) => e.aggro && D.dist[e.x + e.y * D.n] >= 0 && D.dist[e.x + e.y * D.n] <= 2);
        const hurt = P.map((h, i) => ({ h, i, r: h.hp / heroStats(h).maxHp })).filter((o) => !o.h.dead && o.r < 0.28).sort((a, b) => a.r - b.r)[0];
        const hp = findPotion('health');
        if (hurt && hp >= 0 && inFight) { usePotion(hp, hurt.i); autoPotT = 3; }
        else {
            const mc = P.map((h, i) => ({ h, i })).find((o) => !o.h.dead && o.h.maxMana > 0 && o.h.mana < o.h.maxMana * 0.2 && knownSpells(o.h).length);
            const mp = findPotion('mana');
            if (mc && mp >= 0 && inFight) { usePotion(mp, mc.i); autoPotT = 3; }
        }
    }
    const near = D.enemies.filter((e) => e.aggro && D.dist[e.x + e.y * D.n] >= 0 && D.dist[e.x + e.y * D.n] <= 3);
    const bigFight = near.length >= 2 || near.some((e) => e.boss);
    for (let i = 0; i < P.length; i++) {
        const h = P[i];
        if (h.dead || h.cd > 0 || paused) continue;
        const known = knownSpells(h), mark = h.autoSpell || {};
        const can = (id) => known.includes(id) && h.mana >= SPELLS[id].cost && allowed(h, id);
        if (can('heal')) {
            const lowest = P.map((x, k) => ({ x, k, r: x.hp / heroStats(x).maxHp })).filter((o) => !o.x.dead && o.r < 0.55).sort((a, b) => a.r - b.r)[0];
            if (lowest && castSpell(i, 'heal', lowest.k)) continue;
        }
        if (can('raise') && P.some((x) => x.dead) && !frontEnemy(1)) {
            if (castSpell(i, 'raise')) continue;
        }
        const hurt = P.filter((x) => !x.dead && x.hp / heroStats(x).maxHp < 0.75);
        if (can('regen') && near.length && (hurt.length >= 2 || hurt.some((x) => x.hp / heroStats(x).maxHp < 0.45)) && castSpell(i, 'regen')) continue;
        const st = heroStats(h), t = frontEnemy(Math.min(AUTO_RANGE, Math.max(st.range, known.some(isAttackSpell) ? 4 : 1)));
        if (!t || (t.e.frontT || 0) < AUTO_DELAY) continue;      // let the player see it first
        if (can('empower') && bigFight && castSpell(i, 'empower')) continue;
        // attack spells: the one marked "first" whenever it can be cast, otherwise each when it makes sense
        const first = known.find((id) => isAttackSpell(id) && mark[id] === 'first');
        if (first && can(first) && !(first === 'freeze' && t.e.frozen > 0) && castSpell(i, first)) continue;
        const line = lineEnemies(3).length;
        if (can('freeze') && !(t.e.frozen > 0) && (line >= 2 || t.e.boss) && castSpell(i, 'freeze')) continue;
        if (can('fire') && line >= 2 && castSpell(i, 'fire')) continue;
        if (can('lightning') && near.length >= 2 && castSpell(i, 'lightning')) continue;
        if (can('missile') && castSpell(i, 'missile')) continue;
        if (can('smite') && h.mana >= SPELLS.smite.cost * 3 && t.k <= 2 && castSpell(i, 'smite')) continue;
        if (t.k <= st.range) heroAttack(i, true);
    }
}
// the player can switch a spell off for auto combat (bag screen)
const allowed = (h, id) => (h.autoSpell || {})[id] !== 'off';

// ---------------------------------------------------------------- frame update
function update(dt) {
    if (!S || !D) return;
    dt = Math.min(dt, 0.05);
    clock += dt;
    const cam = D.cam;
    if (!paused) {
        const k = 1 - Math.exp(-dt * MOVE_RATE);
        cam.x += (cam.tx - cam.x) * k; cam.y += (cam.ty - cam.y) * k; cam.a += (cam.ta - cam.a) * k;
        if (!busy() && !S.over) {
            for (const a of ['f', 'b', 'l', 'r', 'tl', 'tr']) if (held.has(a)) { doAction(a); break; }
        }
        watchChest(dt);
        const gdt = dt * Opt.speed;                       // game time: monsters, recharge, regeneration
        for (const h of S.party) {
            if (h.dead) continue;
            const st = heroStats(h);
            if (h.cd > 0) h.cd = Math.max(0, h.cd - gdt);
            if (st.hpRegen && h.hp < st.maxHp) h.hp = Math.min(st.maxHp, h.hp + st.hpRegen * gdt);
            if (h.fx) {                                   // timed blessings
                if (h.fx.regen > 0) { h.hp = Math.min(st.maxHp, h.hp + h.fx.rate * gdt); h.fx.regen -= gdt; }
                if (h.fx.might > 0) h.fx.might -= gdt;
            }
            if (st.manaRegen && h.mana < st.maxMana) h.mana = Math.min(st.maxMana, h.mana + st.manaRegen * gdt);
        }
        D.dying = D.dying.filter((m) => (m.t += dt) < DIE_TIME);
        if (!S.over) {
            if (S.hasKey) releaseRest();
            updateEnemies(gdt);
            if (Opt.auto) autoCombat(gdt);
        }
        saveT += dt;
        if (saveT > 20) { saveT = 0; saveNow(); }
    }
    D.shake = Math.max(0, D.shake - dt);
    view.update(dt);
    if (!paused) view.watch(dt);
    UI.tick(dt);
}
function draw(now) {
    if (!S || !D) return;
    const sprites = [];
    for (const c of D.chests) {
        if (!c.sp) c.sp = {};
        const img = chestSprite(c.open);
        // the painted open chest is a taller picture (its lid stands up): scale it so the box itself stays the same size
        Object.assign(c.sp, { x: c.x + 0.5, y: c.y + 0.5, img, size: c.open && img.painted ? 0.42 * 299 / 217 : 0.42 });
        sprites.push(c.sp);
    }
    for (const d of D.drops) {                                               // loot left on the floor
        if (!d.sp) d.sp = {};
        Object.assign(d.sp, { x: d.x + 0.5, y: d.y + 0.5, img: sackSprite(), size: 0.26, lift: 0.14, flash: Math.max(0, Math.sin(now * 3 + d.x + d.y)) * 0.3 });
        sprites.push(d.sp);
    }
    for (const q of D.notes) {                                               // notes and books on the floor, glinting
        if (S.found.includes(q.id)) continue;
        if (!q.sp) q.sp = {};
        Object.assign(q.sp, { x: q.x + 0.5, y: q.y + 0.5, img: paperSprite(q.kind), size: 0.26, lift: 0.16, bob: Math.sin(now * 2 + q.y) * 1.5, flash: Math.max(0, Math.sin(now * 3 + q.x)) * 0.35 });
        sprites.push(q.sp);
    }
    for (const e of D.enemies) {
        if (!e.sp) e.sp = {};
        const flies = e.def.arch === 'ghost' || e.def.arch === 'eye';
        const ht = e.hitT > 0 ? e.hitT / HIT_TIME : 0;                      // 1 -> 0 after a hit
        const wp = e.wind > 0 ? 1 - e.wind / WINDUP : 0;                     // 0 -> 1 while rearing back
        const weight = e.boss ? 0.5 : 1;                                     // big monsters shake less
        const img = enemySprite(e.type);
        Object.assign(e.sp, {
            x: e.fx + 0.5, y: e.fy + 0.5, img, size: e.def.size * (img.painted ? PAINT_SCALE : 1) * (1 - 0.07 * ht * weight - 0.14 * wp),
            wmul: 1 + 0.06 * ht * weight + 0.05 * wp,
            flash: e.frozen > 0 ? Math.max(e.flash * 0.7, 0.08) : e.flash * 0.7, bob: Math.sin(now * 3 + e.seed) * (flies ? 5 : 1.5) + wp * 3, lunge: e.lunge,
            dx: Math.sin(ht * 26) * ht * 0.05 * weight,
            tilt: (e.hitDir || 1) * 0.3 * ht * weight - 0.12 * wp * (e.hitDir || 1),
            lift: (flies ? 0.12 : 0) + wp * 0.03, alpha: e.def.alpha === undefined ? 1 : e.def.alpha,
            tint: e.frozen > 0 ? [120, 220, 255] : [210, 20, 20], tintAmt: e.frozen > 0 ? 0.55 : wp * 0.28
        });
        if (e.frozen > 0) Object.assign(e.sp, { bob: 0, dx: 0, tilt: 0 });
        sprites.push(e.sp);
    }
    for (const m of D.dying) {                                               // collapsing: red flash, lean, sink, fade
        const u = m.t / DIE_TIME, img = enemySprite(m.type);
        Object.assign(m.sp, {
            x: m.x + 0.5, y: m.y + 0.5, img, size: m.def.size * (img.painted ? PAINT_SCALE : 1) * (1 - 0.12 * u), wmul: 1 + 0.15 * u,
            flash: Math.max(0, 0.6 - u * 2.2), tint: [200, 10, 10], tintAmt: Math.min(0.6, u * 1.8) * (1 - u * 0.5),
            tilt: m.sign * Math.min(0.9, 1.6 * u * u), lift: -0.22 * u * u, alpha: Math.max(0, 1 - u * u * u) * (m.def.alpha === undefined ? 1 : m.def.alpha), bob: 0, lunge: 0, dx: 0
        });
        if (m.calm) Object.assign(m.sp, { size: m.def.size * (img.painted ? PAINT_SCALE : 1), wmul: 1, tilt: 0, flash: Math.min(0.8, u * 1.6), tintAmt: 0, lift: 0.14 * u, alpha: 1 - u });
        sprites.push(m.sp);
    }
    view.render(D.cam, D.grid, D.T, sprites, now, S.hasKey);
}

// ---------------------------------------------------------------- saving
function buildSave() {
    return {
        v: 1, slot: S.slot || 1, party: JSON.parse(JSON.stringify(S.party)), inv: JSON.parse(JSON.stringify(S.inv)),
        level: S.level, seed: S.seed, hasKey: S.hasKey, kills: S.kills, won: S.won,
        pos: { x: D.px, y: D.py, dir: D.dir },
        killed: [...D.killed], opened: [...D.opened], camp: !!S.camp,
        found: (S.found || []).slice(), seen: (S.seen || []).slice(),
        drops: D.drops.map((d) => ({ x: d.x, y: d.y, items: d.items })),
        chestLeft: Object.fromEntries(D.chests.filter((c) => !c.open && c.touched && c.loot.length).map((c) => [c.id, c.loot])),
        explored: Array.from(D.explored).join(''),
        opts: { auto: Opt.auto, sound: Opt.sound }
    };
}
function saveNow(immediate) {
    if (!S || !D || S.over) return;
    Save.store(buildSave(), immediate);
    UI.saved();
}
function loadSave(save) {
    S = {
        v: 1, slot: save.slot || 1, party: save.party, inv: save.inv, level: save.level, seed: save.seed, hasKey: !!save.hasKey,
        kills: save.kills || 0, won: !!save.won, camp: !!save.camp,
        found: save.found || [], seen: save.seen || []
    };
    for (const h of S.party) { h.cd = 0; delete h.fx; delete h.asked; clampHero(h); }
    enterLevel(save.level, save.seed, { pos: save.pos, killed: save.killed, opened: save.opened, chestLeft: save.chestLeft, drops: save.drops, explored: save.explored, hasKey: save.hasKey });
}

function startLoop(v) {
    view = v;
    let last = performance.now();
    const frame = (t) => {
        const dt = (t - last) / 1000;
        last = t;
        try { update(dt); draw(t / 1000); } catch (e) { console.error(e); }
        requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
}
