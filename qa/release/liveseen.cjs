// A real browser in Chromium and in WebKit loads the live /rc/ and the main address, and reports the app.js address
// each page asked for and the APP_VERSION inside the bytes it received. The main address holds no app of its own (since
// 2026-12-23): it must land on /rc/. Exit 0 only when every load is as expected; a page that loads no app.js, or bytes
// with no APP_VERSION, is a failure, not a pass.
//   usage: node qa/release/liveseen.cjs RC_VERSION        (AURA_SITE=http://127.0.0.1:PORT/aura-studio for a local copy)
const path = require('path');
const PW = require(process.env.AURA_QA_PW || path.join(process.env.HOME, '.local/share/aura-qa/node_modules/playwright-core'));
const SITE = process.env.AURA_SITE || 'https://pgparadigm.github.io/aura-studio';
const [RC] = process.argv.slice(2);
if (!RC) { console.log('usage: node qa/release/liveseen.cjs RC_VERSION'); process.exit(2); }
(async () => {
  let ok = true, seenPages = 0;
  const say = (pass, eng, what, saw) => { if (!pass) ok = false; seenPages++; console.log((pass ? 'OK  ' : 'FAIL') + ' ' + eng.padEnd(8) + ' ' + what + ' | ' + saw); };
  for (const eng of ['chromium', 'webkit']) {
    const b = await PW[eng].launch({ headless: true });
    for (const where of [SITE + '/rc/', SITE + '/']) {
      const ctx = await b.newContext(), pg = await ctx.newPage(), seen = [];
      pg.on('response', async r => { if (/\/app\.js(\?|$)/.test(r.url())) { try { const t = await r.text();
        seen.push({ url: r.url(), status: r.status(), version: (t.match(/APP_VERSION='([^']+)'/) || [])[1] || 'NONE' }); }
        catch (e) { seen.push({ url: r.url(), status: r.status(), version: 'UNREADABLE' }); } } });
      await pg.goto(where + '?fresh=' + Date.now(), { waitUntil: 'load' }); await pg.waitForTimeout(2500);
      const at = pg.url(), pass = seen.length === 1 && seen[0].status === 200 && seen[0].version === RC && seen[0].url.includes('/rc/app.js?v=' + RC) && at.startsWith(SITE + '/rc/');
      say(pass, eng, where + ' opens ' + RC + ' at /rc/', 'at ' + at + ', app.js ' + (seen.length ? JSON.stringify(seen) : 'NONE'));
      await ctx.close();
    }
    await b.close();
  }
  console.log('examined ' + seenPages + ' page loads: ' + (ok ? 'all as expected' : 'NOT as expected'));
  process.exit(ok && seenPages === 4 ? 0 : 1);
})().catch(e => { console.log('ERROR ' + (e && e.message)); process.exit(1); });
