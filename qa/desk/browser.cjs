// The desk on a real page, in Chromium and in Safari's engine, with the real engine behind it and a stand-in splitter that knows the answer.
//   node qa/desk/browser.cjs [--engines chromium,webkit,brave] [--only words in a test's name] [--part 2/6: every sixth test, from the second]
// Each test has an engine, a port and a folder of its own, so a song held open or a missing model in one is never felt in another.
// Every request the page makes is written down. Nothing is let out of this Mac: an outside address gets the answer the test gives it, or none.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process'), net = require('net'), assert = require('assert/strict');
const HOME = os.homedir(), QA = path.join(HOME, '.local/share/aura-qa'); process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(QA, 'browsers');
const playwright = require(path.join(QA, 'node_modules/playwright-core')), song = require('./song.cjs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; }, ROOT = path.resolve(__dirname, '../..');
const PY = path.join(HOME, '.local/share/aura-engine/venv/bin/python'), tests = []; const test = (name, fn) => tests.push({ name, fn });
module.exports = { test, main, tests, song, assert, fs, path, ROOT };

// The made song, written once and kept between runs under the fingerprint of the code that makes it.
function madeSong() {
  const how = { bars: 12, sameBars: [1, 5, 4], v: 2 }, mark = require('crypto').createHash('sha1').update(fs.readFileSync(path.join(__dirname, 'song.cjs'))).update(JSON.stringify(how)).digest('hex').slice(0, 12), dir = path.join(os.tmpdir(), 'aura-desk-made-' + mark), names = ['drums', 'bass', 'melody', 'lead', 'adlibs'];
  for (const old of fs.readdirSync(os.tmpdir())) if (old.startsWith('aura-desk-made-') && path.join(os.tmpdir(), old) !== dir) fs.rmSync(path.join(os.tmpdir(), old), { recursive: true, force: true });      // an older made song
  if (!fs.existsSync(dir)) { const s = song.make(how), t = fs.mkdtempSync(dir + '-'), w = (f, ch) => fs.writeFileSync(path.join(t, f), song.wav(ch, s.sr)); fs.mkdirSync(path.join(t, 'parts')); w('Mara Vell - Night Bus.wav', s.mix); for (const [f, p] of [['drums', 'drums'], ['bass', 'bass'], ['other', 'melody'], ['vocals', 'vocals']]) w('parts/' + f + '.wav', s.parts[p]);
    for (const p of names) for (const c of [0, 1]) fs.writeFileSync(path.join(t, p + c), Buffer.from(s.parts[p][c].buffer)); const { parts, mix, ...facts } = s; fs.writeFileSync(path.join(t, 'facts.json'), JSON.stringify(facts)); try { fs.renameSync(t, dir); } catch (e) { fs.rmSync(t, { recursive: true, force: true }); } }
  const read = f => { const b = fs.readFileSync(path.join(dir, f)); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }, parts = Object.fromEntries(names.map(p => [p, [read(p + 0), read(p + 1)]])); parts.vocals = [0, 1].map(c => parts.lead[c].map((v, i) => v + parts.adlibs[c][i]));
  return { ...JSON.parse(fs.readFileSync(path.join(dir, 'facts.json'))), dir, parts }; }

// What is really coming out of the page's loudspeaker: a third of a second of it, held against the made song's own parts, as the
// level of each one in it. `rest` is the share that none of them explains.
async function hears(T, near0, after = 0, go = null, press = null) {
  // The press, the wait and the reading are one visit to the page, and the wait goes by the sound's own clock: on a busy Mac, one visit
  // each put seconds between them, and the ear had then missed what it was there for.
  const now = await T.page.evaluate(({ after, go, press }) => new Promise(ok => { const at = document.getElementById('dkAt'); if (go != null) { at.value = String(go); for (const k of ['input', 'change']) at.dispatchEvent(new Event(k, { bubbles: true })); } if (press) document.querySelector(press).click();
    const a = window.__ear; if (!a) return ok({ d: [], at: 0 }); const c = a.context, t = c.currentTime, from = performance.now(), look = () => { if (c.currentTime < t + after && performance.now() - from < 12000) return setTimeout(look, 5); const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); ok({ d: [...d], at: at ? +at.value : 0 }); }; look(); }), { after, go, press }), x = Float32Array.from(now.d), N = x.length, names = ['drums', 'bass', 'melody', 'lead', 'adlibs'], out = Object.fromEntries(names.map(n => [n, 0])); let e = 0; for (const v of x) e += v * v; if (!N || e / N < 1e-9) return { ...out, rest: 0, at: null };
  T.mono = T.mono || names.map(p => T.made.parts[p][0].map((v, i) => (v + T.made.parts[p][1][i]) / 2)); const down = (a, k) => { const o = new Float32Array(Math.floor(a.length / k)); for (let i = 0; i < o.length; i++) { let s = 0; for (let j = 0; j < k; j++) s += a[i * k + j]; o[i] = s / k; } return o; }; T.low = T.low || T.mono.map(m => down(m, 16));
  const lx = down(x, 16), n = lx.length, about = near0 != null ? near0 : now.at, from = Math.max(0, Math.round((about - 1.6) * 44100 / 16)), to = Math.min(T.low[0].length - n, Math.round((about + 0.3) * 44100 / 16)); const near = [];
  for (let o = from; o < to; o++) { let s = 0; for (const p of T.low) { let a = 0, b = 1e-9; for (let i = 0; i < n; i += 2) { a += lx[i] * p[o + i]; b += p[o + i] ** 2; } s += a * a / b; } near.push([s, o * 16]); }
  const fit = (o, step) => { const A = T.mono.map((p, i) => T.mono.map((q, j) => { let s = i === j ? 1e-6 : 0; for (let k = 0; k < N; k += step) s += p[o + k] * q[o + k]; return s; })), b = T.mono.map(p => { let s = 0; for (let k = 0; k < N; k += step) s += p[o + k] * x[k]; return s; }), g = b.slice();
    for (let i = 0; i < 5; i++) for (let r = 0; r < 5; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = 0; c < 5; c++) A[r][c] -= f * A[i][c]; g[r] -= f * g[i]; } const w = g.map((v, i) => v / A[i][i]); let rest = 0, all = 0; for (let k = 0; k < N; k += step) { let s = x[k]; for (let p = 0; p < 5; p++) s -= w[p] * T.mono[p][o + k]; rest += s * s; all += x[k] * x[k]; } return { w, rest: rest / all }; };
  // A sung note looks almost the same a few cycles on, so every place that nearly fits is tried closely and the one that fits best is it.
  near.sort((a, b) => b[0] - a[0]); let top = null; for (const [, c] of near.slice(0, 40)) for (let o = Math.max(0, c - 8); o < c + 8; o++) { const f = fit(o, 64); if (!top || f.rest < top.rest) top = { ...f, o }; }
  const f = fit(top.o, 1); names.forEach((p, i) => { out[p] = Math.round(f.w[i] * 100) / 100; }); return { ...out, rest: Math.round(f.rest * 1e4) / 1e4, at: top.o / 44100 }; }

// An engine with a folder of its own. Its parts are links to the made song's, beside which a test may put `wait` (the split never ends) or `gone` (no model).
async function engineFor(made) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aura-desk-')), port = await new Promise(r => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  for (const d of ['jobs', 'music', 'parts']) fs.mkdirSync(path.join(tmp, d)); for (const f of fs.readdirSync(path.join(made.dir, 'parts'))) fs.symlinkSync(path.join(made.dir, 'parts', f), path.join(tmp, 'parts', f));
  const child = spawn(PY, [path.join(ROOT, 'aura-engine/server.py'), '--port', port, '--root', path.join(tmp, 'jobs'), '--backends', path.join(__dirname, 'truth'), '--app', path.join(ROOT, 'rc')], { env: { ...process.env, AURA_TEST_PARTS: path.join(tmp, 'parts') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let words = ''; child.stderr.on('data', d => { words += d; }); child.stdout.on('data', d => { words += d; }); const base = 'http://127.0.0.1:' + port + '/', over = new Promise(r => child.on('exit', r));
  for (let i = 0; ; i++) { try { if ((await fetch(base + 'health')).ok) break; } catch (e) {} if (i > 200) throw new Error('the engine did not start: ' + words); await new Promise(r => setTimeout(r, 50)); }
  const stop = async () => { child.kill('SIGTERM'); await Promise.race([over, new Promise(r => setTimeout(r, 3000))]); }; return { tmp, base, stop, clear: async () => { await stop(); fs.rmSync(tmp, { recursive: true, force: true }); } }; }

const BRAVE = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser', SITE = 'https://pgparadigm.github.io/aura-studio/rc/', TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
async function main() {
  const only = arg('only', ''), kinds = arg('engines', 'chromium,webkit').split(','), made = madeSong(); let bad = 0; const t0 = Date.now(), [part, parts] = arg('part', '1/1').split('/').map(Number), use = tests.filter(t => t.name.toLowerCase().includes(only.toLowerCase())).filter((t, i) => i % parts === part - 1);
  await Promise.all(kinds.map(async kind => {
    // Brave is Philip's own browser: the same engine as Chrome, but it alters the numbers a page reads from a sound. An empty throwaway profile, never his.
    const browser = await playwright[kind === 'brave' ? 'chromium' : kind].launch({ headless: true, executablePath: kind === 'brave' ? BRAVE : undefined, args: kind === 'webkit' ? [] : ['--autoplay-policy=no-user-gesture-required'] });
    const queue = use.slice(), one = async t => { const t1 = Date.now(), eng = await engineFor(made), base = eng.base, ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }), asked = [], errors = [], answers = {};
      await ctx.route('**/*', r => { const u = r.request().url(); if (u.startsWith(base) || /^(blob|data):/.test(u)) { asked.push({ url: u.slice(base.length - 1), method: r.request().method(), own: true }); return r.continue(); }
        if (u.startsWith(SITE)) { const f = path.join(ROOT, 'rc', decodeURIComponent(new URL(u).pathname.slice(new URL(SITE).pathname.length)) || 'index.html'); return fs.existsSync(f) ? r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' }); }      // the public address, answered with this folder's files
        asked.push({ url: u, method: r.request().method(), own: false }); const a = Object.keys(answers).find(k => u.startsWith(k)); return a ? Promise.resolve(answers[a](u)).then(x => x ? r.fulfill(x) : r.abort()).catch(() => {}) : r.abort(); });
      await ctx.addInitScript(() => { try { for (const k of ['aura-seen', 'aura-tour-done']) if (localStorage.getItem(k) === null) localStorage.setItem(k, '1'); } catch (e) {}      // not his first visit
        // The page's loudspeaker, listened to: everything sent to it goes to a meter as well. The sound card runs at the song's own rate.
        for (const k of ['AudioContext', 'webkitAudioContext']) if (window[k]) { const O = window[k]; window[k] = class extends O { constructor(o) { super({ ...o, sampleRate: 44100 }); } }; }
        const connect = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...r) { if (to instanceof AudioDestinationNode && !(to.context instanceof OfflineAudioContext)) { if (!to.context.ear) { const a = to.context.ear = window.__ear = to.context.createAnalyser(); a.fftSize = 16384; } connect.call(this, to.context.ear); } return connect.call(this, to, ...r); }; });
      const page = await ctx.newPage(); page.on('pageerror', e => errors.push(String(e))); page.setDefaultTimeout(process.env.RED ? 2500 : 9000); page.setDefaultNavigationTimeout(30000);
      const T = { page, ctx, base, made, tmp: eng.tmp, eng, kind, asked, answers, errors, out: () => asked.filter(a => !a.own).map(a => a.method + ' ' + a.url), file: path.join(made.dir, 'Mara Vell - Night Bus.wav'),
        say: sel => page.locator(sel).innerText(), sees: sel => page.locator(sel).isVisible(), hold: on => on ? fs.writeFileSync(path.join(eng.tmp, 'parts/wait'), '') : fs.rmSync(path.join(eng.tmp, 'parts/wait'), { force: true }),
        async open(at) { await page.goto(at || base); await page.locator('#pathSample').click(); await page.locator('#sampleDesk.on').waitFor(); } };
      try { await t.fn(T); assert.deepEqual(errors, [], 'the page reported an error'); console.log('ok     ' + kind.padEnd(9) + t.name + '  (' + (Date.now() - t1) + ' ms)'); }
      catch (e) { bad++; console.log('FAILED ' + kind.padEnd(9) + t.name + '\n         ' + String(e && e.message || e).split('\n').slice(0, +process.env.LINES_ || 6).join('\n         ')); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-' + kind + '.png' }).catch(() => {}); }
      await ctx.close(); await eng.clear(); };
    try { await Promise.all([0, 1].map(async () => { while (queue.length) await one(queue.shift()); })); } finally { await browser.close(); } }));
  console.log((use.length * kinds.length - bad) + ' passed, ' + bad + ' failed, ' + (Date.now() - t0) + ' ms'); process.exitCode = bad || !use.length ? 1 : 0; }

// The break: his songs seem lost, because the address the start file opens has none of them and nothing says so.
test('the first time at the address the start file opens, Aura says that the website\'s songs are not there', async T => {
  const at = 'http://127.0.0.1:8798/', p = T.page; await T.ctx.addInitScript(() => { try { for (const k of ['aura-seen', 'aura-tour-done']) localStorage.removeItem(k); } catch (e) {} }); await T.ctx.route(at + '**', r => { const f = path.join(ROOT, 'rc', decodeURIComponent(new URL(r.request().url()).pathname)), file = f.endsWith(path.sep) ? f + 'index.html' : f; return fs.existsSync(file) ? r.fulfill({ status: 200, contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) }) : r.fulfill({ status: 404, body: '' }); });
  await p.goto(at); await p.locator('#auraTour').waitFor(); assert.match(await T.say('#auraTour'), /1 of 5[^]*website are not here[^]*Save it there[^]*Open Project here/); const fits = await p.evaluate(() => { const t = document.getElementById('auraTour'), r = t.getBoundingClientRect(); return { at: t.dataset.anchor, fits: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && t.scrollWidth <= t.clientWidth + 1 }; }); assert.deepEqual(fits, { at: '#projMenuBtn', fits: true });
  await p.locator('#auraTourNext').click(); assert.match(await T.say('#auraTour'), /2 of 5[^]*Sounds/); await p.locator('#auraTourClose').click(); await p.locator('#projMenuBtn').click(); await p.getByRole('menuitem', { name: 'Recent Projects' }).click(); assert.match(await T.say('#recentList'), /website are not here/);
});
// ---------- links ----------
const LINKS = { 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42': 1, 'https://youtu.be/dQw4w9WgXcQ?si=secret': 1, 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=x': 0, 'https://music.apple.com/us/album/night-bus/123?i=456': 0,
  'https://soundcloud.com/mara-vell/night-bus': 0, 'https://tidal.com/browse/track/1': 0, 'https://www.deezer.com/track/1': 0, 'https://drive.google.com/file/d/abc/view': 0, 'https://example.com/live/stream.m3u8': 0 };
