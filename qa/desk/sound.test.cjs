// The desk's ear and hands with no page around them: beats, bars, loops, stretch, pitch, chops, ideas and ad-libs.
//   node --test qa/desk/sound.test.cjs
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const RC = path.join(__dirname, '..', '..', 'rc');
vm.runInThisContext(fs.readFileSync(path.join(RC, 'sampledesk.js'), 'utf8'), { filename: 'sampledesk.js' });
const P = globalThis.AuraSampleDesk.pure;
const song = require('./song.cjs');
let madeSong = null; const made = () => madeSong || (madeSong = song.make());        // one song, made once

// ---------- beats and bars ----------
const off = (got, want) => Math.max(...want.map(t => Math.min(...got.map(b => Math.abs(b - t))))) * 1000;      // the worst miss, in ms
// The break: a small error in the tempo that adds up, so that by the end of a song every bar line is somewhere else.
test('every beat of a long song is where it is, though the first guess of its tempo is off', () => {
  const beats = Array.from({ length: 288 }, (x, i) => 1.234 + i * 60 / 92.37), g = P.findBeats(song.kit(beats, beats[287] + 2), 44100, 93.2);
  assert.ok(Math.abs(g.bpm - 92.37) < 0.02, 'tempo ' + g.bpm); assert.equal(g.steady, true);
  assert.ok(off(g.beats, beats) < 12, 'worst beat is ' + off(g.beats, beats).toFixed(1) + ' ms out');
});

// The break: a ruler laid over a song that was played by hand.
test('a song that speeds up and slows down keeps its beats', () => {
  const beats = [0.8]; for (let i = 1; i < 240; i++) beats.push(beats[i - 1] + 60 / (92 + 3 * Math.sin(i / 38)) + 0.004 * Math.sin(i * 7.7));
  const g = P.findBeats(song.kit(beats, beats[239] + 2), 44100, 92);
  assert.equal(g.steady, false); assert.ok(Math.abs(g.bpm - 92) < 1.5, 'tempo ' + g.bpm); assert.ok(off(g.beats, beats) < 25, 'worst beat is ' + off(g.beats, beats).toFixed(1) + ' ms out');
  assert.ok(Math.abs(g.beats.length - 240) <= 4, g.beats.length + ' beats');
});

// The break: bars counted from the wrong beat, so that every "bar" is two halves of two bars.
test('bar one is found, and he can move it', () => {
  const s = made(), g = P.listen(s.mix, s.sr, 92.4);
  assert.ok(Math.abs(g.bpm - 92) < 0.03, 'tempo ' + g.bpm); assert.ok(off(g.beats, s.beats) < 12);
  assert.ok(Math.abs(P.barTime(g, 1) - s.start) < 0.012, 'bar 1 at ' + P.barTime(g, 1)); assert.ok(Math.abs(P.barTime(g, 9) - s.beats[32]) < 0.012); assert.equal(P.barCount(g), 20);
  assert.ok(Math.abs(P.barTime({ ...g, one: g.one + 1 }, 1) - s.beats[1]) < 0.012);
  const swapped = P.listen(s.mix.map(c => c.slice(Math.round((s.start + 3 * s.spb) * s.sr))), s.sr, 92.4);      // the same song, cut so that it starts on the last beat of a bar
  assert.ok(Math.abs(P.barTime(swapped, 1) - s.spb) < 0.012, 'bar 1 at ' + P.barTime(swapped, 1));
});

// The break: "bars 9 to 12" cut from the wrong place, or a time past the end of the song exported as silence.
test('a stretch he named becomes a start and an end in this song', () => {
  const s = made(), g = P.listen(s.mix, s.sr, 92), at = t => { const r = P.stretchOf(P.parseRequest(t).range, g, s.dur); return r.problem || [r.from, r.to]; };
  const same = (t, a, b) => { const r = at(t); assert.ok(Array.isArray(r) && Math.abs(r[0] - a) < 0.015 && Math.abs(r[1] - b) < 0.015, t + ' gave ' + r); }, bar = n => s.start + (n - 1) * 4 * s.spb;
  same('drums', 0, s.dur); same('drums from 0:12 to 0:28', 12, 28); same('drums, bars 9 to 12', bar(9), bar(13)); same('drums in bar 9', bar(9), bar(10)); same('the first 10 seconds', 0, 10); same('first 4 bars', bar(1), bar(5));
  same('last 10 seconds', s.dur - 10, s.dur); same('last 4 bars', bar(17), bar(21)); same('drums after 0:20', 20, s.dur); same('drums until 0:20', 0, 20); same('drums from 0:20 for 2 bars', 20, 20 + 8 * s.spb); same('drums from 0:20 for 5 seconds', 20, 25);
  same('drums from 0:30 to 1:30', 30, s.dur);
  assert.match(at('drums from 1:30 to 1:40'), /The song is 0:53 long/); assert.match(at('drums, bars 30 to 40'), /has 20 bars/);
});

