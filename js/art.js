'use strict';
// Velda - all pixel art is drawn here, in code: textures, paperdoll heroes, monsters, item icons.

const SKINS = ['#f4d2ae', '#e2ae80', '#c58b5c', '#8f5c3a', '#5a3826'];
const HAIRS = ['#2a1a10', '#6b3a1a', '#c8842a', '#e8d070', '#b8b8c8', '#a02a20', '#3a4aa8'];
const EYECOL = ['#2a4a8a', '#2a7a4a', '#6a4a2a', '#2a2a2a'];
const OUTLINE = '#120a14';

function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function hex2rgb(h) { h = h.replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
function rgb2hex(r, g, b) { const f = (v) => ('0' + clamp(Math.round(v), 0, 255).toString(16)).slice(-2); return '#' + f(r) + f(g) + f(b); }
function shade(c, f) {
    const [r, g, b] = hex2rgb(c);
    return f < 1 ? rgb2hex(r * f, g * f, b * f) : rgb2hex(r + (255 - r) * (f - 1), g + (255 - g) * (f - 1), b + (255 - b) * (f - 1));
}
function mix(a, b, t) { const A = hex2rgb(a), B = hex2rgb(b); return rgb2hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }

// pixel-rect painter bound to a context
function painter(g) {
    return (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
}
function line(P, x0, y0, x1, y1, c, t = 1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
        P(x0, y0, t, t, c);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x0 += sx; }
        if (e2 <= dx) { err += dx; y0 += sy; }
    }
}
function disc(P, cx, cy, rx, ry, c) {
    for (let y = -ry; y <= ry; y++) {
        const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry + 0.01))));
        P(cx - hw, cy + y, hw * 2 + 1, 1, c);
    }
}
// dark pixel outline around everything that was drawn
function outline(cv, col = OUTLINE) {
    const g = cv.getContext('2d'), w = cv.width, h = cv.height;
    const id = g.getImageData(0, 0, w, h), d = id.data, out = new Uint8ClampedArray(d);
    const [r, gg, b] = hex2rgb(col);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (d[i + 3] >= 128) continue;
        const nb = (x > 0 && d[i - 1] >= 128) || (x < w - 1 && d[i + 7] >= 128) || (y > 0 && d[i - w * 4 + 3] >= 128) || (y < h - 1 && d[i + w * 4 + 3] >= 128);
        if (nb) { out[i] = r; out[i + 1] = gg; out[i + 2] = b; out[i + 3] = 255; }
    }
    g.putImageData(new ImageData(out, w, h), 0, 0);
    return cv;
}
const pixels = (cv) => { const g = cv.getContext('2d'); return g.getImageData(0, 0, cv.width, cv.height); };
// ABGR Uint32 array for the raycaster
// Textures for the raycaster are {n, sh, d}: n x n pixels (ABGR) and log2(n). Painted textures come in two
// sizes, 128 (far away) and 256 (close up, high quality only), plus 512 on big screens; the pixel-art fallbacks are
// drawn at 64 and doubled.
function texObj(cv, n) {
    let src = cv;
    if (cv.width !== n) { src = mk(n, n); const g = src.getContext('2d'); g.imageSmoothingEnabled = cv.width > n; g.drawImage(cv, 0, 0, n, n); }
    return { n, sh: Math.log2(n), d: new Uint32Array(pixels(src).data.buffer.slice(0)) };
}
const THEME_SLUGS = ['crypt', 'sewers', 'keep', 'caverns', 'frozen', 'grotto', 'forge', 'sanctum'];
function paintedTexN(key, n) {
    const im = Assets.get((n === 128 ? 'tex/' : `tex${n}/`) + key);
    if (!im) return null;
    const c = mk(n, n);
    c.getContext('2d').drawImage(im, 0, 0, n, n);
    return c;
}
function texPair(key, fallback) {
    const lo = key ? paintedTexN(key, 128) : null;
    if (!lo) return { lo: texObj(fallback(), 128), hi: null, top: null };
    const hi = paintedTexN(key, 256), top = paintedTexN(key, 512);
    return { lo: texObj(lo, 128), hi: hi ? texObj(hi, 256) : null, top: top ? texObj(top, 512) : null };
}
// a wall torch that flickers: the flame is stretched and leans a little differently in every frame, the glow pulses
function torchFrames(base, n, nf) {
    const t = Assets.get('icons/torch'), k = n / 128, out = [];
    for (let i = 0; i < nf; i++) {
        const c = mk(n, n), g = c.getContext('2d'), ph = (i / nf) * Math.PI * 2;
        g.drawImage(base, 0, 0, n, n);
        const inten = 0.5 + 0.17 * Math.sin(ph * 2 + 0.5) + 0.08 * Math.sin(ph * 5 + i);
        const rad = (52 + 9 * Math.sin(ph * 3 + 1)) * k;
        const grad = g.createRadialGradient(64 * k, 54 * k, 4 * k, 64 * k, 54 * k, rad);
        grad.addColorStop(0, `rgba(255,${185 + Math.round(30 * Math.sin(ph * 4))},80,${inten})`); grad.addColorStop(1, 'rgba(255,150,40,0)');
        g.fillStyle = grad; g.fillRect(0, 0, n, n);
        if (t) {
            const h = 80 * k, w = h * t.naturalWidth / t.naturalHeight, x = 64 * k - w / 2, y = 26 * k, split = 0.42;
            g.drawImage(t, 0, t.naturalHeight * split, t.naturalWidth, t.naturalHeight * (1 - split), x, y + h * split, w, h * (1 - split));      // iron bracket stays still
            g.save();
            g.translate(x + w / 2, y + h * split);
            g.transform(1, 0, 0.11 * Math.sin(ph * 3 + 1) + 0.05 * Math.sin(ph * 7), 1 + 0.08 * Math.sin(ph * 4), 0, 0);
            g.translate(-(x + w / 2), -(y + h * split));
            g.drawImage(t, 0, 0, t.naturalWidth, t.naturalHeight * split, x, y, w, h * split);
            g.restore();
        }
        out.push(c);
    }
    return out;
}

