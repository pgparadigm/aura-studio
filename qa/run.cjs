#!/usr/bin/env node
// Aura dashboard QA runner. TEST-ONLY: the app never loads this file.
//
// Drives the qa/dashboard-*.qa.js checks in real browsers (Playwright's Chromium and WebKit), each
// job in a FRESH browser context (so storage is empty, as every suite expects), at the viewport the
// job names. The checks themselves run inside the page, against the shipped /rc/ build.
//
//   node qa/run.cjs [--engines chromium,webkit] [--jobs a,b,c,d,e,gate] [--only <job id substring>]
//                   [--base <url>] [--out <file.json>] [--sr 44100|48000] [--part 2/8] [--list]
//
// --base defaults to a static server this script starts on 127.0.0.1 over the repository root, so
// /rc/ and /qa/ are served side by side. Pass the live site's root to check the published build.
//
// Playwright is not a project dependency (Aura has no build and no node_modules). It is installed
// once, outside iCloud, at ~/.local/share/aura-qa (override with AURA_QA_PW). See docs/QA-RUNNER.md.
'use strict';
const path = require('path'), fs = require('fs'), http = require('http');
// 2026-12-07: macOS purges ~/Library/Caches when the disk is nearly full (com.apple.cache_delete.CriticalPurge, disk 95%):
// it deleted the test browsers mid-run. They live beside the runner instead; an explicit PLAYWRIGHT_BROWSERS_PATH still wins.
if (!process.env.PLAYWRIGHT_BROWSERS_PATH) { const b = path.join(process.env.HOME, '.local/share/aura-qa/browsers'); if (fs.existsSync(b)) process.env.PLAYWRIGHT_BROWSERS_PATH = b; }
const PW = process.env.AURA_QA_PW || path.join(process.env.HOME, '.local/share/aura-qa/node_modules/playwright-core');
const { chromium, webkit } = require(PW);

const argv = process.argv.slice(2), arg = (k, d) => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : d; };
const ENGINES = arg('engines', 'chromium,webkit').split(',');
const WANT = arg('jobs', 'a,b,c,d,e,n,gate,l').split(',');   // n: the north-star stages (qa/dashboard-n.jobs.cjs); l: what a person sees (qa/dashboard-l.jobs.cjs)
const ONLY = arg('only', '');
// --skip leaves out jobs whose id contains the text (for example a check that needs a local older build)
const SKIP = arg('skip', '');
const OUT = arg('out', '');
// --part 2/8 runs every eighth of the chosen jobs, from the second: eight such calls are the whole run, and a run that has to stop
// loses one piece of it and not all (2026-12-23: two gates were lost whole when the Mac ran short of disk).
const [PART, PARTS] = arg('part', '1/1').split('/').map(Number);
if (!(Number.isInteger(PART) && Number.isInteger(PARTS) && PART >= 1 && PART <= PARTS)) { console.error('--part is written k/m, for example 2/8'); process.exit(2); }
// --snapshot serves a frozen copy of rc/, qa/ and docs/ taken at start, so a long run tests ONE build even
// while the working tree is being edited (without it, files are served live from disk).
let ROOT = path.resolve(__dirname, '..');
if (argv.includes('--snapshot')) {
  const snapDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'aura-qa-snap-'));
  // docs/ too: the app names its project-file schema there, and n6SchemaValid fetches it (a gate without it 404s).
  for (const d of ['rc', 'qa', 'docs']) fs.cpSync(path.join(ROOT, d), path.join(snapDir, d), { recursive: true });
  ROOT = snapDir; console.log('serving a snapshot of rc/, qa/ and docs/ from ' + snapDir);
}
// The build to compare against for `base: true` jobs: a directory holding an older `rc/` (for example
// `git archive f304607 rc | tar -x -C <dir>`). /qa/ is always served from this checkout.
const BASE_ROOT = arg('base-root', '');
// --rc-root serves /rc/ for the jobs from another directory (a mutated copy, for mutation testing).
const RC_ROOT = arg('rc-root', '');
// --sr pins the rate every page's AudioContext runs at (rc.18, 2026-12-15). Without it a page runs at whatever the Mac's
// output device runs at: one gate changed rate halfway through when the output moved to 48 kHz headphones, and a check
// written at the speakers' 44.1 kHz never met the 48 kHz every iPhone runs at. OfflineAudioContext is left alone.
const SR = +arg('sr', 0) || 0;
if (SR) console.log('every page\'s AudioContext runs at ' + SR + ' Hz');

