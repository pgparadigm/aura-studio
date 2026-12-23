// What a person meets at the main address, in Chromium and in WebKit: old share links still open their song, Back leaves
// instead of bouncing, a browser with no JavaScript is still sent on, and a page of the old build that a browser kept in
// its cache moves on too instead of rewriting the shared saved song.
//   usage: node qa/release/mainaddress.cjs [--only NAME]   (AURA_SITE=http://127.0.0.1:PORT/aura-studio for a local copy)
const path = require('path'), { execFileSync } = require('child_process');
const PW = require(process.env.AURA_QA_PW || path.join(process.env.HOME, '.local/share/aura-qa/node_modules/playwright-core'));
const SITE = process.env.AURA_SITE || 'https://pgparadigm.github.io/aura-studio';
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : '';
const OLD = '1630b4c';                                   // the last commit whose main address was the old build
const old = f => execFileSync('git', ['show', OLD + ':' + f], { cwd: __dirname, maxBuffer: 1 << 26 });
const at = async (p, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (p.url().startsWith(SITE + '/rc/')) return true; await p.waitForTimeout(100); } return false; };

const CHECKS = {
  // A share link made on the old build, at the main address: its song (87 BPM) is the one that opens.
  shareLink: async (b) => { const c = await b.newContext(), p = await c.newPage();
    await p.goto(SITE + '/rc/', { waitUntil: 'load' }); await p.waitForTimeout(800);
    const link = await p.evaluate(() => { const s = JSON.parse(window.__auraSuite.snapshot()); s.bpm = 87; return '#p=' + btoa(unescape(encodeURIComponent(JSON.stringify(s)))); });
    await p.close(); const c2 = await b.newContext(), q = await c2.newPage(); await q.goto(SITE + '/' + link, { waitUntil: 'load' }); const moved = await at(q); await q.waitForTimeout(1500);
    const bpm = await q.evaluate(() => { const e = document.getElementById('bpm'); return e ? e.value : 'no #bpm'; }); return [moved && bpm === '87', 'at ' + q.url().slice(0, 70) + ' with tempo ' + bpm]; },
  // Back, from the app, returns to the page the person came from; the main address must not send them forward again.
  back: async (b) => { const c = await b.newContext(), p = await c.newPage(); await p.goto(SITE + '/icon-192.png', { waitUntil: 'load' });
    await p.evaluate(u => { location.href = u; }, SITE + '/'); const moved = await at(p); await p.waitForTimeout(800); await p.goBack({ waitUntil: 'load' }).catch(() => {}); await p.waitForTimeout(1200);
    return [moved && p.url().endsWith('/icon-192.png'), 'after Back: ' + p.url()]; },
  // With JavaScript off the page still leads somewhere: it moves on by itself and offers a link.
  noScript: async (b) => { const c = await b.newContext({ javaScriptEnabled: false }), p = await c.newPage(); await p.goto(SITE + '/', { waitUntil: 'load' }); const moved = await at(p, 6000);
    return [moved, 'at ' + p.url()]; },
  // A browser that kept the old build's page in its cache asks this address for app.js: it must move on, and the song the
  // new build saved (a beat made in Aura, the energy shape) must still be whole. The old build dropped both in seconds.
  stalePage: async (b) => { const c = await b.newContext(), seed = await c.newPage(); await seed.goto(SITE + '/icon-192.png');
    await seed.evaluate(() => localStorage.setItem('aura-studio-v6', JSON.stringify({ v: 13, bpm: 87, beat: { name: 'x.wav', dur: 1, size: 1 }, en: { t: [1] } }))); await seed.close();
    await c.route(u => u.href === SITE + '/', r => r.fulfill({ contentType: 'text/html', body: old('index.html') })); const p = await c.newPage(); await p.goto(SITE + '/', { waitUntil: 'load' });
    const moved = await at(p, 7000), s = await p.evaluate(() => JSON.parse(localStorage.getItem('aura-studio-v6') || '{}')); return [moved && !!s.beat && !!s.en, 'at ' + p.url() + ', saved song keeps its beat ' + !!s.beat + ', energy ' + !!s.en]; },
  // A downloaded copy, opened from the disk (always this checkout's files): it reaches the app, not a list of files.
  fromDisk: async (b) => { const c = await b.newContext(), p = await c.newPage(); await p.goto('file://' + path.resolve(__dirname, '../../index.html'), { waitUntil: 'load' }).catch(() => {}); await p.waitForTimeout(2500);
    const app = await p.evaluate(() => typeof window.__auraSuite === 'object').catch(() => false); return [app, 'at ...' + p.url().slice(-22) + ', app running ' + app]; },
};
(async () => { let ok = true, n = 0;
  await Promise.all(['chromium', 'webkit'].map(async eng => { const b = await PW[eng].launch({ headless: true });
    for (const [name, fn] of Object.entries(CHECKS)) { if (only && only !== name) continue; let r; try { r = await fn(b); } catch (e) { r = [false, 'ERROR ' + e.message.split('\n')[0]]; }
      n++; if (!r[0]) ok = false; console.log((r[0] ? 'OK  ' : 'FAIL') + ' ' + eng.padEnd(8) + ' ' + name.padEnd(10) + ' | ' + r[1]); }
    await b.close(); }));
  console.log('examined ' + n + ': ' + (n && ok ? 'all as expected' : 'NOT as expected')); process.exit(n && ok ? 0 : 1);
})();
