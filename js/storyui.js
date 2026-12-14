'use strict';
// Velda - showing the story: scene pages, the pages found in the dungeon, the journal, and what the bosses say.
// The words are in story.js.

// a sack of loot left on the floor
let sack = null;
function sackSprite() {
    if (sack) return sack;
    const c = document.createElement('canvas'); c.width = 32; c.height = 32;
    const g = c.getContext('2d');
    const box = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    box(8, 17, 16, 14, '#3a2410'); box(6, 21, 20, 9, '#3a2410'); box(9, 18, 14, 12, '#9a6a34'); box(7, 22, 18, 7, '#9a6a34');
    box(10, 19, 4, 8, '#b88848'); box(12, 12, 8, 6, '#3a2410'); box(13, 13, 6, 4, '#9a6a34'); box(11, 16, 10, 2, '#e8c040');
    box(18, 24, 4, 4, '#e8c040'); box(19, 25, 2, 2, '#fff0a0');
    const id = g.getImageData(0, 0, 32, 32);
    return (sack = { w: 32, h: 32, data: new Uint32Array(id.data.buffer.slice(0)), canvas: c });
}

// pixel pictures for a note and a book lying on the floor
const paperSprites = {};
function paperSprite(kind) {
    if (paperSprites[kind]) return paperSprites[kind];
    const c = document.createElement('canvas'); c.width = 32; c.height = 32;
    const g = c.getContext('2d');
    const box = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
    if (kind === 'book') {
        box(4, 16, 24, 14, '#2a1008'); box(5, 17, 22, 9, '#8a2a20'); box(5, 26, 22, 3, '#e8d8b0');
        box(8, 17, 2, 9, '#5a1810'); box(15, 19, 8, 5, '#e8c040'); box(17, 20, 4, 3, '#8a2a20');
    } else {
        box(7, 13, 18, 18, '#3a2a18'); box(8, 14, 16, 16, '#e8d8b0'); box(8, 14, 16, 2, '#fff4d8');
        for (let y = 18; y < 28; y += 3) box(11, y, y === 27 ? 6 : 10, 1, '#6a5438');
        box(20, 25, 3, 3, '#b02020');
    }
    const id = g.getImageData(0, 0, 32, 32);
    return (paperSprites[kind] = { w: 32, h: 32, data: new Uint32Array(id.data.buffer.slice(0)), canvas: c });
}

const storyPicture = (art) => `assets/${Assets.low ? 'lo/' : ''}story/${art}.jpg`;
// the boss as the game draws it, for a page without a painting
function bossPicture(type) {
    const img = enemySprite(type).canvas, k = Math.min(1, 150 / img.height, 220 / img.width);
    const cv = el('canvas', 'storyart');
    cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    return cv;
}

const storyOpen = () => !$('#story').classList.contains('hidden');
const paragraphs = (text) => text.split('\n\n').map((t) => {
    const p = el('p');
    p.textContent = t;
    return p;
});