const V = { phone: [375, 812], w1024: [1024, 768], w1280: [1280, 800], w1440: [1440, 900] };
// One job = one fresh context. `steps` run in order; `{reload:true}` reloads the page keeping storage.
// `rows:true` means the check returns an array of {id, claim, pass, ev} rows (A's claims tables).
// `audio:true` means the check needs a running AudioContext clock (see clockProbe).
const J = [];
const job = (suite, id, o) => J.push(Object.assign({ suite, id, vp: V.w1440, steps: [{ fn: id }] }, o || {}));
// ---- the ship gate: fresh layout at four widths, and the live shrink ----
// firstRun: these measure a truly first load (and open the Welcome themselves where it no longer opens by itself)
for (const [n, vp] of Object.entries(V)) job('gate', 'layout@' + n, { file: 'a', vp, firstRun: true, steps: [{ fn: 'layout' }] });
job('gate', 'shrink1440to375', { file: 'a', vp: V.w1440, firstRun: true, steps: [{ shrinkTo: V.phone }] });
// ---- the runner's own checks (never in a gate: only `--jobs self`; qa/selftest-limit.cjs reads them) ----
job('self', 'selfHangs', { file: 'self', limitMs: 4000, steps: [{ fn: 'hangForever' }] });
job('self', 'selfStillRuns', { file: 'self', steps: [{ fn: 'stillRuns' }] });
// ---- A ----
job('a', 'a1@1024', { vp: V.w1024, steps: [{ fn: 'a1' }] });
job('a', 'a1@1280', { vp: V.w1280, steps: [{ fn: 'a1' }] });
job('a', 'a2NoTouch', { vp: V.w1280 });
job('a', 'a2Draw+reload+a2Expect', { vp: V.w1280, steps: [{ fn: 'a2Draw' }, { reload: true }, { fn: 'a2Expect' }] });
// a2File restores a curve the page already has, so it follows a2Draw (plan A, step 8).
job('a', 'a2Draw+a2File', { vp: V.w1280, steps: [{ fn: 'a2Draw' }, { fn: 'a2File' }] });
job('a', 'a3ApplyUndo'); job('a', 'a3OtherEdit'); job('a', 'a3DrawUndo'); job('a', 'a3PreviewNoLeak');
job('a', 'claimsA', { rows: true }); job('a', 'claimsB', { rows: true, audio: true }); job('a', 'claimsC', { rows: true });
// ---- B ----
['b1Drag', 'b1NoOp', 'b1Cancel', 'b1Resize', 'b2Grid', 'b3Lanes', 'b4Select'].forEach(f => job('b', f));
// These three need neighbouring sections: the demo arrangement first, on the same fresh load (plan B).
const demo = { fn: 'loadDemoArrangement', setup: true };
job('b', 'demo+b1Blocked', { steps: [demo, { fn: 'b1Blocked' }] });
for (const [n, vp] of [['1024', V.w1024], ['1280', V.w1280], ['1440', V.w1440]]) job('b', 'demo+b2Grid@' + n, { vp, steps: [demo, { fn: 'b2Grid' }] });
job('b', 'demo+b2Loop', { audio: true, steps: [demo, { fn: 'b2Loop' }] });
// ---- C ----
// c2WholeSong retired in S6 (13.9.0-rc.2): "Apply to whole song", Room and Echo left the panel on Philip's stage-3 ruling.
// What it held moved: whole-song Apply to n6ApplyWholeSong, Warmth's chords EQ to n6WarmthPerSection, the locks to claimsB C10.
['c1Target', 'c1NotLouder', 'c1OnlySection', 'c1Backbone', 'c1DeterministicUndo', 'c1PreviewNoLeak', 'c1ReportTrue'].forEach(f => job('c', f));
// ---- D ----
['d1SplitNeverErases', 'd1SplitExact', 'd1RepeatNoLoss', 'd1OwnRemove', 'd4TargetFollows', 'd2Editors', 'd3Voice', 'd3Atmosphere', 'd0Guidance'].forEach(f => job('d', f));
// ---- E (the mixer) is appended by qa/dashboard-e.jobs.cjs when it exists ----
const eJobs = path.join(__dirname, 'dashboard-e.jobs.cjs');
if (fs.existsSync(eJobs)) require(eJobs)(job, V);
// ---- N (the north-star stages) is appended by qa/dashboard-n.jobs.cjs when it exists ----
const nJobs = path.join(__dirname, 'dashboard-n.jobs.cjs');
if (fs.existsSync(nJobs)) require(nJobs)(job, V);
// ---- L (what a person sees: text whole, nothing overlapping, room between controls) from qa/dashboard-l.jobs.cjs ----
const lJobs = path.join(__dirname, 'dashboard-l.jobs.cjs');
if (!fs.existsSync(lJobs)) throw new Error('qa/dashboard-l.jobs.cjs is missing: the gate would pass without measuring what a person sees');
require(lJobs)(job, V);

