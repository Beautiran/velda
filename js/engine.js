'use strict';
// Velda - software raycaster. Draws the first-person corridor view into a small canvas.

const QUALITY = [[1280, 800], [960, 600], [640, 400], [480, 300], [400, 250], [320, 200]];   // picture sizes, best first
const FOV = 0.72, NEAR = 2.6;                            // closer than NEAR the 256 px textures are used
const TOP_PX = 320;                                      // a wall drawn taller than this gets the 512 px ones, if loaded
// a stable pseudo-random number for a map cell: picks which texture variant it gets and whether it is mirrored
const cellHash = (x, y) => { let h = (Math.imul(x + 1, 73856093) ^ Math.imul(y + 7, 19349663)) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; return (h ^ (h >>> 15)) >>> 0; };

class View {
    constructor(canvas) {
        this.cv = canvas;
        this.g = canvas.getContext('2d');
        // `cap` is the best size this device has proved it can keep up with (0 = no limit)
        this.cap = Math.min(QUALITY.length - 1, parseInt(localStorage.getItem('velda_quality2'), 10) || 0);
        this.level = -1;
        this.fit();
        this.fxText = [];       // floating damage numbers
        this.flash = null;      // {color, t}
        this.fx = [];           // spell effects: {id, t, dur, targets}
        this.frames = 0; this.acc = 0;
    }
    setSize(w, h) {
        this.W = w; this.H = h;
        this.cv.width = w; this.cv.height = h;
        this.img = this.g.createImageData(w, h);
        this.buf = new Uint32Array(this.img.data.buffer);
        this.z = new Float32Array(w);
    }
    // the picture follows the size it is shown at (full screen on a big monitor gets a big one)
    fit() {
        const coarse = window.matchMedia('(pointer: coarse)').matches;
        const shown = (this.cv.clientWidth || 0) * (window.devicePixelRatio || 1);
        let want = QUALITY.findIndex((q) => q[0] === (gfxLight() ? 400 : 480));
        if (!gfxLight() && !coarse) while (want > 0 && QUALITY[want - 1][0] <= shown * 1.1) want--;
        const level = Math.max(want, this.cap);
        if (level === this.level) return;
        this.level = level;
        this.setSize(QUALITY[level][0], QUALITY[level][1]);
        this.acc = 0; this.frames = 0;
    }
    // a device that cannot keep up drops to a smaller picture (and remembers it)
    watch(dt) {
        if (dt <= 0 || dt > 0.25) return;
        this.acc += dt; this.frames++;
        if (this.frames % 30 === 0) this.fit();
        if (this.frames >= 90) {
            const avg = this.acc / this.frames;
            if (avg > 0.034 && this.level < QUALITY.length - 1) {
                this.cap = this.level + 1;
                localStorage.setItem('velda_quality2', String(this.cap));
                this.fit();
            }
            this.frames = 0; this.acc = 0;
        }
    }