// =====================================================================
//  Wall, floor and ceiling textures (64x64)
// =====================================================================
function noiseDots(g, r, n, cols, w = 64, h = 64) {
    for (let i = 0; i < n; i++) { g.fillStyle = pick(r, cols); g.fillRect(ri(r, 0, w - 1), ri(r, 0, h - 1), 1, 1); }
}
function brickCanvas(th, seed) {
    const r = mulberry32(seed), c = mk(64, 64), g = c.getContext('2d');
    g.fillStyle = th.mortar; g.fillRect(0, 0, 64, 64);
    if (th.kind === 'rock') {
        for (let i = 0; i < 90; i++) {
            const x = ri(r, 0, 63), y = ri(r, 0, 63), rad = ri(r, 3, 9), col = mix(pick(r, th.wall), r() < 0.5 ? '#000000' : '#ffffff', r() * 0.18);
            for (const dx of [-64, 0, 64]) for (const dy of [-64, 0, 64]) {
                g.fillStyle = col;
                g.beginPath(); g.ellipse(x + dx, y + dy, rad, rad * 0.8, 0, 0, 7); g.fill();
            }
        }
        for (let i = 0; i < 14; i++) {     // cracks
            let x = ri(r, 0, 63), y = ri(r, 0, 63);
            g.fillStyle = th.mortar;
            for (let k = 0; k < 8; k++) { g.fillRect(x & 63, y & 63, 1, 1); x += ri(r, -1, 1); y += ri(r, 0, 2); }
        }
    } else {
        const rows = 8, bh = 8;
        for (let row = 0; row < rows; row++) {
            const off = (row % 2) * (th.bw / 2), y = row * bh;
            for (let x = -off; x < 64; x += th.bw) {
                const base = mix(pick(r, th.wall), pick(r, th.wall), r());
                const bx = Math.max(0, x), bw = Math.min(64, x + th.bw) - bx;
                g.fillStyle = base; g.fillRect(bx, y, bw - 1, bh - 1);
                g.fillStyle = shade(base, 1.18); g.fillRect(bx, y, bw - 1, 1);
                g.fillStyle = shade(base, 0.8); g.fillRect(bx, y + bh - 2, bw - 1, 1);
                g.fillStyle = shade(base, 0.9); g.fillRect(bx + bw - 2, y, 1, bh - 1);
            }
        }
    }
    noiseDots(g, r, 220, [shade(th.wall[0], 0.85), shade(th.wall[1], 1.12), th.mortar]);
    if (th.moss) {
        for (let i = 0; i < 26; i++) {
            const x = ri(r, 0, 63), y = ri(r, 24, 63), rad = ri(r, 2, 6);
            g.fillStyle = r() < 0.5 ? 'rgba(60,120,50,0.55)' : 'rgba(90,150,60,0.5)';
            g.beginPath(); g.ellipse(x, y, rad, rad * 0.7, 0, 0, 7); g.fill();
        }
    }
    return c;
}
function torchCanvas(th, seed) {
    const c = brickCanvas(th, seed), g = c.getContext('2d'), P = painter(g);
    const grad = g.createRadialGradient(32, 26, 2, 32, 26, 28);
    grad.addColorStop(0, 'rgba(255,190,80,0.55)'); grad.addColorStop(1, 'rgba(255,150,40,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    P(30, 34, 4, 12, '#3a2412'); P(28, 32, 8, 3, '#5a5a62'); P(29, 44, 6, 2, '#5a5a62');
    P(29, 24, 6, 9, '#ff8a20'); P(30, 20, 4, 6, '#ffb830'); P(31, 17, 2, 5, '#ffe070'); P(31, 26, 2, 5, '#fff4b0');
    return c;
}
function doorCanvas(th, seed, open) {
    const c = brickCanvas(th, seed), g = c.getContext('2d'), P = painter(g);
    P(10, 6, 44, 58, '#14100c');
    P(14, 4, 36, 2, '#14100c'); P(18, 2, 28, 2, '#14100c');
    if (open) {
        const grad = g.createLinearGradient(0, 6, 0, 64);
        grad.addColorStop(0, '#fff2b0'); grad.addColorStop(1, '#c07830');
        g.fillStyle = grad; g.fillRect(12, 6, 40, 58);
        for (let i = 0; i < 6; i++) P(12, 26 + i * 6, 40, 1, 'rgba(90,40,10,0.6)');
        P(12, 6, 2, 58, '#5a3a20'); P(50, 6, 2, 58, '#5a3a20');
    } else {
        P(12, 6, 40, 58, '#6a4426');
        for (let x = 12; x < 52; x += 8) { P(x, 6, 1, 58, '#4a2c16'); P(x + 4, 6, 1, 58, '#7a5230'); }
        P(12, 18, 40, 4, '#3a3a44'); P(12, 46, 40, 4, '#3a3a44');
        for (const x of [14, 22, 30, 38, 46]) { P(x, 19, 2, 2, '#9a9aaa'); P(x, 47, 2, 2, '#9a9aaa'); }
        P(27, 30, 10, 12, '#caa030'); P(28, 31, 8, 10, '#e8c040'); P(31, 34, 2, 4, '#201408');
        P(26, 28, 12, 2, '#7a6020');
    }
    return c;
}
function stairsCanvas(th, seed) {
    const c = brickCanvas(th, seed), g = c.getContext('2d'), P = painter(g);
    P(10, 6, 44, 58, '#0c0a10'); P(14, 4, 36, 2, '#0c0a10'); P(18, 2, 28, 2, '#0c0a10');
    for (let i = 0; i < 7; i++) { const y = 20 + i * 7; P(14 + i, y, 36 - i * 2, 6, mix('#403c4c', '#8a86a0', i / 7)); P(14 + i, y + 5, 36 - i * 2, 1, '#201c28'); }
    P(26, 8, 12, 8, '#7a98d0'); P(28, 6, 8, 3, '#a8c0f0');
    return c;
}
function floorCanvas(th, seed, ceiling) {
    const r = mulberry32(seed), c = mk(64, 64), g = c.getContext('2d');
    const pal = ceiling ? th.ceil : th.floor;
    g.fillStyle = shade(pal[1], 0.7); g.fillRect(0, 0, 64, 64);
    const sz = th.kind === 'rock' && !ceiling ? 16 : 32;
    for (let y = 0; y < 64; y += sz) for (let x = 0; x < 64; x += sz) {
        const base = mix(pal[0], pal[1], r());
        g.fillStyle = base; g.fillRect(x, y, sz - 1, sz - 1);
        g.fillStyle = shade(base, 1.12); g.fillRect(x, y, sz - 1, 1);
        g.fillStyle = shade(base, 0.85); g.fillRect(x, y + sz - 2, sz - 1, 1);
    }
    noiseDots(g, r, 260, [shade(pal[0], 0.8), shade(pal[1], 1.2), shade(pal[0], 1.1)]);
    return c;
}
function buildTextures(themeIdx, seed) {
    const th = THEMES[themeIdx], slug = THEME_SLUGS[themeIdx];
    const have = (names) => names.map((t) => t + '_' + slug).filter((k) => Assets.get('tex/' + k));
    const wallKeys = have(['wall', 'wall2', 'wall3']), floorKeys = have(['floor', 'floor2']), ceilKeys = have(['ceil', 'ceil2']);
    const walls = wallKeys.length ? wallKeys.map((k) => texPair(k)) : [texPair('', () => brickCanvas(th, seed + 1))];
    const floors = floorKeys.length ? floorKeys.map((k) => texPair(k)) : [texPair('', () => floorCanvas(th, seed + 2, false))];
    const ceils = ceilKeys.length ? ceilKeys.map((k) => texPair(k)) : [texPair('', () => floorCanvas(th, seed + 3, true))];
    let torch;
    const lo = wallKeys.length ? paintedTexN(wallKeys[0], 128) : null;
    if (lo) {
        const hi = paintedTexN(wallKeys[0], 256), top = paintedTexN(wallKeys[0], 512);
        const fl = torchFrames(lo, 128, 8), fh = hi ? torchFrames(hi, 256, 8) : null, ft = top ? torchFrames(top, 512, 8) : null;
        torch = fl.map((c, i) => ({ lo: texObj(c, 128), hi: fh ? texObj(fh[i], 256) : null, top: ft ? texObj(ft[i], 512) : null }));
    } else torch = [{ lo: texObj(torchCanvas(th, seed + 1), 128), hi: null }];
    const all = (list) => list.every((x) => x.hi);
    return {
        theme: th, fog: th.fog, walls, floors, ceils, torch,
        wallHi: all(walls) && all(torch), floorHi: all(floors), ceilHi: all(ceils),
        // each level has its own doors (tools/make_doors.py); the way up only ever opens on the last one
        stairs: texPair('up_locked_' + slug, () => stairsCanvas(th, seed + 1)),
        stairsOpen: Assets.get('tex/up_open_' + slug) ? texPair('up_open_' + slug) : null,
        doorLocked: texPair('door_locked_' + slug, () => doorCanvas(th, seed + 1, false)),
        doorOpen: texPair('door_open_' + slug, () => doorCanvas(th, seed + 1, true))
    };
}

// =====================================================================
//  Hero paperdoll (48x64)
// =====================================================================
function metalOf(tier) { return MATERIALS[clamp(tier, 1, 6)].metal; }

const ORB_COL = [null, '#a0c0ff', '#60d0ff', '#60ff90', '#ff80ff', '#ffd040', '#d060ff'];
function drawWeapon(P, base, tier, skin) {
    const [d, m, l] = metalOf(tier), hx = 13;
    const ll = shade(l, 1.2), dd = shade(d, 0.7);
    const wood = '#6a4426', woodD = '#432712', woodL = '#9a6a3c';
    const gold = '#d8b030', goldD = '#8a6a18', goldL = '#fff0a0';
    const wrap = (y, n) => { for (let i = 0; i < n; i++) P(hx - 1, y + i * 2, 3, 1, woodD); };
    const fingers = () => { if (skin) { P(hx - 3, 42, 6, 3, skin); P(hx - 3, 42, 6, 1, shade(skin, 1.18)); P(hx - 3, 44, 6, 1, shade(skin, 0.78)); P(hx - 3, 43, 1, 1, shade(skin, 0.78)); } };
    switch (base) {
        case 'dagger':
            P(hx - 1, 31, 3, 10, m); P(hx - 1, 31, 1, 10, l); P(hx + 1, 31, 1, 10, d); P(hx, 32, 1, 7, shade(m, 0.8)); P(hx, 29, 1, 2, ll);
            P(hx - 4, 40, 9, 2, gold); P(hx - 4, 40, 9, 1, goldL); P(hx - 5, 40, 1, 3, goldD); P(hx + 5, 40, 1, 3, goldD);
            P(hx - 1, 42, 3, 5, wood); wrap(43, 2); P(hx - 2, 47, 5, 2, gold); P(hx - 2, 47, 5, 1, goldL);
            fingers(); break;
        case 'sword':
            P(hx - 2, 13, 5, 26, m); P(hx - 2, 13, 1, 26, l); P(hx + 2, 13, 1, 26, d); P(hx, 15, 1, 22, shade(m, 0.75));
            P(hx - 1, 11, 3, 2, m); P(hx - 1, 11, 1, 2, l); P(hx, 9, 1, 2, ll);
            P(hx - 6, 39, 13, 2, gold); P(hx - 6, 39, 13, 1, goldL); P(hx - 7, 38, 2, 4, goldD); P(hx + 6, 38, 2, 4, goldD); P(hx, 39, 1, 1, '#d02020');
            P(hx - 1, 41, 3, 6, wood); wrap(42, 3); P(hx - 2, 47, 5, 3, gold); P(hx - 2, 47, 5, 1, goldL); P(hx - 1, 50, 3, 1, goldD);
            fingers(); break;
        case 'rapier':
            P(hx - 1, 11, 2, 28, m); P(hx - 1, 11, 1, 28, l); P(hx, 9, 1, 2, ll);
            P(hx - 6, 39, 13, 2, gold); P(hx - 6, 39, 13, 1, goldL); P(hx - 7, 39, 2, 7, gold); P(hx + 6, 39, 2, 4, gold);
            P(hx - 4, 41, 9, 2, goldD); P(hx - 3, 43, 7, 1, goldD);
            P(hx - 1, 42, 3, 5, wood); wrap(43, 2); P(hx - 2, 47, 5, 2, gold);
            fingers(); break;
        case 'axe': {
            P(hx - 1, 14, 3, 38, wood); P(hx - 1, 14, 1, 38, woodL); P(hx + 1, 14, 1, 38, woodD); wrap(42, 3);
            const rows = [[15, 3], [16, 6], [17, 8], [18, 10], [19, 11], [20, 11], [21, 11], [22, 11], [23, 11], [24, 10], [25, 8], [26, 6], [27, 3]];
            rows.forEach(([y, w]) => { P(hx - w, y, w, 1, m); P(hx - w, y, 1, 1, ll); P(hx - w + 1, y, 1, 1, l); P(hx - 2, y, 2, 1, d); });
            P(hx - 5, 15, 5, 1, l); P(hx - 4, 27, 4, 1, dd);
            P(hx + 2, 18, 3, 4, m); P(hx + 2, 18, 3, 1, l); P(hx + 4, 19, 2, 2, d); P(hx + 5, 20, 1, 1, ll);
            P(hx - 2, 28, 5, 1, goldD);
            fingers(); break;
        }
        case 'mace':
            P(hx - 1, 26, 3, 26, wood); P(hx - 1, 26, 1, 26, woodL); P(hx + 1, 26, 1, 26, woodD); wrap(42, 3);
            disc(P, hx, 19, 5, 5, m); disc(P, hx - 1, 18, 3, 3, l); P(hx - 2, 16, 2, 1, ll); P(hx + 2, 21, 3, 2, d);
            P(hx - 8, 17, 4, 5, m); P(hx - 8, 17, 4, 1, l); P(hx - 9, 18, 1, 3, ll);
            P(hx + 5, 17, 4, 5, d); P(hx + 5, 17, 4, 1, m); P(hx + 9, 18, 1, 3, m);
            P(hx - 1, 10, 3, 4, m); P(hx, 9, 1, 1, ll); P(hx - 1, 25, 3, 3, d); P(hx, 27, 1, 1, m);
            P(hx - 2, 26, 5, 1, goldD);
            fingers(); break;
        case 'spear': {
            P(hx, 11, 2, 46, wood); P(hx, 11, 1, 46, woodL); P(hx + 1, 11, 1, 46, woodD);
            const rows = [[0, 2], [1, 2], [2, 4], [3, 4], [4, 6], [5, 6], [6, 6], [7, 6], [8, 4], [9, 4]];
            rows.forEach(([y, w]) => { P(hx + 1 - w / 2, y, w, 1, m); P(hx + 1 - w / 2, y, 1, 1, l); P(hx + w / 2, y, 1, 1, d); });
            P(hx, 1, 1, 8, ll); P(hx - 1, 10, 4, 2, gold); P(hx - 1, 10, 4, 1, goldL);
            P(hx - 1, 12, 4, 1, '#c03030'); P(hx - 2, 13, 1, 3, '#c03030'); P(hx + 3, 13, 1, 2, '#a02020');
            fingers(); break;
        }
        case 'bow': {
            for (let y = 0; y < 36; y++) { const t = (y - 18) / 18, x = Math.round(7 + 9 * t * t); P(x - 1, 11 + y, 3, 1, wood); P(x - 1, 11 + y, 1, 1, woodL); P(x + 1, 11 + y, 1, 1, woodD); }
            P(16, 12, 1, 34, '#e8e4d0'); P(6, 25, 4, 7, woodD); P(6, 26, 4, 1, '#c8a060'); P(6, 28, 4, 1, '#c8a060'); P(6, 30, 4, 1, '#c8a060');
            P(15, 10, 3, 2, l); P(15, 45, 3, 2, l);
            P(9, 28, 8, 1, '#e8e0c0'); P(15, 27, 2, 3, ll); P(9, 27, 1, 3, wood);
            break;
        }
        case 'staff': {
            const orb = ORB_COL[clamp(tier, 1, 6)];
            P(hx, 13, 2, 49, wood); P(hx, 13, 1, 49, woodL); P(hx + 1, 13, 1, 49, woodD);
            P(hx - 3, 10, 2, 6, woodD); P(hx + 3, 10, 2, 6, woodD); P(hx - 2, 15, 6, 2, woodD);
            disc(P, hx, 9, 7, 7, orb + '33'); disc(P, hx, 9, 5, 5, orb + '66');
            disc(P, hx, 9, 3, 3, orb); disc(P, hx - 1, 8, 1, 1, '#ffffff'); P(hx, 9, 1, 1, shade(orb, 0.7));
            P(hx - 6, 9, 1, 1, '#fff'); P(hx + 7, 6, 1, 1, '#fff'); P(hx + 5, 14, 1, 1, '#fff');
            P(hx - 1, 40, 4, 1, goldD); P(hx - 1, 42, 4, 3, woodD);
            fingers(); break;
        }
        case 'wand':
            P(hx, 31, 2, 15, '#4a2c18'); P(hx, 31, 1, 15, wood); P(hx - 1, 43, 4, 2, gold);
            P(hx - 1, 27, 4, 4, l); P(hx - 1, 27, 1, 4, ll); P(hx, 22, 2, 5, '#ffffff'); P(hx - 2, 24, 6, 1, '#ffffffaa'); P(hx - 1, 23, 4, 3, '#ffffff66');
            P(hx - 4, 26, 1, 1, '#fff'); P(hx + 5, 23, 1, 1, '#fff'); P(hx + 4, 29, 1, 1, '#ffe080');
            fingers(); break;
    }
}
function drawShield(P, base, tier) {
    const [d, m, l] = metalOf(tier), wood = '#7a5230', woodD = '#4a2c16', woodL = '#a07040';
    const ll = shade(l, 1.2), dd = shade(d, 0.7), cx = 37, cy = 36;
    if (base === 'buckler') {
        disc(P, cx + 1, cy, 6, 6, dd); disc(P, cx + 1, cy, 5, 5, m); P(cx - 2, cy - 4, 5, 1, l); P(cx - 3, cy - 3, 2, 3, l);
        P(cx + 3, cy + 1, 3, 3, d); disc(P, cx + 1, cy, 2, 2, d); disc(P, cx, cy - 1, 1, 1, ll);
    } else if (base === 'round') {
        disc(P, cx + 2, cy, 9, 9, dd); disc(P, cx + 2, cy, 8, 8, wood);
        for (let i = -6; i <= 6; i += 3) P(cx + 2 + i, cy - 7, 1, 15, woodD);
        P(cx - 4, cy - 5, 6, 1, woodL); P(cx - 5, cy - 3, 2, 5, woodL);
        disc(P, cx + 2, cy, 8, 8, wood + '00');
        for (let a = 0; a < 8; a++) { const x = Math.round(cx + 2 + 7 * Math.cos(a * Math.PI / 4)), y = Math.round(cy + 7 * Math.sin(a * Math.PI / 4)); P(x, y, 1, 1, l); }
        disc(P, cx + 2, cy, 3, 3, d); disc(P, cx + 2, cy, 2, 2, m); P(cx + 1, cy - 1, 1, 1, ll);
    } else if (base === 'kite') {
        for (let y = 0; y < 23; y++) { const w = y < 14 ? 16 : Math.max(2, 16 - (y - 13) * 2); P(cx + 2 - w / 2, cy - 10 + y, w, 1, y < 2 || y > 20 ? dd : d); if (w > 4) P(cx + 3 - w / 2, cy - 10 + y, w - 2, 1, m); }
        P(cx + 1, cy - 8, 2, 18, '#b82828'); P(cx - 4, cy - 2, 12, 2, '#b82828'); P(cx + 1, cy - 8, 1, 18, '#e04848'); P(cx - 4, cy - 2, 12, 1, '#e04848');
        P(cx - 5, cy - 10, 14, 1, ll); P(cx - 5, cy - 9, 1, 8, l);
    } else {
        P(cx - 4, cy - 14, 14, 31, dd); P(cx - 3, cy - 13, 12, 29, m); P(cx - 3, cy - 13, 12, 2, l); P(cx - 3, cy - 13, 1, 29, l); P(cx + 8, cy - 11, 1, 27, d);
        P(cx + 2, cy - 11, 2, 25, '#b82828'); P(cx - 2, cy - 2, 10, 2, '#b82828'); P(cx + 2, cy - 11, 1, 25, '#e04848');
        for (const y of [-10, 6, 13]) { P(cx - 2, cy + y, 1, 1, ll); P(cx + 7, cy + y, 1, 1, ll); }
        disc(P, cx + 3, cy, 3, 3, '#d8b030'); disc(P, cx + 2, cy - 1, 1, 1, '#fff0a0');
    }
}
function drawHeadgear(P, base, tier) {
    const [d, m, l] = metalOf(tier), cx = 24;
    if (base === 'hat') {
        const c = CLOTH[clamp(tier, 1, 6)];
        P(15, 9, 18, 3, shade(c, 0.8)); P(17, 6, 14, 4, c); P(19, 3, 10, 4, c); P(21, 0, 6, 4, c);
        P(26, 0, 4, 2, shade(c, 0.8)); P(17, 9, 14, 1, shade(c, 1.25)); P(21, 7, 6, 1, '#ffd040');
    } else if (base === 'helm') {
        P(17, 6, 14, 8, m); P(17, 5, 14, 2, l); P(16, 12, 16, 3, d); P(23, 11, 2, 8, m); P(17, 7, 14, 1, d); P(18, 6, 2, 3, l);
    } else if (base === 'horned') {
        P(17, 6, 14, 8, m); P(17, 5, 14, 2, l); P(16, 12, 16, 3, d); P(23, 11, 2, 7, m);
        P(11, 8, 6, 2, '#e8e0c0'); P(9, 4, 3, 5, '#e8e0c0'); P(8, 1, 2, 4, '#e8e0c0'); P(31, 8, 6, 2, '#e8e0c0'); P(36, 4, 3, 5, '#e8e0c0'); P(38, 1, 2, 4, '#e8e0c0');
    } else {
        P(16, 5, 16, 18, m); P(16, 4, 16, 2, l); P(15, 8, 18, 4, d); P(16, 14, 16, 8, d); P(17, 15, 14, 2, '#0a0810'); P(23, 16, 2, 7, m);
        P(17, 6, 3, 16, l); P(22, 0, 4, 5, '#c03030'); P(21, 2, 6, 3, '#e04040');
    }
}
// body garments: torso, sleeves and anything hanging below. Returns the colour of the hands.
function drawBody(P, base, tier, cls) {
    const [d, m, l] = metalOf(tier);
    if (!base) {                       // plain tunic
        const c = CLASSES[cls].tunic;
        P(16, 25, 16, 18, c); P(11, 26, 5, 11, c); P(32, 26, 5, 11, c); P(16, 40, 16, 3, shade(c, 0.75)); P(16, 25, 16, 2, shade(c, 1.2));
        P(16, 40, 16, 1, '#5a3a1a'); P(23, 40, 2, 2, '#caa030');
        if (cls === 'cleric') { P(23, 27, 2, 8, '#caa030'); P(21, 29, 6, 2, '#caa030'); }
        return null;
    }
    if (base === 'robe') {
        const c = CLOTH[clamp(tier, 1, 6)];
        P(15, 25, 18, 33, c); P(14, 43, 20, 15, c); P(13, 52, 22, 6, shade(c, 0.9));
        P(9, 26, 7, 15, c); P(32, 26, 7, 15, c); P(9, 39, 7, 2, shade(c, 0.7)); P(32, 39, 7, 2, shade(c, 0.7));
        P(15, 25, 18, 2, shade(c, 1.25)); P(21, 25, 6, 3, '#caa030'); P(15, 38, 18, 2, shade(c, 0.65));
        P(13, 56, 22, 2, '#caa030'); P(23, 27, 2, 29, shade(c, 0.8));
        for (let i = 0; i < 5; i++) P(15 + i * 4, 44 + (i % 2) * 2, 1, 10, shade(c, 0.85));
        for (const x of [17, 21, 27, 31]) P(x, 44, 1, 12, shade(c, 0.78));
        for (const x of [19, 25, 29]) P(x, 45, 1, 10, shade(c, 1.18));
        P(9, 38, 7, 2, '#caa030'); P(32, 38, 7, 2, '#caa030'); P(9, 38, 7, 1, '#fff0a0'); P(32, 38, 7, 1, '#fff0a0');
        for (let x = 13; x < 35; x += 3) P(x, 57, 2, 1, '#8a6a18');
        return null;
    }
    if (base === 'leather') {
        const c = ['#7a4a2a', '#7a4a2a', '#6a4a30', '#5a3a28', '#4a2c20', '#3a2a24', '#2a2028'][tier];
        P(11, 26, 5, 11, '#c8b898'); P(32, 26, 5, 11, '#c8b898'); P(11, 36, 5, 2, c); P(32, 36, 5, 2, c);
        P(16, 25, 16, 18, '#c8b898'); P(16, 25, 16, 16, c); P(16, 25, 16, 2, shade(c, 1.25));
        line(P, 17, 26, 31, 38, shade(c, 0.6)); line(P, 31, 26, 17, 38, shade(c, 0.6));
        P(16, 39, 16, 3, '#3a2412'); P(22, 39, 4, 3, '#caa030'); P(23, 40, 2, 1, '#6a5018');
        for (const [x, y] of [[18, 28], [29, 28], [18, 34], [29, 34]]) P(x, y, 1, 1, shade(c, 1.6));
        P(10, 24, 7, 4, shade(c, 0.9)); P(31, 24, 7, 4, shade(c, 0.9)); P(10, 24, 7, 1, shade(c, 1.3)); P(31, 24, 7, 1, shade(c, 1.3));
        P(16, 42, 16, 4, shade(c, 0.8));
        return null;
    }
    if (base === 'chain') {
        const mc = shade(m, 0.88), md = shade(m, 0.64);
        const mesh = (x, y, w, h) => { for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) P(x + xx, y + yy, 1, 1, (((xx >> 1) + (yy >> 1)) & 1) ? mc : md); };
        mesh(16, 25, 16, 18); mesh(10, 26, 6, 13); mesh(32, 26, 6, 13); mesh(15, 41, 18, 8);
        P(16, 25, 16, 1, l); P(10, 26, 6, 1, l); P(32, 26, 6, 1, l); P(30, 26, 2, 16, md); P(37, 27, 1, 11, md); P(15, 48, 18, 1, shade(d, 0.7));
        for (let x = 15; x < 33; x += 4) P(x, 49, 2, 1, mc);
        P(20, 23, 8, 3, mc); P(21, 24, 6, 1, d); P(20, 23, 8, 1, l);
        P(16, 38, 16, 2, '#4a3018'); P(22, 38, 4, 2, '#caa030'); P(15, 48, 18, 1, d);
        return null;
    }
    // plate
    P(11, 26, 5, 12, m); P(32, 26, 5, 12, m); P(11, 26, 1, 12, l); P(32, 26, 1, 12, l); P(11, 36, 5, 2, d); P(32, 36, 5, 2, d);
    const mm = shade(m, 0.92);
    P(15, 25, 18, 16, mm); P(15, 25, 18, 2, l); P(23, 26, 2, 14, l); P(25, 26, 1, 14, d); P(16, 27, 2, 12, l); P(29, 27, 4, 12, d); P(15, 39, 18, 2, d);
    P(17, 28, 6, 1, shade(l, 1.15)); P(26, 29, 3, 1, m);
    for (const [x, y] of [[17, 31], [30, 31], [17, 36], [30, 36]]) P(x, y, 1, 1, shade(l, 1.25));
    P(15, 37, 18, 2, '#4a3018'); P(22, 37, 4, 2, '#d8b030');
    for (let i = 0; i < 4; i++) { P(15, 41 + i * 2, 18, 1, l); P(15, 42 + i * 2, 18, 1, d); }
    disc(P, 12, 24, 5, 4, d); disc(P, 12, 24, 4, 3, mm); disc(P, 36, 24, 5, 4, d); disc(P, 36, 24, 4, 3, mm); disc(P, 11, 23, 2, 1, l); disc(P, 35, 23, 2, 1, l); P(7, 25, 10, 1, d); P(31, 25, 10, 1, d);
    P(12, 22, 1, 1, shade(l, 1.25)); P(36, 22, 1, 1, shade(l, 1.25));
    P(17, 49, 6, 10, m); P(25, 49, 6, 10, m); P(17, 49, 1, 10, l); P(25, 49, 1, 10, l); P(17, 52, 6, 1, d); P(25, 52, 6, 1, d);
    return m;
}

