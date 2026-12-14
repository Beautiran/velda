'use strict';
// Velda - the camp between two levels: the forge (melt unwanted gear to improve worn gear) and new spells for the casters.

const wanted = (it) => S.party.some((h) => ['up', 'new'].includes(compareItem(h, it).verdict));
// unwanted gear that no hero would gain from, cheapest first, until the cost is met
function suggestFuel(cost) {
    const spare = S.inv.filter((it) => forgeValue(it) && !wanted(it)).sort((a, b) => forgeValue(a) - forgeValue(b));
    const out = [];
    let sum = 0;
    for (const it of spare) { if (sum >= cost) break; out.push(it); sum += forgeValue(it); }
    return out;
}
// melt the chosen bag items and raise the worn item by one tier; false when there is not enough
function forge(heroIdx, slot, fuel) {
    const h = S.party[heroIdx], it = h && h.equip[slot];
    if (!it || !upgradeCost(it)) return false;
    const used = fuel.filter((x) => S.inv.includes(x) && forgeValue(x));
    if (used.reduce((a, x) => a + forgeValue(x), 0) < upgradeCost(it)) return false;
    for (const x of used) S.inv.splice(S.inv.indexOf(x), 1);
    h.equip[slot] = upgraded(it);
    clampHero(h);
    return true;
}
const canLearn = (h) => (h.studied === S.level ? [] : (LEARNABLE[h.cls] || []).filter((id) => !knownSpells(h).includes(id)));
function learnSpell(heroIdx, id) {
    const h = S.party[heroIdx];
    if (!h || !canLearn(h).includes(id)) return false;
    h.learned = (h.learned || []).concat(id);
    h.studied = S.level;                       // one new spell per hero per camp
    return true;
}

Object.assign(UI, {
    campHero: 0, campSlot: null, fuel: new Set(),
    openCamp() {
        this.closeOverlays();
        paused = true;
        this.campHero = 0; this.campSlot = null; this.fuel = new Set();
        $('#camp').classList.remove('hidden');
        this.renderCamp();
    },
    leaveCamp() {
        S.camp = false;
        $('#camp').classList.add('hidden');
        paused = false;
        this.cards.forEach((c) => (c.sig = ''));
        this.refreshCards();
        saveNow(true);
    },
    renderCamp() {
        const root = $('#camp'), keep = root.firstChild ? root.firstChild.scrollTop : 0;
        root.innerHTML = '';
        const h = S.party[this.campHero], panel = el('div', 'panel campbox');
        const icon = (it) => { const c = el('canvas'); c.width = 64; c.height = 64; c.getContext('2d').drawImage(itemIcon(it, 64), 0, 0); return c; };
        const go = el('button', 'big', `Descend into level ${S.level}: ${D.def.name}`);
        go.onclick = () => this.leaveCamp();
        const tabs = el('div', 'tabs');
        S.party.forEach((x, i) => {
            const b = el('button', 'tab' + (i === this.campHero ? ' on' : ''), x.name + (canLearn(x).length ? ' ✦' : ''));
            b.onclick = () => { this.campHero = i; this.campSlot = null; this.fuel = new Set(); this.renderCamp(); };
            tabs.appendChild(b);
        });
        const gear = el('button', 'big', `Change gear (${h.name} and the others)`);
        gear.onclick = () => { this.sel = null; this.openSheet(this.campHero); };
        const journal = el('button', 'big', this.journalButton());
        journal.onclick = () => this.openJournal();
        panel.append(el('div', 'baghead', 'Camp: rest, forge and study'), tabs, gear, journal);

        // new spells
        const learn = canLearn(h);
        if (learn.length) {
            const box = el('div', 'campsec', `<div class="baghead">${h.name} may learn one new spell</div>`);
            for (const id of learn) {
                const sp = SPELLS[id];
                const row = el('div', 'sprow', `<b style="color:${sp.color}">${sp.icon}</b><span><strong>${sp.name}</strong> (${sp.cost} mana)<br>${sp.desc}</span>`);
                const b = el('button', 'chip on', 'Learn');
                b.onclick = () => { if (learnSpell(this.campHero, id)) { Sfx.init(); Sfx.play('level'); this.toast(`${h.name} learns ${sp.name}.`); saveNow(); this.renderCamp(); } };
                row.appendChild(b);
                box.appendChild(row);
            }
            panel.appendChild(box);
        }

        // forge: pick what to improve
        const sec = el('div', 'campsec', `<div class="baghead">Forge: what should ${h.name} improve?</div>`);
        const worn = el('div', 'wornrow');
        for (const s of Object.keys(h.equip).filter((k) => h.equip[k])) {
            const it = h.equip[s], cost = upgradeCost(it);
            const b = el('button', 'wornbtn' + (this.campSlot === s ? ' sel' : ''));
            b.append(icon(it), el('span', '', `${itemInfo(it).name}<br><small>${cost ? 'cost ' + cost : 'best possible'}</small>`));
            b.disabled = !cost;
            b.onclick = () => { this.campSlot = s; this.fuel = new Set(suggestFuel(cost)); this.renderCamp(); };
            worn.appendChild(b);
        }
        sec.appendChild(worn);

        const it = this.campSlot && h.equip[this.campSlot];
        if (it && upgradeCost(it)) {
            const cost = upgradeCost(it), now = itemInfo(it), next = itemInfo(upgraded(it));
            const sum = [...this.fuel].reduce((a, x) => a + forgeValue(x), 0);
            sec.appendChild(el('div', 'verdict up', `${now.name} → ${next.name}`));
            sec.appendChild(el('div', 'idesc', `${now.desc}  →  <b>${next.desc}</b>`));
            sec.appendChild(el('div', 'idesc dim', `Choose spare gear to melt down. Forge power <b>${sum} / ${cost}</b>` +
                (sum > cost ? ` (the extra ${sum - cost} is lost)` : '') + '. Each piece is worth its tier. ' +
                (sum < cost ? 'Tap more pieces to add them; ▲ marks ones somebody could still use.' : 'The pieces picked for you are ones nobody would gain from.')));
            const grid = el('div', 'fuelgrid');
            const list = S.inv.filter((x) => forgeValue(x));
            for (const x of list) {
                const b = el('button', 'bagslot' + (this.fuel.has(x) ? ' sel' : ''));
                b.append(icon(x), el('i', '', '+' + forgeValue(x)));
                if (wanted(x)) b.appendChild(el('u', 'up', '▲'));
                b.title = itemInfo(x).name;
                b.onclick = () => { if (this.fuel.has(x)) this.fuel.delete(x); else this.fuel.add(x); this.renderCamp(); };
                grid.appendChild(b);
            }
            if (!list.length) grid.appendChild(el('div', 'idesc dim', 'No spare gear in the bag.'));
            sec.appendChild(grid);
            const up = el('button', 'big', `Forge ${next.name}`);
            up.disabled = sum < cost;
            up.onclick = () => {
                const better = [...this.fuel].filter(wanted);
                if (better.length && !confirm(`${better.map((x) => itemInfo(x).name).join(', ')} would be an upgrade for someone. Melt anyway?`)) return;
                if (forge(this.campHero, this.campSlot, [...this.fuel])) {
                    Sfx.init(); Sfx.play('equip'); Sfx.play('level');
                    this.toast(`${next.name} is ready.`);
                    this.fuel = new Set(); this.campSlot = null;
                    saveNow(); this.renderCamp();
                }
            };
            sec.appendChild(up);
        }
        panel.append(sec, go);
        root.appendChild(panel);
        panel.scrollTop = keep;
    }
});