// The break: a link that is fetched while he is still typing, or a song's sound asked for from a streaming service.
test('a streaming link never fetches a song: YouTube is asked for a title, the others for nothing', async T => {
  await T.open(); T.answers['https://www.youtube.com/oembed'] = () => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ title: 'Mara Vell - Night Bus (Official Video)', author_name: 'Mara Vell' }) });
  for (const [link, asks] of Object.entries(LINKS)) { T.asked.length = 0; await T.page.locator('#dkLink').fill(link); await T.page.waitForTimeout(60); assert.deepEqual(T.out(), [], 'before Load: ' + link);
    await T.page.locator('#dkLoad').click(); await T.page.waitForTimeout(250); const out = T.out(); assert.equal(out.length, asks, link + ' sent ' + out.join(', ')); assert.equal(T.asked.filter(a => a.own).length, 0, 'and nothing to the engine');
    if (asks) { assert.match(out[0], /^GET https:\/\/www\.youtube\.com\/oembed\?/); assert.ok(!/secret|t=42|t%3D42/.test(out[0]), 'more than the video was sent: ' + out[0]); assert.match(await T.say('#dkFindSay'), /Mara Vell.*Night Bus/); }
    else { const names = /apple|soundcloud/.test(link); assert.equal(await T.sees('#dkFind'), names, names ? 'the name in the link was not used: ' + link : 'still asking about the link before'); assert.ok((await T.say(names ? '#dkFindSay' : '#dkSay')).length > 10, 'nothing was said about ' + link); } }      // some links name their song in the address itself
  const kept = await T.page.evaluate(() => JSON.stringify(Object.entries(localStorage))); assert.ok(!/youtu|spotify|dQw4w9WgXcQ|Night Bus/i.test(kept), 'the link or the reply was kept');
});

// ---------- the song ----------
// The break: a tempo or a key he cannot put right, or a song that leaves this Mac to be read.
test('a dropped song is read here, and he can correct its tempo, its key and where bar one is', async T => {
  await T.open(); await T.page.locator('#dkFile').setInputFiles(T.file); await T.page.locator('#dkCard').waitFor(); const card = await T.say('#dkCard');
  assert.match(card, /Mara Vell \u2013 Night Bus/); assert.match(card, /0:33/); assert.equal(await T.page.locator('#dkBpm').inputValue(), '92'); assert.equal(await T.page.locator('#dkKey').inputValue(), '9m'); assert.match(card, /sure/i); assert.deepEqual(T.out(), []);
  const one = () => T.say('#dkOne'); assert.match(await one(), /0:00\.5/); await T.page.locator('#dkOneLater').click(); assert.match(await one(), /0:01\.2/); await T.page.locator('#dkOneSooner').click(); assert.match(await one(), /0:00\.5/);
  await T.page.locator('#dkBpm').fill('184'); await T.page.locator('#dkBpm').press('Enter'); assert.match(await T.say('#dkCard'), /yours/i); await T.page.locator('#dkKey').selectOption('0'); assert.equal(await T.page.locator('#dkKey').inputValue(), '0');
  const d = await T.page.evaluateHandle(() => { const t = new DataTransfer(); t.items.add(new File([new Uint8Array(64)], 'notes.wav', { type: 'audio/wav' })); return t; });
  await T.page.dispatchEvent('#sampleDesk', 'drop', { dataTransfer: d }); await T.page.waitForFunction(() => /notes\.wav/.test(document.getElementById('dkSay').textContent) && !/Reading/.test(document.getElementById('dkSay').textContent)); assert.match(await T.say('#dkCard'), /Night Bus/, 'a file it cannot read threw the song away');
});
const opened = async (T, at) => { await T.open(at); await T.page.locator('#dkFile').setInputFiles(T.file); await T.page.locator('#dkAsk').waitFor(); }, part = (T, p) => T.page.locator('#dkParts [data-part="' + p + '"]');

// ---------- what he wants ----------
// The break: a request acted on before he has seen how it was understood, or a button that says one thing while the line says another.
test('it says back what it understood, from the words or from the buttons, before anything runs', async T => {
  await opened(T); T.asked.length = 0; const heard = () => T.say('#dkHeard'), type = async t => { await T.page.locator('#dkAsk').fill(t); await T.page.waitForTimeout(30); }, on = () => T.page.locator('#dkParts [aria-pressed="true"]').allInnerTexts();
  await type('only the ad-libs'); assert.equal(await heard(), 'Only the ad-libs, the whole song.'); assert.deepEqual(await on(), ['Ad-Libs']);
  await type('drums and bass, no vocals'); assert.equal(await heard(), 'The drums and the bass, without the vocals, the whole song.'.replace('The drums and the bass', 'Drums and bass')); assert.deepEqual(await on(), ['Drums', 'Bass']);
  await type('the hook'); assert.match(await heard(), /Say a time/); assert.equal(await T.page.locator('#dkGo').isEnabled(), false);
  await type(''); await part(T, 'instrumental').click(); assert.equal(await heard(), 'Only the full instrumental, the whole song.'); await part(T, 'drums').click(); assert.deepEqual(await on(), ['Drums'], 'one button, one part');
  await part(T, 'custom').click(); await part(T, 'lead').click(); assert.deepEqual(await on(), ['Lead Vocal', 'Drums', 'Custom']); assert.equal(await heard(), 'Lead vocal and drums, the whole song.'); await part(T, 'instrumental').click(); assert.deepEqual(await on(), ['Full Instrumental', 'Lead Vocal', 'Custom'], 'the instrumental already holds the drums');
  assert.equal(await T.page.locator('#dkGo').isEnabled(), true); assert.deepEqual(T.asked, [], 'something was sent before he pressed the button');
});
const split = async (T, words = 'only the ad-libs') => { await opened(T); await T.page.locator('#dkAsk').fill(words); await T.page.locator('#dkGo').click(); await T.page.locator('#dkHear').waitFor({ timeout: 15000 }); };
const music = async T => { await T.page.locator('#dkMore').click(); await T.page.locator('#dkRows [data-row="drums"]').waitFor({ timeout: 15000 }); };
const left = T => fs.readdirSync(path.join(T.tmp, 'jobs')).length, ticked = T => T.page.locator('#dkRows [data-row]:has(input:checked)').evaluateAll(r => r.map(x => x.dataset.row));

// ---------- the split ----------
// The break: the song left behind on the Mac after the split, or a part he did not ask for ticked for export.
test('it splits on this Mac, ticks only the part he asked for, and leaves nothing behind', async T => {
  T.hold(true); await opened(T); await T.page.locator('#dkAsk').fill('only the ad-libs'); T.asked.length = 0; await T.page.locator('#dkGo').click(); await T.page.locator('#dkStop').waitFor(); await T.page.waitForFunction(() => /piece \d of 4/.test(document.getElementById('dkDoing').textContent)); T.hold(false);
  await T.page.locator('#dkHear').waitFor({ timeout: 15000 }); assert.deepEqual(await ticked(T), ['adlibs']); assert.equal(await T.page.locator('#dkClips [data-clip]').count(), 5); assert.match(await T.say('#dkClips'), /Approximate/);
  assert.deepEqual(T.out(), []); const sent = T.asked.map(a => a.method + ' ' + a.url.replace(/[0-9a-f]{32}/, 'ID')); assert.equal(sent.filter(x => x === 'POST /jobs').length, 1); assert.equal(sent[sent.length - 1], 'DELETE /jobs/ID'); assert.equal(left(T), 0, 'the song is still on the Mac');
});
// The break: minutes spent on drums, bass and melody he did not ask for; the voice split a second time when he does; the music split with the
// voice still in it; or the ad-lib he dropped back again.
test('it works out only what he asks for, and the drums, bass and melody later from the song without its voice', async T => {
  const p = T.page, sent = []; p.on('request', r => { if (r.method() === 'POST') sent.push(r.headers()['x-aura-want']); }); await split(T, 'the instrumental'); assert.deepEqual([sent, await rows(T), await ticked(T)], [['vocals'], ['instrumental', 'lead', 'vocals', 'adlibs'], ['instrumental']]); assert.match(await T.say('#dkMoreSay'), /drums, bass and melody/i);
  await p.locator('#dkClips [data-clip="2"] .dkkeep').click(); await p.locator('#dkMore').click(); await p.locator('#dkRows [data-row="drums"]').waitFor({ timeout: 15000 }); assert.deepEqual([sent, await rows(T)], [['vocals', 'drums,bass,other'], ['instrumental', 'lead', 'vocals', 'adlibs', 'drums', 'bass', 'melody']]); assert.equal(await T.sees('#dkMore'), false); assert.equal(await p.locator('#dkClips .dkclip.off').count(), 1, 'the ad-lib he dropped is back');
  const P = T.made.parts, w = wavIn(fs.readFileSync(path.join(T.tmp, 'parts/heard.wav'))), e = off(w, (c, i) => P.drums[c][i] + P.bass[c][i] + P.melody[c][i]); assert.ok(e < 3e-4, 'it was not given the song without its voice: off by ' + e); assert.equal(left(T), 0, 'the song is still on the Mac');
});
test('asked for the drums, it takes the voice and the music in one go', async T => {
  const sent = []; T.page.on('request', r => { if (r.method() === 'POST') sent.push(r.headers()['x-aura-want']); }); await split(T, 'the drums'); assert.deepEqual([sent, await ticked(T), await T.sees('#dkMore')], [['vocals,drums,bass,other'], ['drums'], false]);
});
// ---------- listening ----------
// The break: a solo that lets something else through, a muted part still sounding, or an "Original" that is not the original.
test('he hears exactly what he chose: a part alone, a mix, solo, mute, and the original', async T => {
  await split(T); await music(T); const p = T.page, all = { drums: 1, bass: 1, melody: 1, lead: 1, adlibs: 1 }, none = { drums: 0, bass: 0, melody: 0, lead: 0, adlibs: 0 }, row = (r, b) => p.locator('#dkRows [data-row="' + r + '"] ' + b);
  const now = async (want, what) => { const h = await hears(T, null, .46, 16.7); for (const k in want) assert.ok(Math.abs(h[k] - want[k]) < 0.05, what + ': ' + JSON.stringify(h)); assert.ok(h.rest < 0.02, what + ': something else sounds, ' + JSON.stringify(h)); };
  await p.locator('#dkPlay').click(); await now({ ...none, adlibs: 1 }, 'only the ad-libs'); await p.locator('[data-ab="original"]').click(); await now(all, 'the original'); await p.locator('[data-ab="parts"]').click(); await now({ ...none, adlibs: 1 }, 'back to the parts');
  await row('drums', '.dksolo').click(); await now({ ...none, drums: 1 }, 'drums alone'); await row('drums', '.dksolo').click(); await row('instrumental', 'input').check(); await now({ ...all, lead: 0 }, 'instrumental and ad-libs'); await row('adlibs', '.dkmute').click(); await now({ ...all, lead: 0, adlibs: 0 }, 'the ad-libs muted');
  await p.locator('#dkPlay').click(); await p.waitForTimeout(900); assert.equal((await hears(T)).at, null, 'still sounding after Stop');
});
const seek = (T, t) => hears(T, null, .46, t);
// The break: an ad-lib he dropped still in the part, or gone from both, or a trim that moves the wrong end.
test('each ad-lib is a clip he can hear, keep, drop or trim, and what he drops goes back to the lead', async T => {
  await split(T); const p = T.page, clip = b => p.locator('#dkClips [data-clip="2"] ' + b), at = async () => (await clip('.dkwhen').innerText()).match(/\d:\d\d(?:\.\d+)?/g); assert.match(await clip('').innerText(), /to the left/); assert.match(await p.locator('#dkClips [data-clip="1"]').innerText(), /gap/); assert.deepEqual(await at(), ['0:16.81', '0:17.44']);
  await p.locator('#dkPlay').click(); await clip('.dkkeep').click(); let h = await seek(T, 16.7); assert.equal(h.adlibs, 0, 'dropped, and still there'); await p.locator('#dkRows [data-row="lead"] input').check(); h = await seek(T, 16.7); assert.ok(Math.abs(h.lead - 1) < 0.05 && Math.abs(h.adlibs - 1) < 0.05, 'the lead alone should hold it now: ' + JSON.stringify(h));
  await clip('.dkkeep').click(); h = await seek(T, 16.7); assert.ok(Math.abs(h.lead - 1) < 0.05 && Math.abs(h.adlibs - 1) < 0.05); await p.locator('#dkRows [data-row="adlibs"] input').uncheck(); h = await seek(T, 16.7); assert.ok(Math.abs(h.lead - 1) < 0.05 && h.adlibs < 0.05, 'kept again, so out of the lead: ' + JSON.stringify(h));
  await clip('[data-trim="from+"]').click(); await clip('[data-trim="from+"]').click(); await clip('[data-trim="to-"]').click(); assert.deepEqual(await at(), ['0:16.91', '0:17.39']); await p.locator('#dkPlay').click();
  h = await hears(T, null, .42, null, '#dkClips [data-clip="2"] .dkhear'); assert.ok(h.adlibs > 0.9 && h.lead < 0.05 && h.drums < 0.05, 'the clip alone: ' + JSON.stringify(h)); await p.waitForTimeout(700); assert.equal(await T.say('#dkPlay'), 'Play', 'it stops at the end of the clip');
});