const add = (s, names) => [0, 1].map(c => s.parts[names[0]][c].map((v, i) => names.slice(1).reduce((a, k) => a + s.parts[k][c][i], v)));
// The break: a loop that was picked because it came first, or because it was loud. In the made song bars 9 to 12 come back exactly as
// 13 to 16 once the voice is out, so a loop is right when all of it lies in one of the two.
test('the best bars for a loop are the ones that come back', () => {
  const s = made(), g = P.listen(s.mix, s.sr, 92), music = P.hear(add(s, ['drums', 'bass', 'melody']), s.sr, g), right = (b, n) => (b >= 9 && b + n <= 13) || (b >= 13 && b + n <= 17);
  for (const n of [1, 2, 4]) { const b = P.bestLoops(g, music, n)[0].bar; assert.ok(right(b, n), n + ' bars: picked bar ' + b); }
  const four = P.bestLoops(g, g.heard, 4); assert.ok(right(four[0].bar, 4), 'with the voice in: picked bar ' + four[0].bar);
  assert.ok(four.length === 3 && four[0].score >= four[1].score && four.every((x, i) => four.slice(0, i).every(y => Math.abs(y.bar - x.bar) >= 4)), 'the runners-up overlap');
  const late = P.bestLoops(g, music, 4, { from: s.beats[4 * 12], to: s.dur }); assert.ok(late.length && late.every(x => x.bar >= 13), 'looked outside the stretch he gave');
  assert.deepEqual(P.bestLoops(g, music, 8, { from: 0, to: 6 }), []);
});
// The same, in another tempo, with the repeat somewhere else.
test('the best bars are found in another song too', () => {
  const s = song.make({ bars: 14, seed: 21, sameBars: [2, 7, 4], bpm: 118 }), m = add(s, ['drums', 'bass', 'melody']), g = P.listen(m, s.sr, 118), b = P.bestLoops(g, g.heard, 4)[0].bar;
  assert.ok([2, 7].includes(b), 'picked bar ' + b);
});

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

// ---------- three ideas ----------
const partsHeard = (s, g, names) => Object.fromEntries(names.map(k => [k, P.hear(Array.isArray(s.parts[k]) ? s.parts[k] : add(s, k === 'instrumental' ? ['drums', 'bass', 'melody'] : ['lead', 'adlibs']), s.sr, g)]));
// The break: an idea that needs a part this song does not have, fills every gap, or says one thing and plays another.
test('three ideas, from this song only, each leaving him room', () => {
  const s = made(), g = P.listen(s.mix, s.sr, 92), check = (names, extra) => { const got = P.ideas({ g, heard: partsHeard(s, g, names), ...extra }); assert.equal(got.length, 3); assert.equal(new Set(got.map(i => JSON.stringify([i.parts, i.bar, i.bars, i.by, i.slots, i.semis, i.speed]))).size, 3); assert.equal(new Set(got.map(i => i.name)).size, 3);
    for (const i of got) { assert.ok(i.parts.length && i.parts.every(p => names.includes(p)), i.name + ' uses ' + i.parts); assert.ok(i.bar >= 1 && i.bar + i.bars - 1 <= 20, i.name + ' bars');
      const cuts = P.chopsOf(g, i), beats = i.slots.reduce((a, x) => a + (x.rest || cuts[x.c].beats), 0), rests = i.slots.reduce((a, x) => a + (x.rest || 0), 0); assert.ok(i.slots.every(x => x.rest || cuts[x.c]), i.name + ' asks for a chop that is not there'); assert.equal(beats % 4, 0, i.name + ' is not whole bars');
      assert.ok(rests / beats >= 0.25 || i.parts.every(p => p === 'drums' || p === 'bass'), i.name + ' leaves no room');
      const t = P.sayIdea(i); assert.match(t, new RegExp(i.bars === 1 ? 'Bar ' + i.bar + '\\b' : 'Bars ' + i.bar + ' to ' + (i.bar + i.bars - 1) + '\\b')); for (const p of i.parts) assert.ok(t.includes(P.PARTS[p].say.split(' ').pop()), t + ' does not name ' + p); assert.match(t, /[Ll]eaves out/); assert.ok(!/\u2014/.test(t)); if (i.semis) assert.match(t, new RegExp((i.semis > 0 ? 'up ' : 'down ') + Math.abs(i.semis))); }
    return got; };
  check(['drums', 'bass', 'melody', 'lead', 'adlibs']); check(['instrumental', 'vocals']);
  const keyed = check(['drums', 'bass', 'melody', 'lead', 'adlibs'], { from: { key: 9, mode: 'minor' }, to: { key: 2, mode: 'major' } }); assert.ok(keyed.some(i => i.semis === 2), 'A minor into D major is two up: ' + keyed.map(i => i.semis));
  assert.equal(P.keyShift({ key: 9, mode: 'minor' }, { key: 0, mode: 'major' }), 0); assert.equal(P.keyShift({ key: 0, mode: 'major' }, { key: 7, mode: 'major' }), -5); assert.equal(P.keyShift({ key: 0, mode: 'major' }, null), 0);
  const quiet = partsHeard(s, g, ['drums', 'bass', 'melody', 'lead', 'adlibs']); quiet.drums = { ...quiet.drums, energy: quiet.drums.energy.map(() => 0) }; assert.ok(P.ideas({ g, heard: quiet }).every(i => !i.parts.includes('drums')), 'uses drums in a song without any');
});
