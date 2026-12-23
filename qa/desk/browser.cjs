// The desk on a real page, in Chromium and in Safari's engine, with the real engine behind it and a stand-in splitter that knows the answer.
//   node qa/desk/browser.cjs [--engines chromium,webkit] [--only words in a test's name]
// Every request the page makes is written down. Nothing is let out of this Mac: an outside address gets the answer the test gives it, or none.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process'), net = require('net'), assert = require('assert/strict');
const HOME = os.homedir(), QA = path.join(HOME, '.local/share/aura-qa'); process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(QA, 'browsers');
const playwright = require(path.join(QA, 'node_modules/playwright-core')), song = require('./song.cjs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; }, ROOT = path.resolve(__dirname, '../..');
const PY = path.join(HOME, '.local/share/aura-engine/venv/bin/python'), tests = []; const test = (name, fn) => tests.push({ name, fn });
module.exports = { test, song, assert, fs, path, ROOT };

async function main() {
  const only = arg('only', ''), kinds = arg('engines', 'chromium,webkit').split(','), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aura-desk-')), port = await new Promise(r => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
  const made = song.make({ bars: 12, sameBars: [1, 5, 4] }), w = (dir, f, ch) => fs.writeFileSync(path.join(tmp, dir, f), song.wav(ch, made.sr));
  for (const d of ['parts', 'jobs', 'music']) fs.mkdirSync(path.join(tmp, d)); w('.', 'Mara Vell - Night Bus.wav', made.mix); for (const [f, p] of [['drums', 'drums'], ['bass', 'bass'], ['other', 'melody'], ['vocals', 'vocals']]) w('parts', f + '.wav', made.parts[p]);
  const engine = spawn(PY, [path.join(ROOT, 'aura-engine/server.py'), '--port', port, '--root', path.join(tmp, 'jobs'), '--backends', path.join(__dirname, 'truth'), '--app', path.join(ROOT, 'rc')], { env: { ...process.env, AURA_TEST_PARTS: path.join(tmp, 'parts') }, stdio: ['ignore', 'pipe', 'pipe'] });
  let words = ''; engine.stderr.on('data', d => { words += d; }); engine.stdout.on('data', d => { words += d; }); const base = 'http://127.0.0.1:' + port + '/';
  for (let i = 0; ; i++) { try { if ((await fetch(base + 'health')).ok) break; } catch (e) {} if (i > 100) throw new Error('the engine did not start: ' + words); await new Promise(r => setTimeout(r, 50)); }
  let bad = 0; const t0 = Date.now(), use = tests.filter(t => t.name.toLowerCase().includes(only.toLowerCase()));
  try { await Promise.all(kinds.map(async kind => {
    const browser = await playwright[kind].launch({ headless: true, args: kind === 'chromium' ? ['--autoplay-policy=no-user-gesture-required'] : [] });
    for (const t of use) { const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }), asked = [], errors = [], answers = {}, t1 = Date.now();
      await ctx.route('**/*', r => { const u = r.request().url(); if (u.startsWith(base) || /^(blob|data):/.test(u)) { asked.push({ url: u.slice(base.length - 1), method: r.request().method(), own: true }); return r.continue(); }
        asked.push({ url: u, method: r.request().method(), own: false }); const a = Object.keys(answers).find(k => u.startsWith(k)); return a ? r.fulfill(answers[a](u)) : r.abort(); });
      await ctx.addInitScript(() => { try { for (const k of ['aura-seen', 'aura-tour-done']) if (localStorage.getItem(k) === null) localStorage.setItem(k, '1'); } catch (e) {} });      // not his first visit
      const page = await ctx.newPage(); page.on('pageerror', e => errors.push(String(e))); page.setDefaultTimeout(4000);
      const T = { page, ctx, base, made, tmp, kind, asked, answers, errors, out: () => asked.filter(a => !a.own).map(a => a.method + ' ' + a.url), file: path.join(tmp, 'Mara Vell - Night Bus.wav'),
        say: sel => page.locator(sel).innerText(), sees: sel => page.locator(sel).isVisible(),
        async open() { await page.goto(base); await page.locator('#pathSample').click(); await page.locator('#sampleDesk.on').waitFor(); } };
      try { await t.fn(T); assert.deepEqual(errors, [], 'the page reported an error'); console.log('ok     ' + kind.padEnd(9) + t.name + '  (' + (Date.now() - t1) + ' ms)'); }
      catch (e) { bad++; console.log('FAILED ' + kind.padEnd(9) + t.name + '\n         ' + String(e && e.message || e).split('\n').slice(0, 6).join('\n         ')); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-' + kind + '.png' }).catch(() => {}); }
      await ctx.close(); }
    await browser.close(); })); }
  finally { engine.kill('SIGTERM'); await new Promise(r => { engine.on('exit', r); setTimeout(r, 3000); }); fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log((use.length * kinds.length - bad) + ' passed, ' + bad + ' failed, ' + (Date.now() - t0) + ' ms'); process.exitCode = bad || !use.length ? 1 : 0; }

// ---------- links ----------
const LINKS = { 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42': 1, 'https://youtu.be/dQw4w9WgXcQ?si=secret': 1, 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=x': 0, 'https://music.apple.com/us/album/night-bus/123?i=456': 0,
  'https://soundcloud.com/mara-vell/night-bus': 0, 'https://tidal.com/browse/track/1': 0, 'https://www.deezer.com/track/1': 0, 'https://drive.google.com/file/d/abc/view': 0, 'https://example.com/live/stream.m3u8': 0 };
// The break: a link that is fetched while he is still typing, or a song's sound asked for from a streaming service.
test('a streaming link never fetches a song: YouTube is asked for a title, the others for nothing', async T => {
  await T.open(); T.answers['https://www.youtube.com/oembed'] = () => ({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ title: 'Mara Vell - Night Bus (Official Video)', author_name: 'Mara Vell' }) });
  for (const [link, asks] of Object.entries(LINKS)) { T.asked.length = 0; await T.page.locator('#dkLink').fill(link); await T.page.waitForTimeout(60); assert.deepEqual(T.out(), [], 'before Load: ' + link);
    await T.page.locator('#dkLoad').click(); await T.page.waitForTimeout(250); const out = T.out(); assert.equal(out.length, asks, link + ' sent ' + out.join(', ')); assert.equal(T.asked.filter(a => a.own).length, 0, 'and nothing to the engine');
    if (asks) { assert.match(out[0], /^GET https:\/\/www\.youtube\.com\/oembed\?/); assert.ok(!/secret|t=42|t%3D42/.test(out[0]), 'more than the video was sent: ' + out[0]); assert.match(await T.say('#dkSay'), /Mara Vell.*Night Bus/); }
    else assert.ok((await T.say('#dkSay')).length > 10, 'nothing was said about ' + link); }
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
const opened = async T => { await T.open(); await T.page.locator('#dkFile').setInputFiles(T.file); await T.page.locator('#dkAsk').waitFor(); }, part = (T, p) => T.page.locator('#dkParts [data-part="' + p + '"]');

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
const left = T => [...new Set(T.asked.map(x => (x.url.match(/jobs\/([0-9a-f]{32})/) || [])[1]).filter(Boolean))].filter(id => fs.existsSync(path.join(T.tmp, 'jobs', id))).length,      // this page's own songs: both browsers share the engine
  ticked = T => T.page.locator('#dkRows [data-row]:has(input:checked)').evaluateAll(r => r.map(x => x.dataset.row));

// ---------- the split ----------
// The break: the song left behind on the Mac after the split, or a part he did not ask for ticked for export.
test('it splits on this Mac, ticks only the part he asked for, and leaves nothing behind', async T => {
  await opened(T); await T.page.locator('#dkAsk').fill('only the ad-libs'); T.asked.length = 0; await T.page.locator('#dkGo').click(); await T.page.locator('#dkStop').waitFor(); await T.page.waitForFunction(() => /piece \d of 4/.test(document.getElementById('dkDoing').textContent));
  await T.page.locator('#dkHear').waitFor({ timeout: 15000 }); assert.deepEqual(await ticked(T), ['adlibs']); assert.equal(await T.page.locator('#dkClips [data-clip]').count(), 5); assert.match(await T.say('#dkClips'), /Approximate/);
  assert.deepEqual(T.out(), []); const sent = T.asked.map(a => a.method + ' ' + a.url.replace(/[0-9a-f]{32}/, 'ID')); assert.equal(sent.filter(x => x === 'POST /jobs').length, 1); assert.equal(sent[sent.length - 1], 'DELETE /jobs/ID'); assert.equal(left(T), 0, 'the song is still on the Mac');
});

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
