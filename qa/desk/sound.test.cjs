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
