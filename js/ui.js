'use strict';
// Velda - screens: title, party creation, the game panels, bag, map, menus. All DOM lives here.

const $ = (s, r = document) => r.querySelector(s);
function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
const NAMES = ['Aldric', 'Amara', 'Anouk', 'Arjun', 'Ayumi', 'Brenna', 'Chidi', 'Corwin', 'Dara', 'Eadric', 'Emeka', 'Farid', 'Fenna', 'Gareth', 'Haruka', 'Hilda', 'Imani', 'Ivor',
               'Jora', 'Kael', 'Kai', 'Kamalei', 'Kofi', 'Lan', 'Leilani', 'Lyra', 'Malik', 'Mei', 'Minh', 'Moric', 'Nayeli', 'Nessa', 'Nia', 'Noor', 'Orin', 'Petra',
               'Priya', 'Quinn', 'Rafiq', 'Ren', 'Rowan', 'Sable', 'Samira', 'Sefa', 'Tavin', 'Teo', 'Ulric', 'Vesna', 'Wen', 'Wynn', 'Yara', 'Yusuf', 'Zuri', 'Ash'];
// how the small pixel doll should look for each painted portrait: [skin, hair colour, hair style, beard]
const PORTRAIT_LOOKS = [[0, 1, 1, 0], [4, 0, 0, 0], [2, 5, 1, 0], [0, 3, 0, 0], [4, 0, 1, 0], [2, 0, 3, 0], [0, 4, 0, 0], [0, 4, 2, 1]];
// portraits that were made by hand (not part of the 8 per class) say how their pixel doll should look
const PORTRAIT_LOOK_BY = { fighter_8: [1, 0, 0, 1], mage_8: [0, 4, 1, 0] };
const TIER_COLORS = ['#fff', '#b8a088', '#c8ced8', '#ffffff', '#c8e0ff', '#70e0ff', '#d090ff'];