// ---------- stopping ----------
// The break: a Cancel that only hides the progress, and leaves his song or a working model behind.
test('cancel stops the split, erases the song at once, and keeps what he asked for', async T => {
  T.hold(true); await opened(T); const p = T.page; await p.locator('#dkAsk').fill('only the ad-libs'); await p.locator('#dkGo').click(); await p.locator('#dkDoing', { hasText: 'piece 1 of 4' }).waitFor(); assert.equal(left(T), 1);
  await p.locator('#dkStop').click(); await p.locator('#dkWant').waitFor(); assert.equal(await T.sees('#dkDoing'), false); for (let i = 0; left(T) && i < 40; i++) await p.waitForTimeout(50); assert.equal(left(T), 0, 'the song is still on the Mac'); assert.equal(T.asked.filter(a => a.method === 'DELETE').length, 1);
  assert.equal(await p.locator('#dkAsk').inputValue(), 'only the ad-libs'); assert.match(await T.say('#dkHeard'), /ad-libs/i); assert.equal(await T.sees('#dkHear'), false); T.hold(false); await p.locator('#dkGo').click(); await p.locator('#dkHear').waitFor(); assert.deepEqual(await ticked(T), ['adlibs']);
});
// The break: a page closed in the middle of a split that leaves his song on the Mac until the engine's own clean-up minutes later.
test('closing the desk lets the split go on; closing the page erases the song', async T => {
  T.hold(true); await opened(T); const p = T.page; await part(T, 'drums').click(); await p.locator('#dkGo').click(); await p.locator('#dkDoing', { hasText: 'piece 1 of 4' }).waitFor(); await p.locator('#dkClose').click(); await p.locator('#sampleDesk.on').waitFor({ state: 'detached' }); assert.equal(left(T), 1, 'the split was thrown away');
  await p.locator('#pathSample').click(); T.hold(false); await p.locator('#dkHear').waitFor(); assert.equal(left(T), 0); assert.deepEqual(await ticked(T), ['drums']);
  await T.page.locator('#dkFile').setInputFiles(T.file); await p.locator('#dkHear').waitFor({ state: 'hidden' }); T.hold(true); await p.locator('#dkGo').click(); await p.locator('#dkDoing', { hasText: 'piece 1 of 4' }).waitFor(); assert.equal(left(T), 1); await T.ctx.unroute('**/*'); await p.goto('about:blank');      // this file's own watcher swallows Safari's last message, so it steps aside first
  for (let i = 0; left(T) && i < 40; i++) await new Promise(r => setTimeout(r, 50)); assert.equal(left(T), 0, 'the song is still on the Mac');
});

// ---------- several songs ----------
// The break: a second song heard as the first one, because the desk kept the first one's parts.
test('several files wait in line, and the next song starts clean', async T => {
  const p = T.page, more = ['Lio - Day Train.wav', 'Mara Vell - Morning.wav'].map((n, i) => { const f = path.join(T.tmp, n); fs.writeFileSync(f, song.wav(T.made.parts.melody.map(c => c.slice(i * 44100, (i + 9) * 44100)), 44100)); return f; });
  await T.open(); await p.locator('#dkFile').setInputFiles([T.file, ...more]); await p.locator('#dkAsk').waitFor(); assert.match(await T.say('#dkCard'), /Night Bus/); assert.match(await T.say('#dkLine'), /2 more.*Day Train.*Morning/s);
  await part(T, 'drums').click(); await p.locator('#dkGo').click(); await p.locator('#dkHear').waitFor(); await p.locator('#dkPlay').click(); await p.locator('#dkNext').click(); await p.locator('#dkCard .dkname', { hasText: 'Day Train' }).waitFor(); assert.match(await T.say('#dkLine'), /1 more.*Morning/s); assert.equal(await T.sees('#dkHear'), false, 'the first song\'s parts are still there'); await p.waitForTimeout(500); assert.equal((await hears(T)).at, null, 'the first song is still playing');
  await p.locator('#dkGo').click(); await p.locator('#dkNo, #dkHear').first().waitFor(); assert.equal(T.asked.filter(a => a.method === 'POST').length, 2, 'the second song was never split'); await p.locator('#dkNext').click(); await p.locator('#dkCard .dkname', { hasText: 'Morning' }).waitFor(); assert.equal(await T.sees('#dkLine'), false);
});

// The break: the first of the files he dropped cannot be read, and there is no way on to the ones behind it.
test('a file that cannot be read does not hold up the songs behind it', async T => {
  const p = T.page, bad = path.join(T.tmp, 'broken.wav'); fs.writeFileSync(bad, 'this is not a sound'); await T.open(); await p.locator('#dkFile').setInputFiles([bad, T.file]);
  await p.locator('#dkSay', { hasText: /^(?!Reading)[^]*broken\.wav/ }).waitFor(); assert.match(await T.say('#dkLine'), /1 more in line: Mara Vell/);
  await p.locator('#dkNext').click(); await p.locator('#dkCard .dkname', { hasText: 'Night Bus' }).waitFor(); assert.equal(await T.sees('#dkLine'), false); assert.equal(await T.say('#dkSay'), '');
});
// The break: he presses Save and goes on to the next song, and the files he asked for never come.
test('going on to the next song does not lose the files he just asked for', async T => {
  const p = T.page, f = path.join(T.tmp, 'Lio - Day Train.wav'); fs.writeFileSync(f, song.wav(T.made.parts.melody.map(c => c.slice(0, 9 * 44100)), 44100)); await T.open(); await p.locator('#dkFile').setInputFiles([T.file, f]); await p.locator('#dkAsk').fill('drums and the ad-libs'); await p.locator('#dkGo').click(); await p.locator('#dkVibe').fill('dark moody');
  await p.locator('#dkFmt').selectOption('mp3'); const m = await saved(T, async () => { await p.locator('#dkSave').click(); await p.locator('#dkNext').click(); }); assert.match(m.name, /^Mara Vell - Night Bus \(Parts\)/); fs.writeFileSync(path.join(T.tmp, 'a.zip'), m.bytes);
  const held = require('child_process').execFileSync('/usr/bin/unzip', ['-l', path.join(T.tmp, 'a.zip')], { encoding: 'utf8' }); for (const n of ['Drums', 'Ad-Libs']) assert.match(held, new RegExp('Night Bus \\(' + n + '\\).*mp3')); await p.locator('#dkCard .dkname', { hasText: 'Day Train' }).waitFor({ timeout: 20000 });
});

// ---------- without the splitter ----------
const doingNothing = async T => { assert.equal(T.asked.filter(a => a.method === 'POST').length, 0, 'the song was handed over'); assert.equal(left(T), 0); };
// The break: a dead end, or an approximate split that does not say it is one.
test('with no model on this Mac it says why, and offers the approximate split or another try', async T => {
  fs.writeFileSync(path.join(T.tmp, 'parts/gone'), ''); await opened(T); const p = T.page; await part(T, 'instrumental').click(); await p.locator('#dkGo').click(); await p.locator('#dkRough').waitFor(); assert.match(await T.say('#dkWhy'), /model file is not on this Mac/i); await doingNothing(T);
  fs.rmSync(path.join(T.tmp, 'parts/gone')); await p.locator('#dkAgain').click(); await p.locator('#dkHear').waitFor(); assert.deepEqual(await ticked(T), ['instrumental']); assert.equal(await T.sees('#dkRough'), false); assert.ok(!/approximate split/i.test(await T.say('#dkHear')), 'a real split was called approximate');
});
const rows = T => T.page.locator('#dkRows [data-row]').evaluateAll(r => r.map(x => x.dataset.row));
// The break: parts offered that this way of splitting cannot make, or a "voice" that is only the song again.
test('with the splitter not running, the approximate split gives an instrumental and a voice, and says what it is', async T => {
  await opened(T); await T.eng.stop(); const p = T.page; await part(T, 'drums').click(); await p.locator('#dkGo').click(); await p.locator('#dkRough').waitFor(); assert.match(await T.say('#dkWhy'), /Start Sample Desk/);
  await p.locator('#dkRough').click(); await p.locator('#dkHear').waitFor(); assert.match(await T.say('#dkHear'), /Approximate/); assert.match(await T.say('#dkHear'), /drums/i, 'nothing was said about the drums he asked for'); assert.deepEqual(await rows(T), ['instrumental', 'vocals']); assert.equal(await p.locator('#dkClips [data-clip]').count(), 0);
  const only = async r => { for (const x of ['instrumental', 'vocals']) await p.locator('#dkRows [data-row="' + x + '"] input').setChecked(x === r); return seek(T, 16.7); }; await p.locator('#dkPlay').click(); const band = await only('instrumental'), voice = await only('vocals');
  assert.ok(band.lead < 0.35 * voice.lead && voice.adlibs < 0.5 * band.adlibs, 'the two are not apart: ' + JSON.stringify({ band, voice }));
});
// The break: the website reaching for a program on his Mac, which a browser would refuse, or on somebody else's.
test('on the public page nothing on this Mac is looked for, and it says where real parts are made', async T => {
  await opened(T, SITE); const p = T.page; await part(T, 'instrumental').click(); T.asked.length = 0; await p.locator('#dkGo').click(); await p.locator('#dkRough').waitFor(); assert.deepEqual(T.asked, []); assert.match(await T.say('#dkWhy'), /on your Mac.*Start Sample Desk/); assert.equal(await T.sees('#dkAgain'), false, 'a second try cannot help here');
  await p.locator('#dkRough').click(); await p.locator('#dkHear').waitFor(); assert.deepEqual(await ticked(T), ['instrumental']); assert.deepEqual(T.asked, []);
});

// ---------- his music folder ----------
const MUSIC = { 'Mara Vell/Night Bus.wav': 1, 'Mara Vell/Night Bus (Live).wav': 1, 'Mara Vell/Morning.wav': 0, 'Old/Mara Vell - Night Bus demo.mp3': 0, 'Old/The Night.mp3': 0, 'Other/Day Train.flac': 0, 'Other/cover.jpg': 0, 'Other/Night Bus.txt': 0 };
const folderAt = T => { const dir = path.join(T.tmp, 'music'); for (const [f, real] of Object.entries(MUSIC)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); if (real) fs.copyFileSync(T.file, path.join(dir, f)); else fs.writeFileSync(path.join(dir, f), 'x' + f); } return dir; };
const print = dir => fs.readdirSync(dir, { recursive: true }).sort().map(f => { const s = fs.statSync(path.join(dir, f)); return f + ' ' + s.mtimeMs + ' ' + s.ctimeMs + ' ' + s.mode + ' ' + (s.isFile() ? require('crypto').createHash('sha1').update(fs.readFileSync(path.join(dir, f))).digest('hex') : 'folder'); });
// The break: a song opened without his word, a file that is not a song offered, or anything in the folder touched.
test('a streaming link finds his own copy: the best three from his folder, and he says which', async T => {
  const dir = folderAt(T), before = print(dir), p = T.page; T.answers['https://www.youtube.com/oembed'] = () => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ title: 'Mara Vell - Night Bus (Official Video)', author_name: 'Mara Vell' }) });
  await p.addInitScript(() => { delete window.showDirectoryPicker; }); await T.open(); await p.locator('#dkLink').fill('https://youtu.be/dQw4w9WgXcQ'); await p.locator('#dkLoad').click(); await p.locator('#dkFolder').waitFor(); assert.match(await T.say('#dkFind'), /Night Bus/); T.asked.length = 0;
  await p.locator('#dkFolderIn').setInputFiles(dir); await p.locator('#dkMatches [data-match]').first().waitFor(); const found = await p.locator('#dkMatches [data-match]').allInnerTexts(); assert.equal(found.length, 3, found.join(' / ')); assert.match(found[0], /Night Bus\.wav/); assert.ok(found.every(x => /Night Bus/.test(x)), found.join(' / ')); assert.equal(await T.sees('#dkCard'), false, 'opened before he said which');
  await p.locator('#dkMatches [data-match]').first().click(); await p.locator('#dkCard').waitFor(); assert.match(await T.say('#dkCard'), /Mara Vell.*Night Bus/s); assert.equal(await T.sees('#dkFind'), false); assert.deepEqual(T.asked.filter(a => !a.own || a.method !== 'GET' || /jobs|health/.test(a.url)), [], 'something was sent'); assert.deepEqual(print(dir), before, 'the folder changed');
});