// What each painted portrait shows, read by eye: g = face (m, f, or n for androgynous), hair colour, hair style (0 short, 1 long), beard, eyes, elf ears.
// The paperdoll uses it so the little figure has the same hair, eyes and build as the face next to it.
const PORTRAIT_INFO = {
    fighter_0: { g: 'f', hair: '#7a5232', style: 1, eyes: '#6a86a0' }, fighter_1: { g: 'm', hair: '#1a1410', style: 0, eyes: '#3a2412' },
    fighter_2: { g: 'f', hair: '#a03828', style: 1, eyes: '#3a7a58' }, fighter_3: { g: 'm', hair: '#c8a050', style: 0, eyes: '#4a78b0' },
    fighter_4: { g: 'f', hair: '#14100c', style: 1, eyes: '#4a2a14' }, fighter_5: { g: 'm', hair: '#1a1410', style: 1, beard: '#9a9a9a', eyes: '#3a2412' },
    fighter_6: { g: 'f', hair: '#d8d8dc', style: 1, eyes: '#5a86b8' }, fighter_7: { g: 'm', hair: '#b8a888', style: 1, beard: '#a89870', eyes: '#6a86a0' },
    fighter_8: { g: 'm', hair: '#3a2a20', style: 0, beard: '#3a2a20', eyes: '#4a3420' },
    mage_0: { g: 'f', hair: '#7a5232', style: 1, eyes: '#6a86a0' }, mage_1: { g: 'f', hair: '#101018', style: 1, eyes: '#4a8ad0' },
    mage_2: { g: 'f', hair: '#6a3020', style: 1, eyes: '#3a7a58' }, mage_3: { g: 'm', hair: '#d8b868', style: 0, eyes: '#4a78b0' },
    mage_4: { g: 'f', hair: '#14100c', style: 1, eyes: '#4a2a14' }, mage_5: { g: 'm', hair: '#d8d8d8', style: 1, eyes: '#6a86a0' },
    mage_6: { g: 'f', hair: '#e0e0e4', style: 1, eyes: '#5a8ad0' }, mage_7: { g: 'm', hair: '#a0a0a8', style: 0, eyes: '#8a9098' },
    mage_8: { g: 'f', hair: '#c8c8d0', style: 1, eyes: '#8ab890', elf: true },
    cleric_0: { g: 'f', hair: '#8a6040', style: 1, eyes: '#6a86a0' }, cleric_1: { g: 'm', hair: '#14100c', style: 0, eyes: '#3a2412' },
    cleric_2: { g: 'f', hair: '#a03828', style: 1, eyes: '#5a3a20' }, cleric_3: { g: 'm', hair: '#d8b868', style: 0, eyes: '#4a78b0' },
    cleric_4: { g: 'f', hair: '#14100c', style: 1, eyes: '#3a2412' }, cleric_5: { g: 'm', hair: '#2a1a10', style: 0, eyes: '#3a2412' },
    cleric_6: { g: 'f', hair: '#6a4a30', style: 1, eyes: '#8a9098' }, cleric_7: { g: 'm', hair: '#1a1410', style: 0, eyes: '#6a86a0' },
    rogue_0: { g: 'f', hair: '#7a5232', style: 1, eyes: '#7ab0d0' }, rogue_1: { g: 'm', hair: '#14100c', style: 0, eyes: '#3a2412' },
    rogue_2: { g: 'f', hair: '#7a1828', style: 1, eyes: '#4a2a14' }, rogue_3: { g: 'm', hair: '#d8c070', style: 0, eyes: '#4a78b0' },
    rogue_4: { g: 'f', hair: '#101010', style: 1, eyes: '#3a2412' }, rogue_5: { g: 'm', hair: '#14100c', style: 0, beard: '#14100c', eyes: '#3a2412' },
    rogue_6: { g: 'f', hair: '#e0e0e4', style: 1, eyes: '#8a9098' }, rogue_7: { g: 'f', hair: '#c8ccd0', style: 1, eyes: '#7a9a88' },
    // second set: more races, ages, builds and abilities
    fighter_9: { g: 'f', hair: '#14100c', style: 3, eyes: '#3a2412' }, fighter_10: { g: 'm', hair: '#14100c', style: 4, beard: '#14100c', eyes: '#3a2412' },
    fighter_11: { g: 'f', hair: '#14100c', style: 0, eyes: '#4a2a14' }, fighter_12: { g: 'm', hair: '#b8b8c0', style: 1, beard: '#c8c8cc', eyes: '#6a7a60', patch: true },
    mage_9: { g: 'm', hair: '#14100c', style: 0, beard: '#1a1410', eyes: '#3a2412' }, mage_10: { g: 'f', hair: '#b8b8c0', style: 0, eyes: '#5a4a40' },
    mage_11: { g: 'n', hair: '#14100c', style: 1, eyes: '#3a2412' }, mage_12: { g: 'm', hair: '#14100c', style: 0, beard: '#14100c', eyes: '#3a2412' },
    cleric_8: { g: 'm', hair: '#14100c', style: 0, eyes: '#3a2412' }, cleric_9: { g: 'f', hair: '#e0e0e4', style: 0, eyes: '#4a2a14' },
    cleric_10: { g: 'f', hair: '#14100c', style: 1, eyes: '#4a2a14' }, cleric_11: { g: 'm', hair: '#14100c', style: 0, beard: '#2a2018', eyes: '#3a2412', blind: true },
    rogue_8: { g: 'm', hair: '#14100c', style: 0, eyes: '#3a2412' }, rogue_9: { g: 'n', hair: '#6a5448', style: 4, eyes: '#6a6a50' },
    rogue_10: { g: 'f', hair: '#14100c', style: 1, eyes: '#4a2a14' }, rogue_11: { g: 'm', hair: '#14100c', style: 1, eyes: '#3a2412' },
    fighter_13: { g: 'm', hair: '#14100c', style: 0, eyes: '#3a2412' }, mage_13: { g: 'n', hair: '#14100c', style: 1, eyes: '#3a2412' },
};
function portraitInfo(cls, id) { return id == null ? null : PORTRAIT_INFO[cls + '_' + id] || null; }
// Body A (broad shoulders) or B (narrow shoulders, waist, hips). The player picks; until then it follows the portrait.
function bodyType(cls, look) {
    if (look.body) return look.body;
    const info = portraitInfo(cls, look.portrait);
    return (info ? info.g === 'f' : look.female) ? 'b' : 'a';
}
// Body B: the same garments and armours, shaped on the way out: narrower shoulders, a waist, wider hips.
function femaleShape(src) {
    const out = mk(48, 64), w = 48, sd = pixels(src), od = out.getContext('2d').createImageData(48, 64);
    const prof = (y) => y < 22 ? 1 : y < 28 ? 0.9 : y < 38 ? 0.9 - (y - 28) * 0.008 : y < 44 ? 0.82 + (y - 38) * 0.04 : y < 54 ? 1.06 - (y - 44) * 0.006 : 1;
    for (let y = 0; y < 64; y++) {
        const k = prof(y);
        for (let x = 0; x < w; x++) {
            const sx = Math.round(23.5 + (x - 23.5) / k);
            if (sx < 0 || sx >= w) continue;
            const si = (y * w + sx) * 4, di = (y * w + x) * 4;
            for (let c = 0; c < 4; c++) od.data[di + c] = sd.data[si + c];
        }
    }
    // a little shaping: light on the chest, shadow below it, a cinched waist line
    const px = (x, y, f) => { const i = (y * w + x) * 4; if (od.data[i + 3] > 200) for (let c = 0; c < 3; c++) od.data[i + c] = clamp(od.data[i + c] * f, 0, 255); };
    for (const x0 of [19, 26]) for (let x = x0; x < x0 + 3; x++) { px(x, 30, 1.16); px(x, 33, 0.84); }
    for (let x = 17; x < 31; x++) px(x, 38, 0.88);
    out.getContext('2d').putImageData(od, 0, 0);
    return out;
}