Object.assign(UI, {
    scene: null,
    // show pages one after another, then call done; the game waits meanwhile
    playScenes(pages, done, paper) {
        if (!pages.length) { if (done) done(); return; }
        paused = true;
        held.clear();
        this.scene = { pages, i: 0, done, paper };
        $('#story').classList.remove('hidden');
        this.renderScene();
    },
    renderScene() {
        const { pages, i, paper } = this.scene, pg = pages[i];
        const root = $('#story');
        root.innerHTML = '';
        const panel = el('div', 'panel storybox' + (paper ? ' paper ' + paper : ''));
        panel.appendChild(el('h3', '', pg.level ? `<small>Level ${pg.level}</small>${pg.title}` : pg.title));
        if (pg.art) {
            const pic = el('img', 'storypic');
            pic.width = 768; pic.height = 525;
            pic.alt = '';
            pic.onerror = () => { if (pg.boss) pic.replaceWith(bossPicture(pg.boss)); else pic.remove(); };
            pic.src = storyPicture(pg.art);
            panel.appendChild(pic);
            if (pages[i + 1] && pages[i + 1].art) new Image().src = storyPicture(pages[i + 1].art);      // ready before "Next"
        } else if (pg.boss) panel.appendChild(bossPicture(pg.boss));
        const body = el('div', 'storytext');
        body.append(...paragraphs(pg.text));
        panel.appendChild(body);
        if (pg.gives) panel.appendChild(el('p', 'keygift', `🔑 ${pg.gives} gives you the key.`));
        if (pg.read && Sfx.enabled) panel.appendChild(this.readButton(pg.read));
        const row = el('div', 'storyrow');
        const last = i === pages.length - 1;
        if (pages.length > 1) {
            row.appendChild(el('span', 'dim', `${i + 1} / ${pages.length}`));
            if (!last) { const skip = el('button', 'chip', 'Skip'); skip.onclick = () => this.endScene(); row.appendChild(skip); }
        }
        if (pg.choice) { const later = el('button', 'chip', 'Not yet'); later.onclick = () => this.endScene(); row.appendChild(later); }
        const next = el('button', 'big', pg.choice ? pg.choice.label : last ? (paper ? 'Close' : 'Go on') : 'Next ▸');
        next.onclick = pg.choice ? () => { this.endScene(); pg.choice.run(); } : () => this.nextScene();
        row.appendChild(next);
        panel.appendChild(row);
        root.appendChild(panel);
        root.scrollTop = 0;
        Sfx.hush();
        if (pg.voice) Sfx.say(`assets/voice/${pg.voice}.mp3`);
    },
    // notes and books are only read aloud when asked
    readButton(url) {
        const b = el('button', 'chip readbtn', '🔊 Read aloud');
        let reading = false;
        const idle = () => { reading = false; b.textContent = '🔊 Read aloud'; };
        b.onclick = () => {
            if (reading) { Sfx.hush(); idle(); return; }
            reading = true;
            b.textContent = '■ Stop';
            Sfx.say(url, 0, idle);
        };
        return b;
    },
    nextScene() {
        if (!this.scene) return;
        if (++this.scene.i < this.scene.pages.length) { this.renderScene(); return; }
        this.endScene();
    },
    endScene() {
        const s = this.scene;
        if (!s) return;
        this.scene = null;
        Sfx.hush();
        $('#story').classList.add('hidden');
        paused = !$('#camp').classList.contains('hidden');
        if (s.done) s.done();
    },

    // the scenes this game has not shown yet: the opening, and the one for arriving at the current level
    storyCheck() {
        if (!S) return;
        S.seen = S.seen || [];
        const keys = [], pages = [];
        if (!S.seen.includes('intro')) { keys.push('intro'); pages.push(...STORY.intro); }
        const k = 'l' + S.level;
        if (S.level > 1 && !S.seen.includes(k)) {
            const after = STORY.levels[S.level - 1].after;
            keys.push(k);                             // the freeing is usually seen already, down where it happened
            pages.push(...(S.seen.includes('r' + (S.level - 1)) ? after.slice(1) : after));
        }
        if (!pages.length) { this.askName(); return; }              // a game saved with the last keeper already beaten
        this.playScenes(pages, () => { if (S) { S.seen.push(...keys); saveNow(true); this.askName(); } });
    },
    // the last keeper is beaten and asks who he is: whoever has read the last page can answer him where he stands
    askName() {
        const game = S, due = () => S === game && S && S.level >= MAX_LEVEL && S.hasKey && !S.won && !S.over;
        if (!due()) return;
        const boss = STORY.levels[MAX_LEVEL - 1].boss;
        const show = () => {
            if (!due()) return;
            if (this.anyOverlay()) { setTimeout(show, 600); return; }
            const known = (S.found || []).includes('8c');
            const hint = known ? 'You know the answer. You read it on the last page.'
                : 'You do not know what to call him. Somewhere on this floor there may still be a page that does. The door you came in by is open whenever you choose to leave.';
            this.playScenes([{ title: boss.name, boss: 'lichKing', text: `"${boss.fall}"\n\n${hint}`, voice: `boss${MAX_LEVEL}_fall`,
                choice: known ? { label: 'Say "Aurel"', run: () => winGame() } : null }]);
        };
        this.log(`${boss.name}: "${boss.fall}"`);
        setTimeout(show, 1400);
    },
    // a boss is beaten: after a moment, show the keeper who has come back to themself, handing over the key
    bossFreed() {
        const game = S, level = S.level, boss = STORY.levels[level - 1].boss;
        const next = STORY.levels[level];
        const show = () => {
            if (S !== game || S.level !== level || S.over) return;
            if (this.anyOverlay()) { setTimeout(show, 600); return; }          // wait for the bag, map or a note to close
            const art = next.after[0].art;
            this.playScenes([
                { title: boss.name, art, text: `"${boss.fall}"`, voice: `boss${level}_fall`, gives: boss.name },
                next.after[0]
            ], () => { if (S === game) { S.seen.push('r' + level); saveNow(true); } });
        };
        this.log(`${boss.name}: "${boss.fall}"`);
        setTimeout(show, 1400);
    },
    playEnding(done) {
        const named = (S.found || []).includes('8c');
        this.playScenes(named ? STORY.endingNamed : STORY.endingNameless, done);
    },

    // a boss speaks: over the view for a few seconds, and in the log
    speak(type, when) {
        const def = LEVELS.findIndex((l) => l.boss === type);
        if (def < 0) return;
        const boss = STORY.levels[def].boss, line = boss[when];
        const who = def === 7 || when === 'fall' ? boss.name : ENEMIES[type].name;       // their names come back as they fall
        const box = $('#speech');
        box.innerHTML = '';
        const b = el('b'), q = el('span');
        b.textContent = who; q.textContent = `"${line}"`;
        box.append(b, q);
        box.classList.remove('hidden');
        const show = (ms) => { clearTimeout(this._sp); this._sp = setTimeout(() => box.classList.add('hidden'), ms); };
        show(6500);
        // after the roar or the key jingle; the words stay up as long as the voice lasts
        Sfx.say(`assets/voice/boss${def + 1}_${when}.mp3`, 0.7).then((s) => { if (s && q.isConnected) show(Math.max(6500, s * 1000 + 800)); });
        this.log(`${who}: "${line}"`);
    },

    // a note or book: from the floor (done is empty) or from the journal
    openReader(id, done) {
        const r = readableById(id);
        if (r) this.playScenes([{ title: r.title, text: r.text, read: `assets/voice/note_${r.id}.mp3` }], done, r.kind);
    },
    journalButton() {
        return `Journal (${(S.found || []).length} / ${READABLES.length})`;
    },
    openJournal() {
        if (!S) return;
        paused = true;
        held.clear();
        const root = $('#journal'), found = S.found || [];
        root.innerHTML = '';
        const panel = el('div', 'panel journalbox', `<h3>Journal</h3><p class="dim">${found.length} of ${READABLES.length} notes and books found</p>`);
        const story = el('button', 'big', 'The story so far');
        story.onclick = () => {
            const pages = [...STORY.intro];
            for (let L = 2; L <= S.level; L++) pages.push(...STORY.levels[L - 1].after);
            if ((S.seen || []).includes('r' + S.level)) pages.push(STORY.levels[S.level].after[0]);
            root.classList.add('hidden');
            this.playScenes(pages, () => this.openJournal());
        };
        panel.appendChild(story);
        for (let L = 1; L <= S.level; L++) {
            const list = el('div', 'jlevel', `<div class="baghead">Level ${L}: ${LEVELS[L - 1].name}</div>`);
            for (const r of STORY.levels[L - 1].readables) {
                const have = found.includes(r.id);
                const b = el('button', 'chip', have ? `${r.kind === 'book' ? '📕' : '📜'} ${r.title}` : '? not found');
                b.disabled = !have;
                if (have) b.onclick = () => { root.classList.add('hidden'); this.openReader(r.id, () => this.openJournal()); };
                list.appendChild(b);
            }
            panel.appendChild(list);
        }
        const close = el('button', 'big', 'Close');
        close.onclick = () => this.closeOverlays();
        panel.appendChild(close);
        root.appendChild(panel);
        root.classList.remove('hidden');
    }
});