// ---------- links to his own files ----------
// The break: the share page fetched instead of the file, a second request, or a dead end when a host refuses.
test('a link to a file, or a Dropbox link, opens the song with one request', async T => {
  await T.open(); const p = T.page, wav = () => ({ status: 200, contentType: 'audio/wav', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(T.file) }); T.answers['https://files.example.com/'] = wav; T.answers['https://dl.dropboxusercontent.com/'] = wav;
  for (const [link, asks] of [['https://files.example.com/music/Mara%20Vell%20-%20Night%20Bus.wav', /^GET https:\/\/files\.example\.com\/music\/Mara%20Vell%20-%20Night%20Bus\.wav$/], ['https://www.dropbox.com/scl/fi/abc123/Mara%20Vell%20-%20Night%20Bus.wav?rlkey=k1&dl=0', /^GET https:\/\/dl\.dropboxusercontent\.com\/scl\/fi\/abc123\//]]) {
    T.asked.length = 0; await p.locator('#dkLink').fill(link); await p.locator('#dkLoad').click(); await p.waitForFunction(() => /Night Bus/.test(document.querySelector('#dkCard').innerText) && document.querySelector('#dkLoad').innerText === 'Load', null, { timeout: 5000 }).catch(async () => { throw new Error('not opened: ' + await T.say('#dkSay') + ' | asked: ' + T.out().join(', ') + ' | card: ' + await T.say('#dkCard')); }); const out = T.out(); assert.equal(out.length, 1, out.join(', ')); assert.match(out[0], asks); assert.match(await T.say('#dkCard'), /Mara Vell/); await p.locator('#dkCard').evaluate(e => { e.innerText = ''; }); }
  delete T.answers['https://files.example.com/']; await p.locator('#dkLink').fill('https://files.example.com/other.wav'); await p.locator('#dkLoad').click(); await p.locator('#dkSay', { hasText: 'drop it here' }).waitFor(); assert.ok(!/use Import/i.test(await T.say('#dkSay')));
});
// The break: a Cancel after which the song turns up all the same.
test('a link that takes too long can be cancelled, and the song does not turn up later', async T => {
  await T.open(); const p = T.page; let give; T.answers['https://files.example.com/'] = () => new Promise(r => { give = () => r({ status: 200, contentType: 'audio/wav', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(T.file) }); });
  await p.locator('#dkLink').fill('https://files.example.com/slow.wav'); await p.locator('#dkLoad').click(); await p.locator('#dkLoad', { hasText: 'Cancel' }).waitFor(); await p.locator('#dkLoad').click(); await p.locator('#dkLoad', { hasText: 'Load' }).waitFor(); assert.match(await T.say('#dkSay'), /Stopped/); give(); await p.waitForTimeout(700); assert.equal(await T.sees('#dkCard'), false);
});

// ---------- files ----------
// A WAV file as numbers, read here and not with the page's own reader.
const wavIn = b => { let p = 12, fmt = null; for (; p < b.length; p += 8 + b.readUInt32LE(p + 4) + (b.readUInt32LE(p + 4) & 1)) { const t = b.toString('latin1', p, p + 4); if (t === 'fmt ') fmt = { kind: b.readUInt16LE(p + 8), n: b.readUInt16LE(p + 10), sr: b.readUInt32LE(p + 12), bits: b.readUInt16LE(p + 22) }; if (t === 'data') break; }
  const by = fmt.bits / 8, N = b.readUInt32LE(p + 4) / by / fmt.n, ch = Array.from({ length: fmt.n }, () => new Float64Array(N)); for (let i = 0, o = p + 8; i < N; i++) for (let c = 0; c < fmt.n; c++, o += by) ch[c][i] = fmt.kind === 3 ? b.readFloatLE(o) : fmt.bits === 24 ? b.readIntLE(o, 3) / 8388608 : b.readInt16LE(o) / 32768; return { ...fmt, ch, N }; };
const saved = async (T, go) => { const [d] = await Promise.all([T.page.waitForEvent('download', { timeout: 30000 }), go()]); return { name: d.suggestedFilename(), bytes: fs.readFileSync(await d.path()) }; };

// ---------- flipping ----------
const loud = T => T.page.evaluate(() => { const a = window.__ear; if (!a) return 0; const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length); });
const kept = T => T.page.evaluate(() => localStorage.getItem('aura-studio-v6'));
// The break: an idea that changes his loop, or his song, before he says so.
test('three ideas: hearing one changes nothing, and "Use this" puts it on the table', async T => {
  await split(T, 'drums and bass'); const p = T.page, table = () => p.locator('#dkTable').innerText(), order = () => p.locator('#dkSlots [data-slot]').allInnerTexts(); await p.locator('#dkFlipGo').click(); await p.locator('#dkTable').waitFor(); const before = await table(), was = await kept(T);
  await p.locator('#dkIdeasGo').click(); await p.locator('[data-idea]').nth(2).waitFor(); const told = await p.locator('[data-idea]').allInnerTexts(); assert.equal(told.length, 3); for (const t of told) { assert.match(t, /Bars? \d+/); assert.match(t, /Leaves out/); } assert.equal(await loud(T), 0);
  for (const i of [0, 1, 2]) { await p.locator('[data-idea="' + i + '"] .dkhear').click(); await p.locator('[data-idea="' + i + '"] .dkhear', { hasText: 'Stop' }).waitFor(); let l = 0; for (let k = 0; k < 20 && l < .01; k++) { await p.waitForTimeout(100); l = await loud(T); } assert.ok(l >= .01, 'idea ' + (i + 1) + ' cannot be heard'); }
  await p.locator('[data-idea="2"] .dkhear').click(); assert.equal(await table(), before, 'hearing an idea changed the table'); assert.equal(await kept(T), was, 'hearing an idea changed the song');
  await p.locator('[data-idea="1"] .dkuse').click(); assert.notEqual(await table(), before); assert.ok((await order()).some(x => /\u2013/.test(x)), 'the idea has a rest in it, and the table shows none: ' + (await order()).join(' ')); assert.equal(await kept(T), was, 'using an idea changed the song');
});
// The app's own Export button, and how well the first bars of it match pieces of the made song: `want` names a bar of the song for each of them.
// Aura's master looks ahead twice, 6 ms each, so everything in an export is 12 ms late together; `lag` is what is left after that.
// `demo`: a Demo Only loop is in the track, so Aura asks first and he says yes.
const exported = async (T, demo) => wavIn((await saved(T, async () => { await T.page.locator('#exportX').click(); if (demo) await T.page.locator('#demoGo').click(); })).bytes);
const matches = (T, w, part, want, late = 529) => want.map((n, k) => { const M = T.made, len = 240 / M.bpm * 44100, at = Math.round(k * len), src = Math.round((M.start + (n - 1) * 240 / M.bpm) * 44100), p = M.parts[part]; let best = { r: -1 };
  for (let lag = late - 300; lag <= late + 300; lag += 3) { let a = 0, b = 1e-9, c = 1e-9; for (let i = 2000; i < len - 2000; i += 37) { const x = w.ch[0][at + i + lag] + w.ch[1][at + i + lag], y = p[0][src + i] + p[1][src + i]; a += x * y; b += x * x; c += y * y; } const r = a / Math.sqrt(b * c); if (r > best.r) best = { r, lag: lag - late }; } return best; });
// The break: a loop that is in his export before he said so, in the wrong order, or off the beat.
test('the loop goes into the song muted; once he includes it, the export has it in his order and on the beat', async T => {
  const p = T.page; await split(T, 'the melody'); await p.locator('#dkFlipGo').click(); await p.locator('#dkBars').selectOption('2'); await p.locator('#dkBarFrom').fill('6'); await p.locator('#dkBarFrom').press('Tab'); await p.locator('#dkPieceUp').click(); await p.locator('[data-slot="2"]').click(); await p.locator('#dkPieceDown').click(); assert.deepEqual(await p.locator('[data-slot]').allInnerTexts(), ['2', '1']);
  await p.locator('#dkFit').selectOption('own'); await p.locator('#dkIn').click(); await p.locator('#dkInclude').waitFor(); assert.match(await T.say('#dkPlaced'), /muted/); await p.locator('#dkDone').click(); await p.locator('#sampleDesk.on').waitFor({ state: 'detached' }); assert.equal(await p.locator('#bpm').inputValue(), String(Math.round(T.made.bpm)));
  await p.getByRole('button', { name: 'Studio', exact: true }).click(); await p.locator('button[title^="Solo Atmosphere"]').click();      // Aura starts with a groove of its own: only this lane is heard now
  const before = await exported(T); for (const m of matches(T, before, 'melody', [7, 6])) assert.ok(m.r < .5, 'the loop is in the export before he included it: ' + m.r);
  await p.locator('#pathSample').click(); await p.locator('#dkInclude').click(); await p.locator('#sampleDesk.on').waitFor({ state: 'detached' }); const w = await exported(T, true); for (const [i, m] of matches(T, w, 'melody', [7, 6, 7, 6]).entries()) { assert.ok(m.r > .9, 'bar ' + (i + 1) + ' is not the piece he put there: ' + m.r.toFixed(2)); assert.ok(Math.abs(m.lag) <= 88, 'bar ' + (i + 1) + ' is ' + m.lag + ' samples off'); }
});
// Bars 7 and 6 of the melody, one after the other: laid out on the table, and then on the lane; `include` says yes to it.
const layLoop = async T => { const p = T.page; await split(T, 'the melody'); await p.locator('#dkFlipGo').click(); await p.locator('#dkBars').selectOption('2'); await p.locator('#dkBarFrom').fill('6'); await p.locator('#dkBarFrom').press('Tab'); await p.locator('#dkPieceUp').click(); await p.locator('[data-slot="2"]').click(); await p.locator('#dkPieceDown').click(); await p.locator('#dkFit').selectOption('own'); };
const placeLoop = async (T, include) => { const p = T.page; await layLoop(T); await p.locator('#dkIn').click(); await p.locator(include ? '#dkInclude' : '#dkDone').click(); await p.locator('#sampleDesk.on').waitFor({ state: 'detached' }); await p.getByRole('button', { name: 'Studio', exact: true }).click(); };
const SCHEMA = JSON.parse(fs.readFileSync(path.join(__dirname, '../../docs/aura-project.schema.json'), 'utf8')), VALIDATE = fs.readFileSync(path.join(__dirname, '../schema-validate.js'), 'utf8');
const alone = T => T.page.locator('button[title^="Solo Atmosphere"]').click();
// The break: the box that says "It is in your song, muted" still there after he included the loop.
test('the desk says "muted" only while it is true', async T => {
  const p = T.page, again = async () => { await p.locator('#pathSample').click(); await p.locator('#dkIn').waitFor(); }; await placeLoop(T, false);
  await again(); assert.equal(await T.sees('#dkPlaced'), true, 'he left it muted, and the desk no longer says so'); await p.locator('#dkInclude').click(); await p.locator('#sampleDesk.on').waitFor({ state: 'detached' });
  await again(); assert.equal((await lane(T)).muted, false); assert.equal(await T.sees('#dkPlaced'), false, 'the loop is in his track, and the desk still says it is muted');
  await p.locator('#dkIn').click(); await p.locator('#dkSwapYes').click(); await p.locator('#dkInclude').waitFor(); await p.locator('#dkMineOn').click(); assert.equal(await T.sees('#dkPlaced'), false, 'he included it in the box at the top, and the one below still says it is muted');
});
// The break: a loop, or his choice to include it, that a reload loses.
test('after a reload the loop is back on its lane, included as it was, and in the export', async T => {
  await placeLoop(T, true); await alone(T); await T.page.waitForTimeout(400); await T.page.reload(); await T.page.locator('.sa-lane[data-lane="atmosphere"] .sa-clip').waitFor(); const w = await exported(T, true); for (const [i, m] of matches(T, w, 'melody', [7, 6, 7, 6]).entries()) assert.ok(m.r > .9 && Math.abs(m.lag) <= 88, 'bar ' + (i + 1) + ': ' + JSON.stringify(m));
});
// What the Sample lane holds: whether there is a clip on it, whether it is muted, and the song's own record of it.
const lane = T => T.page.evaluate(() => { const l = document.querySelector('.sa-lane[data-lane="atmosphere"]'), c = l && l.querySelector('.sa-clip'), s = JSON.parse(localStorage.getItem('aura-studio-v6') || '{}'); return { clip: !!c, muted: !!(c && c.classList.contains('muted')), saved: s.lp ? s.lp.on : null, tempo: s.bpm }; });
// The break: an Undo that leaves the loop playing in a song that no longer has it, or a Redo that brings it back without its sound.
test('undo takes the loop out again, include and all, and redo brings it back', async T => {
  const p = T.page; await T.open(); await p.locator('#dkClose').click(); const first = (await lane(T)).tempo; await placeLoop(T, true); const now = async want => { for (let i = 0; i < 30; i++) { if (require('util').isDeepStrictEqual(await lane(T), want)) return; await p.waitForTimeout(60); } assert.deepEqual(await lane(T), want); };
  await now({ clip: true, muted: false, saved: 1, tempo: 92 }); await p.locator('#undoX').click(); await now({ clip: true, muted: true, saved: 0, tempo: 92 }); await p.locator('#undoX').click(); await now({ clip: false, muted: false, saved: null, tempo: first });
  await p.locator('#redoX').click(); await now({ clip: true, muted: true, saved: 0, tempo: 92 }); await p.locator('#redoX').click(); await now({ clip: true, muted: false, saved: 1, tempo: 92 });
});
// The break: his song's own beat gone from its lane because he tried a loop.
test('a loop never takes the place of his beat without asking', async T => {
  const p = T.page; await T.open(); const beat = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('aura-studio-v6')); s.beat = { name: 'my own beat 92bpm.wav', dur: 90, size: 1 }; const t = JSON.stringify(s); addEventListener('pagehide', () => localStorage.setItem('aura-studio-v6', t)); return s.beat; }), song = () => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('aura-studio-v6')); return { beat: s.beat || null, loop: !!s.lp }; });
  await split(T, 'the drums'); assert.deepEqual(await song(), { beat, loop: false }); await p.locator('#dkFlipGo').click(); await p.locator('#dkIn').click(); await p.locator('#dkSwap').waitFor(); assert.match(await T.say('#dkSwap'), /my own beat 92bpm\.wav/); await p.locator('#dkSwapNo').click(); assert.equal(await T.sees('#dkSwap'), false); assert.deepEqual(await song(), { beat, loop: false });
  await p.locator('#dkIn').click(); await p.locator('#dkSwapYes').click(); await p.locator('#dkInclude').waitFor(); assert.deepEqual(await song(), { beat: null, loop: true }); await p.locator('#dkDone').click(); await p.locator('#undoX').click(); assert.deepEqual(await song(), { beat, loop: false });
});
// The break: a song file that loses the loop or its tag, or one that carries the sound of someone's record out of this browser.
test('the song file keeps the loop by its name and id, never its sound; another browser says what is missing', async T => {
  const p = T.page, file = async () => { await p.keyboard.press('Meta+s'); await p.locator('#nameOk').waitFor(); return saved(T, () => p.locator('#nameOk').click()); }, on = async want => { for (let i = 0; i < 40; i++) { const l = await lane(T); if (l.clip === want) return l; await p.waitForTimeout(60); } assert.fail('the lane is ' + JSON.stringify(await lane(T))); };
  await T.open(); await p.locator('#dkClose').click(); const plain = await file(), o0 = JSON.parse(plain.bytes); assert.ok(o0.schemaVersion <= 3, 'a song without a loop asks for ' + o0.schemaVersion); assert.equal('sampleLoop' in o0.project, false);
  await placeLoop(T, true); const f = await file(), o = JSON.parse(f.bytes), l = o.project.sampleLoop; assert.equal(o.schemaVersion, 7); assert.equal(l.name, 'Mara Vell \u2013 Night Bus (Melody loop)'); assert.equal(l.tag, 'demo'); assert.ok(f.bytes.length < plain.bytes.length + 1000, 'the file grew by ' + (f.bytes.length - plain.bytes.length));
  // The written format (docs/aura-project.schema.json) must describe this file, and refuse one that says less than the truth about it.
  const wrong = change => { const x = JSON.parse(f.bytes); change(x); return p.evaluate(async ([x, s, v]) => { (0, eval)(v); return window.AuraSchema.validate(s, x); }, [x, SCHEMA, VALIDATE]); };
  assert.deepEqual(await wrong(() => {}), []); for (const bad of [x => { x.schemaVersion = 8; }, x => { x.project.sampleLoop.tag = 'free'; }, x => { delete x.project.sampleLoop.tag; }, x => { x.project.sampleLoop.id = '../../x'; }]) assert.ok((await wrong(bad)).length, 'the format accepts ' + bad);
  const a = path.join(T.tmp, 'plain.aura'), b = path.join(T.tmp, 'loop.aura'); fs.writeFileSync(a, plain.bytes); fs.writeFileSync(b, f.bytes); await p.locator('#auraFile').setInputFiles(a); await on(false); await p.locator('#auraFile').setInputFiles(b); assert.equal((await on(true)).muted, false);
  const c2 = await T.ctx.browser().newContext(), q = await c2.newPage(); await q.goto(T.base); await q.locator('#auraFile').setInputFiles(b); await q.locator('#toast', { hasText: 'is not in this browser' }).waitFor(); assert.match(await q.locator('#toast').innerText(), /Night Bus/); assert.equal(await q.locator('.sa-lane[data-lane="atmosphere"] .sa-clip').count(), 0); await c2.close();
});// The break: the loop he put in his track gone because he tried another one.
test('a loop that is in his track is not swapped for another without asking', async T => {
  const p = T.page, now = () => p.evaluate(() => JSON.parse(localStorage.getItem('aura-studio-v6')).lp); await placeLoop(T, true); const mine = await now(); assert.equal(mine.on, 1); await p.locator('#pathSample').evaluate(b => b.click());
  await p.locator('#dkIn').click(); await p.locator('#dkSwap').waitFor(); assert.ok((await T.say('#dkSwap')).includes(mine.name)); await p.locator('#dkSwapNo').click(); assert.deepEqual(await now(), mine);
});
// The break: the loop's record left in the song when another recording takes its lane, so a reload puts the loop back; or that recording heard at once, because the loop was.
test('another recording dropped on Aura takes the place of the loop, muted, and the loop does not come back', async T => {
  const p = T.page, clip = name => p.locator('.sa-lane[data-lane="atmosphere"] .sa-clip[title*="' + name + '"]'); await placeLoop(T, true); assert.equal(await clip('Night Bus').count(), 1); assert.deepEqual([(await lane(T)).muted, (await lane(T)).saved], [false, 1]);
  const d = await p.evaluateHandle(b => { const t = new DataTransfer(); t.items.add(new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], 'another song.wav', { type: 'audio/wav' })); return t; }, song.wav(T.made.parts.bass, 44100).toString('base64'));
  await p.dispatchEvent('#v-smp', 'drop', { dataTransfer: d }); await clip('another song').waitFor({ timeout: 15000 }); assert.equal((await lane(T)).muted, true);
  await p.reload(); await p.locator('#pathSample').waitFor({ state: 'attached' }); await p.waitForTimeout(1200); assert.deepEqual([(await lane(T)).saved, await clip('Night Bus').count()], [null, 0]);
});
// Drops a sound file on Aura's own import, as he would. `is` waits until the lane holds what is named, and says whether it is muted.
const onLane = (T, name) => T.page.locator('.sa-lane[data-lane="atmosphere"] .sa-clip[title*="' + name + '"]'), M = T => T.page.locator('.sa-lane[data-lane="atmosphere"] .sa-lane-hd button').filter({ hasText: /^M$/ }).click();
const is = async (T, name, muted, why) => { await onLane(T, name).waitFor({ timeout: 15000 }); for (let i = 0; i < 20 && (await lane(T)).muted !== muted; i++) await T.page.waitForTimeout(50); assert.equal((await lane(T)).muted, muted, why || name + (muted ? ' is in his track' : ' is muted')); };
const drop = async (T, name = 'another song.wav', part = 'bass') => { const d = await T.page.evaluateHandle(([b, n]) => { const t = new DataTransfer(); t.items.add(new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], n, { type: 'audio/wav' })); return t; }, [song.wav(T.made.parts[part], 44100).toString('base64'), name]); await T.page.dispatchEvent('#v-smp', 'drop', { dataTransfer: d }); await onLane(T, name).waitFor({ timeout: 15000 }); };
const studio = T => T.page.getByRole('button', { name: 'Studio', exact: true }).click(), shut = T => T.page.locator('#dkClose').click();
// The break: his loop gone for good because a file landed on it, the file gone because he went back to the loop, or no Redo a moment later.
test('a file dropped on his loop: Undo brings the loop back, in his track as it was, and Redo the file, muted', async T => {
  const p = T.page; await placeLoop(T, true); await drop(T); await is(T, 'another song', true); await p.locator('#undoX').click(); await is(T, 'Night Bus', false); await p.waitForTimeout(4500); assert.equal(await p.locator('#redoX').isDisabled(), false, 'Redo is gone'); await p.locator('#redoX').click(); await is(T, 'another song', true); await p.locator('#undoX').click(); await is(T, 'Night Bus', false);
  await alone(T); const w = await exported(T, true); for (const [i, m] of matches(T, w, 'melody', [7, 6, 7, 6]).entries()) assert.ok(m.r > .9, 'bar ' + (i + 1) + ': ' + JSON.stringify(m));
});
// The break: someone's record in the sound of a new project, because the mixer went back to its first settings with the file still on its lane.
for (const [what, item, then, named] of [['a new project', 'New Project', null, 'Untitled'], ['Aura\'s finished example', 'Start something new', '[data-w="demo"]', 'Aura Demo']])
  test('a file he never included stays out of ' + what, async T => {
    const p = T.page; p.on('dialog', d => d.accept()); await T.open(); await shut(T); await studio(T); await drop(T); await is(T, 'another song', true); await p.locator('#projMenuBtn').click(); await p.getByRole('menuitem', { name: item }).click(); if (then) await p.locator('#welcome.on ' + then).click();
    await p.locator('#projName', { hasText: named }).waitFor(); await is(T, 'another song', true, 'it plays in ' + what);
  });
