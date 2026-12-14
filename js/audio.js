'use strict';
// Velda - sound effects, synthesised with Web Audio, and the spoken recordings. The music is in music.js.

const Sfx = (() => {
    let ctx = null, enabled = true, master = null;
    function init() {
        if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.35;
        master.connect(ctx.destination);
    }
    function tone(freq, dur, type = 'square', vol = 0.3, slide = 0, delay = 0) {
        if (!ctx || !enabled) return;
        const t = ctx.currentTime + delay;
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g); g.connect(master);
        o.start(t); o.stop(t + dur + 0.02);
    }
    function noise(dur, vol = 0.3, hp = 400, delay = 0) {
        if (!ctx || !enabled) return;
        const t = ctx.currentTime + delay;
        const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
        const b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = b; f.type = 'highpass'; f.frequency.value = hp;
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        s.connect(f); f.connect(g); g.connect(master);
        s.start(t);
    }
    let voice = null, wanted = null;
    const clips = {};
    function hush() {
        wanted = null;
        if (voice) { try { voice.stop(); } catch (e) { /* already over */ } voice = null; }
    }
    // a connection can drop now and then (it does for pictures too), so try a few times
    async function get(url, tries = 3) {
        for (let n = 1; ; n++) {
            try {
                const r = await fetch(url);
                if (r.ok) return r;
                throw new Error(r.status);
            } catch (e) {
                if (n >= tries) throw e;
                await new Promise((go) => setTimeout(go, 400 * n));
            }
        }
    }
    // read a recording aloud (only one at a time); silent when sound is off or the file is missing.
    // Gives back the length in seconds (0 if nothing plays); `ended` is called when it stops.
    async function say(url, delay = 0, ended) {
        hush();
        if (!ctx || !enabled) return 0;
        wanted = url;
        try {
            if (!clips[url]) clips[url] = await ctx.decodeAudioData(await (await get(url)).arrayBuffer());
            if (wanted !== url) return 0;                     // the page was turned while it was loading
            voice = ctx.createBufferSource();
            voice.buffer = clips[url];
            voice.connect(ctx.destination);
            const mine = voice;
            voice.onended = () => { if (voice === mine) voice = null; if (ended) ended(); };
            voice.start(ctx.currentTime + delay);
            return delay + clips[url].duration;
        } catch (e) { return 0; /* narration is optional */ }
    }
    // ---------- footsteps, monsters and fighting, built from tones and filtered noise
    let hissBuf = null;
    // a band of noise, optionally sweeping from one pitch to another
    function air(dur, vol, freq, o = {}) {
        if (!ctx || !enabled) return;
        const t = ctx.currentTime + (o.delay || 0);
        if (!hissBuf) {
            hissBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
            const d = hissBuf.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = hissBuf; s.loop = true;
        f.type = o.type || 'bandpass'; f.Q.value = o.q || 1;
        f.frequency.setValueAtTime(freq, t);
        if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(vol, t + (o.attack || 0.004));
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        s.connect(f); f.connect(g); g.connect(master);
        s.start(t, Math.random()); s.stop(t + dur + 0.02);
    }
    // a throat: a buzzing tone through a mouth-like filter, trembling `rough` times a second
    function cry(from, to, dur, vol, o = {}) {
        if (!ctx || !enabled) return;
        const t = ctx.currentTime + (o.delay || 0);
        const osc = ctx.createOscillator(), mouth = ctx.createBiquadFilter(), g = ctx.createGain(), shake = ctx.createGain();
        osc.type = o.type || 'sawtooth';
        osc.frequency.setValueAtTime(from, t);
        osc.frequency.exponentialRampToValueAtTime(to, t + dur);
        mouth.type = 'bandpass'; mouth.frequency.value = o.mouth || from * 4; mouth.Q.value = o.q || 1.2;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(vol, t + Math.min(0.08, dur / 3));
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        shake.gain.value = 1;
        if (o.rough) {
            const lfo = ctx.createOscillator(), depth = ctx.createGain();
            lfo.type = 'square'; lfo.frequency.value = o.rough; depth.gain.value = 0.6;
            lfo.connect(depth); depth.connect(shake.gain); lfo.start(t); lfo.stop(t + dur);
        }
        osc.connect(mouth); mouth.connect(shake); shake.connect(g); g.connect(master);
        osc.start(t); osc.stop(t + dur + 0.02);
    }
    const some = (a, b) => a + Math.random() * (b - a);

    // the floor of each level, in the order of the levels
    const FLOORS = [
        (d, v) => { air(0.07, 0.5 * v, some(700, 900), { delay: d }); tone(some(70, 85), 0.07, 'sine', 0.3 * v, -25, d); },             // crypt: stone
        (d, v) => { air(0.16, 0.55 * v, some(1100, 1600), { delay: d, to: 500, attack: 0.02 }); tone(some(90, 120), 0.08, 'sine', 0.2 * v, 60, d); },   // sewers: splash
        (d, v) => { air(0.06, 0.45 * v, some(1000, 1300), { delay: d }); tone(some(80, 95), 0.08, 'sine', 0.3 * v, -30, d); tone(some(2100, 2600), 0.03, 'square', 0.03 * v, 0, d + 0.02); }, // keep: boots and buckles
        (d, v) => { for (let i = 0; i < 3; i++) air(0.035, 0.45 * v, some(1800, 3200), { delay: d + i * 0.022, q: 2 }); },             // caves: gravel
        (d, v) => { for (let i = 0; i < 4; i++) air(0.04, 0.3 * v, some(3000, 5200), { delay: d + i * 0.025, q: 1.5 }); },             // ice: crunch
        (d, v) => { air(0.13, 0.55 * v, some(300, 450), { delay: d, type: 'lowpass', attack: 0.03 }); },                              // grotto: soft moss
        (d, v) => { air(0.06, 0.4 * v, some(1400, 1800), { delay: d }); tone(some(300, 340), 0.1, 'triangle', 0.14 * v, -40, d); },   // forge: iron plates
        (d, v) => { air(0.08, 0.4 * v, some(500, 700), { delay: d }); air(0.1, 0.12 * v, 600, { delay: d + 0.17 }); }                  // sanctum: an empty house
    ];
    let foot = 0;
    function step(theme, turning) {
        const floor = FLOORS[theme] || FLOORS[0];
        if (turning) { floor(0, 0.45); return; }
        foot ^= 1;
        floor(0, foot ? 1 : 0.85);
        floor(some(0.12, 0.17), 0.5);                       // the ones walking behind
    }

    const voiceOf = (def) => (def.art.skull ? 'bones' : def.arch);
    const size = (def) => (def.boss ? 0.6 : 1.35 - def.size * 0.45);      // big things sound lower
    const CRIES = {
        beast: (k, v, d) => cry(150 * k, 80 * k, 0.55, 0.9 * v, { delay: d, rough: 28, mouth: 500 * k }),
        humanoid: (k, v, d) => { cry(190 * k, 150 * k, 0.18, 0.8 * v, { delay: d, mouth: 700 * k }); cry(230 * k, 110 * k, 0.3, 0.8 * v, { delay: d + 0.2, mouth: 900 * k, rough: 40 }); },
        bones: (k, v, d) => { for (let i = 0; i < 7; i++) air(0.03, 0.6 * v, some(1400, 2600) * k, { delay: d + i * some(0.04, 0.07), q: 6 }); cry(90 * k, 60 * k, 0.5, 0.35 * v, { delay: d, mouth: 350 }); },
        blob: (k, v, d) => { for (let i = 0; i < 4; i++) tone(some(90, 200) * k, 0.12, 'sine', 0.45 * v, some(80, 220), d + i * 0.09); air(0.4, 0.2 * v, 500 * k, { delay: d, attack: 0.1 }); },
        spider: (k, v, d) => { air(0.45, 0.35 * v, 5000 * k, { delay: d, attack: 0.08, q: 2 }); for (let i = 0; i < 6; i++) air(0.015, 0.5 * v, 2500 * k, { delay: d + 0.05 * i, q: 8 }); },
        ghost: (k, v, d) => { cry(420 * k, 260 * k, 0.9, 0.5 * v, { delay: d, mouth: 800, type: 'triangle' }); cry(445 * k, 250 * k, 1.0, 0.35 * v, { delay: d + 0.05, mouth: 1100 }); air(0.9, 0.1 * v, 1800, { delay: d, attack: 0.3, q: 4 }); },
        eye: (k, v, d) => { cry(600 * k, 900 * k, 0.5, 0.4 * v, { delay: d, type: 'square', mouth: 1600, rough: 17 }); tone(180 * k, 0.5, 'sine', 0.2 * v, 400, d); }
    };
    let lastWake = 0;
    // a monster notices the party; several at once answer one after another
    function wake(def) {
        if (!ctx) return;
        const at = Math.max(ctx.currentTime, lastWake + 0.28);
        if (at - ctx.currentTime > 1.2) return;
        lastWake = at;
        const d = at - ctx.currentTime;
        if (def.boss) {
            cry(75, 45, 1.5, 0.9, { delay: d, rough: 19, mouth: 300 });
            air(1.3, 0.35, 250, { delay: d, attack: 0.3, type: 'lowpass' });
            CRIES[voiceOf(def)](0.6, 1, d + 0.35);
        } else CRIES[voiceOf(def)](size(def) * some(0.9, 1.1), 0.7, d);
    }
    // a cry of pain: short, and jumping up in pitch
    const YELPS = {
        beast: (k, v, d) => cry(520 * k, 230 * k, 0.22, v, { delay: d, mouth: 1300 * k }),
        humanoid: (k, v, d) => cry(330 * k, 170 * k, 0.17, v, { delay: d, mouth: 850 * k, q: 2 }),
        bones: (k, v, d) => { for (let i = 0; i < 3; i++) air(0.025, 0.7 * v, some(2200, 3400) * k, { delay: d + i * 0.035, q: 8 }); cry(240 * k, 150 * k, 0.16, 0.5 * v, { delay: d, mouth: 500, rough: 45 }); },
        blob: (k, v, d) => { tone(160 * k, 0.16, 'sine', 0.55 * v, 340, d); air(0.12, 0.25 * v, 800 * k, { delay: d, to: 300 }); },
        spider: (k, v, d) => { air(0.18, 0.45 * v, 6500 * k, { delay: d, to: 3200 * k, q: 4 }); cry(900 * k, 600 * k, 0.14, 0.35 * v, { delay: d, mouth: 2400, rough: 55 }); },
        ghost: (k, v, d) => { cry(700 * k, 950 * k, 0.28, 0.6 * v, { delay: d, mouth: 1500, type: 'triangle' }); cry(735 * k, 520 * k, 0.32, 0.4 * v, { delay: d + 0.03, mouth: 1100 }); },
        eye: (k, v, d) => cry(1100 * k, 500 * k, 0.22, 0.6 * v, { delay: d, type: 'square', mouth: 2000, rough: 30 })
    };
    let lastYelp = 0;
    // after the blow lands; several struck at once answer one after another
    function yelp(def) {
        if (!ctx) return;
        const at = Math.max(ctx.currentTime + 0.13, lastYelp + 0.09);
        if (at - ctx.currentTime > 0.45) return;
        lastYelp = at;
        YELPS[voiceOf(def)](size(def) * some(0.9, 1.12), def.boss ? 0.8 : 0.6, at - ctx.currentTime);
    }
    // the warning as it rears back to strike
    function windup(def) { CRIES[voiceOf(def)](size(def) * 1.15, 0.22, 0); }
    // its blow or bite
    function lunge(def) {
        const k = size(def);
        if (def.arch === 'beast' || def.arch === 'spider') { air(0.07, 0.5, 2200 * k, { q: 3 }); air(0.07, 0.5, 1600 * k, { delay: 0.08, q: 3 }); }
        else if (def.arch === 'ghost' || def.arch === 'eye') tone(700 * k, 0.3, 'sine', 0.25, -500);
        else air(0.16, 0.4, 500 * k, { to: 1800 * k, attack: 0.07 });
    }
    function swing(weapon) {
        if (weapon === 'bow') { tone(170, 0.12, 'triangle', 0.35, -60); air(0.2, 0.25, 2500, { to: 5500, delay: 0.03, q: 4 }); return; }
        if (weapon === 'wand' || weapon === 'staff') { tone(520, 0.14, 'triangle', 0.18, 500); air(0.14, 0.15, 3000, { q: 3 }); return; }
        const heavy = weapon === 'axe' || weapon === 'mace';
        air(heavy ? 0.22 : 0.13, 0.4, heavy ? 350 : 900, { to: heavy ? 1100 : 3000, attack: heavy ? 0.1 : 0.05, q: 2 });
    }
    // the weapon meeting what it hits
    function strike(weapon, def, crit) {
        const d = weapon === 'bow' ? 0.14 : 0.07, v = crit ? 1.35 : 1;
        if (weapon === 'mace' || weapon === 'staff' || !weapon) { tone(130, 0.14, 'sine', 0.6 * v, -80, d); air(0.08, 0.4 * v, 600, { delay: d }); }
        else if (weapon === 'axe') { air(0.12, 0.6 * v, 900, { delay: d }); tone(100, 0.16, 'square', 0.3 * v, -60, d); }
        else if (weapon === 'bow' || weapon === 'spear') { air(0.05, 0.6 * v, 1400, { delay: d, q: 2 }); tone(220, 0.09, 'triangle', 0.4 * v, -140, d); }
        else { air(0.07, 0.55 * v, 3200, { delay: d }); tone(180, 0.1, 'square', 0.22 * v, -110, d); }
        if (def.art.skull) for (let i = 0; i < 3; i++) air(0.025, 0.5 * v, some(1800, 3000), { delay: d + 0.02 + i * 0.03, q: 7 });
        else if (def.arch === 'blob') air(0.18, 0.4 * v, 700, { delay: d, to: 250, type: 'lowpass' });
        else if (def.arch === 'ghost') tone(1100, 0.25, 'sine', 0.12 * v, -700, d);
        else if (def.arch === 'spider') air(0.06, 0.4 * v, 4200, { delay: d + 0.03, q: 3 });
        if (def.art.golem || def.art.helm) [1900, 2870].forEach((f) => tone(f, 0.12, 'triangle', 0.09 * v, 0, d));
        if (crit) tone(1560, 0.22, 'triangle', 0.18, -200, d + 0.04);
    }
    function die(def) {
        const k = size(def) * 0.9;
        if (def.art.skull) { for (let i = 0; i < 10; i++) air(0.04, 0.55 * (1 - i / 14), some(900, 2400), { delay: i * 0.06 + some(0, 0.03), q: 5 }); }
        else if (def.arch === 'blob') { air(0.6, 0.5, 900, { to: 120, type: 'lowpass' }); tone(220, 0.5, 'sine', 0.35, -180); }
        else if (def.arch === 'ghost' || def.arch === 'eye') { cry(700 * k, 120, 1.0, 0.45, { mouth: 1200, type: 'triangle' }); air(0.9, 0.15, 4000, { to: 400 }); }
        else if (def.arch === 'spider') { air(0.5, 0.35, 4500, { to: 900 }); cry(500 * k, 120, 0.4, 0.4, { rough: 30, mouth: 1500 }); }
        else cry(260 * k, 70 * k, 0.6, 0.8, { rough: def.arch === 'beast' ? 20 : 0, mouth: 800 * k });
        tone(60, 0.18, 'sine', 0.5, -20, 0.5); air(0.12, 0.3, 300, { delay: 0.5, type: 'lowpass' });      // and it falls
        if (def.boss) { cry(90, 30, 2.2, 0.8, { rough: 12, mouth: 300 }); air(1.8, 0.4, 500, { to: 80, type: 'lowpass' }); }
    }
    const sounds = {
        step:   () => { noise(0.06, 0.18, 80); tone(70, 0.07, 'sine', 0.2, -20); },
        bump:   () => { tone(90, 0.1, 'square', 0.2, -40); },
        swing:  () => { noise(0.12, 0.2, 1500); },
        hit:    () => { noise(0.12, 0.35, 300); tone(160, 0.12, 'square', 0.25, -90); },
        crit:   () => { noise(0.18, 0.4, 250); tone(260, 0.18, 'sawtooth', 0.3, -180); tone(520, 0.1, 'square', 0.2, 0, 0.04); },
        miss:   () => { noise(0.1, 0.12, 2500); },
        hurt:   () => { tone(200, 0.2, 'sawtooth', 0.3, -120); noise(0.1, 0.25, 200); },
        kill:   () => { tone(220, 0.25, 'sawtooth', 0.3, -170); noise(0.2, 0.25, 200); },
        heal:   () => { [523, 659, 784].forEach((f, i) => tone(f, 0.18, 'sine', 0.25, 0, i * 0.07)); },
        zap:    () => { tone(900, 0.2, 'sawtooth', 0.2, -600); noise(0.1, 0.15, 3000); },
        fire:   () => { noise(0.45, 0.4, 150); tone(140, 0.4, 'sawtooth', 0.25, -60); },
        chest:  () => { tone(120, 0.15, 'square', 0.2, 60); [784, 988, 1175].forEach((f, i) => tone(f, 0.15, 'square', 0.18, 0, 0.12 + i * 0.07)); },
        pickup: () => { tone(880, 0.08, 'square', 0.2); tone(1320, 0.1, 'square', 0.2, 0, 0.07); },
        potion: () => { tone(300, 0.1, 'sine', 0.3, 300); tone(450, 0.14, 'sine', 0.3, 300, 0.08); },
        equip:  () => { tone(1200, 0.05, 'square', 0.15); noise(0.05, 0.2, 3000); },
        key:    () => { [660, 880, 1320, 1760].forEach((f, i) => tone(f, 0.2, 'triangle', 0.3, 0, i * 0.09)); },
        door:   () => { tone(60, 0.5, 'sawtooth', 0.25, 30); noise(0.5, 0.2, 100); },
        locked: () => { tone(140, 0.08, 'square', 0.25); tone(110, 0.1, 'square', 0.25, 0, 0.09); },
        boss:   () => { tone(70, 0.9, 'sawtooth', 0.4, -30); tone(75, 0.9, 'square', 0.25, -30); noise(0.6, 0.3, 80); },
        level:  () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'square', 0.22, 0, i * 0.1)); },
        death:  () => { tone(300, 0.7, 'sawtooth', 0.35, -260); },
        click:  () => { tone(700, 0.04, 'square', 0.12); },
        win:    () => { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, 0.25, 'square', 0.25, 0, i * 0.12)); }
    };
    return {
        init, say, hush, step, wake, windup, lunge, swing, strike, yelp, die,
        get context() { return ctx; },
        get speaking() { return !!voice; },
        play(name) { try { sounds[name] && sounds[name](); } catch (e) { /* audio is optional */ } },
        set enabled(v) { enabled = !!v; if (!enabled) hush(); },
        get enabled() { return enabled; }
    };
})();
