'use strict';
// Velda - saving, four slots. Each slot is kept in this browser (localStorage). When the game is served
// by server.py the slots are also kept on the server, so a game started on the PC can be continued on
// the phone and taken back on the PC. The newest copy of a slot wins.

const SLOT_COUNT = 4;

const Save = (() => {
    const DEV = 'velda_device_id', LEGACY = 'velda_save_v1';
    // inside SVOPortal the game is served from /velda/: the portal keeps the saves, one set per account
    const PORTAL = location.pathname.startsWith('/velda/');
    const API = PORTAL ? '/api/velda/' : 'api/';
    const WHO = (PORTAL && new URLSearchParams(location.search).get('who')) || '';
    const KEY = (n) => `velda_slot_${WHO ? WHO + '_' : ''}${n}`;
    let device = localStorage.getItem(DEV);
    if (!device) { device = Math.random().toString(36).slice(2, 10); localStorage.setItem(DEV, device); }
    let serverOk = null;          // null unknown, true reachable, false not available
    const timers = {}, pending = {};

    // the first version kept one save: it becomes slot 1
    (function migrate() {
        const old = !PORTAL && localStorage.getItem(LEGACY);
        if (!old) return;
        if (!localStorage.getItem(KEY(1))) {
            try { const s = JSON.parse(old); s.slot = 1; localStorage.setItem(KEY(1), JSON.stringify(s)); } catch (e) { /* ignore a broken old save */ }
        }
        localStorage.removeItem(LEGACY);
    })();

    function readLocal(n) {
        try { return JSON.parse(localStorage.getItem(KEY(n))); } catch (e) { return null; }
    }
    function summarize(s, n) {
        return { slot: n, empty: false, level: s.level, updated: s.updated || 0, device: s.device, won: !!s.won,
                 party: (s.party || []).map((h) => ({ name: h.name, cls: h.cls, level: h.level, portrait: h.look ? h.look.portrait : null })) };
    }
    async function pullServer(n) {
        try {
            const r = await fetch(`${API}save?slot=${n}`, { cache: 'no-store' });
            if (r.status === 404 || r.status === 204) { serverOk = true; return null; }
            if (!r.ok) throw new Error(r.status);
            serverOk = true;
            return await r.json();
        } catch (e) { serverOk = false; return null; }
    }
    async function pushServer(save) {
        try {
            const r = await fetch(`${API}save?slot=${save.slot}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(save) });
            serverOk = r.ok || r.status === 409;
        } catch (e) { serverOk = false; }
        return serverOk;
    }
    async function serverSlots() {
        try {
            const r = await fetch(`${API}slots`, { cache: 'no-store' });
            if (!r.ok) throw new Error(r.status);
            serverOk = true;
            return await r.json();
        } catch (e) { serverOk = false; return null; }
    }
    return {
        device,
        get serverOk() { return serverOk; },
        // the four slots, newest copy of each (local or server), as short summaries
        async list() {
            const remote = await serverSlots();
            const out = [];
            for (let n = 1; n <= SLOT_COUNT; n++) {
                const l = readLocal(n);
                const loc = l ? summarize(l, n) : null;
                const rem = remote && remote[n - 1] && !remote[n - 1].empty ? remote[n - 1] : null;
                if (rem && (!loc || rem.updated > loc.updated)) out.push(Object.assign({ from: rem.device === device ? 'this device' : 'the server' }, rem));
                else if (loc) out.push(Object.assign({ from: 'this device' }, loc));
                else out.push({ slot: n, empty: true });
            }
            return out;
        },
        // the whole save of a slot (newest of local and server)
        async load(n) {
            const local = readLocal(n);
            const remote = await pullServer(n);
            if (remote && (!local || remote.updated > local.updated)) {
                remote.slot = n;
                try { localStorage.setItem(KEY(n), JSON.stringify(remote)); } catch (e) { /* ignore */ }
                return remote;
            }
            if (local) local.slot = n;
            if (local && serverOk && (!remote || local.updated > remote.updated)) pushServer(local);
            return local;
        },
        // write now to the browser, and to the server a moment later (grouped)
        store(save, immediate) {
            const n = save.slot || 1;
            save.slot = n;
            save.updated = Date.now();
            save.device = device;
            try { localStorage.setItem(KEY(n), JSON.stringify(save)); } catch (e) { /* storage full or blocked */ }
            pending[n] = save;
            clearTimeout(timers[n]);
            if (immediate) { const s = pending[n]; pending[n] = null; return pushServer(s); }
            timers[n] = setTimeout(() => { const s = pending[n]; pending[n] = null; if (s) pushServer(s); }, 1500);
            return Promise.resolve();
        },
        flush() {
            for (let n = 1; n <= SLOT_COUNT; n++) {
                clearTimeout(timers[n]);
                if (pending[n]) { const s = pending[n]; pending[n] = null; try { fetch(`${API}save?slot=${n}`, { method: 'PUT', body: JSON.stringify(s), keepalive: true }); } catch (e) { /* ignore */ } }
            }
        },
        // is there something newer in this slot on the server than what this session has?
        async newerThan(n, updated) {
            const remote = await pullServer(n);
            return remote && remote.updated > updated && remote.device !== device ? remote : null;
        },
        async remove(n) {
            localStorage.removeItem(KEY(n));
            pending[n] = null; clearTimeout(timers[n]);
            try { await fetch(`${API}save?slot=${n}`, { method: 'DELETE' }); } catch (e) { /* offline: only the local copy is gone */ }
        }
    };
})();