const UI = {
    cards: [], logLines: [], sheetHero: 0, sel: null, pending: null, lastSave: 0, saveNote: '',

    // ------------------------------------------------------------ start up
    init() {
        document.documentElement.style.setProperty('--rock', `url(${rockBackground()})`);
        const stored = JSON.parse(localStorage.getItem('velda_opts') || 'null');
        const touch = window.matchMedia('(pointer: coarse)').matches;
        Opt.auto = stored ? !!stored.auto : touch;
        Opt.sound = stored ? stored.sound !== false : true;
        Opt.speed = stored && stored.speed ? stored.speed : (touch ? 0.75 : 1);
        Sfx.enabled = Opt.sound;
        Opt.music = stored ? stored.music !== false : true;
        Music.enabled = Opt.music;
        this.layout();
        window.addEventListener('resize', () => { this.layout(); if (view) view.fit(); });
        view = new View($('#view'));
        this.buildPad();
        this.bindKeys();
        $('#bBag').onclick = () => this.openSheet();
        $('#bMap').onclick = () => this.openMap();
        $('#minimap').onclick = () => this.openMap();
        $('#bAuto').onclick = () => this.setAuto(!Opt.auto);
        $('#bMenu').onclick = () => this.openMenu();
        document.addEventListener('visibilitychange', () => this.visibility());
        window.addEventListener('pagehide', () => { if (S && D) { saveNow(true); } });
        startLoop(view);
        this.boot();
    },
    async boot() {
        this.show('#title');
        const box = $('#titlebtns');
        box.innerHTML = '<p class="dim" id="loadmsg">Loading art...</p>';
        await Assets.load((n, t) => { const m = $('#loadmsg'); if (m) m.textContent = `Loading art... ${n}/${t}`; });
        document.body.classList.toggle('painted', Assets.ok);
        const resume = sessionStorage.getItem('velda_resume');          // set when the graphics setting reloaded the page
        if (resume) {
            sessionStorage.removeItem('velda_resume');
            const full = await Save.load(parseInt(resume, 10));
            if (full) { this.startFromSave(full); return; }
        }
        this.showTitle();
    },
    // an ON/OFF switch: ON = high quality graphics, OFF = low quality (lighter, for slow phones)
    gfxSwitch() {
        const high = !Assets.low;
        const row = el('div', 'switchrow');
        row.appendChild(el('div', 'swlabel', `<b>High quality graphics</b><small>${high ? 'ON: sharp pictures, sized to your screen' : 'OFF: low quality, smaller and faster'}</small>`));
        const sw = el('button', 'switch' + (high ? ' on' : ''), `<i></i><span>${high ? 'ON' : 'OFF'}</span>`);
        sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', String(high));
        sw.onclick = () => this.toggleGfx();
        row.appendChild(sw);
        return row;
    },
    // switch between high and low graphics; the page reloads and the game resumes where it was
    toggleGfx() {
        const next = Assets.low ? 'full' : 'light';
        localStorage.setItem('velda_gfx', next);
        localStorage.removeItem('velda_quality2');
        if (S && D) { saveNow(true); sessionStorage.setItem('velda_resume', String(S.slot || 1)); }
        setTimeout(() => location.reload(), S && D ? 400 : 0);
    },
    layout() {
        const tall = window.innerHeight > window.innerWidth * 1.05;
        document.body.classList.toggle('tall', tall);
        document.body.classList.toggle('wide', !tall);
    },
    saveOpts() { localStorage.setItem('velda_opts', JSON.stringify({ auto: Opt.auto, sound: Opt.sound, music: Opt.music, speed: Opt.speed })); },
    setAuto(v, quiet) {
        Opt.auto = v; this.saveOpts();
        $('#bAuto').textContent = Opt.auto ? 'Auto: ON' : 'Auto: OFF';
        $('#bAuto').classList.toggle('on', Opt.auto);
        if (!quiet) this.toast(Opt.auto ? 'Heroes fight on their own.' : 'You control the heroes.');
    },
    show(id) {
        for (const s of ['#title', '#create', '#game']) $(s).classList.toggle('hidden', s !== id);
    },
    toast(msg) {
        const t = $('#toast');
        t.textContent = msg; t.classList.add('show');
        clearTimeout(this._tt);
        this._tt = setTimeout(() => t.classList.remove('show'), 2200);
    },
    banner(text, sub) {
        const b = $('#banner');
        b.innerHTML = `<div>${text}</div><small>${sub || ''}</small>`;
        b.classList.remove('hidden'); b.classList.remove('go'); void b.offsetWidth; b.classList.add('go');
        clearTimeout(this._bt);
        this._bt = setTimeout(() => b.classList.add('hidden'), 2600);
    },

    setMusic(on) { Opt.music = on; Music.enabled = on; this.saveOpts(); Sfx.init(); },

    // ------------------------------------------------------------ title
    async showTitle() {
        Sfx.hush();
        paused = true;
        this.show('#title');
        $('#endov').classList.add('hidden');
        const box = $('#titlebtns');
        box.innerHTML = '<p class="dim">Looking for saved games...</p>';
        const slots = await Save.list();
        box.innerHTML = '';
        const grid = el('div', 'slots');
        for (const s of slots) {
            const card = el('div', 'slot-card' + (s.empty ? ' empty' : ''));
            card.appendChild(el('div', 'slot-no', `Slot ${s.slot}`));
            if (s.empty) {
                card.appendChild(el('div', 'slot-info dim', 'Empty'));
                const b = el('button', 'big', 'New game');
                b.onclick = () => { Sfx.init(); Sfx.play('click'); this.showCreate(s.slot); };
                card.appendChild(b);
            } else {
                const faces = el('div', 'slot-faces');
                for (const h of s.party) {
                    if (h.portrait != null && Assets.ok) {
                        const c = el('canvas', 'slot-face'); c.width = 56; c.height = 56;
                        drawPortrait(c, { cls: h.cls, look: { skin: 1, hair: 1, style: 0, eyes: 0, beard: false, portrait: h.portrait }, equip: {} });
                        c.title = `${h.name} (${CLASSES[h.cls] ? CLASSES[h.cls].name : h.cls}, level ${h.level})`;
                        faces.appendChild(c);
                    } else faces.appendChild(el('span', 'slot-chip', h.name));
                }
                card.appendChild(faces);
                card.appendChild(el('div', 'slot-info', `${s.won ? 'Completed - ' : ''}Level ${s.level} of ${MAX_LEVEL}<br><small>${new Date(s.updated).toLocaleString()} (${s.from})</small>`));
                const row = el('div', 'slot-row');
                const b = el('button', 'big', s.won ? 'Play on' : 'Continue');
                b.onclick = async () => {
                    Sfx.init(); Sfx.play('click');
                    b.textContent = 'Loading...';
                    const full = await Save.load(s.slot);
                    if (full) this.startFromSave(full); else this.showTitle();
                };
                const d = el('button', 'chip del', 'Delete');
                d.title = `Delete slot ${s.slot}`;
                d.onclick = async () => {
                    if (!confirm(`Delete slot ${s.slot}? The saved game cannot be recovered.`)) return;
                    await Save.remove(s.slot);
                    this.showTitle();
                };
                row.append(b, d);
                card.appendChild(row);
            }
            grid.appendChild(card);
        }
        box.appendChild(grid);
        const note = Save.serverOk
            ? 'Synced: all four slots are shared between every device that opens this server.'
            : 'Saves stay on this device. Start server.py to continue the same game on PC and phone.';
        box.appendChild(el('p', 'dim', note));
        const music = el('button', 'chip', `♪ Music: ${Opt.music ? 'ON' : 'OFF'}`);
        music.onclick = () => { this.setMusic(!Opt.music); music.textContent = `♪ Music: ${Opt.music ? 'ON' : 'OFF'}`; };
        box.appendChild(music);
        if (Assets.ok) {
            box.appendChild(this.gfxSwitch());
        }
    },
    startFromSave(s) {
        $('#log').innerHTML = '';                      // no messages left over from another game
        loadSave(s);
        this.enterGame();
    },
    enterGame() {
        this.show('#game');
        view.fit();
        this.buildCards();
        this.setAuto(Opt.auto, true);
        paused = false;
        this.compass();
        this.keyChanged();
        $('#endov').classList.add('hidden');
        $('#camp').classList.add('hidden');
        $('#story').classList.add('hidden');
        $('#speech').classList.add('hidden');
        Sfx.hush();
        this.scene = null;
        if (S.camp) this.openCamp();
        this.storyCheck();
    },

    // ------------------------------------------------------------ party creation
    showCreate(slot) {
        this.newSlot = slot || 1;
        this.show('#create');
        const classes = ['fighter', 'cleric', 'mage', 'rogue'], used = new Set();
        const rnd = () => Math.random();
        this.draft = classes.map((cls) => {
            let name; do { name = NAMES[Math.floor(rnd() * NAMES.length)]; } while (used.has(name)); used.add(name);
            const d = { name, cls, look: { skin: Math.floor(rnd() * 5), hair: Math.floor(rnd() * 7), style: Math.floor(rnd() * 4), eyes: Math.floor(rnd() * 4), beard: rnd() < 0.25, female: rnd() < 0.5 } };
            const ids = Assets.portraitIds(cls);
            if (ids.length) this.setPortrait(d, ids[Math.floor(rnd() * ids.length)]);
            return d;
        });
        this.buildCreate();
    },
    // the painted portrait decides how the small pixel doll looks (skin, hair), so both always match
    setPortrait(d, k) {
        const L = PORTRAIT_LOOK_BY[`${d.cls}_${k}`] || PORTRAIT_LOOKS[k % PORTRAIT_LOOKS.length];
        d.look = Object.assign({}, d.look, { skin: L[0], hair: L[1], style: L[2], beard: !!L[3], portrait: k });
    },
    buildCreate() {
        const root = $('#createGrid');
        root.innerHTML = '';
        this.draft.forEach((d, i) => {
            const box = el('div', 'cbox');
            const painted = Assets.ok && Assets.portraitIds(d.cls).length > 0;
            const cv = el('canvas', 'cdoll'); cv.width = 48; cv.height = 64;
            const por = el('canvas', 'cpor'); por.width = 144; por.height = 144;
            const plabel = el('span', 'plabel');
            const info = el('div', 'cinfo');
            const redraw = () => {
                const h = makeHero(d), g = cv.getContext('2d');
                g.clearRect(0, 0, 48, 64); g.drawImage(heroCanvas(h), 0, 0);
                if (painted) {
                    drawPortrait(por, h);
                    const ids = Assets.portraitIds(d.cls);
                    plabel.textContent = `${ids.indexOf(d.look.portrait) + 1} / ${ids.length}`;
                }
                bodyBtns.forEach((b, k) => b.classList.toggle('on', bodyType(d.cls, d.look) === 'ab'[k]));
                info.textContent = CLASSES[d.cls].name + ' - ' + (CLASSES[d.cls].spells.length ? CLASSES[d.cls].spells.map((s) => SPELLS[s].name).join(', ') : 'no magic, but strong in melee');
            };
            const name = el('input'); name.value = d.name; name.maxLength = 12; name.oninput = () => { d.name = name.value.trim() || 'Hero'; };
            const row = (label, nodes) => { const r = el('div', 'crow'); r.appendChild(el('span', '', label)); nodes.forEach((n) => r.appendChild(n)); return r; };
            const bodyBtns = ['a', 'b'].map((t) => {
                const b = el('button', 'chip', t.toUpperCase());
                b.onclick = () => { d.look = Object.assign({}, d.look, { body: t }); redraw(); };
                return b;
            });
            const clsBtns = Object.keys(CLASSES).map((c) => {
                const b = el('button', 'chip' + (c === d.cls ? ' on' : ''), CLASSES[c].name);
                b.onclick = () => {
                    d.cls = c;
                    const ids = Assets.portraitIds(c);
                    if (ids.length) this.setPortrait(d, ids.includes(d.look.portrait) ? d.look.portrait : ids[0]);
                    this.buildCreate();
                };
                return b;
            });
            if (painted) {
                const ids = Assets.portraitIds(d.cls);
                const step = (dir) => { const k = (ids.indexOf(d.look.portrait) + dir + ids.length) % ids.length; this.setPortrait(d, ids[k]); redraw(); };
                const prev = el('button', 'chip', '◀'), next = el('button', 'chip', '▶');
                prev.onclick = () => step(-1); next.onclick = () => step(1);
                const pr = el('div', 'crow porrow'); pr.append(prev, plabel, next);
                box.append(el('div', 'chead', `Hero ${i + 1}`), por, pr, name, row('Class', clsBtns), row('Body', bodyBtns), info, cv);
            } else {
                const swatches = (key, list) => list.map((col, k) => {
                    const b = el('button', 'sw' + (d.look[key] === k ? ' on' : '')); b.style.background = col;
                    b.onclick = () => { d.look[key] = k; [...b.parentNode.children].forEach((x, j) => x.classList.toggle('on', j === k)); redraw(); };
                    return b;
                });
                const styles = [0, 1, 2, 3].map((k) => {
                    const b = el('button', 'chip' + (d.look.style === k ? ' on' : ''), ['Short', 'Long', 'Bald', 'Crest'][k]);
                    b.onclick = () => { d.look.style = k; styles.forEach((x, j) => x.classList.toggle('on', j === k)); redraw(); };
                    return b;
                });
                const beard = el('button', 'chip' + (d.look.beard ? ' on' : ''), 'Beard');
                beard.onclick = () => { d.look.beard = !d.look.beard; beard.classList.toggle('on', d.look.beard); redraw(); };
                const dice = el('button', 'chip', 'Random look');
                dice.onclick = () => { d.look = { skin: Math.floor(Math.random() * 5), hair: Math.floor(Math.random() * 7), style: Math.floor(Math.random() * 4), eyes: Math.floor(Math.random() * 4), beard: Math.random() < 0.25 }; this.buildCreate(); };
                box.append(el('div', 'chead', `Hero ${i + 1}`), cv, name, info, row('Class', clsBtns), row('Skin', swatches('skin', SKINS)),
                           row('Hair', swatches('hair', HAIRS)), row('Style', styles.concat([beard])), row('Eyes', swatches('eyes', EYECOL)), dice);
            }
            root.appendChild(box);
            redraw();
        });
    },
    beginAdventure() {
        const party = this.draft.map((d) => makeHero({ name: d.name || 'Hero', cls: d.cls, look: d.look }));
        Sfx.init();
        $('#log').innerHTML = '';                      // no messages left over from another game
        newGame(party, this.newSlot || 1);
        this.enterGame();
    },

    // ------------------------------------------------------------ in-game panels
    buildPad() {
        const pad = $('#pad');
        const defs = [['tl', '↰'], ['f', '▲'], ['tr', '↱'], ['l', '◀'], ['b', '▼'], ['r', '▶']];
        for (const [a, g] of defs) {
            const b = el('button', 'padbtn', g);
            b.dataset.a = a;
            const down = (e) => { e.preventDefault(); if (!S || !D) return; held.add(a); b.classList.add('down'); if (!busy()) { doAction(a); } };
            const up = (e) => { e.preventDefault(); held.delete(a); b.classList.remove('down'); };
            b.addEventListener('pointerdown', down);
            b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
            b.addEventListener('contextmenu', (e) => e.preventDefault());
            pad.appendChild(b);
        }
    },
    bindKeys() {
        const map = { w: 'f', arrowup: 'f', s: 'b', arrowdown: 'b', a: 'l', d: 'r', q: 'tl', arrowleft: 'tl', e: 'tr', arrowright: 'tr' };
        window.addEventListener('keydown', (ev) => {
            if (ev.target && /INPUT|TEXTAREA/.test(ev.target.tagName)) return;
            const k = ev.key.toLowerCase();
            if (!S || !D || $('#game').classList.contains('hidden')) return;
            if (storyOpen()) {
                if (k === 'escape') { ev.preventDefault(); this.endScene(); }
                else if (k === ' ' || k === 'enter') { ev.preventDefault(); if (!ev.repeat) this.nextScene(); }
                return;
            }
            if (k === 'j') { this.anyOverlay() ? this.closeOverlays() : this.openJournal(); return; }
            if (k === 'escape') { ev.preventDefault(); this.pending ? this.cancelCast() : this.anyOverlay() ? this.closeOverlays() : this.openMenu(); return; }
            if (k === 'i' || k === 'b' || k === ' ') { ev.preventDefault(); this.anyOverlay() ? this.closeOverlays() : this.openSheet(); return; }
            if (k === 'm') { this.anyOverlay() ? this.closeOverlays() : this.openMap(); return; }
            if (this.anyOverlay()) return;
            if (map[k]) { ev.preventDefault(); if (!held.has(map[k])) { held.add(map[k]); if (!busy()) doAction(map[k]); } return; }
            if (k >= '1' && k <= '4') { Sfx.init(); heroAttack(+k - 1); }
        });
        window.addEventListener('keyup', (ev) => { const a = map[ev.key.toLowerCase()]; if (a) held.delete(a); });
        window.addEventListener('blur', () => held.clear());
    },
    anyOverlay() { return !!document.querySelector('.overlay:not(.hidden)'); },
    closeOverlays() {
        for (const o of document.querySelectorAll('.overlay')) if (o.id !== 'endov' && o.id !== 'camp' && o.id !== 'story') o.classList.add('hidden');
        const camping = !$('#camp').classList.contains('hidden');      // the camp closes only with its own button
        if (!S || !S.over) paused = camping;
        if (camping && S) { this.campSlot = null; this.fuel = new Set(); this.refreshCards(); this.renderCamp(); }
    },

    buildCards() {
        const root = $('#party');
        root.innerHTML = '';
        this.cards = S.party.map((h, i) => {
            const card = el('div', 'card');
            const name = el('div', 'cname');
            const main = el('div', 'cmain');
            const portrait = el('canvas', 'portrait'); portrait.width = 112; portrait.height = 112;
            portrait.onclick = () => this.cardClick(i);
            name.onclick = () => this.cardClick(i);
            const side = el('div', 'cside');
            const pwrap = el('div', 'pwrap'), buffs = el('div', 'buffs');
            pwrap.append(portrait, buffs);
            main.append(pwrap, side);
            const bars = el('div', 'bars');
            const hp = el('div', 'bar hp', '<i></i><b></b>');
            const mp = el('div', 'bar mp', '<i></i><b></b>');
            bars.append(hp, mp);
            const cd = el('div', 'cdline', '<i></i>');
            card.append(name, main, bars, cd);
            root.appendChild(card);
            return { card, name, portrait, pwrap, buffs, side, hp, mp, hpI: $('i', hp), hpB: $('b', hp), mpI: $('i', mp), mpB: $('b', mp), cdI: $('i', cd), sig: '' };
        });
        this.refreshCards();
    },
    cardClick(i) {
        if (this.pending) { this.finishCast(i); return; }
        this.openSheet(i);
    },
    refreshCards() {
        S.party.forEach((h, i) => {
            const c = this.cards[i];
            if (!c) return;
            const sig = heroSig(h) + h.level + (h.dead ? 'd' : '') + knownSpells(h).map((id) => id + ((h.autoSpell || {})[id] || '')).join() + Opt.auto;
            if (c.sig === sig) return;
            c.sig = sig;
            c.name.textContent = h.name;
            drawPortrait(c.portrait, h);
            c.side.innerHTML = '';
            const wb = el('button', 'wbtn');
            const wi = h.equip.hand1 ? itemIcon(h.equip.hand1, 64) : null;
            if (wi) { const cv = el('canvas'); cv.width = 64; cv.height = 64; cv.getContext('2d').drawImage(wi, 0, 0); wb.appendChild(cv); }
            else wb.appendChild(el('span', 'fist', '✊'));
            wb.title = 'Attack';
            wb.appendChild(el('div', 'cdcover'));
            wb.onclick = () => { Sfx.init(); if (this.pending) { this.finishCast(i); return; } heroAttack(i); };
            c.side.appendChild(wb);
            c.wbtn = wb;
            c.spells = [];
            c.side.classList.toggle('many', knownSpells(h).length > 4);
            for (const id of knownSpells(h)) {
                const sp = SPELLS[id], mark = (h.autoSpell || {})[id];
                const b = el('button', 'sbtn' + (Opt.auto && mark === 'first' ? ' first' : '') + (Opt.auto && mark === 'off' ? ' never' : ''), sp.icon);
                b.style.setProperty('--sc', sp.color);
                b.title = `${sp.name} (${sp.cost} mana) - ${sp.desc}`;
                b.onclick = () => { Sfx.init(); this.startCast(i, id); };
                c.side.appendChild(b);
                c.spells.push({ b, id });
            }
        });
    },
    // a burst over the caster's portrait: the spell's sign in its colour
    castFx(i, id) {
        const c = this.cards[i], sp = SPELLS[id];
        if (!c) return;
        const b = el('div', 'castfx fx-' + id, `<b>${sp.icon}</b><span>${sp.name}</span>`);
        b.style.setProperty('--sc', sp.color);
        c.pwrap.appendChild(b);
        setTimeout(() => b.remove(), 900);
    },
    // timed blessings shown on the portrait
    updateBuffs(h, c) {
        const list = h.dead || !h.fx ? [] : [['regen', '↻'], ['might', '▲']].filter(([k]) => h.fx[k] > 0);
        const t = list.map(([k, icon]) => `<i class="${k}">${icon} ${Math.ceil(h.fx[k])}</i>`).join('');
        if (c.buffs.innerHTML !== t) c.buffs.innerHTML = t;
        for (const k of ['regen', 'might']) c.card.classList.toggle('has-' + k, list.some((x) => x[0] === k));
    },
    // auto combat found a fallen hero and a scroll: stop and ask
    askReanimate(i) {
        const h = S.party[i], root = $('#menu');
        h.asked = true;                                  // one question per death; closing the window means no
        paused = true;
        root.innerHTML = '';
        const panel = el('div', 'panel menubox askbox');
        const pc = el('canvas', 'sheetpor'); pc.width = 112; pc.height = 112; drawPortrait(pc, h);
        const yes = el('button', 'big', `Read the scroll on ${h.name}`), no = el('button', 'big', 'Not now');
        yes.onclick = () => {
            this.closeOverlays();
            useScroll(S.inv.findIndex((x) => x.kind === 'scroll'), i);
            saveNow();
        };
        no.onclick = () => this.closeOverlays();
        panel.append(el('div', 'baghead', `${h.name} the ${CLASSES[h.cls].name} has fallen`), pc,
            el('div', 'idesc', CLASSES[h.cls].spells.includes('raise') ? 'The cleric comes back first: the cleric can then raise the others.' : 'A Scroll of Reanimation can bring this hero back.'), yes, no);
        root.appendChild(panel);
        root.classList.remove('hidden');
    },
    // which spells auto combat may use, per hero
    spellbook(h) {
        const box = el('div', 'spellbook', '<div class="baghead">Spells</div>');
        for (const id of knownSpells(h)) {
            const sp = SPELLS[id], mark = (h.autoSpell || {})[id] || 'use';
            const b = el('button', 'chip' + (mark === 'first' ? ' on' : ''), { use: 'Auto: use', first: 'Auto: first', off: 'Auto: never' }[mark]);
            b.onclick = () => {
                h.autoSpell = h.autoSpell || {};
                const next = mark === 'use' ? (isAttackSpell(id) ? 'first' : 'off') : mark === 'first' ? 'off' : 'use';
                if (next === 'first') for (const k of Object.keys(h.autoSpell)) if (h.autoSpell[k] === 'first') delete h.autoSpell[k];
                if (next === 'use') delete h.autoSpell[id]; else h.autoSpell[id] = next;
                saveNow(); this.renderSheet(); this.refreshCards();
            };
            const row = el('div', 'sprow', `<b style="color:${sp.color}">${sp.icon}</b><span><strong>${sp.name}</strong> (${sp.cost} mana)<br>${sp.desc}</span>`);
            row.appendChild(b);
            box.appendChild(row);
        }
        return box;
    },
    startCast(i, id) {
        const sp = SPELLS[id];
        if (sp.target === 'ally' || sp.target === 'dead') {
            if (this.pending && this.pending.i === i && this.pending.id === id) { this.cancelCast(); return; }
            if (Opt.auto) { castSpell(i, id); return; }
            this.pending = { i, id };
            document.body.classList.add('casting');
            S.party.forEach((h, k) => this.cards[k].card.classList.toggle('target', sp.target === 'dead' ? h.dead : !h.dead));
            this.log(`${S.party[i].name} casts ${sp.name}. On which character?`);
        } else castSpell(i, id);
    },
    finishCast(target) {
        const p = this.pending;
        this.cancelCast();
        if (p) castSpell(p.i, p.id, target);
    },
    cancelCast() {
        this.pending = null;
        document.body.classList.remove('casting');
        this.cards.forEach((c) => c.card.classList.remove('target'));
    },
    tick(dt) {
        if (!S || !this.cards.length) return;
        this.drawMini(dt);
        this.refreshCards();
        S.party.forEach((h, i) => {
            const c = this.cards[i], st = heroStats(h);
            const hpP = Math.max(0, h.hp / st.maxHp) * 100;
            c.hpI.style.width = hpP + '%';
            c.hp.classList.toggle('low', hpP < 30);
            this.updateBuffs(h, c);
            const t = h.dead ? 'DEAD' : `${Math.ceil(h.hp)} OF ${st.maxHp}`;
            if (c.hpB.textContent !== t) c.hpB.textContent = t;
            c.mp.style.display = st.maxMana ? '' : 'none';
            if (st.maxMana) {
                c.mpI.style.width = (h.mana / st.maxMana * 100) + '%';
                const m = `${Math.floor(h.mana)} / ${st.maxMana}`;
                if (c.mpB.textContent !== m) c.mpB.textContent = m;
            }
            c.card.classList.toggle('dead', h.dead);
            const cdP = h.cd > 0 && h.cdMax ? (h.cd / h.cdMax) * 100 : 0;
            c.cdI.style.width = (100 - cdP) + '%';
            if (c.wbtn) c.wbtn.firstChild && (c.wbtn.querySelector('.cdcover').style.height = cdP + '%');
            for (const s of c.spells || []) s.b.classList.toggle('off', h.mana < SPELLS[s.id].cost || h.dead);
        });
        if (D) $('#view').parentNode.classList.toggle('shake', D.shake > 0);
    },
    cardHit(i, dmg) {
        const c = this.cards[i]; if (!c) return;
        const s = el('div', 'splat', `<b>${dmg}</b>`);
        c.card.appendChild(s); setTimeout(() => s.remove(), 900);
        c.card.classList.add('hurt'); setTimeout(() => c.card.classList.remove('hurt'), 220);
    },
    cardMiss(i) {
        const c = this.cards[i]; if (!c) return;
        const s = el('div', 'missbadge', 'MISS');
        c.card.appendChild(s); setTimeout(() => s.remove(), 800);
    },
    cardFlash(i, color) {
        const c = this.cards[i]; if (!c) return;
        const s = el('div', 'flashfx'); s.style.background = color;
        c.card.appendChild(s); setTimeout(() => s.remove(), 500);
    },
    cardAttack(i) {
        const c = this.cards[i]; if (!c || !c.wbtn) return;
        c.wbtn.classList.add('swing'); setTimeout(() => c.wbtn.classList.remove('swing'), 160);
    },
    log(msg) {
        const box = $('#log');
        const d = el('div', '', msg.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
        box.appendChild(d);
        while (box.children.length > 6) box.removeChild(box.firstChild);
    },
    compass() { if (D) drawCompass($('#compass'), D.dir); },
    keyChanged() { $('#keyicon').classList.toggle('have', !!(S && S.hasKey)); $('#keyicon').textContent = S && S.hasKey ? 'KEY ✔' : 'no key'; },
    onLevel() {
        $('#lvlname').textContent = `Level ${S.level}: ${D.def.name}`;
        this.compass(); this.keyChanged();
        if (this.cards.length) { this.cards.forEach((c) => (c.sig = '')); this.refreshCards(); }
        this.banner(`Level ${S.level}`, D.def.name);
    },
    saved() {
        this.lastSave = Date.now();
    },
    showGameOver() {
        paused = true;
        const o = $('#endov');
        o.innerHTML = '';
        const p = el('div', 'panel endbox', '<h2 class="red">Your party has fallen</h2><p>The dungeon claims another band of heroes.</p>');
        const slot = S.slot || 1;
        const a = el('button', 'big', 'Load last save'); a.onclick = async () => { const f = await Save.load(slot); S = null; if (f) this.startFromSave(f); else this.showTitle(); };
        const b = el('button', 'big', 'Title screen'); b.onclick = () => { S = null; D = null; this.showTitle(); };
        p.append(a, b); o.appendChild(p); o.classList.remove('hidden');
    },
    showVictory() {
        paused = true;
        const o = $('#endov');
        o.innerHTML = '';
        const p = el('div', 'panel endbox', `<h2 class="gold">Victory!</h2><p>The lamps of Lanternfell are burning again.<br>Monsters slain: ${S.kills}</p>`);
        const b = el('button', 'big', 'Title screen'); b.onclick = () => { S = null; D = null; this.showTitle(); };
        p.append(b); o.appendChild(p); o.classList.remove('hidden');
    },

    // ------------------------------------------------------------ bag and paperdoll
    openSheet(heroIdx) {
        if (!S) return;
        if (heroIdx !== undefined) this.sheetHero = heroIdx;
        this.sel = null;
        paused = true;
        this.renderSheet();
        $('#sheet').classList.remove('hidden');
    },
    renderSheet() {
        const root = $('#sheet');
        root.innerHTML = '';
        const h = S.party[this.sheetHero], st = heroStats(h);
        const panel = el('div', 'panel sheetbox');
        const head = el('div', 'sheethead');
        S.party.forEach((x, i) => {
            const t = el('button', 'tab' + (i === this.sheetHero ? ' on' : '') + (x.dead ? ' dead' : ''), x.name);
            t.onclick = () => { this.sheetHero = i; this.sel = null; this.renderSheet(); };
            head.appendChild(t);
        });
        const close = el('button', 'tab close', 'Close ✕'); close.onclick = () => this.closeOverlays();
        head.appendChild(close);
        const body = el('div', 'sheetbody');

        // paperdoll with slots
        const doll = el('div', 'doll');
        const cv = el('canvas', 'dollcv'); cv.width = 48; cv.height = 64; cv.getContext('2d').drawImage(heroCanvas(h), 0, 0);
        const slots = { head: 'head', body: 'body', hand1: 'hand1', hand2: 'hand2', ring1: 'ring1', ring2: 'ring2' };
        const slotEls = {};
        for (const s of SLOTS) {
            const it = h.equip[s];
            const b = el('button', 'slot ' + s + (this.sel && this.sel.type === 'eq' && this.sel.slot === s ? ' sel' : ''));
            b.style.gridArea = slots[s];
            b.appendChild(el('span', 'slotname', SLOT_NAMES[s]));
            if (it) { const ic = el('canvas'); ic.width = 64; ic.height = 64; ic.getContext('2d').drawImage(itemIcon(it, 64), 0, 0); b.appendChild(ic); }
            b.onclick = () => { this.sel = it ? { type: 'eq', slot: s } : null; this.renderSheet(); };
            doll.appendChild(b); slotEls[s] = b;
        }
        const mid = el('div', 'dollmid'); mid.appendChild(cv); mid.style.gridArea = 'doll';
        doll.appendChild(mid);
        const stats = el('div', 'stats');
        const need = xpForNext(h.level);
        stats.innerHTML =
            `<div class="sname">${h.name} <small>${CLASSES[h.cls].name}, level ${h.level}</small></div>` +
            `<div>Health <b>${Math.ceil(h.hp)}/${st.maxHp}</b></div>` +
            (st.maxMana ? `<div>Mana <b>${Math.floor(h.mana)}/${st.maxMana}</b></div>` : '') +
            `<div>Armor <b>${st.armor}</b></div><div>Damage <b>${st.dmg}</b></div>` +
            `<div>Delay <b>${(st.cd * (1 - st.swift)).toFixed(2)}s</b></div><div>Reach <b>${st.range}</b></div>` +
            (CLASSES[h.cls].spells.length ? `<div>Spell power <b>${st.spellPower}</b></div>` : '') +
            `<div>Crit <b>${Math.round(st.crit * 100)}%</b></div><div>XP <b>${h.xp}/${need}</b></div>`;
        const left = el('div', 'dollwrap');
        if (h.look.portrait != null && Assets.ok) {
            const pc = el('canvas', 'sheetpor'); pc.width = 112; pc.height = 112; drawPortrait(pc, h);
            stats.insertBefore(pc, stats.firstChild);
        }
        left.append(doll, stats);
        if (knownSpells(h).length) left.appendChild(this.spellbook(h));

        // bag
        const bag = el('div', 'bagwrap');
        const grid = el('div', 'baggrid');
        bagLayout();
        if (!this.sel || this.sel.type !== 'bag' || !S.inv[this.sel.idx]) this.moving = false;
        const move = (idx, to) => {
            const it = S.inv[idx];
            this.moving = false;
            if (it && moveBagItem(idx, to)) { const k = S.inv.findIndex((x) => x.pos === to); this.sel = k >= 0 ? { type: 'bag', idx: k } : null; saveNow(); }
            this.renderSheet();
        };
        for (let pos = 0; pos < BAG_SIZE; pos++) {
            const i = S.inv.findIndex((x) => x.pos === pos), it = S.inv[i];
            const b = el('button', 'bagslot' + (this.sel && this.sel.type === 'bag' && this.sel.idx === i ? ' sel' : '') + (it && !canUse(h, it) ? ' no' : '') + (this.moving ? ' target' : ''));
            b.ondragover = (e) => e.preventDefault();
            b.ondrop = (e) => { e.preventDefault(); const from = e.dataTransfer.getData('text/velda-bag'); if (from !== '') move(+from, pos); };
            if (it) {
                b.draggable = true;
                b.ondragstart = (e) => { e.dataTransfer.setData('text/velda-bag', String(i)); e.dataTransfer.effectAllowed = 'move'; };
                if (it.kind === 'potion') b.appendChild(el('s', '', ['', 'I', 'II', 'III', 'IV', 'V', 'VI'][it.tier]));
                const ic = el('canvas'); ic.width = 64; ic.height = 64; ic.getContext('2d').drawImage(itemIcon(it, 64), 0, 0); b.appendChild(ic);
                if (it.n > 1) b.appendChild(el('i', '', 'x' + it.n));
                const v = it.kind === 'potion' || it.kind === 'scroll' ? 'none' : compareItem(h, it).verdict;
                if (v === 'up' || v === 'new') b.appendChild(el('u', 'up', '▲'));
                else if (v === 'down') b.appendChild(el('u', 'down', '▼'));
                if (it.kind === 'weapon' || it.kind === 'armor') b.style.setProperty('--tc', TIER_COLORS[it.tier]);
            }
            b.onclick = () => {
                if (this.moving) { move(this.sel.idx, pos); return; }
                this.sel = it ? { type: 'bag', idx: i } : null; this.renderSheet();
            };
            grid.appendChild(b);
        }
        const detail = el('div', 'detail');
        const sel = this.sel;
        let item = null;
        if (sel && sel.type === 'bag') item = S.inv[sel.idx];
        if (sel && sel.type === 'eq') item = h.equip[sel.slot];
        if (item) {
            const f = itemInfo(item);
            detail.appendChild(el('div', 'iname', f.name + (item.n > 1 ? ` x${item.n}` : '')));
            detail.appendChild(el('div', 'idesc', f.desc));
            if (sel.type === 'bag') this.compareBlock(detail, h, item, f);
            else detail.appendChild(el('div', 'idesc dim', `Worn by ${h.name}. Take it off to put it back in the shared bag.`));
            const row = el('div', 'drow');
            if (sel.type === 'bag') {
                if (f.slot) { const b = el('button', 'chip on', `Equip on ${h.name}`); b.onclick = () => { if (equipItem(sel.idx, this.sheetHero)) { this.sel = null; this.refreshAfterGear(); } }; row.appendChild(b); }
                if (item.kind === 'potion') { const b = el('button', 'chip on', `Drink (${h.name})`); b.onclick = () => { if (usePotion(sel.idx, this.sheetHero)) { this.sel = null; this.renderSheet(); } }; row.appendChild(b); }
                if (item.kind === 'scroll') {
                    const dead = reviveOrder().map((o) => ({ x: o.h, k: o.i }));      // the cleric first
                    if (!dead.length) row.appendChild(el('div', 'idesc dim', 'Nobody has fallen.'));
                    for (const o of dead) { const b = el('button', 'chip' + (o === dead[0] ? ' on' : ''), `Reanimate ${o.x.name}`); b.onclick = () => { if (useScroll(sel.idx, o.k)) { this.sel = null; this.refreshAfterGear(); } }; row.appendChild(b); }
                }
                const mv = el('button', 'chip' + (this.moving ? ' on' : ''), this.moving ? 'Tap a square…' : 'Move');
                mv.onclick = () => { this.moving = !this.moving; this.renderSheet(); };
                row.appendChild(mv);
                const d = el('button', 'chip', 'Drop'); d.onclick = () => { if (confirm(`Throw away ${f.name}?`)) { dropItem(sel.idx); this.sel = null; this.renderSheet(); } }; row.appendChild(d);
            } else {
                const worn = itemInfo(item);
                S.party.forEach((x, k) => {
                    if (k === this.sheetHero || !canUse(x, item)) return;
                    const v = compareItem(x, item).verdict;
                    const g = el('button', 'chip', `Give to ${x.name}` + (v === 'up' || v === 'new' ? ' ▲' : v === 'down' ? ' ▼' : ''));
                    g.title = worn.slot === 'ring' ? 'Hand over this ring' : 'Hand over; their old one comes back if it can be used';
                    g.onclick = () => { if (giveGear(this.sheetHero, sel.slot, k)) { this.sel = null; this.refreshAfterGear(); } };
                    row.appendChild(g);
                });
                if (!S.party.some((x, k) => k !== this.sheetHero && canUse(x, item))) row.appendChild(el('div', 'idesc dim', 'Nobody else can use it.'));
                const b = el('button', 'chip on', 'Take off'); b.onclick = () => { unequip(this.sheetHero, sel.slot); this.sel = null; this.refreshAfterGear(); }; row.appendChild(b);
            }
            detail.appendChild(row);
        } else {
            detail.appendChild(el('div', 'idesc dim', 'Tap an item to see what it does. The bag is shared by the whole party.'));
        }
        bag.append(el('div', 'baghead', `Shared bag <small>${S.inv.length}/${BAG_SIZE}</small>`), detail, grid);
        body.append(left, bag);
        panel.append(head, body);
        root.appendChild(panel);
    },
    // what the selected bag item would do for the hero being viewed (and for the rest of the party)
    compareBlock(box, h, item, f) {
        const sign = (n) => (n > 0 ? '+' : '') + (Math.round(n * 100) / 100);
        if (item.kind === 'potion') {
            const need = S.party.filter((x) => !x.dead && (item.base === 'health' ? x.hp < heroStats(x).maxHp : heroStats(x).maxMana && x.mana < heroStats(x).maxMana));
            box.appendChild(el('div', 'idesc dim', `In the bag: ${item.n}. Drop it on another strength to pour them together. ` + (need.length
                ? `${item.base === 'health' ? 'Hurt' : 'Low on mana'}: ${need.map((x) => x.name).join(', ')}.`
                : 'Nobody needs it right now.')));
            return;
        }
        if (item.kind === 'scroll') {
            const dead = S.party.filter((x) => x.dead);
            box.appendChild(el('div', 'idesc dim', `In the bag: ${item.n}. ` + (dead.length ? `Fallen: ${dead.map((x) => x.name).join(', ')}.` : 'Nobody has fallen.')));
            return;
        }
        const c = compareItem(h, item);
        const label = { up: '▲ UPGRADE', down: '▼ DOWNGRADE', same: '= SIDEGRADE', new: '▲ FILLS AN EMPTY SLOT', swap: '↔ DIFFERENT POWER', no: '✖ CANNOT USE', none: '' }[c.verdict];
        if (c.verdict === 'no') {
            box.appendChild(el('div', 'verdict no', `${label}: ${f.cls.map((k) => CLASSES[k].name).join(', ')} only`));
        } else {
            box.appendChild(el('div', 'verdict ' + c.verdict, `${label} for ${h.name}`));
            if (c.replaces) box.appendChild(el('div', 'idesc dim', `Replaces: ${c.replaces}`));
            if (item.kind === 'ring' && c.verdict === 'swap') box.appendChild(el('div', 'idesc dim', 'Both ring slots are used; the first ring goes back to the bag.'));
            for (const r of c.rows) {
                const d = r.now - r.was;
                const cls = r.better > 0 ? 'plus' : r.better < 0 ? 'minus' : '';
                box.appendChild(el('div', 'idesc cmp', `${r.label} <b>${r.now}${r.unit}</b> <span class="${cls}">(${d ? sign(d) + r.unit : 'same'})</span>`));
            }
        }
        // would somebody else benefit more?
        if (item.kind !== 'ring') {
            const better = S.party.filter((x, i) => i !== this.sheetHero && ['up', 'new'].includes(compareItem(x, item).verdict)).map((x) => x.name);
            if (better.length) box.appendChild(el('div', 'idesc dim', `Also an upgrade for: ${better.join(', ')}`));
        }
    },
    refreshAfterGear() { this.cards.forEach((c) => (c.sig = '')); this.refreshCards(); this.renderSheet(); saveNow(); },

    // ------------------------------------------------------------ map
    // the explored level, cs pixels per cell, drawn at (ox, oy); returns how many monsters are in sight
    drawMap(g, cs, ox = 0, oy = 0) {
        const n = D.n, k = cs / 12;
        g.save(); g.translate(ox, oy);
        g.fillStyle = '#0a0a14'; g.fillRect(0, 0, n * cs, n * cs);
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
            if (!D.explored[y * n + x]) continue;
            const c = D.grid[y][x];
            g.fillStyle = c === 0 ? '#8a8aa8' : c === 4 ? '#60a0ff' : '#33334a';          // the door block is wall, marked below
            g.fillRect(x * cs, y * cs, cs, cs);
        }
        const ex = D.gen.exit;
        if (S.level < MAX_LEVEL && D.explored[ex.dy * n + ex.dx]) {                // the exit: a gold bar on the one side that can be entered
            const sx = ex.cx - ex.dx, sy = ex.cy - ex.dy, t = Math.max(3, Math.round(cs * 0.45));
            const x = ex.dx * cs + (sx > 0 ? cs - t : 0), y = ex.dy * cs + (sy > 0 ? cs - t : 0);
            g.fillStyle = S.hasKey ? '#ffe060' : '#c09030';
            g.fillRect(x, y, sx ? t : cs, sy ? t : cs);
        }
        for (const c of D.chests) if (D.explored[c.y * n + c.x]) { g.fillStyle = c.open ? '#6a5a30' : '#e0a030'; g.fillRect(c.x * cs + 3 * k, c.y * cs + 3 * k, cs - 6 * k, cs - 6 * k); }
        for (const q of D.notes) if (D.explored[q.y * n + q.x] && !S.found.includes(q.id)) { g.fillStyle = '#fff4d8'; g.fillRect(q.x * cs + 3 * k, q.y * cs + 2 * k, cs - 6 * k, cs - 4 * k); }
        for (const d of D.drops) { g.fillStyle = '#d070ff'; g.fillRect(d.x * cs + 3 * k, d.y * cs + 3 * k, cs - 6 * k, cs - 6 * k); }   // loot on the floor
        // only the monsters the party can see right now
        let seen = 0;
        for (const e of D.enemies) {
            if (!enemyVisible(e)) continue;
            seen++;
            g.fillStyle = e.boss ? '#ff9020' : '#ff3030';
            const pad = (e.boss ? 1 : 3) * k;
            g.fillRect(e.x * cs + pad, e.y * cs + pad, cs - pad * 2, cs - pad * 2);
            g.strokeStyle = '#000'; g.lineWidth = 1; g.strokeRect(e.x * cs + pad + 0.5, e.y * cs + pad + 0.5, cs - pad * 2 - 1, cs - pad * 2 - 1);
        }
        g.fillStyle = '#40ff80';
        g.translate(D.px * cs + cs / 2, D.py * cs + cs / 2); g.rotate(D.dir * Math.PI / 2);
        g.beginPath(); g.moveTo(0, -cs / 2 + k); g.lineTo(cs / 2 - 2 * k, cs / 2 - 2 * k); g.lineTo(-cs / 2 + 2 * k, cs / 2 - 2 * k); g.closePath(); g.fill();
        g.restore();
        return seen;
    },
    // the small live map under the party cards (PC layout); redrawn a few times a second
    miniT: 0,
    drawMini(dt) {
        this.miniT -= dt || 0;
        if (this.miniT > 0 || !D || document.body.classList.contains('tall')) return;
        this.miniT = 0.15;
        const box = $('#minimap'), cv = box.firstElementChild, w = box.clientWidth - 6, h = box.clientHeight - 6;
        box.classList.toggle('small', h < 100);
        if (h < 100 || w < 100) return;
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        // squares of at least 7 pixels: a level too big for the box scrolls with the party instead of shrinking
        const g = cv.getContext('2d'), cs = Math.max(7, Math.floor(Math.min(w, h) / D.n));
        const place = (box, at) => (D.n * cs <= box ? Math.floor((box - D.n * cs) / 2) : Math.round(clamp(box / 2 - (at + 0.5) * cs, box - D.n * cs, 0)));
        g.clearRect(0, 0, w, h);
        this.drawMap(g, cs, place(w, D.px), place(h, D.py));
    },
    openMap() {
        if (!S) return;
        paused = true;
        const root = $('#mapov');
        root.innerHTML = '';
        const panel = el('div', 'panel mapbox');
        const cv = el('canvas', 'mapcv');
        const cs = 12;
        cv.width = D.n * cs; cv.height = D.n * cs;
        const seen = this.drawMap(cv.getContext('2d'), cs);
        const close = el('button', 'tab close', 'Close ✕'); close.onclick = () => this.closeOverlays();
        panel.append(el('div', 'baghead', `Level ${S.level}: ${D.def.name}`), cv,
            el('div', 'legend', '<span style="color:#40ff80">▲</span> you &nbsp; <span style="color:#ff3030">■</span> monster in sight (' + seen + ') &nbsp; <span style="color:#ff9020">■</span> boss in sight<br><span style="color:#e0a030">■</span> chest &nbsp; <span style="color:#fff4d8">▮</span> note or book &nbsp; <span style="color:#d070ff">■</span> loot on the floor &nbsp; <span style="color:#c09030">▍</span> exit door (on the side you enter) &nbsp; <span style="color:#60a0ff">■</span> door back up (locked)<br>' +
                (S.level < MAX_LEVEL ? 'The boss is far from the way in. Beat it for the key, then take it to the exit door.' : 'Beat the last keeper, then go back up the way you came.')), close);
        root.appendChild(panel);
        root.classList.remove('hidden');
    },

    // ------------------------------------------------------------ camp menu
    openMenu() {
        if (!S) return;
        paused = true;
        const root = $('#menu');
        root.innerHTML = '';
        const panel = el('div', 'panel menubox', `<h3>Camp</h3><p class="dim">Saving to slot ${S.slot || 1}</p>`);
        const mk = (label, fn) => { const b = el('button', 'big', label); b.onclick = fn; panel.appendChild(b); return b; };
        mk('Resume', () => this.closeOverlays());
        mk(this.journalButton(), () => { root.classList.add('hidden'); this.openJournal(); });
        mk(`Auto combat: ${Opt.auto ? 'ON' : 'OFF'}`, () => { this.setAuto(!Opt.auto); this.openMenu(); });
        const names = { 1: 'Normal', 0.75: 'Relaxed', 0.55: 'Slow' };
        mk(`Game speed: ${names[Opt.speed] || 'Normal'}`, () => { const order = [1, 0.75, 0.55]; Opt.speed = order[(order.indexOf(Opt.speed) + 1) % order.length]; this.saveOpts(); this.toast(`Game speed: ${names[Opt.speed]}`); this.openMenu(); });
        mk(`Sound: ${Opt.sound ? 'ON' : 'OFF'}`, () => { Opt.sound = !Opt.sound; Sfx.enabled = Opt.sound; this.saveOpts(); Sfx.init(); this.openMenu(); });
        mk(`Music: ${Opt.music ? 'ON' : 'OFF'}`, () => { this.setMusic(!Opt.music); this.openMenu(); });
        if (Assets.ok) panel.appendChild(this.gfxSwitch());
        mk('Save now', async () => { await Save.store(buildSave(), true); this.lastSave = Date.now(); this.toast(Save.serverOk ? 'Saved and synced.' : 'Saved on this device.'); this.openMenu(); });
        mk('Quit to title', () => { saveNow(true); S = null; D = null; paused = true; $('#camp').classList.add('hidden'); this.closeOverlays(); this.showTitle(); });
        panel.appendChild(el('p', 'dim', Save.serverOk ? 'Sync: connected. Your game follows you between devices.' : 'Sync: offline. This device only.'));
        root.appendChild(panel);
        root.classList.remove('hidden');
    },
    async visibility() {
        if (!S || !D) return;
        if (document.hidden) { await Save.store(buildSave(), true); return; }
        const remote = await Save.newerThan(S.slot || 1, this.lastSave);
        if (remote && !this.anyOverlay()) {
            paused = true;
            const root = $('#menu');
            root.innerHTML = '';
            const panel = el('div', 'panel menubox', `<h3>Newer save found</h3><p>Another device saved at level ${remote.level} (${new Date(remote.updated).toLocaleString()}).</p>`);
            const a = el('button', 'big', 'Load it'); a.onclick = () => { this.closeOverlays(); this.startFromSave(remote); };
            const b = el('button', 'big', 'Keep this game'); b.onclick = () => { this.closeOverlays(); saveNow(true); };
            panel.append(a, b); root.appendChild(panel); root.classList.remove('hidden');
        }
    }
};

// ---------------------------------------------------------------- go
window.addEventListener('DOMContentLoaded', () => {
    $('#beginBtn').onclick = () => UI.beginAdventure();
    $('#createBack').onclick = () => UI.showTitle();
    $('#createRandom').onclick = () => UI.showCreate();
    UI.init();
});