// The skin colour is read from the painted portrait, so the little pixel doll looks vaguely like it
const portraitColorCache = new Map();
function portraitLook(cls, id) {
    const key = cls + '_' + id;
    if (portraitColorCache.has(key)) return portraitColorCache.get(key);
    const im = Assets.get('portraits/' + key);
    if (!im) return null;                                  // not loaded (yet): do not cache, try again later
    const c = mk(48, 64), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0, 48, 64);
    const median = (x0, y0, x1, y1) => {
        const d = g.getImageData(Math.round(x0 * 48), Math.round(y0 * 64), Math.max(1, Math.round((x1 - x0) * 48)), Math.max(1, Math.round((y1 - y0) * 64))).data;
        const ch = [[], [], []];
        for (let i = 0; i < d.length; i += 4) { ch[0].push(d[i]); ch[1].push(d[i + 1]); ch[2].push(d[i + 2]); }
        return ch.map((a) => { a.sort((x, y) => x - y); return a[a.length >> 1]; });
    };
    const near = (rgb, list) => {
        let best = null, bd = 1e9;
        for (const h of list) { const q = hex2rgb(h), dist = Math.hypot(q[0] - rgb[0], q[1] - rgb[1], q[2] - rgb[2]); if (dist < bd) { bd = dist; best = h; } }
        return { best, bd };
    };
    const sk = median(0.40, 0.30, 0.58, 0.40);              // cheeks and nose
    const out = { skin: rgb2hex(sk[0], sk[1], sk[2]) };       // hair stays as chosen for the portrait: hoods and hats hide it
    portraitColorCache.set(key, out);
    return out;
}

