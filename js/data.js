'use strict';
// Velda - game data: classes, items, spells, monsters, levels. No drawing and no DOM in here.

function mulberry32(a) {
    return function () {
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];

const MAX_LEVEL = 8;
const BAG_SIZE = 36;
const SLOTS = ['head', 'body', 'hand1', 'hand2', 'ring1', 'ring2'];
const SLOT_NAMES = { head: 'Head', body: 'Body', hand1: 'Weapon', hand2: 'Off hand', ring1: 'Ring', ring2: 'Ring' };

// ---------- materials (tier 1-6) ----------
const MATERIALS = [null,
    { name: 'Rusty',    metal: ['#4a3a2e', '#8a6a50', '#b89070'] },
    { name: 'Iron',     metal: ['#3e444f', '#8a919c', '#c4cad4'] },
    { name: 'Steel',    metal: ['#566070', '#b4bcc8', '#f0f4fa'] },
    { name: 'Silver',   metal: ['#66708a', '#d8dff0', '#ffffff'] },
    { name: 'Mithril',  metal: ['#2a7a9a', '#70d0f0', '#dcfdff'] },
    { name: 'Obsidian', metal: ['#1a1424', '#54407a', '#b080f0'] }
];
const CLOTH = [null, '#7a6a58', '#3a5a9a', '#2a7a5a', '#8a3a8a', '#c8a020', '#3a3a50'];

// ---------- weapons ----------
const WEAPONS = {
    dagger: { name: 'Dagger',   dmg: 5,  cd: 0.8, range: 1, magic: 0, cls: ['fighter', 'cleric', 'mage', 'rogue'] },
    sword:  { name: 'Sword',    dmg: 8,  cd: 1.2, range: 1, magic: 0, cls: ['fighter', 'rogue'] },
    rapier: { name: 'Rapier',   dmg: 7,  cd: 1.0, range: 1, magic: 0, cls: ['rogue'] },
    axe:    { name: 'Axe',      dmg: 11, cd: 1.6, range: 1, magic: 0, cls: ['fighter'] },
    mace:   { name: 'Mace',     dmg: 9,  cd: 1.3, range: 1, magic: 1, cls: ['fighter', 'cleric'] },
    spear:  { name: 'Spear',    dmg: 8,  cd: 1.3, range: 2, magic: 0, cls: ['fighter', 'rogue'] },
    bow:    { name: 'Bow',      dmg: 7,  cd: 1.4, range: 4, magic: 0, cls: ['fighter', 'rogue'] },
    staff:  { name: 'Staff',    dmg: 4,  cd: 1.3, range: 1, magic: 3, cls: ['mage', 'cleric'] },
    wand:   { name: 'Wand',     dmg: 3,  cd: 1.0, range: 3, magic: 2, cls: ['mage', 'rogue'] }
};
// ---------- armor ----------
const ARMORS = {
    hat:       { name: 'Hat',        slot: 'head',  armor: 1, cls: ['fighter', 'cleric', 'mage', 'rogue'] },
    helm:      { name: 'Helm',       slot: 'head',  armor: 2, cls: ['fighter', 'cleric', 'rogue'] },
    horned:    { name: 'Horned Helm', slot: 'head', armor: 3, cls: ['fighter'] },
    greathelm: { name: 'Great Helm', slot: 'head',  armor: 4, cls: ['fighter', 'cleric'] },
    robe:      { name: 'Robe',       slot: 'body',  armor: 1, cls: ['fighter', 'cleric', 'mage', 'rogue'] },
    leather:   { name: 'Leather',    slot: 'body',  armor: 2, cls: ['fighter', 'cleric', 'rogue'] },
    chain:     { name: 'Chainmail',  slot: 'body',  armor: 4, cls: ['fighter', 'cleric'] },
    plate:     { name: 'Plate',      slot: 'body',  armor: 6, cls: ['fighter'] },
    buckler:   { name: 'Buckler',    slot: 'hand2', armor: 1, cls: ['fighter', 'cleric', 'mage', 'rogue'] },
    round:     { name: 'Round Shield', slot: 'hand2', armor: 2, cls: ['fighter', 'cleric', 'rogue'] },
    kite:      { name: 'Kite Shield', slot: 'hand2', armor: 3, cls: ['fighter', 'cleric'] },
    tower:     { name: 'Tower Shield', slot: 'hand2', armor: 5, cls: ['fighter'] }
};
// ---------- rings: usable by every class ----------
const RINGS = {
    might:     { name: 'Might',        color: '#e04030', desc: v => `+${v} weapon damage` },
    vitality:  { name: 'Vitality',     color: '#40d060', desc: v => `+${8 * v} max health` },
    mind:      { name: 'the Mind',     color: '#4080ff', desc: v => `+${6 * v} max mana, +${v} spell power` },
    ward:      { name: 'Warding',      color: '#e0c040', desc: v => `+${v} armor` },
    swift:     { name: 'Swiftness',    color: '#40e0e0', desc: v => `-${Math.min(40, 4 * v)}% action delay` },
    regen:     { name: 'Regeneration', color: '#a0f040', desc: v => `+${(0.2 * v).toFixed(1)} health/sec` },
    clarity:   { name: 'Clarity',      color: '#c0d8ff', desc: v => `+${(0.12 * v).toFixed(2)} mana/sec` },
    vampire:   { name: 'Vampirism',    color: '#a030c0', desc: v => `${4 * v}% of damage heals you` },
    fortune:   { name: 'Fortune',      color: '#ffe040', desc: v => `+${4 * v}% critical hits` }
};
const POTIONS = {
    health: { name: 'Health Potion', color: '#e03030', amount: t => 25 + 20 * t },
    mana:   { name: 'Mana Potion',   color: '#3070ff', amount: t => 20 + 15 * t }
};

const I = (kind, base, tier = 1, n) => (n ? { kind, base, tier, n } : { kind, base, tier });
const isStackable = (it) => it.kind === 'potion' || it.kind === 'scroll';
const itemKey = (it) => `${it.kind}:${it.base}:${it.tier}`;

function itemInfo(it) {
    const t = it.tier;
    if (it.kind === 'weapon') {
        const W = WEAPONS[it.base];
        return {
            name: `${MATERIALS[t].name} ${W.name}`, slot: 'hand1', cls: W.cls,
            dmg: Math.round(W.dmg * (1 + 0.35 * (t - 1))), cd: W.cd, range: W.range,
            magic: Math.round(W.magic * (1 + 0.5 * (t - 1))),
            desc: `Damage ${Math.round(W.dmg * (1 + 0.35 * (t - 1)))}, delay ${W.cd}s` +
                  (W.range > 1 ? `, reach ${W.range}` : '') + (W.magic ? `, spell power +${Math.round(W.magic * (1 + 0.5 * (t - 1)))}` : '')
        };
    }
    if (it.kind === 'armor') {
        const A = ARMORS[it.base];
        const soft = ['hat', 'robe', 'leather'].includes(it.base);
        const nm = it.base === 'hat' || it.base === 'robe' ? `${['', 'Plain', 'Blue', 'Green', 'Violet', 'Golden', 'Shadow'][t]} ${A.name}`
                 : it.base === 'leather' ? `${['', 'Worn', 'Hardened', 'Studded', 'Fine', 'Master', 'Shadow'][t]} ${A.name}`
                 : `${MATERIALS[t].name} ${A.name}`;
        const armor = Math.round(A.armor * (1 + 0.3 * (t - 1)));
        return { name: nm, slot: A.slot, cls: A.cls, armor, soft, desc: `Armor ${armor}` };
    }
    if (it.kind === 'ring') {
        const R = RINGS[it.base], v = t + 1;
        return { name: `Ring of ${R.name} +${v}`, slot: 'ring', cls: null, v, power: it.base, desc: R.desc(v) };
    }
    if (it.kind === 'potion') {
        const P = POTIONS[it.base];
        const amt = P.amount(t);
        const nm = `${['', 'Minor ', 'Fine ', 'Greater ', 'Superior ', 'Grand ', 'Supreme '][t]}${P.name}`;
        return { name: nm, slot: null, cls: null, amount: amt, desc: it.base === 'health' ? `Restores ${amt} health` : `Restores ${amt} mana` };
    }
    if (it.kind === 'scroll') {
        return { name: 'Scroll of Reanimation', slot: null, cls: null, desc: 'Anyone can read it: brings one fallen hero back to life with half their health' };
    }
    return { name: '?', slot: null, desc: '' };
}

// ---------- classes ----------
const CLASSES = {
    fighter: { name: 'Fighter', hp: 70, mana: 0,  hpGain: 12, manaGain: 0, base: 3, int: 0, spells: [],
               trousers: '#4a3a5a', tunic: '#a03a2a',
               start: { hand1: I('weapon', 'sword'), body: I('armor', 'leather'), hand2: I('armor', 'round') } },
    cleric:  { name: 'Cleric',  hp: 52, mana: 30, hpGain: 8,  manaGain: 6, base: 1, int: 4, spells: ['heal', 'smite', 'raise'],
               trousers: '#cfc6b4', tunic: '#e8e0d0',
               start: { hand1: I('weapon', 'mace'), body: I('armor', 'leather'), hand2: I('armor', 'buckler') } },
    mage:    { name: 'Mage',    hp: 34, mana: 50, hpGain: 5,  manaGain: 9, base: 0, int: 6, spells: ['missile', 'fire'],
               trousers: '#2a3a7a', tunic: '#3a4aa0',
               start: { hand1: I('weapon', 'staff'), body: I('armor', 'robe', 2), head: I('armor', 'hat', 2) } },
    rogue:   { name: 'Rogue',   hp: 46, mana: 0,  hpGain: 8,  manaGain: 0, base: 2, int: 0, spells: [],
               trousers: '#2a2a30', tunic: '#2e3a2c',
               start: { hand1: I('weapon', 'rapier'), body: I('armor', 'leather') } }
};

const SPELLS = {
    heal:    { name: 'Heal',     cost: 6,  target: 'ally',  color: '#58e070', icon: '+', level: 1, desc: 'Restores health to one ally' },
    smite:   { name: 'Smite',    cost: 5,  target: 'enemy', color: '#fff0a0', icon: 'S', level: 1, desc: 'Holy damage to the enemy ahead' },
    raise:   { name: 'Raise',    cost: 22, target: 'dead',  color: '#ffd860', icon: 'R', level: 3, desc: 'Brings a fallen ally back' },
    missile: { name: 'Missile',  cost: 4,  target: 'enemy', color: '#70a8ff', icon: 'M', level: 1, desc: 'Never misses, reaches 4 steps' },
    fire:    { name: 'Fireball', cost: 11, target: 'area',  color: '#ff8030', icon: 'F', level: 3, desc: 'Burns every enemy within 3 steps ahead' },
    // learned at the camp between levels
    freeze:    { name: 'Freeze',    cost: 9,  target: 'area',  color: '#9fe8ff', icon: '❄', level: 1, desc: 'Freezes every enemy within 3 steps ahead for a few seconds' },
    lightning: { name: 'Lightning', cost: 12, target: 'chain', color: '#d0a8ff', icon: 'ϟ', level: 1, desc: 'Strikes the enemy ahead, then jumps to two more nearby' },
    regen:     { name: 'Renewal',   cost: 12, target: 'party', color: '#8cffc0', icon: '↻', level: 1, desc: 'The whole party heals steadily for 12 seconds' },
    empower:   { name: 'Might',     cost: 11, target: 'party', color: '#ffb040', icon: '▲', level: 1, desc: 'The whole party hits 35% harder for 15 seconds' }
};
const LEARNABLE = { mage: ['freeze', 'lightning'], cleric: ['regen', 'empower'] };
const isAttackSpell = (id) => ['enemy', 'area', 'chain'].includes(SPELLS[id].target);
const MIGHT_BOOST = 1.35;
// Forge: unwanted gear is melted down to raise a worn item by one tier
const MAX_TIER = 6;
const forgeValue = (it) => (it.kind === 'weapon' || it.kind === 'armor' ? it.tier : it.kind === 'ring' ? it.tier + 1 : 0);
const upgradeCost = (it) => (it.tier < MAX_TIER ? it.tier * 2 + 1 : 0);
const upgraded = (it) => Object.assign({}, it, { tier: it.tier + 1 });

function xpForNext(level) { return 30 * level * level; }

// ---------- monsters ----------
// arch picks the pixel-art body: humanoid, beast, spider, blob, ghost, eye
const ENEMIES = {
    // level 1: crypt cellar
    rat:      { name: 'Giant Rat',     arch: 'beast',    hp: 9,  dmg: 4,  def: 0, cd: 1.5, move: 0.8, xp: 6,  size: 0.5,
                art: { fur: '#6a5448', belly: '#a08670', ears: 'round', snout: 'short', fangs: true, tail: true, eye: '#ff4040' } },
    skeleton: { name: 'Skeleton',      arch: 'humanoid', hp: 15, dmg: 6,  def: 1, cd: 1.9, move: 1.1, xp: 9,  size: 0.8,
                art: { skull: true, bone: '#d8d4c0', cloth: '#3a3a44', weapon: 'sword', eye: '#ff6030' } },
    kobold:   { name: 'Kobold',        arch: 'humanoid', hp: 10, dmg: 5,  def: 0, cd: 1.6, move: 0.9, xp: 7,  size: 0.62,
                art: { skin: '#a8503a', cloth: '#5a4030', ears: 'pointy', weapon: 'club', eye: '#ffe040', small: true } },
    boneWarden: { name: 'Bone Warden', arch: 'humanoid', boss: true, hp: 15, dmg: 6, def: 2, cd: 1.7, move: 1.0, xp: 60, size: 1.05,
                art: { skull: true, bone: '#cfc8b0', helm: '#6a6a78', horns: '#d8d0b0', weapon: 'sword', cloth: '#2a2030', eye: '#ff2020', crown: true } },
    // level 2: sewers
    slime:    { name: 'Green Slime',   arch: 'blob',     hp: 16, dmg: 5,  def: 0, cd: 1.8, move: 1.4, xp: 9,  size: 0.55,
                art: { col: '#58c040', hi: '#b0f088', eye: '#ffffff' } },
    ratman:   { name: 'Ratman',        arch: 'beast',    hp: 18, dmg: 7,  def: 1, cd: 1.5, move: 0.8, xp: 11, size: 0.7,
                art: { fur: '#7a6a5a', belly: '#b0a088', ears: 'round', snout: 'long', fangs: true, tail: true, eye: '#ffd040', upright: true } },
    zombie:   { name: 'Swamp Zombie',  arch: 'humanoid', hp: 24, dmg: 8,  def: 1, cd: 2.2, move: 1.5, xp: 13, size: 0.82,
                art: { skin: '#6a8a50', cloth: '#4a4a3a', weapon: 'none', eye: '#e8e060', open: true, rot: true } },
    oozeKing: { name: 'Ooze King',     arch: 'blob',     boss: true, hp: 16, dmg: 7, def: 1, cd: 1.8, move: 1.3, xp: 70, size: 1.1,
                art: { col: '#3aa050', hi: '#90e0a0', eye: '#ffffff', crown: true } },
    // level 3: red keep
    goblin:   { name: 'Goblin',        arch: 'humanoid', hp: 20, dmg: 8,  def: 1, cd: 1.5, move: 0.9, xp: 14, size: 0.68,
                art: { skin: '#5a9a3a', cloth: '#6a4a2a', ears: 'big', weapon: 'club', eye: '#ffe040', small: true } },
    hobgoblin:{ name: 'Hobgoblin',     arch: 'humanoid', hp: 30, dmg: 10, def: 2, cd: 1.8, move: 1.0, xp: 18, size: 0.85,
                art: { skin: '#b0603a', cloth: '#7a2a2a', helm: '#7a7a88', ears: 'pointy', weapon: 'axe', eye: '#ffe040' } },
    wolf:     { name: 'Dire Wolf',     arch: 'beast',    hp: 26, dmg: 9,  def: 1, cd: 1.3, move: 0.7, xp: 16, size: 0.65,
                art: { fur: '#7a7a82', belly: '#c8c8d0', ears: 'pointy', snout: 'long', fangs: true, tail: false, eye: '#ffc030' } },
    warlord:  { name: 'Goblin Warlord', arch: 'humanoid', boss: true, hp: 30, dmg: 10, def: 3, cd: 1.6, move: 0.9, xp: 90, size: 1.1,
                art: { skin: '#4a8a30', cloth: '#8a2a2a', helm: '#8a8a96', horns: '#e8e0c0', ears: 'big', weapon: 'axe', eye: '#ff3030' } },
    // level 4: caves
    cavespider: { name: 'Cave Spider', arch: 'spider',   hp: 28, dmg: 11, def: 1, cd: 1.5, move: 0.8, xp: 20, size: 0.6,
                art: { body: '#3a3028', mark: '#c8a040', eye: '#ff3030', legs: '#2a2420' } },
    bear:     { name: 'Cave Bear',     arch: 'beast',    hp: 46, dmg: 13, def: 2, cd: 2.0, move: 1.1, xp: 26, size: 0.8,
                art: { fur: '#5a4030', belly: '#8a6a50', ears: 'round', snout: 'short', fangs: true, tail: false, eye: '#ffa020', big: true } },
    troglodyte: { name: 'Troglodyte',  arch: 'humanoid', hp: 36, dmg: 12, def: 2, cd: 1.9, move: 1.1, xp: 22, size: 0.85,
                art: { skin: '#7a8a8a', cloth: '#4a4a3a', ears: 'pointy', weapon: 'club', eye: '#ff6030' } },
    broodmother: { name: 'Broodmother', arch: 'spider',   boss: true, hp: 40, dmg: 14, def: 3, cd: 1.7, move: 1.0, xp: 120, size: 1.15,
                art: { body: '#4a2030', mark: '#e0a040', eye: '#ffe030', legs: '#2a1020', many: true } },
    // level 5: frozen halls
    icewraith:{ name: 'Ice Wraith',    arch: 'ghost',    hp: 34, dmg: 13, def: 2, cd: 1.7, move: 1.0, xp: 28, size: 0.85, alpha: 1,
                art: { col: '#a8d8f8', dark: '#4a78b0', eye: '#ffffff' } },
    frostwolf:{ name: 'Frost Wolf',    arch: 'beast',    hp: 40, dmg: 14, def: 2, cd: 1.3, move: 0.7, xp: 28, size: 0.68,
                art: { fur: '#b8d0e8', belly: '#f0f8ff', ears: 'pointy', snout: 'long', fangs: true, tail: false, eye: '#40c0ff' } },
    frozenDead:{ name: 'Frozen Dead',  arch: 'humanoid', hp: 44, dmg: 14, def: 3, cd: 2.0, move: 1.2, xp: 30, size: 0.85,
                art: { skull: true, bone: '#cfe8f8', cloth: '#385a80', weapon: 'sword', eye: '#60e0ff' } },
    frostGiant:{ name: 'Frost Giant',  arch: 'humanoid', boss: true, hp: 48, dmg: 16, def: 4, cd: 2.0, move: 1.2, xp: 150, size: 1.2,
                art: { skin: '#a8c8e8', cloth: '#506a90', helm: '#9ab0c8', beard: '#f0f8ff', weapon: 'axe', eye: '#40e0ff', ears: 'none' } },
    // level 6: fungal grotto
    sporeSlime:{ name: 'Spore Slime',  arch: 'blob',     hp: 44, dmg: 14, def: 1, cd: 1.7, move: 1.3, xp: 32, size: 0.6,
                art: { col: '#9a50c0', hi: '#e0a0f0', eye: '#fff8a0' } },
    myconid:  { name: 'Myconid',       arch: 'humanoid', hp: 52, dmg: 15, def: 3, cd: 2.0, move: 1.3, xp: 36, size: 0.85,
                art: { skin: '#d8c8a8', cloth: '#7a5a8a', cap: '#8a3a9a', weapon: 'club', eye: '#202020', ears: 'none' } },
    venomspider:{ name: 'Venom Spider', arch: 'spider',  hp: 46, dmg: 16, def: 2, cd: 1.4, move: 0.8, xp: 34, size: 0.65,
                art: { body: '#306a30', mark: '#d0f040', eye: '#ff40ff', legs: '#1a3a1a' } },
    sporeLord:{ name: 'Spore Lord',    arch: 'humanoid', boss: true, hp: 56, dmg: 17, def: 4, cd: 1.9, move: 1.2, xp: 180, size: 1.2,
                art: { skin: '#c8b898', cloth: '#5a3a7a', cap: '#c040d0', weapon: 'club', eye: '#101010', ears: 'none', crown: true } },
    // level 7: forge
    fireImp:  { name: 'Fire Imp',      arch: 'humanoid', hp: 50, dmg: 18, def: 2, cd: 1.3, move: 0.8, xp: 40, size: 0.65,
                art: { skin: '#e04020', cloth: '#601010', horns: '#301008', ears: 'pointy', weapon: 'none', eye: '#ffff40', small: true } },
    lavaSlime:{ name: 'Lava Slime',    arch: 'blob',     hp: 60, dmg: 17, def: 2, cd: 1.7, move: 1.3, xp: 42, size: 0.62,
                art: { col: '#e05010', hi: '#ffd040', eye: '#ffffff' } },
    golem:    { name: 'Iron Golem',    arch: 'humanoid', hp: 80, dmg: 19, def: 5, cd: 2.3, move: 1.5, xp: 50, size: 0.95,
                art: { skin: '#7a7a86', cloth: '#505058', weapon: 'none', eye: '#ff8020', golem: true, ears: 'none' } },
    forgeTyrant: { name: 'Forge Tyrant', arch: 'humanoid', boss: true, hp: 70, dmg: 21, def: 5, cd: 1.9, move: 1.2, xp: 220, size: 1.2,
                art: { skin: '#c04018', cloth: '#2a2020', helm: '#3a3438', horns: '#ff9030', weapon: 'axe', eye: '#ffff40', ears: 'pointy' } },
    // level 8: sanctum
    wraith:   { name: 'Wraith',        arch: 'ghost',    hp: 64, dmg: 21, def: 3, cd: 1.6, move: 0.9, xp: 56, size: 0.9, alpha: 0.92,
                art: { col: '#5a3a7a', dark: '#201030', eye: '#ff4060' } },
    demon:    { name: 'Demon',         arch: 'humanoid', hp: 78, dmg: 23, def: 4, cd: 1.8, move: 1.0, xp: 62, size: 0.95,
                art: { skin: '#9a1a28', cloth: '#2a1018', horns: '#e8e0c0', ears: 'pointy', weapon: 'sword', eye: '#ffe040', wings: true } },
    watcher:  { name: 'Watcher',       arch: 'eye',      hp: 70, dmg: 22, def: 3, cd: 1.6, move: 1.2, xp: 64, size: 0.85,
                art: { col: '#7a4a2a', iris: '#40e060' } },
    lichKing: { name: 'Lich King',     arch: 'humanoid', boss: true, hp: 90, dmg: 26, def: 6, cd: 1.7, move: 1.0, xp: 400, size: 1.25,
                art: { skull: true, bone: '#e0dcc8', cloth: '#3a1a5a', crown: true, weapon: 'staff', eye: '#40ff80' } }
};

// ---------- levels and themes ----------
const THEMES = [
    { name: 'Crypt',   kind: 'brick', wall: ['#565b78', '#666c8a', '#484d68'], mortar: '#262a3a', bw: 16, floor: ['#4a4c5c', '#3e4050'], ceil: ['#2c2e40', '#24263a'], fog: [8, 8, 18] },
    { name: 'Sewers',  kind: 'brick', wall: ['#4a6a52', '#58785a', '#3e5a46'], mortar: '#1e2c24', bw: 16, floor: ['#3a4a40', '#2e3c34'], ceil: ['#26342c', '#1e2a24'], fog: [6, 16, 10], moss: true },
    { name: 'Red Keep', kind: 'brick', wall: ['#8a3a30', '#a04a3a', '#722c28'], mortar: '#44201e', bw: 32, floor: ['#8a7a40', '#7a6a38'], ceil: ['#4a2a22', '#3c2018'], fog: [20, 6, 4] },
    { name: 'Caverns', kind: 'rock',  wall: ['#6a5440', '#7a6248', '#584632'], mortar: '#3a2c20', bw: 16, floor: ['#5a4a38', '#4c3e2e'], ceil: ['#3a2e22', '#30261c'], fog: [12, 8, 4] },
    { name: 'Frozen Halls', kind: 'brick', wall: ['#8ab0d8', '#9cc0e4', '#7a9ec8'], mortar: '#587aa0', bw: 32, floor: ['#a8c4e0', '#90b0d0'], ceil: ['#587aa0', '#4a6a90'], fog: [8, 18, 32] },
    { name: 'Grotto',  kind: 'rock',  wall: ['#6a3a7a', '#7a4a8a', '#5a2a6a'], mortar: '#301840', bw: 16, floor: ['#4a3a58', '#3e304a'], ceil: ['#2a1a38', '#221430'], fog: [18, 6, 26], moss: true },
    { name: 'Forge',   kind: 'brick', wall: ['#3a3236', '#4a4044', '#2e282c'], mortar: '#8a3a10', bw: 16, floor: ['#3a3236', '#2e282c'], ceil: ['#241c20', '#1c1418'], fog: [30, 10, 4] },
    { name: 'Sanctum', kind: 'brick', wall: ['#2a2430', '#38303e', '#201a26'], mortar: '#6a1020', bw: 32, floor: ['#2a2430', '#201a26'], ceil: ['#160e18', '#10080f'], fog: [24, 4, 10] }
];
const LEVELS = [
    { name: 'The Crypt Cellar', theme: 0, enemies: ['rat', 'skeleton', 'kobold'], boss: 'boneWarden' },
    { name: 'The Drowned Sewers', theme: 1, enemies: ['slime', 'ratman', 'zombie'], boss: 'oozeKing' },
    { name: 'The Red Keep', theme: 2, enemies: ['goblin', 'hobgoblin', 'wolf'], boss: 'warlord' },
    { name: 'The Deep Caverns', theme: 3, enemies: ['cavespider', 'bear', 'troglodyte'], boss: 'broodmother' },
    { name: 'The Frozen Halls', theme: 4, enemies: ['icewraith', 'frostwolf', 'frozenDead'], boss: 'frostGiant' },
    { name: 'The Fungal Grotto', theme: 5, enemies: ['sporeSlime', 'myconid', 'venomspider'], boss: 'sporeLord' },
    { name: 'The Forge of Ash', theme: 6, enemies: ['fireImp', 'lavaSlime', 'golem'], boss: 'forgeTyrant' },
    { name: 'The Velda Sanctum', theme: 7, enemies: ['wraith', 'demon', 'watcher'], boss: 'lichKing' }
];

// ---------- hero stats from level + gear ----------
function canUse(hero, it) {
    const info = itemInfo(it);
    return !info.cls || info.cls.includes(hero.cls);
}

function heroStats(h) {
    const C = CLASSES[h.cls];
    const s = { armor: 0, dmg: C.base + Math.floor(h.level / 2), cd: 1.0, range: 1, weapon: null,
                spellPower: C.int ? C.int + h.level : Math.floor(h.level / 2),
                maxHp: h.maxHp, maxMana: h.maxMana, hpRegen: 0, manaRegen: h.maxMana ? h.maxMana * 0.004 : 0,
                lifesteal: 0, crit: 0.05, swift: 0 };
    for (const slot of SLOTS) {
        const it = h.equip[slot];
        if (!it) continue;
        const f = itemInfo(it);
        if (it.kind === 'weapon') {
            s.weapon = f; s.dmg += f.dmg; s.cd = f.cd; s.range = f.range; s.spellPower += f.magic;
        } else if (it.kind === 'armor') {
            s.armor += f.armor;
        } else if (it.kind === 'ring') {
            const v = f.v;
            switch (f.power) {
                case 'might': s.dmg += v; s.spellPower += Math.floor(v / 2); break;
                case 'vitality': s.maxHp += 8 * v; break;
                case 'mind': s.maxMana += 6 * v; s.spellPower += v; break;
                case 'ward': s.armor += v; break;
                case 'swift': s.swift = Math.min(0.4, s.swift + 0.04 * v); break;
                case 'regen': s.hpRegen += 0.2 * v; break;
                case 'clarity': s.manaRegen += 0.12 * v; break;
                case 'vampire': s.lifesteal += 0.04 * v; break;
                case 'fortune': s.crit += 0.04 * v; break;
            }
        }
    }
    if (!s.weapon) { s.dmg += 1; }
    return s;
}

// How would `it` change this hero compared with what the hero wears now?
// verdict: up | down | same | new (fills an empty slot) | swap (a ring that replaces a different one) | no (class cannot use) | none
function compareItem(hero, it) {
    const f = itemInfo(it);
    const out = { verdict: 'none', rows: [], replaces: null };
    if (it.kind === 'potion' || it.kind === 'scroll') return out;
    if (f.cls && !f.cls.includes(hero.cls)) { out.verdict = 'no'; return out; }
    const caster = CLASSES[hero.cls].spells.length > 0;
    const row = (label, now, was, better, unit = '') => out.rows.push({ label, now, was, better, unit });
    if (it.kind === 'weapon') {
        const cur = hero.equip.hand1 ? itemInfo(hero.equip.hand1) : null;
        const score = (w) => (w ? w.dmg / w.cd + (caster ? w.magic * 1.5 : 0) + (w.range > 1 ? 0.8 : 0) : 1);
        const a = score(f), b = score(cur);
        out.verdict = !cur ? 'new' : a > b * 1.03 ? 'up' : a < b * 0.97 ? 'down' : 'same';
        out.replaces = cur ? cur.name : null;
        row('Damage', f.dmg, cur ? cur.dmg : 1, f.dmg - (cur ? cur.dmg : 1));
        row('Delay', f.cd, cur ? cur.cd : 1, (cur ? cur.cd : 1) - f.cd, 's');
        if (f.range > 1 || (cur && cur.range > 1)) row('Reach', f.range, cur ? cur.range : 1, f.range - (cur ? cur.range : 1));
        if (caster || f.magic) row('Spell power', f.magic, cur ? cur.magic : 0, f.magic - (cur ? cur.magic : 0));
    } else if (it.kind === 'armor') {
        const cur = hero.equip[f.slot] ? itemInfo(hero.equip[f.slot]) : null;
        out.verdict = !cur ? 'new' : f.armor > cur.armor ? 'up' : f.armor < cur.armor ? 'down' : 'same';
        out.replaces = cur ? cur.name : null;
        row('Armor', f.armor, cur ? cur.armor : 0, f.armor - (cur ? cur.armor : 0));
    } else if (it.kind === 'ring') {
        const r1 = hero.equip.ring1, r2 = hero.equip.ring2;
        if (!r1 || !r2) { out.verdict = 'new'; return out; }
        const same = [r1, r2].find((r) => r.base === it.base);
        if (same) {
            const sf = itemInfo(same);
            out.verdict = f.v > sf.v ? 'up' : f.v < sf.v ? 'down' : 'same';
            out.replaces = sf.name;
            row('Power', f.v, sf.v, f.v - sf.v);
        } else { out.verdict = 'swap'; out.replaces = itemInfo(r1).name; }
    }
    return out;
}

function knownSpells(h) {
    return CLASSES[h.cls].spells.filter((id) => h.level >= SPELLS[id].level).concat((h.learned || []).filter((id) => SPELLS[id]));
}

function makeHero(cfg) {
    const C = CLASSES[cfg.cls];
    const h = {
        name: cfg.name, cls: cfg.cls, level: 1, xp: 0,
        maxHp: C.hp, hp: C.hp, maxMana: C.mana, mana: C.mana,
        look: Object.assign({ skin: 1, hair: 1, style: 0, eyes: 0, beard: false }, cfg.look),
        equip: {}, cd: 0, dead: false
    };
    for (const k of Object.keys(C.start)) h.equip[k] = Object.assign({}, C.start[k]);
    return h;
}

// ---------- random loot ----------
function lootTier(level, r = Math.random) {
    return clamp(Math.round(level * 0.7 + (r() < 0.3 ? 1 : 0) - (r() < 0.25 ? 1 : 0)), 1, 6);
}
function rollItem(level, kinds, r = Math.random) {
    const tier = lootTier(level, r);
    const kind = pick(r, kinds);
    if (kind === 'weapon') return I('weapon', pick(r, Object.keys(WEAPONS)), tier);
    if (kind === 'armor') return I('armor', pick(r, Object.keys(ARMORS)), tier);
    if (kind === 'ring') return I('ring', pick(r, Object.keys(RINGS)), clamp(tier - (r() < 0.5 ? 1 : 0), 1, 5), 0);
    return I('potion', r() < 0.65 ? 'health' : 'mana', clamp(Math.ceil(level / 1.6), 1, 6), 1);
}
function cleanItem(it) {
    if (!isStackable(it)) { delete it.n; }
    else if (!it.n) it.n = 1;
    return it;
}

if (typeof module !== 'undefined') module.exports = { mulberry32, clamp, ri, pick, LEVELS, ENEMIES, THEMES, CLASSES, WEAPONS, ARMORS, RINGS, itemInfo, heroStats, makeHero, rollItem, I };