// The break: a loop he silenced with an M heard again after a reload, or a mixer reset that puts someone's record into his export.
test('an M on its lane is his last word on the loop, after a reload too, and a mixer reset leaves it', async T => {
  const p = T.page, says = async want => { await p.locator('#pathSample').evaluate(b => b.click()); await p.locator('#dkMine').waitFor(); assert.match(await T.say('#dkMine'), want); await shut(T); }; await placeLoop(T, true); await M(T); await is(T, 'Night Bus', true); await says(/Muted: your export leaves it out/);
  await p.reload(); await is(T, 'Night Bus', true, 'it is back in his track after a reload'); await p.evaluate(() => document.getElementById('mixReset').click()); await is(T, 'Night Bus', true, 'the mixer reset put it into his track'); await alone(T); for (const m of matches(T, await exported(T), 'melody', [7, 6])) assert.ok(m.r < .5, 'it is in the export: ' + m.r);
  await alone(T); await M(T); await is(T, 'Night Bus', false); await says(/In your track/); await p.waitForTimeout(300); await p.reload(); await is(T, 'Night Bus', false, 'it is muted again after a reload');
});
// The break: the loop of a song he has not opened for a while gone, because he has made others since.
test('his loop stays in this browser, however many others are made after it', async T => {
  const p = T.page; await placeLoop(T, true); await p.waitForTimeout(400); await p.evaluate(async () => { const L = window.AuraSampleDesk.loops, one = () => new Float32Array(64); for (let i = 1; i <= 45; i++) await L.put((Date.now() + i * 1000).toString(36) + '-0000000000', { ch: [one(), one()], sr: 44100, loop: 60 }); }); await p.reload(); await is(T, 'Night Bus', false);
});
// The break: on its card, settings that a reload forgets, or "the whole thing", after which a loop plays once and stops.
// The clip is only pressed, not clicked: where the end of a click lands on the lane beside it, Aura lets go of the clip again, today's live version too.
test('the card of a loop offers what works for a loop, and an ordinary recording gets the rest back', async T => {
  const p = T.page, seen = () => p.evaluate(() => ['refSect', 'refLock', 'impMode', 'refMyBeat', 'refAnalyze'].filter(id => document.getElementById(id).getClientRects().length)), clip = async name => { await onLane(T, name).dispatchEvent('pointerdown'); await p.locator('#saClipBar').waitFor(); return p.locator('#saClipActs button').allInnerTexts(); };
  await placeLoop(T, false); assert.deepEqual(await clip('Night Bus'), ['Show the loop']); await p.locator('#saClipActs button').first().click(); await p.locator('#refCard', { hasText: 'Night Bus' }).waitFor(); assert.deepEqual(await seen(), []);
  assert.match(await T.say('#refCard'), /Your loop[^]*Its bars, order, pitch and speed are set in/); for (const id of ['#refPlay', '#refInclude', '#refReplace', '#smpClear']) assert.equal(await T.sees(id), true, id + ' is not there');
  await drop(T); assert.deepEqual(await clip('another song'), ['Choose the part', 'Whole file']); await p.locator('#saClipActs button').first().click(); await p.locator('#refCard', { hasText: 'Your recording' }).waitFor(); assert.deepEqual(await seen(), ['refSect', 'refLock', 'impMode', 'refMyBeat', 'refAnalyze']);
});
// The break: a loop that jumps to its first beat when he includes it during Play, or slides off the beat when he changes the tempo.
test('while the song plays, including the loop or changing the tempo leaves it on the beat', async T => {
  const p = T.page, loops = () => p.evaluate(() => window.__loops.map(s => +s.playbackRate.value.toFixed(3))); await T.ctx.addInitScript(() => { window.__loops = []; const go = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { if (this.loop && !(this.context instanceof OfflineAudioContext)) window.__loops.push(this); return go.apply(this, a); }; });
  await placeLoop(T, false); await p.evaluate(() => { window.__loops.length = 0; document.getElementById('play').click(); }); await p.waitForTimeout(900); const was = await loops(); assert.ok(was.length >= 1, 'no loop is playing'); await p.evaluate(() => document.getElementById('refInclude').click()); await p.waitForTimeout(300); assert.equal((await loops()).length, was.length, 'it was started again');
  await p.evaluate(() => { const b = document.getElementById('bpm'); b.value = '110'; for (const k of ['input', 'change']) b.dispatchEvent(new Event(k, { bubbles: true })); }); await p.waitForTimeout(700); const rate = (await loops()).pop(); assert.ok(Math.abs(rate - was[was.length - 1] * 110 / 92) < .004, 'it plays at ' + rate + ' of its speed, and the song at ' + (110 / 92).toFixed(3));
  const bpm = await p.evaluate(() => { const at = () => +document.getElementById('bpm').value; for (const v of document.querySelectorAll('#vibes .vibe')) { v.click(); if (at() !== 110) return at(); } return 0; }); assert.ok(bpm, 'no vibe has another tempo'); await p.waitForTimeout(700); const vibe = (await loops()).pop(); assert.ok(Math.abs(vibe - bpm / 92) < .004, 'after a vibe of ' + bpm + ' BPM it plays at ' + vibe + ' of its speed, and the song at ' + (bpm / 92).toFixed(3)); await p.evaluate(() => document.getElementById('play').click());
});
// The break: someone's record in a song that never had it, because Undo went back to before it came.
test('Undo all the way back leaves an empty lane, and Redo brings each thing back as it was', async T => {
  const p = T.page, step = k => p.locator('#' + k + 'X').click(); await T.open(); await shut(T); await placeLoop(T, false); await drop(T); await p.evaluate(() => document.getElementById('refInclude').click()); await is(T, 'another song', false);
  await step('undo'); await is(T, 'another song', true); await step('undo'); await is(T, 'Night Bus', true); await step('undo'); await p.locator('.sa-lane[data-lane="atmosphere"] .sa-clip').waitFor({ state: 'detached' }); await p.waitForTimeout(4500); assert.equal((await lane(T)).clip, false);
  await step('redo'); await is(T, 'Night Bus', true); await step('redo'); await is(T, 'another song', true); await step('redo'); await is(T, 'another song', false);
});
// The break: the record he included in one song, playing in the next one he opens.
test('another song he opens does not have the import of the last one in it', async T => {
  const p = T.page; p.on('dialog', d => d.accept()); await T.open(); await shut(T); await studio(T); await p.keyboard.press('Meta+s'); await p.locator('#nameOk').waitFor(); const f = await saved(T, () => p.locator('#nameOk').click()), at = path.join(T.tmp, 'other.aura'); fs.writeFileSync(at, f.bytes);
  await p.locator('#projMenuBtn').click(); await p.getByRole('menuitem', { name: 'New Project' }).click(); await p.locator('#projName', { hasText: 'Untitled' }).waitFor(); await drop(T); await p.evaluate(() => document.getElementById('refInclude').click()); await is(T, 'another song', false);
  await p.locator('#auraFile').setInputFiles(at); await p.locator('#toast', { hasText: 'Opened' }).waitFor(); await is(T, 'another song', true, 'the last song\'s import plays in this one');
});
// The break: one bar of a loop in the file, where Play goes round all of it.
test('with nothing arranged, the export has the whole loop', async T => {
  const p = T.page; await placeLoop(T, true); await p.waitForTimeout(400); await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('aura-studio-v6')); s.song = (s.song || []).map(() => null); const t = JSON.stringify(s); addEventListener('pagehide', () => localStorage.setItem('aura-studio-v6', t)); }); await p.reload(); await is(T, 'Night Bus', false);
  assert.equal(await p.evaluate(() => (JSON.parse(localStorage.getItem('aura-studio-v6')).song || []).some(x => x != null)), false, 'the song is still arranged'); await alone(T); for (const [i, m] of matches(T, await exported(T, true), 'melody', [7, 6]).entries()) assert.ok(m.r > .9, 'bar ' + (i + 1) + ': ' + JSON.stringify(m));
});
// The break: the last bars of his song without the loop, under a voice that sings on past them.
test('under a voice that goes on past the last bar, the loop goes on too', async T => {
  const p = T.page; await placeLoop(T, true); await alone(T); const bars = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('aura-studio-v6')).song || []; return s.reduce((m, x, i) => x != null ? i + 1 : m, 0) || 1; }), bar = 240 / 92, n = Math.round((bars + 3.4) * bar * 44100), tone = Float32Array.from({ length: n }, (_, i) => .004 * Math.sin(i * 2 * Math.PI * 330 / 44100));
  await p.locator('#takeFile').setInputFiles({ name: 'my voice.wav', mimeType: 'audio/wav', buffer: song.wav([tone, tone], 44100) }); await p.locator('#toast', { hasText: 'my voice' }).waitFor({ timeout: 15000 }); const w = await exported(T, true), all = matches(T, w, 'melody', Array.from({ length: bars + 4 }, (_, k) => k % 2 ? 6 : 7));
  for (let k = bars; k < bars + 4; k++) assert.ok(all[k].r > .9, 'bar ' + (k + 1) + ', after the last one of ' + bars + ', does not have it: ' + JSON.stringify(all[k]));
});
// The break: a loop he can no longer mute, tag or take out once the page has been reloaded, because the desk has forgotten it.
test('after a reload the desk shows the loop in his song: he can say whose it is, mute it, and take it out', async T => {
  const p = T.page, now = async want => { const look = () => p.evaluate(() => { const l = JSON.parse(localStorage.getItem('aura-studio-v6')).lp; return l ? l.tag + ' ' + l.on : 'none'; }); for (let i = 0; i < 30 && await look() !== want; i++) await p.waitForTimeout(60); assert.equal(await look(), want); };
  await placeLoop(T, true); await p.reload(); await p.locator('.sa-lane[data-lane="atmosphere"] .sa-clip').waitFor(); await p.locator('#pathSample').evaluate(b => b.click()); await p.locator('#dkMine').waitFor(); assert.ok((await T.say('#dkMine')).includes('Mara Vell \u2013 Night Bus (Melody loop)')); assert.deepEqual(await p.locator('#dkMine [aria-pressed="true"]').allInnerTexts(), ['Demo Only']);
  await p.locator('#dkMine [data-tag="licensed"]').click(); await now('licensed 1'); await p.locator('#dkMineOn').click(); await now('licensed 0'); assert.equal((await lane(T)).muted, true); await p.locator('#dkMineOn').click(); await now('licensed 1');
  await p.locator('#dkMineOut').click(); await now('none'); assert.equal((await lane(T)).clip, false); assert.equal(await T.sees('#dkMine'), false); await p.locator('#dkClose').click(); await p.locator('#pathSample').evaluate(b => b.click()); assert.equal(await T.sees('#dkMine'), false);
});
// Where in the song the loop on the lane begins: its first second, read back from where it is kept, held against the melody around `near`.
const cameFrom = async (T, near) => { const x = await T.page.evaluate(async () => { const f = await window.AuraSampleDesk.loops.get(JSON.parse(localStorage.getItem('aura-studio-v6')).lp.id); return [...f.ch[0].subarray(0, 44100)]; }), p = T.made.parts.melody[0]; let best = { r: -1 };
  for (let o = Math.round((near - 1) * 44100); o < (near + 1) * 44100; o += 4) { let a = 0, b = 1e-9, c = 1e-9; for (let i = 0; i < 44100; i += 16) { const v = p[o + i] || 0; a += x[i] * v; b += x[i] * x[i]; c += v * v; } const r = a / Math.sqrt(b * c); if (r > best.r) best = { r, at: o / 44100 }; } assert.ok(best.r > .9, 'the loop is not from there: ' + JSON.stringify(best)); return best.at; };
