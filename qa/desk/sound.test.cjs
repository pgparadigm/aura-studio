// The desk's hands, with no page around them: stretch, pitch, chops and the finished loop.
//   node --test qa/desk/sound.test.cjs
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const RC = path.join(__dirname, '..', '..', 'rc');
vm.runInThisContext(fs.readFileSync(path.join(RC, 'sampledesk.js'), 'utf8'), { filename: 'sampledesk.js' });
const P = globalThis.AuraSampleDesk.pure;
const song = require('./song.cjs');
let madeSong = null; const made = () => madeSong || (madeSong = song.make());        // one song, made once

// ---------- stretch and pitch ----------
const SR = 44100, sine = (f, len, a = 0.5) => Float32Array.from({ length: Math.round(len * SR) }, (x, i) => a * Math.sin(2 * Math.PI * f * i / SR));
const middle = x => x.subarray(Math.round(x.length * 0.25), Math.round(x.length * 0.75)), rms = x => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length), dB = r => 20 * Math.log10(r);
// The pitch of a steady tone, by asking which frequency fits it best. Good to well under a cent on half a second.
function pitchOf(x, near) { const m = middle(x), fit = f => { let c = 0, s = 0; for (let i = 0; i < m.length; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / m.length), a = 2 * Math.PI * f * i / SR; c += m[i] * w * Math.cos(a); s += m[i] * w * Math.sin(a); } return c * c + s * s; };
  let best = near; for (const step of [2, 0.25, 0.03, 0.004]) { let top = -1, at = best; for (let k = -12; k <= 12; k++) { const v = fit(best + k * step); if (v > top) { top = v; at = best + k * step; } } best = at; } return best; }
const cents = (a, b) => Math.abs(1200 * Math.log2(a / b));
// The break: a stretch that changes the pitch, the level or the balance, or comes out the wrong length.
test('stretched, a note keeps its pitch, its level and its place between the speakers', () => {
  const L = sine(440, 1.6), R = L.map(v => v * 0.25);
  for (const r of [1.5, 0.75, 1.08]) { const [a, b] = P.stretch([L, R], r, SR);
    assert.ok(Math.abs(a.length - L.length * r) <= 1, r + ': ' + a.length + ' samples'); assert.ok(cents(pitchOf(a, 440), 440) < 3, r + ': ' + pitchOf(a, 440).toFixed(2) + ' Hz');
    assert.ok(Math.abs(dB(rms(middle(a)) / rms(L))) < 0.5, r + ': level ' + dB(rms(middle(a)) / rms(L)).toFixed(2) + ' dB'); assert.ok(Math.abs(dB(rms(middle(b)) / rms(middle(a))) + 12.04) < 0.2, r + ': balance moved'); }
  const same = P.stretch([L, R], 1, SR); assert.deepEqual([same[0], same[1]], [L, R]); assert.notEqual(same[0], L);
});

// The break: drums that come out late, doubled or soft.
test('stretched, every drum hit lands where it should and hits as hard', () => {
  const beats = Array.from({ length: 12 }, (x, i) => 0.3 + i * 0.5), k = song.kit(beats, 6.6), edge = (x, t) => { let most = 0, at = 0; const e = i => { let s = 0; for (let q = 0; q < 88; q++) s += (x[i + q] || 0) ** 2; return Math.sqrt(s / 88); };
    for (let i = Math.round((t - 0.03) * SR); i < (t + 0.03) * SR; i += 22) { const up = e(i + 88) - e(i - 132); if (up > most) { most = up; at = (i + 88) / SR; } } return { at, most }; };
  for (const r of [1.3, 0.8]) { const [o] = P.stretch(k, r, SR, 'beat');
    beats.forEach((t, i) => { const a = edge(k[0], t), b = edge(o, t * r); assert.ok(Math.abs(b.at - a.at * r) < 0.006, r + ': hit ' + i + ' is ' + ((b.at - a.at * r) * 1000).toFixed(1) + ' ms out');
      assert.ok(b.most > 0.6 * a.most, r + ': hit ' + i + ' has ' + (100 * b.most / a.most).toFixed(0) + '% of its punch'); }); }
});

