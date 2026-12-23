// Ad-libs, found in the voice by where they sit, how loud they are and the gaps between lead phrases.
//   node --test qa/desk/adlibs.test.cjs
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const RC = path.join(__dirname, '..', '..', 'rc');
vm.runInThisContext(fs.readFileSync(path.join(RC, 'sampledesk.js'), 'utf8'), { filename: 'sampledesk.js' });
const P = globalThis.AuraSampleDesk.pure;
const song = require('./song.cjs');
let madeSong = null; const made = () => madeSong || (madeSong = song.make());        // one song, made once

const rms = (x, a, b) => { let e = 0; for (let i = a; i < b; i++) e += x[i] * x[i]; return Math.sqrt(e / Math.max(1, b - a)); }, dB = r => 20 * Math.log10(r), near = (a, b) => Math.abs(a - b) <= 0.06;
const small = o => song.make({ bars: 12, sameBars: [1, 3, 2], voiceOnly: true, ...o });
// The break: an ad-lib missed, a lead phrase taken for one, or a clip that starts late and cuts the word.
test('every ad-lib is found, none is invented, and each clip starts and ends with its sound', () => {
  const s = made(), got = P.findAdlibs(s.parts.vocals, s.sr); const show = got.map(c => c.how + ' ' + c.from.toFixed(2) + '-' + c.to.toFixed(2)).join(', ');
  assert.equal(got.length, 5, show); s.adlibs.forEach((a, i) => { assert.ok(near(got[i].from, a.from) && near(got[i].to, a.to), 'wanted ' + a.how + ' ' + a.from.toFixed(2) + '-' + a.to.toFixed(2) + ', got ' + show); assert.equal(got[i].how, a.how, show); });
  for (const c of got) { assert.ok(c.conf > 0 && c.conf <= 1); assert.ok(c.db < 0, 'loudness next to the lead: ' + c.db); }
});
// The break: a spoken "yeah" taken for the lead, or cut in half, because of its one loud moment.
test('an answer with one loud moment in it is found, and whole', () => {
  for (const o of [{}, { room: 0.06 }, { seed: 4, bpm: 120 }]) { const s = small({ ...o, said: 0.25 }), got = P.findAdlibs(s.parts.vocals, s.sr).filter(c => c.how === 'gap'), show = JSON.stringify(o) + ' ' + got.map(c => c.from.toFixed(2) + '-' + c.to.toFixed(2)).join(', '), want = s.adlibs.filter(a => a.how === 'gap');
    assert.equal(got.length, 3, show); want.forEach((a, i) => assert.ok(near(got[i].from, a.from) && got[i].to > a.to - 0.12 && got[i].to < a.to + 0.4, 'wanted ' + a.from.toFixed(2) + '-' + a.to.toFixed(2) + ', got ' + show)); }
});
// The break: an s or a t in a short stop inside a lead phrase, shown to him as an answer.
test('a stop for breath inside a lead phrase is not a gap', () => {
  for (const o of [{}, { seed: 4, bpm: 120 }]) { const s = small({ ...o, breath: true }), got = P.findAdlibs(s.parts.vocals, s.sr), show = JSON.stringify(o) + ' ' + got.map(c => c.how + ' ' + c.from.toFixed(2) + '-' + c.to.toFixed(2)).join(', ');
    assert.equal(got.length, 5, show); s.adlibs.forEach((a, i) => assert.ok(got[i].how === a.how && near(got[i].from, a.from) && near(got[i].to, a.to), 'wanted ' + a.how + ' ' + a.from.toFixed(2) + '-' + a.to.toFixed(2) + ', got ' + show)); }
});
// The break: the echo of a room, which every finished record has around the voice, taken for a second singer.
test('in a room, it still finds them all and does not mistake the echo for a voice', () => {
  for (const o of [{ room: 0.06 }, { room: 0.1 }, { room: 0.06, seed: 3, bpm: 120 }]) { const s = small(o), got = P.findAdlibs(s.parts.vocals, s.sr), show = JSON.stringify(o) + ' ' + got.map(c => c.how + ' ' + c.from.toFixed(2) + '-' + c.to.toFixed(2)).join(', ');
    assert.equal(got.length, 5, show); s.adlibs.forEach((a, i) => assert.ok(got[i].how === a.how && near(got[i].from, a.from) && got[i].to > a.to - 0.06 && got[i].to < a.to + 0.4, 'wanted ' + a.how + ' ' + a.from.toFixed(2) + '-' + a.to.toFixed(2) + ', got ' + show)); }
  for (const o of [{}, { room: 0.06 }, { room: 0.1, seed: 4 }, { room: 0.1, seed: 9 }]) { const s = small({ ...o, adlibs: false }), got = P.findAdlibs(s.parts.vocals, s.sr); assert.equal(got.length, 0, 'none were sung: ' + JSON.stringify(o) + ' ' + got.map(c => c.how + ' ' + c.from.toFixed(2) + '-' + c.to.toFixed(2)).join(', ')); }
});

