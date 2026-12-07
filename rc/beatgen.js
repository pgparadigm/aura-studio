// Aura's own melodic trap: Make a beat (rc.18, docs/superpowers/specs/2026-11-08-melodic-trap-design.md).
// No DOM, no network, no storage. score() is pure: the same options give the same 64 bars, every time, in every browser.
// Times are in beats from bar 1 beat 1 (a beat is a quarter note); pitches are MIDI numbers.
(function () {
  'use strict';
  const VERSION = 1, BARS = 64, TEMPOS = [130, 140, 150];
  const KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const SECTIONS = [['Intro', 0, 8], ['Hook', 8, 16], ['Verse', 24, 16], ['Hook', 40, 16], ['Outro', 56, 8]];
  // One chord a bar on a four-bar cycle: [semitones above the key's root, quality]. Two of each feel; the seed picks.
  const PROGS = {
    dark:      [[[0, 'm'], [8, 'M'], [5, 'm'], [7, 'M']], [[0, 'm'], [5, 'm'], [8, 'M'], [7, 'M']]],
    emotional: [[[0, 'm'], [8, 'M'], [3, 'M'], [10, 'M']], [[0, 'm'], [10, 'M'], [8, 'M'], [10, 'M']]],
    dreamy:    [[[8, 'M7'], [10, 'M'], [0, 'm7'], [7, 'm7']], [[0, 'm9'], [8, 'M7'], [3, 'M7'], [10, 'M']]],
  };
  const QUAL = { m: [0, 3, 7], M: [0, 4, 7], m7: [0, 3, 7, 10], M7: [0, 4, 7, 11], m9: [0, 3, 7, 10, 14] };
  const SCALE = { dark: [0, 2, 3, 5, 7, 8, 11], emotional: [0, 2, 3, 5, 7, 8, 10], dreamy: [0, 2, 3, 5, 7, 8, 10] };
  // Kick (and 808) rhythms, two bars of sixteenths each; the snare's steps (8, 24) are never used.
  const KICKS = { hook: [[0, 6, 11, 16, 19, 27], [0, 3, 10, 16, 22, 27], [0, 7, 10, 16, 23, 26]],
                  verse: [[0, 10, 16, 26], [0, 11, 16, 22, 27], [0, 6, 16, 27]] };
  const SALT = { kick: 11, hat: 23, bass: 37, lead: 41, prog: 67, key: 71 };

  // A small seeded generator (mulberry32), one stream per part so a part's choices never shift another's.
  function rngOf(seed, salt) {
    let a = ((seed >>> 0) ^ Math.imul(salt, 0x9E3779B1)) >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const pick = (r, list) => list[Math.floor(r() * list.length) % list.length];
  function normalise(o) {
    o = o || {};
    const feel = PROGS[o.feel] ? o.feel : 'emotional';
    const bpm = TEMPOS.includes(+o.bpm) ? +o.bpm : 140;
    const seed = Number.isFinite(+o.seed) && +o.seed > 0 ? Math.floor(+o.seed) % 1000000 : 1;
    const key = Number.isInteger(o.key) && o.key >= 0 && o.key < 12 ? o.key : Math.floor(rngOf(seed, SALT.key)() * 12);
    return { seed, feel, bpm, key };
  }
  const sectionAt = bar => SECTIONS.findIndex(([, f, n]) => bar >= f && bar < f + n);

  function score(opts) {
    const { seed, feel, bpm, key } = normalise(opts);
    const prog = PROGS[feel][Math.floor(rngOf(seed, SALT.prog)() * 2) % 2];
    const chord = bar => prog[bar % 4];
    const P = { kick: [], snare: [], clap: [], hat: [], openhat: [], bass: [], pad: [], lead: [], counter: [] };
    const bassOf = bar => { let p = 24 + ((key + chord(bar)[0]) % 12); if (p < 29) p += 12; return p; };   // F1 to E2

    // Drums and 808: full from bar 9 (index 8) to bar 60 (index 59); bars 61-64 have none.
    const rk = rngOf(seed, SALT.kick), rb = rngOf(seed, SALT.bass);
    const secKick = SECTIONS.map(([n]) => pick(rk, n === 'Verse' ? KICKS.verse : KICKS.hook));
    let prevP = null;
    for (let bar = 8; bar < 60; bar += 2) {
      const si = sectionAt(bar), steps = secKick[si === 4 ? 3 : si], b0 = bar * 4;
      for (const st of steps) P.kick.push({ b: b0 + st / 4, v: st % 16 === 0 ? 1 : 0.85 });
      // the 808 follows the kick: each hit holds to the next; the phrase's last note slides into the next phrase's root
      const notes = steps.map((st, i) => ({ b: b0 + st / 4, d: ((i + 1 < steps.length ? steps[i + 1] : 32) - st) / 4, bar: bar + (st >= 16 ? 1 : 0) }));
      notes.forEach((n, i) => {
        let p = bassOf(n.bar), g = null;
        if (i === notes.length - 1) {
          const from = prevP != null ? prevP : p; let to = bassOf(n.bar + 1);
          if (to === from) to = from + 12 <= 52 ? from + 12 : from - 12;
          p = to; g = from;
        } else if (prevP != null && prevP !== p && rb() < 0.3) g = prevP;
        const e = { b: n.b, d: Math.min(3, n.d), p, v: 0.92 + 0.08 * rb() };
        if (g != null && g !== p) { e.g = g; e.gd = (0.06 + 0.06 * rb()) * bpm / 60; }
        P.bass.push(e); prevP = p;
      });
    }
    for (let bar = 8; bar < 60; bar++) {
      P.snare.push({ b: bar * 4 + 2, v: 1 });
      const si = sectionAt(bar);
      if (si !== 2 || bar % 2 === 1) P.clap.push({ b: bar * 4 + 2, v: 0.8 });
    }

    // Hats: eighths in the hooks, sixteenths in the verse, eighths in bars 5-8 of the intro; a roll finer than a
    // sixteenth in every two bars from bar 9 to bar 56: 32nds or sixteenth triplets, and 64th ratchets on each
    // section's last beat; the level rises through a roll.
    const rh = rngOf(seed, SALT.hat), hat = new Map();
    const put = (b, v, roll) => { hat.set(+b.toFixed(6), roll ? { b, v, roll } : { b, v }); };
    for (let bar = 4; bar < 60; bar++) {
      const si = sectionAt(bar), sub = si === 2 ? 0.25 : 0.5, b0 = bar * 4;
      for (let x = 0; x < 4 - 1e-9; x += sub) { if (bar === 7 && x >= 2) break; put(b0 + x, x % 1 === 0 ? 0.8 : 0.55); }
    }
    const roll = (start, len, kind) => {
      const gap = kind === '64' ? 1 / 16 : kind === 't' ? 1 / 6 : 1 / 8, n = Math.round(len / gap);
      for (const k of [...hat.keys()]) if (k >= start - 1e-9 && k < start + len - 1e-9) hat.delete(k);
      for (let i = 0; i < n; i++) put(start + i * gap, 0.4 + 0.5 * i / Math.max(1, n - 1), kind);
    };
    roll(30, 1, '32');                                                  // into the hook: bar 8 beat 3, then silence
    for (let w = 4; w < 28; w++) {
      const b0 = w * 8, last = [11, 19, 27].includes(w);
      if (last) { roll(b0 + 7, 1, '64'); continue; }
      const kind = w === 4 ? '32' : w === 5 ? 't' : (rh() < 0.5 ? '32' : 't');
      const at = pick(rh, [3, 7, 7, 5]);
      roll(b0 + at, kind === '32' && rh() < 0.4 ? 0.5 : 1, kind);
      const si = sectionAt(w * 2);
      if (si !== 2 && at !== 3) P.openhat.push({ b: b0 + 3.5, v: 0.6 });
    }
    P.hat = [...hat.values()].sort((a, c) => a.b - c.b);

    // Pad: the bar's chord, voiced around middle C, through all 64 bars; it fades over the outro.
    for (let bar = 0; bar < BARS; bar++) {
      const [off, q] = chord(bar), root = 48 + ((key + off) % 12), si = sectionAt(bar);
      const ps = QUAL[q].map(iv => { let m = root + iv; while (m < 53) m += 12; while (m > 72) m -= 12; return m; }).sort((a, c) => a - c);
      const v = si === 4 ? 0.55 * (1 - (bar - 56) / 9) : si === 2 ? 0.45 : 0.55;
      P.pad.push({ b: bar * 4, d: 4, ps, v: +v.toFixed(4) });
    }

    // Lead: a two-bar motif in the key, snapped to the bar's chord on the strong sixteenths; the intro and hooks play
    // it whole, the verse answers every other two bars, the second hook adds a line an octave up, the outro fades.
    const rl = rngOf(seed, SALT.lead), scale = SCALE[feel];
    const density = feel === 'dreamy' ? 5 : feel === 'dark' ? 6 : 7;
    const slots = [0, 3, 6, 8, 10, 11, 14, 16, 19, 22, 24, 26, 28];
    const chosen = new Set([0, 16]); while (chosen.size < density) chosen.add(pick(rl, slots));
    const motif = [...chosen].sort((a, c) => a - c).map((st, i, arr) => ({ st, len: Math.max(2, Math.min(6, (arr[i + 1] != null ? arr[i + 1] : 32) - st)), deg: 0 }));
    let deg = pick(rl, [2, 4, 7]); motif.forEach(m => { m.deg = deg; deg = Math.max(0, Math.min(11, deg + pick(rl, [-2, -1, 1, 2, 1, -1]))); });
    const leadRoot = 60 + key < 62 ? 72 + key : 60 + key;              // the key's root between D4 and C#5
    const pitchOf = d => leadRoot + scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);
    const snap = (m, bar) => { const [off, q] = chord(bar), pcs = QUAL[q].map(iv => (key + off + iv) % 12); let best = m, bd = 99;
      for (let x = m - 2; x <= m + 2; x++) { const pc = ((x % 12) + 12) % 12; if (pcs.includes(pc) && Math.abs(x - m) < bd) { bd = Math.abs(x - m); best = x; } } return best; };
    for (let bar = 0; bar < BARS; bar += 2) {
      const si = sectionAt(bar), unit = (bar >> 1) % 4;
      if (si === 2 && unit % 2 === 1) continue;                         // the verse leaves room every other two bars
      const vary = unit === 3;
      motif.forEach((m, i) => {
        const b = bar * 4 + m.st / 4, inBar = bar + (m.st >= 16 ? 1 : 0);
        let d = m.deg + (vary && i >= motif.length - 2 ? (i % 2 ? 2 : -1) : 0);
        let p = pitchOf(d); if (m.st % 8 === 0) p = snap(p, inBar);
        let v = si === 2 ? 0.6 : si === 4 ? 0.7 * (1 - (bar - 56) / 9) : 0.75;
        P.lead.push({ b, d: m.len / 4, p, v: +v.toFixed(4) });
        if (si === 3 && m.st % 8 === 0) P.counter.push({ b, d: Math.max(m.len, 4) / 4, p: p + 12, v: 0.45 });
      });
    }
    for (const k of Object.keys(P)) P[k].sort((a, c) => a.b - c.b);
    return {
      v: VERSION, seed, feel, bpm, key, keyName: KEYS[key], bars: BARS,
      sections: SECTIONS.map(([name, from, bars]) => ({ name, from, bars })),
      prog: prog.map(([off, q]) => KEYS[(key + off) % 12] + (q[0] === 'm' ? 'm' : '') + q.slice(1)),
      lengthSec: BARS * 4 * 60 / bpm,
      name: 'Aura beat ' + seed + ' - ' + KEYS[key] + ' minor ' + bpm + 'bpm.wav',
      parts: P,
    };
  }


  // ---- the render: Aura's own voices into an OfflineAudioContext ----------------------------------------------------
  // No compressor or limiter anywhere (they look ahead, so they delay what passes through); the finished render is
  // scaled by one factor to a peak of -1 dBFS. Noise and the reverb's impulse come from the seed, so a score renders to
  // the same samples every time. `only` renders a list of parts (the checks hear one part at a time).
  const TAIL = 2, PEAK = Math.pow(10, -1 / 20), PIECE_BARS = 4, PIECE_TAIL = 3.5, PIECE_LEAD = 2048;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const DRIVE = { dark: 3.2, emotional: 2.4, dreamy: 1.8 };
  function driveCurve(k) { const n = 2048, c = new Float32Array(n), norm = Math.tanh(k); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(k * x) / norm; } return c; }
  function noiseBuffer(ctx, seed, secs) { const r = rngOf(seed, 97), n = Math.round(secs * ctx.sampleRate), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = r() * 2 - 1; return b; }
  function impulse(ctx, seed, secs) { const r = rngOf(seed, 101), n = Math.round(secs * ctx.sampleRate), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (r() * 2 - 1) * Math.pow(1 - i / n, 3.2); } return b; }

  async function render(sc, opts) {
    opts = opts || {};
    const rate = opts.rate || 48000, only = opts.only ? new Set([].concat(opts.only)) : null, want = k => !only || only.has(k);
    const spb = 60 / sc.bpm, len = Math.round(sc.lengthSec * rate) + TAIL * rate, T = b => b * spb;
    const rn = rngOf(sc.seed, 131), P = sc.parts, voice = sc.feel === 'dark' ? 'bell' : sc.feel === 'dreamy' ? 'keys' : 'pluck';
    // The music's filter, by absolute time: opened from a filtered intro into the first hook, closed again over the outro.
    const mlpAt = x => x <= 0 ? 900 : x < T(32) ? 900 * Math.pow(14000 / 900, x / T(32)) : x < T(224) ? 14000
      : x < T(256) ? 14000 * Math.pow(1200 / 14000, (x - T(224)) / (T(256) - T(224))) : 1200;
    // One graph: its own context and only the buses it needs (the 808's has the 808 bus; a piece has the rest). A is its
    // start in the beat (seconds, on a render block of the whole).
    function piece(n, A, is808) {
      const ctx = new OfflineAudioContext(2, n, rate), g = { ctx };
      const out = ctx.createGain(); out.gain.value = 1; out.connect(ctx.destination);
      if (is808) {
        // the 808's own bus: gain into the saturator (4x oversampled), then a gentle top cut
        g.b808 = ctx.createGain(); g.b808.gain.value = 0.9;
        const sat = ctx.createWaveShaper(); sat.curve = driveCurve(DRIVE[sc.feel] || 2.4); sat.oversample = '4x';
        const b808lp = ctx.createBiquadFilter(); b808lp.type = 'lowpass'; b808lp.frequency.value = 5200; b808lp.Q.value = 0.5;
        const b808out = ctx.createGain(); b808out.gain.value = 0.62; g.b808.connect(sat); sat.connect(b808lp); b808lp.connect(b808out); b808out.connect(out);
        return g; }
      g.noise = noiseBuffer(ctx, sc.seed, 1.5);
      g.drums = ctx.createGain(); g.drums.gain.value = 0.9; g.drums.connect(out);
      g.verb = ctx.createConvolver(); g.verb.normalize = true; g.verb.buffer = impulse(ctx, sc.seed, 2.2);
      const verbBack = ctx.createGain(); verbBack.gain.value = 0.32; g.verb.connect(verbBack); verbBack.connect(out);
      // the music (pad, lead, counter-line) through the filter's sweep, as the whole beat has it from this piece's start
      g.music = ctx.createGain(); g.music.gain.value = 0.55;
      const mlp = ctx.createBiquadFilter(); mlp.type = 'lowpass'; mlp.Q.value = 0.7; const f = mlp.frequency;
      f.setValueAtTime(mlpAt(A), 0);
      if (A < T(32)) f.exponentialRampToValueAtTime(14000, T(32) - A);
      if (A < T(224)) f.setValueAtTime(14000, Math.max(0, T(224) - A));
      if (A < T(256)) f.exponentialRampToValueAtTime(1200, T(256) - A);
      g.music.connect(mlp); mlp.connect(out);
      const mverb = ctx.createGain(); mverb.gain.value = 0.5; mlp.connect(mverb); mverb.connect(g.verb);
      // a dotted-eighth echo on the lead
      const dly = ctx.createDelay(2); dly.delayTime.value = T(0.75); const fb = ctx.createGain(); fb.gain.value = 0.32;
      const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 3800; g.dsend = ctx.createGain(); g.dsend.gain.value = 0.22;
      g.dsend.connect(dly); dly.connect(dlp); dlp.connect(fb); fb.connect(dly); dlp.connect(g.music);
      return g; }
    // A gain is at full until its first instruction; a note's source can begin a sample before an instruction placed at
    // the same time (floating point), and that one raw sample was the loudest in the beat (2026-12-07). So it starts silent.
    const env = (gn, t, peak, a, d) => { gn.gain.value = 0; gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(peak, t + a); gn.gain.exponentialRampToValueAtTime(0.0008, t + a + d); };
    const noiseHit = (g, t, dur, type, f, q, peak, a, d, dest, pan) => { const ctx = g.ctx;
      const src = ctx.createBufferSource(); src.buffer = g.noise; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const gn = ctx.createGain(); env(gn, t, peak, a, d); src.connect(fl); fl.connect(gn);
      if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; gn.connect(p); p.connect(dest); } else gn.connect(dest);
      src.start(t, rn() * 1.2, dur); src.stop(t + dur); return gn; };
    // Every note: its start in the beat (seconds) and a maker that builds it into a piece's graph at time t there.
    const items = [], add = (at, make, whole) => items.push({ at, make, whole: !!whole });
    if (want('kick')) for (const e of P.kick) add(T(e.b), (g, t) => { const ctx = g.ctx, o = ctx.createOscillator(), gn = ctx.createGain();
      o.frequency.value = 165; o.frequency.setValueAtTime(165, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.09); env(gn, t, 0.95 * e.v, 0.002, 0.26);
      o.connect(gn); gn.connect(g.drums); o.start(t); o.stop(t + 0.32); noiseHit(g, t, 0.012, 'highpass', 2500, 0.7, 0.18 * e.v, 0.0005, 0.008, g.drums); });
    if (want('snare')) for (const e of P.snare) add(T(e.b), (g, t) => { const ctx = g.ctx;
      const sg = noiseHit(g, t, 0.26, 'bandpass', 1900, 0.8, 0.55 * e.v, 0.001, 0.19, g.drums); const s2 = ctx.createGain(); s2.gain.value = 0.2; sg.connect(s2); s2.connect(g.verb);
      const o = ctx.createOscillator(), gn = ctx.createGain(); o.type = 'triangle'; o.frequency.value = 190; o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(150, t + 0.08);
      env(gn, t, 0.4 * e.v, 0.001, 0.1); o.connect(gn); gn.connect(g.drums); o.start(t); o.stop(t + 0.14); });
    if (want('clap')) for (const e of P.clap) add(T(e.b), (g, t) => {
      for (const [dt, lv] of [[0, 0.5], [0.011, 0.45], [0.022, 0.6]]) noiseHit(g, t + dt, dt === 0.022 ? 0.2 : 0.02, 'bandpass', 1250, 1.1, lv * e.v, 0.0008, dt === 0.022 ? 0.15 : 0.012, g.drums); });
    if (want('hat')) for (const e of P.hat) add(T(e.b), (g, t) => { const d = e.roll ? 0.022 : 0.042;
      noiseHit(g, t, d + 0.02, 'highpass', 7200, 0.9, 0.3 * e.v, 0.0008, d, g.drums, e.roll ? 0.12 : -0.08); });
    if (want('openhat')) for (const e of P.openhat) add(T(e.b), (g, t) => noiseHit(g, t, 0.34, 'highpass', 6500, 0.8, 0.26 * e.v, 0.002, 0.28, g.drums, 0.15));
    if (want('bass')) for (const e of P.bass) add(T(e.b), (g, t) => { const ctx = g.ctx;
      const dur = T(e.d), o = ctx.createOscillator(), o2 = ctx.createOscillator(), gn = ctx.createGain(), g2 = ctx.createGain();
      for (const [osc, mul] of [[o, 1], [o2, 2]]) {
        osc.frequency.value = hz(Number.isFinite(e.g) ? e.g : e.p) * mul;   // every parameter starts at its note's first value
        if (Number.isFinite(e.g)) { osc.frequency.setValueAtTime(hz(e.g) * mul, t); osc.frequency.exponentialRampToValueAtTime(hz(e.p) * mul, t + T(e.gd)); }
        else osc.frequency.setValueAtTime(hz(e.p) * mul, t);
      }
      gn.gain.value = 0; gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.9 * e.v, t + 0.004); gn.gain.setTargetAtTime(0.55 * e.v, t + 0.004, 0.9);
      gn.gain.setValueAtTime(0.55 * e.v, t + dur); gn.gain.linearRampToValueAtTime(0, t + dur + 0.05);
      g2.gain.value = 0.12; o.connect(gn); o2.connect(g2); g2.connect(gn); gn.connect(g.b808);
      o.start(t); o2.start(t); o.stop(t + dur + 0.06); o2.stop(t + dur + 0.06); }, true);   // whole: one saturator hears every 808 note
    if (want('pad')) for (const e of P.pad) add(T(e.b), (g, t) => { const ctx = g.ctx, dur = T(e.d);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500; f.Q.value = 0.4; const gn = ctx.createGain();
      gn.gain.value = 0; gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.1 * e.v, t + 0.35); gn.gain.setValueAtTime(0.1 * e.v, t + dur - 0.05); gn.gain.linearRampToValueAtTime(0, t + dur + 0.5);
      f.connect(gn); gn.connect(g.music);
      e.ps.forEach(m => { for (const det of [-7, 7]) { const o = ctx.createOscillator(), p = ctx.createStereoPanner(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det;
        p.pan.value = det < 0 ? -0.45 : 0.45; o.connect(p); p.connect(f); o.start(t); o.stop(t + dur + 0.55); } }); });
    const lead = (g, t, e) => { const ctx = g.ctx, lv = e.v, f0 = hz(e.p), gn = ctx.createGain();
      if (voice === 'bell') { const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(); m.frequency.value = f0 * 3.5;
        mg.gain.value = f0 * 2.2; mg.gain.setValueAtTime(f0 * 2.2, t); mg.gain.exponentialRampToValueAtTime(f0 * 0.05, t + 0.6); m.connect(mg); mg.connect(c.frequency); c.frequency.value = f0;
        env(gn, t, 0.22 * lv, 0.002, 1.3); c.connect(gn); c.start(t); m.start(t); c.stop(t + 1.4); m.stop(t + 1.4); }
      else if (voice === 'keys') { const a = ctx.createOscillator(), b = ctx.createOscillator(), bg = ctx.createGain(); a.type = 'triangle'; a.frequency.value = f0; b.frequency.value = f0 * 2; bg.gain.value = 0.3;
        env(gn, t, 0.24 * lv, 0.012, 1.5); a.connect(gn); b.connect(bg); bg.connect(gn); a.start(t); b.start(t); a.stop(t + 1.6); b.stop(t + 1.6); }
      else { const o = ctx.createOscillator(), f = ctx.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f0; f.type = 'lowpass'; f.Q.value = 2;
        f.frequency.value = 4200; f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.28); env(gn, t, 0.17 * lv, 0.002, 0.62);
        o.connect(f); f.connect(gn); o.start(t); o.stop(t + 0.7); }
      gn.connect(g.music); gn.connect(g.dsend); };
    if (want('lead')) for (const e of P.lead) add(T(e.b), (g, t) => lead(g, t, e));
    if (want('counter')) for (const e of P.counter) add(T(e.b), (g, t) => lead(g, t, e));
    items.sort((a, c) => a.at - c.at);
    // Rendered in pieces of PIECE_BARS bars, each a context of its own wired whole before it renders and never touched while
    // it does: WebKit's offline renderer crashed (2026-12-07, a race in its summing junctions) when the graph was changed
    // from JavaScript during a render, which the generator did every 4 s. Each piece renders its notes plus a tail long
    // enough for the reverb, the echo and the releases, and is added into the whole at its own sample. A note sits on the
    // same sample as in one render (the piece starts on a render block of the whole; the note is placed relative to it). The pieces stay
    // small so each render visits few notes (5,000 notes in one graph made a render 89 s long).
    const buf = new AudioBuffer({ length: len, numberOfChannels: 2, sampleRate: rate }), L = buf.getChannelData(0), R = buf.getChannelData(1);
    const pieceSecs = T(4 * (opts.pieceBars || PIECE_BARS)), musicEnd = sc.lengthSec;
    const addIn = (b, off) => { const bl = b.getChannelData(0), br = b.getChannelData(1), m = Math.min(b.length, len - off); for (let i = 0; i < m; i++) { L[off + i] += bl[i]; R[off + i] += br[i]; } };
    // The 808 is rendered whole, in a context of its own wired before it renders: its saturator is not linear, and two
    // notes saturated in two pieces and then added reached twice the level one saturator allows at the join (a peak the
    // music never had; the whole render was scaled down around it). It is ~140 notes, so one graph stays small.
    const whole = items.filter(i => i.whole), rest = items.filter(i => !i.whole);
    if (whole.length) { const g = piece(len, 0, true); for (const it of whole) it.make(g, it.at); addIn(await g.ctx.startRendering(), 0); }
    let next = 0;
    for (let p0 = 0; p0 < musicEnd - 1e-9; p0 += pieceSecs) {
      // a piece starts on a 128-sample render block of the whole: the engines handle a note by its place in the block, so a
      // piece started mid-block rendered its notes differently (-4 dB against one render); on a block, -266 dB (identical)
      // ...and it begins PIECE_LEAD samples before its first note: a note whose modulation starts in a context's first render
      // block rendered differently (the bell's FM, -24 dB at every piece that opens on a note)
      const off = Math.max(0, Math.floor((p0 * rate - PIECE_LEAD) / 128) * 128), A = off / rate, last = p0 + pieceSecs >= musicEnd - 1e-9;
      const n = Math.min(len - off, Math.round((Math.min(p0 + pieceSecs, musicEnd) - A + PIECE_TAIL) * rate)), g = piece(last ? len - off : n, A);
      while (next < rest.length && (last || rest[next].at < p0 + pieceSecs)) { rest[next].make(g, rest[next].at - A); next++; }
      addIn(await g.ctx.startRendering(), off);
    }
    let peak = 0; for (const d of [L, R]) for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; }
    if (peak > 0) { const k = PEAK / peak; for (const d of [L, R]) for (let i = 0; i < d.length; i++) d[i] *= k; }
    return buf;
  }

  window.AuraBeatGen = Object.freeze({ VERSION, KEYS, TEMPOS, FEELS: Object.keys(PROGS), score, render });
})();