// A static server over the repository root, bound to loopback only. No caching, so a rebuilt file
// is never shadowed by an old copy.
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.cjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.wav': 'audio/wav' };
function serve(rcRoot) {
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      let root = (rcRoot && p.startsWith('/rc/')) ? rcRoot : ROOT;
      // With --base-root, the older build is also served at /rc-base/ (for same-page comparisons).
      if (BASE_ROOT && p.startsWith('/rc-base/')) { root = path.resolve(BASE_ROOT); p = '/rc/' + p.slice('/rc-base/'.length); }
      const f = path.join(root, p);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
      r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(f).pipe(r);
    });
    s.listen(0, '127.0.0.1', () => res(s));
  });
}

// A harmless point to click, so the page has a real (trusted) user gesture before any check runs:
// WebKit will not start an AudioContext without one. The point must not land on a control.
async function trustedGesture(page) {
  const pt = await page.evaluate(() => {
    // Never a dialog's backdrop either: from 13.8.0-rc.17 a click there closes the dialog, and this gesture must leave the
    // page as it loaded (a mutant that re-opened the Welcome on a first visit passed because this click closed it).
    const bad = el => !!(el && (el.closest('button,input,select,textarea,a,label,canvas,[role=button],[role=slider],[tabindex],.sa-clip,.sa-lane,.strip')
      || (el.classList && (el.classList.contains('welcome') || el.classList.contains('modal') || el.classList.contains('msheet')))));
    for (let y = 8; y < innerHeight; y += 23) for (let x = innerWidth - 6; x > 0; x -= 37) {
      const el = document.elementFromPoint(x, y); if (el && !bad(el)) return { x, y, tag: el.tagName, id: el.id };
    }
    return null;
  });
  if (pt) await page.mouse.click(pt.x, pt.y);
  return pt;
}
// Does a bare AudioContext's clock advance here? If not, every audio check is NOT RUN, with this as
// the evidence, never a pass and never a code failure.
async function clockProbe(page) {
  // A LATE start is not a frozen clock: WebKit's context sometimes takes a few hundred ms to begin after
  // resume() (seen once: 0.142 s of 0.4 s), which a fixed window misread as frozen. So wait up to 2 s for
  // the clock to begin, then measure its RATE. Frozen = it never begins, or runs at under half speed.
  return page.evaluate(async () => {
    const ac = new AudioContext(); const s0 = ac.state; try { await ac.resume(); } catch (e) {}
    const w0 = performance.now(); while (ac.currentTime === 0 && performance.now() - w0 < 2000) await new Promise(r => setTimeout(r, 20));
    const startMs = Math.round(performance.now() - w0), a = ac.currentTime, p = performance.now();
    await new Promise(r => setTimeout(r, 400));
    const rate = (ac.currentTime - a) / ((performance.now() - p) / 1000); const s1 = ac.state; ac.close();
    return { state0: s0, state1: s1, startMs, rate: +rate.toFixed(3), running: rate > 0.5 };
  });
}