// The break: a loop still cut on the old beat after he has corrected where bar 1 is.
test('a corrected bar 1 moves the loop with it', async T => {
  const p = T.page, M = T.made, beat = 60 / M.bpm, six = M.start + 20 * beat; await placeLoop(T, false); await p.locator('#pathSample').evaluate(b => b.click()); await p.locator('[data-slot="1"]').click(); await p.locator('#dkPieceDown').click(); await p.locator('[data-slot="2"]').click(); await p.locator('#dkPieceUp').click(); await p.locator('#dkIn').click(); await p.locator('#dkInclude').waitFor(); assert.ok(Math.abs(await cameFrom(T, six) - six) < .01);
  await p.locator('#dkOneLater').click(); await p.locator('#dkIn').click(); await p.waitForTimeout(1200); const at = await cameFrom(T, six); assert.ok(Math.abs(at - six - beat) < .01, 'it still begins ' + ((at - six) / beat).toFixed(2) + ' beats after the old bar 6');
});
// The break: "loop the best 4 bars" that leaves him to find and cut them, or a saved loop that is a hair longer than its bars and drifts.
test('"loop the best 4 bars" lays them out by itself, and the loop can be saved on its own, exactly its bars long', async T => {
  const p = T.page, M = T.made; await split(T, 'loop the best 4 bars of the melody'); await p.locator('#dkTable').waitFor(); assert.equal(await p.locator('#dkBars').inputValue(), '4'); const n = +await p.locator('#dkBarFrom').inputValue(); assert.ok([1, 5].includes(n), 'bar ' + n + ' is not where the song comes back');
  await p.locator('#dkFit').selectOption('own'); await p.locator('#dkLoopSave').click(); assert.match(await T.say('#dkFlipSay'), /vibe/); await p.locator('#dkVibe').fill('late night'); const f = await saved(T, () => p.locator('#dkLoopSave').click()); assert.equal(f.name, bar(T, 'Mara Vell - Night Bus (Melody Loop) | Late Night | 92 BPM.wav'));
  const w = wavIn(f.bytes); assert.equal(w.N, Math.round(16 * 60 / M.bpm * 44100)); for (const [i, m] of matches(T, w, 'melody', [n, n + 1, n + 2, n + 3], 0).entries()) assert.ok(m.r > .97 && Math.abs(m.lag) <= 66, 'bar ' + (i + 1) + ': ' + JSON.stringify(m));
});
// The break: bars he named himself, moved to others Aura likes better.
test('a loop of bars he names is those bars, by number or by the clock', async T => {
  const p = T.page, on = async (ask, bar, bars, part) => { await p.locator('#dkAsk').fill(ask); await p.locator('#dkGo').click(); await p.locator('#dkFrom [data-from="' + part + '"][aria-pressed="true"]').waitFor(); assert.deepEqual([await p.locator('#dkBarFrom').inputValue(), await p.locator('#dkBars').inputValue()], [bar, bars], ask); };
  await split(T, 'the melody'); await on('loop bars 6 to 8 of the drums', '6', '3', 'drums'); await on('loop 0:16 to 0:21 of the bass', '7', '2', 'bass');
});

// The break: an ad-lib he dropped that is still in the loop, because the loop was made before he dropped it.
test('an ad-lib he drops is out of the loop too, also when the loop was made before', async T => {
  const p = T.page, level = async () => { const w = wavIn((await saved(T, () => p.locator('#dkLoopSave').click())).bytes); return Math.sqrt((w.ch[0].reduce((a, v) => a + v * v, 0) + w.ch[1].reduce((a, v) => a + v * v, 0)) / w.N); }; await split(T, 'loop bars 6 to 7 of the ad-libs');
  await p.locator('#dkFrom [data-from="adlibs"][aria-pressed="true"]').waitFor(); await p.locator('#dkBars').selectOption('1'); assert.equal(await p.locator('#dkBarFrom').inputValue(), '6'); await p.locator('#dkFit').selectOption('own'); await p.locator('#dkVibe').fill('late night'); const with1 = await level(); assert.ok(with1 > .01, 'bar 6 should hold the first ad-lib: ' + with1);
  await p.locator('#dkClips [data-clip="1"] .dkkeep').click(); const without1 = await level(); assert.ok(without1 < with1 / 100, 'dropped, and still in the loop: ' + without1 + ' against ' + with1);
});

// ---------- whose it is ----------
// The break: a loop from someone else's record that calls itself his, or a second song that takes over the first one's tag.
test('every song is Demo Only until he says otherwise, and its loop carries what he said', async T => {
  const p = T.page, tag = async want => { for (let i = 0; i < 30; i++) { if (await p.evaluate(() => (JSON.parse(localStorage.getItem('aura-studio-v6')).lp || {}).tag) === want) return; await p.waitForTimeout(60); } assert.fail('the loop does not say ' + want); }, pressed = () => p.locator('#dkCard [data-tag][aria-pressed="true"]').allInnerTexts();
  await split(T, 'the drums'); assert.deepEqual(await pressed(), ['Demo Only']); await p.locator('#dkFlipGo').click(); await p.locator('#dkIn').click(); await tag('demo'); await p.locator('#dkCard [data-tag="mine"]').click(); assert.deepEqual(await pressed(), ['Mine']); await tag('mine');
  await p.locator('#dkIn').click(); await tag('mine'); const other = path.join(T.tmp, 'Lio - Day Train.wav'); fs.copyFileSync(T.file, other); await p.locator('#dkFile').setInputFiles(other); await p.locator('#dkCard .dkname', { hasText: 'Day Train' }).waitFor(); assert.deepEqual(await pressed(), ['Demo Only']); await tag('mine');
});
// Rights and Sources, asked the way he asks it: what it lists, and whether it lets him confirm.
const rights = async T => { const p = T.page; await p.evaluate(() => document.getElementById('rightsRun').click()); return p.evaluate(() => ({ says: document.getElementById('rightsOut').innerText, may: !document.getElementById('rightsActs').hidden })); };
const LOOP = 'Mara Vell \u2013 Night Bus (Melody loop)', retag = async (T, t) => { await T.page.locator('#pathSample').evaluate(b => b.click()); await T.page.locator('#dkCard [data-tag="' + t + '"]').click(); await T.page.locator('#dkClose').click(); };
// The break: Aura letting him confirm he may release a record that has someone else's sample in it, or still calling it confirmed.
test('a Demo Only loop he can hear stands in the way of confirming his rights; Mine and Licensed do not', async T => {
  const p = T.page; await placeLoop(T, false); let r = await rights(T); assert.ok(r.says.includes('Left out of the export: ' + LOOP), r.says); assert.equal(r.may, true); await p.evaluate(() => document.getElementById('rightsConfirm').click()); assert.match((await rights(T)).says, /Confirmed\./);
  await p.evaluate(() => document.getElementById('refInclude').click()); r = await rights(T); assert.ok(r.says.includes('Demo Only, and in your track: ' + LOOP), r.says); assert.equal(r.may, false); assert.doesNotMatch(r.says, /Confirmed\./);
  assert.match(await p.evaluate(() => { document.getElementById('finishRun').click(); return document.getElementById('finishOut').innerText; }), /A Demo Only sample is in your track/, 'Finish gives another reason');
  await retag(T, 'licensed'); r = await rights(T); assert.ok(r.says.includes('Needs your permission: ' + LOOP), r.says); assert.equal(r.may, true, 'a licensed loop cannot be confirmed'); await p.evaluate(() => document.getElementById('rightsConfirm').click()); assert.match((await rights(T)).says, /Confirmed\./);
  await retag(T, 'demo'); r = await rights(T); assert.equal(r.may, false); assert.doesNotMatch(r.says, /Confirmed\./, 'confirmed for a licence that is no longer claimed'); await retag(T, 'mine'); assert.equal((await rights(T)).may, true);
});
// The break: someone else's sample leaving in his track, by either way out, without a word.
test('nothing leaves with a Demo Only sample in it until he says yes, and Mine is never asked about', async T => {
  const p = T.page, files = []; p.on('download', d => files.push(d.suggestedFilename())); await placeLoop(T, true); const all = () => p.evaluate(() => document.getElementById('exportAll').click()), one = () => p.locator('#exportX').click();
  for (const go of [one, all]) { await go(); await p.locator('#demoAsk').waitFor(); assert.ok((await T.say('#demoAsk')).includes(LOOP)); await p.locator('#demoBack').click(); await p.locator('#demoAsk').waitFor({ state: 'hidden' }); await p.waitForTimeout(700); assert.deepEqual(files, [], 'it left after he went back'); assert.doesNotMatch(await p.locator('#export').textContent(), /Saved|Rendering/); }
  await one(); await p.keyboard.press('Escape'); assert.equal(await T.sees('#demoAsk'), false); await p.waitForTimeout(500); assert.deepEqual(files, []); assert.ok((await saved(T, async () => { await one(); await p.locator('#demoGo').click(); })).bytes.length > 1e6);
  // The complete project says so too, in the file that goes with it.
  const [paper] = await Promise.all([p.waitForEvent('download', { predicate: d => /RIGHTS\.json$/.test(d.suggestedFilename()), timeout: 30000 }), (async () => { await all(); await p.locator('#demoGo').click(); })()]), told = JSON.parse(fs.readFileSync(await paper.path())).assets.find(a => a.id === 'ref');
  assert.deepEqual([told.category, told.included, told.releaseStatus], ['demo-only', true, 'blocked']); await p.waitForFunction(() => !document.getElementById('exportAll').disabled && !document.getElementById('export').classList.contains('disabled')); await retag(T, 'mine'); await saved(T, one); assert.equal(await T.sees('#demoAsk'), false); await p.waitForFunction(() => !document.getElementById('export').classList.contains('disabled'));
  await retag(T, 'demo'); await p.evaluate(() => document.getElementById('refInclude').click()); await saved(T, one); assert.equal(await T.sees('#demoAsk'), false, 'it asks about a loop that is muted');
});
// Whether each of these is on the screen with nothing over its middle. (A test's own click scrolls to its button first, so it can't tell.)
const reach = l => l.evaluateAll(b => b.map(x => { const r = x.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && x.contains(t); }));
// The break: pads that are not where he can press them, that play another piece than the one he laid there, or that forget whose they are.
test('the pieces of his loop go to the pads, one each, in his order, and Rights knows whose they are', async T => {
  const p = T.page, M = T.made, bar = n => M.start + (n - 1) * 240 / M.bpm, pads = p.locator('#sndPads .sndpad'); await layLoop(T); await p.locator('#dkPads').click(); await p.locator('#sampleDesk.on').waitFor({ state: 'detached' }); assert.equal(await pads.count(), 2); await p.waitForTimeout(300); assert.deepEqual(await reach(pads), [true, true], 'the pads are there, but not where he can see and press them');
  for (const [i, n] of [[0, 7], [1, 6]]) { await pads.nth(i).click(); const h = await hears(T, bar(n) + 1.2, .7); assert.ok(h.melody > .4 && h.rest < .1 && h.at > bar(n) - .02 && h.at < bar(n) + 1, 'pad ' + (i + 1) + ' plays ' + JSON.stringify(h) + ', bar ' + n + ' starts at ' + bar(n).toFixed(2)); await p.waitForTimeout(2200); }
  let r = await rights(T); assert.equal(r.may, true, 'pads he has not used yet stand in the way'); await p.locator('#sndBuild').click(); r = await rights(T); assert.equal(r.may, false); assert.ok(r.says.includes('Demo Only, and in your track: Section built from ' + LOOP), r.says);
});

