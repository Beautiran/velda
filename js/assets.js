'use strict';
// Velda - painted art (generated with ComfyUI, see tools/). Everything here is optional: when a file
// is missing the game falls back to the pixel art drawn in art.js, so the game always runs.

// Light graphics (smaller files, assets/lo/) are used on phones and when the browser asks to save data;
// the player can override it in the Camp menu. Stored as 'full' or 'light'.
function gfxLight() {
    const pref = localStorage.getItem('velda_gfx');
    if (pref) return pref === 'light';
    const small = Math.min(screen.width, screen.height) <= 820;
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    return (coarse && small) || !!(navigator.connection && navigator.connection.saveData);
}

// a monitor with many pixels, not a phone: worth fetching the 512 px textures
function bigScreen() {
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    return !coarse && screen.width * (window.devicePixelRatio || 1) >= 1600;
}

const Assets = {
    ok: false,
    low: false,
    img: {},
    manifest: null,
    async load(onProgress) {
        try {
            const r = await fetch('assets/manifest.json', { cache: 'no-cache' });
            if (!r.ok) return;
            this.manifest = await r.json();
        } catch (e) { return; }
        this.low = gfxLight();
        const B = this.low ? 'assets/lo/' : 'assets/';
        const m = this.manifest, list = [];
        (m.monsters || []).forEach((k) => list.push(['monsters/' + k, `${B}monsters/${k}.png`]));
        (m.tex || []).forEach((k) => list.push(['tex/' + k, `${B}tex/${k}.png`]));
        if (!this.low) (m.tex || []).forEach((k) => list.push(['tex256/' + k, `${B}tex256/${k}.png`]));   // sharper textures for walls close to the camera
        if (!this.low && bigScreen()) (m.tex || []).forEach((k) => list.push(['tex512/' + k, `${B}tex512/${k}.jpg`]));   // and sharper again for big screens
        (m.icons || []).forEach((k) => list.push(['icons/' + k, `${B}icons/${k}.png`]));
        for (const cls of Object.keys(m.portraits || {})) m.portraits[cls].forEach((k) => list.push([`portraits/${cls}_${k}`, `${B}portraits/${cls}_${k}.jpg`]));
        let done = 0;
        // never wait forever: after 12 s the game starts with what has arrived (the rest still fills in)
        const slow = new Promise((res) => setTimeout(res, 12000));
        await Promise.race([slow, Promise.all(list.map(([key, url]) => new Promise((res) => {
            const im = new Image();
            im.onload = () => { this.img[key] = im; if (onProgress) onProgress(++done, list.length); res(); };
            let tries = 0;
            im.onerror = () => {
                if (tries++ < 3) { setTimeout(() => { im.src = `${url}?retry=${tries}`; }, 500 * tries); return; }      // a dropped connection
                if (onProgress) onProgress(++done, list.length);
                res();
            };
            im.src = url;
        })))]);
        this.ok = Object.keys(this.img).length > 0;
    },
    get(key) { return this.img[key] || null; },
    portraitIds(cls) { return (this.manifest && this.manifest.portraits && this.manifest.portraits[cls]) || []; }
};