// `base: '<commit>'` on a job compares it with THAT commit's rc/ (extracted once with git archive from this
// repository, served on its own port) instead of --base-root: for a check that must hold against one specific
// earlier build, such as "nothing else moved" against the build just before a fix. Fails loudly if the commit
// cannot be read.
const REPO = path.resolve(__dirname, '..'), commitServers = {};
async function commitServer(c) {
  if (commitServers[c]) return commitServers[c].url;
  const { execFileSync } = require('child_process');
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'aura-qa-base-' + c.replace(/[^\w]/g, '') + '-'));
  execFileSync('tar', ['-x', '-C', dir], { input: execFileSync('git', ['-C', REPO, 'archive', c, 'rc'], { maxBuffer: 1 << 28 }) });
  if (!fs.existsSync(path.join(dir, 'rc', 'index.html'))) throw new Error('base commit ' + c + ' has no rc/index.html');
  const s = await serve(dir); commitServers[c] = { s, url: 'http://127.0.0.1:' + s.address().port }; return commitServers[c].url;
}
// rc.18 (2026-12-11): every check gets a time limit. On 2026-12-10 one check never returned and the gate stood still for
// five hours until the Mac shut down; no check before it had needed more than 102 s. A check past its limit is ended
// (its page closed) and is an ERROR that says so; the run goes on. A check that needs longer says so with `limitMs`.
const LIMIT_MS = 300000;
async function runJob(browser, base, j) {
  // `ctx` (rc.18): a job may open its page as another browser, e.g. an iPhone's identity; the viewport stays the job's.
  const ctx = await browser.newContext(Object.assign({}, j.ctx || {}, { viewport: { width: j.vp[0], height: j.vp[1] } }));
  // A job is a RETURNING visitor unless it says `firstRun: true`. From 13.8.0-rc.17 a first visit opens on the demo with a
  // tour; every check written before that started from the state a Skip on the Welcome left (seen, Studio), and gets it here.
  if (!j.firstRun) await ctx.addInitScript(() => { try {
    if (localStorage.getItem('aura-seen') === null) localStorage.setItem('aura-seen', '1');
    if (localStorage.getItem('aura-mode') === null) localStorage.setItem('aura-mode', 'studio'); } catch (e) {} });
  if (SR) await ctx.addInitScript(sr => { for (const k of ['AudioContext', 'webkitAudioContext']) { const O = window[k]; if (!O) continue;
    window[k] = class extends O { constructor(o) { super(Object.assign({}, o || {}, { sampleRate: sr })); } }; } }, SR);
  const page = await ctx.newPage();
  const errors = [], external = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 300)));
  page.on('request', r => { const u = new URL(r.url()); if (!['127.0.0.1', 'localhost'].includes(u.hostname) && !u.protocol.startsWith('blob') && !u.protocol.startsWith('data') && !base.startsWith(u.origin)) external.push(r.url()); });
  const file = j.file || j.suite;
  const out = { suite: j.suite, id: j.id, vp: j.vp.join('x'), t: {} };
  let tm = Date.now(); const lap = k => { const n = Date.now(); out.t[k] = n - tm; tm = n; };
  const limit = j.limitMs || LIMIT_MS; let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctx.close().catch(() => {}); }, limit);
  try {
    await page.goto(base + '/rc/', { waitUntil: 'load' }); lap('load');
    await page.waitForTimeout(600);
    out.gesture = await trustedGesture(page); lap('gesture');
    if (j.audio) { out.clock = await clockProbe(page); lap('clock'); if (!out.clock.running) { out.status = 'NOT RUN'; out.why = 'audio clock frozen in this browser'; return out; } }
    let prev = null;
    for (const st of j.steps) {
      if (st.reload) { await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(600); continue; }
      // `goto: true` opens the address the step before returned as `goto` (relative to the page) as a FRESH
      // navigation, the way a link is opened, not a reload. A step with nothing to open fails the job.
      if (st.goto) { const u = prev && prev.goto; if (!u) { out.status = 'FAIL'; out.why = 'the step before gave no address to open'; out.result = prev; return out; }
        await page.goto(new URL(u, page.url()).href, { waitUntil: 'load' }); await page.waitForTimeout(600); continue; }
      // `focusWalk: n` presses Tab n times on the real keyboard and records, after each press, what has focus and how its
      // focus is drawn (window.__focusWalk), for the next step's check to judge. Untrusted in-page key events cannot move
      // focus, so this is the only way a check sees keyboard focus.
      if (st.focusWalk) { await page.evaluate(() => { window.__focusWalk = []; });
        for (let i = 0; i < st.focusWalk; i++) { await page.keyboard.press('Tab'); await page.waitForTimeout(40);
          await page.evaluate(() => { const e = document.activeElement; if (!e || e === document.body || e === document.documentElement) { window.__focusWalk.push(null); return; }
            const c = getComputedStyle(e), r = e.getBoundingClientRect();
            if (!e.dataset.fwk) e.dataset.fwk = String((window.__fwSeq = (window.__fwSeq || 0) + 1));   // one key per element, for distinct counts
            window.__focusWalk.push({ k: e.dataset.fwk, id: e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + String(e.className).split(' ')[0], fv: e.matches(':focus-visible'),
              outline: c.outlineStyle + ' ' + c.outlineWidth + ' ' + c.outlineColor, shadow: c.boxShadow,
              onScreen: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth }); }); }
        continue; }
      // `resize: [w, h]` changes the viewport of the SAME page, as a window is dragged (the header re-fits on resize)
      if (st.resize) { await page.setViewportSize({ width: st.resize[0], height: st.resize[1] }); await page.waitForTimeout(st.wait || 200); continue; }
      if (st.shrinkTo) {
        // From 13.8.0-rc.17 the Welcome opens from the menu, not by itself: open it first (a no-op where it is already open)
        await page.evaluate(() => { const w = document.getElementById('welcome'), S = window.__auraSuite;
          if (w && !w.classList.contains('on') && S && S.openWelcome) S.openWelcome(); }); await page.waitForTimeout(300);
        await page.setViewportSize({ width: st.shrinkTo[0], height: st.shrinkTo[1] }); await page.waitForTimeout(700);
        prev = await page.evaluate(() => { const w = document.getElementById('wClose'), r = w.getBoundingClientRect();
          const hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
          return { docW: document.documentElement.scrollWidth, innerW: innerWidth, wClose: [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)],
            hitClose: !!(hit && (hit.id === 'wClose' || hit.closest('#wClose'))) }; });
        prev.pass = prev.docW <= prev.innerW && prev.wClose[0] >= 0 && prev.wClose[1] <= prev.innerW && prev.hitClose;
        continue;
      }
      prev = await page.evaluate(async ([src, fn, args]) => { const m = await import(src); return await m[fn](...(args || [])); },
        [base + '/qa/dashboard-' + (st.file || file) + '.qa.js', st.fn, st.args || []]); lap(st.fn);
      // A setup step must succeed, or the check after it proves nothing.
      if (st.setup && !(prev === true || (prev && prev.pass))) { out.status = 'FAIL'; out.why = 'setup step ' + st.fn + ' did not succeed'; out.result = prev; return out; }
    }
    if (j.rows) { out.rows = prev; out.pass = Array.isArray(prev) && prev.length > 0 && prev.every(r => r.pass); }
    else { out.result = prev; out.pass = !!(prev && prev.pass); }
    out.status = out.pass ? 'PASS' : 'FAIL';
    // A check that could not tell in this run (its own precondition, not the thing it checks) says so; that is
    // NOT RUN with its reason, never a pass.
    if (!j.rows && prev && prev.notRun === true && !prev.pass) { out.status = 'NOT RUN'; out.why = prev.why || 'the check could not tell in this run'; }
  } catch (e) { out.status = 'ERROR'; out.why = String(e).slice(0, 500); }
  finally { clearTimeout(timer); out.pageErrors = errors; out.external = external;
    // Past the limit the result is an ERROR whatever the page did before it was closed: never a pass, never quiet.
    if (timedOut) { out.status = 'ERROR'; out.pass = false; out.why = 'no result within ' + (limit / 1000) + ' s; the check was ended there'; await ctx.close().catch(() => {}); }
    else await ctx.close(); }
  return out;
}