// ---------- saving ----------
// The largest difference between a file and what it should be, sample for sample from the first: one sample late is already a large one.
const off = (w, want) => { let m = 0; for (const c of [0, 1]) for (let i = 0; i < w.N; i++) m = Math.max(m, Math.abs(w.ch[c][i] - want(c, i))); return m; };
const bar = (T, s) => T.kind === 'webkit' ? s : s.replace(/\|/g, '_');      // Chrome and Brave write | as _ in the name of a download
// The break: a part that starts late, is cut short, or has something else in it.
test('he saves only what he ticked, as long as the original and lined up with it to the sample', async T => {
  const P = T.made.parts, N = P.drums[0].length, p = T.page; await split(T, 'the instrumental'); await p.locator('#dkVibe').fill('dark moody'); const one = await saved(T, () => p.locator('#dkSave').click()), w = wavIn(one.bytes);
  assert.equal(one.name, bar(T, 'Mara Vell - Night Bus (Full Instrumental) | Dark Moody | ' + Math.round(T.made.bpm) + ' BPM.wav')); assert.deepEqual([w.kind, w.bits, w.n, w.sr, w.N], [1, 24, 2, 44100, N]); const e = off(w, (c, i) => P.drums[c][i] + P.bass[c][i] + P.melody[c][i]); assert.ok(e < 2e-4, 'the instrumental is off by ' + e);
  await p.locator('#dkRows [data-row="instrumental"] input').uncheck(); await p.locator('#dkRows [data-row="adlibs"] input').check(); const two = await saved(T, () => p.locator('#dkSave').click()), a = wavIn(two.bytes); assert.match(two.name, /\(Ad-Libs\)/); assert.equal(a.N, N); let err = 0, all = 0; for (const c of [0, 1]) for (let i = 0; i < N; i++) { err += (a.ch[c][i] - P.adlibs[c][i]) ** 2; all += P.adlibs[c][i] ** 2; } assert.ok(10 * Math.log10(err / all) < -25, 'the ad-libs are ' + (10 * Math.log10(err / all)).toFixed(1) + ' dB off');
});
// The break: a reload that loses the parts he ticked, brings back others, or leaves them there once he has said to erase them.
test('the parts he ticked are there after a reload, the same to the sample, until he erases them', async T => {
  const P = T.made.parts, N = P.drums[0].length, p = T.page, there = () => p.evaluate(() => new Promise(ok => { const r = indexedDB.open('aura-desk'); r.onsuccess = () => { const q = r.result.transaction('parts').objectStore('parts').getAllKeys(); q.onsuccess = () => { r.result.close(); ok(q.result.length); }; }; }));
  await split(T, 'drums and the ad-libs'); await p.locator('#dkStays', { hasText: 'stays in this browser' }).waitFor(); await p.locator('#dkVibe').fill('dark moody'); await p.locator('#dkCard [data-tag="mine"]').click(); await p.locator('#dkClips [data-clip="2"] .dkkeep').click(); await p.waitForTimeout(1500); assert.equal(await there(), 3);
  const starts = (await p.locator('#dkClips .dkwhen').allInnerTexts()).slice(0, 2).map(t => { const [m, s] = t.split(' ')[0].split(':'); return m * 60 + +s; });
  await p.reload(); await p.locator('#pathSample').evaluate(b => b.click()); await p.locator('#dkKept').waitFor(); assert.match(await T.say('#dkKept'), /Mara Vell \u2013 Night Bus.*Ad-Libs and Drums/s); let split2 = 0; p.on('request', r => { if (/\/jobs/.test(r.url())) split2++; });
  await p.locator('#dkKeptOpen').click(); await p.locator('#dkHear').waitFor(); assert.deepEqual([await rows(T), await ticked(T)], [['adlibs', 'drums'], ['adlibs', 'drums']]); assert.equal(await p.locator('#dkCard [data-tag="mine"]').getAttribute('aria-pressed'), 'true'); assert.equal(await p.locator('#dkVibe').inputValue(), 'dark moody'); assert.equal(await T.sees('#dkWant'), false, 'it offers to split a song that is not there');
  await p.locator('#dkRows [data-row="adlibs"] .dksolo').click(); await p.locator('#dkPlay').click(); const level = async t => { await p.locator('#dkAt').evaluate((e, t) => { e.value = String(t); e.dispatchEvent(new Event('change', { bubbles: true })); }, t); await p.waitForTimeout(450); return loud(T); }; const [one, two] = [await level(starts[0] + .02), await level(starts[1] + .02)]; assert.ok(one > .01 && two < 1e-3, 'the ad-lib he kept is at ' + one + ', the one he dropped at ' + two); await p.locator('#dkPlay').click();
  await p.locator('#dkRows [data-row="adlibs"] input').uncheck(); const w = wavIn((await saved(T, () => p.locator('#dkSave').click())).bytes); assert.equal(w.N, N); const e = off(w, (c, i) => P.drums[c][i]); assert.ok(e < 2e-4, 'off by ' + e); assert.equal(split2, 0); await p.waitForTimeout(1000); assert.equal(await there(), 3, 'a part from last time went away because he left it out of one export');
  await p.locator('#dkErase').click(); await p.waitForTimeout(1200); assert.equal(await there(), 0); await p.reload(); await p.locator('#pathSample').evaluate(b => b.click()); await p.waitForTimeout(500); assert.equal(await T.sees('#dkKept'), false);
});
// The break: a name he never gave made up for him, or a mix that is not the sum of its parts.
test('a missing name stops the save and is asked for; two parts are two files in one zip, or one file that is their sum', async T => {
  const P = T.made.parts, N = P.drums[0].length, p = T.page; await split(T, 'drums and bass'); let came = 0; p.on('download', () => came++); await p.locator('#dkArtist').fill(''); await p.locator('#dkSave').click(); assert.match(await T.say('#dkSaved'), /artist and a vibe/); await p.waitForTimeout(300); assert.equal(came, 0, 'saved without a name');
  await p.locator('#dkArtist').fill('Mara Vell'); await p.locator('#dkVibe').fill('dark moody'); const z = await saved(T, () => p.locator('#dkSave').click()); assert.match(z.name, /\.zip$/); const f = path.join(T.tmp, 'two.zip'), dir = path.join(T.tmp, 'two'); fs.writeFileSync(f, z.bytes); require('child_process').execFileSync('/usr/bin/ditto', ['-x', '-k', f, dir]);
  const names = fs.readdirSync(dir).sort(), tail = ' | Dark Moody | ' + Math.round(T.made.bpm) + ' BPM.wav'; assert.deepEqual(names, ['Mara Vell - Night Bus (Bass)' + tail, 'Mara Vell - Night Bus (Drums)' + tail]); for (const [i, k] of [[0, 'bass'], [1, 'drums']]) { const w = wavIn(fs.readFileSync(path.join(dir, names[i]))); assert.equal(w.N, N); assert.ok(off(w, (c, j) => P[k][c][j]) < 2e-4, k); }
  await p.locator('#dkEach').selectOption('mix'); const m = await saved(T, () => p.locator('#dkSave').click()), w = wavIn(m.bytes); assert.equal(m.name, bar(T, 'Mara Vell - Night Bus (Drums and Bass)' + tail)); assert.equal(w.N, N); const e = off(w, (c, i) => P.drums[c][i] + P.bass[c][i]); assert.ok(e < 3e-4, 'the mix is off by ' + e);
});
// The break: MP3 sound under a name that says WAV, because he changed the file type while the files were being written.
test('a save is what he pressed it on, whatever he changes while it is written', async T => {
  await split(T, 'drums and bass'); await T.page.locator('#dkVibe').fill('dark moody'); const z = await saved(T, () => T.page.evaluate(() => { document.getElementById('dkSave').click(); const f = document.getElementById('dkFmt'); f.value = 'mp3'; f.dispatchEvent(new Event('change', { bubbles: true })); })), has = t => z.bytes.toString('latin1').split(t).length - 1;
  assert.match(z.name, /\.zip$/); assert.ok(has('BPM.wav') >= 2 && !has('BPM.mp3'), 'the names in it are wrong'); assert.equal(has('WAVEfmt '), 2, 'a file that says .wav is not one');
});
// The break: a file cut to a time he had only begun to type, or one that lost the time he asked for because he looked at another part.
test('what he types or taps after a split counts once he presses the button again', async T => {
  const p = T.page, P = T.made.parts, N = P.drums[0].length, save = async () => wavIn((await saved(T, () => p.locator('#dkSave').click())).bytes); await split(T, 'the drums'); await p.locator('#dkVibe').fill('dark moody'); await p.locator('#dkAsk').fill('the bass from 0:08 to 0:12'); let w = await save(); assert.equal(w.N, N); let e = off(w, (c, i) => P.drums[c][i]); assert.ok(e < 2e-4, 'not the drums he had: off by ' + e); assert.equal(await T.sees('#dkCutLine'), false);
  await p.locator('#dkGo').click(); await p.locator('#dkCutLine').waitFor(); await p.locator('#dkCut').check(); await part(T, 'melody').click(); w = await save(); const at = Math.round(8 * 44100), f = Math.round(.004 * 44100); assert.equal(w.N, 4 * 44100, 'the time he asked for is lost'); e = 0; for (const c of [0, 1]) for (let i = f; i < w.N - f; i++) e = Math.max(e, Math.abs(w.ch[c][i] - P.bass[c][at + i])); assert.ok(e < 2e-4, 'not the bass: off by ' + e);
});
// The break: the parts he had, gone from the screen because a second split was cancelled or could not run; or, after a reload, the approximate ones under the names of the real.
test('approximate parts stay until the real ones are there, and never pass for them', async T => {
  const p = T.page, P = T.made.parts, gone = path.join(T.tmp, 'parts/gone'); fs.writeFileSync(gone, ''); await opened(T); await part(T, 'instrumental').click(); await p.locator('#dkGo').click(); await p.locator('#dkRough').click(); await p.locator('#dkHear').waitFor(); await p.locator('#dkVibe').fill('dark moody'); await p.locator('#dkStays', { hasText: 'stays in this browser' }).waitFor(); await p.waitForTimeout(900);
  await p.locator('#dkGo').click(); await p.locator('#dkNo').waitFor(); assert.equal(await T.sees('#dkHear'), true, 'it could not run, and his parts are gone'); fs.rmSync(gone); T.hold(true); await p.locator('#dkGo').click(); await p.locator('#dkBar').waitFor(); await p.waitForTimeout(400); await p.locator('#dkStop').click(); await p.locator('#dkWant').waitFor(); assert.equal(await T.sees('#dkHear'), true, 'he cancelled, and his parts are gone'); assert.match(await T.say('#dkHow'), /Approximate split/);
  T.hold(false); await p.locator('#dkGo').click(); await p.locator('#dkClips [data-clip]').first().waitFor({ timeout: 15000 }); assert.equal(await T.sees('#dkHow'), false, 'the real parts are still called approximate'); await p.waitForTimeout(1500); await p.reload(); await p.locator('#pathSample').evaluate(b => b.click()); await p.locator('#dkKeptOpen').click(); await p.locator('#dkHear').waitFor(); const w = wavIn((await saved(T, () => p.locator('#dkSave').click())).bytes), e = off(w, (c, i) => P.drums[c][i] + P.bass[c][i] + P.melody[c][i]); assert.ok(e < 3e-4, 'after a reload it is not the real instrumental: off by ' + e);
});
// The break: a silent file under a full name, because a corrected tempo left the song without the bars he had named.
test('when a new tempo leaves the song without the bars he named, nothing is saved and Aura says why', async T => {
  const p = T.page; await split(T, 'the vocals from bar 7 to bar 8'); await p.locator('#dkVibe').fill('dark moody'); let files = 0; p.on('download', () => files++); await p.locator('#dkBpm').fill('46'); await p.locator('#dkBpm').press('Tab'); await p.locator('#dkHeard', { hasText: 'The song has' }).waitFor(); await p.locator('#dkSave').click(); await p.waitForTimeout(1500);
  assert.equal(files, 0, 'it saved a file'); assert.match(await T.say('#dkSaved'), /The song has \d bars\./); assert.equal(await T.sees('#dkCutLine'), false);
});
// The break: a time he asked for that is not kept, or a file that no longer lines up because of it.
test('a time he asked for: the file stays full length and silent outside it, or is cut to it', async T => {
  const P = T.made.parts, N = P.drums[0].length, p = T.page; await split(T, 'the drums from 0:10 to 0:14'); await p.locator('#dkVibe').fill('dark moody'); const a = 10 * 44100, b = 14 * 44100, edge = 200, full = wavIn((await saved(T, () => p.locator('#dkSave').click())).bytes);
  assert.equal(full.N, N); let out = 0, inn = 0; for (const c of [0, 1]) for (let i = 0; i < N; i++) if (i < a || i >= b) out = Math.max(out, Math.abs(full.ch[c][i])); else if (i >= a + edge && i < b - edge) inn = Math.max(inn, Math.abs(full.ch[c][i] - P.drums[c][i])); assert.equal(out, 0, 'something is heard outside the time'); assert.ok(inn < 2e-4, 'inside it is off by ' + inn);
  await p.locator('#dkCut').check(); const cut = wavIn((await saved(T, () => p.locator('#dkSave').click())).bytes); assert.equal(cut.N, b - a); let e = 0; for (const c of [0, 1]) for (let i = edge; i < cut.N - edge; i++) e = Math.max(e, Math.abs(cut.ch[c][i] - P.drums[c][a + i])); assert.ok(e < 2e-4, 'the cut is off by ' + e);
});
// The break: a beat with holes in it, because the splitter took a sampled shout for a voice where nobody sings; or a voice left in the part he asked for.
test('the instrumental of a stretch leaves the song as it is outside it, unless he wants silence there', async T => {
  const P = T.made.parts, N = P.drums[0].length, p = T.page, a = 10 * 44100, b = 14 * 44100, edge = 200, beat = (c, i) => P.drums[c][i] + P.bass[c][i] + P.melody[c][i], all = (c, i) => beat(c, i) + P.lead[c][i] + P.adlibs[c][i], save = async () => { const w = wavIn((await saved(T, () => p.locator('#dkSave').click())).bytes); assert.equal(w.N, N); return w; };
  const worst = (w, want, where) => { let e = 0; for (const c of [0, 1]) for (let i = 0; i < N; i++) if (where(i)) e = Math.max(e, Math.abs(w.ch[c][i] - want(c, i))); return e; }, inside = i => i >= a + edge && i < b - edge, outside = i => i < a - edge || i >= b + edge;
  await split(T, 'the instrumental from 0:10 to 0:14'); await music(T); await p.locator('#dkVibe').fill('dark moody'); assert.equal(await p.locator('#dkAround').isChecked(), true); let w = await save(); assert.ok(worst(w, all, outside) < 2e-4, 'outside it is not the song: ' + worst(w, all, outside)); assert.ok(worst(w, beat, inside) < 2e-4, 'inside it is not the instrumental: ' + worst(w, beat, inside));
  await p.locator('#dkRows [data-row="vocals"] input').check(); await p.locator('#dkEach').selectOption('mix'); w = await save(); assert.ok(worst(w, all, () => true) < 2e-4, 'with the voice it is not the whole song: ' + worst(w, all, () => true)); await p.locator('#dkRows [data-row="vocals"] input').uncheck();
  await p.locator('#dkCut').check(); assert.equal(await T.sees('#dkAroundLine'), false, 'cut to the part, there is nothing outside it'); await p.locator('#dkCut').uncheck(); await p.locator('#dkAround').uncheck(); w = await save(); assert.equal(worst(w, () => 0, i => i < a || i >= b), 0); assert.ok(worst(w, beat, inside) < 2e-4);
  await p.locator('#dkRows [data-row="drums"] input').check(); assert.equal(await T.sees('#dkAroundLine'), false, 'the drums alone have no song around them');
});
// The break: Play letting him hear something else than Save gives him.
test('what is played round the stretch of an instrumental is what is saved', async T => {
  // The lead sings from 10.9 to 14.2, 16.2 to 19.4 and 21.4 to 24.6 s: each reading is taken well inside one of those.
  const p = T.page, till = async t => { while (Number(await p.locator('#dkAt').inputValue()) < t) await p.waitForTimeout(50); return hears(T, null, .9); }; await split(T, 'the instrumental from 0:15 to 0:20'); await seek(T, 12); await p.locator('#dkPlay').click();
  let h = await hears(T, null, .9); assert.ok(h.at < 14.2 && h.lead > .9, 'before it, the voice is gone: ' + JSON.stringify(h)); h = await till(16.7); assert.ok(h.at < 19.4 && h.lead < .05 && h.drums > .9, 'in it: ' + JSON.stringify(h)); h = await till(21.9); assert.ok(h.at < 24.6 && h.lead > .9, 'after it, the voice is gone: ' + JSON.stringify(h));
});
// The break: an MP3 that starts late, which no player would line up.
test('MP3 is there too, as long as the song and starting where it starts', async T => {
  const P = T.made.parts, N = P.drums[0].length, p = T.page; await split(T, 'only the drums'); await p.locator('#dkVibe').fill('dark moody'); await p.locator('#dkFmt').selectOption('mp3'); const m = await saved(T, () => p.locator('#dkSave').click()); assert.match(m.name, /BPM\.mp3$/);
  const f = path.join(T.tmp, 'one.mp3'), w = path.join(T.tmp, 'one.wav'); fs.writeFileSync(f, m.bytes); require('child_process').execFileSync('/usr/bin/afconvert', ['-f', 'WAVE', '-d', 'LEI16@44100', f, w]); const got = wavIn(fs.readFileSync(w)); assert.ok(Math.abs(got.N - N) <= 1, got.N + ' samples, not ' + N);
  let best = null; for (let lag = -1400; lag <= 1400; lag++) { let s = 0; for (let i = 44100; i < 44100 * 3; i += 7) s += got.ch[0][i + lag] * P.drums[0][i]; if (!best || s > best.s) best = { lag, s }; } assert.ok(Math.abs(best.lag) <= 1, 'starts ' + best.lag + ' samples off');
});