// The break: a pitch change that also changes the length, lands between two notes, or folds the top of the sound back down as noise.
test('pitched, a note moves by exactly what he asked and the length stays', () => {
  const x = [sine(440, 1.2)];
  for (const [n, want] of [[3, 523.251], [-5, 329.628], [12, 880]]) { const [o] = P.pitch(x, n, SR); assert.equal(o.length, x[0].length);
    assert.ok(cents(pitchOf(o, want), want) < 3, n + ': ' + pitchOf(o, want).toFixed(2) + ' Hz'); assert.ok(Math.abs(dB(rms(middle(o)) / rms(x[0]))) < 0.5, n + ': level ' + dB(rms(middle(o)) / rms(x[0])).toFixed(2)); }
  const [high] = P.pitch([sine(15000, 0.6)], 12, SR); assert.ok(dB(rms(middle(high)) / rms(sine(15000, 0.6))) < -40, 'a 15 kHz tone came back as ' + dB(rms(middle(high)) / rms(sine(15000, 0.6))).toFixed(0) + ' dB of something else');
  assert.deepEqual(P.pitch(x, 0, SR)[0], x[0]);
});

// ---------- chops ----------
// A plain song with a different note in every bar, so that what sounds in a slot says which chop it came from.
const NOTES = [220, 261.63, 329.63, 392, 440, 523.25, 587.33, 659.26], tones = (bpm, perBar = 1) => { const spb = 60 / bpm, n = Math.round(9 * 4 * spb * SR), x = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR, f = NOTES[Math.floor(t / (4 * spb / perBar)) % 8]; x[i] = 0.3 * Math.sin(2 * Math.PI * f * t); }
  return { ch: [x, x], g: { bpm, one: 0, beats: Array.from({ length: 36 }, (v, i) => i * spb), hits: [] } }; };
// The break: a chop that starts before or after its beat, or more chops than there are pads.
test('it cuts by bar, half bar, beat or hit, and never into more than sixteen', () => {
  const { g } = tones(120), cut = (bar, bars, by, hits = []) => P.chopsOf({ ...g, hits }, { bar, bars, by });
  assert.deepEqual(cut(2, 2, 'bar'), [{ from: 2, to: 4, beats: 4 }, { from: 4, to: 6, beats: 4 }]);
  assert.deepEqual(cut(1, 1, 'beat').map(c => c.from), [0, 0.5, 1, 1.5]); assert.deepEqual(cut(1, 1, 'half').map(c => c.beats), [2, 2]); assert.deepEqual(cut(3, 4, 'whole'), [{ from: 4, to: 12, beats: 16 }]);
  assert.equal(cut(1, 4, 'beat').length, 16); assert.deepEqual([cut(1, 8, 'beat').length, cut(1, 8, 'beat')[0].beats], [16, 2]);
  const hits = [{ t: 2.01, s: 9 }, { t: 2.49, s: 5 }, { t: 2.752, s: 7 }, { t: 3.5, s: 2 }, { t: 9, s: 9 }], h = cut(2, 1, 'hit', hits);
  assert.deepEqual(h.map(c => c.beats), [1, 0.5, 1.5, 1]); assert.ok(Math.abs(h[2].from - 2.752) < 0.006); assert.equal(h[0].from, 2); assert.equal(h[3].to, 4);
  assert.ok(cut(1, 8, 'hit', Array.from({ length: 60 }, (x, i) => ({ t: i * 0.25 + 0.01, s: i % 7 }))).length <= 16);
});

// ---------- the finished loop ----------
const flipOf = (o, src) => { const f = { bar: 1, bars: 4, by: 'bar', semis: 0, speed: 1, ...o }, cuts = P.chopsOf(src.g, f); return { f, r: P.renderFlip({ ...f, slots: o.slots || cuts.map((c, i) => ({ c: i })) }, cuts, { parts: { melody: src.ch }, sr: SR, bpm: o.at || src.g.bpm }) }; };
// Which of the notes sounds in slot i of `of`: the one that fits it best, 0 for silence, -1 when none of them really does.
const slotTone = (r, i, of) => { const w = r.loop / of, m = middle(r.ch[0].subarray(Math.round(i * w), Math.round((i + 1) * w))), level = rms(m); if (level < 1e-3) return 0;
  const fit = f => { let c = 0, s = 0; for (let k = 0; k < m.length; k += 4) { const a = 2 * Math.PI * f * k / SR; c += m[k] * Math.cos(a); s += m[k] * Math.sin(a); } return Math.hypot(c, s) * 8 / m.length / Math.SQRT2 / level; };
  const best = [110, ...NOTES, ...NOTES.map(f => f * 2)].map(f => [fit(f), f]).sort((x, y) => y[0] - x[0])[0]; return best[0] > 0.9 ? best[1] : -1; };