function drawHeroFigure(g, h, opts = {}) {
    const look = h.look, cls = h.cls;
    const pl = look.portrait != null ? portraitLook(cls, look.portrait) : null;
    const info = portraitInfo(cls, look.portrait);
    const female = info ? info.g === 'f' : !!look.female;            // the face follows the portrait
    const bodyB = bodyType(cls, look) === 'b';                       // the build is the player's choice
    const sk = (pl && pl.skin) || SKINS[look.skin], skd = shade(sk, 0.82), hair = (info && info.hair) || (pl && pl.hair) || HAIRS[look.hair];
    const eyeCol = (info && info.eyes) || EYECOL[look.eyes];
    const style = info ? info.style : look.style, beardCol = info ? info.beard : (look.beard ? hair : null);
    const eq = h.equip || {};
    const body = eq.body;
    // body layer: legs, arms, garment, hands. For the female body type it is reshaped as a whole, so every armour fits both.
    const layer = mk(48, 64), P0 = painter(layer.getContext('2d'));
    const trousers = body && body.base === 'robe' ? null : CLASSES[cls].trousers;
    if (trousers) { P0(18, 43, 5, 16, trousers); P0(25, 43, 5, 16, trousers); P0(18, 43, 1, 16, shade(trousers, 1.2)); P0(25, 43, 1, 16, shade(trousers, 1.2)); }
    P0(17, 58, 7, 5, '#4a2e18'); P0(24, 58, 7, 5, '#4a2e18'); P0(17, 58, 7, 1, '#6a4426'); P0(24, 58, 7, 1, '#6a4426');
    P0(11, 36, 5, 8, sk); P0(32, 36, 5, 8, sk); P0(11, 36, 1, 8, skd);
    P0(22, 22, 4, 4, skd);
    const handCol = drawBody(P0, body ? body.base : null, body ? body.tier : 1, cls);
    const hands = handCol || sk;
    P0(11, 40, 5, 5, hands); P0(32, 40, 5, 5, hands);
    if (handCol) { P0(11, 40, 5, 1, shade(hands, 1.3)); P0(32, 40, 5, 1, shade(hands, 1.3)); }
    g.drawImage(bodyB ? femaleShape(layer) : layer, 0, 0);
    const P = painter(g);
    // head (a softer jaw for the female type)
    if (female) { P(18, 10, 12, 11, sk); P(19, 9, 10, 1, sk); P(19, 21, 10, 2, sk); P(20, 23, 8, 1, sk); P(17, 14, 1, 5, sk); P(30, 14, 1, 5, sk); P(18, 12, 1, 8, skd); P(29, 12, 1, 8, skd); }
    else { P(18, 10, 12, 13, sk); P(19, 9, 10, 1, sk); P(19, 23, 10, 1, sk); P(17, 14, 1, 5, sk); P(30, 14, 1, 5, sk); P(18, 12, 1, 8, skd); P(29, 12, 1, 8, skd); }
    if (info && info.elf) { P(16, 15, 2, 3, sk); P(15, 14, 1, 2, sk); P(30, 15, 2, 3, sk); P(32, 14, 1, 2, sk); }
    P(20, 15, 3, 2, '#ffffff'); P(26, 15, 3, 2, '#ffffff'); P(21, 15, 2, 2, eyeCol); P(27, 15, 2, 2, eyeCol);
    P(20, 14, 3, 1, shade(hair, 0.75)); P(26, 14, 3, 1, shade(hair, 0.75));
    if (female) { P(20, 14, 1, 1, '#1a1010'); P(28, 14, 1, 1, '#1a1010'); P(23, 20, 3, 1, '#b4505c'); P(24, 17, 1, 2, skd); }
    else { P(24, 17, 1, 3, skd); P(22, 21, 5, 1, shade(sk, 0.65)); }
    // hair
    if (style === 0) { P(17, 7, 14, 4, hair); P(16, 9, 3, 6, hair); P(30, 9, 3, 6, hair); P(18, 10, 12, 1, hair); }
    else if (style === 1) { P(17, 7, 14, 4, hair); P(15, 9, 4, 20, hair); P(30, 9, 4, 20, hair); P(18, 10, 12, 1, hair); if (female) { P(19, 9, 5, 2, hair); P(25, 9, 5, 2, hair); } }
    else if (style === 2) { P(17, 10, 2, 5, hair); P(30, 10, 2, 5, hair); }
    else if (style === 3) { P(22, 3, 5, 8, hair); P(17, 9, 3, 3, hair); P(29, 9, 3, 3, hair); P(18, 9, 12, 1, hair); }
    else { P(19, 9, 10, 1, shade(sk, 1.12)); }                      // shaved head
    if (info && info.patch) { P(19, 13, 12, 1, '#14100c'); P(20, 14, 4, 4, '#14100c'); }
    if (info && info.blind) { P(18, 14, 12, 3, '#ece8e0'); P(18, 16, 12, 1, '#b8b4ac'); }
    if (beardCol) { P(18, 19, 12, 5, beardCol); P(21, 19, 6, 1, skd); P(20, 22, 8, 3, beardCol); P(23, 20, 2, 1, '#6a2a2a'); }
    // helmet
    if (eq.head) drawHeadgear(P, eq.head.base, eq.head.tier);
    // rings, shield, weapon
    if (eq.hand2) drawShield(P, eq.hand2.base, eq.hand2.tier);
    if (eq.hand1 && !opts.noWeapon) drawWeapon(P, eq.hand1.base, eq.hand1.tier, sk);
    const ring = (it, x, y) => {                 // a gold band on a finger with a glowing stone
        if (!it) return;
        const c = RINGS[it.base].color;
        P(x - 1, y - 1, 5, 5, c + '44'); P(x, y + 2, 3, 1, '#a07818'); P(x, y + 1, 3, 1, '#f0d060');
        P(x + 1, y - 1, 2, 2, c); P(x + 1, y - 1, 1, 1, '#ffffff'); P(x + 3, y - 2, 1, 1, '#ffffff');
    };
    ring(eq.ring1, 12, 42); ring(eq.ring2, 33, 42);
}