// The break: a time he named that he then has to hunt for, because Play starts at the top of the song and runs past the end of it.
test('asked for a time, Play starts there and stops where it ends, and he can still listen anywhere else', async T => {
  await split(T, 'the vocal from 0:16 to 0:19'); const p = T.page, at = () => p.locator('#dkAt').inputValue().then(Number); assert.ok(Math.abs(await at() - 16) < .1, 'it starts at ' + await at());
  await p.locator('#dkPlay').click(); const h = await hears(T, null, .9); assert.ok(h.lead > .5 && h.at > 16 && h.at < 19, 'it plays ' + JSON.stringify(h)); await p.locator('#dkPlay', { hasText: 'Play' }).waitFor({ timeout: 4000 }); assert.ok(Math.abs(await at() - 16) < .1, 'and then it waits at ' + await at());
  await seek(T, 23); assert.equal(await T.say('#dkPlay'), 'Play'); await p.locator('#dkPlay').click(); await p.waitForTimeout(3600); assert.equal(await T.say('#dkPlay'), 'Stop', 'it stopped outside the time he asked for'); assert.ok(await at() > 25.5);
});

// ---------- songs that are not at 44.1 kHz, or not stereo ----------
// Another song in the made one's place, with its own true parts for the splitter to give back.
const instead = (T, sr, mix, parts) => { const w = (f, ch) => fs.writeFileSync(path.join(T.tmp, f), song.wav(ch, sr)); T.file = path.join(T.tmp, 'Mara Vell - Night Bus.wav'); w('Mara Vell - Night Bus.wav', mix); for (const [f, ch] of Object.entries(parts)) { fs.rmSync(path.join(T.tmp, 'parts', f + '.wav'), { force: true }); w('parts/' + f + '.wav', ch); } };
// The break: the sound of a video, at 48 kHz, brought to another rate on the way in or out, so its parts no longer lie on the original to the sample.
test('a song at 48 kHz keeps its own rate, its length and its start, in every part', async T => {
  const s = song.make({ sr: 48000, bars: 6, sameBars: [1, 3, 2] }); instead(T, 48000, s.mix, { drums: s.parts.drums, bass: s.parts.bass, other: s.parts.melody, vocals: s.parts.vocals }); await split(T, 'only the instrumental'); const p = T.page; await p.locator('#dkVibe').fill('dark moody');
  const w = wavIn((await saved(T, () => p.locator('#dkSave').click())).bytes); assert.deepEqual([w.sr, w.N], [48000, s.n]); const d = off(w, (c, i) => s.parts.drums[c][i] + s.parts.bass[c][i] + s.parts.melody[c][i]); assert.ok(d < 0.0003, 'the instrumental is not the song without its voice: ' + d);
});
// The break: an "instrumental" of a mono song that is silence, because the approximate way takes away whatever both sides share.
test('a mono song is told that the approximate way cannot work, and splits for real when the splitter is there', async T => {
  const m = Object.fromEntries(['drums', 'bass', 'melody', 'vocals'].map(k => [k, T.made.parts[k][0].map((v, i) => (v + T.made.parts[k][1][i]) / 2)])), band = m.drums.map((v, i) => v + m.bass[i] + m.melody[i]), p = T.page;
  instead(T, 44100, [band.map((v, i) => v + m.vocals[i])], { drums: [m.drums, m.drums], bass: [m.bass, m.bass], other: [m.melody, m.melody], vocals: [m.vocals, m.vocals] }); fs.writeFileSync(path.join(T.tmp, 'parts/gone'), '');
  await opened(T); await part(T, 'instrumental').click(); await p.locator('#dkGo').click(); await p.locator('#dkRough').click(); await p.waitForFunction(() => /same on both sides/.test(document.getElementById('dkWhy').textContent)); assert.match(await T.say('#dkWhy'), /needs the real splitter/); assert.equal(await T.sees('#dkHear'), false, 'parts were shown that are not there');
  fs.rmSync(path.join(T.tmp, 'parts/gone')); await p.locator('#dkAgain').click(); await p.locator('#dkHear').waitFor(); await p.locator('#dkVibe').fill('dark moody'); const w = wavIn((await saved(T, () => p.locator('#dkSave').click())).bytes); assert.equal(w.N, T.made.n); const d = off(w, (c, i) => band[i]); assert.ok(d < 0.0003, 'the instrumental is not the song without its voice: ' + d);
});

// ---------- in his own browser ----------
// Brave turns a sound down by up to 1 % each time a page reads it, and for good: its guard against being recognised. Aura reads a sound at every redraw.
// The break: a song or a beat that gets quieter while he works on it, in Brave. In a browser that does not do this, nothing may be changed.
test('a song he brings in is as loud after many redraws as when it came in', async T => {
  const p = T.page, bytes = fs.readFileSync(T.file).toString('base64');
  await T.ctx.addInitScript(() => { const P = BaseAudioContext.prototype, d = P.decodeAudioData; window.__in = []; P.decodeAudioData = function (...a) { return d.apply(this, a).then(b => { window.__in.push(b); return b; }); }; });
  await T.open(); await p.locator('#dkClose').click(); await p.getByRole('button', { name: 'Studio', exact: true }).click();
  const drop = await p.evaluateHandle(b => { const t = new DataTransfer(); t.items.add(new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], 'a song.wav', { type: 'audio/wav' })); return t; }, bytes);
  await p.dispatchEvent('#v-smp', 'drop', { dataTransfer: drop }); await p.locator('.sa-lane[data-lane="atmosphere"] .sa-clip[title*="a song"]').waitFor({ timeout: 15000 });
  for (let i = 0; i < 4; i++) for (const name of ['Guided', 'Studio']) { await p.getByRole('button', { name, exact: true }).click(); await p.waitForTimeout(60); }
  // What the page's own sound engine plays of it, against the same file read in afresh and never looked at. Each is read once, so a reading's own loss cancels out.
  const r = await p.evaluate(async b => { const old = window.__in[window.__in.length - 1], o = new OfflineAudioContext(1, 1, old.sampleRate), fresh = await o.decodeAudioData(Uint8Array.from(atob(b), c => c.charCodeAt(0)).buffer);
    const loud = async x => { const c = new OfflineAudioContext(1, 400000, x.sampleRate), s = c.createBufferSource(), d = new Float32Array(400000); s.buffer = x; s.connect(c.destination); s.start(); (await c.startRendering()).copyFromChannel(d, 0); return Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length); };
    return { ratio: await loud(old) / await loud(fresh), native: /native code/.test(Function.prototype.toString.call(AudioBuffer.prototype.getChannelData)) }; }, bytes);
  assert.ok(Math.abs(r.ratio - 1) < 1e-5, 'it now plays at ' + r.ratio + ' of its level'); assert.equal(r.native, T.kind !== 'brave', 'the page\'s own way of reading a sound was changed where it need not be, or left where it must not');
});

// ---------- how it looks ----------
// Held to the rules of the main suite's own measure (qa/dashboard-l.qa.js): no words cut off or covered, nothing on top of anything else,
// controls 8 px apart. Every step of the desk, every page of it, at the sizes a phone and a Mac show.
const MEASURE = '(() => {' + fs.readFileSync(path.join(ROOT, 'qa/dashboard-l.qa.js'), 'utf8').replace(/^export /gm, '') + '\nwindow.__L = { spacing, spacingPages }; })()';
const look = async (T, where) => { const p = T.page; if (!await p.evaluate(() => !!window.__L)) await p.addScriptTag({ content: MEASURE });
  if (process.env.PICS) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(process.env.PICS, p.viewportSize().width + ' ' + (T.pic = (T.pic || 0) + 1) + ' ' + where + '.jpg'), type: 'jpeg', quality: 70 }); }      // to be looked at by a person: spacing is not reading
  const r = await p.evaluate(() => { const f = document.getElementById('dkFrame'), on = document.getElementById('sampleDesk').classList.contains('on'); return on && f.scrollHeight > f.clientHeight + 1 ? window.__L.spacingPages('base', 'dkFrame') : window.__L.spacing('base'); });
  assert.ok(r.examined && r.examined.lines > 3, where + ': nothing was measured, ' + JSON.stringify(r)); (T.bad = T.bad || []).push(...r.faults.map(f => where + ': ' + f)); };
const neat = T => assert.equal(T.bad.length, 0, T.bad.length + ' faults\n' + T.bad.join('\n'));
for (const [w, h] of [[390, 844], [393, 660], [720, 778], [1440, 700]]) {
  test('nothing is cut off, covered or crowded while he brings in a song and splits it, at ' + w + ' x ' + h, async T => {
    const p = T.page; await T.open(); await p.setViewportSize({ width: w, height: h }); await look(T, 'empty'); await p.locator('#dkLink').fill('Mara Vell - Night Bus'); await p.locator('#dkLoad').click(); await p.locator('#dkFind').waitFor(); await look(T, 'show me your folder'); await p.locator('#dkFolderIn').setInputFiles(folderAt(T)); await p.locator('[data-match]').first().waitFor(); await look(T, 'his own copy');
    await p.locator('#dkFile').setInputFiles(T.file); await p.locator('#dkAsk').waitFor(); await p.locator('#dkAsk').fill('only the ad-libs and the drums from 0:10 to 0:14, no vocals'); await look(T, 'what do you want'); await p.locator('#dkAsk').fill('ad-libs and drums'); T.hold(true); await p.locator('#dkGo').click(); await p.locator('#dkBar').waitFor(); await look(T, 'splitting'); T.hold(false); await p.locator('#dkHear').waitFor({ timeout: 15000 }); await p.locator('#dkClips [data-clip="2"] .dkkeep').click(); await look(T, 'the parts'); neat(T);
  });
  test('nothing is cut off, covered or crowded when he saves the instrumental of a stretch, at ' + w + ' x ' + h, async T => {
    await split(T, 'the instrumental from 0:10 to 0:14'); await T.page.setViewportSize({ width: w, height: h }); await T.page.locator('#dkAroundLine').scrollIntoViewIfNeeded(); await look(T, 'keep the song outside it'); neat(T);
  });
  test('nothing is cut off, covered or crowded while he makes a loop, saves, and comes back later, at ' + w + ' x ' + h, async T => {
    const p = T.page, again = () => p.locator('#pathSample').evaluate(b => b.click()); await split(T, 'the melody and the ad-libs from 0:10 to 0:14'); await p.setViewportSize({ width: w, height: h }); await p.locator('#dkIdeasGo').click(); await p.locator('[data-idea="2"]').waitFor();
    await p.locator('#dkFlipGo').click(); await p.locator('#dkBars').waitFor(); await p.locator('#dkBy [data-by="hit"]').click(); await p.locator('#dkBack').click(); await p.locator('#dkDown').click(); await p.locator('[data-slot="2"]').click(); await p.locator('#dkRest').click(); await p.locator('#dkIn').click(); await p.locator('#dkPlaced').waitFor(); await look(T, 'the loop table'); await p.locator('#dkInclude').click();
    await again(); await p.locator('#dkVibe').fill('dark moody'); await p.locator('#dkIn').click(); await p.locator('#dkSwap').waitFor(); await look(T, 'a loop in his song, and another to put there'); await p.locator('#dkClose').click();
    await p.locator('#exportX').evaluate(b => b.click()); await p.locator('#demoAsk').waitFor(); await look(T, 'the question before an export'); await p.locator('#demoBack').click();
    await again(); await p.locator('#dkPads').click(); await p.locator('#sampleDesk.on').waitFor({ state: 'detached' }); await p.waitForTimeout(500); await look(T, 'the pads'); await p.waitForTimeout(700);
    await p.reload(); await again(); await p.locator('#dkKept').waitFor(); await look(T, 'later'); await p.locator('#dkKeptOpen').click(); await p.locator('#dkHear').waitFor(); await look(T, 'the parts from last time'); neat(T);
  });
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