// The break: a loop a few samples short, which slides against his beat a little more every time round.
test('a loop is whole bars at his tempo, to the sample, and joins its own start', () => {
  const s = tones(92);
  for (const at of [92, 100, 87]) { const { r } = flipOf({ at, bars: 2 }, s), want = Math.round(2 * 240 / at * SR); assert.deepEqual([r.bars, r.loop], [2, want]); assert.equal(r.ch.length, 2); assert.ok(r.ch[0].length > r.loop + 0.05 * SR, 'nothing after the end of the loop');
    const x = r.ch[0]; let step = 0; for (let i = 1; i < r.loop; i++) step = Math.max(step, Math.abs(x[i] - x[i - 1])); assert.ok(Math.abs(x[r.loop - 1] - x[0]) <= step * 1.05, at + ': the join jumps by ' + Math.abs(x[r.loop - 1] - x[0]).toFixed(3) + ', the sound by ' + step.toFixed(3));
    assert.ok(Math.abs(x[r.loop + 10] - x[10]) < 1e-6); }
});

// The break: chops in the wrong order, a rest filled in, or a pitch or a reverse landing on the wrong one.
test('chops play in the order he set, each with its own pitch and direction, and rests are silent', () => {
  const s = tones(120), T = (o, n) => { const { r } = flipOf(o, s); return Array.from({ length: n }, (x, i) => slotTone(r, i, n)); };
  assert.deepEqual(T({}, 4), [NOTES[0], NOTES[1], NOTES[2], NOTES[3]]);
  assert.deepEqual(T({ slots: [{ c: 2 }, { c: 0 }, { rest: 4 }, { c: 1 }] }, 4), [NOTES[2], NOTES[0], 0, NOTES[1]]);
  assert.deepEqual(T({ slots: [{ c: 0, semis: 12 }, { c: 0 }] }, 2), [440, 220]); assert.deepEqual(T({ bars: 1, semis: -12, slots: [{ c: 0 }] }, 1), [110]);
  assert.equal(flipOf({ bars: 2, speed: 0.5 }, s).r.bars, 4); assert.equal(flipOf({ bars: 2, speed: 2 }, s).r.bars, 1); assert.equal(flipOf({ bars: 1, by: 'beat', slots: [{ c: 0 }, { c: 1 }, { c: 2 }] }, s).r.bars, 1);
  const up = { ch: [Float32Array.from({ length: 2 * SR }, (x, i) => 0.4 * (i / (2 * SR)) * Math.sin(i / 9))], g: s.g }, half = r => rms(r.ch[0].subarray(0, r.loop / 2)) / rms(r.ch[0].subarray(r.loop / 2, r.loop));
  assert.ok(half(flipOf({ bars: 1, slots: [{ c: 0 }] }, up).r) < 0.5); assert.ok(half(flipOf({ bars: 1, slots: [{ c: 0, rev: true }] }, up).r) > 2, 'not reversed');
});
// The break: chops that go nowhere, treated anyway: at the song's own tempo a loop should be the recording itself.
test('at the same tempo and pitch, the loop is the recording, untouched', () => {
  const s = made(), g = P.listen(s.mix, s.sr, 92), f = { bar: 9, bars: 4, by: 'beat' }, cuts = P.chopsOf({ ...g, bpm: 92 }, f), r = P.renderFlip({ ...f, slots: cuts.map((c, i) => ({ c: i })) }, cuts, { parts: { drums: s.parts.drums, bass: s.parts.bass }, sr: s.sr, bpm: 92 });
  const a = Math.round(cuts[0].from * s.sr); let worst = 0; for (let i = 0; i < r.loop - 500; i++) worst = Math.max(worst, Math.abs(r.ch[0][i] - s.parts.drums[0][a + i] - s.parts.bass[0][a + i])); assert.ok(worst < 1e-3, 'differs by ' + worst);
});