const heroCache = new Map();
function heroSig(h) {
    return [h.cls, JSON.stringify(h.look), (h.look.portrait != null && portraitColorCache.has(h.cls + '_' + h.look.portrait) ? 'pc' : ''), SLOTS.map((s) => ((h.equip || {})[s] ? itemKey(h.equip[s]) : '-')).join('|')].join('#');
}
function heroCanvas(h) {
    const sig = heroSig(h);
    let c = heroCache.get(sig);
    if (!c) {
        c = mk(48, 64);
        drawHeroFigure(c.getContext('2d'), h);
        outline(c);
        if (heroCache.size > 200) heroCache.clear();
        heroCache.set(sig, c);
    }
    return c;
}
// bust for the party cards
function drawPortrait(cv, h) {
    const g = cv.getContext('2d');
    const pim = h.look && h.look.portrait != null ? Assets.get(`portraits/${h.cls}_${h.look.portrait}`) : null;
    if (pim) {                              // painted bust: the square at the top of the picture
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        g.clearRect(0, 0, cv.width, cv.height);
        g.drawImage(pim, 0, 6, pim.naturalWidth, pim.naturalWidth, 0, 0, cv.width, cv.height);
        return;
    }
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, cv.width, cv.height);
    const bg = { fighter: '#3a2a2a', cleric: '#2e3a4a', mage: '#2a2a4a', rogue: '#2a3a2e' }[h.cls];
    g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height);
    const grad = g.createLinearGradient(0, 0, 0, cv.height);
    grad.addColorStop(0, 'rgba(255,255,255,0.12)'); grad.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = grad; g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(heroCanvas(h), 6, 0, 36, 36, 0, 0, cv.width, cv.height);
}

// =====================================================================
//  Item icons (cropped from the same drawing code)
// =====================================================================
const iconCache = new Map();
function cropToBox(src, size) {
    const id = pixels(src), w = src.width, h = src.height;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (id.data[(y * w + x) * 4 + 3] > 20) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const out = mk(size, size), g = out.getContext('2d');
    g.imageSmoothingEnabled = false;
    if (x1 < 0) return out;
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, sc = Math.min((size - 2) / bw, (size - 2) / bh, 4);
    const dw = Math.max(1, Math.round(bw * sc)), dh = Math.max(1, Math.round(bh * sc));
    g.drawImage(src, x0, y0, bw, bh, Math.floor((size - dw) / 2), Math.floor((size - dh) / 2), dw, dh);
    return out;
}
const USE_PAINTED_ITEMS = false;
const TIER_TINT = [null, ['#a8703c', 0.5], ['#c0c6d0', 0.18], ['#f2f6ff', 0.0], ['#e0e8ff', 0.22], ['#70d8f8', 0.5], ['#8a60d0', 0.55]];
function paintedIcon(it, size) {
    const pk = it.kind === 'potion' ? 'potion_' + it.base : it.kind === 'ring' ? 'ring_' + it.base : it.kind === 'key' ? 'key_level' : it.kind + '_' + it.base;
    const im = Assets.get('icons/' + pk);
    if (!im) return null;
    const c = mk(size, size), g = c.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    const s = Math.min((size - 2) / im.naturalWidth, (size - 2) / im.naturalHeight);
    const w = Math.round(im.naturalWidth * s), h = Math.round(im.naturalHeight * s);
    g.drawImage(im, Math.floor((size - w) / 2), Math.floor((size - h) / 2), w, h);
    if ((it.kind === 'weapon' || it.kind === 'armor') && TIER_TINT[it.tier] && TIER_TINT[it.tier][1] > 0) {   // material colour
        const [tc, amt] = TIER_TINT[it.tier], t = hex2rgb(tc);
        const id = g.getImageData(0, 0, size, size), d = id.data;
        for (let i = 0; i < d.length; i += 4) {
            if (!d[i + 3]) continue;
            const lum = (d[i] + d[i + 1] + d[i + 2]) / 3 / 128;
            d[i] = d[i] * (1 - amt) + Math.min(255, t[0] * lum) * amt;
            d[i + 1] = d[i + 1] * (1 - amt) + Math.min(255, t[1] * lum) * amt;
            d[i + 2] = d[i + 2] * (1 - amt) + Math.min(255, t[2] * lum) * amt;
        }
        g.putImageData(id, 0, 0);
    }
    return c;
}
function itemIcon(it, size = 32) {
    const key = itemKey(it) + size;
    let c = iconCache.get(key);
    if (c) return c;
    c = USE_PAINTED_ITEMS ? paintedIcon(it, size) : null;      // the painted item pictures were not good enough; the pixel icons are used
    if (c) { iconCache.set(key, c); return c; }
    const raw = mk(48, 64), g = raw.getContext('2d'), P = painter(g);
    if (it.kind === 'weapon') drawWeapon(P, it.base, it.tier);
    else if (it.kind === 'armor') {
        const A = ARMORS[it.base];
        if (A.slot === 'head' && it.base === 'helm') {            // a front-on helmet with a face opening (the doll version is half hidden by the head)
            const [d, m, l] = metalOf(it.tier);
            disc(P, 24, 26, 14, 13, d); disc(P, 24, 26, 13, 12, m);
            P(10, 28, 28, 3, d); P(10, 28, 28, 1, l); P(14, 15, 8, 2, l); P(12, 18, 2, 7, l); P(33, 20, 3, 8, shade(d, 0.8));
            g.clearRect(18, 31, 12, 12);
            P(23, 28, 2, 14, m); P(23, 28, 1, 14, l);
            P(10, 31, 8, 11, m); P(10, 31, 1, 11, l); P(10, 41, 8, 1, d); P(30, 31, 8, 11, shade(m, 0.85)); P(37, 31, 1, 11, d); P(30, 41, 8, 1, d);
            P(11, 34, 1, 1, shade(l, 1.2)); P(36, 34, 1, 1, shade(l, 1.2)); P(23, 15, 2, 4, '#c03030');
        } else if (A.slot === 'head') drawHeadgear(P, it.base, it.tier);
        else if (A.slot === 'hand2') drawShield(P, it.base, it.tier);
        else { drawBody(P, it.base, it.tier, 'fighter'); g.clearRect(0, 44, 48, 20); if (it.base === 'robe') drawBody(P, it.base, it.tier, 'fighter'); }
    } else if (it.kind === 'ring') {
        const col = RINGS[it.base].color;
        disc(P, 24, 38, 10, 10, '#e8c850');
        g.globalCompositeOperation = 'destination-out';
        disc(P, 24, 38, 6, 6, '#000000');
        g.globalCompositeOperation = 'source-over';
        P(14, 40, 3, 6, '#a08020'); P(31, 36, 3, 8, '#a08020');
        P(20, 24, 8, 7, col); P(22, 25, 3, 2, '#ffffff'); P(20, 30, 8, 1, shade(col, 0.6));
    } else if (it.kind === 'potion') {
        const col = POTIONS[it.base].color;
        P(21, 18, 6, 5, '#b89868'); P(21, 14, 6, 4, '#6a4a2a'); P(22, 14, 2, 4, '#8a6a3a'); P(19, 23, 10, 3, '#dce8f0'); P(19, 23, 10, 1, '#ffffff');
        disc(P, 24, 35, 9, 10, '#dce8f0'); disc(P, 24, 37, 7, 8, col); disc(P, 24, 41, 6, 4, shade(col, 0.75));
        P(19, 32, 5, 3, shade(col, 1.7)); P(22, 28, 4, 2, shade(col, 1.25)); P(28, 36, 1, 4, shade(col, 1.5)); P(26, 33, 1, 1, '#ffffff'); P(21, 40, 1, 1, '#ffffff88');
    } else if (it.kind === 'scroll') {
        P(11, 22, 26, 22, '#e8dcb0'); P(11, 22, 26, 2, '#fff4cc'); P(11, 42, 26, 2, '#b8a870');
        P(8, 20, 5, 26, '#c8b480'); P(35, 20, 5, 26, '#c8b480'); P(8, 20, 5, 2, '#f0e4b8'); P(35, 20, 5, 2, '#f0e4b8'); P(8, 44, 5, 2, '#8a7840'); P(35, 44, 5, 2, '#8a7840');
        for (const y of [27, 31, 35]) P(16, y, 16, 1, '#8a6a30');
        P(22, 26, 4, 10, '#e03030'); P(20, 29, 8, 4, '#e03030'); P(23, 28, 2, 6, '#ffd860');       // a red cross-like sigil
    } else if (it.kind === 'key') {
        P(14, 24, 10, 10, '#e8c040'); P(17, 27, 4, 4, '#00000000'); g.clearRect(17, 27, 4, 4);
        P(24, 28, 18, 3, '#e8c040'); P(36, 31, 3, 5, '#e8c040'); P(41, 31, 3, 4, '#e8c040');
    }
    let src = raw;
    if (it.kind === 'weapon') {            // lay weapons on the diagonal so they fill the icon
        src = mk(90, 90);
        const sg = src.getContext('2d');
        sg.translate(45, 45); sg.rotate(Math.PI / 4); sg.translate(-24, -32);
        sg.drawImage(raw, 0, 0);
    }
    c = outline(cropToBox(src, size), '#1a1020');
    iconCache.set(key, c);
    return c;
}