    // cam: {x, y, a}; grid: 2D array; T: textures; sprites: [{x,y,img,size,flash,bob,lunge,alpha}]
    render(cam, grid, T, sprites, now, hasKey) {
        const W = this.W, H = this.H, half = H >> 1, buf = this.buf, z = this.z;
        const fogR = T.fog[0], fogG = T.fog[1], fogB = T.fog[2];
        const dirX = Math.cos(cam.a), dirY = Math.sin(cam.a), planeX = -dirY * FOV, planeY = dirX * FOV;
        const flick = 0.94 + 0.06 * Math.sin(now * 7.3) * Math.sin(now * 3.1);
        const n = grid.length;
        const lightAt = (d) => { const s = (1.12 - d * 0.115) * flick; return s < 0.07 ? 0.07 : s > 1 ? 1 : s; };

        // floor and ceiling: every map cell gets one of the texture variants, mirrored at random
        const nfl = T.floors.length, nce = T.ceils.length;
        for (let y = half + 1; y < H; y++) {
            const rowDist = half / (y - half);
            const s = lightAt(rowDist), inv = 1 - s;
            const fr = fogR * inv, fg = fogG * inv, fb = fogB * inv;
            let fx = cam.x + rowDist * (dirX - planeX), fy = cam.y + rowDist * (dirY - planeY);
            const sx = rowDist * 2 * planeX / W, sy = rowDist * 2 * planeY / W;
            const o1 = y * W, o2 = (H - y - 1) * W;
            const hiF = T.floorHi && rowDist < NEAR, hiC = T.ceilHi && rowDist < NEAR, big = H / rowDist > TOP_PX;
            let lcx = -1e9, lcy = -1e9, fd = null, cd = null, ff = 0, cf = 0, fN = 128, cN = 128, fM = 127, cM = 127, fS = 7, cS = 7;
            for (let x = 0; x < W; x++) {
                const cx = fx | 0, cy = fy | 0;
                if (cx !== lcx || cy !== lcy) {
                    lcx = cx; lcy = cy;
                    const hb = cellHash(cx, cy), fv = T.floors[hb % nfl], cv = T.ceils[(hb >>> 6) % nce];
                    const ft = (big && fv.top) || (hiF ? fv.hi : fv.lo), ct = (big && cv.top) || (hiC ? cv.hi : cv.lo);
                    fd = ft.d; fN = ft.n; fM = fN - 1; fS = ft.sh;
                    cd = ct.d; cN = ct.n; cM = cN - 1; cS = ct.sh;
                    ff = (hb >>> 10) & 3; cf = (hb >>> 13) & 3;
                }
                let fu = (fx * fN) & fM, fv2 = (fy * fN) & fM, cu = (fx * cN) & cM, cv2 = (fy * cN) & cM;
                if (ff & 1) fu = fM - fu; if (ff & 2) fv2 = fM - fv2;
                if (cf & 1) cu = cM - cu; if (cf & 2) cv2 = cM - cv2;
                const fc = fd[(fv2 << fS) | fu], cc = cd[(cv2 << cS) | cu];
                buf[o1 + x] = 0xff000000 | (((fb + ((fc >> 16) & 255) * s) | 0) << 16) | (((fg + ((fc >> 8) & 255) * s) | 0) << 8) | ((fr + (fc & 255) * s) | 0);
                buf[o2 + x] = 0xff000000 | (((fb + ((cc >> 16) & 255) * s * 0.8) | 0) << 16) | (((fg + ((cc >> 8) & 255) * s * 0.8) | 0) << 8) | ((fr + (cc & 255) * s * 0.8) | 0);
                fx += sx; fy += sy;
            }
        }
        // the row at the horizon
        for (let x = 0; x < W; x++) buf[half * W + x] = 0xff000000 | (fogB << 16) | (fogG << 8) | fogR;

        // walls
        for (let x = 0; x < W; x++) {
            const camX = 2 * x / W - 1;
            const rdx = dirX + planeX * camX, rdy = dirY + planeY * camX;
            let mx = Math.floor(cam.x), my = Math.floor(cam.y);
            const ddx = Math.abs(1 / (rdx || 1e-9)), ddy = Math.abs(1 / (rdy || 1e-9));
            let stepX, stepY, sdx, sdy, side = 0, hit = 0;
            if (rdx < 0) { stepX = -1; sdx = (cam.x - mx) * ddx; } else { stepX = 1; sdx = (mx + 1 - cam.x) * ddx; }
            if (rdy < 0) { stepY = -1; sdy = (cam.y - my) * ddy; } else { stepY = 1; sdy = (my + 1 - cam.y) * ddy; }
            for (let i = 0; i < 48; i++) {
                if (sdx < sdy) { sdx += ddx; mx += stepX; side = 0; } else { sdy += ddy; my += stepY; side = 1; }
                if (mx < 0 || my < 0 || mx >= n || my >= n) { hit = 1; break; }
                hit = grid[my][mx];
                if (hit) break;
            }
            const perp = side === 0 ? sdx - ddx : sdy - ddy;
            z[x] = perp;
            const lh = Math.floor(H / Math.max(perp, 0.05));
            let ds = half - (lh >> 1), de = half + (lh >> 1);
            const cs = ds, ceLine = lh;
            if (ds < 0) ds = 0;
            if (de > H) de = H;
            let wx = side === 0 ? cam.y + perp * rdy : cam.x + perp * rdx;
            wx -= Math.floor(wx);
            // which picture is on this wall: door / stairs / flickering torch / one of the plain variants (mirrored at random)
            const hv = cellHash(mx, my), near = perp < NEAR;
            let pair, flip = false, jit = 1;
            // the exit is a doorway on ONE face of its block (the side of its corridor); every other face is plain wall
            const isDoor = hit === 3 && T.doorFrom && mx - (side === 0 ? stepX : 0) === T.doorFrom.cx && my - (side === 1 ? stepY : 0) === T.doorFrom.cy;
            if (isDoor) pair = hasKey ? T.doorOpen : T.doorLocked;
            else if (hit === 4) pair = (hasKey && T.stairsOpen) || T.stairs;
            else if (hit === 2) pair = T.torch[((now * 9 + (hv & 7)) | 0) % T.torch.length];
            else { pair = T.walls[hv % T.walls.length]; flip = ((hv >>> 9) & 1) === 1; jit = 1 + (((hv >>> 12) & 15) / 15 - 0.5) * 0.14; }
            const tex = (lh > TOP_PX && pair.top) || ((T.wallHi && near && pair.hi) ? pair.hi : pair.lo);
            const tN = tex.n, tM = tN - 1, tS = tex.sh, td = tex.d;
            let tx = (wx * tN) | 0;
            if ((side === 0 && rdx > 0) || (side === 1 && rdy < 0)) tx = tM - tx;
            if (flip) tx = tM - tx;
            const s = Math.min(1, lightAt(perp) * (side ? 0.78 : 1) * jit), inv = 1 - s;   // never above 1: a bright texel times 1.07 would spill into the next colour channel (yellow and red dots)
            const fr = fogR * inv, fg = fogG * inv, fb = fogB * inv;
            const step = tN / ceLine;
            let tp = (ds - cs) * step;
            for (let y = ds; y < de; y++) {
                const c = td[(((tp | 0) & tM) << tS) | tx];
                tp += step;
                buf[y * W + x] = 0xff000000 | (((fb + ((c >> 16) & 255) * s) | 0) << 16) | (((fg + ((c >> 8) & 255) * s) | 0) << 8) | ((fr + (c & 255) * s) | 0);
            }
        }

        // sprites, far to near
        const invDet = 1 / (planeX * dirY - dirX * planeY);
        const list = [];
        for (const sp of sprites) {
            const rx = sp.x - cam.x, ry = sp.y - cam.y;
            const tX = invDet * (dirY * rx - dirX * ry), tY = invDet * (-planeY * rx + planeX * ry);
            if (tY < 0.15) { sp.vis = false; continue; }
            list.push({ sp, tX, tY });
        }
        list.sort((a, b) => b.tY - a.tY);
        for (const { sp, tX, tY } of list) {
            const img = sp.img;
            const scr = Math.floor((W / 2) * (1 + tX / tY));
            const unit = H / tY;                               // one wall height in pixels at this distance
            let sh = unit * sp.size * (sp.lunge ? 1 + sp.lunge * 0.8 : 1);
            const sw = sh * (img.w / img.h) * (sp.wmul || 1);
            const floorY = half + unit / 2 + (sp.bob || 0) * unit * 0.03 - (sp.lift || 0) * unit;
            const top = floorY - sh;
            sp.vis = true; sp.sx = scr; sp.sy = top; sp.sh = sh;
            const sc = scr + (sp.dx || 0) * sw;                // sideways shake
            const tilt = sp.tilt || 0;                         // lean: the picture is sheared about its feet
            const x0 = Math.floor(sc - sw / 2), x1 = Math.floor(sc + sw / 2);
            const tint = sp.tint, tamt = sp.tintAmt || 0;
            const s = lightAt(tY), inv = 1 - s;
            const fr = fogR * inv, fg = fogG * inv, fb = fogB * inv;
            const fl = sp.flash || 0;
            const alphaMul = sp.alpha === undefined ? 1 : sp.alpha;
            for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) {
                if (tY >= z[x]) continue;
                const tx = Math.min(img.w - 1, Math.floor((x - x0) / (x1 - x0) * img.w));
                const off = tilt * (x - sc);
                const topc = top + off, y0 = Math.max(0, Math.floor(topc)), y1 = Math.min(H, Math.floor(floorY + off));
                for (let y = y0; y < y1; y++) {
                    const ty = Math.min(img.h - 1, Math.max(0, Math.floor((y - topc) / sh * img.h)));
                    const c = img.data[ty * img.w + tx];
                    if ((c >>> 24) < 128) continue;
                    let r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
                    if (fl) { r = r + (255 - r) * fl; g = g + (255 - g) * fl; b = b + (255 - b) * fl; }
                    if (tamt) { r = r + (tint[0] - r) * tamt; g = g + (tint[1] - g) * tamt; b = b + (tint[2] - b) * tamt; }
                    let o = (fb + b * s) | 0, gg = (fg + g * s) | 0, rr = (fr + r * s) | 0;
                    if (alphaMul < 1) {
                        const bc = buf[y * W + x];
                        rr = rr * alphaMul + (bc & 255) * (1 - alphaMul); gg = gg * alphaMul + ((bc >> 8) & 255) * (1 - alphaMul); o = o * alphaMul + ((bc >> 16) & 255) * (1 - alphaMul);
                    }
                    buf[y * W + x] = 0xff000000 | ((o | 0) << 16) | ((gg | 0) << 8) | (rr | 0);
                }
            }
        }
        this.g.putImageData(this.img, 0, 0);
        this.drawOverlay(now);
    }

    spell(id, targets) {
        const dur = { fire: 0.6, freeze: 0.7, lightning: 0.45, missile: 0.35, smite: 0.55, regen: 1.0, empower: 0.9 }[id];
        if (dur) this.fx.push({ id, t: 0, dur, targets });
    }
    drawSpells(g) {
        const W = this.W, H = this.H, s = W / 480;
        const dot = (x, y, r, c, a) => { g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2); g.fill(); };
        const rnd = (k) => { const v = Math.sin(k * 127.1) * 43758.5453; return v - Math.floor(v); };     // steady "random" per particle
        g.save();
        for (const f of this.fx) {
            const u = Math.min(1, f.t / f.dur), fade = 1 - u * u;
            const list = f.targets.length ? f.targets : [{ x: W / 2, y: H / 2, h: H * 0.4 }];
            if (f.id === 'missile') {
                for (const t of list) for (let k = 0; k < 7; k++) {
                    const v = Math.max(0, Math.min(1, u * 1.25 - k * 0.04));
                    dot(W / 2 + (t.x - W / 2) * v, H * 0.95 + (t.y - H * 0.95) * v - Math.sin(v * Math.PI) * 28 * s, (9 - k) * s, k ? '#70a8ff' : '#ffffff', (1 - k / 8) * (u > 0.85 ? (1 - u) / 0.15 : 1));
                }
            } else if (f.id === 'fire') {
                for (const t of list) {
                    dot(t.x, t.y, t.h * 0.55 * u, '#ff7010', 0.35 * fade);
                    for (let k = 0; k < 26; k++) {
                        const ang = rnd(k) * Math.PI * 2, d = t.h * (0.15 + 0.55 * rnd(k + 9)) * u;
                        dot(t.x + Math.cos(ang) * d, t.y + Math.sin(ang) * d * 0.8 - u * u * 30 * s, (7 * (1 - u) + 1) * s, ['#fff0a0', '#ffa020', '#e03810'][k % 3], fade);
                    }
                }
            } else if (f.id === 'freeze') {
                g.strokeStyle = '#d8f8ff'; g.lineWidth = Math.max(1, 2 * s);
                for (const t of list) for (let k = 0; k < 14; k++) {
                    const ang = k / 14 * Math.PI * 2, d = t.h * (0.2 + 0.4 * Math.min(1, u * 2.5));
                    const x = t.x + Math.cos(ang) * d, y = t.y + Math.sin(ang) * d, len = (5 + 6 * rnd(k)) * s;
                    g.globalAlpha = fade; g.beginPath();
                    for (let j = 0; j < 3; j++) { const b = ang + j * Math.PI / 3; g.moveTo(x - Math.cos(b) * len, y - Math.sin(b) * len); g.lineTo(x + Math.cos(b) * len, y + Math.sin(b) * len); }
                    g.stroke();
                }
            } else if (f.id === 'lightning') {
                let px = W / 2, py = H;
                list.forEach((t, n) => {
                    const pts = [[px, py]], step = Math.floor(f.t * 24);
                    for (let k = 1; k < 8; k++) pts.push([px + (t.x - px) * k / 8 + (rnd(k + n * 11 + step) - 0.5) * 34 * s, py + (t.y - py) * k / 8 + (rnd(k + 5 + n * 7 + step) - 0.5) * 22 * s]);
                    pts.push([t.x, t.y]);
                    for (const [w, c] of [[7, '#9060ff'], [2.4, '#ffffff']]) {
                        g.globalAlpha = fade; g.strokeStyle = c; g.lineWidth = w * s; g.beginPath();
                        pts.forEach((p, k) => (k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
                    }
                    dot(t.x, t.y, 16 * s * (1 - u), '#e8d8ff', fade);
                    px = t.x; py = t.y;
                });
            } else if (f.id === 'smite') {
                for (const t of list) {
                    const w = t.h * 0.3 * (1 - u * 0.6);
                    g.globalAlpha = 0.45 * fade; g.fillStyle = '#fff0a0'; g.fillRect(t.x - w / 2, 0, w, t.y + t.h * 0.4);
                    g.globalAlpha = 0.8 * fade; g.fillStyle = '#ffffff'; g.fillRect(t.x - w / 8, 0, w / 4, t.y + t.h * 0.4);
                    dot(t.x, t.y + t.h * 0.4, t.h * 0.35 * u, '#fff6c0', 0.5 * fade);
                }
            } else {                                        // party blessings: motes rising from below
                const col = f.id === 'regen' ? ['#8cffc0', '#e8fff0'] : ['#ffb040', '#ffe8a0'];
                for (let k = 0; k < 40; k++) {
                    const x = rnd(k) * W, y = H - (u * (0.4 + 0.6 * rnd(k + 3)) * H), r = (1.5 + 3 * rnd(k + 7)) * s;
                    g.globalAlpha = fade; g.fillStyle = col[k % 2];
                    if (f.id === 'regen') { g.fillRect(x - r, y - r / 3, r * 2, r * 0.7); g.fillRect(x - r / 3, y - r, r * 0.7, r * 2); }
                    else { g.beginPath(); g.moveTo(x, y - r * 1.6); g.lineTo(x + r, y + r); g.lineTo(x - r, y + r); g.fill(); }
                }
            }
        }
        g.restore();
    }
    drawOverlay(now) {
        const g = this.g;
        this.drawSpells(g);
        g.textAlign = 'center';
        g.font = `bold ${Math.round(17 * this.W / 480)}px "Courier New", monospace`;
        for (const f of this.fxText) {
            const a = clamp(f.t / 0.5, 0, 1);
            g.globalAlpha = a;
            g.fillStyle = '#000';
            const up = (0.9 - f.t) * 32 * this.W / 480;
            g.fillText(f.text, f.x + 2, f.y + 2 - up);
            g.fillStyle = f.color;
            g.fillText(f.text, f.x, f.y - up);
        }
        g.globalAlpha = 1;
        if (this.flash) {
            g.globalAlpha = clamp(this.flash.t * 2.2, 0, 0.5);
            g.fillStyle = this.flash.color;
            g.fillRect(0, 0, this.W, this.H);
            g.globalAlpha = 1;
        }
    }

    update(dt) {
        for (const f of this.fx) f.t += dt;
        this.fx = this.fx.filter((f) => f.t < f.dur);
        for (const f of this.fxText) f.t -= dt;
        this.fxText = this.fxText.filter((f) => f.t > 0);
        if (this.flash) { this.flash.t -= dt; if (this.flash.t <= 0) this.flash = null; }
    }
    float(text, x, y, color) { this.fxText.push({ text, x, y, color, t: 0.9 }); }
    tint(color, t = 0.25) { this.flash = { color, t }; }
}
