// A song made for testing, with every answer known: its beats, bars, key, parts, lead phrases and ad-libs. No recording is used.
//   const song = require('./song.cjs').make({ bpm: 92 });   song.parts.drums → [Float32Array, Float32Array], song.mix = the sum of the parts
'use strict';
const TAU = 2 * Math.PI;
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

function make({ sr = 44100, bpm = 92, bars = 20, start = 0.5, seed = 7, adlibs = true, tail = 0.7, sameBars = [9, 13, 4], room = 0, voiceOnly = false, said = 0, breath = false } = {}) {
  const r = rng(seed), spb = 60 / bpm, dur = start + bars * 4 * spb + tail, n = Math.round(dur * sr), at = beat => start + beat * spb;
  const stereo = () => [new Float32Array(n), new Float32Array(n)], parts = { drums: stereo(), bass: stereo(), melody: stereo(), lead: stereo(), adlibs: stereo() };
  const put = (p, t0, len, fn, l = 1, rr = 1) => { const a = Math.round(t0 * sr), m = Math.min(n - a, Math.round(len * sr)); for (let i = 0; i < m; i++) { const v = fn(i / sr, i); p[0][a + i] += v * l; p[1][a + i] += v * rr; } };
  const edge = (t, len, up = 0.01, down = 0.03) => Math.min(1, t / up, Math.max(0, (len - t) / down));
  // Bars that play the same thing: by default 9 to 12 come back as 13 to 16, and no other bar is like another.
  // Every other bar gets a chord of its own: the seven chords of A minor, each in three positions, none used twice.
  const [first, again, count] = sameBars, scale = [57, 59, 60, 62, 64, 65, 67], note = i => scale[i % 7] + 12 * Math.floor(i / 7), chords = [], plan = [];
  for (let i = 0; i < 7; i++) chords.push([note(i), note(i + 2), note(i + 4)], [note(i + 2) - 12, note(i + 4) - 12, note(i)], [note(i + 4) - 12, note(i), note(i + 2)]);
  for (let b = 1; b <= bars; b++) { const copy = b >= again && b < again + count ? plan[first + (b - again) - 1] : null;
    plan.push(copy || { chord: chords.splice(Math.floor(r() * chords.length), 1)[0], tune: [0, 1, 2, 3, 4, 5, 6, 7].map(() => Math.floor(r() * 5)), kicks: [0, 1, 2, 3, 4, 5, 6, 7].filter(i => i === 0 || r() < 0.32) }); }
  const noise = rng(seed + 1);
  if (!voiceOnly) plan.forEach((p, b) => {
    const t = at(b * 4);
    for (const k of p.kicks) put(parts.drums, t + k * spb / 2, 0.22, x => 0.8 * Math.exp(-x * 16) * Math.sin(TAU * (48 * x + 60 / 22 * (1 - Math.exp(-x * 22)))));
    for (const s of [1, 3]) put(parts.drums, t + s * spb, 0.18, x => Math.exp(-x * 24) * (0.45 * (noise() * 2 - 1) + 0.3 * Math.sin(TAU * 190 * x)));
    for (let h = 0; h < 8; h++) put(parts.drums, t + h * spb / 2, 0.05, x => 0.11 * Math.exp(-x * 90) * (noise() * 2 - 1), 0.8, 1);
    for (const k of p.kicks) put(parts.bass, t + k * spb / 2, spb * 0.45, x => 0.33 * edge(x, spb * 0.45) * (Math.sin(TAU * hz(p.chord[0] - 24) * x) + 0.25 * Math.sin(TAU * 2 * hz(p.chord[0] - 24) * x)));
    for (const c of p.chord) for (const h of [1, 2, 3]) put(parts.melody, t, 4 * spb, x => 0.06 / h * edge(x, 4 * spb) * Math.sin(TAU * hz(c) * h * x + h), 1, 0.8);
    p.tune.forEach((k, i) => put(parts.melody, t + i * spb / 2, spb / 2, x => 0.13 * edge(x, spb / 2) * Math.exp(-x * 4) * Math.sin(TAU * hz([69, 72, 74, 76, 79][k]) * x), 0.7, 1));
  });
  // A voice: a sawtooth with a little vibrato, shaped by two vowel peaks. `room` is what a real voice always has around it.
  const voice = (p, t0, len, midi, level, l, rr, vowel = 700) => { let ph = 0; const drift = r() * 6, f0 = hz(midi), tone = [];
    for (let h = 1; h * f0 < 6000; h++) tone.push(1 / h * (0.25 + Math.exp(-(((h * f0 - vowel) / 260) ** 2)) + 0.7 * Math.exp(-(((h * f0 - 2600) / 500) ** 2))));
    const wave = Float64Array.from({ length: 4097 }, (x, i) => tone.reduce((s, a, h) => s + a * Math.sin(TAU * (h + 1) * i / 4096), 0));      // one turn of it, read round and round
    put(p, t0, len, x => { ph += f0 * (1 + 0.006 * Math.sin(TAU * 5.3 * x + drift)) / sr; const w = (ph - Math.floor(ph)) * 4096, i = w | 0; return level * edge(x, len, 0.02, 0.05) * (wave[i] + (w - i) * (wave[i + 1] - wave[i])); }, l, rr); };
  const phrases = [], ads = [];
  const sing = (bar, beats) => { const t0 = at((bar - 1) * 4), step = spb / 2; for (let i = 0; i < beats * 2; i++) voice(parts.lead, t0 + i * step, step * 0.96, [57, 60, 62, 64][Math.floor(r() * 4)], 0.3, 1, 1); phrases.push({ from: t0, to: t0 + beats * spb - step * 0.04 }); };
  [5, 7, 9, 11].forEach(b => sing(b, 5));
  // The lead stops for 0.24 s in the middle of every phrase, with a quiet consonant of 0.14 s in the stop, 12 dB under it.
  if (breath) for (const p of phrases) { const m = (p.from + p.to) / 2, z = Math.round((m - 0.12) * sr), len = Math.round(0.24 * sr), a = Math.round(p.from * sr); let e = 0; for (let i = a; i < z; i++) e += parts.lead[0][i] ** 2; const level = Math.sqrt(e / (z - a)) * 10 ** (-12 / 20) * Math.sqrt(3);
    for (const c of parts.lead) for (let i = 0; i < len; i++) c[z + i] *= Math.max(0, 1 - i / 200, 1 - (len - i) / 200); put(parts.lead, m - 0.07, 0.14, t => level * edge(t, 0.14, 0.01, 0.01) * (r() * 2 - 1)); }
  const adlib = (bar, beat, len, l, rr, level, how) => { const t0 = at((bar - 1) * 4 + beat); voice(parts.adlibs, t0, len * spb, 67, level, l, rr, 900); ads.push({ from: t0, to: t0 + len * spb, how }); };
  if (adlibs) { [5, 7, 9].forEach(b => adlib(b, 6, 1.25, 1, 1, 0.12, 'gap'));                    // quiet replies, in the gaps after three phrases
    adlib(7, 1, 1, 1, 0.22, 0.17, 'side'); adlib(11, 2, 1, 0.22, 1, 0.17, 'side');                // shouts off to one side, over the lead
    // Said, not sung: the replies start at the level `said` (the lead is at 0.3) and are 15 dB down by their end, as a spoken "yeah" is.
    if (said) for (const a of ads.filter(a => a.how === 'gap')) for (const c of parts.adlibs) for (let i = Math.round(a.from * sr), z = Math.round(a.to * sr), k = i; k < z; k++) c[k] *= said / 0.12 * 10 ** (-0.75 * (k - i) / (z - i)); }
  // A room: a short, wide, dying echo around everything sung, as every finished record has. `room` is its level next to the voice.
  if (room) { const echo = rng(seed + 9), taps = [0, 1].map(() => Array.from({ length: 60 }, () => { const t = 0.012 + echo() * 0.5; return [Math.round(t * sr), (echo() < 0.5 ? -1 : 1) * Math.exp(-t * 7) * room]; }));
    for (const k of ['lead', 'adlibs']) { const [l, rr] = parts[k], dry = l.map((v, i) => (v + rr[i]) / 2); let from = 0, to = n; while (from < n && !dry[from]) from++; while (to > from && !dry[to - 1]) to--;
      for (const c of [0, 1]) { const out = parts[k][c]; for (const [d, g] of taps[c]) for (let i = from, end = Math.min(to, n - d); i < end; i++) out[i + d] += g * dry[i]; } } }
  const sum = names => { const o = stereo(); for (const k of names) for (const c of [0, 1]) for (let i = 0; i < n; i++) o[c][i] += parts[k][c][i]; return o; };
  // Nothing clips: the whole song is brought to a peak of 0.89, every part by the same amount, so the parts still add up to it.
  const loud = sum(['drums', 'bass', 'melody', 'lead', 'adlibs']); let peak = 0; for (const c of loud) for (const v of c) peak = Math.max(peak, Math.abs(v));
  for (const p of Object.values(parts)) for (const c of p) for (let i = 0; i < n; i++) c[i] *= 0.89 / peak;
  parts.vocals = sum(['lead', 'adlibs']); ads.sort((a, b) => a.from - b.from);
  return { sr, bpm, bars, start, spb, dur: n / sr, n, parts, mix: sum(['drums', 'bass', 'melody', 'lead', 'adlibs']), phrases, adlibs: ads, beats: Array.from({ length: bars * 4 }, (x, i) => at(i)), key: 9, mode: 'minor', same: { bar: first, bars: count } };
}