// =====================================================================
//  Monsters (48x64)
// =====================================================================
function humanoid(P, g, a, boss) {
    const small = a.small, sc = small ? 0.78 : 1;
    const X = (x) => 24 + (x - 24) * sc, Y = (y) => 63 - (63 - y) * sc, W = (w) => w * sc;
    const R = (x, y, w, h, c) => P(X(x), Y(y), W(w), Math.max(1, h * sc), c);
    const skull = a.skull, skin = skull ? a.bone : a.skin, skd = shade(skin, 0.75), cloth = a.cloth, cd = shade(cloth, 0.7);
    // legs
    if (a.golem) { R(15, 44, 8, 17, skin); R(25, 44, 8, 17, skin); R(14, 58, 10, 5, skd); R(24, 58, 10, 5, skd); }
    else { R(17, 44, 6, 16, skull ? skin : cd); R(25, 44, 6, 16, skull ? skin : cd); R(16, 58, 8, 5, skull ? skin : '#3a2a1a'); R(24, 58, 8, 5, skull ? skin : '#3a2a1a'); }
    if (skull) { R(18, 50, 4, 1, skd); R(26, 50, 4, 1, skd); }
    if (a.wings) { for (let i = 0; i < 14; i++) { R(2 - i * 0 + (i % 3), 14 + i * 2, 12 - i * 0.5, 3, shade(cloth, 1 + (i % 2) * 0.2)); R(34 - (i % 3), 14 + i * 2, 12 - i * 0.5, 3, shade(cloth, 1 + (i % 2) * 0.2)); } }
    // torso
    if (skull) {
        R(17, 26, 14, 18, cloth); R(18, 28, 12, 2, skin); R(18, 32, 12, 2, skin); R(18, 36, 12, 2, skin); R(23, 26, 2, 16, skin); R(16, 42, 16, 3, skd);
    } else if (a.golem) {
        R(10, 24, 28, 22, skin); R(10, 24, 28, 3, shade(skin, 1.2)); R(12, 30, 24, 1, skd); R(22, 24, 1, 22, skd); R(16, 38, 16, 3, a.cloth); R(10, 44, 28, 2, skd);
    } else {
        R(15, 26, 18, 18, cloth); R(15, 26, 18, 2, shade(cloth, 1.25)); R(15, 40, 18, 3, cd); R(23, 28, 2, 12, cd);
        if (a.rot) { R(15, 36, 4, 8, skin); R(27, 30, 5, 3, skd); }
    }
    // arms and hands
    const armc = a.golem ? skin : skull ? skin : skin;
    const aw = a.golem ? 8 : 5;
    R(a.golem ? 4 : 10, 27, aw, 16, a.golem ? skin : (a.small ? skin : cloth)); R(a.golem ? 36 : 33, 27, aw, 16, a.golem ? skin : (a.small ? skin : cloth));
    R(a.golem ? 4 : 10, 41, aw, 6, armc); R(a.golem ? 36 : 33, 41, aw, 6, armc);
    // head
    const hy = 8;
    R(16, hy, 16, 17, skin); R(15, hy + 3, 18, 11, skin);
    R(16, hy, 16, 2, shade(skin, 1.2));
    if (a.ears === 'pointy') { R(10, hy + 5, 6, 3, skin); R(8, hy + 4, 3, 2, skin); R(32, hy + 5, 6, 3, skin); R(37, hy + 4, 3, 2, skin); }
    if (a.ears === 'big') { R(7, hy + 3, 9, 6, skin); R(7, hy + 3, 9, 1, shade(skin, 1.2)); R(32, hy + 3, 9, 6, skin); R(32, hy + 3, 9, 1, shade(skin, 1.2)); R(9, hy + 5, 5, 3, skd); R(34, hy + 5, 5, 3, skd); }
    if (skull) {
        R(18, hy + 6, 5, 5, '#0a0408'); R(26, hy + 6, 5, 5, '#0a0408'); R(20, hy + 7, 2, 2, a.eye); R(28, hy + 7, 2, 2, a.eye);
        R(23, hy + 11, 3, 3, '#0a0408'); for (let i = 0; i < 4; i++) R(19 + i * 3, hy + 15, 2, 3, '#f0ecd8'); R(18, hy + 15, 13, 1, skd);
    } else {
        R(18, hy + 6, 5, 4, '#ffffff'); R(26, hy + 6, 5, 4, '#ffffff'); R(20, hy + 7, 3, 3, a.eye); R(28, hy + 7, 3, 3, a.eye); R(21, hy + 8, 1, 1, '#000'); R(29, hy + 8, 1, 1, '#000');
        R(17, hy + 4, 7, 2, skd); R(25, hy + 4, 7, 2, skd);
        if (a.open) { R(20, hy + 13, 9, 4, '#2a0a0a'); R(21, hy + 13, 2, 2, '#e8e8c8'); R(26, hy + 13, 2, 2, '#e8e8c8'); }
        else { R(19, hy + 13, 11, 2, '#2a0a0a'); R(20, hy + 12, 2, 2, '#f0ecd8'); R(27, hy + 12, 2, 2, '#f0ecd8'); }
        R(23, hy + 9, 3, 3, skd);
    }
    if (a.beard) { R(17, hy + 12, 14, 9, a.beard); R(22, hy + 11, 5, 3, shade(a.beard, 0.7)); }
    if (a.helm) { R(15, hy - 2, 18, 8, a.helm); R(15, hy - 3, 18, 2, shade(a.helm, 1.3)); R(23, hy + 4, 3, 8, shade(a.helm, 0.8)); R(15, hy + 4, 18, 2, shade(a.helm, 0.7)); }
    if (a.cap) { R(8, hy - 6, 32, 9, a.cap); R(12, hy - 10, 24, 6, a.cap); R(10, hy - 6, 28, 2, shade(a.cap, 1.3)); R(16, hy - 4, 3, 3, '#f4ecc8'); R(30, hy - 3, 4, 3, '#f4ecc8'); R(22, hy - 8, 3, 3, '#f4ecc8'); }
    if (a.horns) { R(11, hy - 6, 3, 8, a.horns); R(9, hy - 10, 3, 5, a.horns); R(34, hy - 6, 3, 8, a.horns); R(36, hy - 10, 3, 5, a.horns); R(14, hy - 2, 3, 3, a.horns); R(31, hy - 2, 3, 3, a.horns); }
    if (a.crown) { R(16, hy - 5, 16, 4, '#e8c040'); for (const x of [16, 21, 26, 30]) R(x, hy - 8, 3, 4, '#e8c040'); R(23, hy - 4, 2, 2, '#e03030'); }
    if (boss) { R(8, 25, 9, 6, '#7a7a88'); R(31, 25, 9, 6, '#7a7a88'); R(8, 25, 9, 1, '#c0c0d0'); R(31, 25, 9, 1, '#c0c0d0'); R(9, 21, 2, 4, '#c0c0d0'); R(37, 21, 2, 4, '#c0c0d0'); }
    // weapon in the left hand (screen left)
    const w = a.weapon;
    if (w === 'club') { R(2, 22, 6, 26, '#6a4426'); R(1, 18, 8, 8, '#7a5230'); R(3, 17, 2, 2, '#c8c8c8'); R(6, 20, 2, 2, '#c8c8c8'); }
    if (w === 'sword') { R(5, 10, 4, 34, '#c8d0d8'); R(5, 10, 1, 34, '#fff'); R(1, 43, 12, 3, '#8a7030'); R(6, 46, 3, 6, '#4a2c18'); }
    if (w === 'axe') { R(5, 16, 3, 40, '#5a3a20'); R(-1 + 0, 14, 12, 14, '#a8b0b8'); R(0, 14, 5, 14, '#d8e0e8'); R(0, 26, 12, 2, '#6a7078'); }
    if (w === 'staff') { R(5, 6, 3, 56, '#5a3a20'); disc(P, 6, 6, 5, 5, '#40d878'); disc(P, 6, 5, 2, 2, '#ffffff'); }
}

function beast(P, a, boss) {
    const fur = a.fur, fd = shade(fur, 0.7), fl = shade(fur, 1.25), belly = a.belly;
    const big = a.big ? 1 : 0;
    if (a.tail) { line(P, 34, 50, 44, 44, shade(fur, 0.85), 2); line(P, 44, 44, 45, 36, shade(fur, 0.85), 2); }
    // body
    disc(P, 24, 44, a.upright ? 11 : 15 + big * 2, a.upright ? 15 : 12 + big * 2, fur);
    disc(P, 24, 48, 8, 9, belly);
    // legs
    P(11 - big, 50, 7 + big, 12, fur); P(30, 50, 7 + big, 12, fur);
    P(10 - big, 59, 9 + big, 4, fd); P(29, 59, 9 + big, 4, fd);
    P(11, 61, 2, 2, '#e8e8d0'); P(15, 61, 2, 2, '#e8e8d0'); P(31, 61, 2, 2, '#e8e8d0'); P(35, 61, 2, 2, '#e8e8d0');
    // head
    const hy = 14 - (a.upright ? 2 : 0);
    disc(P, 24, hy + 12, 11 + big, 10 + big, fur);
    disc(P, 24, hy + 8, 9, 5, fl);
    if (a.ears === 'round') { disc(P, 13, hy + 3, 4, 4, fur); disc(P, 13, hy + 3, 2, 2, '#c08080'); disc(P, 35, hy + 3, 4, 4, fur); disc(P, 35, hy + 3, 2, 2, '#c08080'); }
    else { P(12, hy - 4, 5, 10, fur); P(13, hy - 2, 2, 6, '#c08080'); P(31, hy - 4, 5, 10, fur); P(33, hy - 2, 2, 6, '#c08080'); P(13, hy - 6, 3, 3, fur); P(32, hy - 6, 3, 3, fur); }
    // snout
    const sl = a.snout === 'long' ? 8 : 5;
    P(19, hy + 14, 10, sl, belly); P(18, hy + 14, 12, 3, belly); P(21, hy + 13, 6, 3, '#1a1014'); P(22, hy + 13, 2, 1, '#8a6a70');
    P(22, hy + 17, 4, 1, '#1a1014');
    if (a.fangs) { P(19, hy + 16, 2, 4, '#f4f0e0'); P(27, hy + 16, 2, 4, '#f4f0e0'); }
    P(17, hy + 7, 5, 4, '#1a1014'); P(26, hy + 7, 5, 4, '#1a1014'); P(18, hy + 8, 3, 2, a.eye); P(27, hy + 8, 3, 2, a.eye);
    if (boss) { P(14, hy - 2, 20, 3, '#e8c040'); }
}

function spider(P, a, boss) {
    const lc = a.legs;
    const legs = a.many ? 5 : 4;
    for (let i = 0; i < legs; i++) {
        const y = 28 + i * (a.many ? 5 : 6);
        for (const sd of [-1, 1]) {
            const x0 = 24 + sd * 8, kx = 24 + sd * (18 + (i % 2) * 2), ky = y - 14 + i, x2 = 24 + sd * (23 + i * 0.5), y2 = 58 - (a.many ? 0 : i * 1);
            line(P, x0, y, kx, ky, lc, 2); line(P, kx, ky, x2, y2, lc, 2);
        }
    }
    disc(P, 24, 42, 12, 11, a.body); disc(P, 24, 40, 8, 6, shade(a.body, 1.2));
    P(21, 36, 6, 2, a.mark); P(22, 39, 4, 2, a.mark); P(23, 42, 2, 6, a.mark); P(20, 44, 8, 2, a.mark);
    disc(P, 24, 24, 8, 7, shade(a.body, 0.9));
    for (const [x, y, s] of [[19, 20, 3], [26, 20, 3], [22, 17, 2], [25, 17, 2], [17, 23, 2], [29, 23, 2]]) { P(x, y, s, s, a.eye); P(x, y, 1, 1, '#ffffff'); }
    P(20, 28, 2, 6, '#e8e0c0'); P(26, 28, 2, 6, '#e8e0c0'); P(19, 27, 3, 2, '#3a2020'); P(26, 27, 3, 2, '#3a2020');
    if (boss) { P(18, 12, 12, 3, '#e8c040'); for (const x of [18, 23, 28]) P(x, 10, 2, 3, '#e8c040'); }
}