// The break: one consonant coming back from one wall, shown to him as a second singer.
test('a flick of echo at one side is not a second singer', () => {
  const s = small({ adlibs: false }), v = s.parts.vocals.map(c => c.slice()), r = song.rng(5), n = Math.round(0.17 * s.sr); for (const p of s.phrases) { const a = Math.round((p.from + 1.2) * s.sr); for (let i = 0; i < n; i++) v[0][a + i] += 0.2 * Math.min(1, i / 400, (n - i) / 400) * (r() * 2 - 1); }
  const got = P.findAdlibs(v, s.sr); assert.equal(got.length, 0, got.map(c => c.how + ' ' + c.from.toFixed(2) + '-' + c.to.toFixed(2)).join(', '));
});

// ---------- taking them apart ----------
const gain = (x, y, a, b) => dB(rms(x, a, b) / rms(y, a, b)), span = (s, c) => [Math.round(c.from * s.sr), Math.round(c.to * s.sr)];
// The break: an ad-lib track that carries the lead along, or a lead with holes in it. The two must always add back up to the voice.
test('taken apart, the ad-libs hold the ad-libs, the lead holds the lead, and together they are the voice', () => {
  const s = small(), v = s.parts.vocals, clips = P.findAdlibs(v, s.sr), { ad, lead } = P.splitAdlibs(v, s.sr, clips);
  for (const c of [0, 1]) for (let i = 0; i < s.n; i++) if (Math.abs(ad[c][i] + lead[c][i] - v[c][i]) > 1e-6) assert.fail('they do not add up at ' + i);
  s.adlibs.forEach((a, i) => { const [x, y] = span(s, a), side = s.parts.adlibs[0][x + 9000] ** 2 > s.parts.adlibs[1][x + 9000] ** 2 ? 0 : 1; for (const c of a.how === 'gap' ? [0, 1] : [side]) assert.ok(Math.abs(gain(ad[c], s.parts.adlibs[c], x, y)) < 1, 'ad-lib ' + (i + 1) + ' is ' + gain(ad[c], s.parts.adlibs[c], x, y).toFixed(2) + ' dB off');
    if (a.how === 'side') { const off = [0, 1].map(c => lead[c].map((q, k) => q - s.parts.lead[c][k])); assert.ok(gain(off[side], s.parts.lead[side], x + 2000, y - 2000) < -20, 'the lead under ad-lib ' + (i + 1) + ' is changed by ' + gain(off[side], s.parts.lead[side], x + 2000, y - 2000).toFixed(1) + ' dB'); } });
  for (const p of s.phrases) { const [x, y] = span(s, p), clear = clips.filter(c => c.to > p.from && c.from < p.to); if (!clear.length) assert.equal(rms(ad[0], x, y), 0, 'the lead leaks into the ad-libs'); }
  const none = P.splitAdlibs(v, s.sr, []); assert.equal(rms(none.ad[0], 0, s.n), 0); assert.deepEqual(none.lead[0], v[0]);
});
// The break: the echo of the lead, which comes back from the sides, left lying under every ad-lib.
test('in a room, the echo of the lead is taken out of the ad-libs too', () => {
  const clean = [7, 3, 5].flatMap(seed => { const s = small({ seed, room: 0.06 }), { ad } = P.splitAdlibs(s.parts.vocals, s.sr, s.adlibs); return s.adlibs.filter(a => a.how === 'side').map(a => { const [x, y] = span(s, a); let t = 0, e = 0; for (const c of [0, 1]) for (let i = x + 900; i < y - 900; i++) { t += s.parts.adlibs[c][i] ** 2; e += (ad[c][i] - s.parts.adlibs[c][i]) ** 2; } return 10 * Math.log10(t / e); }); });
  assert.ok(Math.min(...clean) > 7 && clean.reduce((a, b) => a + b) / clean.length > 9, 'the ad-lib stands above the rest by ' + clean.map(x => x.toFixed(1)).join(', ') + ' dB');
});
// The break: an echo or a breath, far under the lead, shown to him as surely as a real answer.
test('it is surer of an answer than of something barely there', () => {
  const s = small(), quiet = s.parts.lead.map((c, k) => c.map((v, i) => v + 0.33 * s.parts.adlibs[k][i])), sure = P.findAdlibs(s.parts.vocals, s.sr).filter(c => c.how === 'gap').map(c => c.conf), faint = P.findAdlibs(quiet, s.sr).filter(c => c.how === 'gap').map(c => c.conf);
  assert.ok(sure.length === 3 && sure.every(c => c >= 0.6), sure.join()); assert.ok(faint.length === 3 && faint.every(c => c < 0.5), faint.join());
});