// Only a kit, at the beats given, for songs too long to make in full: a kick on 1 and 3, a snare on 2 and 4, hats between.
function kit(beats, dur, sr = 44100, seed = 3) {
  const o = new Float32Array(Math.round(dur * sr)), noise = rng(seed), put = (t0, len, fn) => { const a = Math.round(t0 * sr); for (let i = 0; i < len * sr && a + i < o.length; i++) if (a + i >= 0) o[a + i] += fn(i / sr); };
  beats.forEach((t, i) => { if (i % 2 === 0) put(t, 0.15, x => 0.7 * Math.exp(-x * 20) * Math.sin(TAU * 60 * x)); else put(t, 0.12, x => 0.4 * Math.exp(-x * 28) * (noise() * 2 - 1));
    put((t + (beats[i + 1] || t + 0.6)) / 2, 0.04, x => 0.12 * Math.exp(-x * 90) * (noise() * 2 - 1)); });
  return [o, o];
}

// 24-bit WAV, for putting a made song through the real import.
function wav(ch, sr) {
  const n = ch[0].length, c = ch.length, b = Buffer.alloc(44 + n * c * 3); b.write('RIFF'); b.writeUInt32LE(36 + n * c * 3, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(c, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * c * 3, 28); b.writeUInt16LE(c * 3, 32); b.writeUInt16LE(24, 34); b.write('data', 36); b.writeUInt32LE(n * c * 3, 40);
  for (let i = 0, o = 44; i < n; i++) for (let k = 0; k < c; k++, o += 3) b.writeIntLE(Math.max(-8388608, Math.min(8388607, Math.round(ch[k][i] * 8388608))), o, 3);
  return b;
}
module.exports = { make, kit, wav, rng, hz };