function blob(P, a, boss) {
    const base = a.col, hi = a.hi;
    for (let y = 0; y < 38; y++) {
        const t = y / 37, hw = Math.round(22 * Math.sqrt(Math.max(0, 1 - Math.pow(1 - t, 2.2))) * (0.78 + 0.22 * t));
        P(24 - hw, 25 + y, hw * 2, 1, y < 3 ? shade(base, 1.2) : y > 32 ? shade(base, 0.7) : base);
    }
    disc(P, 15, 34, 4, 3, hi); P(12, 32, 2, 2, '#ffffff');
    for (const [x, y] of [[32, 44], [18, 52], [28, 54], [38, 50]]) { P(x, y, 3, 3, shade(base, 1.25)); }
    P(9, 62, 4, 1, shade(base, 0.6)); P(34, 62, 5, 1, shade(base, 0.6));
    P(15, 38, 8, 8, '#ffffff'); P(27, 38, 8, 8, '#ffffff'); P(18, 40, 5, 6, '#101010'); P(29, 40, 5, 6, '#101010'); P(19, 41, 2, 2, '#ffffff'); P(30, 41, 2, 2, '#ffffff');
    P(19, 51, 12, 3, '#10201a'); P(21, 51, 2, 2, '#ffffff'); P(27, 51, 2, 2, '#ffffff');
    if (a.crown) { P(14, 21, 22, 6, '#e8c040'); for (const x of [14, 20, 26, 32]) P(x, 17, 4, 5, '#e8c040'); P(23, 22, 4, 3, '#e03030'); }
}

function ghost(P, g, a, boss) {
    g.globalAlpha = 0.88;
    for (let y = 0; y < 54; y++) {
        const t = y / 53, hw = y < 16 ? Math.round(10 * Math.sqrt(y / 16 + 0.1) + 2) : Math.round(12 + t * 10);
        const wob = y > 44 ? Math.round(Math.sin(y * 1.5 + 1) * 2 + (y - 44) * 0.3) : 0;
        P(24 - hw + wob, 6 + y, hw * 2, 1, y < 16 ? a.col : mix(a.col, a.dark, (y - 16) / 40));
    }
    for (let i = 0; i < 7; i++) { const x = 4 + i * 6; P(x, 54 + (i % 2) * 4, 5, 4 + (i % 3) * 2, mix(a.col, a.dark, 0.7)); }
    g.globalAlpha = 1;
    disc(P, 24, 20, 8, 9, '#0a0610'); P(18, 18, 4, 4, a.eye); P(27, 18, 4, 4, a.eye); P(19, 19, 2, 2, '#fff'); P(28, 19, 2, 2, '#fff');
    P(21, 26, 7, 3, '#0a0610');
    P(3, 28, 7, 20, mix(a.col, a.dark, 0.4)); P(38, 28, 7, 20, mix(a.col, a.dark, 0.4)); for (const x of [3, 5, 8]) P(x, 48, 1, 5, a.col); for (const x of [38, 41, 43]) P(x, 48, 1, 5, a.col);
    if (boss) { P(16, 4, 16, 4, '#e8c040'); }
}

function eyeball(P, a, boss) {
    for (const [x, y] of [[9, 12], [38, 14], [24, 6], [14, 6], [34, 6]]) { line(P, 24, 30, x, y + 3, a.col, 2); disc(P, x, y, 3, 3, '#f0f0e8'); P(x - 1, y - 1, 3, 3, a.iris); P(x, y, 1, 1, '#000'); }
    disc(P, 24, 38, 18, 18, a.col); disc(P, 24, 33, 14, 8, shade(a.col, 1.2));
    disc(P, 24, 36, 12, 12, '#f4f0e0'); disc(P, 24, 36, 8, 8, a.iris); disc(P, 24, 36, 4, 4, '#0a0a0a'); P(21, 32, 3, 3, '#ffffff');
    P(10, 49, 28, 6, '#200808'); for (let i = 0; i < 6; i++) { P(12 + i * 5, 49, 3, 5, '#f4f0e0'); }
}

const spriteCache = new Map();
function enemyCanvas(typeId) {
    let c = spriteCache.get(typeId);
    if (c) return c;
    const def = ENEMIES[typeId], a = def.art;
    c = mk(48, 64);
    const g = c.getContext('2d'), P = painter(g);
    switch (def.arch) {
        case 'humanoid': humanoid(P, g, a, def.boss); break;
        case 'beast': beast(P, a, def.boss); break;
        case 'spider': spider(P, a, def.boss); break;
        case 'blob': blob(P, a, def.boss); break;
        case 'ghost': ghost(P, g, a, def.boss); break;
        case 'eye': eyeball(P, a, def.boss); break;
    }
    outline(c);
    spriteCache.set(typeId, c);
    return c;
}
const spriteData = new Map();
// painted picture -> sprite data for the raycaster, scaled so its longest side is maxd pixels
function paintedSprite(key, maxd) {
    const im = Assets.get(key);
    if (!im) return null;
    const sc = Math.min(1, maxd / Math.max(im.naturalWidth, im.naturalHeight));
    const w = Math.max(1, Math.round(im.naturalWidth * sc)), h = Math.max(1, Math.round(im.naturalHeight * sc));
    const c = mk(w, h), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, 0, 0, w, h);
    const id = pixels(c);
    return { w, h, data: new Uint32Array(id.data.buffer.slice(0)), canvas: c, painted: true };
}
function enemySprite(typeId) {
    let s = spriteData.get(typeId);
    if (!s) {
        s = paintedSprite('monsters/' + typeId, 300);
        if (!s) {
            const c = enemyCanvas(typeId), id = pixels(c);
            s = { w: c.width, h: c.height, data: new Uint32Array(id.data.buffer.slice(0)), canvas: c };
        }
        spriteData.set(typeId, s);
    }
    return s;
}

// treasure chest sprites (48x40, drawn into a 48x64 so they share the sprite code)
let chestSprites = null;
function chestSprite(open) {
    if (!chestSprites) {
        const pc = paintedSprite('icons/chest_closed', 200), po = paintedSprite('icons/chest_open', 200);
        if (pc && po) { chestSprites = [pc, po]; return chestSprites[open ? 1 : 0]; }
        chestSprites = [false, true].map((o) => {
            const c = mk(48, 64), g = c.getContext('2d'), P = painter(g);
            P(6, 44, 36, 18, '#7a4a22'); P(6, 44, 36, 3, '#9a6430'); P(6, 52, 36, 2, '#5a3416');
            for (let x = 6; x < 42; x += 6) P(x, 47, 1, 15, '#5a3416');
            P(6, 44, 3, 18, '#4a4a56'); P(39, 44, 3, 18, '#4a4a56'); P(6, 56, 36, 3, '#4a4a56');
            if (!o) {
                P(6, 34, 36, 10, '#8a5428'); P(6, 34, 36, 2, '#aa7038'); P(6, 34, 3, 10, '#4a4a56'); P(39, 34, 3, 10, '#4a4a56');
                P(21, 40, 6, 7, '#e8c040'); P(23, 42, 2, 3, '#4a3010');
            } else {
                P(6, 22, 36, 8, '#6a4020'); P(6, 22, 3, 8, '#4a4a56'); P(39, 22, 3, 8, '#4a4a56'); P(8, 30, 32, 14, '#1a1008');
                P(10, 36, 28, 8, '#f0c830'); P(14, 33, 6, 5, '#ffe060'); P(26, 32, 8, 6, '#ffe060'); P(20, 38, 4, 4, '#a0e0ff');
            }
            outline(c);
            const id = pixels(c);
            return { w: 48, h: 64, data: new Uint32Array(id.data.buffer.slice(0)), canvas: c };
        });
    }
    return chestSprites[open ? 1 : 0];
}

// =====================================================================
//  Interface art: rocky background and the compass dome
// =====================================================================
function rockBackground() {
    const c = mk(128, 128), g = c.getContext('2d'), r = mulberry32(7);
    g.fillStyle = '#1c2034'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 70; i++) {
        const x = ri(r, 0, 127), y = ri(r, 0, 127), len = ri(r, 14, 40);
        g.strokeStyle = pick(r, ['#2a3050', '#161a2a', '#323a62', '#242a44']);
        g.lineWidth = ri(r, 1, 3);
        for (const dx of [-128, 0, 128]) {
            g.beginPath(); g.moveTo(x + dx, y); g.bezierCurveTo(x + dx + len * 0.3, y + 10, x + dx - len * 0.2, y + 22, x + dx + len * 0.2, y + len); g.stroke();
        }
    }
    return c.toDataURL();
}
function drawCompass(cv, dir) {
    const g = cv.getContext('2d'), w = cv.width, h = cv.height;
    g.clearRect(0, 0, w, h);
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#d8dae8'); grad.addColorStop(0.5, '#5a5e78'); grad.addColorStop(1, '#2a2c3c');
    g.fillStyle = grad;
    g.beginPath(); g.moveTo(4, h - 6); g.arc(w / 2, h - 6, w / 2 - 4, Math.PI, 0); g.closePath(); g.fill();
    g.strokeStyle = '#c8a030'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#e8c040'; g.font = `bold ${Math.round(h * 0.55)}px "Times New Roman", serif`; g.textAlign = 'center';
    g.fillText('NESW'[dir], w / 2, h * 0.62);
    g.fillStyle = '#e8c040';
    g.beginPath(); g.moveTo(w / 2, h * 0.7); g.lineTo(w / 2 - 6, h * 0.86); g.lineTo(w / 2 + 6, h * 0.86); g.closePath(); g.fill();
    g.fillStyle = '#8a8ca8'; g.fillRect(w / 2 - 8, h - 10, 16, 8);
}
