'use strict';
// Velda - the background music, composed on the fly with Web Audio (no files). Each level has its own key, pace,
// instruments and surroundings; the situation (title, walking, fighting, boss, camp, story, victory, death) chooses
// what is played over them. It watches the game by itself, and grows quiet while a voice is speaking.

const Music = (() => {
    const SCALES = {
        minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11],
        major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], dominant: [0, 1, 4, 5, 7, 8, 10]
    };
    // levels 1..8: root (MIDI note), scale, beats per minute, chords (scale steps), lead instrument, surroundings
    const LEVEL_MOODS = [
        { root: 50, scale: 'minor', bpm: 56, chords: [0, 5, 3, 4], lead: 'bell', amb: ['wind', 'toll'] },               // crypt
        { root: 52, scale: 'phrygian', bpm: 62, chords: [0, 1, 0, 6], lead: 'pluck', amb: ['water', 'drip'] },         // sewers
        { root: 55, scale: 'dorian', bpm: 76, chords: [0, 3, 6, 0], lead: 'horn', amb: ['wardrum', 'wind'] },          // red keep
        { root: 48, scale: 'minor', bpm: 58, chords: [0, 6, 5, 6], lead: 'flute', amb: ['rumble', 'drip'] },           // caverns
        { root: 52, scale: 'lydian', bpm: 50, chords: [0, 1, 5, 4], lead: 'glass', amb: ['gale', 'ice'] },             // frozen halls
        { root: 53, scale: 'lydian', bpm: 54, chords: [0, 1, 2, 1], lead: 'marimba', amb: ['bubble', 'ice'] },         // grotto
        { root: 49, scale: 'dominant', bpm: 84, chords: [0, 1, 0, 3], lead: 'horn', amb: ['crackle', 'anvil'] },       // forge
        { root: 57, scale: 'harmonic', bpm: 60, chords: [0, 3, 4, 0], lead: 'box', amb: ['heart', 'wind'], beats: 3, theme: true } // sanctum
    ];
    // the song the lamps remember: heard on the title screen, in the last depth and at the end (scale steps, null = rest)
    const LULLABY = [4, null, 2, 3, null, 1, 2, 1, 0, 1, null, null, 4, null, 2, 5, null, 4, 3, 2, 1, 0, null, null];

    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

    // everything that makes a sound, bound to one audio context (the real one, or an offline one for measuring)
    function engine(ctx) {
        const out = ctx.createGain();
        const squash = ctx.createDynamicsCompressor();
        squash.threshold.value = -14; squash.ratio.value = 6;
        out.connect(squash); squash.connect(ctx.destination);
        // a stone room
        const room = ctx.createConvolver();
        const len = Math.floor(ctx.sampleRate * 2.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let c = 0; c < 2; c++) {
            const d = ir.getChannelData(c);
            for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
        }
        room.buffer = ir;
        const wet = ctx.createGain(); wet.gain.value = 0.3;
        room.connect(wet); wet.connect(out);
        const hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const h = hiss.getChannelData(0);
        for (let i = 0; i < h.length; i++) h[i] = Math.random() * 2 - 1;

        // one note: oscillator(s) -> optional filter -> envelope -> layer (dry) and room
        function note(L, t, f, dur, vol, o = {}) {
            const g = ctx.createGain(), a = o.attack || 0.005;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(vol, t + a);
            if (o.hold) g.gain.setValueAtTime(vol, t + Math.max(a, dur * o.hold));
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            let into = g;
            if (o.cutoff) {
                const lp = ctx.createBiquadFilter();
                lp.type = 'lowpass'; lp.frequency.value = o.cutoff; lp.connect(g); into = lp;
            }
            for (const detune of o.detune || [0]) {
                const osc = ctx.createOscillator();
                osc.type = o.type || 'sine';
                osc.frequency.setValueAtTime(f, t);
                if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
                osc.detune.value = detune;
                if (o.vibrato) {
                    const v = ctx.createOscillator(), depth = ctx.createGain();
                    v.frequency.value = 5; depth.gain.value = f * 0.008;
                    v.connect(depth); depth.connect(osc.frequency); v.start(t); v.stop(t + dur + 0.05);
                }
                osc.connect(into); osc.start(t); osc.stop(t + dur + 0.05);
            }
            g.connect(L.gain); g.connect(L.send);
        }
        function burst(L, t, dur, vol, freq, q = 1, type = 'bandpass', attack = 0.004) {
            const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
            s.buffer = hiss; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(vol, t + attack);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            s.connect(f); f.connect(g); g.connect(L.gain); g.connect(L.send);
            s.start(t, Math.random()); s.stop(t + dur + 0.05);
        }
        const INSTRUMENTS = {
            bell: (L, t, f, v) => { note(L, t, f, 2.6, v); note(L, t, f * 2.76, 0.9, v * 0.35); },
            box: (L, t, f, v) => { note(L, t, f * 2, 1.6, v); note(L, t, f * 8, 0.25, v * 0.12); },
            pluck: (L, t, f, v) => note(L, t, f, 0.6, v * 1.3, { type: 'triangle', cutoff: 1800 }),
            marimba: (L, t, f, v) => { note(L, t, f, 0.7, v * 1.2); note(L, t, f * 4, 0.12, v * 0.3); },
            flute: (L, t, f, v, d) => note(L, t, f * 2, d * 1.6, v * 0.8, { attack: 0.18, hold: 0.6, vibrato: true }),
            glass: (L, t, f, v) => { note(L, t, f * 2, 3, v * 0.6, { attack: 0.05 }); note(L, t, f * 4.01, 2.2, v * 0.2); note(L, t, f * 6.02, 1.4, v * 0.1); },
            horn: (L, t, f, v, d) => note(L, t, f, d * 1.5, v * 0.55, { type: 'sawtooth', cutoff: 900, attack: 0.12, hold: 0.6, detune: [-5, 5] })
        };
        const kick = (L, t, v) => note(L, t, 120, 0.28, v, { to: 40 });
        const tom = (L, t, v, f = 160) => { note(L, t, f, 0.3, v, { to: f * 0.55 }); burst(L, t, 0.08, v * 0.3, 900); };
        const snare = (L, t, v) => { burst(L, t, 0.16, v, 1900, 0.8); note(L, t, 190, 0.08, v * 0.5, { type: 'triangle' }); };
        const anvil = (L, t, v) => [1, 1.48, 2.21].forEach((m) => note(L, t, 620 * m, 0.5, v / m, { type: 'square', cutoff: 3500 }));

        // the surroundings of a level, added to each bar
        const AMBIENCE = {
            wind: (L, t, d) => burst(L, t, d * 1.2, 0.05, 260 + Math.random() * 200, 2.5, 'bandpass', d * 0.5),
            gale: (L, t, d) => { burst(L, t, d * 1.3, 0.07, 600 + Math.random() * 600, 6, 'bandpass', d * 0.6); burst(L, t + d * 0.4, d, 0.04, 1500, 8, 'bandpass', d * 0.4); },
            water: (L, t, d) => burst(L, t, d * 1.2, 0.03, 700, 0.7, 'bandpass', d * 0.4),
            rumble: (L, t, d) => burst(L, t, d * 1.2, 0.2, 90, 1, 'lowpass', d * 0.5),
            drip: (L, t, d) => { for (let i = 0; i < 3; i++) if (Math.random() < 0.5) { const f = 900 + Math.random() * 1200; note(L, t + Math.random() * d, f, 0.12, 0.07, { to: f * 1.8 }); } },
            bubble: (L, t, d) => { for (let i = 0; i < 4; i++) if (Math.random() < 0.6) { const f = 180 + Math.random() * 240; note(L, t + Math.random() * d, f, 0.14, 0.08, { to: f * 2.4 }); } },
            ice: (L, t, d) => { if (Math.random() < 0.6) note(L, t + Math.random() * d, 2000 + Math.random() * 2400, 1.4, 0.022); },
            toll: (L, t, d, n) => { if (n % 4 === 2) { note(L, t, 146.8, 4, 0.09); note(L, t, 146.8 * 2.4, 2, 0.03); } },
            wardrum: (L, t, d) => { kick(L, t, 0.22); kick(L, t + d * 0.18, 0.12); if (Math.random() < 0.5) tom(L, t + d * 0.62, 0.08, 90); },
            crackle: (L, t, d) => { for (let i = 0; i < 14; i++) burst(L, t + Math.random() * d, 0.02 + Math.random() * 0.03, 0.02 + Math.random() * 0.07, 1500 + Math.random() * 3000, 2); },
            anvil: (L, t, d, n) => { if (n % 2 === 0) { anvil(L, t + d * 0.5, 0.05); anvil(L, t + d * 0.75, 0.03); } },
            heart: (L, t, d) => { kick(L, t, 0.2); kick(L, t + 0.28, 0.13); }
        };

        // ------------------------------------------------------ what is played, bar by bar
        function degree(m, step, octave = 0) {
            const s = SCALES[m.scale], n = s.length;
            return m.root + 12 * (octave + Math.floor(step / n)) + s[((step % n) + n) % n];
        }
        const chordOf = (m, c, octave = 0) => [c, c + 2, c + 4].map((s) => degree(m, s, octave));
        // each level has its own little tune: the same every time, so it can be remembered
        function motif(level) {
            let seed = 7919 * level + 17, at = 4;
            const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
            return Array.from({ length: 16 }, (_, i) => {
                at = Math.max(0, Math.min(9, at + [-2, -1, -1, 1, 1, 2][Math.floor(rnd() * 6)]));
                return i % 4 === 0 || rnd() < 0.55 ? at : null;
            });
        }
        const pad = (L, t, notes, d, vol, type = 'triangle', cutoff = 1100) =>
            notes.forEach((m) => note(L, t, hz(m), d * 1.25, vol, { type, cutoff, attack: d * 0.3, hold: 0.7, detune: [-7, 7] }));
        function tune(L, t, beat, beats, m, line, from, inst, vol, octave = 1) {
            for (let b = 0; b < beats; b++) {
                const s = line[(from + b) % line.length];
                if (s !== null) INSTRUMENTS[inst](L, t + b * beat, hz(degree(m, s, octave)), vol, beat);
            }
        }

        const PLAY = {
            explore(L, t, n, m, level) {
                const beats = m.beats || 4, beat = 60 / m.bpm, d = beats * beat, c = m.chords[n % m.chords.length];
                pad(L, t, chordOf(m, c), d, 0.028);
                note(L, t, hz(degree(m, c, -1)), d * 1.1, 0.09, { attack: 0.4, hold: 0.6 });
                for (const a of m.amb) AMBIENCE[a](L, t, d, n);
                // the tune comes and goes, so it does not wear the ear out
                if (n % 8 >= 2 && n % 8 < 6) {
                    const line = m.theme ? LULLABY : motif(level);
                    tune(L, t, beat, beats, m, line, (n % 8 - 2) * beats, m.lead, 0.07);
                }
                return d;
            },
            fight(L, t, n, m, level) {
                const beat = 60 / Math.max(108, m.bpm + 44), d = 4 * beat, c = m.chords[n % m.chords.length];
                pad(L, t, chordOf(m, c), d, 0.018, 'sawtooth', 700);
                for (let e = 0; e < 8; e++) note(L, t + e * beat / 2, hz(degree(m, c + [0, 0, 4, 0, 0, 2, 4, 1][e], -1)), beat * 0.45, 0.1, { type: 'sawtooth', cutoff: 520 });
                for (let b = 0; b < 4; b++) {
                    if (b % 2 === 0) kick(L, t + b * beat, 0.3); else snare(L, t + b * beat, 0.11);
                    burst(L, t + (b + 0.5) * beat, 0.04, 0.045, 7000, 0.7, 'highpass');
                }
                if (n % 4 >= 2) tune(L, t, beat, 4, m, motif(level), (n % 4 - 2) * 4, m.lead, 0.06);
                if (n % 4 === 3) for (let i = 0; i < 4; i++) tom(L, t + (3 + i / 4) * beat, 0.12, 220 - i * 35);
                return d;
            },
            boss(L, t, n, m, level) {
                const bm = { root: m.root - 2, scale: level === 8 ? 'harmonic' : 'phrygian' };
                const beat = 60 / (level === 8 ? 140 : 126 + level), d = 4 * beat, c = [0, 0, 1, 0, 5, 5, 1, 4][n % 8];
                note(L, t, hz(degree(bm, c, -2)), d, 0.14, { type: 'sawtooth', cutoff: 260, attack: 0.05, hold: 0.8, detune: [-9, 9] });
                for (let e = 0; e < 8; e++) note(L, t + e * beat / 2, hz(degree(bm, c + [0, 7, 0, 6, 0, 7, 1, 0][e], -1)), beat * 0.4, 0.085, { type: 'square', cutoff: 800 });
                for (let b = 0; b < 4; b++) {
                    kick(L, t + b * beat, 0.34);
                    if (b % 2) snare(L, t + b * beat, 0.14);
                    tom(L, t + (b + 0.75) * beat, 0.09, 110);
                }
                if (n % 2 === 0) pad(L, t, chordOf(bm, c, 0), d * 0.45, 0.04, 'sawtooth', 1500);          // brass stabs
                if (n % 8 >= 4) tune(L, t, beat, 4, bm, level === 8 ? LULLABY : motif(level), (n % 4) * 4, 'horn', 0.09, 0);
                return d;
            },
            title(L, t, n) {
                const m = { root: 57, scale: 'minor' }, beat = 60 / 72, d = 3 * beat, c = [0, 5, 3, 4][n % 4];
                pad(L, t, chordOf(m, c, -1), d, 0.035);
                note(L, t, hz(degree(m, c, -2)), d, 0.09, { attack: 0.3, hold: 0.6 });
                AMBIENCE.wind(L, t, d);
                if (n % 12 >= 2 && n % 12 < 10) tune(L, t, beat, 3, m, LULLABY, (n % 12 - 2) * 3, 'box', 0.09, 0);
                return d;
            },
            camp(L, t, n) {
                const m = { root: 53, scale: 'major' }, beat = 60 / 66, d = 4 * beat, c = [0, 3, 5, 4][n % 4];
                pad(L, t, chordOf(m, c), d, 0.022);
                [0, 2, 4, 7, 9, 7, 4, 2].forEach((s, i) => INSTRUMENTS.pluck(L, t + i * beat / 2, hz(degree(m, c + s, 0)), 0.045, beat));
                AMBIENCE.crackle(L, t, d);
                return d;
            },
            story(L, t, n, m) {
                const d = 6, c = m.chords[n % m.chords.length];
                pad(L, t, chordOf(m, c, -1), d, 0.035);
                note(L, t, hz(degree(m, c, -2)), d, 0.08, { attack: 1, hold: 0.6 });
                if (n % 2) INSTRUMENTS.bell(L, t + 1 + Math.random() * 3, hz(degree(m, c + 4, 1)), 0.03);
                return d;
            },
            won(L, t, n) {
                const m = { root: 60, scale: 'major' }, beat = 60 / 84, d = 3 * beat, c = [0, 3, 4, 0][n % 4];
                pad(L, t, chordOf(m, c, -1), d, 0.04);
                note(L, t, hz(degree(m, c, -2)), d, 0.1, { attack: 0.2, hold: 0.6 });
                tune(L, t, beat, 3, m, LULLABY, n * 3, 'box', 0.08, 0);
                if (n % 2 === 0) INSTRUMENTS.horn(L, t, hz(degree(m, c + 4, 0)), 0.07, beat * 2);
                return d;
            },
            dead(L, t, n) {
                const m = { root: 45, scale: 'phrygian' }, d = 5;
                pad(L, t, chordOf(m, n % 2 ? 1 : 0, 0), d, 0.035, 'sawtooth', 500);
                [4, 2, 1, 0].forEach((s, i) => INSTRUMENTS.bell(L, t + i * 1.1, hz(degree(m, s, 1)), n ? 0.02 : 0.08));
                return d;
            }
        };

        // a layer is one mood playing; changing mood fades the old one out under the new one
        function layer(kind, level, at, fade) {
            const gain = ctx.createGain(), send = ctx.createGain();
            gain.gain.setValueAtTime(0.0001, at);
            const loud = { fight: 1.9, camp: 1.9, dead: 1.4 }[kind] || 1;          // evens out the quieter arrangements
            gain.gain.linearRampToValueAtTime(loud, at + fade);
            send.gain.value = 0;
            send.gain.setValueAtTime(loud, at);
            gain.connect(out); send.connect(room);
            const L = {
                key: `${kind}:${level}`, gain, send, bar: 0, next: at + 0.05,
                fill(until) {
                    while (this.next < until) this.next += PLAY[kind](this, this.next, this.bar++, LEVEL_MOODS[level - 1], level);
                },
                stop(now, fadeOut) {
                    for (const g of [gain, send]) {
                        g.gain.cancelScheduledValues(now);
                        g.gain.setValueAtTime(g.gain.value, now);
                        g.gain.linearRampToValueAtTime(0.0001, now + fadeOut);
                    }
                    setTimeout(() => { gain.disconnect(); send.disconnect(); }, (fadeOut + 0.3) * 1000);
                }
            };
            return L;
        }
        return { out, layer };
    }

    // ---------------------------------------------------------- following the game
    let enabled = true, eng = null, cur = null, calm = 0, fighting = null;

    function situation() {
        const shown = (id) => !document.querySelector(id).classList.contains('hidden');
        if (typeof S === 'undefined' || !S || !D || shown('#title')) return ['title', 1];
        const level = S.level;
        if (S.over) return ['dead', level];
        if (UI.scene && !UI.scene.paper) return [S.won ? 'won' : 'story', level];
        if (S.won && shown('#endov')) return ['won', level];
        if (shown('#camp')) return ['camp', level];
        const near = D.enemies.filter((e) => { const d = D.dist[e.x + e.y * D.n]; return e.aggro && d >= 0 && d <= (e.boss ? 8 : 3); });
        const now = performance.now();
        if (near.length) { fighting = near.some((e) => e.boss) ? 'boss' : 'fight'; calm = now + 3500; }      // do not flicker
        else if (now > calm) fighting = null;
        return [fighting || 'explore', level];
    }

    function tick() {
        const ctx = Sfx.context;
        if (!ctx || ctx.state !== 'running') return;
        if (!enabled || document.hidden) {
            if (cur) { cur.stop(ctx.currentTime, 0.3); cur = null; }
            return;
        }
        if (!eng) eng = engine(ctx);
        const [kind, level] = situation(), now = ctx.currentTime;
        if (!cur || cur.key !== `${kind}:${level}`) {
            const quick = kind === 'fight' || kind === 'boss';
            if (cur) cur.stop(now, quick ? 0.7 : 2);
            cur = eng.layer(kind, level, now, quick ? 0.3 : 1.5);
        }
        if (cur.next < now) cur.next = now + 0.05;              // after a stall, carry on instead of catching up
        cur.fill(now + 0.6);
        eng.out.gain.setTargetAtTime(Sfx.speaking ? 0.22 : 0.6, now, 0.25);          // make room for the voice
    }
    setInterval(tick, 150);
    // browsers only let sound start after a touch or a key
    for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => Sfx.init(), true);

    // render one mood without playing it, to check its loudness (used when testing)
    async function measure(kind, level, seconds = 20) {
        const off = new OfflineAudioContext(2, 22050 * seconds, 22050);
        const e = engine(off);
        e.out.gain.value = 0.6;
        e.layer(kind, level, 0, 0.3).fill(seconds);
        const d = (await off.startRendering()).getChannelData(0);
        let sum = 0, peak = 0;
        for (const v of d) { sum += v * v; peak = Math.max(peak, Math.abs(v)); }
        return { rms: Math.sqrt(sum / d.length), peak };
    }

    return {
        measure,
        get playing() { return cur ? cur.key : null; },
        set enabled(v) { enabled = !!v; },
        get enabled() { return enabled; }
    };
})();