(async () => {
  let server = null, base = arg('base', ''), baseServer = null, baseUrl = '';
  if (!base) { server = await serve(RC_ROOT ? path.resolve(RC_ROOT) : undefined); base = 'http://127.0.0.1:' + server.address().port; }
  base = base.replace(/\/$/, '');
  if (BASE_ROOT) { baseServer = await serve(path.resolve(BASE_ROOT)); baseUrl = 'http://127.0.0.1:' + baseServer.address().port; }
  const jobs = J.filter(j => WANT.includes(j.suite) && (!ONLY || j.id.includes(ONLY)) && (!SKIP || !j.id.includes(SKIP))).filter((_, i) => i % PARTS === PART - 1);
  // --list prints the jobs this call would run, and runs none of them.
  if (argv.includes('--list')) { for (const j of jobs) console.log(j.suite + ':' + j.id); process.exit(0); }
  if (SKIP) console.log('skipping jobs matching "' + SKIP + '"');
  const forEngine = (j, eng) => !j.engines || j.engines.includes(eng);
  if (!jobs.length) { console.error('No jobs matched.'); process.exit(2); }
  const all = {};
  for (const eng of ENGINES) {
    const bt = { chromium, webkit }[eng]; if (!bt) { console.error('Unknown engine ' + eng); process.exit(2); }
    const browser = await bt.launch({ headless: true, args: eng === 'chromium' ? ['--autoplay-policy=no-user-gesture-required'] : [] });
    const res = []; all[eng] = { version: browser.version(), results: res };
    // One warm-up load per engine, outside any job. WebKit's first navigation after launch once took
    // over 30 s (reproduced 0/3 when launched alone); a cold start is the harness's cost, not a check's.
    { const t = Date.now(), c = await browser.newContext(), p = await c.newPage();
      try { await p.goto(base + '/rc/', { waitUntil: 'load', timeout: 90000 }); console.log(`${eng.padEnd(8)} warm-up load ${Date.now() - t}ms`); }
      catch (e) { console.log(`${eng.padEnd(8)} warm-up FAILED ${String(e).slice(0, 200)}`); }
      finally { await c.close(); } }
    let micBrowser = null;
    for (const j of jobs) {
      if (!forEngine(j, eng)) continue;
      // `mic: true` records from a microphone. Chromium gets a synthetic one (a generated tone, permission
      // auto-accepted; the Mac's real microphone is never opened). WebKit has no synthetic microphone and a test
      // never opens a real one, so there the job is NOT RUN with that reason, never skipped in silence.
      if (j.mic && eng !== 'chromium') { const r = { suite: j.suite, id: j.id, vp: j.vp.join('x'), status: 'NOT RUN', why: 'no synthetic microphone in ' + eng + ' (a test never opens a real one)', external: [], pageErrors: [], ms: 0 };
        res.push(r); console.log(`${eng.padEnd(8)} ${r.status.padEnd(7)} ${(j.suite + ':' + j.id).padEnd(42)} ${r.vp.padEnd(9)} ${String(0).padStart(6)}ms  ${r.why}`); continue; }
      if (j.mic && !micBrowser) micBrowser = await bt.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
      // The microphone browser gets the same warm-up as every other browser, plus an audio clock started once: on
      // 2026-10-31 its first job, launched cold two-thirds into a full run, saw a context report "running" while its
      // clock stayed at 0 for the whole 2 s wait (alone, the same job started its clock in ~20 ms, twice).
      if (j.mic && micBrowser && !micBrowser.__warm) { micBrowser.__warm = true; const t = Date.now(), c = await micBrowser.newContext(), p = await c.newPage();
        try { await p.goto(base + '/rc/', { waitUntil: 'load', timeout: 90000 });
          const ck = await clockProbe(p); console.log(`${eng.padEnd(8)} mic browser warm-up ${Date.now() - t}ms, clock ${ck.running ? 'running' : 'NOT running'} (start ${ck.startMs} ms, rate ${ck.rate})`); }
        catch (e) { console.log(`${eng.padEnd(8)} mic browser warm-up FAILED ${String(e).slice(0, 200)}`); }
        finally { await c.close(); } }
      const t = Date.now(); const r = await runJob(j.mic ? micBrowser : browser, base, j); r.ms = Date.now() - t; res.push(r);
      if (j.base) {
        // Same check on the older build; "unchanged" means both pass and the keys are identical.
        const bu = typeof j.base === 'string' ? await commitServer(j.base) : baseUrl;
        if (!bu) { r.status = 'NOT RUN'; r.why = 'needs --base-root (the build to compare against)'; }
        else { const b = await runJob(browser, bu, j); r.baseBuild = typeof j.base === 'string' ? j.base : 'base-root'; r.baseResult = b.result; r.baseStatus = b.status;
          const same = !!(r.result && b.result && r.result.key && r.result.key === b.result.key);
          // `near: { field: tolerance }` on a job: each result.near[field] within that much of the base build's.
          const far = Object.entries(j.near || {}).filter(([k, tol]) => { const x = r.result && r.result.near && r.result.near[k], y = b.result && b.result.near && b.result.near[k];
            return typeof x !== 'number' || typeof y !== 'number' || Math.abs(x - y) > tol; }).map(([k, tol]) => `${k} ${r.result && r.result.near && r.result.near[k]} vs base ${b.result && b.result.near && b.result.near[k]} (within ${tol})`);
          r.pass = r.status === 'PASS' && b.status === 'PASS' && same && !far.length; r.status = r.pass ? 'PASS' : 'FAIL';
          const whys = [];
          if (!same) whys.push(`key differs from base: ${r.result && r.result.key} vs ${b.result && b.result.key}`);
          if (far.length) whys.push('not near base: ' + far.join('; '));
          if (b.status !== 'PASS') whys.push(`base ${b.status}${b.result && b.result.faults && b.result.faults.length ? ': ' + b.result.faults.join('; ') : ''}`);
          if (r.result && r.result.faults && r.result.faults.length) whys.push('faults: ' + r.result.faults.join('; '));
          if (whys.length) r.why = whys.join(' | '); }
      }
      const rowNote = r.rows ? ` (${r.rows.filter(x => x.pass).length}/${r.rows.length} rows)` : '';
      console.log(`${eng.padEnd(8)} ${r.status.padEnd(7)} ${(j.suite + ':' + j.id).padEnd(42)} ${r.vp.padEnd(9)} ${String(r.ms).padStart(6)}ms${rowNote}${r.why ? '  ' + r.why : ''}${r.external.length ? '  EXTERNAL:' + r.external.length : ''}${r.pageErrors.length ? '  PAGEERR:' + r.pageErrors.length : ''}`);
      if (r.rows) r.rows.filter(x => !x.pass).forEach(x => console.log(`         row ${x.id} FAIL ${x.claim}  ${JSON.stringify(x.ev).slice(0, 300)}`));
      else if (r.status === 'FAIL') console.log('         ' + JSON.stringify(r.result).slice(0, 600));
    }
    await browser.close(); if (micBrowser) await micBrowser.close();
  }
  if (server) server.close();
  if (baseServer) baseServer.close();
  Object.values(commitServers).forEach(c => c.s.close());
  const summary = Object.fromEntries(Object.entries(all).map(([e, v]) => [e, { version: v.version,
    pass: v.results.filter(r => r.status === 'PASS').length, fail: v.results.filter(r => r.status === 'FAIL').length,
    error: v.results.filter(r => r.status === 'ERROR').length, notRun: v.results.filter(r => r.status === 'NOT RUN').length,
    external: v.results.reduce((n, r) => n + r.external.length, 0), total: v.results.length }]));
  console.log('\nSUMMARY ' + JSON.stringify(summary));
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ base, when: new Date().toISOString(), sampleRate: SR || 'the output device\'s', summary, all }, null, 1));
  process.exit(Object.values(summary).every(s => s.pass === s.total) ? 0 : 1);
})();
