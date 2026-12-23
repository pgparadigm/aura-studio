// North-star stage checks (docs/superpowers/plans/2026-10-25-aura-north-star.md). TEST-ONLY; the app never loads this
// file. Driven by qa/run.cjs in Chromium and WebKit, each job on a fresh context; every check returns {pass, ...evidence}.
// Jobs are returning visitors (seen, Studio) unless the job says `firstRun: true` (see runJob in qa/run.cjs).
import { settle } from './dashboard-a.qa.js';
const $ = id => document.getElementById(id);
const S = () => window.__auraSuite;
const shown = el => { if (!el) return false; const cs = getComputedStyle(el), r = el.getBoundingClientRect();
  return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight; };
// A keydown that bubbles from `target` (default: the focused element), the way a key pressed there arrives.
const key = (k, o = {}) => (o.target || document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, shiftKey: !!o.shiftKey }));
const welcomeOpen = () => $('welcome').classList.contains('on');
const createOpen = () => $('createSheet').classList.contains('on');
// The same selector the app's trapTab uses, so "first" and "last" mean what the trap means.
const focusables = box => [...box.querySelectorAll('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent !== null);
const idOf = e => e ? (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '')) : null;
// The Welcome as a person reaches it: already open (rc.16 opened it by itself on a first load) or from the menu's action.
async function ensureWelcome() { if (welcomeOpen()) return 'already open';
  if (S().openWelcome) { S().openWelcome(); await settle(250); return welcomeOpen() ? 'opened' : 'openWelcome() did not open it'; }
  return 'no way to open it on this build'; }

// ---- S0/S1 infrastructure: a default job is a returning visitor ----
export async function n0DefaultIsReturning() { await settle(300);
  const seen = localStorage.getItem('aura-seen'), mode = document.body.classList.contains('guided') ? 'guided' : 'studio';
  return { pass: seen === '1' && mode === 'studio' && !welcomeOpen(), seen, mode, welcome: welcomeOpen() }; }

// ---- S1: first run and dialogs (13.8.0-rc.17) ----
// The top-bar controls whose centre is covered by something else (a dialog, a backdrop, the tour card).
const coveredTopBar = () => [...document.querySelectorAll('#xport button, #xport input, #xport select')].filter(shown).filter(b => {
  const r = b.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(h && (h === b || b.contains(h))); }).map(idOf);
const TOUR = ['sounds', 'arrangement', 'mixer', 'guidance'];

// A first visit opens no dialog and leaves the page usable.
export async function n1FirstRunNoDialog() { await settle(700);
  const open = [...document.querySelectorAll('.welcome.on, .modal:not([hidden]), .msheet:not([hidden])')].map(idOf), app = $('app');
  return { pass: open.length === 0 && !app.inert && !app.hasAttribute('aria-hidden'), open, inert: !!app.inert }; }

// A first visit with nothing to restore opens on the demo project, in Studio.
export async function n1FirstRunDemo() { await settle(700);
  const name = ($('projName') || {}).textContent, guided = document.body.classList.contains('guided');
  const song = (JSON.parse(S().snapshot()).song || []).slice(0, 8).join(',');
  return { pass: name === 'Aura Demo' && song === '0,1,1,2,2,1,2,2' && !guided, name, song, mode: guided ? 'guided' : 'studio' }; }

// The tour's four steps, in order, each pointing at something on screen, never off screen or over the top bar.
export async function n1TourSteps() { await settle(900);
  const t = $('auraTour'); if (!shown(t)) return { pass: false, why: 'no tour on a first visit' };
  const head = $('xport').getBoundingClientRect(), seen = [];
  for (let i = 0; i < TOUR.length; i++) { await settle(200);
    const anchor = t.dataset.anchor ? document.querySelector(t.dataset.anchor) : null, ring = $('auraTourRing');
    const a = anchor && anchor.getBoundingClientRect(), r = ring && shown(ring) ? ring.getBoundingClientRect() : null;
    const ringOn = !!(a && r && shown(anchor) && Math.abs(a.left - r.left) <= 8 && Math.abs(a.top - r.top) <= 8 && Math.abs(a.right - r.right) <= 8 && Math.abs(a.bottom - r.bottom) <= 8);
    const c = t.getBoundingClientRect();
    seen.push({ step: t.dataset.step, anchor: t.dataset.anchor, ringOn, onScreen: c.left >= 0 && c.top >= 0 && c.right <= innerWidth + 1 && c.bottom <= innerHeight + 1,
      overTopBar: c.top < head.bottom, count: ($('auraTourCount') || {}).textContent });
    const next = $('auraTourNext'); if (i < TOUR.length - 1) next.click(); else seen.push({ lastButton: next.textContent.trim() }); }
  const steps = seen.filter(s => s.step).map(s => s.step).join(',');
  const pass = steps === TOUR.join(',') && seen.filter(s => s.step).every(s => s.ringOn && s.onScreen && !s.overTopBar) && /^done$/i.test(seen[seen.length - 1].lastButton || '');
  return { pass, steps, seen }; }

// The tour's X ends it for good; the next load (a returning visit) shows no tour, no Welcome, the same project.
export async function n1TourDismiss() { await settle(900);
  const t = $('auraTour'); if (!shown(t)) return { pass: false, why: 'no tour on a first visit' };
  $('auraTourClose').click(); await settle(200);
  return { pass: !shown(t) && localStorage.getItem('aura-tour-done') === '1', stored: localStorage.getItem('aura-tour-done') }; }
// The project, not its name: rc.16 never autosaves the project name (every reloaded project shows "Untitled"), a gap
// logged for S7 (the editable project name), not changed here.
export async function n1TourGone() { await settle(900);
  const t = $('auraTour'), song = (JSON.parse(S().snapshot()).song || []).slice(0, 8).join(',');
  return { pass: !shown(t) && !welcomeOpen() && song === '0,1,1,2,2,1,2,2', tour: shown(t), welcome: welcomeOpen(), song }; }

// Esc anywhere on the page ends the tour.
export async function n1TourEsc() { await settle(900);
  const t = $('auraTour'); if (!shown(t)) return { pass: false, why: 'no tour on a first visit' };
  key('Escape', { target: document.body }); await settle(200);
  return { pass: !shown(t) && localStorage.getItem('aura-tour-done') === '1', tour: shown(t) }; }

// "Fresh load + Esc leaves every toolbar button clickable" — and while the tour is up, too.
export async function n1ToolbarClickable() { await settle(900);
  const examined = [...document.querySelectorAll('#xport button, #xport input, #xport select')].filter(shown).length;
  const during = coveredTopBar(); key('Escape', { target: document.body }); await settle(300); const after = coveredTopBar();
  return { pass: examined > 0 && during.length === 0 && after.length === 0 && !$('app').inert, examined, during, after }; }

// A returning visitor opens the last project: set the tempo, reload, it is back (and nothing opens over it).
export async function n1Mark() { await settle(500); const b = $('bpm'); if (!b) return { pass: false, why: 'no #bpm' };
  b.value = String(+b.value === 101 ? 99 : 101); b.dispatchEvent(new Event('input', { bubbles: true })); b.dispatchEvent(new Event('change', { bubbles: true }));
  await settle(400); sessionStorage.setItem('n1-bpm', b.value); return { pass: true, bpm: b.value }; }
export async function n1SameProject() { await settle(900);
  const want = sessionStorage.getItem('n1-bpm'), got = ($('bpm') || {}).value;
  return { pass: !!want && got === want && !welcomeOpen() && !shown($('auraTour')), want, got, welcome: welcomeOpen() }; }

// "Start something new…" in the Project menu (the ⋯ sheet on a phone) opens the Welcome, focus inside it.
export async function n1MenuOpensWelcome() { await settle(500);
  let via;
  const pm = [$('projX'), $('projMenuBtn')].find(shown);   // Project, or the name's ⌄ in the S7 bar (from 1120 px)
  if (pm) { via = pm.id; pm.click(); await settle(200);
    const it = [...document.querySelectorAll('#projmenu .projmi')].find(b => /start something new/i.test(b.textContent));
    if (!it) return { pass: false, why: 'no "Start something new" in the Project menu' }; it.click(); }
  else if (shown($('mMore'))) { via = 'mMore'; $('mMore').click(); await settle(300);
    const it = [...document.querySelectorAll('#msheetBody .msrow')].find(b => /start something new/i.test(b.textContent));
    if (!it) return { pass: false, why: 'no "Start something new" in the More sheet' }; it.click(); }
  else return { pass: false, why: 'neither the Project nor the More button is visible' };
  await settle(300);
  return { pass: welcomeOpen() && $('welcome').contains(document.activeElement), via, focus: idOf(document.activeElement) }; }

// Esc closes the Welcome wherever focus is (a click on the page behind leaves focus outside the dialog).
export async function n1WelcomeEscAnywhere() { await settle(700);
  const how = await ensureWelcome(); if (!welcomeOpen()) return { pass: false, why: how };
  if (document.activeElement) document.activeElement.blur(); await settle(50);
  const focusWas = idOf(document.activeElement); key('Escape', { target: document.body }); await settle(300);
  return { pass: !welcomeOpen() && !$('app').inert, how, focusWas, open: welcomeOpen() }; }

// A click on the backdrop closes the Welcome; a click inside its card does not.
export async function n1WelcomeBackdrop() { await settle(700);
  const how = await ensureWelcome(); if (!welcomeOpen()) return { pass: false, why: how };
  $('wTitle').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); await settle(150); const keptOpen = welcomeOpen();
  $('welcome').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); await settle(300);
  return { pass: keptOpen && !welcomeOpen() && !$('app').inert, how, keptOpenOnCardClick: keptOpen, open: welcomeOpen() }; }

// The Create sheet has an X that closes it.
export async function n1CreateHasX() { await settle(500);
  S().openCreate(); await settle(250); if (!createOpen()) return { pass: false, why: 'the Create sheet did not open' };
  const x = [...$('createSheet').querySelectorAll('button')].find(b => shown(b) && /close/i.test(b.getAttribute('aria-label') || ''));
  if (!x) return { pass: false, why: 'no visible close (X) button in the Create sheet' };
  x.click(); await settle(250); return { pass: !createOpen(), x: idOf(x) }; }

// Tab is held inside the Create sheet: Tab on the last control goes to the first, Shift+Tab on the first to the last.
export async function n1CreateTabHeld() { await settle(500);
  S().openCreate(); await settle(250); if (!createOpen()) return { pass: false, why: 'the Create sheet did not open' };
  const f = focusables($('createSheet')); if (f.length < 2) return { pass: false, why: 'fewer than two focusable controls', n: f.length };
  const first = f[0], last = f[f.length - 1];
  last.focus(); key('Tab', { target: last }); const fwd = document.activeElement === first;
  first.focus(); key('Tab', { target: first, shiftKey: true }); const back = document.activeElement === last;
  return { pass: fwd && back, fwd, back, first: idOf(first), last: idOf(last), n: f.length }; }

// Esc closes the Create sheet wherever focus is.
export async function n1CreateEscAnywhere() { await settle(500);
  S().openCreate(); await settle(250); if (!createOpen()) return { pass: false, why: 'the Create sheet did not open' };
  if (document.activeElement) document.activeElement.blur(); key('Escape', { target: document.body }); await settle(300);
  return { pass: !createOpen() && !$('app').inert, open: createOpen(), inert: !!$('app').inert }; }

// Closing the Create sheet gives focus back to the control that opened it.
export async function n1CreateFocusBack() { await settle(500);
  const owner = [$('projX'), $('projMenuBtn'), $('mMore')].find(shown); if (!owner) return { pass: false, why: 'no visible Project or More button' };
  owner.focus(); if (document.activeElement !== owner) return { pass: false, why: 'could not focus ' + idOf(owner) };
  S().openCreate(); await settle(250); if (!createOpen()) return { pass: false, why: 'the Create sheet did not open' };
  key('Escape', { target: document.activeElement || document.body }); await settle(300);
  return { pass: !createOpen() && document.activeElement === owner, back: idOf(document.activeElement), owner: idOf(owner) }; }

// ---- found while building S1 (2026-10-31): loading straight into Studio, and picking a vibe there, left the
// arrangement stale — applyVibe changed the patterns without redrawing it. What is drawn must equal what a forced
// redraw (Guided, then Studio) draws. Desktop only: the phone has no arrangement on screen.
const laneSig = () => [...document.querySelectorAll('.sa-lane')].map(l => l.dataset.lane + ':' + l.querySelectorAll('.sa-clip').length).join(' ');
async function forcedRedrawSig() { document.querySelector('#modeSwitch button[data-m="guided"]').click(); await settle(300);
  document.querySelector('#modeSwitch button[data-m="studio"]').click(); await settle(500); return laneSig(); }
export async function n1ArrangementAtLoad() { await settle(700);
  const atLoad = laneSig(), clips = document.querySelectorAll('.sa-clip').length, redrawn = await forcedRedrawSig();
  return { pass: clips > 0 && atLoad === redrawn, clipsAtLoad: clips, atLoad, redrawn }; }
// From the demo arrangement (drawn by its own path), where 'atmos' adds open hats: Texture must gain its clip on screen.
// `before !== after` keeps this from passing when the vibe happens to change nothing that is drawn.
export async function n1ArrangementAfterVibe() { await settle(700);
  const m = await import('./dashboard-b.qa.js'); await m.loadDemoArrangement(); await settle(400);
  const before = laneSig(); S().applyVibe('atmos'); await settle(400); const after = laneSig(), redrawn = await forcedRedrawSig();
  return { pass: after === redrawn && before !== after, before, after, redrawn }; }

// ---- S2: undo (13.8.0-rc.18) ----
const undoState = () => ({ depth: S().undoDepth(), undoOff: !!($('undoX') || {}).disabled, redoOff: !!($('redoX') || {}).disabled });
// A visible beat-grid cell: the Beat grid editor tab in Studio (on a phone of 480 px or less, inside the Mix tab, S16),
// the Beat view on the classic phone.
async function gridCell() {
  const pm = document.querySelector('#phoneTabs [data-p="mix"]'); if (shown(pm)) { pm.click(); await settle(300); }
  const et = document.querySelector('#studioETabs .etab[data-ed="grid"]'); if (shown(et)) { et.click(); await settle(300); }
  else { const wt = document.querySelector('.wtab[data-v="rack"]'); if (wt && shown(wt)) { wt.click(); await settle(300); } }
  const c = [...document.querySelectorAll('#grid .cell')].find(shown); return c || null; }
const press = async (k, shift) => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, ctrlKey: true, shiftKey: !!shift, bubbles: true, cancelable: true })); await settle(250); };
export async function n2UndoZeroFresh() { await settle(700); const s = undoState(); return Object.assign({ pass: s.depth === 0 }, s); }
export async function n2UndoZeroFirstRun() { await settle(900); const s = undoState(); return Object.assign({ pass: s.depth === 0 }, s); }
export async function n2DemoSaved() { await settle(500); const m = await import('./dashboard-b.qa.js'); await m.loadDemoArrangement(); await settle(600); return { pass: true }; }
export async function n2UndoZeroRestored() { await settle(900);
  const s = undoState(), song = (JSON.parse(S().snapshot()).song || []).slice(0, 8).join(',');
  return Object.assign({ pass: s.depth === 0 && song === '0,1,1,2,2,1,2,2', song }, s); }
export async function n2OneToggleOneStep() { await settle(600);
  const c = await gridCell(); if (!c) return { pass: false, why: 'no visible beat-grid cell' };
  const on0 = c.classList.contains('on'), d0 = S().undoDepth(); c.click(); await settle(250);
  const d1 = S().undoDepth(), on1 = c.classList.contains('on');
  await press('z'); const back = c.isConnected ? c.classList.contains('on') : null, d2 = S().undoDepth();
  const c2 = [...document.querySelectorAll('#grid .cell')].find(shown); // the grid may re-render: read the same position
  await press('z', true); const d3 = S().undoDepth();
  return { pass: d1 === d0 + 1 && on1 !== on0 && d2 === d0 && d3 === d0 + 1, d0, d1, d2, d3, on0, on1 }; }
export async function n2RedoY() { await settle(600);
  const c = await gridCell(); if (!c) return { pass: false, why: 'no visible beat-grid cell' };
  const d0 = S().undoDepth(), snap0 = S().snapshot(); c.click(); await settle(250); const snap1 = S().snapshot();
  await press('z'); const undone = S().snapshot() === snap0; await press('y'); const redone = S().snapshot() === snap1;
  return { pass: undone && redone && S().undoDepth() === d0 + 1, undone, redone, depth: S().undoDepth(), d0 }; }
export async function n2ButtonsDisabledWhenEmpty() { await settle(700);
  const atLoad = undoState(); const c = await gridCell(); if (!c) return { pass: false, why: 'no visible beat-grid cell', atLoad };
  c.click(); await settle(250); const afterEdit = undoState(); await press('z'); const afterUndo = undoState();
  const pass = atLoad.depth === 0 && atLoad.undoOff && atLoad.redoOff && !afterEdit.undoOff && afterEdit.redoOff && afterUndo.undoOff && !afterUndo.redoOff;
  return { pass, atLoad, afterEdit, afterUndo }; }

// ---- rc.19 (Philip, 2026-10-31): the Studio header's Key says the project's key, at load and after every change ----
// Expected text built the way the header builds it: NOTE_NAMES[root] + ' major' / ' minor' / ' ' + mode.
const NN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const keyNow = () => { const s = JSON.parse(S().snapshot()); return NN[s.k] + ' ' + s.m; };
// The header's key on screen: the S7 bar's key button from 1120 px (13.9.0-rc.5), the dashboard's Key chip below that.
const headerKey = () => { const e = [$('keyBtn'), $('dashKey')].find(x => x && shown(x)); return e ? e.textContent.trim() : null; };
const keyCheck = (extra) => { const want = keyNow(), got = headerKey(); return Object.assign({ pass: got === want, want, got }, extra || {}); };
export async function n3KeyFirstVisit() { await settle(900); return keyCheck(); }
export async function n3KeyFresh() { await settle(700); return keyCheck(); }
export async function n3KeyRestored() { await settle(900); return keyCheck(); }
export async function n3KeyAfterVibe() { await settle(700); S().applyVibe('chipmunk'); await settle(400); return keyCheck({ vibe: 'chipmunk' }); }
export async function n3KeyAfterSelect() { await settle(700);
  const r = $('keyRoot'), m = $('keyMode'); if (!r || !m) return { pass: false, why: 'no key selects' };
  r.value = String((+r.value + 5) % 12); r.dispatchEvent(new Event('change', { bubbles: true })); await settle(200);
  const afterRoot = keyCheck(); m.value = m.value === 'minor' ? 'major' : 'minor'; m.dispatchEvent(new Event('change', { bubbles: true })); await settle(200);
  const afterMode = keyCheck(); return { pass: afterRoot.pass && afterMode.pass, afterRoot, afterMode }; }
// The guard Philip asked for: every key change goes through ONE place. Reads the app.js this page loaded and fails if
// anything outside setKey() assigns keyRoot or keyMode (the `let` declaration excepted), or if setKey is missing.
export async function n3KeyOnePlace() { await settle(300);
  const src = await (await fetch(document.querySelector('script[src*="app.js"]').src)).text();
  const lines = src.split('\n'), start = lines.findIndex(l => /^\s*function setKey\(root, mode\)\{/.test(l));
  if (start < 0) return { pass: false, why: 'no setKey(root, mode) in app.js' };
  let end = start; while (end < lines.length && !/paintDashMeta\(\); \}\s*$/.test(lines[end])) end++;
  const outside = []; lines.forEach((l, i) => { if (i >= start && i <= end) return; if (/^\s*let keyRoot=0, keyMode=/.test(l)) return;
    if (/\bkey(Root|Mode)\s*=(?!=)/.test(l)) outside.push((i + 1) + ': ' + l.trim().slice(0, 90)); });
  return { pass: outside.length === 0, setKeyLines: [start + 1, end + 1], outside: outside.slice(0, 12), outsideCount: outside.length }; }

// ---- S3 (13.8.0-rc.19): the piano roll fills its panel at every width; overflow and Ask Aura guards ----
async function openRoll() {
  const pm = document.querySelector('#phoneTabs [data-p="mix"]'); if (shown(pm)) { pm.click(); await settle(300); }   // S16: the phone's editors are in the Mix tab
  const et = document.querySelector('#studioETabs .etab[data-ed="piano"]'); if (shown(et)) { et.click(); await settle(600); return 'Studio piano roll tab'; }
  const wt = document.querySelector('.wtab[data-v="piano"]'); if (wt && shown(wt)) { wt.click(); await settle(600); return 'Melody tab'; }
  return null; }
// Desktop: the roll's scroller spans the panel's content box (no empty space either side) and the grid reaches the
// scroller's inner right edge. Phone: the grid may scroll sideways inside its scroller; the page never does.
export async function n3RollFills() { await settle(600);
  const how = await openRoll(); if (!how) return { pass: false, why: 'no way to open the piano roll' };
  const sc = $('prScroll'), grid = $('prGrid'), panel = sc && sc.closest('.proll');
  if (!shown(sc) || !panel) return { pass: false, why: 'the piano roll is not on screen', how };
  const pr = panel.getBoundingClientRect(), cs = getComputedStyle(panel);
  const inL = pr.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft), inR = pr.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight);
  const sr = sc.getBoundingClientRect(), gr = grid.getBoundingClientRect(), scInnerR = sr.left + sc.clientLeft + sc.clientWidth;
  if (innerWidth < 768) { const docW = document.documentElement.scrollWidth;
    return { pass: docW <= innerWidth && sr.right <= innerWidth + 1 && sr.left >= -1, how, docW, innerWidth, scroller: Math.round(sr.width), grid: Math.round(gr.width) }; }
  const leftGap = +(sr.left - inL).toFixed(1), rightGap = +(inR - sr.right).toFixed(1), gridShort = +(scInnerR - gr.right).toFixed(1);
  const sideScroll = sc.scrollWidth - sc.clientWidth;   // a fitted roll must not scroll sideways at all
  return { pass: Math.abs(leftGap) <= 2 && Math.abs(rightGap) <= 2 && Math.abs(gridShort) <= 2 && sideScroll <= 0, how, leftGap, rightGap, gridShort, sideScroll,
    panelInner: Math.round(inR - inL), scroller: Math.round(sr.width), grid: Math.round(gr.width) }; }

// Guard: no sideways page scroll and nothing past the right edge (outside a scroller) in any view, editor tab or
// drawer, in Studio and in Guided.
const overflowNow = () => { const W = innerWidth, de = document.documentElement;
  const off = [...document.querySelectorAll('body *')].filter(shown).filter(e => { const r = e.getBoundingClientRect(); if (r.right <= W + 1) return false;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const c = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(c.overflowX)) return false; } return true; });
  return { sideways: de.scrollWidth > W, offenders: off.slice(0, 4).map(idOf) }; };
export async function n3NoOverflow() { await settle(600); const bad = []; let examined = 0;
  for (const mode of ['studio', 'guided']) {
    const t = document.querySelector('#modeSwitch button[data-m="' + mode + '"]'); if (t && shown(t)) { t.click(); await settle(400); }
    const look = (label) => { examined++; const o = overflowNow(); if (o.sideways || o.offenders.length) bad.push(Object.assign({ mode, at: label }, o)); };
    look('default');
    for (const v of [...document.querySelectorAll('.wtab[data-v]')].filter(shown).map(t => t.dataset.v)) { document.querySelector('.wtab[data-v="' + v + '"]').click(); await settle(300); look('view ' + v); }
    for (const v of [...document.querySelectorAll('#studioETabs .etab')].filter(shown).map(t => t.dataset.ed)) { document.querySelector('#studioETabs .etab[data-ed="' + v + '"]').click(); await settle(300); look('editor ' + v); }
    for (const d of ['saSounds', 'saShape'].filter(id => shown($(id)))) { $(d).click(); await settle(400); look('drawer ' + d); key('Escape', { target: document.body }); await settle(200);
      if ($(d).getAttribute('aria-expanded') === 'true') { $(d).click(); await settle(200); } }
  }
  return { pass: examined > 0 && bad.length === 0, examined, bad: bad.slice(0, 6) }; }

// Guard (below 1400; at 1400 and up it covers the right panel until S6 moves it): Ask Aura covers no other control.
export async function n3AskClearBelow1400() { await settle(600); const a = $('askOpen'); if (!shown(a)) return { pass: true, note: 'Ask Aura not shown here' };
  const A = a.getBoundingClientRect(), hits = [];
  for (const mode of ['studio', 'guided']) { const t = document.querySelector('#modeSwitch button[data-m="' + mode + '"]'); if (t && shown(t)) { t.click(); await settle(400); }
    const B = $('askOpen').getBoundingClientRect();
    [...document.querySelectorAll('button,input,select,textarea,a[href],[role=tab]')].filter(shown).filter(e => e !== $('askOpen') && !$('askOpen').contains(e)).forEach(e => {
      const r = e.getBoundingClientRect(), ix = Math.min(r.right, B.right) - Math.max(r.left, B.left), iy = Math.min(r.bottom, B.bottom) - Math.max(r.top, B.top);
      if (ix > 1 && iy > 1) hits.push(mode + ' ' + idOf(e)); }); }
  return { pass: hits.length === 0, hits: hits.slice(0, 8) }; }

// ---- S4 (13.8.0-rc.20): accessibility ----
// The accessible name a screen reader gets, the way browsers compute it for these elements (aria-labelledby,
// aria-label, an associated <label>, the element's own text, then title).
const accName = e => { const lb = e.getAttribute('aria-labelledby');
  if (lb) { const t = lb.split(/\s+/).map(id => (document.getElementById(id) || {}).textContent || '').join(' ').trim(); if (t) return t; }
  const al = (e.getAttribute('aria-label') || '').trim(); if (al) return al;
  if (e.labels && e.labels.length) { const t = [...e.labels].map(l => l.textContent).join(' ').trim(); if (t) return t; }
  if (!/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)) { const t = (e.textContent || '').replace(/\s+/g, ' ').trim(); if (t) return t; }
  return (e.getAttribute('title') || e.getAttribute('placeholder') || '').trim(); };
// Every visible control has a name with a letter or a digit. With the right panel open where it is a drawer.
export async function n4ControlsNamed() { await settle(700);
  const sh = $('saShape'); if (shown(sh) && sh.getAttribute('aria-expanded') !== 'true') { sh.click(); await settle(500); }
  const all = [...document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,[role=tab],[role=button],[role=slider]')]
    .filter(shown).filter(e => !e.closest('[aria-hidden="true"]'));
  const bad = all.filter(e => !/[A-Za-z0-9]/.test(accName(e))).map(e => idOf(e) + (e.type ? '[' + e.type + ']' : ''));
  return { pass: all.length > 0 && bad.length === 0, examined: all.length, unnamed: bad.length, list: bad.slice(0, 14) }; }
// Keyboard focus is always drawn: every on-screen element the real Tab key lands on shows a focus outline (at least
// 2 px, not transparent) or a box-shadow. Judges the record the runner's focusWalk step left. Limit: an element that
// always carries a box-shadow passes whether or not focus changes it.
const ringOK = x => { const m = x.outline.match(/^(\S+) ([\d.]+)px (.*)$/);
  const ol = m && m[1] !== 'none' && parseFloat(m[2]) >= 2 && !/rgba\([^)]*,\s*0\)$/.test(m[3]); return !!ol || (!!x.shadow && x.shadow !== 'none'); };
export async function n4FocusRings() { const w = window.__focusWalk || [], seen = w.filter(Boolean);
  const bad = [...new Set(seen.filter(x => x.onScreen && !ringOK(x)).map(x => x.id))];
  return { pass: seen.length >= 10 && bad.length === 0, tabs: w.length, focused: seen.length, distinct: new Set(seen.map(x => x.k)).size,
    bad: bad.slice(0, 16), notFocusVisible: [...new Set(seen.filter(x => !x.fv).map(x => x.id))].slice(0, 8) }; }
// Text contrast. Solid backgrounds: the text against the composited background behind it. Gradients: against EVERY
// colour stop of the nearest gradient (composited over the solid colour behind it), worst stop counts — conservative:
// it can over-report text that never sits on its worst stop, never under-report. Images (url()) are counted, not judged.
const rgbOf = s => { const m = (s || '').match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const over = (a, b) => [a[0] * a[3] + b[0] * (1 - a[3]), a[1] * a[3] + b[1] * (1 - a[3]), a[2] * a[3] + b[2] * (1 - a[3]), 1];
const ratio = (a, b) => { const L1 = lum(a), L2 = lum(b); return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); };
function solidBehind(el) { const layers = []; for (let p = el; p; p = p.parentElement) { const b = rgbOf(getComputedStyle(p).backgroundColor); if (b && b[3] > 0) { layers.push(b); if (b[3] >= 1) break; } }
  let bg = rgbOf(getComputedStyle(document.body).backgroundColor) || [0, 0, 0, 1]; bg = [bg[0], bg[1], bg[2], 1]; for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg); return bg; }
export async function n4Contrast() { await settle(700);
  const sh = $('saShape'); if (shown(sh) && sh.getAttribute('aria-expanded') !== 'true') { sh.click(); await settle(500); }
  const els = [...document.querySelectorAll('body *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && /\S/.test(n.textContent)) && shown(e) && !e.closest('[aria-hidden="true"]'));
  const fails = []; let gradients = 0, images = 0;
  // Disabled controls are exempt (WCAG 1.4.3: text in an inactive user-interface component), e.g. Undo with nothing to undo.
  els.forEach(e => { const ctl = e.closest('button,input,select,textarea'); if (ctl && (ctl.disabled || ctl.getAttribute('aria-disabled') === 'true')) return;
    const cs = getComputedStyle(e); let fg = rgbOf(cs.color); if (!fg) return; let op = 1; for (let p = e; p && p !== document.body; p = p.parentElement) op *= +getComputedStyle(p).opacity;
    if (op < 0.05) return;
    let gEl = null; for (let p = e; p && p !== document.body; p = p.parentElement) { const c = getComputedStyle(p); if (c.backgroundImage && c.backgroundImage !== 'none') { gEl = p; break; } const b = rgbOf(c.backgroundColor); if (b && b[3] >= 1) break; }
    const px = parseFloat(cs.fontSize), need = (px >= 24 || (px >= 18.66 && +cs.fontWeight >= 700)) ? 3 : 4.5; let worst, why;
    if (gEl) { const bi = getComputedStyle(gEl).backgroundImage; if (/url\(/.test(bi) && !/gradient/.test(bi)) { images++; return; }
      gradients++; const under = solidBehind(gEl.parentElement || document.body), stops = [...bi.matchAll(/rgba?\([^)]+\)/g)].map(m => rgbOf(m[0])).filter(Boolean);
      if (!stops.length) return; const f = over([fg[0], fg[1], fg[2], fg[3] * op], under);
      worst = Math.min(...stops.map(s => ratio(over([fg[0], fg[1], fg[2], fg[3] * op], over(s, under)), over(s, under)))); why = 'gradient'; void f; }
    else { const bg = solidBehind(e); worst = ratio(over([fg[0], fg[1], fg[2], fg[3] * op], bg), bg); why = 'solid'; }
    if (worst < need) fails.push({ el: idOf(e), text: [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim().slice(0, 24), ratio: +worst.toFixed(2), need, on: why, px }); });
  fails.sort((a, b) => a.ratio - b.ratio);
  return { pass: els.length > 0 && fails.length === 0, examined: els.length, overGradients: gradients, overImagesUnjudged: images, failing: fails.length, worst: fails.slice(0, 14) }; }

// ---- S5 (13.9.0-rc.1): tokens, type, one name per track ----
const SYS_FONT = /^(ui-sans-serif|system-ui|-apple-system|BlinkMacSystemFont|ui-monospace|SF Mono|SFMono-Regular|Menlo|monospace|sans-serif)$/i;
const firstFamily = s => s.split(',')[0].trim().replace(/^["']|["']$/g, '');
// The spec's palette and frames: page #120d1a → #1a1324, panels #1e1729 with a 1 px #2e2440 border and 10 px radius.
export async function n5Palette() { await settle(700);
  const body = getComputedStyle(document.body).backgroundImage;
  const pageOk = /rgb\(18, 13, 26\)/.test(body) && /rgb\(26, 19, 36\)/.test(body);
  // The Sounds region is its rail where Sounds is one (1120-1399 px and folded, S8).
  const regions = ['#xport', '#browser', '#sndRail', 'main.work', '#inspect'].map(s => document.querySelector(s)).filter(shown).map(e => { const c = getComputedStyle(e);
    return { el: idOf(e), bg: c.backgroundColor, border: c.borderTopWidth + ' ' + c.borderTopColor, radius: c.borderTopLeftRadius,
      ok: c.backgroundColor === 'rgb(30, 23, 41)' && c.borderTopWidth === '1px' && c.borderTopColor === 'rgb(46, 36, 64)' && c.borderTopLeftRadius === '10px' }; });
  return { pass: pageOk && regions.length >= 3 && regions.every(r => r.ok), pageBackground: body.slice(0, 120), regions }; }
// Type: system fonts only, nothing under 11 px, no capitals except the wordmark and the section line (the mockup's own).
export async function n5Type() { await settle(700);
  const sh = $('saShape'); if (shown(sh) && sh.getAttribute('aria-expanded') !== 'true') { sh.click(); await settle(500); }
  const texts = [...document.querySelectorAll('body *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && /\S/.test(n.textContent)) && shown(e));
  const small = [], nonSystem = [], caps = [];
  texts.forEach(e => { const c = getComputedStyle(e), px = parseFloat(c.fontSize), t = e.textContent.trim().slice(0, 16);
    if (px < 10.95) small.push(idOf(e) + ' ' + px + 'px "' + t + '"');
    if (!SYS_FONT.test(firstFamily(c.fontFamily))) nonSystem.push(idOf(e) + ' ' + firstFamily(c.fontFamily));
    if (c.textTransform === 'uppercase' && !e.closest('.wordmark,#drSecMeta')) caps.push(idOf(e) + ' "' + t + '"'); });
  const tokens = { ui: firstFamily(getComputedStyle(document.documentElement).getPropertyValue('--font-ui')), display: firstFamily(getComputedStyle(document.documentElement).getPropertyValue('--font-display')) };
  return { pass: texts.length > 0 && !small.length && !nonSystem.length && !caps.length && SYS_FONT.test(tokens.ui) && SYS_FONT.test(tokens.display),
    examined: texts.length, tokens, small: small.slice(0, 8), smallCount: small.length, nonSystem: nonSystem.slice(0, 6), nonSystemCount: nonSystem.length, caps: caps.slice(0, 8), capsCount: caps.length }; }
// No web font: no @font-face in any stylesheet the page loaded (the network rule, docs/NETWORK-RULE.md: nothing the singer did not press for).
export async function n5NoWebfont() { await settle(400); let faces = 0, sheets = 0;
  for (const s of document.styleSheets) { sheets++; let rules; try { rules = s.cssRules; } catch (e) { return { pass: false, why: 'a stylesheet could not be read: ' + (s.href || 'inline') }; }
    for (const r of rules) if (r.constructor && r.constructor.name === 'CSSFontFaceRule') faces++; }
  return { pass: sheets > 0 && faces === 0, sheets, fontFaces: faces }; }
// One name per track: each lane's name is the name on its mixer strip.
const LANE_STRIP = { drums: '__drums', bass: 'bass', keys: 'chords', atmosphere: 'sample', melody: 'melody', voice: 'vocals', double: 'double', harmony: 'harmony' };
export async function n5OneNamePerTrack() { await settle(700);
  const t = document.querySelector('#studioETabs .etab[data-ed="mix"]'); if (shown(t)) { t.click(); await settle(400); }
  const rows = Object.entries(LANE_STRIP).map(([lane, g]) => { const l = document.querySelector('.sa-lane[data-lane="' + lane + '"] .nm'), s = document.querySelector('#mixer .strip[data-g="' + g + '"] .nm');
    const ln = l ? l.textContent.trim() : null, sn = s ? (s.firstChild ? s.firstChild.textContent : s.textContent).trim() : null; return { lane, ln, strip: g, sn, same: !!ln && ln === sn }; });
  return { pass: rows.every(r => r.same || r.sn === null), rows, mismatched: rows.filter(r => !r.same && r.sn !== null).map(r => r.ln + ' ≠ ' + r.sn) }; }

// ---- S6: the right panel (13.9.0-rc.2) ----
// The panel as a person reaches it: a column from 1400 px, a drawer opened by its rail button below.
async function openPanel() { const p = $('inspect');
  if (innerWidth < 1400 && p && !p.classList.contains('open') && $('tgInspect')) { $('tgInspect').click(); await settle(450); }
  return innerWidth >= 1400 ? 'column' : p && p.classList.contains('open') ? 'drawer, open' : 'drawer, closed'; }
const secStarts = () => [...document.querySelectorAll('#saSecs .sa-sec[data-start]')].map(b => +b.dataset.start);
// The section the card names, as the bar it starts on (0-based), read from "NAME · BARS a – b" (or "NAME · BAR a" for one
// bar, rc.18).
const cardStart = () => { const x = (($('drSecMeta') || {}).textContent || '').match(/BARS?\s+(\d+)(?:\s*[–-]|\s*$)/); return x ? +x[1] - 1 : null; };
// On the demo song (sections 0,1,1,2,2,1,2,2: five runs), since a new project has one section and nothing to step to.
export async function n6PrevNext() { await settle(500); const m = await import('./dashboard-b.qa.js'); await m.loadDemoArrangement(); await settle(600);
  const how = await openPanel();
  const starts = secStarts(), prev = $('drPrev'), next = $('drNext');
  if (!prev || !next) return { pass: false, why: 'no #drPrev / #drNext', how, starts, card: cardStart() };
  if (starts.length < 2) return { pass: false, notRun: true, why: 'fewer than two sections, so stepping cannot be told', starts };
  document.querySelector('#saSecs .sa-sec[data-start="' + starts[0] + '"]').click(); await settle(200);
  const d0 = S().undoDepth(), fwd = [{ at: cardStart(), prevOff: prev.disabled, nextOff: next.disabled }];
  for (let i = 1; i < starts.length; i++) { next.click(); await settle(150); fwd.push({ at: cardStart(), prevOff: prev.disabled, nextOff: next.disabled }); }
  const back = []; for (let i = starts.length - 2; i >= 0; i--) { prev.click(); await settle(150); back.push(cardStart()); }
  const fwdOk = fwd.every((w, i) => w.at === starts[i]), backOk = back.every((b, k) => b === starts[starts.length - 2 - k]);
  const ends = fwd[0].prevOff && !fwd[0].nextOff && fwd[fwd.length - 1].nextOff && !fwd[fwd.length - 1].prevOff && prev.disabled && !next.disabled;
  // End one section on from the start, so the selection differs from where the history last stood, then wait past
  // the 4-second autosave: a selection the snapshot carries (cp) would be recorded there as an undo step.
  next.click(); await settle(4500); const steps = S().undoDepth() - d0;
  return { pass: fwdOk && backOk && ends && steps === 0, how, starts, fwd, back, ends, undoSteps: steps }; }
// A pick made straight after an edit, before that edit's autosave lands, must not swallow it: the edit keeps its own
// undo step and Cmd+Z takes it back. (Guards the fix above: re-baselining the whole history entry would lose it.)
export async function n6PickKeepsEdit() { await settle(500); const m = await import('./dashboard-b.qa.js'); await m.loadDemoArrangement(); await settle(600);
  await openPanel(); const vol = document.querySelector('.track-vol'), next = $('drNext');
  if (!vol || !next) return { pass: false, why: 'no drum volume slider or no #drNext' };
  document.querySelector('#saSecs .sa-sec[data-start]').click(); await settle(4500);
  const dv = () => JSON.stringify(JSON.parse(S().snapshot()).dv), d0 = S().undoDepth(), dv0 = dv(), v0 = +vol.value;
  vol.value = String(v0 > 50 ? v0 - 30 : v0 + 30); vol.dispatchEvent(new Event('input', { bubbles: true }));
  next.click(); await settle(4500); const steps = S().undoDepth() - d0, dv1 = dv();
  await press('z'); const dv2 = dv();
  return { pass: steps === 1 && dv1 !== dv0 && dv2 === dv0, steps, dv0, dv1, afterUndo: dv2 }; }
// The section card holds, in this order: the meta row with prev/next; Intensity, Warmth, Movement, Space (0-100, each
// value shown); the Preserve chips Voice and Melody. Room, Echo and "Apply to whole song" are not in the panel (S6).
const SEC_CARD = ['drSecMeta', 'drPrev', 'drNext', 'drInt', 'drWarm', 'drMove', 'drSpace', 'drLockVoice', 'drLockMelody'];
export async function n6SectionCard() { await settle(700); const how = await openPanel();
  const card = $('drSecCard'), rail = $('dashRail');
  if (!card) return { pass: false, why: 'no #drSecCard', how };
  const missing = SEC_CARD.filter(id => !$(id) || !card.contains($(id)));
  const order = SEC_CARD.every((id, i) => i === 0 || (!!$(SEC_CARD[i - 1]) && !!$(id) && !!($(SEC_CARD[i - 1]).compareDocumentPosition($(id)) & Node.DOCUMENT_POSITION_FOLLOWING)));
  const sliders = ['drInt', 'drWarm', 'drMove', 'drSpace'].map(id => { const el = $(id), out = el && el.closest('label') ? el.closest('label').querySelector('output') : null;
    return { id, min: el && el.min, max: el && el.max, value: el && el.value, shown: out ? out.textContent.trim() : null,
      ok: !!el && el.min === '0' && el.max === '100' && !!out && parseInt(out.textContent, 10) === +el.value }; });
  // Melody is a lock (pressed or not); Voice is a fixed badge since 2026-11-03 (n6VoiceBadge holds what it says).
  const chips = ['drLockMelody'].map(id => ({ id, pressed: $(id) ? $(id).getAttribute('aria-pressed') : null }));
  const gone = { room: !rail.contains($('drRoom')), echo: !rail.contains($('drEcho')), songApply: !/apply to whole song/i.test(rail.textContent) };
  return { pass: !missing.length && order && sliders.every(s => s.ok) && chips.every(c => c.pressed === 'true' || c.pressed === 'false') && gone.room && gone.echo && gone.songApply,
    how, missing, order, sliders, chips, gone }; }
// Room and Echo left the panel, but a file that carries them (en.s) opens and saves them unchanged (S6).
export async function n6SongToneKept() { await settle(600);
  // A file names the compact `en` as `energy` (toReadable); the fields inside it keep their compact names.
  const f = S().buildFile('QA S6 tone', true); f.project.energy = { t: [50, 50, 50, 50, 50, 50, 50, 50], p: {}, s: [60, 80, 70] };
  const r = S().openFile(JSON.parse(JSON.stringify(f)), 'QA S6 tone.aura'); await settle(300);
  const en = JSON.parse(S().snapshot()).en;
  return { pass: !!(r && r.ok) && !!en && JSON.stringify(en.s) === '[60,80,70]', opened: r, s: en ? en.s : null }; }

// ---- S6 task 3: Warmth per section (Philip, 2026-11-02: the chords channel's EQ at each section's start) ----
// Every setValueAtTime on a shelf filter's gain during an offline render, with the filter's own number in that render.
// A Map holds each gain param so WebKit keeps its wrapper and `this` stays the same object (e2GraphSeesThroughGC).
async function shelfCalls(render) {
  const OAC = window.OfflineAudioContext, P = AudioParam.prototype, sv = P.setValueAtTime, BP = BaseAudioContext.prototype, cb = BP.createBiquadFilter, owner = new Map(), calls = [];
  BP.createBiquadFilter = function (...a) { const f = cb.apply(this, a); if (this instanceof OAC) owner.set(f.gain, { f, id: owner.size }); return f; };
  P.setValueAtTime = function (v, t) { const o = owner.get(this);
    if (o && /shelf/.test(o.f.type)) calls.push({ id: o.id, type: o.f.type, hz: o.f.frequency.value, v: Math.round(v * 1000) / 1000, t: Math.round(t * 1000) / 1000 }); return sv.call(this, v, t); };
  try { await render(); } finally { P.setValueAtTime = sv; BP.createBiquadFilter = cb; }
  return calls; }
const slide = (id, v) => { const el = $(id); el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
const pickSec = async start => { document.querySelector('#saSecs .sa-sec[data-start="' + start + '"]').click(); await settle(200); };
async function demoInPanel() { await settle(500); const m = await import('./dashboard-b.qa.js'); await m.loadDemoArrangement(); await settle(600); await openPanel(); }
// One section's Warmth moves the chords shelves at that section's bars only (0.16 dB a point on the treble, 0.1 on the
// low end, from the mixer's setting); nothing is scheduled before; one undo step; Cmd+Z takes it back.
export async function n6WarmthPerSection() { await demoInPanel();
  const calm = await shelfCalls(() => S().renderExport());
  await pickSec(3); const w0 = +$('drWarm').value, d0 = S().undoDepth(), up = Math.min(100, w0 + 40), dw = up - w0;
  slide('drWarm', up); await settle(4500); const steps = S().undoDepth() - d0;
  await pickSec(1); const other = +$('drWarm').value; await pickSec(3); const kept = +$('drWarm').value;
  const warm = await shelfCalls(() => S().renderExport()), used = (JSON.parse(S().snapshot()).song || []).filter(v => v != null);
  const lane = type => warm.filter(c => c.type === type).sort((a, b) => a.t - b.t);
  const fits = (calls, slope) => { const base = calls.length ? calls[0].v : null;
    return calls.length === used.length && new Set(calls.map(c => c.id)).size === 1
      && calls.every((c, i) => Math.abs(c.v - (used[i] === 2 ? Math.max(-12, Math.min(12, base + dw * slope)) : base)) < 0.011); };
  const hi = lane('highshelf'), lo = lane('lowshelf');
  await press('z'); await settle(300); await pickSec(3); const undone = +$('drWarm').value;
  return { pass: calm.length === 0 && steps === 1 && other === w0 && kept === up && fits(hi, 0.16) && fits(lo, 0.1) && undone === w0,
    calmCalls: calm.length, w0, set: up, steps, other, kept, undone, bars: used.join(','), hi: hi.map(c => c.v).join(','), lo: lo.map(c => c.v).join(',') }; }
// A file written with per-section Warmth carries it (energy.w), asks for schema 5, and reopens with it.
export async function n6WarmthSaved() { await demoInPanel();
  await pickSec(3); const w0 = +$('drWarm').value, up = Math.min(100, w0 + 30); slide('drWarm', up); await settle(4500);
  const f = S().buildFile('QA S6 warm', true), w = f.project.energy ? f.project.energy.w : undefined;
  const r = S().openFile(JSON.parse(JSON.stringify(f)), 'QA S6 warm.aura'); await settle(400);
  await pickSec(3); const back = +$('drWarm').value; await pickSec(1); const other = +$('drWarm').value;
  return { pass: f.schemaVersion === 5 && !!w && !!(r && r.ok) && back === up && other === w0, schema: f.schemaVersion, w, opened: r, back, other, w0, up }; }
// A file from before S6 (Warmth song-wide in energy.s) opens with that Warmth in every section, saves no energy.w and
// schedules nothing: it sounds as it did (D2: old files copy their song Warmth into every section).
export async function n6OldFileWarmth() { await demoInPanel();
  const f = S().buildFile('QA S6 old warmth', true); f.project.energy = { t: [50, 50, 50, 50, 50, 50, 50, 50], p: {}, s: [72, 40, 30] };
  const r = S().openFile(JSON.parse(JSON.stringify(f)), 'QA S6 old warmth.aura'); await settle(400);
  const seen = []; for (const st of secStarts()) { await pickSec(st); seen.push(+$('drWarm').value); }
  const en = JSON.parse(S().snapshot()).en, calls = await shelfCalls(() => S().renderExport());
  return { pass: !!(r && r.ok) && seen.length > 1 && seen.every(v => v === 72) && !!en && en.w === undefined && calls.length === 0, opened: r, seen, w: en ? en.w : 'no en', calls: calls.length }; }

// ---- S6 task 4: the selected-track card leads with the track's sound ----
// Name, then a sound menu (Warm keys: the chord sounds; Melody: the melody sounds), then High EQ, Reverb send and Delay
// send in dB. Picking a sound changes the saved sound in one undo step and the name line follows it. A track with no
// sound to pick (Voice) shows no menu. The chord sound left Warmth for this menu (Philip, 2026-11-02).
const TRACK_CARD = ['drTrackName', 'drPreset', 'drCut', 'drRev', 'drDly'];
const menuShown = el => !!el && !el.closest('[hidden]') && getComputedStyle(el).display !== 'none' && getComputedStyle(el.parentElement).display !== 'none';
export async function n6TrackCard() { await settle(700); const how = await openPanel();
  const pickLane = async id => { const h = document.querySelector('.sa-lane[data-lane="' + id + '"] .sa-lane-hd'); if (h) h.click(); await settle(250); return !!h; };
  if (!(await pickLane('keys'))) return { pass: false, why: 'no Warm keys lane', how };
  const card = $('drTrackBlock'), sel = $('drPreset');
  if (!sel || !card || !card.contains(sel)) return { pass: false, why: 'no #drPreset in the track card', how };
  const order = TRACK_CARD.every((id, i) => i === 0 || (!!$(TRACK_CARD[i - 1]) && !!$(id) && !!($(TRACK_CARD[i - 1]).compareDocumentPosition($(id)) & Node.DOCUMENT_POSITION_FOLLOWING)));
  const keysNames = [...sel.options].map(o => o.textContent.trim()), units = ['drCutOut', 'drRevOut', 'drDlyOut'].map(id => /dB$/.test((($(id) || {}).textContent || '').trim()));
  const cs = () => JSON.parse(S().snapshot()).cs, cs0 = cs(), to = [...sel.options].find(o => o.value !== cs0), d0 = S().undoDepth();
  sel.value = to.value; sel.dispatchEvent(new Event('change', { bubbles: true })); await settle(500);
  const cs1 = cs(), steps = S().undoDepth() - d0, nameLine = $('drTrackName').textContent.trim(), follows = nameLine.indexOf(to.textContent.trim()) === 0;
  await pickLane('melody'); const melNames = menuShown(sel) ? [...sel.options].map(o => o.value) : null;
  await pickLane('voice'); const voiceMenu = menuShown(sel);
  const wantKeys = ['Soft Rhodes', 'E-Piano', 'Pad', 'Nylon'].every(n => keysNames.includes(n));
  return { pass: order && wantKeys && units.every(Boolean) && cs1 === to.value && steps === 1 && follows && !!melNames && melNames.length >= 2 && !voiceMenu,
    how, order, keysNames, units, chordSound: [cs0, cs1], steps, nameLine, melody: melNames, voiceMenu }; }

// ---- S6 task 5: Aura guidance's Apply reaches the whole song; Preview commits nothing ----
// "Apply to every section" (it replaces the song block's "Apply to whole song"): every section the singer has shaped
// takes its own Shape values at once, in one undo step, exactly as applying them one by one would; a section never
// shaped is left as it is; One-step undo puts the whole song back.
export async function n6ApplyWholeSong() { await demoInPanel();
  const pats = () => JSON.parse(S().snapshot()).pat, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  await pickSec(1); slide('drInt', 95); await settle(300); await pickSec(3); slide('drInt', 10); await settle(4500);
  const b = $('drApplyAll'); if (!b) return { pass: false, why: 'no #drApplyAll in the guidance card' };
  const card = $('drGuideBlock'), inCard = !!card && card.contains(b);
  const p0 = pats(), d0 = S().undoDepth(); b.click(); await settle(600); const p1 = pats(), steps = S().undoDepth() - d0;
  const changed = [0, 1, 2].map(i => !same(p0[i], p1[i]));
  $('drUndo').click(); await settle(600); const p2 = pats();
  await pickSec(1); $('drApply').click(); await settle(500); await pickSec(3); $('drApply').click(); await settle(500); const p3 = pats();
  return { pass: inCard && steps === 1 && !changed[0] && changed[1] && changed[2] && same(p2, p0) && same(p3, p1),
    inCard, steps, changed, undoneToStart: same(p2, p0), sameAsOneByOne: same(p3, p1) }; }
// Preview plays the change and commits nothing: the saved state and undo depth are the same during and after it.
export async function n6PreviewNoCommit() { await demoInPanel(); await pickSec(3); slide('drInt', 95); await settle(4500);
  const s0 = S().snapshot(), d0 = S().undoDepth();
  $('drPreview').click(); await settle(1200); const during = S().snapshot();
  $('drPreview').click(); await settle(4800); const s1 = S().snapshot(), d1 = S().undoDepth();
  if ($('play') && $('play').classList.contains('on')) $('play').click(); await settle(200);
  return { pass: during === s0 && s1 === s0 && d1 === d0, savedDuring: during === s0, savedAfter: s1 === s0, undoSteps: d1 - d0 }; }

// ---- S6 task 6: Ask Aura sits in the Aura guidance card from 1400 px (the panel is a column there) ----
// Below 1400 it floats as before (n3AskClearBelow1400 holds it there). At every width it still opens Ask Aura.
export async function n6AskInCard() { await settle(700); const how = await openPanel();
  const b = $('askOpen'), card = $('drGuideBlock'); if (!b || !card) return { pass: false, why: 'no #askOpen or no guidance card', how };
  const wide = innerWidth >= 1400, inCard = card.contains(b); if (wide) b.scrollIntoView({ block: 'nearest' }); await settle(150);
  const r = b.getBoundingClientRect(), c = card.getBoundingClientRect();
  const within = r.width > 0 && r.left >= c.left - 1 && r.right <= c.right + 1 && r.top >= c.top - 1 && r.bottom <= c.bottom + 1;
  const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2), hits = !!h && (h === b || b.contains(h));
  b.click(); await settle(350); const opened = b.getAttribute('aria-expanded') === 'true' && !$('guideSheet').hidden;
  key('Escape', { target: $('guideSheet') }); await settle(300);
  return { pass: opened && (wide ? inCard && within && hits : !inCard), how, wide, inCard, within, hits, opened,
    ask: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], card: [Math.round(c.left), Math.round(c.top), Math.round(c.width), Math.round(c.height)] }; }

// ---- S6 task 7: the whole panel fits ----
// Every card of the panel lies inside the viewport, nothing in it scrolls, and the centre of every control it shows hits
// that control (at 1920x1113 Ask Aura used to cover One-step undo and the Architect row). Measured on a fresh project.
export async function n6Fits() { await settle(900); const how = await openPanel();
  const rail = $('dashRail'); if (!rail || rail.hidden) return { pass: false, why: 'no panel showing', how };
  const cards = [...rail.children].filter(e => getComputedStyle(e).display !== 'none'), vw = innerWidth, vh = innerHeight;
  const off = cards.map(e => { const r = e.getBoundingClientRect(); return { card: e.id || e.className.split(' ').slice(-1)[0], top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; })
    .filter(c => c.top < 0 || c.bottom > vh || c.left < 0 || c.right > vw);
  const scrolls = []; for (let e = rail; e && e !== document.body; e = e.parentElement) { const o = getComputedStyle(e).overflowY;
    if (/(auto|scroll)/.test(o) && e.scrollHeight > e.clientHeight + 1) scrolls.push({ el: e.id || e.className.split(' ')[0], scrollHeight: e.scrollHeight, clientHeight: e.clientHeight }); }
  const ctrls = [...rail.querySelectorAll('button, input, select')].filter(c => !c.closest('[hidden]') && getComputedStyle(c).display !== 'none' && c.getBoundingClientRect().width > 0);
  const covered = ctrls.filter(c => { const r = c.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(h && (h === c || c.contains(h))); })
    .map(c => ({ id: c.id || c.textContent.trim().slice(0, 20), by: (() => { const r = c.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return h ? (h.id || h.className || h.tagName) : 'off screen'; })() }));
  return { pass: !off.length && !scrolls.length && !covered.length, how, vh, cards: cards.length, controls: ctrls.length, off, scrolls, covered }; }
// Song settings fold away in Studio (so the panel fits) and nothing is lost: the button opens them where the panel
// can reach them, the key and the chord sound among them, and closes them again.
export async function n6SettingsOpen() { await settle(700); const how = await openPanel();
  const b = $('drSettings'); if (!b) return { pass: false, why: 'no #drSettings', how };
  const reach = id => { const e = $(id); if (!e) return false; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return getComputedStyle(e).display !== 'none' && r.width > 0 && !!h && (h === e || e.contains(h)); };
  const closed = { key: reach('keyRoot'), sound: reach('chordStyle') };
  b.click(); await settle(300); const open = { expanded: b.getAttribute('aria-expanded'), key: reach('keyRoot'), sound: reach('chordStyle'), mood: reach('prog') };
  b.click(); await settle(300); const again = { expanded: b.getAttribute('aria-expanded'), key: reach('keyRoot') };
  return { pass: !closed.key && !closed.sound && open.expanded === 'true' && open.key && open.sound && open.mood && again.expanded === 'false' && !again.key, how, closed, open, again }; }

// ---- Open items (Philip, 2026-11-03): Preserve does something real ----
// The Melody chip guards every Aura change that reaches the melody: Architect's "Leave more room for vocals" and the
// Transitions that rewrite its tone, reverb or notes. Locked (the default) each leaves the melody's channel and notes as
// they were and still does the rest of its work; unlocked each changes the melody as before.
const MEL_ROW = 5, CHORD_ROW = 4;   // mixer rows in GROUPS order (dashboard-a: chords 4, melody 5)
const MEL_ACTS = [['arch', 'roomForVocals'], ['trans', 'filterclose'], ['trans', 'filteropen'], ['trans', 'reverbtail'], ['trans', 'reverselift'], ['trans', 'octaverise']];
export async function n6MelodyLock() { await demoInPanel();
  const snap = () => JSON.parse(S().snapshot()), lock = $('drLockMelody'), melOf = s => JSON.stringify([s.mx[MEL_ROW], s.mel]);
  if (!lock || lock.getAttribute('aria-pressed') !== 'true') return { pass: false, why: 'no Melody chip, or not locked by default' };
  const s = snap(); let bar = -1;   // a bar whose section before it has melody notes, so octave rise has notes to move
  for (let b = 1; b < s.song.length; b++) if (s.song[b - 1] != null && ((s.mel || [])[s.song[b - 1]] || []).length) { bar = b; break; }
  if (bar < 0) return { pass: false, notRun: true, why: 'no section with melody notes before a bar, so octave rise cannot be told' };
  const run = async () => { const out = {};
    for (const [k, n] of MEL_ACTS) { const s0 = snap(); if (k === 'arch') S().runArchitect(n); else S().applyTransition(n, bar); await settle(250);
      const s1 = snap(); out[n] = { melody: melOf(s0) !== melOf(s1), chords: JSON.stringify(s0.mx[CHORD_ROW]) !== JSON.stringify(s1.mx[CHORD_ROW]) };
      if (JSON.stringify(s0) !== JSON.stringify(s1)) await press('z'); }
    return out; };
  const locked = await run(); lock.click(); await settle(200); const openState = lock.getAttribute('aria-pressed');
  const open = await run(); lock.click(); await settle(200);
  const kept = Object.values(locked).every(r => !r.melody), changed = Object.values(open).every(r => r.melody);
  const restStill = locked.roomForVocals.chords && locked.filterclose.chords && locked.filteropen.chords && locked.reverbtail.chords;
  return { pass: kept && changed && restStill && openState === 'false', bar, locked, open, openState }; }
// Voice is a fixed badge, not a toggle: no Aura change reaches the voice, so a switch for it would do nothing.
export async function n6VoiceBadge() { await settle(700); const how = await openPanel();
  const v = $('drLockVoice'); if (!v) return { pass: false, why: 'no Voice badge', how };
  const control = v.tagName === 'BUTTON' || v.tagName === 'INPUT' || v.hasAttribute('aria-pressed') || v.tabIndex >= 0;
  const said = ((v.getAttribute('aria-label') || '') + ' ' + (v.getAttribute('title') || '')).toLowerCase();
  return { pass: !control && /never changes your voice/.test(said) && !!v.closest('.dr-preserve') && /voice/i.test(v.textContent), how, tag: v.tagName, control, said }; }

// ---- Open items (Philip, 2026-11-03): the project-file schema the code names exists, and the files this build writes
// match it. Every docs/ path rc/app.js names must be there; a fresh project, one with a section's own Warmth (schema 5)
// and one with a vocal take (schema 4 or more) must validate; and four broken files must be refused, or the schema
// would pass anything.
const fromRoot = p => new URL('../' + p, import.meta.url).href;
export async function n6SchemaValid() { await settle(600);
  const app = await (await fetch(fromRoot('rc/app.js'), { cache: 'no-store' })).text();
  const named = [...new Set(app.match(/docs\/[A-Za-z_.-]+\.(?:md|json)/g) || [])], found = {};
  for (const p of named) found[p] = (await fetch(fromRoot(p), { cache: 'no-store' })).status;
  const sres = await fetch(fromRoot('docs/aura-project.schema.json'), { cache: 'no-store' });
  if (sres.status !== 200) return { pass: false, why: 'docs/aura-project.schema.json not there (' + sres.status + ')', named, found };
  const schema = await sres.json(); await import('./schema-validate.js');
  const check = f => window.AuraSchema.validate(schema, JSON.parse(JSON.stringify(f))), files = {};
  files.fresh = S().buildFile('QA schema fresh', true);
  await demoInPanel(); await pickSec(3); slide('drWarm', 85); await settle(500); files.warmth = S().buildFile('QA schema warmth', true);
  const ac = new OfflineAudioContext(1, 22050, 22050), buf = ac.createBuffer(1, 22050, 22050), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = 0.2 * Math.sin(2 * Math.PI * 220 * i / 22050);
  S().takeInstall(buf, 0); await settle(400); files.take = S().buildFile('QA schema take', true);
  const errors = Object.fromEntries(Object.entries(files).map(([k, f]) => [k, check(f)]));
  // 7 is this build's own since Sample a song. (From rc.17 on a comment here had swallowed audioInside; it is back.)
  const BAD = { tooNew: f => { f.schemaVersion = 8; }, audioInside: f => { f.mediaPersistence.importedAudioEmbedded = true; },
    warmthOut: f => { f.project.energy.w['2'] = 150; }, fiveSections: f => { f.project.patterns.pop(); } };
  const refused = Object.fromEntries(Object.entries(BAD).map(([k, fn]) => { const f = JSON.parse(JSON.stringify(files.warmth)); fn(f); return [k, check(f).length > 0]; }));
  const versions = { fresh: files.fresh.schemaVersion, warmth: files.warmth.schemaVersion, take: files.take.schemaVersion };
  const takes = files.take.media && files.take.media.vocalTakes ? files.take.media.vocalTakes.length : 0;
  return { pass: named.length >= 2 && named.every(p => found[p] === 200) && Object.values(errors).every(e => !e.length) && Object.values(refused).every(Boolean)
      && versions.warmth === 5 && versions.take >= 4 && takes > 0,
    named, found, versions, takes, errors: Object.fromEntries(Object.entries(errors).map(([k, e]) => [k, e.slice(0, 6)])), refused }; }

// ---- Open items (Philip, 2026-11-03): the phone's core path works without the right panel ----
// A WAV made in the page: mono 44.1 kHz, kicks at 100 BPM under an A minor triad, so tempo and key have something to find.
function qaSongWav(sec = 8) { const sr = 44100, n = sr * sec, pcm = new Int16Array(n), beat = 60 / 100;
  for (let i = 0; i < n; i++) { const t = i / sr, b = t % beat, kick = b < 0.12 ? Math.sin(2 * Math.PI * (55 + 90 * Math.exp(-b * 40)) * b) * Math.exp(-b * 25) : 0;
    const pad = 0.12 * (Math.sin(2 * Math.PI * 220 * t) + Math.sin(2 * Math.PI * 261.63 * t) + Math.sin(2 * Math.PI * 329.63 * t)); pcm[i] = Math.max(-1, Math.min(1, 0.6 * kick + pad)) * 32767; }
  const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), w = (o, s) => [...s].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  new Int16Array(buf, 44).set(pcm); return new File([buf], 'qa-song.wav', { type: 'audio/wav' }); }
// Pressed as a person would: only controls on screen (scrolled into view, centre hit), each step's result read from the app.
const onScreen = e => { if (!e) return false; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
  if (cs.display === 'none' || cs.visibility === 'hidden' || !r.width || !r.height || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false;
  const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && (h === e || e.contains(h)); };
const byText = (sel, re) => [...document.querySelectorAll(sel)].find(b => re.test(b.textContent.trim()) && onScreen(b));
export async function n6PhoneCorePath() { await settle(900);
  const errs = [], onErr = e => errs.push(String(e.message || (e.reason && e.reason.message) || e.reason || e)); addEventListener('error', onErr); addEventListener('unhandledrejection', onErr);
  const steps = {}, done = r => { removeEventListener('error', onErr); removeEventListener('unhandledrejection', onErr); return r; };
  // 1. import: More, Start something new..., then the Welcome's "Use a song I have" (the Sounds column's Import a song
  //    is in a drawer the phone never shows); the picker it opens gets the song
  const pickInput = { el: null }, IC = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () { if (this.type === 'file') { pickInput.el = this; return; } return IC.call(this); };
  try { if (!onScreen($('mMore'))) return done({ pass: false, why: 'More is not on screen', steps }); $('mMore').click(); await settle(400);
    const fresh = byText('button', /^Start something new/); steps.startNew = !!fresh; if (!fresh) return done({ pass: false, why: 'no Start something new in More', steps });
    fresh.click(); await settle(600); const useSong = byText('#welcome button', /^Use a song I have/); steps.importOnScreen = !!useSong;
    if (!useSong) return done({ pass: false, why: 'no "Use a song I have" on screen after Start something new', steps });
    useSong.click(); await settle(400); } finally { HTMLInputElement.prototype.click = IC; }
  steps.pickerOpened = !!pickInput.el && /audio/.test(pickInput.el.accept); if (!steps.pickerOpened) return done({ pass: false, why: '"Use a song I have" opened no audio picker', steps });
  const dt = new DataTransfer(); dt.items.add(qaSongWav(8)); pickInput.el.files = dt.files; pickInput.el.dispatchEvent(new Event('change', { bubbles: true }));
  for (let k = 0; k < 60 && ($('rebuild').hidden || !$('rebuildRows').children.length); k++) await settle(500);
  steps.rebuildShown = !$('rebuild').hidden && $('rebuildRows').children.length > 0; if (!steps.rebuildShown) return done({ pass: false, why: 'the rebuild card never appeared', steps });
  // 2. rebuild: take the detected tempo, then Apply the key and chords: one undo step that changes the song
  const tempo = byText('#rebuild button', /^Use detected tempo/); steps.tempo = !!tempo; if (tempo) { tempo.click(); await settle(600); }
  const apply = byText('#rebuildRows button', /^Apply the key and chords/); steps.applyOnScreen = !!apply; if (!apply) return done({ pass: false, why: 'Apply the key and chords not on screen', steps });
  const s0 = JSON.parse(S().snapshot()), d0 = S().undoDepth(); apply.click(); await settle(800); const s1 = JSON.parse(S().snapshot());
  steps.applySteps = S().undoDepth() - d0; steps.songChanged = JSON.stringify([s0.k, s0.m, s0.pat]) !== JSON.stringify([s1.k, s1.m, s1.pat]);
  // 3. play, then stop
  if (window.__auraCloseSheet) window.__auraCloseSheet(); key('Escape'); await settle(300);
  steps.playOnScreen = onScreen($('play')); $('play').click(); await settle(1500); steps.playing = $('play').classList.contains('on') || $('play').getAttribute('aria-pressed') === 'true';
  $('play').click(); await settle(600); steps.stopped = !($('play').classList.contains('on') || $('play').getAttribute('aria-pressed') === 'true');
  // 4. export: the bottom bar's Export makes a WAV (caught where the app hands it to the browser to save)
  const blobs = [], CU = URL.createObjectURL; URL.createObjectURL = function (b) { if (b instanceof Blob) blobs.push(b); return CU.call(URL, b); };
  try { steps.exportOnScreen = onScreen($('navExport')); $('navExport').click();
    for (let k = 0; k < 120 && !blobs.some(b => /wav/.test(b.type) || b.size > 1000); k++) await settle(500); } finally { URL.createObjectURL = CU; }
  const wav = blobs.find(b => b.size > 1000); let riff = null; if (wav) { const h = new Uint8Array(await wav.slice(0, 12).arrayBuffer()); riff = String.fromCharCode(...h.slice(0, 4)) + '/' + String.fromCharCode(...h.slice(8, 12)); }
  steps.exportBytes = wav ? wav.size : 0; steps.riff = riff; steps.pageErrors = errs.slice(0, 5);
  return done({ pass: steps.applySteps === 1 && steps.songChanged && steps.playOnScreen && steps.playing && steps.stopped && steps.exportOnScreen && riff === 'RIFF/WAVE' && !errs.length, steps }); }

// ---- Core path (Philip, 2026-11-03): an export never cuts audio ----
// Read from the very buffer the export writes (S().renderExport()). RMS over a stretch of seconds, all channels.
const rmsAt = (b, t0, t1) => { let s = 0, n = 0; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c), i1 = Math.min(d.length, Math.floor(t1 * b.sampleRate));
  for (let i = Math.max(0, Math.floor(t0 * b.sampleRate)); i < i1; i++) { s += d[i] * d[i]; n++; } } return n ? Math.sqrt(s / n) : 0; };
// A vocal take that runs past the song's last bar is in the file to its end, and the file then dies away instead of
// stopping mid-sound.
export async function n6ExportTakeWhole() { await settle(700);
  const sr = 44100, sec = 30, ac = new OfflineAudioContext(1, sr * sec, sr), tb = ac.createBuffer(1, sr * sec, sr), td = tb.getChannelData(0);
  for (let i = 0; i < td.length; i++) td[i] = 0.25 * Math.sin(2 * Math.PI * 330 * i / sr);
  S().takeInstall(tb, 0); await settle(500);
  const b = await S().renderExport(), dur = b.length / b.sampleRate, end = rmsAt(b, sec - 1, sec - 0.2), tail = rmsAt(b, dur - 0.02, dur);
  return { pass: dur >= sec && end > 0.02 && tail < end / 20, seconds: +dur.toFixed(2), takeSeconds: sec, rmsLastSecondOfTake: +end.toFixed(4), rmsLast20ms: +tail.toFixed(5) }; }
// An imported song kept as the track ("Include it in my track") comes out whole, though it is longer than the
// arrangement: import length in, same length out at the detected tempo.
export async function n6ExportImportWhole() { await settle(700);
  const fi = [...document.querySelectorAll('input[type=file]')].find(f => /audio/.test(f.accept)); if (!fi) return { pass: false, why: 'no audio file input' };
  const dt = new DataTransfer(), sec = 30; dt.items.add(qaSongWav(sec)); fi.files = dt.files; fi.dispatchEvent(new Event('change', { bubbles: true }));
  for (let k = 0; k < 60 && ($('rebuild').hidden || !$('rebuildRows').children.length); k++) await settle(500);
  const tempo = [...document.querySelectorAll('#rebuild button')].find(b => /^Use detected tempo/.test(b.textContent.trim())); if (tempo) { tempo.click(); await settle(500); }
  const inc = $('refInclude'); if (!inc) return { pass: false, why: 'no Include it in my track' };
  if (inc.getAttribute('aria-pressed') !== 'true') { inc.click(); await settle(500); }
  const b = await S().renderExport(), dur = b.length / b.sampleRate, last = rmsAt(b, sec - 1.5, sec - 0.5);
  return { pass: inc.getAttribute('aria-pressed') === 'true' && dur >= sec - 0.05 && last > 0.02, included: inc.getAttribute('aria-pressed'), seconds: +dur.toFixed(2), songSeconds: sec, rmsNearSongEnd: +last.toFixed(4) }; }

// ---- Core path (Philip, 2026-11-03): no control does nothing ----
// Every control a person can see in Studio on the demo song (the default view, then each editor tab) is pressed once:
// buttons and tabs clicked, menus moved to another choice, sliders moved, boxes ticked. Each must do something a person
// could notice within 400 ms: a real change to the page (an attribute or text whose VALUE changed, or nodes added or
// removed), a redrawn canvas, another control's value changing, the saved state changing, a sound starting, a file
// picker opening, a file being made, a question asked (confirm; answered No so nothing is lost), a fresh toast message,
// a scroll, or focus moving to something else. Before each press the page must go quiet; anything that changes while
// nothing is pressed (meters, readouts, a play button settling) is treated as noise from then on.
// Not pressed, each with its own check: Record, the exports, Play, Guided/Studio, the project menu's New and Open.
// BEHAVIOUR_ONLY: controls whose whole job is to change what happens NEXT, so a press shows nothing by design; each is
// named with the code that reads it.
const SWEEP_SKIP = /^(recX|export|exportX|navExport|exportAll|drFinish|play)$/;
const SWEEP_SKIP_TEXT = /^(Guided|Studio|New Project|Open Project|Start something new|Recent Projects|Save As)/;
const BEHAVIOUR_ONLY = { scaleLock: 'Stay in key: snaps the notes drawn next (snapScale reads scaleLockEl.checked live)',
  lyricSec: 'which section the words go to: with no words anywhere a switch looks like nothing (n6LyricSection holds it)',
  saSnap: 'how far the next dragged take moves (snapUnit reads dash.snap; n9Snap holds it)' };
export async function n6NoDeadControls() { await demoInPanel();
  const OPTS = { subtree: true, childList: true, attributes: true, characterData: true, attributeOldValue: true, characterDataOldValue: true };
  // A text put back the same (a label repainted on a timer with what it already said) is not a change.
  const sameText = m => [...m.removedNodes, ...m.addedNodes].every(n => n.nodeType === 3) && [...m.removedNodes].map(n => n.data).join('') === [...m.addedNodes].map(n => n.data).join('');
  const real = m => m.type === 'attributes' ? m.oldValue !== m.target.getAttribute(m.attributeName) : m.type === 'characterData' ? m.oldValue !== m.target.data : !sameText(m);
  const inToast = n => !!$('toast') && ($('toast') === n || $('toast').contains(n));
  const noisy = new Set(); { const mo = new MutationObserver(ms => ms.forEach(m => { if (real(m)) noisy.add(m.target); })); mo.observe(document.body, OPTS); await settle(1500); mo.disconnect(); }
  let sounds = 0, pickers = 0, files = 0, asked = 0;
  const SP = AudioScheduledSourceNode.prototype, st = SP.start, IC = HTMLInputElement.prototype.click, CU = URL.createObjectURL, AC = HTMLAnchorElement.prototype.click, CF = window.confirm;
  SP.start = function (...a) { sounds++; return st.apply(this, a); };
  HTMLInputElement.prototype.click = function () { if (this.type === 'file') { pickers++; return; } return IC.call(this); };
  URL.createObjectURL = function (b) { files++; return CU.call(URL, b); }; HTMLAnchorElement.prototype.click = function () { if (this.download) { files++; return; } return AC.call(this); };
  window.confirm = () => { asked++; return false; };
  const isVis = e => { if (!e || !e.isConnected || e.disabled || e.closest('[hidden]')) return false; const cs = getComputedStyle(e), r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
  const name = e => (e.id ? '#' + e.id + ' ' : '') + '"' + (e.getAttribute('aria-label') || e.title || e.textContent || e.value || '').trim().replace(/\s+/g, ' ').slice(0, 30) + '"';
  const values = skip => [...document.querySelectorAll('input, select, textarea')].filter(x => x !== skip && x.type !== 'file').map(x => x.type === 'checkbox' || x.type === 'radio' ? x.checked : x.value).join('\u0001');
  const noisyCanvas = new Set(), canvases = () => [...document.querySelectorAll('canvas')].filter(c => isVis(c) && !noisyCanvas.has(c) && c.width * c.height <= 4e6);
  const pix = cs => cs.map(c => { try { return c.toDataURL(); } catch (e) { return ''; } });
  const CTRL = 'button, select, input[type=range], input[type=checkbox], input[type=radio], [role=tab]';
  const seen = new Set(), dead = [], skipped = [], behaviour = [], pressed = [], why = {};
  const putBack = async changed => { if (changed) await press('z'); key('Escape'); if (window.__auraCloseSheet) window.__auraCloseSheet();
    ['welcome', 'createSheet'].forEach(id => { const d = $(id); if (d && d.classList.contains('on')) { const x = d.querySelector('#wClose, #crClose'); if (x) x.click(); } });
    if ($('guideSheet') && !$('guideSheet').hidden && $('askOpen')) $('askOpen').click(); if ($('play').classList.contains('on')) $('play').click();
    if ($('browser') && $('browser').classList.contains('vibes-full') && $('vibesClose')) $('vibesClose').click(); await settle(150); };
  const quiet = async () => { for (let q = 0; q < 8; q++) { let busy = false, cs = canvases(), c0 = pix(cs);
      const qmo = new MutationObserver(ms => ms.forEach(m => { if (real(m) && !noisy.has(m.target) && !inToast(m.target)) { busy = true; noisy.add(m.target); } })); qmo.observe(document.body, OPTS);
      await settle(250); qmo.disconnect(); pix(cs).forEach((d, k) => { if (d !== c0[k]) { busy = true; noisyCanvas.add(cs[k]); } }); if (!busy) return; } };
  const sweep = async () => { for (const e of [...document.querySelectorAll(CTRL)].filter(isVis)) {
      if (seen.has(e)) continue; seen.add(e); if (!isVis(e)) continue;
      if (SWEEP_SKIP.test(e.id || '') || SWEEP_SKIP_TEXT.test((e.textContent || '').trim())) { skipped.push(name(e)); continue; }
      if (BEHAVIOUR_ONLY[e.id]) { behaviour.push(name(e) + ': ' + BEHAVIOUR_ONLY[e.id]); continue; }
      e.scrollIntoView({ block: 'nearest' }); await settle(150); await quiet();
      // clear the toast, so a press that repeats the message still on screen is seen to answer
      { const T = $('toast'); if (T) { T.textContent = ''; T.classList.remove('show'); } }
      const s0 = S().snapshot(), c0 = sounds + pickers + files + asked, v0 = values(e), cs = canvases(), p0 = pix(cs), f0 = document.activeElement, hits = [];
      let toasted = false, scrolled = false; const onScroll = () => { scrolled = true; }; document.addEventListener('scroll', onScroll, true);
      const mo = new MutationObserver(ms => ms.forEach(m => { if (!real(m)) return; if (inToast(m.target)) { if (m.type !== 'attributes') toasted = true; } else if (!noisy.has(m.target)) hits.push(m.target); })); mo.observe(document.body, OPTS);
      if (e.tagName === 'SELECT') { if (e.options.length < 2) { mo.disconnect(); document.removeEventListener('scroll', onScroll, true); continue; } e.selectedIndex = (e.selectedIndex + 1) % e.options.length; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }
      else if (e.type === 'range') { const lo = +e.min || 0, hi = +(e.max || 100), v = +e.value; e.value = String(Math.abs(v - lo) > Math.abs(hi - v) ? lo + (hi - lo) * 0.25 : lo + (hi - lo) * 0.75); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }
      else e.click();
      await settle(400); mo.disconnect(); document.removeEventListener('scroll', onScroll, true);
      const changed = S().snapshot() !== s0, other = values(e) !== v0, drawn = pix(cs).some((d, k) => d !== p0[k]);
      const focusMoved = document.activeElement !== f0 && document.activeElement !== e && document.activeElement !== document.body, ev = sounds + pickers + files + asked > c0;
      pressed.push(name(e)); const sig = [hits.length ? 'dom:' + ((hits[0].id || hits[0].className || hits[0].nodeName) + '').slice(0, 24) : '', drawn ? 'canvas' : '', other ? 'values' : '',
        changed ? 'state' : '', ev ? 'sound/picker/file/asked' : '', toasted ? 'toast' : '', scrolled ? 'scroll' : '', focusMoved ? 'focus' : ''].filter(Boolean).join(' ');
      why[name(e)] = sig; if (!sig) dead.push(name(e));
      await putBack(changed); } };
  try { await sweep();
    for (const t of [...document.querySelectorAll('#studioETabs .etab')]) { if (!isVis(t)) continue; t.click(); await settle(500); await sweep(); }
  } finally { SP.start = st; HTMLInputElement.prototype.click = IC; URL.createObjectURL = CU; HTMLAnchorElement.prototype.click = AC; window.confirm = CF; }
  return { pass: dead.length === 0 && pressed.length > 40, pressed: pressed.length, dead, behaviourOnly: behaviour, notPressed: skipped, why }; }
// "Start with a vibe" (the Sounds column) brings the vibe tiles to the singer: the selected vibe is focused AND on screen.
// It used to scroll the column 352 px and focus a tile still below the fold, so nothing visible happened (found by the sweep).
export async function n6StartWithVibe() { await demoInPanel();
  // The singer's way there: where Sounds is a rail (1120-1399 px, S8) its icon opens the panel; the column scrolls as one, so
  // "Start with a vibe" (below the presets) is scrolled to.
  if ($('railSounds') && onScreenEl($('railSounds')) && !onScreenEl($('sndSearch'))) { $('railSounds').click(); await settle(600); }
  const b = $('pathVibe'); if (!b || !b.getBoundingClientRect().width) return { pass: false, why: 'no Start with a vibe on screen' };
  b.scrollIntoView({ block: 'center' }); await settle(300); if (!onScreenEl(b)) return { pass: false, why: 'Start with a vibe could not be scrolled to' };
  b.click(); await settle(700); const a = document.activeElement, g = $('vgrid'), r = a ? a.getBoundingClientRect() : null;
  const onScreen = !!r && r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
  const h = r ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
  // and the way back: the column's close brings Sounds back (the search box on screen again); so does Escape
  const sndHidden = !onScreenEl($('sndSearch')), x = $('vibesClose'), xOn = onScreenEl(x); if (xOn) { x.click(); await settle(400); }
  const backByX = onScreenEl($('sndSearch')); b.scrollIntoView({ block: 'center' }); await settle(300); b.click(); await settle(500); key('Escape', { target: document.activeElement }); await settle(400); const backByEsc = onScreenEl($('sndSearch'));
  return { pass: !!a && g.contains(a) && onScreen && !!h && (h === a || a.contains(h)) && sndHidden && xOn && backByX && backByEsc,
    focused: a ? (a.textContent || '').trim().slice(0, 30) : null, inGrid: !!a && g.contains(a), onScreen, top: r ? Math.round(r.top) : null, vh: innerHeight, sndHidden, closeOnScreen: xOn, backByX, backByEsc }; }
const onScreenEl = e => { if (!e || e.closest('[hidden]')) return false; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false; const r = e.getBoundingClientRect();
  if (!r.width || !r.height || r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) return false; const q = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!q && (q === e || e.contains(q)); };
// "Clear melody" on a section with no melody says so (found by the sweep: it returned silently). The singer's way there:
// clear a section's melody (answering Yes), then press Clear melody again.
export async function n6ClearMelodyEmpty() { await demoInPanel(); await pickSec(1);
  const t = [...document.querySelectorAll('#studioETabs .etab')].find(x => /piano/i.test(x.textContent)); if (t) { t.click(); await settle(400); }
  const b = $('melClear'); if (!b) return { pass: false, why: 'no Clear melody' };
  const CF = window.confirm; let asked = 0; window.confirm = () => { asked++; return true; };
  try { b.click(); await settle(300); } finally { window.confirm = CF; }
  const s = JSON.parse(S().snapshot()), cleared = !((s.mel || [])[s.cp] || []).length; if (!cleared) return { pass: false, why: 'the first Clear melody did not clear the section', asked };
  const before = $('toast').textContent; let asked2 = 0; window.confirm = () => { asked2++; return false; };
  try { b.click(); await settle(300); } finally { window.confirm = CF; }
  const said = $('toast').textContent, shown = $('toast').classList.contains('show');
  return { pass: cleared && asked === 1 && asked2 === 0 && shown && said !== before && /no melody|nothing to clear/i.test(said), cleared, askedFirst: asked, askedAgain: asked2, said, shown }; }

// ---- Core path at the desk (Philip, 2026-11-03): your song in, Aura matched to it, your voice on it, one file out ----
// Pressed as a person would at 1440, only controls on screen: Import audio (the Sounds column), the picker gets a 30 s
// song made in the page, Use detected tempo, Apply the key and chords, Include it in my track, then a vocal take (put
// in through the app's own take path; a real microphone is the singer's test, and e12RealRecord covers recording with
// Chromium's test microphone), then the top bar's ⋯, Export WAV. The WAV must hold the whole song and the voice, and end cleanly.
export async function n6DeskCorePath() { await settle(900); const steps = {};
  const errs = [], onErr = e => errs.push(String(e.message || (e.reason && e.reason.message) || e.reason || e)); addEventListener('error', onErr); addEventListener('unhandledrejection', onErr);
  const done = r => { removeEventListener('error', onErr); removeEventListener('unhandledrejection', onErr); return r; };
  const pick = { el: null }, IC = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type === 'file') { pick.el = this; return; } return IC.call(this); };
  try { steps.importOnScreen = onScreen($('dashImport')); if (!steps.importOnScreen) return done({ pass: false, why: 'Import audio not on screen', steps }); $('dashImport').click(); await settle(300); }
  finally { HTMLInputElement.prototype.click = IC; }
  if (!pick.el) return done({ pass: false, why: 'Import audio opened no picker', steps });
  const sec = 30, dt = new DataTransfer(); dt.items.add(qaSongWav(sec)); pick.el.files = dt.files; pick.el.dispatchEvent(new Event('change', { bubbles: true }));
  for (let k = 0; k < 60 && ($('rebuild').hidden || !$('rebuildRows').children.length); k++) await settle(500);
  steps.rebuildShown = !$('rebuild').hidden && $('rebuildRows').children.length > 0; if (!steps.rebuildShown) return done({ pass: false, why: 'no rebuild card', steps });
  const tempo = byText('#rebuild button', /^Use detected tempo/); steps.tempo = !!tempo; if (tempo) { tempo.click(); await settle(500); }
  const apply = byText('#rebuildRows button', /^Apply the key and chords/); steps.applyOnScreen = !!apply; if (!apply) return done({ pass: false, why: 'Apply the key and chords not on screen', steps });
  const d0 = S().undoDepth(); apply.click(); await settle(700); steps.applySteps = S().undoDepth() - d0;
  steps.includeOnScreen = onScreen($('refInclude')); if (!steps.includeOnScreen) return done({ pass: false, why: 'Include it in my track not on screen', steps });
  $('refInclude').click(); await settle(500); steps.included = $('refInclude').getAttribute('aria-pressed') === 'true';
  const sr = 44100, vs = 8, ac = new OfflineAudioContext(1, sr * vs, sr), vb = ac.createBuffer(1, sr * vs, sr), vd = vb.getChannelData(0);
  for (let i = 0; i < vd.length; i++) vd[i] = 0.3 * Math.sin(2 * Math.PI * 523.25 * i / sr) * Math.min(1, i / 2000, (vd.length - i) / 2000);
  S().takeInstall(vb, 0); await settle(500); steps.take = S().takeClips().length > 0;
  const blobs = [], CU = URL.createObjectURL, AC = HTMLAnchorElement.prototype.click; let fileName = null;
  URL.createObjectURL = function (b) { if (b instanceof Blob) blobs.push(b); return CU.call(URL, b); }; HTMLAnchorElement.prototype.click = function () { if (this.download) { fileName = this.download; return; } return AC.call(this); };
  // the top bar's primary Export at the desk (S7, 13.9.0-rc.5; before it, ⋯ then Export WAV)
  try { const ex = $('exportX'); steps.exportOnScreen = onScreen(ex); if (!steps.exportOnScreen) return done({ pass: false, why: 'the top bar Export is not on screen', steps }); ex.click();
    for (let k = 0; k < 120 && !blobs.some(b => b.size > 1000); k++) await settle(500); } finally { URL.createObjectURL = CU; HTMLAnchorElement.prototype.click = AC; }
  const wav = blobs.find(b => b.size > 1000); if (!wav) return done({ pass: false, why: 'Export made no file', steps });
  const buf = await new OfflineAudioContext(2, 44100, 44100).decodeAudioData(await wav.arrayBuffer()), dur = buf.duration;
  steps.file = fileName; steps.seconds = +dur.toFixed(2); steps.rmsSongEnd = +rmsAt(buf, sec - 1.5, sec - 0.5).toFixed(4); steps.rmsVoice = +rmsAt(buf, 2, 6).toFixed(4); steps.rmsLast20ms = +rmsAt(buf, dur - 0.02, dur).toFixed(5); steps.pageErrors = errs.slice(0, 5);
  return done({ pass: steps.applySteps === 1 && steps.included && steps.take && dur >= sec - 0.05 && steps.rmsSongEnd > 0.02 && steps.rmsVoice > 0.05 && /vocals/.test(fileName || '') && !errs.length, steps }); }
// The lyrics section menu decides where the words go. With no words anywhere a switch looks like nothing, so the sweep
// lists it as behaviour-only; this holds the behaviour: words typed for one section stay with it, the menu brings
// each section's own words back, and the saved state carries both.
export async function n6LyricSection() { await demoInPanel();
  const t = [...document.querySelectorAll('#studioETabs .etab')].find(x => /lyric/i.test(x.textContent)); if (t) { t.click(); await settle(400); }
  const sel = $('lyricSec'), box = $('lyricText'); if (!sel || !box) return { pass: false, why: 'no lyrics section menu or text box' };
  const to = async v => { sel.value = String(v); sel.dispatchEvent(new Event('change', { bubbles: true })); await settle(200); };
  const type = async w => { box.value = w; box.dispatchEvent(new Event('input', { bubbles: true })); await settle(600); };
  await to(1); await type('QA words for two'); await to(2); const emptyThere = box.value; await type('QA words for three'); await to(1); const backOne = box.value;
  const ly = JSON.parse(S().snapshot()).ly || {}, t1 = (ly.t || {})['1'], t2 = (ly.t || {})['2'];
  return { pass: emptyThere === '' && backOne === 'QA words for two' && t1 === 'QA words for two' && t2 === 'QA words for three', emptyThere, backOne, saved: { 1: t1, 2: t2 } }; }
// The Your song tab (core path, 2026-11-03): hidden with no song imported; after an import it is selected and holds the
// song's card and the reconstruction; after the Mixer it brings both back.
export async function n6YourSongTab() { await settle(900); const tab = $('etabRef'); if (!tab) return { pass: false, why: 'no Your song tab' };
  const before = onScreenEl(tab);
  const pk = { el: null }, IC = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type === 'file') { pk.el = this; return; } return IC.call(this); };
  try { $('dashImport').click(); await settle(300); } finally { HTMLInputElement.prototype.click = IC; }
  const dt = new DataTransfer(); dt.items.add(qaSongWav(10)); pk.el.files = dt.files; pk.el.dispatchEvent(new Event('change', { bubbles: true }));
  for (let k = 0; k < 60 && ($('rebuild').hidden || !$('rebuildRows').children.length); k++) await settle(500);
  const host = $('studioEdHost'), held = () => host.contains($('rebuild')) && host.contains($('refCard'));
  const after = { shown: onScreenEl(tab), selected: tab.getAttribute('aria-selected') === 'true', held: held() };
  document.querySelector('#studioETabs .etab[data-ed="mix"]').click(); await settle(400); const gone = !held();
  tab.click(); await settle(400); const back = held() && tab.getAttribute('aria-selected') === 'true';
  return { pass: !before && after.shown && after.selected && after.held && gone && back, hiddenBefore: !before, after, leftForMixer: gone, back }; }
// Perform's "Next version" with one version, and its Pads with no sound made, say why and where to go, instead of a
// press that does nothing (found by the sweep, 2026-11-03).
export async function n6PerformSaysWhy() { await demoInPanel();
  const t = [...document.querySelectorAll('#studioETabs .etab')].find(x => /perform/i.test(x.textContent)); if (t) { t.click(); await settle(400); }
  const said = async sel => { const b = document.querySelector(sel); if (!b) return 'no control'; const before = $('toast').textContent; $('toast').textContent = ''; b.click(); await settle(300);
    return $('toast').classList.contains('show') && $('toast').textContent ? $('toast').textContent : '(nothing)'; };
  const versions = JSON.parse(S().snapshot()).var, pads = document.querySelectorAll('.sndpad').length;
  const nv = await said('.perfbtn[data-act="nextVersion"]'), p1 = await said('.perfbtn[data-act="slice1"]');
  return { pass: /version/i.test(nv) && /Add as variation/.test(nv) && /Make a sound/.test(p1), versionsBefore: versions && versions.items ? versions.items.length : 0, padsMade: pads, nextVersionSaid: nv, pad1Said: p1 }; }

// ---- Your song, as it is (Philip, 2026-11-03: "Fix all three, then ship") ----
// A mastered-like STEREO test song (different left and right, peaks at -1 dBFS) comes in through Import audio and the
// singer presses only "Include it in my track". Then: the project takes the song's own tempo (no tape-speed change), and
// with Aura's own channels at zero the export is the song as it was, each side: correlation above 0.999, level within
// 0.1 dB, and it cancels against the original by 40 dB or more. Aura's master processing, the channel's high-pass,
// EQ, pan and sends no longer touch it.
function masteredStereo(sec = 12) { const sr = 44100, n = sr * sec, L = new Float32Array(n), R = new Float32Array(n), beat = 0.6; let s1 = 7, s2 = 11;
  const r1 = () => { s1 = (s1 * 16807) % 2147483647; return s1 / 2147483647 * 2 - 1; }, r2 = () => { s2 = (s2 * 48271) % 2147483647; return s2 / 2147483647 * 2 - 1; };
  let a0 = 0, a1 = 0, c0 = 0, c1 = 0;
  for (let i = 0; i < n; i++) { const t = i / sr, bt = t % beat, kick = bt < 0.15 ? Math.sin(2 * Math.PI * (50 + 80 * Math.exp(-bt * 30)) * bt) * Math.exp(-bt * 18) : 0;
    const w1 = r1(), w2 = r2(); a0 = 0.99 * a0 + 0.1 * w1; a1 = 0.6 * a1 + w1; c0 = 0.99 * c0 + 0.1 * w2; c1 = 0.6 * c1 + w2; const bass = 0.25 * Math.sin(2 * Math.PI * 55 * t);
    L[i] = 0.3 * (a0 + 0.2 * a1) + bass + 0.5 * kick + 0.05 * Math.sin(2 * Math.PI * 9000 * t); R[i] = 0.3 * (c0 + 0.2 * c1) + bass + 0.5 * kick + 0.05 * Math.sin(2 * Math.PI * 6000 * t); }
  let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); for (let i = 0; i < n; i++) { L[i] *= 0.89 / pk; R[i] *= 0.89 / pk; }
  const buf = new ArrayBuffer(44 + n * 4), v = new DataView(buf), w = (o, s) => [...s].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 4, true);
  const pcm = new Int16Array(buf, 44); for (let i = 0; i < n; i++) { pcm[2 * i] = Math.round(L[i] * 32767); pcm[2 * i + 1] = Math.round(R[i] * 32767); }
  const back = c => Float32Array.from({ length: n }, (_, i) => pcm[2 * i + c] / 32767);
  return { file: new File([buf], 'qa-master-stereo.wav', { type: 'audio/wav' }), L: back(0), R: back(1) }; }
const corrOf = (x, y) => { let n = 0, a = 0, b = 0; for (let i = 0; i < x.length; i++) { n += x[i] * y[i]; a += x[i] * x[i]; b += y[i] * y[i]; } return n / Math.sqrt(a * b); };
export async function n6ImportAsItIs() { await settle(900); const { file, L, R } = masteredStereo(12);
  const pk = { el: null }, IC = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type === 'file') { pk.el = this; return; } return IC.call(this); };
  try { $('dashImport').click(); await settle(300); } finally { HTMLInputElement.prototype.click = IC; }
  const dt = new DataTransfer(); dt.items.add(file); pk.el.files = dt.files; pk.el.dispatchEvent(new Event('change', { bubbles: true }));
  for (let k = 0; k < 60 && ($('rebuild').hidden || !$('rebuildRows').children.length); k++) await settle(500);
  const detected = +(($('smpBpm') || {}).value || 0), bpm0 = +$('bpm').value;
  $('refInclude').click(); await settle(500); const bpm1 = +$('bpm').value;
  ['kick', 'snare', 'hats', 'bass', 'chords', 'melody', 'vocals'].forEach(id => { const c = document.querySelector('.strip[data-g="' + id + '"] .ctl[data-k="vol"]'); if (c && c.__ctl) c.__ctl.set(0, true); }); await settle(400);
  const out = await S().renderExport(), oL = out.getChannelData(0), oR = out.numberOfChannels > 1 ? out.getChannelData(1) : oL;
  let lag = 0, bv = -Infinity; for (let d = 0; d <= 6000; d++) { let s = 0; for (let i = 0; i < 44100; i += 3) s += L[i] * (oL[i + d] || 0); if (s > bv) { bv = s; lag = d; } }
  const n = Math.min(L.length, oL.length - lag) - 100, side = (x, o) => { const a = x.subarray(0, n), b = o.subarray(lag, lag + n);
    let sab = 0, saa = 0; for (let i = 0; i < n; i++) { sab += a[i] * b[i]; saa += a[i] * a[i]; } let r = 0, bb = 0; for (let i = 0; i < n; i++) { const e = b[i] - a[i]; r += e * e; bb += b[i] * b[i]; }
    return { corr: +corrOf(a, b).toFixed(5), levelDb: +(10 * Math.log10(bb / saa)).toFixed(2), nullDb: +(10 * Math.log10(r / saa)).toFixed(1) }; };
  const l = side(L, oL), r = side(R, oR), good = s => s.corr > 0.999 && Math.abs(s.levelDb) < 0.1 && s.nullDb <= -40;
  // the tempo control holds whole BPM, so the project takes the nearest one (the song itself plays at its own speed)
  const want = Math.max(60, Math.min(160, Math.round(detected)));
  // and the song's card says what happens: it keeps its own speed in your track too (it said it followed the tempo)
  const hint = (([...document.querySelectorAll('#refCard .refhint')].find(x => /speed/i.test(x.textContent)) || {}).textContent || '').trim(), hintTrue = /in your track too/i.test(hint) && !/Inside your track it follows your project tempo/i.test(hint);
  return { pass: !!detected && bpm1 === want && good(l) && good(r) && hintTrue, cardSays: hint, detected, tempoWanted: want, tempoBefore: bpm0, tempoAfterInclude: bpm1, lagSamples: lag, left: l, right: r }; }
// rc.18 (2026-12-15): an imported song is read at its own rate, never the device's. An iPhone and AirPods run at 48 kHz,
// a Mac's speakers at 44.1 kHz, and a song read at the device's rate is resampled twice before it is exported. The file
// is made at whichever of the two rates the page is NOT running at, so the check means the same on every device.
const otherRate = () => (window.__auraRebuild.audioContext().sampleRate === 44100 ? 48000 : 44100);
const kHzOf = sr => (sr % 1000 ? (sr / 1000).toFixed(1) : String(sr / 1000)) + ' kHz';
async function importOwnRate(file, sr) { const P = window.__auraMediaProbe; P.reset(); await P.load(file); const got = P.read();
  const meta = (($('refMeta') || {}).textContent || '').trim(), device = window.__auraRebuild.audioContext().sampleRate;
  return { pass: got.decoded && got.rate === sr && meta.includes(kHzOf(sr)), deviceRate: device, fileRate: sr, bufferRate: got.rate, cardSays: meta, reason: got.reason }; }
function mp3Of(L, R, sr) { const enc = new lamejs.Mp3Encoder(2, sr, 192), out = [], B = 1152;
  const toI = a => Int16Array.from(a, x => Math.max(-32768, Math.min(32767, Math.round(x * 32767)))), l = toI(L), r = toI(R);
  for (let i = 0; i < l.length; i += B) { const o = enc.encodeBuffer(l.subarray(i, i + B), r.subarray(i, i + B)); if (o.length) out.push(new Uint8Array(o)); }
  const f = enc.flush(); if (f.length) out.push(new Uint8Array(f)); return new Blob(out, { type: 'audio/mpeg' }); }
export async function n6OwnRateMp3() { await settle(900); if (typeof lamejs === 'undefined') return { pass: false, why: 'no lamejs on the page' };
  const sr = otherRate(), { L, R } = masteredStereo(6);
  return importOwnRate(new File([mp3Of(L, R, sr)], 'qa-own-rate.mp3', { type: 'audio/mpeg' }), sr); }
// Most MP3s open with an ID3 tag, often holding cover art hundreds of KB long. The tag here is 120 KB of what look like
// frame headers for the OTHER rate, so a reader that does not step over the tag reads the wrong rate.
export async function n6OwnRateMp3Tagged() { await settle(900); if (typeof lamejs === 'undefined') return { pass: false, why: 'no lamejs on the page' };
  const sr = otherRate(), wrong = sr === 44100 ? 0x94 : 0x90, { L, R } = masteredStereo(6), size = 120000, tag = new Uint8Array(10 + size);
  tag.set([0x49, 0x44, 0x33, 3, 0, 0, (size >> 21) & 127, (size >> 14) & 127, (size >> 7) & 127, size & 127]);
  for (let i = 10; i + 4 <= tag.length; i += 4) tag.set([0xFF, 0xFB, wrong, 0x00], i);
  return importOwnRate(new File([tag, mp3Of(L, R, sr)], 'qa-own-rate-tagged.mp3', { type: 'audio/mpeg' }), sr); }
// FLAC, built here: STREAMINFO, then frames of uncompressed (VERBATIM) 16-bit stereo, each with its CRC-8 and CRC-16.
function flacOf(L, R, sr) { const n = L.length, B = 4096, out = [], toI = x => Math.max(-32768, Math.min(32767, Math.round(x * 32767)));
  const crc8 = a => { let c = 0; for (const b of a) { c ^= b; for (let k = 0; k < 8; k++) c = c & 0x80 ? ((c << 1) ^ 0x07) & 255 : (c << 1) & 255; } return c; };
  const crc16 = a => { let c = 0; for (const b of a) { c ^= b << 8; for (let k = 0; k < 8; k++) c = c & 0x8000 ? ((c << 1) ^ 0x8005) & 0xFFFF : (c << 1) & 0xFFFF; } return c; };
  const si = new Uint8Array(4 + 34); si.set([0x80, 0, 0, 34]); const d = new DataView(si.buffer, 4);
  d.setUint16(0, B); d.setUint16(2, B); d.setUint8(10, (sr >> 12) & 255); d.setUint8(11, (sr >> 4) & 255);
  d.setUint8(12, ((sr & 15) << 4) | (1 << 1) | 0); d.setUint8(13, (15 << 4) | Math.floor(n / 2 ** 32)); d.setUint32(14, n >>> 0);
  out.push(new Uint8Array([0x66, 0x4C, 0x61, 0x43]), si);
  for (let f = 0, at = 0; at < n; f++, at += B) { const m = Math.min(B, n - at);
    const h = [0xFF, 0xF8, (7 << 4) | (sr === 48000 ? 10 : 9), (1 << 4) | (4 << 1), f, (m - 1) >> 8, (m - 1) & 255]; h.push(crc8(h));
    const fr = new Uint8Array(h.length + 2 * (1 + 2 * m) + 2); fr.set(h); let o = h.length; const v = new DataView(fr.buffer);
    for (const ch of [L, R]) { fr[o++] = 0x02; for (let i = 0; i < m; i++) { v.setInt16(o, toI(ch[at + i])); o += 2; } }
    v.setUint16(o, crc16(fr.subarray(0, o))); out.push(fr); }
  return new Blob(out, { type: 'audio/flac' }); }
export async function n6OwnRateFlac() { await settle(900);
  const sr = otherRate(), { L, R } = masteredStereo(6);
  return importOwnRate(new File([flacOf(L, R, sr)], 'qa-own-rate.flac', { type: 'audio/flac' }), sr); }
// The header reading alone, on bytes built here, for what a test browser cannot decode or Aura cannot write: a reading must
// be the rate the decoder will produce, and a file that is not a song (noise) must give none. A wrong reading costs a resample.
const u8 = (...a) => Uint8Array.from(a.flat()), asc = s => [...s].map(c => c.charCodeAt(0));
const be32 = x => [(x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255], le32 = x => be32(x).reverse(), le16 = x => [x & 255, (x >> 8) & 255];
const box = (t, ...p) => { const body = p.flat(); return [...be32(8 + body.length), ...asc(t), ...body]; };
const cat = (...parts) => { const n = parts.reduce((s, p) => s + p.length, 0), o = new Uint8Array(n); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o.buffer; };
const noiseOf = (seed, n = 65536) => { let s = seed; const u = new Uint8Array(n); for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; u[i] = s & 255; } return u; };
const ext80 = sr => { const e = Math.floor(Math.log2(sr)); return [...be32(16383 + e).slice(2), ...be32(Math.floor(sr * 2 ** (31 - e))), 0, 0, 0, 0]; };
const wavHead = (sr, id = 'RIFF', pre = []) => u8(asc(id), le32(0xFFFFFFFF), asc('WAVE'), pre, asc('fmt '), le32(16), le16(1), le16(2), le32(sr), le32(sr * 4), le16(4), le16(16), asc('data'), le32(0));
const aiff = (sr, kind) => u8(asc('FORM'), be32(4 + 26), asc(kind), asc('COMM'), be32(18), [0, 2], be32(1000), [0, 16], ext80(sr));
const trak = (handler, ts, v1) => box('trak', box('mdia', box('hdlr', [0, 0, 0, 0], [0, 0, 0, 0], asc(handler), new Array(12).fill(0), [0]),
  v1 ? box('mdhd', [1, 0, 0, 0], new Array(16).fill(0), be32(ts), new Array(8).fill(0), [0, 0, 0, 0]) : box('mdhd', [0, 0, 0, 0], new Array(8).fill(0), be32(ts), be32(0), [0, 0, 0, 0])));
const oggPage = packet => u8(asc('OggS'), [0, 2], new Array(8).fill(0), be32(1), be32(0), be32(0), [1, packet.length], [...packet]);   // flat() leaves a Uint8Array whole
const mp3Frames = (b2, k = 3) => { const len = Math.floor(144 * 128000 / (b2 === 0x90 ? 44100 : 48000)), o = new Uint8Array(len * k); for (let i = 0; i < k; i++) o.set([0xFF, 0xFB, b2, 0x00], i * len); return o; };
export async function n6RateReader() { await settle(300); const P = window.__auraMediaProbe;
  const T = {
    'noise (seed 11)': [noiseOf(11).buffer, 0], 'noise (seed 15)': [noiseOf(15).buffer, 0], 'noise (seed 28)': [noiseOf(28).buffer, 0],
    'WAV 48k': [wavHead(48000).buffer, 48000], 'RF64 WAV 44.1k': [wavHead(44100, 'RF64', [...asc('ds64'), ...le32(28), ...new Array(28).fill(0)]).buffer, 44100],
    'AIFF 48k': [aiff(48000, 'AIFF').buffer, 48000], 'AIFC 44.1k': [aiff(44100, 'AIFC').buffer, 44100],
    'FLAC 48k behind an ID3 tag': [cat(u8(asc('ID3'), [3, 0, 0], [0, 0, 0, 20], new Array(20).fill(0)), u8(asc('fLaC'), [0x80, 0, 0, 34], [16, 0, 16, 0], new Array(6).fill(0), [0x0B, 0xB8, 0x02, 0xF0], new Array(20).fill(0))), 48000],
    'M4A 44.1k (moov first)': [cat(u8(box('ftyp', asc('M4A '), be32(0))), u8(box('moov', trak('soun', 44100))), u8(box('mdat', new Array(64).fill(0)))), 44100],
    'MP4 48k (moov last, mdhd v1)': [cat(u8(box('ftyp', asc('isom'), be32(0))), u8(box('mdat', [...noiseOf(3, 4096)])), u8(box('moov', trak('soun', 48000, true)))), 48000],
    'MOV: video track first, sound 48k': [cat(u8(box('ftyp', asc('qt  '), be32(0))), u8(box('moov', trak('vide', 600), trak('soun', 48000)))), 48000],
    'M4A HE-AAC, core 22.05k': [cat(u8(box('ftyp', asc('M4A '), be32(0))), u8(box('moov', trak('soun', 22050)))), 0],
    'Ogg Vorbis 44.1k': [oggPage(u8([1], asc('vorbis'), be32(0), [2], le32(44100), new Array(15).fill(0))).buffer, 44100],
    'Ogg Opus (always 48k)': [oggPage(u8(asc('OpusHead'), [1, 2], le16(312), le32(44100), [0, 0, 0])).buffer, 48000],
    'WebM Opus (always 48k)': [u8([0x1A, 0x45, 0xDF, 0xA3], [...noiseOf(5, 300)].map(x => x & 0x7F), [0x86, 0x86], asc('A_OPUS')).buffer, 48000],
    'MP3 44.1k, three frames after silence': [cat(new Uint8Array(1000), mp3Frames(0x90)), 44100],
    'ADTS AAC (not an MP3)': [cat(...Array.from({ length: 4 }, () => u8([0xFF, 0xF1, 0x50, 0x80, 0x40, 0x1F, 0xFC], new Array(505).fill(0)))), 0],
  };
  const rows = {}; for (const [k, [ab, want]] of Object.entries(T)) { const got = P.rateOf(ab); rows[k] = { want, got, ok: got === want }; }
  return { pass: Object.values(rows).every(r => r.ok), wrong: Object.fromEntries(Object.entries(rows).filter(([, r]) => !r.ok)), rows: Object.keys(rows).length }; }
// M4A (AAC in MP4, as Voice Memos and most stores give it): the one Aura writes itself, which is always 44.1 kHz. So it can
// only show the difference on a page running at another rate: on a 44.1 kHz page it is NOT RUN, and the gate runs it at 48 kHz.
export async function n6OwnRateM4a() { await settle(300);
  if (window.__auraRebuild.audioContext().sampleRate === 44100) return { pass: false, notRun: true, why: 'the page runs at 44.1 kHz, the rate of the AAC Aura writes (the gate runs this at 48 kHz)' };
  const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(500);
  if (!(await clPanel())) return { pass: false, why: 'no format panel' };
  const radio = document.querySelector('#xpPanel input[name="xpFmt"][value="aac"]'); if (!radio || radio.disabled) return { pass: false, why: 'AAC is not offered' };
  await clChoose('aac'); const got = await clCatch(() => $('xpGo').click(), 60000); if (!got) return { pass: false, why: 'no .m4a written' };
  return importOwnRate(new File([got.bytes], 'qa-own-rate.m4a', { type: 'audio/mp4' }), 44100); }
// The song room's Remix plan keeps the song's bass unless the singer ticks the cut (it was ticked by default, so
// "Apply selected moves" cut everything under 140 Hz). Applying the plan as it opens leaves the song's high-pass alone.
export async function n6RemixKeepsBass() { await settle(900);
  const fi = [...document.querySelectorAll('input[type=file]')].find(f => /audio/.test(f.accept)); const dt = new DataTransfer(); dt.items.add(qaSongWav(10)); fi.files = dt.files; fi.dispatchEvent(new Event('change', { bubbles: true }));
  for (let k = 0; k < 60 && !document.querySelector('#smpPlan input[data-m="lowcut"]'); k++) await settle(500);
  const cut = document.querySelector('#smpPlan input[data-m="lowcut"]'); if (!cut) return { pass: false, why: 'no Remix plan with a low cut' };
  const ticked = cut.checked, hp0 = +($('smpHP') || {}).value; const apply = $('smpApply'); if (apply) { apply.click(); await settle(500); }
  const hp1 = +($('smpHP') || {}).value;
  return { pass: !ticked && hp1 === hp0, lowCutTickedByDefault: ticked, highPassBefore: hp0, highPassAfterApply: hp1 }; }

// ---- S7: the top bar (13.9.0-rc.5), as in docs/mockups/studio-dashboard-target.png ----
const TOP = ['emblem', 'projName', 'saveScope', 'undoX', 'redoX', 'stopX', 'play', 'recX', 'tempoBtn', 'keyBtn', 'meterX', 'readout', 'loopX', 'modeSwitch', 'exportX'];
const isOn = b => !!b && (b.getAttribute('aria-pressed') === 'true' || b.classList.contains('on'));
// One row, at most 56 px, every group on screen in the picture's order, Export the filled primary button.
export async function n7Row() { await settle(800);
  const bar = $('xport'), r = bar.getBoundingClientRect(), els = TOP.map(id => [id, $(id)]);
  const missing = els.filter(([, e]) => !onScreenEl(e)).map(([id]) => id);
  const xs = els.filter(([, e]) => e).map(([id, e]) => [id, e.getBoundingClientRect()]);
  const ordered = xs.every((x, i) => i === 0 || x[1].left >= xs[i - 1][1].left - 1);
  const oneRow = xs.every(([, q]) => q.top >= r.top - 1 && q.bottom <= r.bottom + 1) && r.height <= 56.5;
  const bg = $('exportX') ? getComputedStyle($('exportX')).backgroundColor : '', primary = !!bg && !/rgba\(0, 0, 0, 0\)|transparent/.test(bg);
  return { pass: !missing.length && ordered && oneRow && primary, missing, ordered, oneRow, height: Math.round(r.height), order: xs.map(([id]) => id), exportBg: bg }; }
// ■ stops playback and puts the position back at the start.
export async function n7Stop() { await settle(800); const st = $('stopX'); if (!st) return { pass: false, why: 'no Stop' };
  $('play').click(); await settle(1500); const was = isOn($('play')); st.click(); await settle(500);
  return { pass: was && !isOn($('play')) && /^1[.·\s]+1$/.test($('readout').textContent.trim()), playedFirst: was, playingAfter: isOn($('play')), position: $('readout').textContent.trim() }; }
// "N BPM ⌄": shows the tempo; its popover changes it in one undo step; the metronome lives there.
export async function n7Tempo() { await settle(800); const b = $('tempoBtn'); if (!b) return { pass: false, why: 'no tempo button' };
  const says = () => b.textContent.replace(/\s+/g, ' ').trim(), s0 = says(); b.click(); await settle(300);
  const bpm = $('bpm'), shown = onScreenEl(bpm), met = !!$('metX') && onScreenEl($('metX')), d0 = S().undoDepth(), to = +bpm.value === 120 ? 121 : 120;
  bpm.value = String(to); bpm.dispatchEvent(new Event('input', { bubbles: true })); bpm.dispatchEvent(new Event('change', { bubbles: true })); await settle(400);
  return { pass: new RegExp('^' + s0.match(/\d+/)[0] + ' BPM').test(s0) && shown && met && says().startsWith(to + ' BPM') && S().undoDepth() - d0 === 1, before: s0, after: says(), sliderShown: shown, metronomeThere: met }; }
// "Key ⌄": shows root and mode; its popover changes them in one undo step, and the button and Song settings follow.
// (The popover has its own two menus; the real #keyRoot and #keyMode stay in Song settings, so they must agree.)
export async function n7Key() { await settle(800); const b = $('keyBtn'); if (!b) return { pass: false, why: 'no key button' };
  const s0 = b.textContent.replace(/\s+/g, ' ').trim(); b.click(); await settle(300); const kr = $('keyPopRoot'), km = $('keyPopMode');
  const shown = onScreenEl(kr) && onScreenEl(km), d0 = S().undoDepth(), to = String((+$('keyRoot').value + 2) % 12);
  if (!kr) return { pass: false, why: 'no key menu in the popover', before: s0 };
  kr.value = to; kr.dispatchEvent(new Event('change', { bubbles: true })); await settle(500); const s1 = b.textContent.replace(/\s+/g, ' ').trim();
  return { pass: /^[A-G][#b]? (major|minor|dorian|phrygian|harmonic minor)/i.test(s0) && shown && s1 !== s0 && $('keyRoot').value === to && S().undoDepth() - d0 === 1,
    before: s0, after: s1, shown, songSettingsRoot: $('keyRoot').value, want: to, undoSteps: S().undoDepth() - d0 }; }
// 4/4, and bar.beat while playing.
export async function n7MeterPosition() { await settle(800); const m = $('meterX'); $('play').click(); await settle(1800); const pos = $('readout').textContent.trim(); $('play').click(); await settle(300);
  return { pass: !!m && m.textContent.trim() === '4/4' && /^\d+\.\d$/.test(pos), meter: m && m.textContent.trim(), position: pos }; }
// One Loop toggle: on plays the section, off the song.
export async function n7Loop() { await settle(800); const l = $('loopX'); if (!l) return { pass: false, why: 'no Loop toggle' };
  const mode = () => (document.querySelector('#modeSeg button.on') || {}).dataset?.mode; const a0 = isOn(l), m0 = mode();
  l.click(); await settle(300); const a1 = isOn(l), m1 = mode(); l.click(); await settle(300); const a2 = isOn(l), m2 = mode();
  const ok = [[a0, m0], [a1, m1], [a2, m2]].every(([a, m]) => (a ? m === 'pattern' : m === 'song')) && a0 !== a1 && a1 !== a2;
  return { pass: ok, states: [[a0, m0], [a1, m1], [a2, m2]] }; }
// Export, the primary button, makes the WAV in one click.
export async function n7Export() { await settle(800); const x = $('exportX'); if (!x) return { pass: false, why: 'no Export button' };
  const blobs = [], CU = URL.createObjectURL, AC = HTMLAnchorElement.prototype.click; let name = null;
  URL.createObjectURL = function (b) { if (b instanceof Blob) blobs.push(b); return CU.call(URL, b); }; HTMLAnchorElement.prototype.click = function () { if (this.download) { name = this.download; return; } return AC.call(this); };
  try { x.click(); for (let k = 0; k < 120 && !blobs.some(b => b.size > 1000); k++) await settle(500); } finally { URL.createObjectURL = CU; HTMLAnchorElement.prototype.click = AC; }
  const wav = blobs.find(b => b.size > 1000); let riff = null; if (wav) { const h = new Uint8Array(await wav.slice(0, 12).arrayBuffer()); riff = String.fromCharCode(...h.slice(0, 4)) + '/' + String.fromCharCode(...h.slice(8, 12)); }
  return { pass: riff === 'RIFF/WAVE' && /\.wav$/.test(name || ''), file: name, bytes: wav ? wav.size : 0, riff }; }
// The project name: click to rename, Enter keeps it, a reload shows it; ⌄ opens the Project menu.
export async function n7NameSet() { await settle(800); const n = $('projName'); if (!n) return { pass: false, why: 'no name' };
  n.click(); await settle(200); const ed = document.activeElement, editable = !!ed && (ed.tagName === 'INPUT' || ed.isContentEditable);
  if (!editable) return { pass: false, why: 'clicking the name does not open it for renaming', active: ed && (ed.id || ed.tagName) };
  if (ed.tagName === 'INPUT') ed.value = 'QA Evening'; else ed.textContent = 'QA Evening'; ed.dispatchEvent(new Event('input', { bubbles: true }));
  key('Enter', { target: ed }); await settle(400); const shown = $('projName').textContent.replace(/[•\s]+$/, '').trim();
  const chev = $('projMenuBtn'); if (chev) { chev.click(); await settle(300); }
  const items = [...document.querySelectorAll('#projmenu .projmi')].filter(b => onScreenEl(b)).map(b => b.textContent.trim());
  const want = ['New', 'Open', 'Save', 'Save As', 'Recent', 'Help', 'Export MIDI'], has = want.filter(w => items.some(i => i.startsWith(w)));
  key('Escape'); await settle(200);
  return { pass: shown === 'QA Evening' && has.length === want.length, shown, menu: items, missingFromMenu: want.filter(w => !has.includes(w)) }; }
export async function n7NameKept() { await settle(1200); const t = ($('projName') || {}).textContent || ''; return { pass: t.replace(/[•\s]+$/, '').trim() === 'QA Evening', shown: t }; }
// With Loop on, Perform's Section ▶ and ◀ Section move the loop to the next or previous section; at the last one they say
// so. They used to move only the Song position, which Loop never plays: a press that did nothing, found by the sweep once
// the S7 bar's Loop was among the controls it presses. With Loop off they move the Song position, as before.
export async function n7PerformSectionLoop() { await demoInPanel();
  const t = [...document.querySelectorAll('#studioETabs .etab')].find(x => /perform/i.test(x.textContent)); if (t) { t.click(); await settle(400); }
  const loop = $('loopX'), nx = () => document.querySelector('.perfbtn[data-act="nextSection"]'), pv = () => document.querySelector('.perfbtn[data-act="prevSection"]');
  if (!loop || !nx() || !pv()) return { pass: false, why: 'no Loop toggle or no Perform section buttons' };
  if (loop.getAttribute('aria-pressed') !== 'true') { loop.click(); await settle(200); }
  const starts = secStarts(), sec = s => document.querySelector(`#saSecs .sa-sec[data-start="${s}"]`);
  if (starts.length < 3) return { pass: false, why: 'the demo song should have several sections', starts };
  sec(starts[0]).click(); await settle(300); const at0 = cardStart();
  nx().click(); await settle(300); const at1 = cardStart();
  pv().click(); await settle(300); const at2 = cardStart();
  sec(starts[starts.length - 1]).click(); await settle(300);
  $('toast').textContent = ''; $('toast').classList.remove('show'); nx().click(); await settle(300);
  const said = $('toast').classList.contains('show') ? $('toast').textContent : '', atLast = cardStart();
  loop.click(); await settle(200); const r0 = $('readout').textContent; nx().click(); await settle(200); const r1 = $('readout').textContent;
  return { pass: at0 === starts[0] && at1 === starts[1] && at2 === starts[0] && atLast === starts[starts.length - 1] && /last section/i.test(said) && r1 !== r0,
    starts, cardAt: [at0, at1, at2, atLast], atLastSaid: said, songPositionWithLoopOff: [r0, r1] }; }
// The name always belongs to the song stored here: a share link (a different song) opened and left must not leave this
// project's name on the link's song, or the link's "Untitled" on this project.
async function n7Rename(to) { const n = $('projName'); n.click(); await settle(200); const ed = document.activeElement;
  if (!ed || !ed.isContentEditable) return false; ed.textContent = to; key('Enter', { target: ed }); await settle(500); return true; }
const n7Swing = v => { const c = $('swing'); c.value = String(v); c.dispatchEvent(new Event('input', { bubbles: true })); c.dispatchEvent(new Event('change', { bubbles: true })); };
const n7Store = () => { let sw = null; try { const o = JSON.parse(localStorage.getItem('aura-studio-v6') || 'null'); sw = o && (o.swing ?? o.sw ?? null); } catch (e) {}
  return { name: localStorage.getItem('aura-studio-name'), storedSwing: sw }; };
export async function n7NameLinkSetup() { await settle(800); if (!(await n7Rename('Mine'))) return { pass: false, why: 'the name did not open for renaming' };
  n7Swing(30); await settle(400); const link = S().shareData(); n7Swing(20); await settle(5000);
  const st = n7Store(); sessionStorage.setItem('n7nl1', JSON.stringify(st));
  return { pass: $('projName').textContent.replace(/[•\s]+$/, '').trim() === 'Mine' && $('swing').value === '20', store: st, goto: '?link=1#p=' + link }; }
// (The addresses are relative to the page: a root-relative '/rc/' left the site on the live build, where /rc/ is under
// /aura-studio/, and opened GitHub's 404 page instead of the link. Found by the first live run, 13.9.0-rc.5.)
// On arrival (before Aura saves the link's song here, which it does within seconds, unasked: found here, not changed by
// S7) the stored name must still be this project's; after that save it is the link's. Either way it names the stored song.
export async function n7NameLinkOpened() { const early = n7Store(), earlyOk = (early.storedSwing === 20) === (early.name === 'Mine');
  await settle(1200); const shown = $('projName').textContent.replace(/[•\s]+$/, '').trim();
  await settle(5000); const st = n7Store(), lateOk = (st.storedSwing === 20) === (st.name === 'Mine');
  sessionStorage.setItem('n7nl2', JSON.stringify(Object.assign({ shownOnLink: shown, swingOnLink: $('swing').value, early, earlyOk, lateOk }, st)));
  return { pass: location.hash.startsWith('#p=') && shown === 'Untitled' && $('swing').value === '30' && earlyOk && lateOk, shown, early, store: st, goto: './' }; }
export async function n7NameLinkLeft() { await settle(1200); const shown = $('projName').textContent.replace(/[•\s]+$/, '').trim(), sw = $('swing').value;
  const want = sw === '20' ? 'Mine' : 'Untitled';
  const onLink = JSON.parse(sessionStorage.getItem('n7nl2') || 'null');
  return { pass: !location.hash && shown === want && !!onLink && onLink.earlyOk && onLink.lateOk, shown, swingHere: sw, want, afterRename: JSON.parse(sessionStorage.getItem('n7nl1') || 'null'), onTheLink: JSON.parse(sessionStorage.getItem('n7nl2') || 'null'), store: n7Store() }; }
// Rebuild with Aura's melody ideas, found in an imported song with a clear line: ▶ Audition plays them and Apply melody
// ideas puts them in the section, as one undo step. On 13.9.0-rc.3 and rc.4 both said "Every note is dropped" and did
// nothing: Preserve's melodyKept() (yes or no) shared its name with the ideas' melodyKept() (the notes) and replaced it.
function qaMelodyWav(sec = 12) { const sr = 44100, n = sr * sec, pcm = new Int16Array(n), beat = 60 / 100, line = [523.25, 587.33, 659.25, 783.99];
  for (let i = 0; i < n; i++) { const t = i / sr, b = t % beat, k = Math.floor(t / 0.5) % line.length, u = t % 0.5, env = Math.min(1, u / 0.02, (0.5 - u) / 0.02);
    const kick = b < 0.12 ? Math.sin(2 * Math.PI * (55 + 90 * Math.exp(-b * 40)) * b) * Math.exp(-b * 25) : 0;
    pcm[i] = Math.max(-1, Math.min(1, 0.35 * kick + 0.45 * env * Math.sin(2 * Math.PI * line[k] * t))) * 32767; }
  const buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), w = (o, s) => [...s].forEach((c, j) => v.setUint8(o + j, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, pcm[i], true);
  return new File([buf], 'qa-melody-song.wav', { type: 'audio/wav' }); }
export async function n6MelodyIdeasApply() { await settle(900); const steps = {};
  const pick = { el: null }, IC = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type === 'file') { pick.el = this; return; } return IC.call(this); };
  try { $('dashImport').click(); await settle(300); } finally { HTMLInputElement.prototype.click = IC; }
  if (!pick.el) return { pass: false, why: 'Import audio opened no picker' };
  const dt = new DataTransfer(); dt.items.add(qaMelodyWav(12)); pick.el.files = dt.files; pick.el.dispatchEvent(new Event('change', { bubbles: true }));
  for (let k = 0; k < 60 && ($('rebuild').hidden || !$('rebuildRows').children.length); k++) await settle(500);
  const find = document.querySelector('#rebuild .rbfind'); steps.findShown = !!find; if (!find) return { pass: false, why: 'no Find melody ideas', steps };
  find.click(); let app = null; for (let k = 0; k < 20 && !(app = byText('#rebuild button', /^Apply melody ideas/)); k++) await settle(300);
  steps.ideasFound = !!app; if (!app) return { pass: false, why: 'no melody ideas were found in a song with a clear line', steps, said: ($('rebuild').textContent.match(/No clear melodic line[^.]*\./) || [''])[0] };
  const say = async b => { $('toast').textContent = ''; b.click(); await settle(400); return $('toast').textContent; };
  steps.auditionSaid = await say(byText('#rebuild button', /Audition/));
  const snap = () => JSON.parse(S().snapshot()), cp = snap().cp || 0, before = (snap().mel[cp] || []).length, d0 = S().undoDepth();
  steps.applySaid = await say(app); const after = (snap().mel[snap().cp || 0] || []).length; steps.undoSteps = S().undoDepth() - d0;
  return { pass: /Auditioning melody ideas/.test(steps.auditionSaid) && after > 0 && JSON.stringify(snap().mel[cp]) !== '[]' && steps.undoSteps === 1 && !/dropped/.test(steps.applySaid),
    notesBefore: before, notesAfter: after, steps }; }
// No two functions share a name at the same level of app.js: the later one silently replaces the earlier everywhere (it
// is how Preserve's melodyKept() broke the melody ideas). Reads the served file; a file it cannot read fails.
export async function n6NoDuplicateFunctions() {
  const r = await fetch('app.js', { cache: 'no-store' }), t = r.ok ? await r.text() : '', seen = new Map(), dup = [];
  t.split('\n').forEach((l, i) => { const m = /^( *)(?:async )?function ([A-Za-z_$][\w$]*)\s*\(/.exec(l); if (!m) return;
    const k = m[1].length + ':' + m[2]; if (seen.has(k)) dup.push(m[2] + ' at lines ' + seen.get(k) + ' and ' + (i + 1)); else seen.set(k, i + 1); });
  return { pass: r.ok && t.length > 100000 && seen.size > 500 && dup.length === 0, status: r.status, bytes: t.length, declarationsRead: seen.size + dup.length, duplicates: dup }; }
// rc.18: the project menu spells a shortcut the way this computer's keyboard does: ⌘S and ⇧⌘S on a Mac (Apple's own
// glyphs and order), Ctrl+S and Ctrl+Shift+S elsewhere. It read "Cmd S" and "⇧ Cmd S" on every computer, Windows too.
export async function n7ShortcutHints() { await settle(300);
  const mac = /Mac|iPhone|iPad/.test(navigator.platform), want = mac ? ['⌘S', '⇧⌘S'] : ['Ctrl+S', 'Ctrl+Shift+S'];
  const items = [...document.querySelectorAll('#projmenu .projmi')], hint = l => { const b = items.find(x => x.getAttribute('aria-label') === l); const k = b && b.querySelector('kbd'); return k ? k.textContent : null; };
  const got = [hint('Save'), hint('Save As…')];
  return { pass: items.length > 5 && got[0] === want[0] && got[1] === want[1], platform: navigator.platform, want, got, menuItems: items.length }; }
// rc.18: on the phone the Mix tab's own tabs (Mixer … Perform) scroll sideways, and the one at the edge was cut through a
// letter ("Vocal coac") with nothing to say the row goes on. The edge a row continues past fades; a row scrolled to its
// end fades only the other edge; and a tab tapped while cut scrolls fully into view.
export async function n7PhoneTabsFade() { await settle(300);
  const pt = document.querySelector('#phoneTabs [data-p="mix"]'); if (!pt) return { pass: false, why: 'no phone Mix tab' }; pt.click(); await settle(400);
  const list = document.querySelector('#studioETabs .studio-etablist'); if (!list) return { pass: false, why: 'no tab list' };
  const fade = () => { const c = getComputedStyle(list), m = c.maskImage || c.webkitMaskImage || ''; return { gradient: /gradient/.test(m), l: list.classList.contains('more-l'), r: list.classList.contains('more-r') }; };
  const L = list.getBoundingClientRect(), tabs = [...list.querySelectorAll('.etab')].filter(e => e.offsetParent);
  const cut = tabs.filter(t => { const r = t.getBoundingClientRect(); return r.left < L.right - 1 && r.right > L.right + 1; }).map(t => t.textContent.trim());
  const overflow = list.scrollWidth > list.clientWidth + 1, atStart = fade();
  list.scrollLeft = list.scrollWidth; list.dispatchEvent(new Event('scroll')); await settle(250); const atEnd = fade();
  list.scrollLeft = 0; list.dispatchEvent(new Event('scroll')); await settle(250);
  const t = tabs.find(x => cut.includes(x.textContent.trim())); let shownAfterTap = null;
  if (t) { t.click(); await settle(500); const r = t.getBoundingClientRect(), L2 = list.getBoundingClientRect(); shownAfterTap = r.left >= L2.left - 1 && r.right <= L2.right + 1; }
  return { pass: overflow && cut.length > 0 && atStart.gradient && atStart.r && !atStart.l && atEnd.gradient && atEnd.l && !atEnd.r && shownAfterTap === true,
    overflow, cutAtRest: cut, atStart, atEnd, shownAfterTap }; }
// rc.18: in the strip under the mixer each control's value sits beside its own label ("Reverb −30.9 dB"). Every value stays
// inside its control and at least 12 px before the next control's label: at 768 "−30.9 dB" ran 22 px into "Delay".
export async function n7InspectorFits() { await settle(300);
  if (innerWidth < 481) { const t = document.querySelector('#phoneTabs [data-p="mix"]'); if (t) { t.click(); await settle(400); } }
  const md = document.querySelector('#mixer .mixdetail'); if (!md || !md.offsetParent) return { pass: false, why: 'no strip under the mixer' };
  const box = e => { const r = document.createRange(); r.selectNodeContents(e); const q = [...r.getClientRects()].filter(x => x.width > 0); return q.length ? { l: Math.min(...q.map(x => x.left)), r: Math.max(...q.map(x => x.right)), t: q[0].top } : null; };
  const dcs = [...md.querySelectorAll('.dc')].filter(e => e.offsetParent), bad = [];
  dcs.forEach((d, i) => { const lab = d.querySelector('.lab'), v = d.querySelector('.ctl-val'), V = v && box(v), D = d.getBoundingClientRect(); if (!V) return;
    if (V.r > D.right + 0.5) bad.push((lab ? lab.textContent : '?') + ' value spills ' + (V.r - D.right).toFixed(1) + ' px out of its control');
    const nx = dcs[i + 1], NL = nx && box(nx.querySelector('.lab'));
    if (NL && Math.abs(NL.t - V.t) < 4 && NL.l - V.r < 12) bad.push((lab ? lab.textContent : '?') + ' value is ' + (NL.l - V.r).toFixed(1) + ' px from the next label'); });
  return { pass: dcs.length >= 5 && bad.length === 0, controls: dcs.length, width: innerWidth, bad }; }
// rc.18: the editor tabs (Mixer … Perform) keep each name on one line at every width; where the row cannot hold them all
// it scrolls, and the edge it goes on past fades (at 768 they wrapped into "Beat / grid", "Vocal / coach").
export async function n7TabsOneLine() { await settle(300);
  if (innerWidth < 481) { const t = document.querySelector('#phoneTabs [data-p="mix"]'); if (t) { t.click(); await settle(400); } }
  const list = document.querySelector('#studioETabs .studio-etablist'); if (!list || !list.offsetParent) return { pass: false, why: 'no tab row' };
  const lines = e => { const r = document.createRange(); r.selectNodeContents(e); const tops = new Set(); for (const q of r.getClientRects()) if (q.width > 1) tops.add(Math.round(q.top)); return tops.size; };
  const tabs = [...list.querySelectorAll('.etab')].filter(e => e.offsetParent), wrapped = tabs.filter(t => lines(t) > 1).map(t => t.textContent.trim());
  const L = list.getBoundingClientRect(), cut = tabs.filter(t => { const r = t.getBoundingClientRect(); return (r.left < L.right - 1 && r.right > L.right + 1) || (r.right > L.left + 1 && r.left < L.left - 1); }).map(t => t.textContent.trim());
  const c = getComputedStyle(list), faded = /gradient/.test(c.maskImage || c.webkitMaskImage || '');
  return { pass: tabs.length >= 5 && wrapped.length === 0 && (cut.length === 0 || faded), width: innerWidth, tabs: tabs.length, wrapped, cutByEdge: cut, faded }; }
// rc.18: everything in the arrangement's bar (the title, Snap, zoom, Fit, Sounds, Shape, Ask Aura) is inside the panel that
// clips it. The bar is right-aligned, so when it needed 4 px more than it had (768) the overflow went off the left edge
// and cut the "A" of "Arrangement".
export async function n7ArrBarInside() { await settle(300);
  const bar = $('saBar'), arr = $('studioArr'); if (!bar || !bar.offsetParent || !arr) return { pass: false, why: 'no arrangement bar' };
  const A = arr.getBoundingClientRect(), cs = getComputedStyle(arr), inL = A.left + parseFloat(cs.borderLeftWidth), inR = A.right - parseFloat(cs.borderRightWidth);
  const out = [...bar.children].filter(e => e.offsetParent).map(e => ({ e, r: e.getBoundingClientRect() })).filter(({ r }) => r.left < inL - 0.5 || r.right > inR + 0.5)
    .map(({ e, r }) => (e.textContent.trim() || e.getAttribute('aria-label') || e.className).slice(0, 24) + ' at ' + r.left.toFixed(0) + '..' + r.right.toFixed(0));
  return { pass: bar.children.length > 3 && out.length === 0, width: innerWidth, panel: inL.toFixed(0) + '..' + inR.toFixed(0), outside: out }; }
// rc.18: where the mixer's channels need more room than the panel (768, 820) the row scrolls sideways; the edge it goes on
// past fades, as the tab row's does, instead of cutting the loudness box through its words with nothing to say why.
export async function n7StripsFade() { await settle(300);
  const st = $('strips'); if (!st || !st.offsetParent) return { pass: false, why: 'no mixer row' };
  const over = st.scrollWidth > st.clientWidth + 1, m = () => { const c = getComputedStyle(st); return /gradient/.test(c.maskImage || c.webkitMaskImage || ''); };
  const atStart = { faded: m(), r: st.classList.contains('more-r'), l: st.classList.contains('more-l') };
  st.scrollLeft = st.scrollWidth; st.dispatchEvent(new Event('scroll')); await settle(250);
  const atEnd = { faded: m(), r: st.classList.contains('more-r'), l: st.classList.contains('more-l') }; st.scrollLeft = 0; st.dispatchEvent(new Event('scroll')); await settle(150);
  const ok = over ? (atStart.faded && atStart.r && !atStart.l && atEnd.faded && atEnd.l && !atEnd.r) : (!atStart.faded && !atStart.r && !atStart.l);
  return { pass: ok, width: innerWidth, overflows: over, atStart, atEnd }; }
// rc.18: every file Aura hands the browser stays fetchable long enough for an iPhone, where Safari asks first and fetches
// only when Download is tapped. downloadFile keeps it two minutes; the WAV, the MIDI file, the saved project and the
// controller mappings each kept their own 4 s, so a singer who read the question for five seconds got nothing.
export async function n7DownloadsKept() { await settle(300);
  const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(400);
  const clicked = [], revoked = new Map(), origClick = HTMLAnchorElement.prototype.click, origRevoke = URL.revokeObjectURL; let savedSaid = '';
  HTMLAnchorElement.prototype.click = function () { if (this.download) { clicked.push({ name: this.download, href: this.href, t: performance.now() }); return; } return origClick.apply(this, arguments); };
  URL.revokeObjectURL = function (u) { if (!revoked.has(u)) revoked.set(u, performance.now()); return origRevoke.call(URL, u); };
  const want = { wav: /\.wav$/, midi: /\.mid$/, project: /\.aura$/, mappings: /controller-mappings\.json$/ }, waitFor = async (re, ms) => { const t0 = performance.now(); while (!clicked.some(c => re.test(c.name)) && performance.now() - t0 < ms) await settle(100); };
  try {
    if (await clPanel()) { await clChoose('wav', '16', 44100); $('xpGo').click(); await waitFor(want.wav, 60000); }
    const mi = [...document.querySelectorAll('.projmi')].find(x => /^Export MIDI/.test(x.textContent.trim())); if (mi) { mi.click(); await waitFor(want.midi, 5000); }
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', metaKey: true, ctrlKey: true, bubbles: true, cancelable: true })); await settle(300);
    if ($('namedlg') && !$('namedlg').hidden) $('nameOk').click(); await waitFor(want.project, 20000);
    // the save also finishes: it says what it wrote (an error after the download left it silent, and the gate found it)
    { const t0 = performance.now(); while (!/^Saved .+\.aura$/.test(($('toast') || {}).textContent || '') && performance.now() - t0 < 3000) await settle(100); savedSaid = (($('toast') || {}).textContent || '').trim(); }
    if ($('midiExport')) { $('midiExport').click(); await waitFor(want.mappings, 5000); }
    await settle(6000);
  } finally { HTMLAnchorElement.prototype.click = origClick; URL.revokeObjectURL = origRevoke; }
  const report = {}, short = [];
  for (const [k, re] of Object.entries(want)) { const c = clicked.find(x => re.test(x.name)); if (!c) { report[k] = 'no file'; short.push(k + ': no file'); continue; }
    const r = revoked.get(c.href), kept = r ? +((r - c.t) / 1000).toFixed(1) : null; report[k] = { name: c.name, revokedAfterSec: kept };
    if (kept !== null && kept < 6) short.push(k + ' dropped after ' + kept + ' s'); }
  if (!/^Saved .+\.aura$/.test(savedSaid)) short.push('the save did not say what it wrote (toast: "' + savedSaid.slice(0, 60) + '")');
  return { pass: short.length === 0, report, savedSaid, short }; }
// rc.18: a microphone that can send no sound (its track already ended, as when iOS hands the mic to another app or to
// iPhone Mirroring) never starts a take. Aura showed recording, then kept nothing and did not say why (2026-12-09, the
// iPhone over Mirroring). Now Record stays off, nothing is kept, and the message says what happened and what to do.
export async function n7DeadMicRefused() { await settle(300); const md = navigator.mediaDevices, orig = md.getUserMedia;
  md.getUserMedia = async () => { const ac = window.__auraVocal.audioContext(), d = ac.createMediaStreamDestination(); d.stream.getAudioTracks().forEach(t => t.stop()); return d.stream; };
  const id = 'vocals', before = S().voxBuffer(id), c = $('countin'); if (c && c.checked) c.click();
  let sawOn = false; const r = $('recX'), mo = new MutationObserver(() => { if (r.classList.contains('on') || document.body.classList.contains('recording-now')) sawOn = true; });
  mo.observe(r, { attributes: true }); mo.observe(document.body, { attributes: true });
  try { S().voxSelect(id); r.click(); await settle(2500); if (r.classList.contains('on')) { r.click(); await settle(1500); } }
  finally { md.getUserMedia = orig; mo.disconnect(); }
  const st = document.querySelector('[data-state]#recStatus') || document.getElementById('recStatus'), msg = st ? st.textContent.trim() : '';
  const said = /microphone/i.test(msg) && /no sound|not sending|stopped|another app/i.test(msg);
  return { pass: !sawOn && S().voxBuffer(id) === before && said, showedRecording: sawOn, keptSomething: S().voxBuffer(id) !== before, message: msg.slice(0, 200) }; }
// rc.18 (2026-12-14, the real iPhone): over iPhone Mirroring iOS gives the page a microphone track that is live, not
// muted and enabled, and sends nothing but exact zeros (a probe on the phone: 0 non-zero samples in 4 s, no mute or end
// event). Aura counted in, recorded for three minutes and kept a silent take, and said nothing. A microphone whose sound
// is all exact zeros is refused at Record, in words the singer can see (the toast: the record status line is hidden in
// the studio and on the phone), and let go.
export async function n7SilentMicRefused() { await settle(300); const md = navigator.mediaDevices, orig = md.getUserMedia; let given = null;
  md.getUserMedia = async () => { const ac = window.__auraVocal.audioContext(), d = ac.createMediaStreamDestination(); given = d.stream; return d.stream; };
  const id = 'vocals', before = S().voxBuffer(id), c = $('countin'); if (c && c.checked) c.click();
  let sawOn = false, toasted = ''; const r = $('recX'), t = $('toast'), mo = new MutationObserver(() => { if (r.classList.contains('on') || document.body.classList.contains('recording-now')) sawOn = true;
    if (t && t.classList.contains('show') && /microphone/i.test(t.textContent)) toasted = t.textContent.trim(); });
  mo.observe(r, { attributes: true }); mo.observe(document.body, { attributes: true }); if (t) mo.observe(t, { attributes: true, childList: true, characterData: true, subtree: true });
  try { S().voxSelect(id); r.click(); await settle(4000); if (r.classList.contains('on')) { r.click(); await settle(1500); } }
  finally { md.getUserMedia = orig; mo.disconnect(); }
  const tr = given && given.getAudioTracks()[0], released = !!tr && tr.readyState === 'ended';
  const said = /microphone/i.test(toasted) && /no sound|not sending|another app/i.test(toasted);
  return { pass: !!given && !sawOn && S().voxBuffer(id) === before && said && released, asked: !!given, showedRecording: sawOn, keptSomething: S().voxBuffer(id) !== before, released, seen: toasted.slice(0, 200) }; }
// rc.18 (2026-12-14, the real iPhone): during a take the transport's Play button reads Stop, and on the phone it is the
// only stop in the dock (the separate stop button is not there). Pressing it stopped the music and left the take
// recording, the microphone held, until record was pressed again. Stop during a take ends the take, keeps it, and lets the
// microphone go, as the separate stop button does.
export async function n7PlayStopEndsTake() { await settle(300); const put = cpFakeMic(600), md = navigator.mediaDevices, inner = md.getUserMedia; let given = null;
  md.getUserMedia = async c => { const s = await inner(c); given = s; return s; };
  const id = 'vocals', before = S().voxBuffer(id), r = $('recX'); let started = false, ended = false;
  try { S().voxSelect(id); await cpRec(2); started = r.classList.contains('on'); $('play').click(); ended = await cpWait(() => !r.classList.contains('on') && S().voxBuffer(id) !== before, 12000); await settle(500); }
  finally { md.getUserMedia = inner; put(); if (r.classList.contains('on')) { r.click(); await settle(1500); } }
  const tr = given && given.getAudioTracks()[0], released = !!tr && tr.readyState === 'ended';
  return { pass: started && ended && released, started, ended, kept: S().voxBuffer(id) !== before, released }; }
// rc.18 (2026-12-14, the real iPhone): the record status line is hidden in the studio and on the phone, so a Record press
// that failed and said why only there said it to no one. It says why where the singer can see it, and a microphone it
// opened for the take is let go. Two failures, each forced: no microphone API at all, and a recorder that will not start.
export async function n7RecordFailSaid() { await settle(300); const md = navigator.mediaDevices, gum = md.getUserMedia, MR = window.MediaRecorder, c = $('countin'), t = $('toast'), r = $('recX'); if (c && c.checked) c.click();
  const press = async arrange => { const said = []; let stream = null; const mo = new MutationObserver(() => { if (t.classList.contains('show')) said.push(t.textContent.trim()); });
    mo.observe(t, { attributes: true, childList: true, characterData: true, subtree: true });
    try { arrange(s => { stream = s; }); r.click(); await settle(3500); if (r.classList.contains('on')) { r.click(); await settle(1500); } }
    finally { mo.disconnect(); md.getUserMedia = gum; window.MediaRecorder = MR; }
    return { said: [...new Set(said)].map(x => x.slice(0, 120)), released: stream ? stream.getAudioTracks()[0].readyState === 'ended' : null }; };
  const tone = keep => { md.getUserMedia = async () => { const ac = window.__auraVocal.audioContext(), o = ac.createOscillator(), d = ac.createMediaStreamDestination(); o.connect(d); o.start(); keep(d.stream); return d.stream; }; };
  const noMic = await press(() => { md.getUserMedia = undefined; });
  const noRecorder = await press(keep => { tone(keep); window.MediaRecorder = function () { throw new Error('refused'); }; });
  const ok1 = noMic.said.some(x => /not supported/i.test(x)), ok2 = noRecorder.said.some(x => /recorder failed to start/i.test(x)) && noRecorder.released === true;
  return { pass: ok1 && ok2, noMic, noRecorder }; }
// rc.18 (2026-12-14, the real iPhone): Save everything closed the page on an iPhone (iOS ends a page at about 1.6 GB,
// measured there; Safari reloaded it, so nothing was written and nothing was said). Every stem came from one render
// holding two channels per stem and two for the mix, 22 channels for the whole song, and each stem was copied out again
// before its file was made. For a song of three and a half minutes, Save everything asks for no render larger than
// 160 MB, and the stems it writes still add up to the mix sample for sample (checked against the one-pass render).
// That sum is checked in Chromium, where renders of one project are bit-stable. In WebKit they are not: the synth parts
// differ by up to 4e-5 run to run (and a vocal's ring could be cut, which n7VocalTailKept holds), so there the check is
// the size and the set of stems.
export async function n7SaveEverythingBounded() { await settle(300);
  const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(300);
  const sr = window.__auraVocal.audioContext().sampleRate, secs = 200, tk = new AudioBuffer({ length: sr * secs, numberOfChannels: 1, sampleRate: sr }), d = tk.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = 0.2 * Math.sin(2 * Math.PI * 220 * i / sr) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 0.5 * i / sr));
  S().voxSelect('vocals'); S().takeInstall(tk, 0); await settle(400);
  const OAC = window.OfflineAudioContext; let most = 0, renders = 0, cap = null, err = null;
  window.OfflineAudioContext = class extends OAC { constructor(a, n, r) { super(a, n, r); const ch = typeof a === 'object' ? a.numberOfChannels : a, len = typeof a === 'object' ? a.length : n; renders++; most = Math.max(most, ch * len * 4); } };
  try { cap = await S().completeExportCapture(); } catch (e) { err = String(e).slice(0, 200); } finally { window.OfflineAudioContext = OAC; }
  if (!cap) return { pass: false, err };
  const f32 = async blob => { const ab = await blob.arrayBuffer(), v = new DataView(ab); let o = 12;
    while (o + 8 <= ab.byteLength) { const id = String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3)), sz = v.getUint32(o + 4, true);
      if (id === 'data') return new Float32Array(ab, o + 8, sz / 4); o += 8 + sz + (sz & 1); } return null; };
  const names = Object.keys(cap.files).filter(n => /^stem-.+\.wav$/.test(n)).sort(), stems = [];
  for (const n of names) stems.push(await f32(cap.files[n]));
  const chk = (await S().renderStems({ check: true })).check, L = chk.getChannelData(0), R = chk.getChannelData(1); let maxDiff = 0, frames = 0;
  if (stems.every(x => x && x.length === 2 * L.length)) { frames = L.length;
    for (let i = 0; i < L.length; i++) for (let c = 0; c < 2; c++) { let sum = 0; for (const x of stems) sum += x[2 * i + c]; const e = Math.abs(sum - (c ? R : L)[i]); if (e > maxDiff) maxDiff = e; } }
  else maxDiff = Infinity;
  const mostMB = +(most / 1048576).toFixed(1), exact = /Chrome\//.test(navigator.userAgent);
  return { pass: mostMB <= 160 && frames > sr * secs * 0.9 && names.length >= 3 && (!exact || maxDiff < 1e-5), exactChecked: exact, largestRenderMB: mostMB, renders, stems: names.length, songSec: +(frames / (chk.sampleRate || 1)).toFixed(1), sumVsMixMaxDiff: maxDiff === Infinity ? 'lengths differ' : +maxDiff.toExponential(2) }; }
// rc.18 (2026-12-14): a vocal track's own chain rings on for about 0.1 s after its take ends. In WebKit that ring was cut
// in about one render in six (3 of 20 measured, a 200 s take, before this change and in 1ae579c alike): once the take's
// source had finished, WebKit could switch the chain off before the ring was out. Chromium never did. One project
// renders one ending: twelve renders of the same take, every one with the ring. The device's delay is pinned to 0: a take
// installed here is placed as a take from before rc.18 is, earlier by the output's delay, and a Bluetooth output's
// (0.17 s, measured 2026-12-15) is longer than the ring, so the ending fell short of the take's end on that alone.
export async function n7VocalTailKept() { await settle(300);
  const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(300); S().micDelaySet(0); S().latOverride(0);
  const sr = window.__auraVocal.audioContext().sampleRate, secs = 60, tk = new AudioBuffer({ length: sr * secs, numberOfChannels: 1, sampleRate: sr }), d = tk.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = 0.2 * Math.sin(2 * Math.PI * 220 * i / sr);
  S().voxSelect('vocals'); S().takeInstall(tk, 0); await settle(400);
  const lastNz = x => { for (let i = x.length - 1; i >= 0; i--) if (x[i] !== 0) return i; return -1; }, ends = [];
  for (let k = 0; k < 12; k++) { const r = await S().renderStems({ check: true }), lv = r.stems['lead-vocal']; ends.push(lv ? +(lastNz(lv.getChannelData(0)) / lv.sampleRate).toFixed(4) : null); }
  const kinds = [...new Set(ends)]; S().micDelaySet(null); S().latOverride(null);
  return { pass: kinds.length === 1 && kinds[0] > secs, endings: kinds, cut: ends.filter(e => e !== Math.max(...ends)).length }; }
// rc.18 (2026-12-14, found by the gate): a song kept as the track (a beat Aura made, or an imported song kept whole) plays
// through its own chain wired straight to the output, outside the mix bus. In a stem render the output is a bank of
// separate channels, so that chain landed in the first pair: since rc.15 stem-kick carried the whole beat, and with the
// stems rendered a few a pass, the first stem of every pass did (kick, bass and a lead-vocal stem with no vocal). The
// stems are each channel's part of the mix bus, so they add up to it, in the joint render and in Save everything.
export async function n7StemsLeaveKeptSong() { await settle(300);
  if (!await mtMake({ feel: 'dreamy', bpm: 130, key: 5 })) return { pass: false, why: 'the beat was not made' };
  const f32 = async blob => { const ab = await blob.arrayBuffer(), v = new DataView(ab); let o = 12;
    while (o + 8 <= ab.byteLength) { const id = String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3)), sz = v.getUint32(o + 4, true);
      if (id === 'data') return new Float32Array(ab, o + 8, sz / 4); o += 8 + sz + (sz & 1); } return null; };
  const worst = (L, R, parts) => { let m = 0; for (let i = 0; i < L.length; i++) for (let c = 0; c < 2; c++) { let s = 0; for (const x of parts) s += x(i, c); const e = Math.abs(s - (c ? R : L)[i]); if (e > m) m = e; } return m; };
  const joint = await S().renderStems({ check: true }), L = joint.check.getChannelData(0), R = joint.check.getChannelData(1);
  const jointDiff = worst(L, R, joint.names.map(n => { const b = joint.stems[n]; return (i, c) => b.getChannelData(c)[i]; }));
  const cap = await S().completeExportCapture(), names = Object.keys(cap.files).filter(n => /^stem-.+\.wav$/.test(n)).sort(), saved = [];
  for (const n of names) { const x = await f32(cap.files[n]); if (!x || x.length !== 2 * L.length) return { pass: false, why: n + ' is not the song\'s length', names }; saved.push((i, c) => x[2 * i + c]); }
  const saveDiff = worst(L, R, saved), beat = Object.keys(cap.files).some(n => /^Aura beat .*\.wav$/.test(n)), r6 = x => +x.toExponential(2);
  return { pass: jointDiff < 1e-4 && saveDiff < 1e-3 && beat, jointStems: joint.names, savedStems: names, jointSumVsMix: r6(jointDiff), savedSumVsMix: r6(saveDiff), beatFileWritten: beat }; }
// rc.18 (2026-12-15, the iPhone's own .zip): a made beat with Aura's parts out writes no stem (every channel is silent, and
// the beat is its own file), yet the README still explained stem-*.wav. It explains a kind of file only when the folder
// holds one: with the demo (stems, no take) STEMS is there and DRY VOCALS is not; with a made beat and no take, neither.
export async function n7ReadmeOnlyWhatIsThere() { await settle(300);
  const look = async () => { const cap = await S().completeExportCapture(), names = Object.keys(cap.files), readme = cap.files['README.txt'] ? await cap.files['README.txt'].text() : '';
    return { stems: names.filter(n => /^stem-/.test(n)).length, dry: names.filter(n => /^dry-/.test(n)).length, saysStems: /stem-\*\.wav/.test(readme), saysDry: /dry-\*\.wav/.test(readme) }; };
  const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(400);
  const demo = await look();
  if (!await mtMake({ feel: 'dreamy', bpm: 130, key: 5 })) return { pass: false, why: 'the beat was not made', demo };
  const made = await look();
  return { pass: demo.stems > 0 && demo.saysStems && !demo.dry && !demo.saysDry && !made.stems && !made.saysStems && !made.dry && !made.saysDry, demo, made }; }
// rc.18 (2026-12-14): Save everything takes a while (17.7 s for a 200 s take in WebKit on the Mac; longer on a phone), and
// the only thing that said so was the label of a button that is hidden in every layout, so the screen said nothing
// until the end. Tapped from Export as…, it says it is writing at once and keeps saying so until it says it is done.
export async function n7SaveEverythingSaysWorking() { await settle(300);
  const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(300);
  const sr = window.__auraVocal.audioContext().sampleRate, secs = 60, tk = new AudioBuffer({ length: sr * secs, numberOfChannels: 1, sampleRate: sr }), d = tk.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = 0.2 * Math.sin(2 * Math.PI * 220 * i / sr);
  S().voxSelect('vocals'); S().takeInstall(tk, 0); await settle(400);
  const phone = innerWidth < 481; if (phone) { $('mMore').click(); await settle(400); } else { ($('projMenuBtn') || $('projX')).click(); await settle(300); }
  const xp = [...document.querySelectorAll(phone ? '.msrow' : '#projmenu .projmi')].find(e => /export as/i.test(e.textContent));
  if (!xp) return { pass: false, why: 'no Export as… in the menu' }; xp.click(); await settle(400);
  if (!$('xpPanel') || $('xpPanel').hidden || !shown($('xpAll'))) return { pass: false, why: 'Export as… showed no Save everything' };
  const orig = HTMLAnchorElement.prototype.click, files = [];
  HTMLAnchorElement.prototype.click = function () { if (this.download) { files.push(this.download); return; } return orig.apply(this, arguments); };
  const ex = $('exportAll'), t = $('toast'), said = () => (t && t.classList.contains('show') && shown(t)) ? t.textContent.trim() : '';
  const samples = []; let doneMs = null;
  try { const t0 = performance.now(); $('xpAll').click(); await settle(200);
    while (performance.now() - t0 < 120000) { const busy = !!(ex && ex.disabled); samples.push({ ms: Math.round(performance.now() - t0), busy, said: said().slice(0, 90) });
      if (!busy) { doneMs = Math.round(performance.now() - t0); break; } await settle(700); }
  } finally { HTMLAnchorElement.prototype.click = orig; }
  const working = samples.filter(x => x.busy), end = samples[samples.length - 1] || {};
  const pass = working.length >= 3 && working.every(x => /writing/i.test(x.said)) && !end.busy && /^Wrote \d+ files/.test(end.said) && files.length > 5;
  return { pass, W: innerWidth, doneMs, files: files.length, first: working[0] || null, silent: working.filter(x => !/writing/i.test(x.said)).length, of: working.length, end: end.said }; }
// rc.18: the complete export lists each file it wrote once. Asked to include the controller mappings, it listed
// controller-mappings.json twice (in the README and in what it reports), because the file was counted when written and
// again just after.
export async function n7ExportListsOnce() { await settle(300);
  const r = await S().completeExportCapture({ includeControllerMappings: true }), names = r.written || [];
  const dup = names.filter((n, i) => names.indexOf(n) !== i);
  const readme = r.files && r.files['README.txt'] ? await r.files['README.txt'].text() : '', inReadme = (readme.match(/controller-mappings\.json/g) || []).length;
  return { pass: names.includes('controller-mappings.json') && dup.length === 0 && inReadme === 1, files: names.length, duplicated: dup, mappingsInReadme: inReadme }; }
// rc.18: the open project's name is on screen, whole, at every desktop width: "Untitled" read "Untitl…" from 1024 to
// 1120 and was 0 px wide at 768 and 900, because once the bar was tight it owed the name nothing. The name is in the
// bar, or, where the bar has no room for it (768), it is the Project button's label. The bar still fits.
export async function n7NameShown() { await settle(400);
  const look = () => { const x = $('xport'), name = $('projName'), btn = [$('projX'), $('projMenuBtn')].find(b => b && b.offsetParent);
    const whole = e => e && e.offsetParent && e.getBoundingClientRect().width > 4 && e.scrollWidth <= e.clientWidth + 1;
    const inBtn = btn ? [...btn.querySelectorAll('*')].concat([btn]).find(e => e.children.length === 0 && e.textContent.trim() === name.textContent.trim() && e.offsetParent) : null;
    const where = whole(name) ? 'bar' : (inBtn && whole(inBtn) ? 'button' : null), last = btn && btn.getBoundingClientRect().right;
    return { name: name.textContent.trim(), where, nameW: +name.getBoundingClientRect().width.toFixed(1), barFits: x.scrollWidth - x.clientWidth <= 1, buttonOnScreen: !!btn && last <= innerWidth }; };
  const a = look(); const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(700); const c = look();
  const ok = r => !!r.where && r.barFits && r.buttonOnScreen;
  return { pass: ok(a) && ok(c) && a.name !== c.name, width: innerWidth, first: a, demo: c }; }
// rc.18 (house style): no em dash reaches the screen. Reads the served app.js (every string literal outside comments) and
// index.html (text and attribute values outside comments, scripts and styles), then the page as drawn (text, titles,
// labels, placeholders). A file it cannot read fails; the counts of what it read are reported.
export async function n7NoEmDash() {
  const ED = '\u2014', found = [], near = (t, i) => t.slice(Math.max(0, i - 30), i + 30).replace(/\s+/g, ' ');
  const ra = await fetch('app.js', { cache: 'no-store' }), js = ra.ok ? await ra.text() : '';
  let lits = 0;
  for (let i = 0, n = js.length; i < n; i++) {
    const c = js[i];
    if (c === '/' && js[i + 1] === '/') { const j = js.indexOf('\n', i); i = j < 0 ? n : j; continue; }
    if (c === '/' && js[i + 1] === '*') { const j = js.indexOf('*/', i + 2); i = j < 0 ? n : j + 1; continue; }
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1; while (j < n && js[j] !== c) { if (js[j] === '\\') { j += 2; continue; } if (c !== '`' && js[j] === '\n') break; j++; }
      // the character itself, or written as an escape (\u2014, \u{2014}) or an HTML entity inside markup the code builds
      lits++; const lit = js.slice(i, j + 1), m = /\u2014|\\u2014|\\u\{2014\}|&mdash;|&#8212;|&#x2014;/i.exec(lit); if (m) found.push('app.js: ' + near(lit, m.index)); i = j; }
  }
  const rh = await fetch('index.html', { cache: 'no-store' }), html = rh.ok ? await rh.text() : '';
  const visibleHtml = html.replace(/<!--[\s\S]*?-->|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/g, ' ');
  for (const m of visibleHtml.matchAll(/\u2014|&mdash;|&#8212;|&#x2014;/gi)) found.push('index.html: ' + near(visibleHtml, m.index));
  // text a stylesheet draws (content: "…"), as the character or as the CSS escape \2014
  const rc = await fetch('styles.css', { cache: 'no-store' }), css = rc.ok ? await rc.text() : ''; let contents = 0;
  for (const m of css.matchAll(/content\s*:\s*([^;}]*)/g)) { contents++; if (/\u2014|\\2014/.test(m[1])) found.push('styles.css: ' + m[1].slice(0, 60)); }
  const drawn = document.body.innerText; let attrs = 0;
  for (let k = drawn.indexOf(ED); k >= 0; k = drawn.indexOf(ED, k + 1)) found.push('page: ' + near(drawn, k));
  document.querySelectorAll('[title],[aria-label],[placeholder],[alt]').forEach(e => ['title', 'aria-label', 'placeholder', 'alt'].forEach(a => {
    const v = e.getAttribute(a); if (v == null) return; attrs++; if (v.includes(ED)) found.push('page ' + a + ': ' + v.slice(0, 60)); }));
  return { pass: ra.ok && rh.ok && rc.ok && lits > 5000 && html.length > 50000 && contents > 10 && attrs > 100 && found.length === 0,
    read: { literals: lits, htmlBytes: html.length, cssContents: contents, pageChars: drawn.length, attributes: attrs }, found: found.length, first: found.slice(0, 12) }; }

// ---- S8: the Sounds panel (13.9.0-rc.6), as in docs/mockups/studio-dashboard-target.png ----
const MX = () => window.__auraMix || {};
const featCard = id => document.querySelector(`#featPresets .feat-card[data-preset="${id}"]`);
// ▶ on a preset card lets you hear that sound and changes nothing: the saved state, the undo depth, the chord and bass
// sounds stay as they were, and the song does not start. (On 13.9.0-rc.5 ▶ applied the preset and played the song.)
export async function n8PreviewPlays() { await settle(800);
  const card = featCard('warm-keys'), aud = card && card.querySelector('.aud'); if (!aud) return { pass: false, why: 'no ▶ on the Warm keys card' };
  if (!(await MX().meterReady())) return { pass: false, why: 'the meter did not start' };
  const s0 = S().snapshot(), d0 = S().undoDepth(), quiet = (await MX().meterCollect(300)).__master;
  if (!quiet || !quiet.pkDb) return { pass: false, why: 'no Master reading before the press (a silent Master still reads -inf)' };
  aud.click(); const c = await MX().meterCollect(900), m = c.__master; await settle(300);
  const peak = m ? Math.max(...m.pkDb) : -Infinity, quietPeak = quiet ? Math.max(...quiet.pkDb) : -Infinity;
  const same = S().snapshot() === s0, steps = S().undoDepth() - d0, songOn = $('play').classList.contains('on');
  return { pass: peak > -40 && quietPeak < -80 && same && steps === 0 && !songOn,
    masterPeakDb: String(+peak.toFixed(1)), beforeDb: String(quietPeak), projectUnchanged: same, undoSteps: steps, songStarted: songOn }; }
// A press on the card itself (not its ▶) applies its sound, in one undo step that Undo takes back.
export async function n8CardApplies() { await settle(800);
  const card = featCard('deep-pulse'); if (!card) return { pass: false, why: 'no Deep pulse card' };
  const bs = $('bassStyle'), before = bs.value; if (before === '808') return { pass: false, why: 'the bass is already 808, so the press would prove nothing' };
  const d0 = S().undoDepth(); (card.querySelector('.feat-apply') || card).click(); await settle(400);
  const applied = bs.value, steps = S().undoDepth() - d0; $('undoX').click(); await settle(500); const undone = bs.value;
  return { pass: applied === '808' && steps === 1 && undone === before, before, applied, undoSteps: steps, afterUndo: undone }; }
// Three featured cards, each with a thumbnail drawn on the device (not blank, unlike the others), its name and tags whole,
// its own ▶ (not inside another button), and a waveform drawn from its own sound: not flat, unlike the others, and
// shaped by it: Warm keys' two chords show as two bursts, Deep pulse's four bass hits as four, Air texture's held pad as one.
const n8Cols = cv => { const w = cv.width, h = cv.height, d = cv.getContext('2d').getImageData(0, 0, w, h).data, cols = [];
  for (let x = 0; x < w; x++) { let n = 0; for (let y = 0; y < h; y++) if (d[(y * w + x) * 4 + 3] > 40) n++; cols.push(n / h); } return cols; };
// Bars are drawn on every other column, so the envelope is the max over ±6 columns before counting runs above 20 % of it.
const n8Bursts = cols => { const env = cols.map((_, i) => Math.max(...cols.slice(Math.max(0, i - 6), i + 7))), mx = Math.max(...env);
  let k = 0, on = false; for (const c of env) { const hi = c > mx * 0.2; if (hi && !on) k++; on = hi; } return k; };
const n8Thumb = cv => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let r = 0, g = 0, b = 0, n = 0, lit = 0, v = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 0) lit++; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
  r /= n; g /= n; b /= n; for (let i = 0; i < d.length; i += 4) v += Math.abs(d[i] - r) + Math.abs(d[i + 1] - g) + Math.abs(d[i + 2] - b); return { lit: lit / n, rgb: [r, g, b].map(Math.round), spread: v / n }; };
export async function n8Cards() { await settle(1800);
  // The featured three are the cards on screen; every preset behind a feeling must be drawn as well (n8Chips shows them).
  const all = [...document.querySelectorAll('#featPresets .feat-card')], cards = all.filter(c => !c.hidden), out = {};
  const drawn = all.map(c => { const th = c.querySelector('canvas.feat-thumb'), wv = c.querySelector('canvas.feat-wave'), cols = wv && wv.width ? n8Cols(wv) : null, t = th && th.width ? n8Thumb(th) : null;
    return { id: c.dataset.preset, ok: !!t && t.lit > 0.95 && t.spread > 12 && !!cols && Math.max(...cols) - Math.min(...cols) >= 0.2, rgb: t && t.rgb.join(), wave: cols && cols.join() }; });
  const allDrawn = drawn.length >= 9 && drawn.every(d => d.ok) && new Set(drawn.map(d => d.rgb)).size === drawn.length && new Set(drawn.map(d => d.wave)).size === drawn.length;
  for (const c of cards) { const id = c.dataset.preset, th = c.querySelector('canvas.feat-thumb'), wv = c.querySelector('canvas.feat-wave'), aud = c.querySelector('.aud');
    const nm = c.querySelector('.feat-name'), tg = c.querySelector('.feat-tags'), cut = e => !e || e.scrollWidth > e.clientWidth + 0.5 || e.scrollHeight > e.clientHeight + 0.5;
    const cols = wv && wv.width ? n8Cols(wv) : null;
    out[id] = { thumb: th && th.width ? n8Thumb(th) : null, waveShown: onScreenEl(wv), thumbShown: onScreenEl(th), name: nm && nm.textContent, tags: tg && tg.textContent,
      nameCut: cut(nm), tagsCut: cut(tg), audOwn: !!aud && !aud.parentElement.closest('button'), audShown: onScreenEl(aud),
      waveFlat: !cols || Math.max(...cols) - Math.min(...cols) < 0.2, bursts: cols ? n8Bursts(cols) : 0, cols: cols ? cols.filter((_, i) => i % 6 === 0).map(x => +x.toFixed(2)) : null }; }
  const ids = Object.keys(out), v = Object.values(out), differ = (f) => new Set(v.map(f)).size === v.length;
  const ok = ids.join() === 'warm-keys,deep-pulse,air-texture' && v.every(x => x.thumb && x.thumb.lit > 0.95 && x.thumb.spread > 12 && x.thumbShown && x.waveShown && x.name && x.tags && !x.nameCut && !x.tagsCut && x.audOwn && x.audShown && !x.waveFlat)
    && differ(x => x.thumb && x.thumb.rgb.join()) && differ(x => x.cols && x.cols.join()) && out['warm-keys'].bursts === 2 && out['deep-pulse'].bursts === 4 && out['air-texture'].bursts === 1;
  return { pass: ok && allDrawn, W: innerWidth, cards: out, presetsDrawn: drawn.map(d => d.id + (d.ok ? '' : ' (not drawn)')), allDrawn }; }
// Grounded, Radiant and Dreamlike sit on one row, whole, each in its own colour. With none pressed the featured cards are
// the picture's three; a feeling shows three presets of that feeling; pressing it again brings the three back.
export async function n8Chips() { await settle(1200);
  const chips = [...document.querySelectorAll('.feel-filters .feel')], shownIds = () => [...document.querySelectorAll('#featPresets .feat-card')].filter(c => onScreenEl(c.querySelector('.feat-apply'))).map(c => c.dataset.preset);
  const feelOf = id => (document.querySelector(`#featPresets .feat-card[data-preset="${id}"]`) || {}).dataset?.feel;
  const tops = chips.map(c => Math.round(c.getBoundingClientRect().top)), whole = chips.every(c => onScreenEl(c) && c.scrollWidth <= c.clientWidth + 0.5);
  const borders = chips.map(c => getComputedStyle(c).borderTopColor), pressed = () => chips.filter(c => c.getAttribute('aria-pressed') === 'true').map(c => c.dataset.feel);
  const byFeel = f => chips.find(c => c.dataset.feel === f), DEF = 'warm-keys,deep-pulse,air-texture';
  const d0 = shownIds().join(), p0 = pressed().join();
  byFeel('radiant').click(); await settle(300); const r = shownIds(), pr = pressed().join();
  byFeel('radiant').click(); await settle(300); const back = shownIds().join(), pb = pressed().join();
  byFeel('dreamlike').click(); await settle(300); const dr = shownIds();
  const ok = chips.length === 3 && new Set(tops).size === 1 && whole && new Set(borders).size === 3 && d0 === DEF && p0 === ''
    && r.length === 3 && r.every(id => feelOf(id) === 'radiant') && pr === 'radiant' && back === DEF && pb === ''
    && dr.length === 3 && dr.every(id => feelOf(id) === 'dreamlike');
  return { pass: ok, W: innerWidth, rowTops: tops, whole, borders, atLoad: d0, pressedAtLoad: p0, radiant: r, backToDefault: back, dreamlike: dr }; }
// Search finds presets by name or tags (and still filters the vibe tiles); nothing found says so. The clear-filters icon
// is disabled while nothing is filtered, and one press clears the search and the feeling and brings the picture's three back.
export async function n8Search() { await settle(1200);
  const q = $('sndSearch'), clr = $('sndClear'); if (!clr) return { pass: false, why: 'no clear-filters button in the Sounds header' };
  const shown = () => [...document.querySelectorAll('#featPresets .feat-card')].filter(c => !c.hidden && onScreenEl(c.querySelector('.feat-apply'))).map(c => c.dataset.preset);
  const tiles = () => [...document.querySelectorAll('#vgrid .vtile')].filter(t => t.style.display !== 'none').length;
  const type = async v => { q.value = v; q.dispatchEvent(new Event('input', { bubbles: true })); await settle(250); };
  const off0 = clr.disabled, t0 = tiles();
  await type('pulse'); const pulse = shown(), on1 = !clr.disabled, tPulse = tiles();
  await type('bell'); const bell = shown();
  await type('zzz'); const none = shown(), say = ($('featNone') && onScreenEl($('featNone'))) ? $('featNone').textContent : '';
  await type(''); document.querySelector('.feel-filters .feel[data-feel="radiant"]').click(); await settle(250); const on2 = !clr.disabled;
  clr.click(); await settle(300);
  const after = { search: q.value, pressed: [...document.querySelectorAll('.feel-filters .feel')].filter(c => c.getAttribute('aria-pressed') === 'true').length, shown: shown().join(), off: clr.disabled };
  const ok = off0 && pulse.join() === 'deep-pulse' && on1 && bell.join() === 'soft-bells' && none.length === 0 && /zzz/.test(say) && on2
    && t0 > 0 && tPulse >= 1 && tPulse < t0 && after.search === '' && after.pressed === 0 && after.shown === 'warm-keys,deep-pulse,air-texture' && after.off;
  return { pass: ok, disabledAtLoad: off0, pulse, bell, none, saysNone: say, vibeTiles: [t0, tPulse], enabledWhileFiltered: [on1, on2], afterClear: after }; }
// rc.18 (2026-12-15, seen on the iPhone): the Sounds rail's footer ("Local project · saved on this device") is sticky at the
// rail's bottom, but on a phone every panel has 8 px of bottom padding, and a sticky footer stops at the padding, so the
// list scrolled on through an 8 px strip below it: on the iPhone the Project intention title showed there, cut in half.
// The footer sits on the rail's edge, and no text of the list is drawn below it, at any scroll.
export async function n8SoundsFootFlush() { await settle(600);
  const vis = e => !!e && e.getClientRects().length > 0;
  if (innerWidth < 768) { const tab = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Sounds' && vis(b) && b.getBoundingClientRect().top > innerHeight * 0.6);
    if (!tab) return { pass: false, why: 'no Sounds tab at the bottom' }; tab.click(); await settle(600); }
  const br = $('browser'), f = $('sndFoot'); if (!vis(br) || !vis(f)) return { pass: false, why: 'the Sounds rail or its footer is not shown' };
  const edge = () => Math.round(br.getBoundingClientRect().bottom - parseFloat(getComputedStyle(br).borderBottomWidth)), steps = [];
  for (const st of [0, 160, 420, 900]) { br.scrollTop = st; await settle(120);
    const fb = f.getBoundingClientRect().bottom, e = edge();
    const below = [...br.querySelectorAll('*')].filter(x => !f.contains(x) && x.children.length === 0 && x.textContent.trim() && vis(x))
      .filter(x => { const q = x.getBoundingClientRect(); return Math.min(q.bottom, e) - Math.max(q.top, fb) > 0.5; }).map(x => x.textContent.trim().slice(0, 30));   // drawn in the strip between the footer and the edge
    steps.push({ scrollTop: br.scrollTop, gap: Math.round(e - fb), textBelowFoot: below }); }
  br.scrollTop = 0;
  return { pass: steps.every(s => Math.abs(s.gap) <= 1 && !s.textBelowFoot.length), vp: innerWidth + 'x' + innerHeight, steps }; }
// rc.18 (2026-12-15): no two elements share an id. Since S8 (2026-11-03) the Sounds rail's intention card and the Play
// view's intention section were both intentCard / intentTitle, so the Play section's aria-labelledby named the rail's
// title and Finish's route to Direction scrolled to the rail card, not the section in the view it had just opened.
export async function n8IdsUnique() { await settle(600);
  const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(400);
  const seen = {}; for (const e of document.querySelectorAll('[id]')) seen[e.id] = (seen[e.id] || 0) + 1;
  const dup = Object.entries(seen).filter(([, n]) => n > 1).map(([id, n]) => id + ' x' + n);
  const lab = [...document.querySelectorAll('[aria-labelledby]')].flatMap(e => e.getAttribute('aria-labelledby').split(/\s+/).filter(id => !document.getElementById(id)).map(id => (e.id || e.tagName) + ' -> ' + id));
  return { pass: !dup.length && !lab.length, ids: Object.keys(seen).length, duplicated: dup, labelledByNothing: lab }; }
// rc.18 (Dec 15): a long message uses the window's width, up to its cap. The toast sat at left 50%, so its width could
// never pass half the window: on a phone a 197 px column four lines tall, which at 660 px reached the open sheet. Measured
// with the suite's long message on the screen as loaded: as wide as min(528, window - 32) allows, within 2 px, and so at
// most two lines at 390 px.
export async function n8ToastWide() { await settle(800);
  const msg = 'Groove built across every section. The kick is on the floor; one Undo puts it back.';
  S().toast(msg); await settle(450);
  const t = document.querySelector('#toast.show'); if (!t) return { pass: false, why: 'no toast showing' };
  const r = t.getBoundingClientRect(), cap = Math.min(528, innerWidth - 32), lh = parseFloat(getComputedStyle(t).lineHeight) || 18,
    pad = parseFloat(getComputedStyle(t).paddingTop) + parseFloat(getComputedStyle(t).paddingBottom) + 2, lines = Math.round((r.height - pad) / lh);
  return { pass: r.width >= cap - 2 && r.left >= 0 && r.right <= innerWidth, W: innerWidth, width: Math.round(r.width), cap, lines, rect: [r.left, r.top, r.right, r.bottom].map(Math.round) }; }
// rc.18 (Dec 15): on a phone the toast rides above the bottom bar (Play, Record, Export, Ask, the four tabs), the only copy
// of the transport, as styles.css already asked of the desk's dock row; its lane was the desk's, 80 px up, and covered the
// top of Play and Export. Short and long messages, 4 px clear of the bar at least.
export async function n8ToastOverBar() { await settle(800);
  const bar = $('phoneBar'); if (!bar || !bar.getClientRects().length) return { pass: false, why: 'no phone bar on screen' };
  const out = [];
  for (const msg of ['Saved.', 'Groove built across every section. The kick is on the floor; one Undo puts it back.']) {
    S().toast(msg); await settle(450); const t = document.querySelector('#toast.show'); if (!t) return { pass: false, why: 'no toast showing' };
    const r = t.getBoundingClientRect(), b = bar.getBoundingClientRect(); out.push({ msg: msg.slice(0, 12), toastBottom: Math.round(r.bottom), barTop: Math.round(b.top), clear: Math.round(b.top - r.bottom) }); }
  return { pass: out.every(o => o.clear >= 4), out }; }
// rc.18 (Dec 15): "Target 47 · Measured 47" keeps 6 px from the controls above and below it across the whole card, not only
// where its words end. In the 1440 column it sat 2.5 px under the Preserve locks and passed the layout rule only because its
// last word stopped 6 px short of Melody; with a Mac's scroll bars showing (the column 16 px narrower) it ran under Melody.
// Measured in the column, the sheet and the phone's Aura tab, on the screen as loaded (the drawn part of a slider: 18 px).
export async function n8MeterClear() { await settle(900);
  if (innerWidth < 481) { const t = document.querySelector('#phoneTabs [data-p="aura"]'); if (t) { t.click(); await settle(450); } } else await openPanel();
  const m = $('drMeter'), card = $('drSecCard'); if (!m || !card || !shown(m)) return { pass: false, why: 'no shape meter on screen' };
  const rg = document.createRange(); rg.selectNodeContents(m); const t = rg.getBoundingClientRect(), c = card.getBoundingClientRect();
  const drawn = e => { const r = e.getBoundingClientRect(); if (e.matches('input[type=range]')) { const y = (r.top + r.bottom) / 2; return { top: y - 9, bottom: y + 9 }; } return r; };
  const ctrls = [...card.querySelectorAll('button, input, select, [role=note].lock, .lock')].filter(shown).map(e => ({ id: e.id || e.getAttribute('aria-label') || e.tagName, r: drawn(e) }));
  const above = ctrls.filter(x => x.r.bottom <= t.top + 1).map(x => ({ id: x.id, gap: +(t.top - x.r.bottom).toFixed(1) })).sort((a, b) => a.gap - b.gap)[0];
  const below = ctrls.filter(x => x.r.top >= t.bottom - 1).map(x => ({ id: x.id, gap: +(x.r.top - t.bottom).toFixed(1) })).sort((a, b) => a.gap - b.gap)[0];
  const ok = g => !g || g.gap >= 6;
  return { pass: ok(above) && ok(below) && t.width > 0, W: innerWidth, text: m.textContent.trim().slice(0, 40), above, below }; }
// rc.18 (Dec 15): the phone has no keyboard, so its "…" sheet shows no keyboard hints (⌘S, ⇧⌘S, "?" beside Save, Save As,
// Help); on the iPhone they sat on every row as if a key would do it. The desk keeps them (n7ShortcutHints). Opened by the
// phone's own "…" button; fails when the sheet does not open or holds no rows (that proves nothing).
export async function n8PhoneNoKeys() { await settle(600);
  const more = [...document.querySelectorAll('button')].find(b => /more actions/i.test(b.getAttribute('aria-label') || '') && shown(b));
  if (!more) return { pass: false, why: 'no "…" button on the phone' };
  more.click(); await settle(500);
  const rows = [...document.querySelectorAll('.msrow, #projmenu .projmi')].filter(shown);
  const keys = rows.flatMap(r => [...r.querySelectorAll('kbd')].filter(shown).map(k => (r.getAttribute('aria-label') || r.textContent.trim().slice(0, 20)) + ' ' + k.textContent));
  return { pass: rows.length > 5 && !keys.length, rows: rows.length, keys }; }
// rc.18 (Dec 15): the editors that are cards (Lyrics, Vocal coach, Perform and the song tools under it) sit inside the
// Studio's editor host, not on its edge. The band style gives a card no sides (the page it was built for had them), so in
// the host "The words", "Vocal Coach" and "Perform" began on its left border, the lyric box ran border to border, and
// Perform drew an empty 16 px strip (its own top line) under the host's. Every line of text and every control keeps 8 px
// from the host's sides, and the first card draws no top line of its own. Opened by each editor's own tab.
export async function n8EditorInset() { await settle(700);
  if (innerWidth < 481) { const t = document.querySelector('#phoneTabs [data-p="mix"]'); if (t) { t.click(); await settle(400); } }
  const host = $('studioEdHost'), out = {};
  for (const ed of ['lyrics', 'coach', 'perform']) {
    const tab = document.querySelector('#studioETabs [data-ed="' + ed + '"]'); if (!tab) return { pass: false, why: 'no ' + ed + ' tab' };
    tab.click(); await settle(450); host.scrollTop = 0; await settle(100);
    const h = host.getBoundingClientRect(), hc = getComputedStyle(host), inL = h.left + parseFloat(hc.borderLeftWidth), inR = h.right - parseFloat(hc.borderRightWidth);
    let minL = Infinity, minR = Infinity, what = '';
    const tw = document.createTreeWalker(host, NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeValue.trim() ? 1 : 2 });
    const rects = [];
    for (let n; (n = tw.nextNode());) { const el = n.parentElement, eb = el.getBoundingClientRect(); if (!shown(el) || eb.width <= 1 || eb.height <= 1) continue; /* a 1 px label for screen readers is not seen */ const rg = document.createRange(); rg.selectNodeContents(n); for (const r of rg.getClientRects()) if (r.width > 1) rects.push([r, n.nodeValue.trim().slice(0, 20)]); }
    for (const c of host.querySelectorAll('button, input, select, textarea')) if (shown(c)) rects.push([c.getBoundingClientRect(), c.id || c.tagName]);
    for (const [r, nm] of rects) { if (r.left - inL < minL) { minL = r.left - inL; what = nm; } minR = Math.min(minR, inR - r.right); }
    const first = host.firstElementChild, topLine = first ? parseFloat(getComputedStyle(first).borderTopWidth) : 0;
    out[ed] = { left: +minL.toFixed(1), right: +minR.toFixed(1), nearestLeft: what, firstCardTopLine: topLine, items: rects.length }; }
  return { pass: Object.values(out).every(o => o.items > 2 && o.left >= 8 && o.right >= 8 && o.firstCardTopLine === 0), W: innerWidth, out }; }
// rc.18 (Dec 15): a dialog's own action is on screen when it opens. At 1440 x 700 (a MacBook's Safari) Create something
// scrolled 736 px of questions in 538 and put "Create it" and "Not now" under its edge; Make a beat the same. The action row
// stays at the card's foot as the questions scroll, and is wholly inside the card and the window. Opened from the project
// menu (the phone's "…" sheet), as a person does (Create through the Welcome's "Answer four questions" door); fails if either does not open.
export async function n8DialogActsShown() { await settle(700);
  const phone = document.body.classList.contains('phonedash'), out = {};
  const openFrom = async label => { const btn = phone ? [...document.querySelectorAll('button')].find(b => /more actions/i.test(b.getAttribute('aria-label') || '') && shown(b)) : $('projMenuBtn');
    if (!btn) return false; btn.click(); await settle(400);
    const it = [...document.querySelectorAll('.msrow, #projmenu .projmi, [role=menuitem]')].find(e => shown(e) && e.textContent.trim().startsWith(label));
    if (!it) return false; it.click(); await settle(600); return true; };
  for (const [label, sheet, go] of [['Start something new', 'createSheet', 'crGo'], ['Make a beat', 'beatSheet', 'bsGo']]) {
    let opened = await openFrom(label);   // Start something new opens the Welcome; Create is its own button there
    if (opened && sheet === 'createSheet') { const c = document.querySelector('#welcome .wchip[data-w="create"]'); if (c) { c.scrollIntoView({ block: 'nearest' }); await settle(250); } opened = !!c && shown(c); if (opened) { c.click(); await settle(600); } }
    const s = $(sheet), b = $(go), card = s && s.querySelector('.wcard');
    if (!opened || !s || !s.classList.contains('on') || !b || !card) { out[sheet] = { opened: false }; continue; }
    const r = b.getBoundingClientRect(), c = card.getBoundingClientRect();
    out[sheet] = { opened: true, button: [Math.round(r.top), Math.round(r.bottom)], card: [Math.round(c.top), Math.round(c.bottom)], H: innerHeight, scrolls: card.scrollHeight > card.clientHeight + 1,
      inView: r.top >= c.top - 0.5 && r.bottom <= c.bottom + 0.5 && r.bottom <= innerHeight && r.top >= 0, onTop: (() => { const h = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return !!h && (h === b || b.contains(h)); })() };
    const x = s.querySelector('.wclose'); if (x) x.click(); else document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await settle(400); }
  return { pass: Object.values(out).length === 2 && Object.values(out).every(o => o.opened && o.inView && o.onTop), W: innerWidth, out }; }
// rc.18 (Dec 15): Settings' "Sing in" rows line up. Each row's controls start on one line and end on its right edge: on
// the desk Key, Mode, Sound and Sub stopped at 150 px beside a chord menu the full column wide, and on a phone each control
// sat where flex pushed it ("A" in mid-row, sliders 96 px at three different places). Opened by Settings in the Shape panel
// (the phone's Aura tab), as a person does.
export async function n8SettingsAligned() { await settle(700);
  if (innerWidth < 481) { const t = document.querySelector('#phoneTabs [data-p="aura"]'); if (t) { t.click(); await settle(400); } }
  else if (!shown($('drSettings')) && $('saShape') && shown($('saShape'))) { $('saShape').click(); await settle(500); }
  const st = $('drSettings'); if (!st) return { pass: false, why: 'no Settings button' };
  st.scrollIntoView({ block: 'nearest' }); await settle(150); if (!shown(st)) return { pass: false, why: 'Settings not on screen' };
  st.click(); await settle(500);
  const kb = $('keybar'); kb.scrollIntoView({ block: 'start' }); await settle(200);
  const rows = [...kb.querySelectorAll(':scope > .g')].filter(g => g.getClientRects().length);
  const firsts = [], ends = [], out = [];
  for (const g of rows) { const cs = [...g.querySelectorAll(':scope > select, :scope > input[type=range]')].filter(c => c.getClientRects().length); if (!cs.length) continue;
    const gr = g.getBoundingClientRect(), a = cs[0].getBoundingClientRect(), z = cs[cs.length - 1].getBoundingClientRect();
    firsts.push(a.left); ends.push(gr.right - z.right); out.push(cs.map(c => c.id).join('+') + ' starts ' + Math.round(a.left) + ' ends ' + Math.round(gr.right - z.right) + ' from the edge'); }
  const spread = firsts.length ? Math.max(...firsts) - Math.min(...firsts) : Infinity;
  return { pass: rows.length >= 6 && out.length >= 6 && spread <= 1 && ends.every(e => Math.abs(e) <= 1), W: innerWidth, startSpread: +spread.toFixed(1), rows: out }; }
// rc.18 (Philip, Dec 15, a photo of his iPhone: "Dont forget to fix this CTA"): the phone top bar's last item sits at the
// bar's right end, as far in from it as the emblem is from the left; on a phone held upright that item is ⋯; its dots are
// centred in the button, and the button is a 44 px target. ⋯ stood 60.6 px in against the emblem's 13 at 393 px (the bar
// kept the desk's empty third column and centred its middle one), its dots were a 14 px text glyph whose line sat 6 px
// above the button's middle, and on a landscape phone (Play · Record · ⋯ · the Key/Meter/Pos line) the group ended 110 px
// in and ⋯ was 40 px tall, under the landscape rule's own 44. Measured: the mark (the button's first element, else its
// text's line) against the button's box, and the bar's last item against the bar's border box.
export async function n8MoreAtEnd() { await settle(500);
  const m = $('mMore'), x = document.querySelector('.xport'), em = document.querySelector('.xport .emblem'), mid = $('xmid');
  if (!m || !x || !em || !mid || !shown(m)) return { pass: false, why: 'no ⋯ / top bar / emblem on screen', W: innerWidth };
  const b = m.getBoundingClientRect(), xr = x.getBoundingClientRect(), er = em.getBoundingClientRect();
  const items = [...mid.children].filter(c => { const r = c.getBoundingClientRect(); return r.width > 0 && r.height > 0; }), last = items.reduce((a, c) => c.getBoundingClientRect().right > a.getBoundingClientRect().right ? c : a, items[0]);
  let k = m.firstElementChild ? m.firstElementChild.getBoundingClientRect() : null;
  if (!k) { const rg = document.createRange(); rg.selectNodeContents(m); k = rg.getBoundingClientRect(); }
  const left = er.left - xr.left, right = xr.right - last.getBoundingClientRect().right, dx = (k.left + k.right) / 2 - (b.left + b.right) / 2, dy = (k.top + k.bottom) / 2 - (b.top + b.bottom) / 2;
  const r1 = v => +v.toFixed(1), upright = innerWidth < 768;
  return { pass: Math.abs(left - right) <= 1 && (!upright || last === m) && Math.abs(dx) <= 0.5 && Math.abs(dy) <= 0.5 && k.width >= 16 && b.width >= 44 && b.height >= 44,
    W: innerWidth, emblemIn: r1(left), lastIn: r1(right), last: last.id || last.className, markOff: [r1(dx), r1(dy)], markW: r1(k.width), button: [r1(b.width), r1(b.height)] }; }
// The Project intention card shows the intention and what Aura keeps (from Preserve: the voice always, the melody while
// its lock is on); the pencil edits it, Enter keeps it in the project, Undo takes it back.
export async function n8Intention() { await settle(1000);
  const card = $('intentCard'), text = $('intentText'), keep = $('intentKeep'), pen = $('intentEdit'), lock = $('drLockMelody');
  if (!card || !text || !keep || !pen) return { pass: false, why: 'no intention card with its text, Keep line and pencil' };
  const shownCard = onScreenEl(pen) && onScreenEl(text), k0 = keep.textContent.trim();
  lock.click(); await settle(250); const k1 = keep.textContent.trim(); lock.click(); await settle(250); const k2 = keep.textContent.trim();
  const t0 = text.textContent.trim(); pen.click(); await settle(250); const ed = document.activeElement, editing = !!ed && ed.id === 'dashIntent' && onScreenEl(ed);
  if (!editing) return { pass: false, why: 'the pencil did not open the intention for editing', active: ed && (ed.id || ed.tagName), keep: [k0, k1, k2] };
  ed.value = 'Late-night confession, one big release'; ed.dispatchEvent(new Event('input', { bubbles: true })); key('Enter', { target: ed }); await settle(600);
  const t1 = text.textContent.trim(), saved = S().snapshot().includes('Late-night confession, one big release'), closed = !onScreenEl($('dashIntent'));
  $('undoX').click(); await settle(500); const t2 = text.textContent.trim();
  return { pass: shownCard && k0 === 'Keep: vocal + main melody' && k1 === 'Keep: vocal' && k2 === k0 && t1 === 'Late-night confession, one big release' && saved && closed && t2 === t0,
    keep: [k0, k1, k2], before: t0, after: t1, savedInProject: saved, editorClosed: closed, afterUndo: t2 }; }
// From 1120 to 1399 px the Sounds column is an icon rail (at most 64 px), so the arrangement starts near the left edge
// (it started past 230 px). Its Sounds icon opens the whole panel over the arrangement with the search focused and the
// cards on screen; Escape closes it. Its Import and Record do what the panel's buttons do.
export async function n8IconRail() { await settle(1000);
  const rail = $('sndRail'); if (!rail) return { pass: false, why: 'no Sounds rail' };
  // The rail's three icons (its unfold chevron shows only from 1400 px, where there is a column to unfold to).
  const btns = ['railSounds', 'railImport', 'railRecord'].map(id => { const b = $(id); return { id, label: (b && b.getAttribute('aria-label')) || '', on: onScreenEl(b) }; });
  const railW = Math.round(rail.getBoundingClientRect().width), closedAtLoad = !onScreenEl($('sndSearch')), arrLeft = Math.round($('studioArr').getBoundingClientRect().left);
  // Painted in the panels' layer: the page's background field (fixed, z-index 0) paints over anything unpositioned, and hid
  // the rail's panel and its Sounds icon while every box and hit-test said they were there. Same layer as the work area.
  const layer = e => { const c = getComputedStyle(e); return c.position === 'static' ? 'unpositioned' : c.zIndex; }, wk = document.querySelector('main.work');
  const sameLayer = layer(rail) !== 'unpositioned' && layer(rail) === layer(wk);
  $('railSounds').click(); await settle(600);
  const cards = [...document.querySelectorAll('#featPresets .feat-card')].filter(c => !c.hidden);
  const opened = onScreenEl($('sndSearch')) && cards.length === 3 && cards.every(c => onScreenEl(c.querySelector('.feat-apply'))), focused = document.activeElement === $('sndSearch');
  key('Escape', { target: document.activeElement || document.body }); await settle(600); const closed = !onScreenEl($('sndSearch'));
  const pick = { el: null }, IC = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type === 'file') { pick.el = this; return; } return IC.call(this); };
  try { $('railImport').click(); await settle(300); } finally { HTMLInputElement.prototype.click = IC; }
  $('railRecord').click(); await settle(700); const lyr = document.querySelector('#studioETabs .etab[data-ed="lyrics"]'), lyricsOpen = !!lyr && lyr.getAttribute('aria-selected') === 'true';
  if ($('recX') && $('recX').classList.contains('on')) { $('recX').click(); await settle(300); }
  const ok = railW <= 64 && sameLayer && btns.length >= 3 && btns.every(b => b.label && b.on) && closedAtLoad && arrLeft < 120 && opened && focused && closed && !!pick.el && lyricsOpen;
  return { pass: ok, W: innerWidth, railW, railLayer: layer(rail), workLayer: layer(wk), buttons: btns, closedAtLoad, arrangementLeft: arrLeft, opened, searchFocused: focused, escapeClosed: closed, importPicker: !!pick.el, recordOpensLyrics: lyricsOpen }; }
// From 1400 px the Sounds header's chevron folds the column to the rail (the arrangement takes the room) and the rail's
// own chevron unfolds it; the choice is kept across a reload.
export async function n8CollapseSet() { await settle(1000);
  const chev = $('sndCollapse'); if (!chev || !onScreenEl(chev)) return { pass: false, why: 'no chevron in the Sounds header' };
  const w0 = Math.round($('browser').getBoundingClientRect().width), a0 = Math.round($('studioArr').getBoundingClientRect().width);
  chev.click(); await settle(500);
  const rail = $('sndRail'), railW = rail ? Math.round(rail.getBoundingClientRect().width) : 0, a1 = Math.round($('studioArr').getBoundingClientRect().width), searchGone = !onScreenEl($('sndSearch'));
  const exp = $('railExpand'), expOn = onScreenEl(exp);
  sessionStorage.setItem('n8fold', JSON.stringify({ w0, a0, railW, a1 }));
  return { pass: w0 > 180 && railW > 0 && railW <= 64 && a1 >= a0 + 100 && searchGone && expOn && chev.getAttribute('aria-expanded') === 'false', columnBefore: w0, arrangementBefore: a0, railW, arrangementAfter: a1, searchGone, unfoldShown: expOn }; }
export async function n8CollapseKept() { await settle(1200);
  const rail = $('sndRail'), railW = rail ? Math.round(rail.getBoundingClientRect().width) : 0, kept = railW > 0 && railW <= 64 && !onScreenEl($('sndSearch'));
  const exp = $('railExpand'); if (exp) { exp.click(); await settle(500); }
  const after = { search: onScreenEl($('sndSearch')), columnW: Math.round($('browser').getBoundingClientRect().width), railW: rail ? Math.round(rail.getBoundingClientRect().width) : 0 };
  const back = after.search && after.columnW > 180 && after.railW === 0;
  return { pass: kept && back, keptAfterReload: kept, unfolded: back, after, before: JSON.parse(sessionStorage.getItem('n8fold') || 'null') }; }
// "Local project" sits at the foot of the Sounds column, on screen without scrolling (it sat under Import and Record,
// mid-column, with the older ways in below it).
export async function n8Foot() { await settle(1000);
  const lp = $('localPill'), br = $('browser'); if (!lp) return { pass: false, why: 'no Local project line' };
  const b = br.getBoundingClientRect(), r = lp.getBoundingClientRect(), gap = Math.round(b.bottom - r.bottom);
  return { pass: onScreenEl(lp) && /Local project/.test(lp.textContent) && gap >= 0 && gap <= 16 && r.top > $('dashRecord').getBoundingClientRect().bottom,
    shown: onScreenEl(lp), text: lp.textContent.trim(), gapToColumnFoot: gap }; }
// The Sounds block's parts (search, feelings, heading, cards, intention, buttons) stack without overlapping, at least 6 px
// apart. (Studio's display:block outranked its flex and the first card rode over "Featured presets".)
export async function n8Spacing() { await settle(1000);
  const parts = [...$('soundsChrome').children].filter(e => !e.hidden && !e.classList.contains('visually-hidden') && e.getBoundingClientRect().height > 2).map(e => ({ id: e.id || e.className, r: e.getBoundingClientRect() }));
  const gaps = parts.slice(1).map((p, i) => ({ between: parts[i].id + ' / ' + p.id, gap: Math.round(p.r.top - parts[i].r.bottom) }));
  return { pass: parts.length >= 6 && gaps.every(g => g.gap >= 6), parts: parts.length, gaps }; }

// ---- S9: the arrangement's ruler and view (13.9.0-rc.7), as in docs/mockups/studio-dashboard-target.png ----
// Every track row is 36 px (it was 44), so more of the song's tracks fit.
export async function n9RowHeight() { await settle(900);
  const rows = [...document.querySelectorAll('#saLanes .sa-lane')].map(r => Math.round(r.getBoundingClientRect().height * 10) / 10);
  return { pass: rows.length >= 6 && rows.every(h => Math.abs(h - 36) <= 1), rows }; }
// A bar ruler above the sections: its numbers start at 1, sit over the lanes' bar lines (±1 px), are at least 24 px
// apart, and there is a tick for every bar of the song.
const n9Used = () => Math.max(8, (JSON.parse(S().snapshot()).song || []).reduce((m, v, i) => (v != null ? i + 1 : m), 0));
// Read on the song as it loads (8 bars) and again at 32 bars, where at 1440 the numbers must thin out to stay apart.
function n9ReadRuler() { const ru = $('saRuler');
  const used = n9Used(), body = document.querySelector('#saLanes .sa-lane-body').getBoundingClientRect(), barX = b => body.left + (b - 1) / used * body.width;
  const labels = [...ru.querySelectorAll('.sa-rbar')].map(e => ({ n: +e.textContent, x: e.getBoundingClientRect().left }));
  const placed = labels.every(l => Math.abs(l.x - barX(l.n)) <= 1), apart = labels.slice(1).every((l, i) => l.x - labels[i].x >= 24);
  const ticks = ru.querySelectorAll('.sa-rtick').length, above = ru.getBoundingClientRect().bottom <= $('saSecs').getBoundingClientRect().top + 1;
  return { ok: labels.length >= 2 && labels[0].n === 1 && placed && apart && ticks === used && above && onScreenEl(ru),
    bars: used, every: labels.length > 1 ? labels[1].n - labels[0].n : null, labels: labels.map(l => l.n + '@' + Math.round(l.x)).slice(0, 10), lanesStartAt: Math.round(body.left), placed, apart, ticks, above }; }
export async function n9Ruler() { await settle(900);
  if (!$('saRuler')) return { pass: false, why: 'no ruler' };
  const short = n9ReadRuler(); S().songResizeBlock(0, 32); await settle(600); const long = n9ReadRuler();
  return { pass: short.ok && long.ok && short.bars === 8 && long.bars === 32, short, long }; }
// Zoom: the slider at 4× makes the lane bodies 4× as wide as at Fit (±2 %); the arrangement scrolls sideways; the track
// names stay where they are as it scrolls; the ruler, sections, energy and lanes stay aligned (±1 px at bar 5). Fit
// returns to the whole song with no sideways scroll; + widens and − narrows.
export async function n9ZoomFit() { await settle(900);
  const z = $('saZoom'), fit = $('saFit'), zin = $('saZoomIn'), zout = $('saZoomOut'), arr = $('studioArr');
  if (!z || !fit || !zin || !zout) return { pass: false, why: 'no zoom slider, − and +, or Fit' };
  const shown = [z, fit, zin, zout].every(onScreenEl), title = /Arrangement/.test(($('saBar') || arr).textContent);
  const body = () => document.querySelector('#saLanes .sa-lane-body').getBoundingClientRect(), used = n9Used();
  const setZ = async v => { z.value = String(v); z.dispatchEvent(new Event('input', { bubbles: true })); await settle(350); };
  const b0 = body().width, hd0 = document.querySelector('#saLanes .sa-lane-hd').getBoundingClientRect().left;
  await setZ(4); const b4 = body().width, scrolls = arr.scrollWidth > arr.clientWidth + 1;
  arr.scrollLeft = 300; await settle(250); const hd1 = document.querySelector('#saLanes .sa-lane-hd').getBoundingClientRect().left, scrolled = arr.scrollLeft;
  const bb = body(), at5 = bb.left + 4 / used * bb.width, lab5 = [...$('saRuler').querySelectorAll('.sa-rbar')].find(e => e.textContent === '5');
  const secs = $('saSecs').getBoundingClientRect(), en = $('saEnergyCanvas').getBoundingClientRect();
  const align = { ruler: lab5 ? Math.round(lab5.getBoundingClientRect().left - at5) : null, sectionsLeft: Math.round(secs.left - bb.left), sectionsWidth: Math.round(secs.width - bb.width),
    energyAt5: Math.round(en.left + 4 / used * en.width - at5) };
  fit.click(); await settle(400); const bf = body().width, fitted = arr.scrollWidth <= arr.clientWidth + 1 && arr.scrollLeft === 0;
  zin.click(); await settle(350); const bIn = body().width; zout.click(); await settle(350); const bOut = body().width;
  const ok = shown && title && Math.abs(b4 / b0 - 4) <= 0.08 && scrolls && scrolled > 0 && Math.abs(hd1 - hd0) <= 1 && align.ruler !== null && Math.abs(align.ruler) <= 1
    && Math.abs(align.sectionsLeft) <= 1 && Math.abs(align.sectionsWidth) <= 2 && Math.abs(align.energyAt5) <= 1 && Math.abs(bf - b0) <= 1 && fitted && bIn > b0 * 1.2 && Math.abs(bOut - b0) <= 1;
  return { pass: ok, controlsShown: shown, title, fitWidth: Math.round(b0), at4x: Math.round(b4), ratio: +(b4 / b0).toFixed(3), scrolls, namesMoved: Math.round(hd1 - hd0), align, afterFit: Math.round(bf), fitted, plus: Math.round(bIn), thenMinus: Math.round(bOut) }; }
// Zoomed in (4×) while playing, the view scrolls so the playhead stays on screen (at 160 BPM, 4 s in, it is about 2.6
// bars along: ~900 px into a 2800 px song shown ~700 px at a time).
export async function n9PlayheadFollows() { await settle(900);
  const bpm = $('bpm'); bpm.value = '160'; bpm.dispatchEvent(new Event('input', { bubbles: true })); bpm.dispatchEvent(new Event('change', { bubbles: true }));
  const z = $('saZoom'); if (!z) return { pass: false, why: 'no zoom' }; z.value = '4'; z.dispatchEvent(new Event('input', { bubbles: true })); await settle(400);
  const arr = $('studioArr'); arr.scrollLeft = 0; $('play').click(); await settle(4000);
  const a = arr.getBoundingClientRect(), p = $('saPlayhead').getBoundingClientRect(), x = p.left + p.width / 2;
  const inView = x >= a.left + 128 && x <= a.right, scrolled = arr.scrollLeft; $('play').click(); await settle(300);
  return { pass: inView && scrolled > 0, playheadX: Math.round(x), view: [Math.round(a.left), Math.round(a.right)], scrolledBy: Math.round(scrolled) }; }
// Snap (Bar, Beat, Step, Off) decides how far a take moves when dragged: 1.3 bars of drag moves it 1 bar (Bar), 1.25
// (Beat: 5.2 beats → 5), 1.3125 (Step: 20.8 steps → 21) or 1.3 (Off), keeping its own timing against the beat; each move
// is one step of the take's history. The choice is kept across a reload.
const n9pe = (type, x, y) => new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: 19, isPrimary: true });
export async function n9SnapSet() { await settle(900);
  const sel = $('saSnap'); if (!sel || !onScreenEl(sel)) return { pass: false, why: 'no Snap menu on screen' };
  const sr = 44100, buf = new AudioBuffer({ length: sr * 2, numberOfChannels: 1, sampleRate: sr }), ch = buf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = 0.2 * Math.sin(2 * Math.PI * 220 * i / sr);
  S().takeInstall(buf, 0); await settle(400);
  const bpm = +$('bpm').value, secBar = 240 / bpm, used = n9Used(), moved = {};
  for (const [opt, want] of [['bar', 1], ['beat', 1.25], ['step', 1.3125], ['off', 1.3]]) {
    sel.value = opt; sel.dispatchEvent(new Event('change', { bubbles: true })); await settle(200);
    const clip = document.querySelector('#saLanes .sa-lane[data-lane="voice"] .sa-clip') || document.querySelector('#saLanes .sa-clip.audio'); if (!clip) return { pass: false, why: 'no take on the Voice lane' };
    const r = clip.getBoundingClientRect(), body = clip.parentElement.getBoundingClientRect(), per = body.width / used, x = r.left + Math.min(20, r.width / 2), y = r.top + r.height / 2;
    const at0 = S().takeClips()[0].at, d0 = S().takeHistoryDepth().past;
    clip.dispatchEvent(n9pe('pointerdown', x, y)); window.dispatchEvent(n9pe('pointermove', x + per * 1.3, y)); await settle(120);
    window.dispatchEvent(n9pe('pointerup', x + per * 1.3, y)); await settle(350);
    const bars = (S().takeClips()[0].at - at0) / secBar; moved[opt] = { bars: +bars.toFixed(4), want, steps: S().takeHistoryDepth().past - d0 };
    S().takeUndoStep(); await settle(300); }
  sel.value = 'beat'; sel.dispatchEvent(new Event('change', { bubbles: true })); await settle(200);
  const ok = Object.values(moved).every(m => Math.abs(m.bars - m.want) <= (m.want === 1.3 ? 0.02 : 0.002) && m.steps === 1);
  return { pass: ok, moved }; }
export async function n9SnapKept() { await settle(1000); const sel = $('saSnap'); return { pass: !!sel && sel.value === 'beat', value: sel && sel.value }; }

// ---- S10: the arrangement's lanes and clips (13.9.0-rc.8), as in docs/mockups/studio-dashboard-target.png ----
// Each lane's colour, as the app has always drawn its clips (copied here by hand, not read from the app).
const N10_COLOR = { drums: 'rgb(240, 160, 75)', bass: 'rgb(45, 180, 160)', keys: 'rgb(165, 76, 255)', atmosphere: 'rgb(107, 140, 255)', melody: 'rgb(232, 200, 74)',
  voice: 'rgb(255, 107, 154)', double: 'rgb(245, 141, 184)', harmony: 'rgb(217, 107, 160)', texture: 'rgb(184, 160, 232)' };
const n10Unfold = async () => { const t = $('saVoiceFold'); if (t && t.getAttribute('aria-expanded') === 'false') { t.click(); await settle(300); } };
// Every head: the lane's colour edge, an icon in that colour, the name, M and S. The vocal lanes have a record-arm that
// arms that track; Melody a lock that is Preserve's Melody; Lead the voice badge (Aura never changes the voice).
export async function n10LaneHead() { await settle(900); await n10Unfold();
  const rows = [...document.querySelectorAll('#saLanes .sa-lane[data-lane]')], out = {};
  for (const r of rows) { r.scrollIntoView({ block: 'nearest' }); await settle(60);   // the lower rows sit below the fold; a singer scrolls to them
    const id = r.dataset.lane, hd = r.querySelector('.sa-lane-hd'), ico = hd && hd.querySelector('svg.lane-ico'), c = N10_COLOR[id];
    out[id] = { edge: hd && getComputedStyle(hd).borderLeftColor === c && parseFloat(getComputedStyle(hd).borderLeftWidth) >= 3, icon: !!ico && getComputedStyle(ico).color === c && onScreenEl(ico),
      name: !!hd && !!hd.querySelector('.nm') && onScreenEl(hd.querySelector('.nm')) && hd.querySelector('.nm').scrollWidth <= hd.querySelector('.nm').clientWidth + 0.5 /* whole, not "L…" */, ms: !!hd && [...hd.querySelectorAll('.ms button')].map(b => b.textContent.trim()).join() === 'M,S',
      arm: !!hd && !!hd.querySelector('button.arm') }; }
  const voxIds = ['voice', 'double', 'harmony'], armRight = Object.keys(out).every(id => out[id].arm === voxIds.includes(id));
  // arming Double arms Double (Record records there), and Lead takes it back
  const armOf = id => document.querySelector(`#saLanes .sa-lane[data-lane="${id}"] button.arm`);
  if (!armOf('double') || !armOf('voice')) return { pass: false, why: 'no record-arm on the vocal lanes', lanes: out };
  armOf('double').click(); await settle(300); const dblArmed = armOf('double').getAttribute('aria-pressed') === 'true' && armOf('voice').getAttribute('aria-pressed') === 'false' && /Double/.test($('recX').getAttribute('aria-label') || '');
  armOf('voice').click(); await settle(300); const leadBack = armOf('voice').getAttribute('aria-pressed') === 'true';
  // Melody's lock is Preserve's
  const mlk = () => document.querySelector('#saLanes .sa-lane[data-lane="melody"] .sa-lane-hd button.lk'), ml = mlk(), p0 = $('drLockMelody').getAttribute('aria-pressed');
  if (ml) { ml.click(); await settle(250); }   // the lanes redraw, so the lock is looked up again
  const p1 = $('drLockMelody').getAttribute('aria-pressed'), mlPressed = mlk() && mlk().getAttribute('aria-pressed'); if (mlk()) { mlk().click(); await settle(250); }
  const badge = document.querySelector('#saLanes .sa-lane[data-lane="voice"] .sa-lane-hd .lk.fixed');
  const ok = rows.length === 9 && Object.values(out).every(o => o.edge && o.icon && o.name && o.ms) && armRight && dblArmed && leadBack && !!ml && p1 !== p0 && mlPressed === p1 && !!badge && badge.tagName !== 'BUTTON';
  return { pass: ok, lanes: out, armOnVocalsOnly: armRight, armsDouble: dblArmed, leadBack, melodyLockIsPreserve: !!ml && p1 !== p0 && mlPressed === p1, voiceBadge: !!badge }; }
// The Voice group: Lead, Double and Harmony as three rows at load (Philip's three lanes, rc.12); its fold makes them one
// Voice row (the picture) that shows every track's takes, whose M mutes all three; unfolding brings the three back; the
// fold is kept across a reload.
const n10Rows = () => [...document.querySelectorAll('#saLanes .sa-lane[data-lane]')].map(r => r.dataset.lane);
export async function n10VoiceGroupSet() { await settle(900);
  const t = $('saVoiceFold'); if (!t || !onScreenEl(t)) { const lr = document.querySelector('#saLanes .sa-lane[data-lane="voice"]'); if (lr) lr.scrollIntoView({ block: 'nearest' }); await settle(100); }
  const fold = $('saVoiceFold'); if (!fold) return { pass: false, why: 'no fold on the Voice group' };
  const sr = 44100, mk = f => { const b = new AudioBuffer({ length: sr * 2, numberOfChannels: 1, sampleRate: sr }), c = b.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = 0.2 * Math.sin(2 * Math.PI * f * i / sr); return b; };
  S().voxSelect('vocals'); S().takeInstall(mk(220), 0); S().voxSelect('double'); S().takeInstall(mk(330), 1); S().voxSelect('vocals'); await settle(400);
  const rows0 = n10Rows(), three = ['voice', 'double', 'harmony'].every(id => rows0.includes(id)) && fold.getAttribute('aria-expanded') === 'true';
  fold.click(); await settle(400);
  const rows1 = n10Rows(), g = document.querySelector('#saLanes .sa-lane[data-lane="voicegroup"]'), clips = g ? g.querySelectorAll('.sa-clip').length : 0;
  const one = !!g && !['voice', 'double', 'harmony'].some(id => rows1.includes(id)) && /Voice/.test(g.querySelector('.nm').textContent);
  const gm = g && g.querySelector('.ms button'); if (gm) { gm.click(); await settle(300); }
  const allMuted = ['vocals', 'double', 'harmony'].every(id => window.__auraMix.mixOf(id).mute);
  const gm2 = document.querySelector('#saLanes .sa-lane[data-lane="voicegroup"] .ms button'); if (gm2) { gm2.click(); await settle(300); }
  const unmuted = ['vocals', 'double', 'harmony'].every(id => !window.__auraMix.mixOf(id).mute);
  $('saVoiceFold').click(); await settle(400); const back = ['voice', 'double', 'harmony'].every(id => n10Rows().includes(id));
  $('saVoiceFold').click(); await settle(300);   // folded, for the reload
  return { pass: three && one && clips === 2 && allMuted && unmuted && back, threeAtLoad: three, folded: one, clipsInFold: clips, mutesAllThree: allMuted, unmutesAll: unmuted, unfolds: back }; }
export async function n10VoiceGroupKept() { await settle(1000); const g = document.querySelector('#saLanes .sa-lane[data-lane="voicegroup"]');
  return { pass: !!g && !n10Rows().includes('double') && $('saVoiceFold').getAttribute('aria-expanded') === 'false', foldedAfterReload: !!g, rows: n10Rows() }; }
// Each MIDI clip shows its notes: as many marks as its section plays over the bars the clip covers (counted here from
// the saved pattern masks and note lists, not from the drawing), the first at its own step. Drums: every drum hit; keys:
// every chord step; texture: the open hats; melody: its notes; bass: its written notes, or the chord root on each chord step.
const n10Bits = m => { let c = 0; for (let i = 0; i < 16; i++) if (m & (1 << i)) c++; return c; };
const n10First = ms => { let f = 99; ms.forEach(m => { for (let i = 0; i < 16; i++) if (m & (1 << i)) { f = Math.min(f, i); break; } }); return f; };
export async function n10NotePreview() { await demoInPanel(); await settle(400);
  const o = JSON.parse(S().snapshot()), out = [];
  const want = (lane, p) => { const m = o.pat[p]; if (lane === 'drums') return { n: m.slice(0, 6).reduce((a, x) => a + n10Bits(x), 0), first: n10First(m.slice(0, 6)) };
    if (lane === 'keys') return { n: m.slice(6, 13).reduce((a, x) => a + n10Bits(x), 0), first: n10First(m.slice(6, 13)) };
    if (lane === 'texture') return { n: n10Bits(m[4]), first: n10First([m[4]]) };
    if (lane === 'melody') return { n: o.mel[p].length, first: Math.min(99, ...o.mel[p].map(x => x[1])) };
    if (lane === 'bass') { if (o.lo[p].length) return { n: o.lo[p].length, first: Math.min(...o.lo[p].map(x => x[1])) }; const any = m.slice(6, 13).reduce((a, x) => a | x, 0); return { n: n10Bits(any), first: n10First([any]) }; } };
  for (const c of document.querySelectorAll('#saLanes .sa-clip.midi')) { const lane = c.dataset.lane, p = +c.dataset.pat, bars = +c.dataset.bars, w = want(lane, p); if (!w) continue;
    const marks = [...c.querySelectorAll('.nt')], r = c.getBoundingClientRect(), xs = marks.map(e => e.getBoundingClientRect().left), inside = xs.every(x => x >= r.left - 0.5 && x <= r.right + 0.5);
    const firstX = xs.length ? Math.min(...xs) : null, wantX = w.n ? r.left + w.first / (16 * bars) * r.width : null;
    out.push({ lane, pat: p, bars, marks: marks.length, want: w.n * bars, inside, firstOff: firstX == null || wantX == null ? null : Math.round(firstX - wantX) }); }
  const ok = out.length >= 8 && out.every(x => x.marks === x.want && x.inside && (x.want === 0 || Math.abs(x.firstOff) <= 2)) && out.some(x => x.lane === 'melody' && x.want > 0) && out.some(x => x.lane === 'drums' && x.want > 0);
  return { pass: ok, clips: out.length, wrong: out.filter(x => !(x.marks === x.want && x.inside && (x.want === 0 || Math.abs(x.firstOff) <= 2))).slice(0, 8), sample: out.slice(0, 4) }; }
// Audio clips show their own sound. A take quiet for its first second (0.05) and loud for its second (0.5) draws low then
// high; an import loud then quiet draws high then low (the loud half's bars at least three times the quiet half's).
const n10Halves = cv => { const g = cv.getContext('2d'), w = cv.width, h = cv.height, d = g.getImageData(0, 0, w, h).data, col = x => { let n = 0; for (let y = 0; y < h; y++) if (d[(y * w + x) * 4 + 3] > 40) n++; return n; };
  const avg = (a, b) => { let s = 0, k = 0; for (let x = Math.floor(a * w); x < Math.floor(b * w); x++) { s += col(x); k++; } return k ? s / k : 0; }; return [avg(0.05, 0.45), avg(0.55, 0.95)]; };
const n10Buf = (first, second, sec = 2) => { const sr = 44100, b = new AudioBuffer({ length: sr * sec, numberOfChannels: 1, sampleRate: sr }), c = b.getChannelData(0);
  for (let i = 0; i < c.length; i++) c[i] = (i < c.length / 2 ? first : second) * Math.sin(2 * Math.PI * 220 * i / sr); return b; };
export async function n10Waveform() { await settle(900); await n10Unfold();
  S().voxSelect('vocals'); S().takeInstall(n10Buf(0.05, 0.5), 0); await settle(300);
  S().refInstall(n10Buf(0.5, 0.05, 6), 0); await settle(800);
  const tc = document.querySelector('#saLanes .sa-lane[data-lane="voice"] .sa-clip canvas.sa-wave'), ac = document.querySelector('#saLanes .sa-lane[data-lane="atmosphere"] .sa-clip canvas.sa-wave');
  if (!tc || !ac) return { pass: false, why: 'no waveform on the take or the import', take: !!tc, imp: !!ac };
  const [t1, t2] = n10Halves(tc), [a1, a2] = n10Halves(ac);
  return { pass: t2 >= 3 * Math.max(1, t1) && a1 >= 3 * Math.max(1, a2), take: { quietHalf: +t1.toFixed(1), loudHalf: +t2.toFixed(1) }, imp: { loudHalf: +a1.toFixed(1), quietHalf: +a2.toFixed(1) } }; }
// The selected clip is lit: a glow (a shadow with blur) in its lane's colour; no other clip glows.
const n10Blur = e => { const m = [...getComputedStyle(e).boxShadow.matchAll(/(-?\d+(?:\.\d+)?)px\s+(-?\d+(?:\.\d+)?)px\s+(\d+(?:\.\d+)?)px/g)]; return Math.max(0, ...m.map(x => +x[3])); };
export async function n10SelectedGlow() { await demoInPanel(); await settle(300);
  const c = document.querySelectorAll('#saLanes .sa-lane[data-lane="keys"] .sa-clip.midi')[1]; if (!c) return { pass: false, why: 'no second Keys clip on the demo song' };
  const r = c.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, P = (t) => new PointerEvent(t, { bubbles: true, clientX: x, clientY: y, pointerId: 21, isPrimary: true });
  c.dispatchEvent(P('pointerdown')); window.dispatchEvent(P('pointerup')); await settle(400);
  const on = document.querySelector('#saLanes .sa-clip.on'), others = [...document.querySelectorAll('#saLanes .sa-clip')].filter(e => e !== on);
  const glow = on ? n10Blur(on) : 0, otherGlow = Math.max(0, ...others.map(n10Blur));
  return { pass: !!on && on.dataset.lane === 'keys' && glow >= 8 && otherGlow === 0, selected: on && (on.dataset.lane + '@' + on.dataset.start), glowPx: glow, othersMaxGlowPx: otherGlow }; }
// Ctrl-drag (⌘ on a Mac) copies a clip's run to the bar it is dropped on (empty bars, as a move needs); the original stays;
// one undo step, and Undo takes only the copy away.
export async function n10CtrlDragCopy() { await settle(900);
  S().songResizeBlock(0, 2); await settle(400);
  const slots = () => S().songSlots().slice(0, 8).map(v => (v == null ? '-' : v)).join(''), s0 = slots();
  const c = document.querySelector('#saLanes .sa-lane[data-lane="keys"] .sa-clip.midi'); if (!c) return { pass: false, why: 'no Keys clip' };
  const body = c.parentElement.getBoundingClientRect(), per = body.width / n9Used(), r = c.getBoundingClientRect(), x = r.left + 10, y = r.top + r.height / 2;
  const P = (t, xx) => new PointerEvent(t, { bubbles: true, clientX: xx, clientY: y, pointerId: 23, isPrimary: true, ctrlKey: true });
  const d0 = S().undoDepth(); c.dispatchEvent(P('pointerdown', x)); window.dispatchEvent(P('pointermove', x + per * 4)); await settle(150); window.dispatchEvent(P('pointerup', x + per * 4)); await settle(500);
  const s1 = slots(), steps = S().undoDepth() - d0; $('undoX').click(); await settle(500); const s2 = slots();
  return { pass: s0.slice(0, 2) !== '--' && s0.slice(2, 8) === '------' && s1.slice(0, 2) === s0.slice(0, 2) && s1.slice(4, 6) === s0.slice(0, 2) && s1.slice(2, 4) === '--' && steps === 1 && s2 === s0,
    before: s0, afterCopy: s1, undoSteps: steps, afterUndo: s2 }; }

// ---- S11: energy and sections (13.9.0-rc.9), as in docs/mockups/studio-dashboard-target.png ----
// The energy lane: 100, 50 and 0 beside the plot at its top (8 px in), middle and floor (8 px up, the canvas's own
// drawing rule); the lane's name and legend in the track-name column, not over the plot; the Target filled beneath.
export async function n11Scale() { await settle(900);
  const cv = $('saEnergyCanvas'), cr = cv.getBoundingClientRect(), sc = [...document.querySelectorAll('#saEnergy .sa-escale span')];
  const lab = document.querySelector('#saEnergy .sa-energy-lab'), lr = lab && lab.getBoundingClientRect();
  const at = t => { const s = sc.find(e => e.textContent.trim() === t); if (!s) return null; const r = s.getBoundingClientRect(); return { y: (r.top + r.bottom) / 2, right: r.right }; };
  const s100 = at('100'), s50 = at('50'), s0 = at('0');
  const scaleOk = !!(s100 && s50 && s0) && Math.abs(s100.y - (cr.top + 8)) <= 3 && Math.abs(s50.y - (cr.top + cr.height / 2)) <= 3 && Math.abs(s0.y - (cr.bottom - 8)) <= 3 && [s100, s50, s0].every(s => s.right <= cr.left + 1);
  const labOk = !!lr && lr.right <= cr.left + 1 && /Energy/.test(lab.textContent) && /Target/.test(lab.textContent) && /Measured/.test(lab.textContent);
  // the fill: at the middle column, tinted pixels below the target line, none above it
  // the middle of a bar, clear of the bar grid lines
  const used = n9Used(), g = cv.getContext('2d'), W = cv.width, H = cv.height, x = Math.floor((Math.floor(used / 2) + 0.5) / used * W), d = g.getImageData(x, 0, 1, H).data, a = y => d[y * 4 + 3];
  let line = -1, best = 0; for (let y = 0; y < H; y++) { const v = d[y * 4] + d[y * 4 + 2] - d[y * 4 + 1]; if (a(y) > 200 && v > best) { best = v; line = y; } }
  const k = H / cr.height; let below = 0, nb = 0, above = 0, na = 0;
  for (let y = 0; y < H; y++) { if (y > line + 6 * k && y < H - 9 * k) { nb++; if (a(y) > 12) below++; } if (y < line - 6 * k && y > 9 * k) { na++; if (a(y) > 12) above++; } }
  const filled = line > 0 && nb > 2 && below / nb > 0.8 && (na === 0 || above / na < 0.2);
  return { pass: scaleOk && labOk && filled, scale: { s100: s100 && Math.round(s100.y - cr.top), s50: s50 && Math.round(s50.y - cr.top), s0: s0 && Math.round(cr.bottom - s0.y), plotH: Math.round(cr.height) },
    labelInColumn: labOk, fill: { lineAt: line, belowTinted: nb ? +(below / nb).toFixed(2) : null, aboveTinted: na ? +(above / na).toFixed(2) : null } }; }
// One point per section on the Target curve, at its run's centre and its Target (±3 px; y by the canvas's rule). Dragging
// the last section's point up raises that section's Intensity (the Shape panel's slider shows it) and its Target; one undo
// step; Undo restores the Intensity.
export async function n11DragPoint() { await demoInPanel(); await settle(400);
  const cv = $('saEnergyCanvas'), cr = cv.getBoundingClientRect(), runs = S().songBlockList(), used = n9Used(), pts = [...document.querySelectorAll('#saEnergy .sa-epoint')];
  if (pts.length !== runs.length) return { pass: false, why: 'points ' + pts.length + ' for ' + runs.length + ' sections' };
  const t0 = S().energyState().t, yOf = v => cr.top + cr.height - 8 - v / 100 * (cr.height - 16);
  const placed = runs.map((r, i) => { const b = pts[i].getBoundingClientRect(); return { dx: Math.round((b.left + b.right) / 2 - (cr.left + (r.start + r.bars / 2) / used * cr.width)), dy: Math.round((b.top + b.bottom) / 2 - yOf(t0[r.start])) }; });
  const last = runs[runs.length - 1], pt = pts[pts.length - 1], b = pt.getBoundingClientRect(), x = (b.left + b.right) / 2, y = (b.top + b.bottom) / 2;
  const i0 = S().energyRange(last.pat).intensity, d0 = S().undoDepth(), P = (t, yy) => new PointerEvent(t, { bubbles: true, clientX: x, clientY: yy, pointerId: 31, isPrimary: true });
  pt.dispatchEvent(P('pointerdown', y)); window.dispatchEvent(P('pointermove', y - 10)); window.dispatchEvent(P('pointermove', y - 20)); await settle(100); window.dispatchEvent(P('pointerup', y - 20)); await settle(500);
  const i1 = S().energyRange(last.pat).intensity, t1 = S().energyState().t, steps = S().undoDepth() - d0, slider = +$('drInt').value;
  $('undoX').click(); await settle(500); const i2 = S().energyRange(last.pat).intensity;
  const ok = placed.every(p => Math.abs(p.dx) <= 3 && Math.abs(p.dy) <= 3) && i1 > i0 && t1[last.start] > t0[last.start] && steps === 1 && Math.abs(slider - i1) <= 1 && Math.abs(i2 - i0) <= 0.5;
  return { pass: ok, placed, intensity: [i0, i1, i2], targetAtSection: [t0[last.start], t1[last.start]], undoSteps: steps, sliderShows: slider }; }
// A section block dragged along the song moves its bars there (onto empty bars, as a clip's move does); one undo step.
// A plain click still selects it. The click a browser sends when the press and the release land on the block does not undo
// the move's selection (it would point the Shape panel at the emptied bar 1): the selected section's energy point stays lit.
// (That last part was added after the build: a guard, proven by the mutant that drops it, not a red-green step.)
export async function n11SectionDrag() { await settle(900);
  S().songResizeBlock(0, 2); await settle(400);
  const slots = () => S().songSlots().slice(0, 8).map(v => (v == null ? '-' : v)).join(''), s0 = slots();
  const sec = document.querySelector('#saSecs .sa-sec[data-start="0"]'); if (!sec) return { pass: false, why: 'no section block at bar 1' };
  const per = $('saSecs').getBoundingClientRect().width / n9Used(), r = sec.getBoundingClientRect(), x = r.left + 12, y = r.top + r.height / 2;
  const P = (t, xx) => new PointerEvent(t, { bubbles: true, clientX: xx, clientY: y, pointerId: 33, isPrimary: true });
  const d0 = S().undoDepth(); sec.dispatchEvent(P('pointerdown', x)); window.dispatchEvent(P('pointermove', x + per * 1.5)); window.dispatchEvent(P('pointermove', x + per * 3)); await settle(150);
  window.dispatchEvent(P('pointerup', x + per * 3)); sec.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x + per * 3, clientY: y }));
  await settle(500); const s1 = slots(), steps = S().undoDepth() - d0, followed = !!document.querySelector('#saEPoints .sa-epoint.on');
  $('undoX').click(); await settle(500); const s2 = slots();
  // a click without a drag selects the block (as before)
  const sec2 = document.querySelector('#saSecs .sa-sec[data-start="0"]'); sec2.click(); await settle(300); const selected = document.querySelector('#saSecs .sa-sec.on') === document.querySelector('#saSecs .sa-sec[data-start="0"]');
  return { pass: s0.slice(0, 2) !== '--' && s1.slice(0, 3) === '---' && s1.slice(3, 5) === s0.slice(0, 2) && steps === 1 && s2 === s0 && selected && followed, before: s0, afterDrag: s1, undoSteps: steps, afterUndo: s2, clickSelects: selected, selectionFollows: followed }; }
// A section block's right edge lengthens it (and shortens it back); one undo step a gesture. (Written after the build: a
// guard, proven by the mutant that turns resizing off, not a red-green step.)
export async function n11SectionResize() { await settle(900);
  S().songResizeBlock(0, 2); await settle(400);
  const slots = () => S().songSlots().slice(0, 8).map(v => (v == null ? '-' : v)).join(''), s0 = slots();
  const sec = document.querySelector('#saSecs .sa-sec[data-start="0"]'), rz = sec && sec.querySelector('.rsz'); if (!rz) return { pass: false, why: 'no resize edge on the block' };
  const per = $('saSecs').getBoundingClientRect().width / n9Used(), r = rz.getBoundingClientRect(), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
  const P = (t, xx) => new PointerEvent(t, { bubbles: true, clientX: xx, clientY: y, pointerId: 35, isPrimary: true });
  const d0 = S().undoDepth(); rz.dispatchEvent(P('pointerdown', x)); window.dispatchEvent(P('pointermove', x + per)); window.dispatchEvent(P('pointermove', x + per * 2)); await settle(150);
  window.dispatchEvent(P('pointerup', x + per * 2)); await settle(500); const s1 = slots(), steps = S().undoDepth() - d0;
  $('undoX').click(); await settle(500); const s2 = slots();
  return { pass: s1.slice(0, 4) === s0.slice(0, 2).repeat(2) && s1.slice(4) === '----' && steps === 1 && s2 === s0, before: s0, afterResize: s1, undoSteps: steps, afterUndo: s2 }; }
// Each section block wears its slot's colour (the six below, copied here by hand) on its border; the active block is lit (a
// glow), the others not.
const N11_SEC = ['rgb(107, 122, 170)', 'rgb(52, 160, 154)', 'rgb(205, 164, 72)', 'rgb(210, 92, 158)', 'rgb(124, 106, 224)', 'rgb(88, 156, 214)'];
export async function n11SectionLook() { await demoInPanel(); await settle(400);
  const blocks = [...document.querySelectorAll('#saSecs .sa-sec[data-start]')], runs = S().songBlockList();
  const look = blocks.map(b => { const run = runs.find(r => r.start === +b.dataset.start); return { start: +b.dataset.start, pat: run && run.pat, border: getComputedStyle(b).borderTopColor, glow: n10Blur(b), on: b.classList.contains('on') }; });
  const coloured = look.every(l => l.pat != null && l.border === N11_SEC[l.pat]), lit = look.filter(l => l.on);
  return { pass: blocks.length === runs.length && coloured && lit.length >= 1 && lit.every(l => l.glow >= 8) && look.filter(l => !l.on).every(l => l.glow === 0), look }; }
// S12: the dock's tabs in one row, in order, and at the row's right end Mix check and Sources on the same line (buttons
// beside the tab list, not tabs in it). Mix check runs Check my mix with the mixer showing (its findings panel opens and
// the Mixer tab is selected); Sources opens the Rights & Sources card in the dock.
export async function n12Tabs() { await settle(900);
  const vis = e => !!e && e.getBoundingClientRect().width > 0, mid = e => { const r = e.getBoundingClientRect(); return (r.top + r.bottom) / 2; };
  const tabs = [...document.querySelectorAll('#studioETabs .etab')].filter(vis), names = tabs.map(b => b.textContent.trim());
  const btn = t => [...document.querySelectorAll('button')].filter(vis).find(b => b.textContent.trim() === t && !b.closest('[role=tablist]') && !b.closest('#studioEdHost'));
  const mc = btn('Mix check'), so = btn('Sources'), host = $('studioEdHost').getBoundingClientRect(), last = tabs[tabs.length - 1];
  const placed = !!(mc && so && last) && [mc, so].every(b => Math.abs(mid(b) - mid(last)) <= 4 && b.getBoundingClientRect().left > last.getBoundingClientRect().right)
    && mc.getBoundingClientRect().right <= so.getBoundingClientRect().left && host.right - so.getBoundingClientRect().right <= 16;
  const named = JSON.stringify(names) === JSON.stringify(['Mixer', 'Beat grid', 'Piano roll', 'Lyrics', 'Vocal coach', 'Perform']);
  if (!mc || !so) return { pass: false, names, mixCheck: !!mc, sources: !!so };
  tabs.find(b => b.textContent.trim() === 'Piano roll').click(); await settle(300);
  mc.click(); await settle(400); const mf = $('mixFindings'), ran = !!mf && !mf.hidden && vis(mf), mixerTab = tabs[0].getAttribute('aria-selected') === 'true';
  so.click(); await settle(400); const rc = $('rightsCard'), opened = !!rc && vis(rc) && !!rc.closest('#studioEdHost') && vis($('rightsRun'));
  tabs[0].click(); await settle(300);
  return { pass: named && placed && ran && mixerTab && opened, names, placed, mixCheckRan: ran, mixerTab, sourcesOpened: opened }; }
// S12: every visible channel strip in the dock's mixer shows, top to bottom: its track's icon (in the lane's colour) and
// its whole name, its dB readout above the meter, the meter and the fader, a pan knob with L and R, then M and S. The knob
// is that channel's Pan: arrow keys turn it (its mark turns), the Pan control below shows the same value, double-click
// centres it; the Drums knob moves Kick, Snare and Hats together.
const N12_COL = { __drums: 'rgb(240, 160, 75)', bass: 'rgb(45, 180, 160)', chords: 'rgb(165, 76, 255)', sample: 'rgb(107, 140, 255)', melody: 'rgb(232, 200, 74)', vocals: 'rgb(255, 107, 154)' };
const N12_NAME = { __drums: 'Drums', bass: 'Bass', chords: 'Warm keys', sample: 'Atmosphere', melody: 'Melody', vocals: 'Lead' };
const n12Strips = () => [...document.querySelectorAll('#studioEdHost #mixer .strip')].filter(s => s.getBoundingClientRect().width > 0);
export async function n12StripParts() { await settle(900);
  const strips = n12Strips().filter(s => !s.classList.contains('master')), R = e => e ? e.getBoundingClientRect() : null;
  const parts = strips.map(s => { const g = s.dataset.g, ico = s.querySelector('svg.lane-ico'), nm = s.querySelector('.nm'), val = s.querySelector('.ctl-val[data-k="vol"]'),
      mtr = s.querySelector('.mtr2'), fader = s.querySelector('.ctl.vf[data-k="vol"]'), knob = s.querySelector('.ctl.knob'), lr = s.querySelector('.knob-lr'), mb = s.querySelector('.mb'), sb = s.querySelector('.sb');
    const vis = [ico, nm, val, mtr, fader, knob, lr, mb, sb].every(e => e && R(e).width > 0 && R(e).height > 0);
    if (!vis) return { g, missing: ['icon', 'name', 'dB', 'meter', 'fader', 'knob', 'L/R', 'M', 'S'].filter((_, i) => { const e = [ico, nm, val, mtr, fader, knob, lr, mb, sb][i]; return !(e && R(e).width > 0); }) };
    const L = [...lr.children].find(e => e.textContent.trim() === 'L'), Rt = [...lr.children].find(e => e.textContent.trim() === 'R'), kc = (R(knob).left + R(knob).right) / 2;
    const named = [...nm.childNodes].filter(t => t.nodeType === 3).map(t => t.textContent).join('').trim() === N12_NAME[g] && nm.scrollWidth <= nm.clientWidth + 1;
    const order = R(ico).bottom <= R(val).top + 2 && R(val).bottom <= R(mtr).top + 4 && R(knob).top >= R(fader).bottom - 2 && R(mb).top >= R(knob).bottom - 2;
    return { g, colour: getComputedStyle(ico).color === N12_COL[g], named, order, lr: !!(L && Rt) && R(L).right <= kc && R(Rt).left >= kc };
  });
  const look = parts.length >= 6 && parts.every(p => !p.missing && p.colour && p.named && p.order && p.lr);
  if (!look) return { pass: false, parts };
  const bass = strips.find(s => s.dataset.g === 'bass'), knob = bass.querySelector('.ctl.knob'), mark = () => getComputedStyle(knob.querySelector('.ctl-thumb')).transform;
  const m0 = mark(); knob.focus(); for (let i = 0; i < 4; i++) key('ArrowRight', { target: knob }); await settle(150);
  const pan = MX().mixOf('bass').pan, live = MX().node('bass') && MX().node('bass').pan, turned = mark() !== m0;
  bass.click(); await settle(300); const dp = $('mixDetail').querySelector('.ctl[data-k="pan"]'), same = !!dp && dp.getAttribute('aria-valuetext') === knob.getAttribute('aria-valuetext');
  knob.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); await settle(150); const centred = MX().mixOf('bass').pan === 0;
  const dk = strips.find(s => s.dataset.g === '__drums').querySelector('.ctl.knob'), d0 = ['kick', 'snare', 'hats'].map(id => MX().mixOf(id).pan);
  dk.focus(); key('ArrowLeft', { target: dk }); key('ArrowLeft', { target: dk }); await settle(150); const d1 = ['kick', 'snare', 'hats'].map(id => MX().mixOf(id).pan);
  const drumsTogether = d1.every((v, i) => v === Math.max(-100, d0[i] - 10));
  return { pass: pan === 20 && turned && same && centred && drumsTogether, parts: parts.length, bassPan: pan, livePan: live, turned, detailShowsSame: same, centred, drums: [d0, d1] }; }
// S12: every visible strip in the dock's mixer, the Master's too, is the same width (±1 px), no name is cut, and the
// strips fit the dock with no sideways scroll. (Written after the layout it checks: n12StripParts' whole names needed it
// first. A guard, proven by the mutant that gives the Master its old width, not a red-green step.)
export async function n12EqualWidth() { await settle(900);
  const strips = n12Strips(), w = strips.map(s => Math.round(s.getBoundingClientRect().width * 10) / 10), row = $('strips');
  const cut = strips.filter(s => { const nm = s.querySelector('.nm'); return nm && nm.scrollWidth > nm.clientWidth + 1; }).map(s => s.dataset.g);
  const equal = w.length >= 7 && Math.max(...w) - Math.min(...w) <= 1, fits = row.scrollWidth <= row.clientWidth + 1;
  return { pass: equal && !cut.length && fits && strips.some(s => s.classList.contains('master')), widths: w, cut, rowScroll: [row.scrollWidth, row.clientWidth] }; }
// S12: picking a lane lights its mixer strip (a violet border and a glow) and no other strip, the Master included;
// clicking a strip picks its lane.
const n12Violet = c => { const m = c.match(/\d+(\.\d+)?/g); if (!m) return false; const [r, g, b, a = 1] = m.map(Number); return a > 0.5 && b > 200 && b - g > 90 && r > g; };
const n12Lit = () => n12Strips().filter(s => n12Violet(getComputedStyle(s).borderTopColor) && n10Blur(s) >= 8).map(s => s.dataset.g);
export async function n12SelectedStrip() { await settle(900);
  const pickLane = async id => { const h = document.querySelector('.sa-lane[data-lane="' + id + '"] .sa-lane-hd .nm'); if (h) h.click(); await settle(300); };
  await pickLane('bass'); const a = n12Lit();
  await pickLane('voice'); const b = n12Lit();
  await pickLane('drums'); const c = n12Lit();
  const mel = n12Strips().find(s => s.dataset.g === 'melody'); mel.click(); await settle(300);
  const lane = (document.querySelector('.sa-lane.on') || {}).dataset, d = n12Lit();
  const ok = JSON.stringify(a) === '["bass"]' && JSON.stringify(b) === '["vocals"]' && JSON.stringify(c) === '["__drums"]' && lane && lane.lane === 'melody' && JSON.stringify(d) === '["melody"]';
  return { pass: ok, litAfterBass: a, litAfterLead: b, litAfterDrums: c, laneAfterStripClick: lane && lane.lane, litAfterStripClick: d }; }
// S12: each strip's meter is two LED columns side by side (L, R), segmented, green at the floor and amber near the top.
// With Bass turned hard left on its knob and the song playing, Bass's L column rises and its R column stays down, as the
// strip shows it. (The two sides, their colours and their behaviour were already there, so that part is a guard; the LED
// segments are new. The meters are live only: e2ExportGraph holds the export's graph.)
export async function n12StereoMeters() { await demoInPanel(); await settle(300);
  const rgb = t => t.match(/\d+(\.\d+)?/g).map(Number);
  const look = n12Strips().map(s => { const bars = [...s.querySelectorAll('.mtr2 .bars .bar')], r = bars.map(b => b.getBoundingClientRect());
    const mask = bars.map(b => { const c = getComputedStyle(b); return (c.maskImage && c.maskImage !== 'none' ? c.maskImage : c.webkitMaskImage) || ''; });
    const cols = ((bars[0] && getComputedStyle(bars[0].querySelector('.rms')).backgroundImage) || '').match(/rgba?\([^)]*\)/g) || [], g0 = cols[0] && rgb(cols[0]);
    const amber = cols.slice(1).some(c => { const [R, G, B] = rgb(c); return R > 200 && G > 140 && G < R && B < 120; });
    return { g: s.dataset.g, two: bars.length === 2 && r.every(x => x.width >= 4) && r[1].left >= r[0].right, segmented: mask.length === 2 && mask.every(m => /repeating-linear-gradient/.test(m)), green: !!g0 && g0[1] > g0[0] && g0[1] > g0[2], amber }; });
  const lookOk = look.length >= 7 && look.every(l => l.two && l.segmented && l.green && l.amber);
  const bass = n12Strips().find(s => s.dataset.g === 'bass'), knob = bass.querySelector('.ctl.knob'); knob.focus(); key('End', { target: knob }); await settle(100);
  const hardLeft = MX().mixOf('bass').pan === -100; await MX().meterReady();
  const shown = i => { const p = bass.querySelectorAll('.mtr2 .bar .pk')[i], m = /inset\(([\d.]+)%/.exec(p.style.clipPath || ''); return m ? 1 - +m[1] / 100 : 0; };
  $('play').click(); await settle(500); let L = 0, R = 0; for (let k = 0; k < 12; k++) { await settle(100); L = Math.max(L, shown(0)); R = Math.max(R, shown(1)); }
  if ($('play').classList.contains('on')) $('play').click(); await settle(200);
  return { pass: lookOk && hardLeft && L > 0.3 && R < 0.05, look: look.filter(l => !(l.two && l.segmented && l.green && l.amber)).slice(0, 3), strips: look.length, hardLeft, bassShown: { L: +L.toFixed(2), R: +R.toFixed(2) } }; }
// S13: the meters' paint writes over a window: every assignment to a meter element's clip-path (each paint assigns every
// meter's, changed or not; an unchanged assignment makes no DOM mutation, so a MutationObserver cannot see the loop).
// Returns null when the property cannot be instrumented, which fails the check instead of reading as zero.
const n13Writes = async ms => { let proto = Object.getPrototypeOf(document.body.style), d = null;
  while (proto && !(d = Object.getOwnPropertyDescriptor(proto, 'clipPath'))) proto = Object.getPrototypeOf(proto);
  if (!d || !d.set) { await settle(ms); return null; } const mine = new Set([...document.querySelectorAll('.mtr2 .bar i')].map(e => e.style)); let n = 0;
  Object.defineProperty(proto, 'clipPath', { configurable: true, enumerable: d.enumerable, get: d.get, set(v) { if (mine.has(this)) n++; d.set.call(this, v); } });
  try { await settle(ms); } finally { Object.defineProperty(proto, 'clipPath', d); } return n; };
const n13Empty = () => [...document.querySelectorAll('#mixer .mtr2 .bar .pk')].filter(p => p.getBoundingClientRect().width > 0)
  .every(p => { const m = /inset\(([\d.]+)%/.exec(p.style.clipPath || ''); return !m || +m[1] >= 99.5; });
// With the mixer showing and nothing playing, no meter element's style changes for a second. After a play and Stop the
// meters fall to empty (not frozen part-way) and then go quiet the same way.
// Measured two ways: the meters' own paint counter (both engines), and the clip-path writes where the engine lets them be
// counted (WebKit; null in Chromium, where it is not needed for the verdict but is reported).
const n13Paints = async ms => { const has = !!MX().meterPaints, p0 = has ? MX().meterPaints() : 0; const w = await n13Writes(ms); return { paints: has ? MX().meterPaints() - p0 : null, writes: w }; };
export async function n13IdleNoPaint() { await settle(1500); await MX().meterReady();
  const idle = await n13Paints(1000);
  $('play').click(); await settle(1200); const playing = await n13Paints(300); $('play').click();
  await settle(5500); const rested = n13Empty(), after = await n13Paints(1000);
  const quiet = m => !!m && m.paints === 0 && (m.writes === null || m.writes === 0);
  return { pass: quiet(idle) && !!playing && playing.paints > 0 && rested && quiet(after), idle, whilePlaying300ms: playing, emptyAfterStop: rested, afterStop: after }; }
// While the song plays the meters paint at least 20 times a second and show the sound (they wake from sleep on the
// first meter data above the floor). (Written after the wake it checks, which n13IdleNoPaint needed first: a guard,
// proven by the mutant that removes the wake.)
export async function n13PlayingPaints() { await settle(1500); await MX().meterReady();
  $('play').click(); await settle(600); const m = await n13Paints(1000), lit = !n13Empty(); if ($('play').classList.contains('on')) $('play').click(); await settle(200);
  return { pass: !!m && m.paints >= 20 && lit, whilePlaying1s: m, metersShowSound: lit }; }
// Hiding and showing the page five times adds no painting loop: while playing, the paint rate after the cycles is within
// 30 % (+5) of the rate before (each cycle used to start another 10 Hz timer, never cleared). Measured by the paint
// counter, and by the clip-path writes where the engine lets them be counted. (Written after the fix: a guard, red on the
// rc.10 tree in WebKit by the writes, and proven by a mutant.)
export async function n13OneLoop() { await settle(1500); await MX().meterReady();
  const flip = h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => h ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange')); };
  $('play').click(); await settle(600); const before = await n13Paints(1000);
  for (let i = 0; i < 5; i++) { flip(true); await settle(60); flip(false); await settle(60); }
  delete document.hidden; delete document.visibilityState; await settle(300); const after = await n13Paints(1000);
  if ($('play').classList.contains('on')) $('play').click(); await settle(200);
  const near = (a, b) => a != null && b != null && b <= a * 1.3 + 5;
  const ok = !!before && !!after && (before.paints == null || near(before.paints, after.paints)) && (before.writes == null || near(before.writes, after.writes)) && (before.paints != null || before.writes != null);
  return { pass: ok, before, after }; }
// S14 (D3): Guided is the Studio screen with the dock collapsed. The regions both modes share sit in the same place (±2
// px); no step rail or classic room shows; the dock's editor is hidden (its tab row stays, as the collapsed dock) and the
// arrangement reaches farther down than in Studio.
const n14Mode = async m => { const b = [...document.querySelectorAll('button[data-m="' + m + '"]')].find(x => x.getBoundingClientRect().width > 0); if (b) b.click(); await settle(700); return !!b; };
const n14Box = sel => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? [r.left, r.top, r.width, r.height].map(Math.round) : null; };
const N14_SHARED = ['#xport', '#saSecs', '#saEnergy', '#dashRail'];
export async function n14GuidedSameScreen() { await settle(900);
  const sounds = () => n14Box('#sndRail') || n14Box('#browser'), arr = () => n14Box('#studioArr');
  const studio = Object.fromEntries(N14_SHARED.map(s => [s, n14Box(s)])); studio.sounds = sounds(); const aS = arr();
  if (!(await n14Mode('guided'))) return { pass: false, why: 'no visible Guided switch' };
  const guided = Object.fromEntries(N14_SHARED.map(s => [s, n14Box(s)])); guided.sounds = sounds(); const aG = arr();
  const moved = Object.keys(studio).filter(k => (!studio[k]) !== (!guided[k]) || (studio[k] && studio[k].some((v, i) => Math.abs(v - guided[k][i]) > 2)));
  const rail = n14Box('#rail'), room = [...document.querySelectorAll('.wview.on')].some(v => v.getBoundingClientRect().height > 0);
  const dockTabs = n14Box('#studioETabs'), editor = n14Box('#studioEdHost'), taller = !!(aS && aG) && aG[1] + aG[3] > aS[1] + aS[3] + 40;
  await n14Mode('studio');
  return { pass: !moved.length && !rail && !room && !!dockTabs && !editor && taller, moved, studio, guided, stepRail: rail, classicRoom: room, dockTabs, dockEditor: editor, arrangement: { studio: aS, guided: aG } }; }
// In Guided, Sounds (its search filters), the sections (a click selects), Energy (a point's arrow key raises its
// section) and the guidance card work; the lanes, the collapsed dock and the selected-track card are inert (no click, no
// Tab stop) and dimmed. Back in Studio nothing is inert or dimmed. (Written after the code: the inert regions were built
// with check 1. A guard, proven by mutants.)
const N14_OFF = ['saLanes', 'studioETabs', 'drTrackBlock'];
const n14Off = id => { const e = $(id); return !!e && !!e.closest('[inert]') && +getComputedStyle(e).opacity <= 0.5; };
export async function n14GuidedInactive() { await demoInPanel(); await settle(300);
  if (!(await n14Mode('guided'))) return { pass: false, why: 'no visible Guided switch' };
  const q = $('sndSearch'), cards = () => [...document.querySelectorAll('#featPresets .feat-card')].filter(c => !c.hidden).length, c0 = cards();
  q.value = 'pulse'; q.dispatchEvent(new Event('input', { bubbles: true })); await settle(250); const searched = cards() < c0 && !q.closest('[inert]');
  q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); await settle(200);
  const secs = [...document.querySelectorAll('#saSecs .sa-sec[data-start]')], last = secs[secs.length - 1]; last.click(); await settle(300);
  const selected = !!document.querySelector('#saSecs .sa-sec.on[data-start="' + last.dataset.start + '"]');
  const runs = S().songBlockList(), run = runs.find(r => r.start === +last.dataset.start), i0 = S().energyRange(run.pat).intensity;
  const pt = [...document.querySelectorAll('#saEPoints .sa-epoint')].find(b => b.classList.contains('on')) || document.querySelectorAll('#saEPoints .sa-epoint')[runs.indexOf(run)];
  pt.focus(); key('ArrowUp', { target: pt }); await settle(300); const raised = S().energyRange(run.pat).intensity > i0;
  const guide = $('drGuideBlock'), guideLive = !!guide && !guide.closest('[inert]') && +getComputedStyle(guide).opacity > 0.9;
  const off = Object.fromEntries(N14_OFF.map(id => [id, n14Off(id)]));
  // a user's click lands where hit-testing puts it (inert content is skipped), so click whatever is at the head's point
  const laneClick = (() => { const hs = [...document.querySelectorAll('.sa-lane .sa-lane-hd .nm')], cur = (document.querySelector('.sa-lane.on') || {}).dataset, b = cur && cur.lane;
    const h = hs.find(x => x.closest('.sa-lane').dataset.lane !== b); if (!h) return null; const r = h.getBoundingClientRect(), t = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
    if (t) t.click(); const after = (document.querySelector('.sa-lane.on') || {}).dataset; return (after && after.lane) === b; })();
  await n14Mode('studio'); const back = N14_OFF.filter(id => { const e = $(id); return !e || e.closest('[inert]') || +getComputedStyle(e).opacity < 0.99; });
  const ok = searched && selected && raised && guideLive && Object.values(off).every(Boolean) && laneClick === true && !back.length;
  return { pass: ok, searched, sectionSelected: selected, energyRaised: raised, guidanceLive: guideLive, inactiveInGuided: off, laneClickIgnored: laneClick, stillOffInStudio: back }; }
// Guided and Studio switch back and forth without changing the project or the selected section; the mode is kept
// across a reload; on a phone Guided is still the phone screen (the step rail; S16 changes phones). (Guards: the switch
// was built with check 1; proven by mutants.)
export async function n14ToggleSet() { await demoInPanel(); await settle(300);
  const secs = [...document.querySelectorAll('#saSecs .sa-sec[data-start]')]; secs[1].click(); await settle(300);
  const sel = () => (document.querySelector('#saSecs .sa-sec.on') || {}).dataset, snap0 = S().snapshot(), s0 = sel() && sel().start;
  await n14Mode('guided'); const g1 = sel() && sel().start; await n14Mode('studio'); await n14Mode('guided');
  const same = S().snapshot() === snap0, kept = g1 === s0 && (sel() && sel().start) === s0, gm = document.body.classList.contains('gmode');
  return { pass: same && kept && gm, projectUnchanged: same, selectionKept: kept, selected: [s0, g1], gmode: gm }; }
export async function n14ToggleKept() { await settle(900);
  const gm = document.body.classList.contains('gmode'), on = (document.querySelector('button[data-m="guided"].on') || null) !== null;
  await n14Mode('studio'); const back = !document.body.classList.contains('gmode');
  return { pass: gm && on && back, guidedAfterReload: gm, switchShowsGuided: on, studioAgain: back }; }
export async function n14PhoneSet() { await settle(600); localStorage.setItem('aura-mode', 'guided'); return { pass: true }; }
export async function n14PhoneSeen() { await settle(900); const cl = document.body.classList, rail = $('rail'), r = rail && rail.getBoundingClientRect();
  return { pass: cl.contains('guided') && !cl.contains('gmode') && !!r && r.height > 0, guided: cl.contains('guided'), gmode: cl.contains('gmode'), stepRail: r && Math.round(r.height) }; }
// S15: a primary call to action is a visible button filled with the accent violet that is not a selected or pressed
// state (a tab, a segment, a toggle) and not an energy point.
const n15Primary = () => [...document.querySelectorAll('button, [role="button"]')].filter(b => { const r = b.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false;
  if (b.closest('[inert]') || b.matches('.sa-epoint, [aria-pressed="true"], [aria-selected="true"], [role="tab"], .on')) return false; const cs = getComputedStyle(b);
  if (cs.visibility === 'hidden' || +cs.opacity < 0.5) return false;
  return ((cs.backgroundImage + ' ' + cs.backgroundColor).match(/rgba?\([^)]*\)/g) || []).some(c => { const [R, G, B, A = 1] = c.match(/[\d.]+/g).map(Number); return A > 0.6 && B > 200 && R > 90 && G < 110; }); });
const n15OnScreen = b => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; };
// A first visit, the tour closed: exactly one primary call to action on screen, ▶ Play, visible without scrolling. After
// the first Play the screen is as before: Export is primary again.
export async function n15OneFirstAction() { await settle(1500); const x = $('auraTourClose'); if (x && x.getBoundingClientRect().width) { x.click(); await settle(400); }
  const p = n15Primary(), name = b => (b.id || b.className.split(' ')[0]) + ':' + b.textContent.trim().slice(0, 16);
  const one = p.length === 1 && p[0] === $('play') && n15OnScreen(p[0]);
  $('play').click(); await settle(1200); $('play').click(); await settle(500);
  // after: the screen as it always was (Export primary on a desktop; on the classic phone, Play backing; on the phone
  // dashboard, S16, Play stays the one primary and the beginner's look is gone)
  const after = n15Primary(), exportBack = innerWidth >= 768 ? (after.includes($('exportX')) || after.includes($('export')))
    : document.body.classList.contains('phonedash') ? !document.body.classList.contains('beginner') : after.includes($('readyPlay'));
  return { pass: one && exportBack, primaryBefore: p.map(name), playOnScreen: n15OnScreen($('play')), primaryAfterFirstPlay: after.map(name) }; }
// A first visit before Play: every meter empty, no meter paints for a second, and the Master's readouts (S, I, TP and
// the File line) show no numbers. Play starts them.
export async function n15QuietUntilPlaying() { await settle(2500); const x = $('auraTourClose'); if (x && x.getBoundingClientRect().width) { x.click(); await settle(300); }
  const nums = () => ['mLufsS', 'mLufsI', 'mTp', 'mFile'].map(id => [id, ($(id) || {}).textContent || '']).filter(([, t]) => /\d/.test(t));
  const p0 = MX().meterPaints ? MX().meterPaints() : null; await settle(1000); const paints = p0 == null ? null : MX().meterPaints() - p0;
  const empty0 = n13Empty(), before = nums(), quiet = empty0 && paints === 0 && before.length === 0;
  $('play').click(); await settle(2500); const live = nums().map(([id]) => id); $('play').click(); await settle(300);
  return { pass: quiet && live.includes('mLufsI'), metersEmptyBeforePlay: empty0, paintsIdle: paints, numbersBeforePlay: before, numbersWhilePlaying: live }; }
// Every visible control in Studio at 1440 (the demo, the mixer showing) has a tooltip in plain words: a title (or a
// described-by text) of at least three words. A control named with jargon (LUFS, dBTP, EQ, Pan, Mute, Solo, Reverb or
// Delay sends, Snap, BPM, Swing, Intensity, Warmth, Movement, Space, Preserve, Loop) explains it: at least six words.
const N15_JARGON = /\b(LUFS|dBTP|EQ|Pan|Mute|Solo|Reverb|Delay|Snap|BPM|Swing|Intensity|Warmth|Movement|Space|Preserve|Loop)\b/i;
export async function n15Tooltips() { await demoInPanel(); await settle(300);
  const ctl = [...document.querySelectorAll('button, input:not([type="hidden"]), select, [role="slider"], [role="tab"], a[href]')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('[inert]') && getComputedStyle(e).visibility !== 'hidden'; });
  const tip = e => (e.getAttribute('title') || (e.getAttribute('aria-describedby') || '').split(/\s+/).map(id => ($(id) || {}).textContent || '').join(' ')).trim();
  const nameOf = e => (e.getAttribute('aria-label') || e.textContent || e.getAttribute('placeholder') || e.id || '').trim().replace(/\s+/g, ' ');
  const words = t => (t.match(/[A-Za-zÀ-ɏ'’-]+/g) || []).length;
  const bad = ctl.map(e => { const t = tip(e), n = nameOf(e), jar = N15_JARGON.test(n) || /^[MS]$/.test((e.textContent || '').trim()); return { id: idOf(e), name: n.slice(0, 30), tip: t.slice(0, 40), need: jar ? 6 : 3, ok: words(t) >= (jar ? 6 : 3) }; }).filter(x => !x.ok);
  return { pass: ctl.length > 50 && !bad.length, controls: ctl.length, without: bad.length, first: bad.slice(0, 25) }; }
// A featured card is draggable. Dropped on another instrument's lane it changes nothing and says where that sound goes;
// dropped on its own track's lane it gives that track the sound as one undo step, and Undo puts the old sound back.
const n15Drag = (card, lane) => { const dt = new DataTransfer(), D = (t, el) => el.dispatchEvent(new DragEvent(t, { bubbles: true, cancelable: true, dataTransfer: dt }));
  D('dragstart', card); D('dragenter', lane); const over = !D('dragover', lane); D('drop', lane); D('dragend', card); return over; };
export async function n15DropPreset() { await settle(900);
  const card = featCard('deep-pulse'); if (!card) return { pass: false, why: 'no Deep pulse card' };
  const lane = id => document.querySelector('.sa-lane[data-lane="' + id + '"]'), bs = $('bassStyle'), before = bs.value;
  if (before === '808') return { pass: false, why: 'the bass is already 808, so a drop would prove nothing' };
  const draggable = card.getAttribute('draggable') === 'true';
  const d0 = S().undoDepth(); n15Drag(card, lane('melody')); await settle(400);
  const wrongKept = bs.value === before && S().undoDepth() === d0, said = /bass/i.test(($('toast') || {}).textContent || '');
  const accepted = n15Drag(card, lane('bass')); await settle(400); const applied = bs.value, steps = S().undoDepth() - d0;
  $('undoX').click(); await settle(500); const undone = bs.value;
  return { pass: draggable && wrongKept && said && accepted && applied === '808' && steps === 1 && undone === before,
    draggable, wrongLaneChangesNothing: wrongKept, saidWhereItGoes: said, bassLaneAccepts: accepted, applied, undoSteps: steps, afterUndo: undone }; }
// Each of the section's energy sliders (Intensity, Warmth, Movement, Space), dragged as a hand drags a slider (a stream of
// input events, then one change), is ONE undo step, and Undo puts the value back.
export async function n15SliderOneStep() { await demoInPanel(); await settle(300);
  const out = {};
  for (const id of ['drInt', 'drWarm', 'drMove', 'drSpace']) { const el = $(id); if (!el) { out[id] = 'missing'; continue; }
    const v0 = +el.value, d0 = S().undoDepth(), dir = v0 > 50 ? -1 : 1;
    for (let k = 1; k <= 6; k++) { el.value = String(v0 + dir * k * 5); el.dispatchEvent(new Event('input', { bubbles: true })); await settle(30); }
    el.dispatchEvent(new Event('change', { bubbles: true })); await settle(700);
    const steps = S().undoDepth() - d0; $('undoX').click(); await settle(500); out[id] = { from: v0, steps, afterUndo: +$(id).value }; }
  const ok = Object.values(out).every(o => o && o.steps === 1 && Math.abs(o.afterUndo - o.from) <= 1);
  return { pass: ok, sliders: out }; }
// An Apply is heard in the export: with the last section's Intensity set far from where it is, Apply (one undo step)
// changes the rendered file, and Undo puts the file back exactly. A fingerprint of every 7th sample, weighted by position.
// The export repeats to within about 1e-6 of this fingerprint, so a change counts above 1e-4 (a hundred times that). (A
// guard: Apply already reached the export; this holds it.)
const n15Fp = b => { let s = 0; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i += 7) s += d[i] * d[i] * (1 + (i % 13)); } return s; };
export async function n15ApplyInExport() { await demoInPanel(); await settle(300);
  const secs = [...document.querySelectorAll('#saSecs .sa-sec[data-start]')]; secs[secs.length - 1].click(); await settle(300);
  const el = $('drInt'), v0 = +el.value; el.value = String(v0 > 50 ? 5 : 100); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); await settle(700);
  const ap = $('drApply'); if (!ap || ap.disabled) return { pass: false, why: 'Apply is not available', disabled: ap && ap.disabled };
  // The engine's own repeat noise, measured here: the same song rendered three times (WebKit's renders differ by about 3e-6;
  // a fixed 1e-6 bound failed rc.13's first gate while Undo was exact). Undo's restore is proven by the saved state being
  // identical; the file after Undo must be within ten times that noise, and Apply's change over fifty times it.
  const rel = (x, y) => Math.abs(x - y) / Math.max(1e-9, Math.abs(x)), snap0 = S().snapshot();
  const a = n15Fp(await S().renderExport()), noise = Math.max(rel(a, n15Fp(await S().renderExport())), rel(a, n15Fp(await S().renderExport()))), d0 = S().undoDepth();
  ap.click(); await settle(900); const steps = S().undoDepth() - d0, b = n15Fp(await S().renderExport());
  $('undoX').click(); await settle(700); const stateBack = S().snapshot() === snap0, c = n15Fp(await S().renderExport());
  return { pass: steps === 1 && rel(a, b) > Math.max(1e-4, 50 * noise) && stateBack && rel(a, c) <= Math.max(1e-6, 10 * noise),
    undoSteps: steps, changedByApply: +rel(a, b).toFixed(5), repeatNoise: noise, stateBackAfterUndo: stateBack, offAfterUndo: rel(a, c) }; }
// S16: on a phone (≤ 480 px) four tabs, Sounds, Arrange, Mix and Aura; each shows its own region and no other, filling
// the screen's width (±24 px); no classic room shows.
const N16_TABS = { Sounds: '#browser', Arrange: '#studioArr', Mix: '#studioEdHost', Aura: '#inspect' };
const n16Shown = sel => { const e = document.querySelector(sel), r = e && e.getBoundingClientRect(); return !!r && r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
export async function n16Tabs() { await settle(900);
  const bar = $('phoneTabs'), tabs = bar ? [...bar.querySelectorAll('[role="tab"]')] : [], names = tabs.map(t => t.textContent.trim());
  if (JSON.stringify(names) !== JSON.stringify(Object.keys(N16_TABS))) return { pass: false, names, classicBar: n16Shown('.wtabs') };
  const res = {};
  for (const t of tabs) { t.click(); await settle(350); const name = t.textContent.trim(), own = document.querySelector(N16_TABS[name]), r = own && own.getBoundingClientRect();
    res[name] = { shown: Object.keys(N16_TABS).filter(k => n16Shown(N16_TABS[k])), selected: t.getAttribute('aria-selected') === 'true', width: r && Math.round(r.width),
      classicRoom: [...document.querySelectorAll('.wview.on')].some(v => v.getBoundingClientRect().height > 0) }; }
  const ok = Object.entries(res).every(([k, v]) => v.selected && JSON.stringify(v.shown) === JSON.stringify([k]) && v.width >= innerWidth - 24 && !v.classicRoom);
  return { pass: ok, tabs: res }; }
// On the phone's Arrange panel the arrangement scrolls sideways (the song is wider than the screen) and the track names
// stay in place while the clips move under them.
export async function n16StickyTracks() { await demoInPanel(); await settle(300);
  const tab = document.querySelector('#phoneTabs [data-p="arrange"]'); if (!tab) return { pass: false, why: 'no Arrange tab' }; tab.click(); await settle(400);
  const arr = $('studioArr'), name = document.querySelector('.sa-lane .sa-lane-hd .nm'), clip = document.querySelector('.sa-lane .sa-clip');
  if (!name || !clip) return { pass: false, why: 'no lane name or clip on the phone', name: !!name, clip: !!clip };
  const wide = arr.scrollWidth > arr.clientWidth + 20, n0 = name.getBoundingClientRect().left, c0 = clip.getBoundingClientRect().left;
  arr.scrollLeft = 160; arr.dispatchEvent(new Event('scroll')); await settle(250);
  const n1 = name.getBoundingClientRect().left, c1 = clip.getBoundingClientRect().left;
  return { pass: wide && Math.abs(n1 - n0) <= 1 && c0 - c1 >= 100, scrollsSideways: wide, scroll: [arr.scrollWidth, arr.clientWidth], nameMoved: Math.round(n1 - n0), clipMoved: Math.round(c0 - c1) }; }
// Play, Record and Export sit in a bar at the bottom of the phone's screen (their bottoms within the last 120 px, fixed),
// on every panel, and stay put while a panel scrolls; Play still plays.
export async function n16TransportFixed() { await settle(900);
  const ids = ['play', 'recX', 'navExport'], at = () => ids.map(id => { const e = $(id), r = e && e.getBoundingClientRect(); return r && r.width > 0 ? Math.round(r.bottom) : null; });
  const res = {};
  for (const p of ['sounds', 'arrange', 'mix', 'aura']) { const t = document.querySelector('#phoneTabs [data-p="' + p + '"]'); if (!t) return { pass: false, why: 'no ' + p + ' tab' };
    t.click(); await settle(300); const b0 = at(); const sc = [$('browser'), $('studioArr'), $('studioEdHost'), $('inspect')].find(e => e && e.getBoundingClientRect().height > 0 && e.scrollHeight > e.clientHeight);
    if (sc) { sc.scrollTop = 200; await settle(150); } res[p] = { before: b0, afterScroll: at(), scrolled: !!sc }; }
  const fixedOk = Object.values(res).every(v => v.before.every(b => b != null && b >= innerHeight - 120 && b <= innerHeight) && JSON.stringify(v.before) === JSON.stringify(v.afterScroll));
  $('play').click(); await settle(1200); const playing = $('play').classList.contains('on'); $('play').click(); await settle(300);
  return { pass: fixedOk && playing, panels: res, viewport: innerHeight, playPlays: playing }; }
// No phone panel makes the page wider than the screen (the arrangement scrolls inside itself).
export async function n16NoOverflow() { await demoInPanel(); await settle(300);
  const res = {};
  for (const p of ['sounds', 'arrange', 'mix', 'aura']) { const t = document.querySelector('#phoneTabs [data-p="' + p + '"]'); if (!t) return { pass: false, why: 'no ' + p + ' tab' };
    t.click(); await settle(300); const wide = [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0) || r.right <= innerWidth + 1) return false;
      for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const ox = getComputedStyle(a).overflowX; if (ox !== 'visible') return false; } return true; }).slice(0, 4).map(idOf);
    res[p] = { pageWidth: document.documentElement.scrollWidth, wide }; }
  return { pass: Object.values(res).every(v => v.pageWidth <= innerWidth && !v.wide.length), viewport: innerWidth, panels: res }; }


// ---- rc.15 core path (docs/superpowers/plans/2026-11-05-core-path-rc15.md): Philip's own beat is the song ----
// A 16-bit stereo WAV made here, so every check owns its audio: `fill(t)` gives the sample at t seconds.
const cpWav = (secs, fill, sr = 44100) => { const n = Math.round(secs * sr), v = new DataView(new ArrayBuffer(44 + n * 4)), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, sr, true);
  v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, fill(i / sr))) * 32767 | 0; v.setInt16(44 + i * 4, s, true); v.setInt16(46 + i * 4, s, true); } return v.buffer; };
// A 140 BPM beat (a 55 Hz kick each beat, a 41 Hz line under it, a noise hat each eighth) with a silent stretch
// [gap0, gap1): anything Aura adds of its own would sound there, and its edges show the beat's own speed.
let cpSeed = 9; const cpNoise = () => (cpSeed = (cpSeed * 16807) % 2147483647) / 2147483647 * 2 - 1;
const cpBeat = (secs = 20, gap = [8, 12]) => cpWav(secs, t => { if (t >= gap[0] && t < gap[1]) return 0; const b = 60 / 140, tb = t % b, t8 = t % (b / 2);
  return 0.45 * Math.sin(2 * Math.PI * 55 * tb) * Math.exp(-tb * 18) + 0.15 * Math.sin(2 * Math.PI * 41 * t) + 0.12 * cpNoise() * Math.exp(-t8 * 60); });
const cpFile = (bytes, name) => new File([bytes], name, { type: 'audio/wav' });
// A file handed to a file input the way the browser hands a picked one: its files set, then `change`.
const cpGive = (input, file) => { const dt = new DataTransfer(); dt.items.add(file); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true })); };
const cpWait = async (ok, ms = 8000) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (ok()) return true; await settle(100); } return !!ok(); };
// Level of a rendered buffer over [a, b) seconds, in dBFS (both channels).
const cpDb = (buf, a, b) => { let s = 0, n = 0; for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c);
  for (let i = Math.floor(a * buf.sampleRate); i < Math.min(d.length, Math.floor(b * buf.sampleRate)); i++) { s += d[i] * d[i]; n++; } } return n && s > 0 ? +(10 * Math.log10(s / n)).toFixed(1) : -200; };
// The first time at or after `from` seconds where the buffer passes `lvl`: where sound starts again.
const cpOnset = (buf, from, lvl = 0.01) => { const d = buf.getChannelData(0); for (let i = Math.floor(from * buf.sampleRate); i < d.length; i++) if (Math.abs(d[i]) > lvl) return +(i / buf.sampleRate).toFixed(3); return -1; };
const cpAuraClips = () => ['drums', 'bass', 'keys', 'melody'].map(id => document.querySelectorAll(`.sa-lane[data-lane="${id}"] .sa-clip`).length).reduce((a, c) => a + c, 0);
// Sing over my beat, given a file: the dedicated input every way in uses.
async function cpSingOver(file) { const fi = $('beatFile'); if (!fi) return { ok: false, why: 'no #beatFile: no way to sing over my own beat' };
  cpGive(fi, file); const ok = await cpWait(() => S().hasSample() && !S().sampleMuted() && !!(JSON.parse(S().snapshot()).beat), 10000); await settle(400); return { ok }; }

// 1. Sing over my beat: the file is the backing, in the track, at its own speed; Aura's parts are empty; the export is the
// beat's length and silent where the beat is silent (Aura's own parts would sound there).
export async function cp1MyBeatIsTheSong() {
  await settle(300); const go = await cpSingOver(cpFile(cpBeat(20, [8, 12]), 'my-beat.wav')); if (!go.ok) return { pass: false, ...go };
  const buf = await S().renderExport(), secs = +buf.duration.toFixed(3), body = cpDb(buf, 1, 7.5), gap = cpDb(buf, 8.4, 11.8), back = cpOnset(buf, 11.5), aura = cpAuraClips();
  const pass = Math.abs(secs - 20) <= 0.05 && body > -30 && gap < -70 && Math.abs(back - 12) <= 0.01 && aura === 0;
  return { pass, secs, bodyDb: body, gapDb: gap, beatBackAt: back, auraClips: aura, muted: S().sampleMuted() };
}
// Counts the beat picker opening (the browser's file dialog cannot open in a check) while `run` does what a person does.
async function cpSpyPick(run) { const fi = $('beatFile'); if (!fi) return { picks: -1, why: 'no #beatFile' }; let n = 0; fi.click = () => { n++; };
  try { await run(); await settle(350); } finally { delete fi.click; } return { picks: n }; }
const cpRefInput = () => [...document.querySelectorAll('input[type=file]')].find(i => i.accept === 'audio/*,video/*' && !i.id);
// 2. Every way in leads to it: the Welcome's chip, the project menu (⋯ on a phone), and the import card, where a song
// already imported becomes the beat without picking it again.
export async function cp2MyBeatWays() {
  const phone = innerWidth < 481, out = {};
  await ensureWelcome(); const chip = document.querySelector('#welcome .wchip[data-w="mybeat"]');
  out.welcome = chip ? Object.assign({ label: chip.textContent.trim(), shown: shown(chip) }, await cpSpyPick(async () => chip.click()), { closed: !welcomeOpen() }) : null;
  await settle(200);
  if (phone) { const m = $('mMore'); if (m) { m.click(); await settle(400); }
    const row = [...document.querySelectorAll('.msrow')].find(b => /sing over my beat/i.test(b.textContent));
    out.menu = row ? Object.assign({ label: row.textContent.trim(), shown: shown(row) }, await cpSpyPick(async () => row.click())) : null; }
  else { const pb = $('projMenuBtn') || $('projX'); if (pb) { pb.click(); await settle(300); }
    const it = [...document.querySelectorAll('#projmenu .projmi')].find(b => /sing over my beat/i.test(b.textContent));
    out.menu = it ? Object.assign({ label: it.textContent.trim(), shown: shown(it) }, await cpSpyPick(async () => it.click())) : null; }
  await settle(200);
  // the card: a song imported the ordinary way (a reference), then made the beat from there
  const ri = cpRefInput(); if (!ri) return { pass: false, why: 'no reference input', ...out };
  cpGive(ri, cpFile(cpBeat(12, [5, 7]), 'ref-beat.wav')); await cpWait(() => S().hasSample(), 10000); await settle(600);
  const card = $('refMyBeat'); if (card) card.scrollIntoView({ block: 'center' }); await settle(150);
  out.card = card ? Object.assign({ label: card.textContent.trim(), shown: shown(card) }, await cpSpyPick(async () => card.click())) : null;
  if (card) await cpWait(() => !!JSON.parse(S().snapshot()).beat, 10000);
  const b = JSON.parse(S().snapshot()).beat || null; out.after = { beat: b && b.name, muted: S().sampleMuted(), auraClips: cpAuraClips() };
  const ok = x => !!x && x.shown && /sing over my beat|my beat/i.test(x.label);
  const pass = ok(out.welcome) && out.welcome.picks === 1 && out.welcome.closed && ok(out.menu) && out.menu.picks === 1
    && ok(out.card) && out.card.picks === 0 && out.after.beat === 'ref-beat.wav' && out.after.muted === false && out.after.auraClips === 0;
  return { pass, W: innerWidth, ...out };
}
// 3. Tempo, for the grid only (the beat plays as it is): Aura offers what it heard and its double (or half), and takes
// the number the singer types from FL Studio. Each is one undo step, and none changes how the beat sounds.
export async function cp3MyBeatTempo() {
  await settle(300); const go = await cpSingOver(cpFile(cpBeat(20, [8, 12]), 'my-beat.wav')); if (!go.ok) return { pass: false, ...go };
  const row = $('beatTempo'); if (row) row.scrollIntoView({ block: 'center' }); await settle(150);
  const btns = row ? [...row.querySelectorAll('button[data-bt]')] : [], nums = btns.map(b => +b.dataset.bt), bpm = () => +$('bpm').value, start = bpm();
  if (!row || !shown(row) || btns.length !== 2) return { pass: false, why: 'no tempo choice for the beat', shown: !!row && shown(row), nums };
  const other = btns.find(b => +b.dataset.bt !== start); other.click(); await settle(300); const picked = bpm(), d0 = S().undoDepth();
  const inp = $('beatTempoIn'); inp.value = '140'; inp.dispatchEvent(new Event('change', { bubbles: true })); await settle(300); const typed = bpm(), d1 = S().undoDepth();
  $('undoX').click(); await settle(400); const undone = bpm();
  const buf = await S().renderExport(), back = cpOnset(buf, 11.5);
  const pass = nums.includes(start) && (Math.abs(nums[0] * 2 - nums[1]) <= 1 || Math.abs(nums[1] * 2 - nums[0]) <= 1) && picked === +other.dataset.bt && typed === 140 && d1 === d0 + 1 && undone === picked && Math.abs(back - 12) <= 0.01;
  return { pass, start, nums, picked, typed, undone, undoSteps: d1 - d0, beatBackAt: back };
}
const cpTone = (secs, hz = 1234, amp = 0.3) => cpWav(secs, t => amp * Math.sin(2 * Math.PI * hz * t));
const cpSetTempo = async v => { const i = $('beatTempoIn'); if (!i) return false; i.value = String(v); i.dispatchEvent(new Event('change', { bubbles: true })); await settle(300); return +$('bpm').value === v; };
// Where a lane's first clip sits, as a share of the lane (0-100).
const cpClipPct = id => { const l = document.querySelector(`.sa-lane[data-lane="${id}"] .sa-lane-body`), c = l && l.querySelector('.sa-clip'); if (!c) return null;
  const lr = l.getBoundingClientRect(), cr = c.getBoundingClientRect(); return { left: +((cr.left - lr.left) / lr.width * 100).toFixed(1), width: +(cr.width / lr.width * 100).toFixed(1) }; };
// 4. The whole beat is on screen: the ruler reaches its last bar (past 8 and past 32 when it is that long), and a take
// and the beat are drawn at their true lengths on it.
export async function cp4WholeBeat() {
  await settle(300); const go = await cpSingOver(cpFile(cpBeat(60, [20, 22]), 'long-beat.wav')); if (!go.ok) return { pass: false, ...go };
  const tempoSet = await cpSetTempo(140), barSec = 240 / 140, want = Math.ceil(60 / barSec - 1e-6);   // 35 bars: past 32 too
  S().voxSelect('vocals'); await S().recordFromBlob(new Blob([cpTone(50)], { type: 'audio/wav' }), 0); await settle(600);
  const ticks = document.querySelectorAll('#saRuler .sa-rtick').length, span = ticks * barSec, take = cpClipPct('voice'), beatClip = cpClipPct('atmosphere');
  const wantTake = 50 / span * 100, wantBeat = 60 / span * 100;
  const pass = tempoSet && ticks === want && !!take && Math.abs(take.left) <= 0.5 && Math.abs(take.width - wantTake) <= 1 && !!beatClip && Math.abs(beatClip.width - wantBeat) <= 1;
  return { pass, tempoSet, ticks, wantBars: want, take, wantTakeWidth: +wantTake.toFixed(1), beatClip, wantBeatWidth: +wantBeat.toFixed(1) };
}
const cpBar = () => parseInt((($('readout') || {}).textContent || '0'), 10);
// A click on the ruler at the middle of bar `n` (1-based), the way a person clicks it.
const cpRulerClick = n => { const t = innerWidth < 481 && document.querySelector('#phoneTabs [data-p="arrange"]'); if (t && t.getAttribute('aria-selected') !== 'true') t.click();   // on a phone the ruler is on the Arrange tab
  const r = $('saRuler'); if (!r) return false; const k = r.querySelectorAll('.sa-rtick').length, b = r.getBoundingClientRect();
  r.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: b.left + b.width * ((n - 0.5) / k), clientY: b.top + b.height / 2 })); return true; };
// 5. Where Play starts: a click on the ruler sets the bar; Play starts the beat (heard, not just drawn) and the readout
// there; ■ goes back to that bar, and ■ again, stopped, goes back to bar 1.
export async function cp5StartPoint() {
  await settle(300); const go = await cpSingOver(cpFile(cpBeat(40, [20, 22]), 'start-beat.wav')); if (!go.ok) return { pass: false, ...go };
  await cpSetTempo(140); if (!cpRulerClick(11)) return { pass: false, why: 'no ruler' }; await settle(250);
  const set = cpBar(); $('play').click(); await settle(1000); const playing = cpBar(), beatOn = S().liveDb('beat');
  await settle(2600); const beatInGap = S().liveDb('beat');        // bar 11 starts at 17.1 s, so 3.6 s on is 20.7 s: the beat's silence
  $('stopX').click(); await settle(300); const back = cpBar(); $('stopX').click(); await settle(300); const home = cpBar();
  const pass = set === 11 && playing === 11 && beatOn > -45 && beatInGap < -70 && back === 11 && home === 1;
  return { pass, set, playing, beatOn, beatInGap, back, home };
}
// 6. ▶ plays the recorded vocals too (live rc.14 played the backing only: Play never scheduled a take), and from the start
// point a take plays from inside, where that bar falls in it.
export async function cp6PlayHearsTakes() {
  await settle(300); const go = await cpSingOver(cpFile(cpBeat(40, [30, 32]), 'takes-beat.wav')); if (!go.ok) return { pass: false, ...go };
  await cpSetTempo(140); S().voxSelect('vocals');
  // the take sings 0-5.5 s and 8.5-12 s, and is silent between: bar 5 (6.9 s) falls in the silence, so from there the take
  // must play from inside (silent), not from its own start (singing)
  await S().recordFromBlob(new Blob([cpWav(12, t => (t < 5.5 || t >= 8.5) ? 0.3 * Math.sin(2 * Math.PI * 1234 * t) : 0)], { type: 'audio/wav' }), 0); await settle(500);
  $('play').click(); await settle(900); const top = { sources: S().takeLive().sources, vocals: S().liveDb('vocals') }; $('stopX').click(); await settle(300);
  cpRulerClick(5); await settle(250); $('play').click(); await settle(900);           // bar 5 is 6.9 s: inside the take's silence
  const inside = { sources: S().takeLive().sources, vocals: S().liveDb('vocals') }; $('stopX').click(); await settle(300);
  cpRulerClick(9); await settle(250); $('play').click(); await settle(900);           // bar 9 is 13.7 s: after it ends
  const after = { sources: S().takeLive().sources, vocals: S().liveDb('vocals') }; $('stopX').click(); await settle(300);
  const pass = top.sources >= 1 && top.vocals > -45 && inside.sources >= 1 && inside.vocals < -70 && after.sources === 0 && after.vocals < -70;
  return { pass, top, inside, after };
}
// A microphone for the record path in both engines: getUserMedia answers with a tone from the page's own audio context, so
// ●, MediaRecorder, Stop, the decode and the lane all run as they do for a singer. Returns a function that puts it back.
const cpFakeMic = (hz = 600) => { const md = navigator.mediaDevices, orig = md.getUserMedia;
  md.getUserMedia = async () => { const ac = window.__auraVocal.audioContext(), o = ac.createOscillator(), g = ac.createGain(), d = ac.createMediaStreamDestination();
    o.frequency.value = hz; g.gain.value = 0.3; o.connect(g); g.connect(d); o.start(); return d.stream; };
  return () => { md.getUserMedia = orig; }; };
const cpRec = async secs => { const c = $('countin'); if (c && c.checked) c.click(); const r = $('recX'); r.click(); await cpWait(() => r.classList.contains('on'), 5000); await settle(secs * 1000); };
const cpRecStop = async id => { const before = S().voxBuffer(id); $('recX').click(); await cpWait(() => S().voxBuffer(id) && S().voxBuffer(id) !== before, 10000); await settle(500); };
// 7. While recording, the other vocal tracks play (a double is sung against the Lead); the armed track's own earlier audio
// does not (it is being recorded over).
export async function cp7HearWhileRecording() {
  await settle(300); const go = await cpSingOver(cpFile(cpBeat(40, [30, 32]), 'hear-beat.wav')); if (!go.ok) return { pass: false, ...go };
  await cpSetTempo(140);
  S().voxSelect('vocals'); await S().recordFromBlob(new Blob([cpTone(20, 1234)], { type: 'audio/wav' }), 0);
  S().voxSelect('double'); await S().recordFromBlob(new Blob([cpTone(20, 330)], { type: 'audio/wav' }), 0); await settle(400);
  const back = cpFakeMic(600); let during;
  try { await cpRec(1.2); during = { tracks: S().takeLive().tracks.slice(), lead: S().liveDb('vocals'), double: S().liveDb('double') }; await cpRecStop('double'); } finally { back(); }
  const pass = during.tracks.join() === 'vocals' && during.lead > -45 && during.double < -70;
  return { pass, during };
}
// What a vocal track plays at timeline second t, read from its clips and buffer (what the export and Play schedule from):
// the strength of `hzs` over 0.2 s there, or null where no clip covers t.
const cpTrackAt = (id, t, hzs = [600, 1234]) => { const was = S().voxBuffer ? null : null; S().voxSelect(id); const buf = S().voxBuffer(id), clips = S().takeClips();
  const c = clips.find(k => t >= k.at && t < k.at + (k.to - k.from) / (k.rate || 1)); if (!buf || !c) return null; const sr = buf.sampleRate, d = buf.getChannelData(0);
  const p0 = Math.floor((c.from + (t - c.at) * (c.rate || 1)) * sr), n = Math.floor(0.2 * sr), out = {};
  hzs.forEach(hz => { const k = 2 * Math.cos(2 * Math.PI * hz / sr); let a = 0, b = 0; for (let i = p0; i < Math.min(d.length, p0 + n); i++) { const x = d[i] + k * a - b; b = a; a = x; } out[hz] = +(Math.sqrt(Math.max(0, a * a + b * b - k * a * b)) / (n / 2)).toFixed(3); });
  return out; };
// 8. Punch-in: recording again on a track from the start point replaces only the stretch it covers; the track's audio
// before and after it stays. One ↶ puts the track back as it was.
export async function cp8PunchIn() {
  await settle(300); const go = await cpSingOver(cpFile(cpBeat(40, [30, 32]), 'punch-beat.wav')); if (!go.ok) return { pass: false, ...go };
  await cpSetTempo(140); S().voxSelect('vocals'); await S().recordFromBlob(new Blob([cpTone(20, 1234)], { type: 'audio/wav' }), 0); await settle(300);
  cpRulerClick(5); await settle(250);                                       // bar 5 is 6.86 s
  const back = cpFakeMic(600); try { await cpRec(3); await cpRecStop('vocals'); } finally { back(); }
  const at = t => cpTrackAt('vocals', t), after = { s3: at(3), s8: at(8), s14: at(14), clips: S().takeClips().length };
  $('undoX').click(); await settle(400);
  const undone = { s8: at(8), clips: S().takeClips().length };
  const has = (r, hz) => !!r && r[hz] > 0.1, not = (r, hz) => !!r && r[hz] < 0.02;
  const pass = has(after.s3, 1234) && not(after.s3, 600) && has(after.s8, 600) && not(after.s8, 1234) && has(after.s14, 1234) && not(after.s14, 600)
    && after.clips === 3 && has(undone.s8, 1234) && not(undone.s8, 600) && undone.clips === 1;
  return { pass, after, undone };
}
// 9. A vocal file (a take sung elsewhere) goes onto the armed track at the start point, by the punch-in rule, from the
// project menu (⋯ on a phone).
export async function cp9ImportTake() {
  await settle(300); const go = await cpSingOver(cpFile(cpBeat(40, [30, 32]), 'take-beat.wav')); if (!go.ok) return { pass: false, ...go };
  await cpSetTempo(140); cpRulerClick(5); await settle(250); S().voxSelect('double'); await settle(200);
  const phone = innerWidth < 481; let item = null;
  if (phone) { const m = $('mMore'); if (m) { m.click(); await settle(400); } item = [...document.querySelectorAll('.msrow')].find(b => /import a vocal/i.test(b.textContent)); }
  else { const pb = $('projMenuBtn') || $('projX'); if (pb) { pb.click(); await settle(300); } item = [...document.querySelectorAll('#projmenu .projmi')].find(b => /import a vocal/i.test(b.textContent)); }
  const fi = $('takeFile'); if (!item || !fi) return { pass: false, why: 'no way to import a vocal file', item: !!item, input: !!fi };
  let picks = 0; fi.click = () => { picks++; }; item.click(); await settle(300); delete fi.click;
  cpGive(fi, cpFile(cpTone(4, 600), 'my-vocal.wav')); await cpWait(() => !!S().voxBuffer('double'), 8000); await settle(500);
  S().voxSelect('double'); const c = S().takeClips()[0] || null, from = 4 * 240 / 140;
  const pass = picks === 1 && !!c && Math.abs(c.at - from) <= 0.05 && !!cpTrackAt('double', from + 1) && cpTrackAt('double', from + 1)[600] > 0.1 && cpTrackAt('double', from - 1) === null && !S().voxBuffer('vocals');
  return { pass, W: innerWidth, picks, clip: c && { at: +c.at.toFixed(3), len: +(c.to - c.from).toFixed(2) }, want: +from.toFixed(3), lead: !!S().voxBuffer('vocals') };
}
// 10. The beat is never stored (imported audio never is), so after a reload a my-beat project names the file it was built
// on, on its beat lane, and takes it back into the same project: the takes and the song stay, nothing becomes a new project.
export async function cp10BeatBackSetup() {
  await settle(300); const go = await cpSingOver(cpFile(cpBeat(20, [8, 12]), 'reload-beat.wav')); if (!go.ok) return { pass: false, ...go };
  await cpSetTempo(140); S().voxSelect('vocals'); await S().recordFromBlob(new Blob([cpTone(6, 1234)], { type: 'audio/wav' }), 0); await S().voxSaved(); await settle(300);
  sessionStorage.setItem('cp10', JSON.stringify({ snap: S().snapshot() })); return { pass: true };
}
export async function cp10BeatBack() {
  await settle(800); await S().voxReady(); await settle(300); if (innerWidth < 481) { const t = document.querySelector('#phoneTabs [data-p="arrange"]'); if (t) t.click(); await settle(300); }
  const was = JSON.parse(sessionStorage.getItem('cp10') || '{}'), st = JSON.parse(S().snapshot()), b = $('beatBack');
  const before = { beat: st.beat && st.beat.name, sample: S().hasSample(), take: !!S().voxBuffer('vocals'), prompt: b ? { shown: shown(b), text: b.textContent.trim() } : null, lane: ((document.querySelector('.sa-lane[data-lane="atmosphere"] .nm') || {}).textContent || '') };
  if (!b) return { pass: false, why: 'no #beatBack', before };
  const fi = $('beatFile'); let picks = 0; fi.click = () => { picks++; }; b.click(); await settle(300); delete fi.click;
  cpGive(fi, cpFile(cpBeat(20, [8, 12]), 'reload-beat.wav')); await cpWait(() => S().hasSample() && !S().sampleMuted(), 10000); await settle(500);
  const buf = await S().renderExport(), after = { sample: S().hasSample(), muted: S().sampleMuted(), take: !!S().voxBuffer('vocals'), sameSong: S().snapshot() === was.snap, secs: +buf.duration.toFixed(2), gapDb: cpDb(buf, 8.4, 11.8), bodyDb: cpDb(buf, 1, 5), promptGone: !$('beatBack') || !shown($('beatBack')) };
  const pass = before.beat === 'reload-beat.wav' && !before.sample && before.take && before.prompt.shown && /reload-beat\.wav/.test(before.prompt.text) && picks === 1
    && after.sample && !after.muted && after.take && after.sameSong && Math.abs(after.secs - 20) <= 0.05 && after.gapDb < -70 && after.bodyDb > -30 && after.promptGone;
  return { pass, W: innerWidth, before, picks, after };
}
// 11. A beat mastered loud (FL Studio exports peak near -0.3 dBFS) with a vocal sung over it: the export does not clip. Where
// there is no vocal the beat is exactly as it was (no limiter touches it there).
export async function cp11LoudBeatNoClip() {
  await settle(300); let sd = 3; const nz = () => (sd = (sd * 16807) % 2147483647) / 2147483647 * 2 - 1;
  const loud = cpWav(16, t => { const b = 60 / 140, tb = t % b; const x = 0.9 * Math.sin(2 * Math.PI * 50 * tb) * Math.exp(-tb * 6) + 0.35 * Math.sin(2 * Math.PI * 44 * t) + 0.25 * nz(); return Math.max(-0.966, Math.min(0.966, x)); });
  const go = await cpSingOver(cpFile(loud, 'loud-beat.wav')); if (!go.ok) return { pass: false, ...go };
  S().voxSelect('vocals'); await S().recordFromBlob(new Blob([cpTone(6, 440, 0.5)], { type: 'audio/wav' }), 0); await settle(400);
  const buf = await S().renderExport(); let peak = 0, over = 0; for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; if (a > 1) over++; } }
  // the beat alone (10-15 s, after the vocal): compare with the file itself, sample for sample
  const src = new DataView(loud), sr = buf.sampleRate, d0 = buf.getChannelData(0); let worst = 0;
  for (let i = Math.floor(10 * sr); i < Math.floor(15 * sr); i++) worst = Math.max(worst, Math.abs(d0[i] - src.getInt16(44 + i * 4, true) / 32767));
  const pass = over === 0 && peak <= 1 && worst < 0.002;
  return { pass, peak: +peak.toFixed(4), samplesOverFullScale: over, beatAloneDiff: +worst.toFixed(5) };
}
// 12. ↶ reaches a punch-in only while it is the last thing done: once another track gets its first take (sung or a
// file), ↶ leaves the punched track as it is (it undid the Lead's punch-in while the singer was on the Double).
// rc.16 (Philip, 2026-11-06, a first take is its own undo step): ↶ now removes the Double's first take, the last thing
// done, and the Lead keeps its punch-in; ↷ brings the Double back. In rc.15 a first take was not a step and ↶ went to
// the project (which is how a typed tempo came undone).
export async function cp12UndoAfterOtherTake() {
  await settle(300); const go = await cpSingOver(cpFile(cpBeat(40, [30, 32]), 'undo-beat.wav')); if (!go.ok) return { pass: false, ...go };
  await cpSetTempo(140); S().voxSelect('vocals'); await S().recordFromBlob(new Blob([cpTone(20, 1234)], { type: 'audio/wav' }), 0); await settle(300);
  await S().recordFromBlob(new Blob([cpTone(3, 600)], { type: 'audio/wav' }), -6); await settle(300);            // a punch-in from 6 s
  const punched = { clips: cpTrackClips('vocals'), s7: cpTrackAt('vocals', 7) };
  S().voxSelect('double'); await S().recordFromBlob(new Blob([cpTone(4, 900)], { type: 'audio/wav' }), 0); await settle(300);   // the Double's first take
  $('undoX').click(); await settle(400);
  const after = { clips: cpTrackClips('vocals'), s7: cpTrackAt('vocals', 7), double: !!S().voxBuffer('double') && cpTrackClips('double') === 1 };
  $('redoX').click(); await settle(400);
  const redone = { clips: cpTrackClips('vocals'), double: !!S().voxBuffer('double') && cpTrackClips('double') === 1 };
  const pass = punched.clips === 3 && !!punched.s7 && punched.s7[600] > 0.1 && after.clips === 3 && !!after.s7 && after.s7[600] > 0.1 && !after.double
    && redone.clips === 3 && redone.double;
  return { pass, punched, after, redone };
}
const cpTrackClips = id => { S().voxSelect(id); return S().takeClips().length; };
// 13. A punch-in joins the take it replaces without a click: across each punch point the old take fades out as the new
// one fades in (Pro Tools crossfades punch points too), so a voice sounding through the join is not cut mid-wave. Both
// joins are made to land mid-wave; the largest sample-to-sample step at each is compared with the steady voice's own.
export async function cp13PunchNoClick() {
  await settle(300); const go = await cpSingOver(cpFile(cpBeat(30, [2, 16]), 'join-beat.wav')); if (!go.ok) return { pass: false, ...go };
  S().voxSelect('vocals'); await S().recordFromBlob(new Blob([cpTone(20, 1234)], { type: 'audio/wav' }), 0); await settle(300);
  await S().recordFromBlob(new Blob([cpTone(3.013, 600)], { type: 'audio/wav' }), -6.1); await settle(300);   // 6.1 to 9.113 s
  const buf = await S().renderExport(), sr = buf.sampleRate, d = buf.getChannelData(0);
  const step = (a, b) => { let m = 0; for (let i = Math.max(1, Math.floor(a * sr)); i < Math.floor(b * sr); i++) m = Math.max(m, Math.abs(d[i] - d[i - 1])); return m; };
  const steady = Math.max(step(4, 5.5), step(7, 8.5));   // the old take's own steps, and the punch's
  const atIn = step(6.1 - 0.08, 6.1 + 0.03), atOut = step(9.113 - 0.08, 9.113 + 0.03);   // the export places takes up to ~30 ms early (LAT, Sync)
  const r = x => +(x / steady).toFixed(2), joins = { in: r(atIn), out: r(atOut) };
  // ...and the level does not jump across a join (both takes at full level at once): the loudest 2 ms there against the
  // steady voice's loudest 2 ms.
  const lvl = (a, b) => { let m = 0; for (let t = a; t < b; t += 0.002) { let s = 0, n = 0; for (let i = Math.floor(t * sr); i < Math.floor((t + 0.002) * sr); i++) { s += d[i] * d[i]; n++; } m = Math.max(m, Math.sqrt(s / n)); } return m; };
  const lv = Math.max(lvl(4, 5.5), lvl(7, 8.5)), level = { in: +(lvl(6.1 - 0.08, 6.1 + 0.03) / lv).toFixed(2), out: +(lvl(9.113 - 0.08, 9.113 + 0.03) / lv).toFixed(2) };
  return { pass: steady > 0.01 && joins.in < 1.6 && joins.out < 1.6 && level.in < 1.2 && level.out < 1.2 && cpTrackClips('vocals') === 3, joins, level, steady: +steady.toFixed(4) };
}
// The whole loop as Philip does it, on one screen size, measured on the file: Sing over my beat from the menu, the beat's tempo
// typed, a Lead take from bar 1, a punch-in at bar 9, ↶ and ↷ on it, a Double from bar 1 sung against the Lead, a vocal file
// onto Harmony at bar 5, ▶, Export. Every console error and warning in the page is counted from the first step.
export async function cpWalk() {
  const errs = [], ce = console.error, cw = console.warn; console.error = (...a) => { errs.push('error: ' + a.map(String).join(' ').slice(0, 160)); ce.apply(console, a); };
  console.warn = (...a) => { errs.push('warn: ' + a.map(String).join(' ').slice(0, 160)); cw.apply(console, a); }; const onErr = e => errs.push('uncaught: ' + String(e.message || e.reason || e).slice(0, 160));
  window.addEventListener('error', onErr); window.addEventListener('unhandledrejection', onErr);
  try {
    await settle(300); const phone = innerWidth < 481, at = {};
    if (phone) { $('mMore').click(); await settle(400); } else { ($('projMenuBtn') || $('projX')).click(); await settle(300); }
    const item = [...document.querySelectorAll(phone ? '.msrow' : '#projmenu .projmi')].find(b => /sing over my beat/i.test(b.textContent));
    if (!item) return { pass: false, why: 'no Sing over my beat in the menu' };
    const fi = $('beatFile'); let picks = 0; fi.click = () => { picks++; }; item.click(); await settle(300); delete fi.click;
    cpGive(fi, cpFile(cpBeat(40, [30, 32]), 'walk-beat.wav')); await cpWait(() => S().hasSample() && !S().sampleMuted() && !!JSON.parse(S().snapshot()).beat, 10000); await settle(400);
    at.tempo = await cpSetTempo(140);
    const mic = async (hz, secs, track, bar) => { S().voxSelect(track); cpRulerClick(bar); await settle(250); const back = cpFakeMic(hz); let heard;
      try { await cpRec(secs); heard = S().takeLive().tracks.slice(); await cpRecStop(track); } finally { back(); } return heard; };
    await mic(600, 3, 'vocals', 1); at.punchHeard = await mic(700, 2.5, 'vocals', 9);
    // ↶ and ↷ on the punch-in while it is the last thing done (a first take on another track hands ↶ back: cp12)
    // ↷ is judged on the track itself (its clips exactly as before ↶) and on the file (back to within 1% of what ↶ moved).
    // Not on the file alone to 1e-6: WebKit renders the very same project two ways (a take that plays to its buffer's end
    // stops one render quantum apart, 4e-4 on this fingerprint), which failed this once in the full run of 2026-11-05.
    const lat = () => { const c = window.__auraVocal && window.__auraVocal.audioContext && window.__auraVocal.audioContext(); return c ? +(((c.outputLatency || 0) + (c.baseLatency || 0)) * 1000).toFixed(2) : null; };
    const clipsNow = () => { S().voxSelect('vocals'); return JSON.stringify(S().takeClips()); };
    const T = () => ($('toast') || {}).textContent, c1 = clipsNow(), l1 = lat(), e1 = n15Fp(await S().renderExport()); $('undoX').click(); const tu = T(); await settle(400);
    const redoOn = !$('redoX').disabled, c0 = clipsNow(), l0 = lat(), e0 = n15Fp(await S().renderExport()); $('redoX').click(); const tr = T(); await settle(400);
    const c2 = clipsNow(), l2 = lat(), e2 = n15Fp(await S().renderExport());
    at.undoRedo = { undoChanged: c0 !== c1 && Math.abs(e0 - e1) / e1 > 1e-4, redoBack: c2 === c1 && Math.abs(e2 - e1) <= 0.01 * Math.abs(e1 - e0),
      fp: [e1, e0, e2].map(x => +x.toFixed(6)), latMs: [l1, l0, l2], toasts: [tu, tr], redoOn };
    at.doubleHeard = await mic(900, 2, 'double', 1);
    S().voxSelect('harmony'); cpRulerClick(5); await settle(250); const pm = phone ? $('mMore') : ($('projMenuBtn') || $('projX')); pm.click(); await settle(350);
    const imp = [...document.querySelectorAll(phone ? '.msrow' : '#projmenu .projmi')].find(b => /import a vocal/i.test(b.textContent)); const tf = $('takeFile');
    if (imp) { tf.click = () => {}; imp.click(); await settle(250); delete tf.click; } cpGive(tf, cpFile(cpTone(3, 1500), 'harmony.wav')); await cpWait(() => !!S().voxBuffer('harmony'), 8000); await settle(400);
    cpRulerClick(1); await settle(200); $('stopX').click(); await settle(200); $('play').click(); await settle(900); at.playing = S().takeLive().tracks.slice().sort().join(); $('stopX').click(); await settle(300);
    const ex = [...document.querySelectorAll('button')].find(b => /^Export( WAV)?$/.test(b.textContent.trim()) && shown(b)); if (ex) { ex.click(); await settle(1500); }
    const buf = await S().renderExport(), g = (t, hz) => { const sr = buf.sampleRate, d = buf.getChannelData(0), p0 = Math.floor(t * sr), n = Math.floor(0.3 * sr), k = 2 * Math.cos(2 * Math.PI * hz / sr); let a = 0, b2 = 0;
      for (let i = p0; i < p0 + n; i++) { const x = d[i] + k * a - b2; b2 = a; a = x; } return +(Math.sqrt(Math.max(0, a * a + b2 * b2 - k * a * b2)) / (n / 2)).toFixed(4); };
    const barS = 240 / 140, file = { secs: +buf.duration.toFixed(2), lead1: g(1.2, 600), double1: g(1.2, 900), punch: g(8 * barS + 1, 700), leadGoneAtPunch: g(8 * barS + 1, 600), harmony: g(4 * barS + 1, 1500), gapDb: cpDb(buf, 30.3, 31.7), endDb: cpDb(buf, 36, 39) };
    const pass = picks === 1 && at.tempo && at.punchHeard.join() === '' && at.doubleHeard.join() === 'vocals' && at.playing === 'double,harmony,vocals' && at.undoRedo.undoChanged && at.undoRedo.redoBack
      && Math.abs(file.secs - 40) <= 0.05 && file.lead1 > 0.02 && file.double1 > 0.02 && file.punch > 0.02 && file.leadGoneAtPunch < 0.005 && file.harmony > 0.02 && file.gapDb < -70 && file.endDb > -40 && errs.length === 0;
    return { pass, W: innerWidth, picks, at, file, errors: errs.slice(0, 8) };
  } finally { console.error = ce; console.warn = cw; window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onErr); }
}

// ======================================================================================================================
// rc.16 — the core loop, polished (Philip, 2026-11-06: "fix these before that publish, and treat them as blockers").
// Plan: docs/superpowers/plans/2026-11-06-core-loop-rc16.md
// ======================================================================================================================
const clOnScreen = el => { if (!el) return false; const r = el.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0) || r.right > innerWidth + 0.5 || r.left < -0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5) return false;
  const h = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2); return !!h && (h === el || el.contains(h)); };
// 1. The header carries the release id, so a look at the screen (or a live check) can match the build: "rc.16" for
// 13.9.0-rc.16, the same number the page loaded its scripts with, visible at every width.
export async function cl1ReleaseId() {
  await settle(400);
  const s = [...document.scripts].map(x => x.src).find(u => /\/app\.js\?v=/.test(u)) || '', v = (s.match(/\?v=([^&]+)/) || [])[1] || '';
  const want = (v.match(/rc\.\d+/) || [])[0] || null, el = document.querySelector('.xport .relid');
  const text = el ? el.textContent.trim() : null, clipped = el ? el.scrollWidth > el.clientWidth + 1 : null;
  return { pass: !!want && text === want && clOnScreen(el) && !clipped && document.documentElement.scrollWidth <= innerWidth, W: innerWidth, want, text, onScreen: clOnScreen(el), clipped };
}
// 2. The tempo you type is the tempo it reads: 140 typed over a beat Aura reads otherwise is the row's selected value;
// ↶ pressed after a first take clears that take (its own undo step) and leaves 140 (it used to undo the tempo); ↷
// brings the take back; a reload keeps 140.
const clTempoActive = () => { const row = $('beatTempo'); if (!row || row.hidden) return null;
  return [...row.querySelectorAll('.on,[aria-pressed="true"]')].map(e => (e.value || e.textContent || '').replace(/\s+/g, ' ').trim()); };
export async function cl2TempoTypedSetup() {
  // a beat Aura reads at 130, with 140 typed over it (since rc.16 Aura reads cpBeat's 140 pattern right, so it would not do)
  await settle(300); const go = await cpSingOver(cpFile(clTrap(130), 'my-beat.wav')); if (!go.ok) return { pass: false, ...go };
  const detected = JSON.parse(S().snapshot()).bpm, typed = await cpSetTempo(140); await settle(300);
  const active = clTempoActive();
  S().voxSelect('vocals'); await S().recordFromBlob(new Blob([cpTone(3, 600)], { type: 'audio/wav' }), 0); await settle(400);
  const taken = !!S().voxBuffer('vocals') && S().takeClips().length === 1;
  $('undoX').click(); await settle(400); S().voxSelect('vocals');
  const undone = { bpm: JSON.parse(S().snapshot()).bpm, take: !!S().voxBuffer('vocals') && S().takeClips().length > 0 };
  $('redoX').click(); await settle(400); S().voxSelect('vocals');
  const redone = { bpm: JSON.parse(S().snapshot()).bpm, take: !!S().voxBuffer('vocals') && S().takeClips().length === 1 };
  // ...and ↶ walks back in the order things were done: a clip edit after the take first, then the take, never the tempo
  const bpm = () => JSON.parse(S().snapshot()).bpm;
  S().voxSelect('vocals'); const split = !!S().takeSplit(1.5); await settle(200); const edited = S().takeClips().length;
  $('undoX').click(); await settle(400); S().voxSelect('vocals'); const editUndone = { clips: S().takeClips().length, take: !!S().voxBuffer('vocals'), bpm: bpm() };
  $('undoX').click(); await settle(400); S().voxSelect('vocals'); const takeUndone = { take: !!S().voxBuffer('vocals') && S().takeClips().length > 0, bpm: bpm() };
  await S().voxSaved();
  const pass = detected !== 140 && typed && !!active && active.length === 1 && /\b140\b/.test(active[0]) && taken && undone.bpm === 140 && !undone.take && redone.bpm === 140 && redone.take
    && split && edited === 2 && editUndone.clips === 1 && editUndone.take && editUndone.bpm === 140 && !takeUndone.take && takeUndone.bpm === 140;
  return { pass, detected, typed, active, taken, undone, redone, edited, editUndone, takeUndone };
}
export async function cl2TempoTypedCheck() { await settle(400); await S().voxReady(); return { pass: JSON.parse(S().snapshot()).bpm === 140, bpm: JSON.parse(S().snapshot()).bpm }; }
// 3. A tempo in the beat's file name is the tempo (FL exports are often named with it): "dark trap 150bpm.wav" comes in
// at 150 though what Aura hears in it is 140 (the name wins); a number that is not marked as a tempo ("vocal take 120") is not taken for one.
export async function cl3TempoFromName() {
  await settle(300); const out = {};
  for (const [name, want] of [['dark trap 150bpm.wav', 150], ['vocal take 120.wav', null]]) {
    const go = await cpSingOver(cpFile(cpBeat(20, [8, 12]), name)); if (!go.ok) return { pass: false, name, ...go };
    out[name] = { bpm: JSON.parse(S().snapshot()).bpm, active: clTempoActive() }; await settle(200); }
  const a = out['dark trap 150bpm.wav'], b = out['vocal take 120.wav'];
  return { pass: a.bpm === 150 && !!a.active && a.active.length === 1 && /\b150\b/.test(a.active[0]) && b.bpm !== 120 && b.bpm >= 60, ...out };
}
// 4. With no tempo in the name, a trap beat comes in at its own tempo, not half of it or a few BPM off (FL's 140 came in
// as 134, a 140 pattern as 71): generated beats at 130, 140 and 150 (an 808 every two beats, a half-time clap, 16th hats
// with a roll) come in within half a BPM.
const clTrap = (bpm, secs = 24) => { const b = 60 / bpm; let sd = 5; const nz = () => (sd = (sd * 16807) % 2147483647) / 2147483647 * 2 - 1;
  return cpWav(secs, t => { const beat = Math.floor(t / b), tb = t - beat * b, inBar = beat % 4, s16 = b / 4, t16 = t % s16, i16 = Math.floor(t / s16) % 16;
    const nb = t % (2 * b), s808 = 0.45 * Math.sin(2 * Math.PI * 46 * nb) * Math.exp(-nb * 1.4);
    const kick = (inBar === 0 || (inBar === 2 && beat % 8 === 6)) ? 0.5 * Math.sin(2 * Math.PI * 55 * tb * (1 + 2 * Math.exp(-tb * 30))) * Math.exp(-tb * 12) : 0;
    const clap = inBar === 2 ? 0.32 * nz() * Math.exp(-tb * 26) : 0;
    const roll = (beat % 8 === 7 && i16 >= 12), th = roll ? t % (s16 / 2) : t16, hat = (roll ? 0.09 : (i16 % 2 ? 0.07 : 0.11)) * nz() * Math.exp(-th * 95);
    return Math.max(-0.98, Math.min(0.98, s808 + kick + clap + hat)); }); };
export async function cl4TempoSuggest() {
  await settle(300); const out = {};
  for (const want of [130, 140, 150]) { const go = await cpSingOver(cpFile(clTrap(want), 'trap-' + 'abc'[[130, 140, 150].indexOf(want)] + '.wav')); if (!go.ok) return { pass: false, want, ...go };
    out[want] = JSON.parse(S().snapshot()).bpm; await settle(200); }
  return { pass: Object.entries(out).every(([w, got]) => Math.abs(got - +w) <= 0.5), got: out };
}
// 5. Aura's guidance reads to its last word: the line under "Aura guidance" (and the note beside it) wraps instead of
// stopping at two lines ("… Open the keys. Your voic…"), in the column, the drawer and the phone's Aura tab.
export async function cl5AskWraps() {
  await settle(300); const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(600);
  if (innerWidth < 481) { const t = document.querySelector('#phoneTabs [data-p="aura"]'); if (t) { t.click(); await settle(450); } } else await openPanel();
  // a note of 80 characters takes three lines in the 1440 column: it must not stop at two (the longest is in cl5PanelFitsLongest)
  const pres = document.querySelector('#drGuideBlock .presencetxt'); if (pres && shown(pres)) pres.textContent = 'Add as a new version may be safer than Replace. You already have drums written.';
  const texts = [$('drGuide'), ...document.querySelectorAll('#drGuideBlock .presencetxt')].filter(e => e && shown(e));
  const rows = texts.map(e => ({ id: e.id || e.className, text: e.textContent.trim().slice(0, 90), whole: e.scrollHeight <= e.clientHeight + 1, clamp: getComputedStyle(e).webkitLineClamp || 'none' }));
  const long = ($('drGuide') || {}).textContent || '';
  return { pass: rows.length > 0 && rows.every(r => r.whole) && long.length > 60, W: innerWidth, rows };
}
// 5b. The panel still fits with Aura's longest words in it (found by the full run: once the guidance line wrapped whole,
// the 1440x900 column scrolled by a line). The longest guidance line (87 characters) and the longest fixed observation
// (99) are put in place: both read whole and the panel does not scroll. Not covered: the one observation whose length
// varies (the list of sections the voice competes in), which can run to a fourth line with six or more sections named.
export async function cl5PanelFitsLongest() { await settle(900); const how = await openPanel();
  const ih = $('inspectHost'), g = $('drGuide'), p = document.querySelector('#drGuideBlock .presencetxt');
  if (!ih || !g || !p || !shown(g) || !shown(p)) return { pass: false, why: 'no guidance line or no observation in the panel', how };
  g.textContent = 'Give this section more lift. Add atmosphere. Open the keys. Your voice stays untouched.';
  p.textContent = 'The chorus is less busy than the verse. That can work deliberately, but it is usually not intended.';
  await settle(150);
  const lines = e => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight));
  const whole = [g, p].every(e => e.scrollHeight <= e.clientHeight + 1), over = ih.scrollHeight - ih.clientHeight;
  return { pass: whole && over <= 1, how, over, whole, guideLines: lines(g), noteLines: lines(p) }; }
// 6. Song tools breathe and One-step undo reads when it is off: Architect, Transitions and Finish have 8 px between them
// and room around each label (Transitions touched its edges), and the disabled One-step undo has 4.5:1 contrast with
// the panel behind it (it was a 40% ghost).
const clRgb = s => (s.match(/[\d.]+/g) || []).map(Number);
const clLum = ([r, g, b]) => { const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const clContrast = el => { let bg = null, op = 1; for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); op *= +cs.opacity; const c = clRgb(cs.backgroundColor); if (!bg && c.length >= 3 && (c[3] === undefined || c[3] > 0.95)) bg = c.slice(0, 3); }
  bg = bg || [7, 7, 11]; const fg = clRgb(getComputedStyle(el).color), a = (fg[3] === undefined ? 1 : fg[3]) * op, eff = [0, 1, 2].map(i => bg[i] + (fg[i] - bg[i]) * a);
  const L1 = clLum(eff), L2 = clLum(bg); return +((Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)).toFixed(2); };
const clTextW = el => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().width; };
export async function cl6SongTools() {
  await settle(300); const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(500); await openPanel();
  const bs = ['drArchitect', 'drTransitions', 'drFinish'].map($), R = bs.map(e => e.getBoundingClientRect());
  const gaps = [R[1].left - R[0].right, R[2].left - R[1].right].map(x => +x.toFixed(1)), room = bs.map(e => +((e.clientWidth - clTextW(e)) / 2).toFixed(1));
  const undo = $('drUndo'), off = !!undo && undo.disabled, contrast = undo ? clContrast(undo) : 0;
  return { pass: gaps.every(g => g >= 8) && room.every(r => r >= 6) && bs.every(e => e.scrollWidth <= e.clientWidth) && off && contrast >= 4.5, W: innerWidth, gaps, room, undoDisabled: off, undoContrast: contrast };
}
// 7. A clip too narrow for its section's name shows a readable short form ("Cho", "Ver2"), or nothing, never "V…"; the
// full name is always on the clip (hover title; the clip bar names it when the clip is picked, as on a phone). The demo
// is laid out as 24 one-bar sections and the view fitted (Fit), so narrow clips are really there.
export async function cl7ClipLabels() {
  await settle(300); const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(400);
  // the demo's own song state, laid out as 24 one-bar sections alternating Verse and Chorus, opened as a project
  const st = JSON.parse(S().snapshot()); st.song = st.song.map((_, i) => i < 24 ? [1, 2][i % 2] : null);
  S().writeRecentsRaw(JSON.stringify([{ name: 'QA short sections', state: JSON.stringify(st), meta: {} }])); S().openRecentAt(0); await settle(600);
  if (innerWidth < 481) { const t = document.querySelector('#phoneTabs [data-p="arrange"]'); if (t) { t.click(); await settle(400); } }
  const fit = $('saFit'); if (fit) fit.click(); await settle(500);
  const rows = [...document.querySelectorAll('#studioArr .sa-clip.midi')].filter(shown).map(c => { const nm = c.querySelector('.clip-name'), al = c.getAttribute('aria-label') || '';
    const name = (al.match(/clip, (.*), bars /) || [])[1] || ''; const t = nm ? nm.textContent : '';
    return { name, shown: t, overflow: nm ? nm.scrollWidth > nm.clientWidth + 0.5 : false, titled: !!name && (c.title || '').includes(name), w: Math.round(c.getBoundingClientRect().width) }; });
  // ...and a clip 26 px wide or more carries a label (a compact three letters fits there)
  const bad = rows.filter(r => r.overflow || (r.shown && r.shown.length < 3) || !r.titled || (r.w >= 26 && !r.shown)), shortened = rows.filter(r => r.shown !== r.name).length;
  // zoomed all the way in, the clips are wide again and say their whole names (zoom widens them without a redraw)
  const z = $('saZoom'); if (z) { z.value = '8'; z.dispatchEvent(new Event('input', { bubbles: true })); await settle(500); }
  const wide = [...document.querySelectorAll('#studioArr .sa-clip.midi')].filter(c => shown(c) && c.getBoundingClientRect().width >= 80 && c.getBoundingClientRect().right > 0 && c.getBoundingClientRect().left < innerWidth)
    .map(c => { const nm = c.querySelector('.clip-name'); return { full: nm && nm.dataset.full, shown: nm && nm.textContent }; });
  const zoomedWhole = wide.length > 0 && wide.every(r => r.shown === r.full);
  return { pass: rows.length > 10 && bad.length === 0 && shortened > 0 && zoomedWhole, W: innerWidth, clips: rows.length, shortened, zoomedIn: { clips: wide.length, whole: zoomedWhole }, bad: bad.slice(0, 5), sample: rows.slice(0, 4) };
}
// 8. The bass has a note editor (Philip, 2026-11-06: "ship the editor"): Enter on a bass clip opens the piano roll on that
// section's bass, the notes it really plays (the chords' roots where nothing is written); a note added there is written
// with the rest of the line and heard in the export; ↶ takes it back. Enter on a melody clip opens the melody.
const clEnter = el => { el.focus(); el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); };
const clRollState = () => { const t = $('prTitle'), sc = $('prScroll'); return { title: t ? t.textContent.trim() : null, open: !!sc && shown(sc), notes: document.querySelectorAll('#prGrid .pnote').length }; };
const clLo = i => (JSON.parse(S().snapshot()).lo || [])[i] || [];
export async function cl8BassEditor() {
  await settle(300); const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(500);
  const toasts = []; const tEl = $('toast'), mo = new MutationObserver(() => toasts.push(tEl.textContent)); mo.observe(tEl, { childList: true, characterData: true, subtree: true });
  const clip = document.querySelector('#studioArr .sa-lane[data-lane="bass"] .sa-clip[data-pat="1"]'); if (!clip) return { pass: false, why: 'no Verse bass clip' };
  clEnter(clip); await settle(500); const opened = clRollState(), loBefore = clLo(1).length, e0 = n15Fp(await S().renderExport());
  // the bass's notes sit inside the roll's rows (the roll shows the bass's range, not the melody's)
  const gh = $('prGrid').getBoundingClientRect().height, inRows = [...document.querySelectorAll('#prGrid .pnote')].every(n => n.offsetTop >= 0 && n.offsetTop + n.offsetHeight <= gh + 1);
  // a press that is cancelled, and a finger that scrolls, write nothing (the chords' bass stays unwritten)
  { const g = $('prGrid'), r = g.getBoundingClientRect(), x = r.left + 14.5 * r.width / 16, y = r.bottom - 6;
    const ev = (type, tgt, o = {}) => tgt.dispatchEvent(new PointerEvent(type, Object.assign({ bubbles: true, clientX: x, clientY: y, button: 0, pointerId: 9, pointerType: 'mouse', isPrimary: true }, o)));
    ev('pointerdown', g); ev('pointercancel', window); await settle(150);
    ev('pointerdown', g, { pointerType: 'touch', pointerId: 10 }); ev('pointermove', window, { pointerType: 'touch', pointerId: 10, clientY: y - 40 }); ev('pointerup', window, { pointerType: 'touch', pointerId: 10, clientY: y - 40 }); await settle(150); }
  const loAfterNothing = clLo(1).length;
  // add a note on an empty cell (step 15, the roll's lowest row)
  const g = $('prGrid'), r = g.getBoundingClientRect(), cw = r.width / 16, x = r.left + 15 * cw + cw / 2, y = r.bottom - 6;
  const pe = (type, tgt) => tgt.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0, pointerId: 7, pointerType: 'mouse', isPrimary: true }));
  pe('pointerdown', g); pe('pointerup', window); await settle(400);
  const after = clRollState(), loAfter = clLo(1).length, e1 = n15Fp(await S().renderExport());
  $('undoX').click(); await settle(400); const loUndone = clLo(1).length, e2 = n15Fp(await S().renderExport());
  const mel = document.querySelector('#studioArr .sa-lane[data-lane="melody"] .sa-clip[data-pat="1"]'); if (mel) { clEnter(mel); await settle(500); }
  const melody = clRollState(), melCount = (JSON.parse(S().snapshot()).mel || [])[1] ? JSON.parse(S().snapshot()).mel[1].length : -1; mo.disconnect();
  const pass = opened.open && /bass/i.test(opened.title || '') && opened.notes > 0 && loBefore === 0 && !toasts.some(t => /no bass note editor/i.test(t)) && inRows && loAfterNothing === 0
    && loAfter === opened.notes + 1 && after.notes === opened.notes + 1 && Math.abs(e1 - e0) / e0 > 1e-4
    && loUndone === 0 && Math.abs(e2 - e0) <= 0.01 * Math.abs(e1 - e0) && /melody/i.test(melody.title || '') && melody.notes === melCount;   // back within 1% of the edit (WebKit renders one state ~3e-6 apart)
  return { pass, opened, loBefore, inRows, loAfterNothing, after, loAfter, loUndone, exportMoved: +(Math.abs(e1 - e0) / e0).toExponential(2), undoneBack: +(Math.abs(e2 - e0) / e0).toExponential(2), melody, melCount, toasts: toasts.slice(-3) };
}
// 8b. The note editor follows the clip you pick (Philip: "empty melody piano roll stays visible after selecting bass;
// switch context with the selected clip"): with the piano roll showing, picking a bass clip shows that section's bass,
// a melody clip its melody; the "Editing …" line is never stacked; with the Mixer showing, a pick leaves the Mixer.
const clPick = clip => { const r = clip.getBoundingClientRect(), x = r.left + Math.min(10, r.width / 2), y = r.top + r.height / 2;
  const ev = (type, tgt) => tgt.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0, pointerId: 11, pointerType: 'mouse', isPrimary: true }));
  ev('pointerdown', clip); ev('pointerup', window); clip.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y })); };
export async function cl8bRollFollowsPick() {
  await settle(300); const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(500);
  const tab = document.querySelector('#studioETabs .etab[data-ed="piano"]'); if (!tab) return { pass: false, why: 'no piano roll tab' }; tab.click(); await settle(400);
  const first = clRollState();
  const bass = document.querySelector('#studioArr .sa-lane[data-lane="bass"] .sa-clip[data-pat="2"]'); clPick(bass); await settle(500); const onBass = clRollState();
  const mel = document.querySelector('#studioArr .sa-lane[data-lane="melody"] .sa-clip[data-pat="1"]'); clPick(mel); await settle(500); const onMel = clRollState();
  const notes = document.querySelectorAll('#studioEdHost .ed-note').length, melCount = JSON.parse(S().snapshot()).mel[1].length;
  const mixTab = document.querySelector('#studioETabs .etab[data-ed="mix"]'); mixTab.click(); await settle(300); clPick(bass); await settle(400);
  const stillMix = !!document.querySelector('#studioETabs .etab[data-ed="mix"].on');
  const pass = /melody/i.test(first.title || '') && /bass/i.test(onBass.title || '') && onBass.notes > 0 && /melody/i.test(onMel.title || '') && onMel.notes === melCount && notes <= 1 && stillMix;
  return { pass, first, onBass, onMel, melCount, editingLines: notes, stillMix };
}
// 8c. The clip bar's "Edit notes" on a bass clip opens the bass in the piano roll (it still refused, "There is no bass
// note editor yet.", after the editor shipped in 8).
export async function cl8cClipBarEditsBass() {
  await settle(300); const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(500);
  const bass = document.querySelector('#studioArr .sa-lane[data-lane="bass"] .sa-clip[data-pat="2"]'); if (!bass) return { pass: false, why: 'no bass clip' };
  { const r = bass.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;   // a press, as suite d selects a clip
    const pe = t => new PointerEvent(t, { bubbles: true, clientX: x, clientY: y, button: 0, pointerId: 12, pointerType: 'mouse', isPrimary: true });
    bass.dispatchEvent(pe('pointerdown')); window.dispatchEvent(pe('pointerup')); } await settle(400);
  const bar = $('saClipBar'), edit = document.querySelector('#saClipActs [data-act="edit"]'), why = ($('saClipWhy') || {}).textContent || '';
  if (!bar || bar.hidden || !edit) return { pass: false, why: 'no clip bar or no Edit notes', barHidden: bar && bar.hidden };
  const enabled = !edit.disabled, refusal = /no bass note editor/i.test(why + ' ' + (edit.title || ''));
  edit.click(); await settle(500); const roll = clRollState();
  return { pass: enabled && !refusal && roll.open && /^bass/i.test(roll.title || '') && roll.notes > 0, enabled, refusal, why, roll };
}
// 9. Export formats (Philip, 2026-11-06: "expose and verify 24- and 32-bit, 48 kHz, mp3 and aac as promised, then keep the
// easy default"). Finish opens a format panel; every file it writes is read back: its header says what was chosen, its
// length is the song's, its level the default export's. The one-tap Export then exports the last choice.
const clCatch = async (go, ms = 30000) => { const seen = []; const orig = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.download) { seen.push({ href: this.href, name: this.download }); return; } return orig.apply(this, arguments); };
  try { await go(); const t0 = performance.now(); while (!seen.length && performance.now() - t0 < ms) await settle(100); } finally { HTMLAnchorElement.prototype.click = orig; }
  if (!seen.length) return null; const bytes = await (await fetch(seen[0].href)).arrayBuffer(); return { name: seen[0].name, bytes }; };
const clWavHead = ab => { const v = new DataView(ab); let i = 12, fmt = null, data = 0; while (i + 8 <= v.byteLength) { const id = String.fromCharCode(...new Uint8Array(ab, i, 4)), n = v.getUint32(i + 4, true);
  if (id === 'fmt ') fmt = { tag: v.getUint16(i + 8, true), ch: v.getUint16(i + 10, true), rate: v.getUint32(i + 12, true), bits: v.getUint16(i + 22, true) }; if (id === 'data') data = n; i += 8 + n + (n & 1); }
  return fmt ? Object.assign(fmt, { secs: data / (fmt.rate * fmt.ch * fmt.bits / 8) }) : null; };
const clRms = b => { let q = 0, n = 0; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i += 3) { q += d[i] * d[i]; n++; } } return Math.sqrt(q / n); };
const clPanel = async () => { const f = $('drFinish'); if (f) { if (innerWidth < 1400) await openPanel(); f.click(); await settle(400); } return $('xpPanel') && !$('xpPanel').hidden; };
const clChoose = async (fmt, bits, rate) => { const pick = (n, v) => { const r = document.querySelector(`#xpPanel input[name="${n}"][value="${v}"]`); if (r) { r.click(); return true; } return false; };
  const ok = pick('xpFmt', fmt) && (fmt !== 'wav' || (pick('xpBits', bits) && pick('xpRate', rate))); await settle(150); return ok; };
export async function cl9WavFormats() {
  await settle(300); const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(500);
  const ref = await S().renderExport(), refSecs = ref.duration, refRms = clRms(ref), out = {};
  for (const [bits, rate, tag] of [['16', '44100', 1], ['24', '44100', 1], ['32f', '48000', 3]]) {
    if (!(await clPanel())) return { pass: false, why: 'Finish opened no format panel' };
    const chose = await clChoose('wav', bits, rate), got = await clCatch(() => $('xpGo').click()); if (!got) return { pass: false, why: 'no file for ' + bits + '@' + rate, chose };
    const h = clWavHead(got.bytes), dec = await new OfflineAudioContext(2, 1, +rate).decodeAudioData(got.bytes.slice(0));
    out[bits + '@' + rate] = { name: got.name, tag: h && h.tag, bits: h && h.bits, rate: h && h.rate, secs: h && +h.secs.toFixed(4), levelDb: +(20 * Math.log10(clRms(dec) / refRms)).toFixed(2),
      ok: !!h && h.tag === tag && h.bits === (bits === '32f' ? 32 : +bits) && h.rate === +rate && h.ch === 2 && Math.abs(h.secs - refSecs) <= 0.001 && Math.abs(20 * Math.log10(clRms(dec) / refRms)) < 0.5 && /\.wav$/.test(got.name) }; }
  const one = await clCatch(() => $('exportX').click()), oneH = one && clWavHead(one.bytes);   // the last choice: 32-bit float at 48 kHz
  const oneTap = { bits: oneH && oneH.bits, rate: oneH && oneH.rate, ok: !!oneH && oneH.bits === 32 && oneH.rate === 48000 };
  return { pass: Object.values(out).every(o => o.ok) && oneTap.ok, refSecs: +refSecs.toFixed(4), ...out, oneTap };
}
// 9b. AAC (.m4a, 256 kbps, the browser's own encoder in an MP4 Aura writes): it decodes in the browser, the song's length
// to 60 ms, its level to 0.5 dB, and it starts where the WAV starts (the encoder's priming trimmed) to 5 ms.
const clLag = (a, b, sr) => { const x = a.getChannelData(0), y = b.getChannelData(0), a0 = Math.floor(2 * sr), a1 = Math.min(x.length, y.length, Math.floor(12 * sr)), W = Math.floor(0.08 * sr);
  let best = -Infinity, lag = 0; for (let k = -W; k <= W; k += 2) { let s = 0; for (let i = a0; i < a1; i += 8) s += x[i] * (y[i + k] || 0); if (s > best) { best = s; lag = k; } } return +(lag / sr * 1000).toFixed(2); };
export async function cl9Aac() {
  await settle(300); const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(500);
  const ref = await S().renderExport(); if (!(await clPanel())) return { pass: false, why: 'no format panel' };
  const radio = document.querySelector('#xpPanel input[name="xpFmt"][value="aac"]'); if (!radio || radio.disabled) return { pass: false, why: 'AAC is not offered', disabled: radio && radio.disabled };
  await clChoose('aac'); const got = await clCatch(() => $('xpGo').click(), 60000); if (!got) return { pass: false, why: 'no .m4a written' };
  let dec = null, err = null; try { dec = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(got.bytes.slice(0)); } catch (e) { err = String(e).slice(0, 120); }
  if (!dec) return { pass: false, name: got.name, bytes: got.bytes.byteLength, err };
  const secs = dec.duration, levelDb = 20 * Math.log10(clRms(dec) / clRms(ref)), lagMs = clLag(dec, ref, 44100);
  // The panel says 256 kbps: the file must carry close to it. WebKit's encoder, left in its default (variable) mode, gives
  // ~100 kbps whatever is asked (measured 2026-11-06); Chromium spends less on the demo's quiet passages (225), so 200 is the floor.
  const kbps = Math.round(got.bytes.byteLength * 8 / secs / 1000);
  return { pass: /\.m4a$/.test(got.name) && Math.abs(secs - ref.duration) <= 0.001 && Math.abs(levelDb) < 0.5 && Math.abs(lagMs) <= 5 && kbps >= 200, name: got.name, kb: Math.round(got.bytes.byteLength / 1024),
    kbps, secs: +secs.toFixed(4), refSecs: +ref.duration.toFixed(4), levelDb: +levelDb.toFixed(2), lagMs };
}
// 9c. MP3 (320 kbps, the vendored lamejs encoder): it decodes in the browser, the song's length to 60 ms, its level to
// 0.5 dB, and it starts where the WAV starts to 5 ms (the encoder's delay told in the file, as LAME's own header does).
// The LAME Info frame read back from the file (an implementation of its own, bitwise CRC): the delay and padding it states
// must be what the file holds, and both CRCs must check (some players ignore a tag whose CRC is wrong).
const clMp3Info = u8 => {
  const crc = (b, from, to) => { let c = 0; for (let i = from; i < to; i++) { c ^= b[i]; for (let k = 0; k < 8; k++) c = (c & 1) ? (c >>> 1) ^ 0xA001 : c >>> 1; } return c; };
  const BR = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], SR = [44100, 48000, 32000];
  const fsize = p => Math.floor(144000 * BR[u8[p + 2] >> 4] / SR[(u8[p + 2] >> 2) & 3]) + ((u8[p + 2] >> 1) & 1);
  const be = (o, n) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + u8[o + i]; return v; }, str = (o, n) => String.fromCharCode(...u8.subarray(o, o + n));
  if (u8[0] !== 0xFF) return { ok: false, why: 'no frame at byte 0' };
  const x = 4 + (((u8[3] >> 6) === 3) ? 17 : 32), l = x + 120; if (str(x, 4) !== 'Info') return { ok: false, why: 'no Info tag', at: str(x, 4) };
  const first = fsize(0); let p = first, frames = 0; while (p + 4 <= u8.length && u8[p] === 0xFF && (u8[p + 1] & 0xFE) === 0xFA) { p += fsize(p); frames++; }
  const d = be(l + 21, 3);
  return { ok: true, tagFrames: be(x + 8, 4), frames, tagBytes: be(x + 12, 4), musicBytes: be(l + 28, 4), bytes: u8.length, enc: str(l, 9), delay: d >> 12, pad: d & 4095,
    tagCrcOk: be(l + 34, 2) === crc(u8, 0, l + 34), musicCrcOk: be(l + 32, 2) === crc(u8, first, u8.length), endOk: p === u8.length };
};
export async function cl9Mp3() {
  await settle(300); const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(500);
  const ref = await S().renderExport(); if (!(await clPanel())) return { pass: false, why: 'no format panel' };
  const radio = document.querySelector('#xpPanel input[name="xpFmt"][value="mp3"]'); if (!radio || radio.disabled) return { pass: false, why: 'MP3 is not offered', disabled: radio && radio.disabled };
  await clChoose('mp3'); const got = await clCatch(() => $('xpGo').click(), 90000); if (!got) return { pass: false, why: 'no .mp3 written' };
  let dec = null, err = null; try { dec = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(got.bytes.slice(0)); } catch (e) { err = String(e).slice(0, 120); }
  if (!dec) return { pass: false, name: got.name, bytes: got.bytes.byteLength, err };
  const secs = dec.duration, levelDb = 20 * Math.log10(clRms(dec) / clRms(ref)), lagMs = clLag(dec, ref, 44100);
  const info = clMp3Info(new Uint8Array(got.bytes));
  const tagOk = info.ok && info.tagFrames === info.frames && info.tagBytes === info.bytes && info.musicBytes === info.bytes && info.enc === 'LAME3.98r' &&
    info.delay === 576 && info.pad === info.frames * 1152 - 576 - ref.length && info.tagCrcOk && info.musicCrcOk && info.endOk;
  return { pass: /\.mp3$/.test(got.name) && Math.abs(secs - ref.duration) <= 0.001 && Math.abs(levelDb) < 0.5 && Math.abs(lagMs) <= 5 && tagOk, name: got.name, kb: Math.round(got.bytes.byteLength / 1024),
    secs: +secs.toFixed(4), refSecs: +ref.duration.toFixed(4), levelDb: +levelDb.toFixed(2), lagMs, tagOk, info };
}

// rc.16 9d: what the panel says about its encoders. MP3 credits LAME and its licence (LGPL asks for a prominent notice);
// where the browser has no encoder for AAC or MP3 the choice is shown disabled with the reason, a saved choice falls
// back to WAV, and the one-tap Export still writes a file.
export async function cl9FormatLimits() {
  await settle(300); const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(500);
  const fmt = v => document.querySelector(`#xpPanel input[name="xpFmt"][value="${v}"]`);
  const txt = v => ((fmt(v) && fmt(v).closest('label')) || {}).textContent || '';
  if (!(await clPanel())) return { pass: false, why: 'no format panel' };
  const before = { aac: !fmt('aac').disabled, mp3: !fmt('mp3').disabled };
  await clChoose('mp3'); const note = ($('xpNote') || {}).textContent || ''; const credited = /LAME/.test(note) && /LGPL/.test(note);
  $('xpClose').click(); await settle(200);
  const keep = { ae: window.AudioEncoder, lame: window.lamejs }; let after = null, oneTap = null;
  try { localStorage.setItem('aura-export-fmt', JSON.stringify({ fmt: 'aac', bits: '16', rate: 44100 })); } catch (e) {}
  window.AudioEncoder = undefined; window.lamejs = undefined;
  try {
    await clPanel();
    after = { aac: fmt('aac').disabled, mp3: fmt('mp3').disabled, aacWhy: txt('aac'), mp3Why: txt('mp3'), checked: (document.querySelector('#xpPanel input[name="xpFmt"]:checked') || {}).value };
    $('xpClose').click(); await settle(200);
    const got = await clCatch(() => $('export').click(), 30000); oneTap = got && got.name;
  } finally { window.AudioEncoder = keep.ae; window.lamejs = keep.lame; try { localStorage.removeItem('aura-export-fmt'); } catch (e) {} }
  await clPanel(); const restored = !fmt('aac').disabled && !fmt('mp3').disabled; $('xpClose').click(); await settle(200);
  const why = /not in this browser/i;
  const pass = before.aac && before.mp3 && credited && !!after && after.aac && after.mp3 && why.test(after.aacWhy) && why.test(after.mp3Why) &&
    after.checked === 'wav' && /\.wav$/.test(oneTap || '') && restored;
  return { pass, before, credited, note, after, oneTap, restored };
}

// rc.16 9e: an MP3 export of a long song keeps the page answering. lamejs runs on the page (measured 2026-11-06: ~160 ms
// per 200 frames on this Mac, several times that on a phone). The WAV export of the same song is measured beside it:
// it has a stall of its own (~90 ms here, the export path both share), so the MP3 may add at most 25 ms to it, and
// stays under 100 ms wherever the WAV does.
const clStalls = async go => { let last = performance.now(), worst = 0, n = 0;
  const id = setInterval(() => { const t = performance.now(); worst = Math.max(worst, t - last); last = t; n++; }, 10);
  try { const got = await go(); return { got, worstMs: Math.round(worst), ticks: n }; } finally { clearInterval(id); } };
export async function cl9Mp3Responsive() {
  await settle(300); const go = await cpSingOver(cpFile(clTrap(140, 150), 'long beat 140bpm.wav')); if (!go.ok) return { pass: false, ...go };
  await settle(500);
  if (!(await clPanel())) return { pass: false, why: 'no format panel' };
  await clChoose('wav', '24', 44100); const wav = await clStalls(() => clCatch(() => $('xpGo').click(), 120000));
  if (!(await clPanel())) return { pass: false, why: 'no format panel (2)' };
  await clChoose('mp3'); const mp3 = await clStalls(() => clCatch(() => $('xpGo').click(), 180000));
  const pass = !!(wav.got && mp3.got) && /\.mp3$/.test(mp3.got.name) && mp3.worstMs <= Math.max(100, wav.worstMs + 25);
  return { pass, wavWorstMs: wav.worstMs, mp3WorstMs: mp3.worstMs, mp3Ticks: mp3.ticks, mp3Kb: mp3.got && Math.round(mp3.got.bytes.byteLength / 1024), name: mp3.got && mp3.got.name };
}

// rc.16 10 (Philip, 2026-11-06: "Ask and the bottom transport overlay the grid"). On every phone panel (the beat grid and
// the piano roll included), nothing fixed that holds a control (the bottom bar, Ask Aura) covers the panel's box.
const clFixedControls = () => [...document.querySelectorAll('body *')].filter(e => { const cs = getComputedStyle(e);
  if (cs.position !== 'fixed' || cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false;
  const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0) || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return false;
  const ctl = 'button,input,select,a[href],[role="tab"],[role="button"]'; return e.matches(ctl) || !!e.querySelector(ctl); });
const clCover = panel => { const p = panel.getBoundingClientRect(), top = Math.max(0, p.top), bottom = Math.min(innerHeight, p.bottom), out = [];
  for (const f of clFixedControls()) { if (f.contains(panel) || panel.contains(f)) continue; const r = f.getBoundingClientRect();
    const w = Math.min(p.right, r.right) - Math.max(p.left, r.left), h = Math.min(bottom, r.bottom) - Math.max(top, r.top);
    if (w > 0 && h > 0) out.push({ el: idOf(f), w: Math.round(w), h: Math.round(h) }); }
  return out; };
export async function cl10PhoneNoOverlay() { await demoInPanel(); await settle(300);
  const res = {}, tab = p => document.querySelector('#phoneTabs [data-p="' + p + '"]');
  const look = async (name, p, sel, ed) => { const t = tab(p); if (!t) { res[name] = { why: 'no ' + p + ' tab' }; return; } t.click(); await settle(350);
    if (ed) { const e = document.querySelector('#studioETabs .etab[data-ed="' + ed + '"]'); if (e) { e.click(); await settle(400); } }
    const el = document.querySelector(sel), r = el && el.getBoundingClientRect();
    res[name] = el && r.height > 0 ? { covered: clCover(el), box: [Math.round(r.top), Math.round(r.bottom)] } : { why: 'panel not shown: ' + sel }; };
  await look('sounds', 'sounds', '#browser'); await look('arrange', 'arrange', '#studioArr'); await look('mixer', 'mix', '#studioEdHost', 'mix');
  await look('beatGrid', 'mix', '#studioEdHost', 'grid'); await look('pianoRoll', 'mix', '#studioEdHost', 'piano'); await look('aura', 'aura', '#inspect');
  const bar = $('phoneBar'), br = bar && bar.getBoundingClientRect(), ask = $('askOpen'), ar = ask && ask.getBoundingClientRect();
  // Ask still answers from where it now sits: a tap opens its sheet, a second closes it.
  let askOpens = false; if (ask) { ask.click(); await settle(400); const g = $('guideSheet'); askOpens = !!g && !g.hidden && g.getBoundingClientRect().height > 0; ask.click(); await settle(300); }
  const askInBar = !!(ask && bar && bar.contains(ask) && ar.width >= 44 && ar.height >= 44 && ar.right <= innerWidth);
  return { pass: Object.values(res).every(v => v.covered && !v.covered.length) && askInBar && askOpens, viewport: [innerWidth, innerHeight], barTop: br && Math.round(br.top),
    ask: ar && [Math.round(ar.left), Math.round(ar.top), Math.round(ar.width), Math.round(ar.height)], askInBar, askOpens, panels: res }; }

// rc.16 11 (Philip, 2026-11-06: "Mix must open the mixer, not the last editor"). On the phone, a tap on Mix shows the
// mixer whatever editor was open last; and Edit notes on a clip shows that clip's editor on screen (the editors live in
// the same panel, so without this a clip's notes could no longer be reached on the phone).
const clMixerShown = () => { const m = $('mixer'), host = $('studioEdHost'); return !!m && !!host && host.contains(m) && m.getBoundingClientRect().height > 40 &&
  !!document.querySelector('#studioETabs .etab[data-ed="mix"].on'); };
export async function cl11PhoneMix() { await demoInPanel(); await settle(300);
  const tab = p => document.querySelector('#phoneTabs [data-p="' + p + '"]'); if (!tab('mix') || !tab('arrange')) return { pass: false, why: 'no phone tabs' };
  tab('mix').click(); await settle(350); const first = clMixerShown();
  const piano = document.querySelector('#studioETabs .etab[data-ed="piano"]'); if (!piano) return { pass: false, why: 'no piano roll tab' }; piano.click(); await settle(400);
  const rollThen = clRollState().open;
  tab('arrange').click(); await settle(350); tab('mix').click(); await settle(400);
  const back = { mixer: clMixerShown(), roll: clRollState().open };
  // Edit notes from the Arrange panel's clip bar: the roll on that clip, on screen.
  tab('arrange').click(); await settle(350);
  const mel = document.querySelector('#studioArr .sa-lane[data-lane="melody"] .sa-clip'); if (!mel) return { pass: false, why: 'no melody clip on the phone' };
  { const r = mel.getBoundingClientRect(), x = r.left + Math.min(12, r.width / 2), y = r.top + r.height / 2;
    const pe = t => new PointerEvent(t, { bubbles: true, clientX: x, clientY: y, button: 0, pointerId: 13, pointerType: 'touch', isPrimary: true });
    mel.dispatchEvent(pe('pointerdown')); window.dispatchEvent(pe('pointerup')); } await settle(400);
  const edit = document.querySelector('#saClipActs [data-act="edit"]'), er = edit && edit.getBoundingClientRect();
  const editShown = !!er && er.height > 0 && er.top >= 0 && er.bottom <= innerHeight; if (edit) edit.click(); await settle(500);
  const sc = $('prScroll'), sr = sc && sc.getBoundingClientRect(), opened = clRollState();
  const rollOnScreen = !!sr && sr.height > 60 && sr.top < innerHeight && sr.bottom > 0 && document.body.dataset.ptab === 'mix';
  return { pass: first && rollThen && back.mixer && !back.roll && editShown && rollOnScreen && /melody/i.test(opened.title || ''), first, rollThen, back, editShown, rollOnScreen,
    ptab: document.body.dataset.ptab, opened }; }

// rc.16 12 (Philip, 2026-11-06: "five beat steps on screen is not enough"; his answer: "All 16 steps", compact cells with
// the track names as short tags, every step tappable without scrolling). On the phone's beat grid the bar's 16 steps
// are all on screen, the grid does not scroll sideways, a cell is at least 14 x 36 px, the name column is narrow and
// still names the drum, and a tap on step 16 sets it.
export async function cl12PhoneSteps() { await demoInPanel(); await settle(300);
  const mix = document.querySelector('#phoneTabs [data-p="mix"]'); if (!mix) return { pass: false, why: 'no Mix tab' }; mix.click(); await settle(350);
  const g = document.querySelector('#studioETabs .etab[data-ed="grid"]'); if (!g) return { pass: false, why: 'no beat grid tab' }; g.click(); await settle(700);
  const row = document.querySelector('#grid tr[data-row="kick"]'), wrap = $('grid') && $('grid').closest('.grid-wrap');
  if (!row || !wrap) return { pass: false, why: 'no kick row or grid' };
  const cells = [...row.querySelectorAll('.cell')], rs = cells.map(c => c.getBoundingClientRect()), wr = wrap.getBoundingClientRect();
  const onScreen = rs.filter(r => r.left >= Math.max(0, wr.left) - 0.5 && r.right <= Math.min(innerWidth, wr.right) + 0.5).length;
  const minW = Math.min(...rs.map(r => r.width)), minH = Math.min(...rs.map(r => r.height));
  const lab = row.querySelector('.rowlabel'), lr = lab.getBoundingClientRect(), labText = lab.innerText.trim();
  const names = cells[0].getAttribute('aria-label') || '';
  const before = cells[15].classList.contains('on'); cells[15].dispatchEvent(new MouseEvent('click', { bubbles: true })); await settle(250);
  const toggled = cells[15].classList.contains('on') !== before; if (toggled) { cells[15].dispatchEvent(new MouseEvent('click', { bubbles: true })); await settle(200); }
  const res = { cells: cells.length, onScreen, scrollsSideways: wrap.scrollWidth > wrap.clientWidth + 1, cellW: +minW.toFixed(1), cellH: +minH.toFixed(1),
    labelW: Math.round(lr.width), labelText: labText, named: /kick/i.test(names) && /kick/i.test(lab.getAttribute('aria-label') || lab.title || ''), toggled };
  return Object.assign({ pass: res.cells === 16 && onScreen === 16 && !res.scrollsSideways && minW >= 14 && minH >= 36 && lr.width <= 36 && labText.length > 0 && res.named && toggled }, res); }

// rc.16 13 (Philip, 2026-11-06: "keep the mic raw: echo cancellation, noise suppression and auto-gain stay off"). Record
// asks the microphone for exactly that (both engines: the request read on its way out). cl13MicRawApplied: in Chromium's
// synthetic microphone, what the browser actually applied to the track (WebKit has no synthetic one: NOT RUN there).
const clMicAsked = async (real) => { const md = navigator.mediaDevices, orig = md.getUserMedia; let asked = null, got = null;
  const fake = cpFakeMic(600), viaFake = md.getUserMedia;
  md.getUserMedia = async c => { asked = JSON.parse(JSON.stringify(c)); const s = await (real ? orig.call(md, c) : viaFake(c)); got = s; return s; };
  try { await settle(200); S().voxSelect('double'); await cpRec(1.0); await cpRecStop('double'); } finally { md.getUserMedia = orig; fake(); }
  const a = asked && asked.audio, tr = got && got.getAudioTracks && got.getAudioTracks()[0], set = tr && tr.getSettings ? tr.getSettings() : null;
  return { asked: a, applied: set && { echoCancellation: set.echoCancellation, noiseSuppression: set.noiseSuppression, autoGainControl: set.autoGainControl, channelCount: set.channelCount } }; };
const clRaw = o => !!o && o.echoCancellation === false && o.noiseSuppression === false && o.autoGainControl === false;
export async function cl13MicRaw() { await settle(300); const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(400);
  const m = await clMicAsked(false); return { pass: clRaw(m.asked), asked: m.asked, take: !!S().voxBuffer('double') }; }
export async function cl13MicRawApplied() { await settle(300); const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(400);
  const m = await clMicAsked(true); return { pass: clRaw(m.asked) && clRaw(m.applied), asked: m.asked, applied: m.applied, take: !!S().voxBuffer('double') }; }

// rc.16 clWalk (plan check 12): the core loop as Philip does it, on one screen size, measured on the exported file. Sing over
// my beat with a beat whose name says its tempo (nothing typed); a Lead from bar 1, a punch-in at bar 9, a Double sung
// against the Lead, a vocal file onto Harmony at bar 5; Harmony's clip dragged two bars later; the Lead's Mid EQ and reverb
// send moved on the mixer's own controls (keys, as a console's knobs take them); Export as… 24-bit 48 kHz WAV. Every
// console error or warning in the page counts from the first step.
export async function clWalk() {
  const errs = [], ce = console.error, cw = console.warn; console.error = (...a) => { errs.push('error: ' + a.map(String).join(' ').slice(0, 160)); ce.apply(console, a); };
  console.warn = (...a) => { errs.push('warn: ' + a.map(String).join(' ').slice(0, 160)); cw.apply(console, a); }; const onErr = e => errs.push('uncaught: ' + String(e.message || e.reason || e).slice(0, 160));
  window.addEventListener('error', onErr); window.addEventListener('unhandledrejection', onErr);
  const menu = async () => { const phone = innerWidth < 481; if (phone) { $('mMore').click(); await settle(400); } else { ($('projMenuBtn') || $('projX')).click(); await settle(300); }
    return [...document.querySelectorAll(phone ? '.msrow' : '#projmenu .projmi')]; };
  const ptab = async p => { const t = innerWidth < 481 && document.querySelector('#phoneTabs [data-p="' + p + '"]'); if (t) { t.click(); await settle(350); } };
  try {
    await settle(300); const at = {};
    const item = (await menu()).find(b => /sing over my beat/i.test(b.textContent)); if (!item) return { pass: false, why: 'no Sing over my beat in the menu' };
    const fi = $('beatFile'); fi.click = () => {}; item.click(); await settle(300); delete fi.click;
    cpGive(fi, cpFile(cpBeat(40, [30, 32]), 'walk beat 140bpm.wav')); await cpWait(() => S().hasSample() && !S().sampleMuted() && !!JSON.parse(S().snapshot()).beat, 10000); await settle(400);
    at.tempo = +$('bpm').value; const barS = 240 / at.tempo;
    const mic = async (hz, secs, track, bar) => { S().voxSelect(track); cpRulerClick(bar); await settle(250); const back = cpFakeMic(hz); let heard;
      try { await cpRec(secs); heard = S().takeLive().tracks.slice(); await cpRecStop(track); } finally { back(); } return heard; };
    await mic(600, 3, 'vocals', 1); at.punchHeard = await mic(700, 2.5, 'vocals', 9); at.doubleHeard = await mic(900, 2, 'double', 1);
    S().voxSelect('harmony'); cpRulerClick(5); await settle(250);
    const imp = (await menu()).find(b => /import a vocal/i.test(b.textContent)), tf = $('takeFile');
    if (imp) { tf.click = () => {}; imp.click(); await settle(250); delete tf.click; } cpGive(tf, cpFile(cpTone(3, 1500), 'harmony.wav')); await cpWait(() => !!S().voxBuffer('harmony'), 8000); await settle(400);
    // Arrange: Harmony's clip two bars later, by a drag on the arrangement.
    await ptab('arrange'); S().voxSelect('harmony'); const h0 = S().takeClips()[0] && S().takeClips()[0].at;
    const hc = document.querySelector('#studioArr .sa-lane[data-lane="harmony"] .sa-clip');
    if (hc) { hc.scrollIntoView({ block: 'nearest', inline: 'nearest' }); await settle(200); const r = hc.getBoundingClientRect(), per = r.width / (3 / barS), x = r.left + Math.min(16, r.width / 3), y = r.top + r.height / 2;
      hc.dispatchEvent(n9pe('pointerdown', x, y)); window.dispatchEvent(n9pe('pointermove', x + per, y)); await settle(80); window.dispatchEvent(n9pe('pointermove', x + 2 * per, y)); await settle(120);
      window.dispatchEvent(n9pe('pointerup', x + 2 * per, y)); await settle(400); }
    S().voxSelect('harmony'); at.harmonyMovedBars = hc && S().takeClips()[0] ? +((S().takeClips()[0].at - h0) / barS).toFixed(3) : null;
    // Process: the Lead's channel on the mixer, Mid EQ up and the reverb send up, by keys on the controls.
    const g = (buf, t, hz) => { const sr = buf.sampleRate, d = buf.getChannelData(0), p0 = Math.floor(t * sr), n = Math.floor(0.3 * sr), k = 2 * Math.cos(2 * Math.PI * hz / sr); let a = 0, b2 = 0;
      for (let i = p0; i < p0 + n; i++) { const x = d[i] + k * a - b2; b2 = a; a = x; } return Math.sqrt(Math.max(0, a * a + b2 * b2 - k * a * b2)) / (n / 2); };
    const punchEnd = 8 * barS + 2.5, pre = await S().renderExport(), preLead = g(pre, 1.2, 600), preTail = g(pre, punchEnd + 0.1, 700);
    if (innerWidth < 481) await ptab('mix'); else { const e = document.querySelector('#studioETabs .etab[data-ed="mix"]'); if (e) { e.click(); await settle(400); } }
    const strip = document.querySelector('#mixer .strip[data-g="vocals"]'); if (strip) { strip.click(); await settle(300); }
    const key = async (k, n) => { const c = document.querySelector('#mixDetail .ctl[data-k="' + k + '"]'); if (!c) return null; c.focus(); for (let i = 0; i < n; i++) { c.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })); await settle(30); } await settle(500); return c.getAttribute('aria-valuetext') || c.getAttribute('aria-valuenow'); };
    at.detail = ($('mixDetailName') || {}).textContent; at.mid = await key('mid', 12); at.rev = await key('rev', 40);
    const post = await S().renderExport(), postLead = g(post, 1.2, 600), postTail = g(post, punchEnd + 0.1, 700);
    at.eqDb = +(20 * Math.log10(postLead / preLead)).toFixed(2); at.tailDb = +(20 * Math.log10((postTail + 1e-9) / (preTail + 1e-9))).toFixed(1);
    const ap = $('drApply'); at.apply = ap ? { shown: shown(ap), disabled: ap.disabled, guide: (($('drGuide') || {}).textContent || '').slice(0, 120) } : null;
    // Export as… 24-bit, 48 kHz, from the menu (phone: ⋯) and the format panel; the file is what is measured.
    const xp = (await menu()).find(b => /export as/i.test(b.textContent)); if (!xp) return { pass: false, why: 'no Export as… in the menu', at };
    xp.click(); await settle(400); if (!$('xpPanel') || $('xpPanel').hidden) return { pass: false, why: 'Export as… opened no panel', at };
    await clChoose('wav', '24', 48000); const got = await clCatch(() => $('xpGo').click(), 60000); if (!got) return { pass: false, why: 'no file written', at };
    const head = clWavHead(got.bytes), buf = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(got.bytes.slice(0));
    let peak = 0; for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i])); }
    const r4 = x => +x.toFixed(4), file = { name: got.name, bits: head && head.bits, rate: head && head.rate, secs: +buf.duration.toFixed(3), peak: r4(peak),
      lead1: r4(g(buf, 1.2, 600)), double1: r4(g(buf, 1.2, 900)), punch: r4(g(buf, 8 * barS + 1, 700)), leadGoneAtPunch: r4(g(buf, 8 * barS + 1, 600)),
      harmonyMoved: r4(g(buf, 6 * barS + 1, 1500)), harmonyOldPlace: r4(g(buf, 4 * barS + 1, 1500)), tail: r4(g(buf, punchEnd + 0.1, 700)), gapDb: cpDb(buf, 30.3, 31.7), endDb: cpDb(buf, 36, 39) };
    const pass = at.tempo === 140 && at.punchHeard.join() === '' && at.doubleHeard.join() === 'vocals' && Math.abs(at.harmonyMovedBars - 2) <= 0.01 && /lead/i.test(at.detail || '')
      && Math.abs(at.eqDb) >= 1 && at.tailDb >= 6 && file.bits === 24 && file.rate === 48000 && Math.abs(file.secs - 40) <= 0.05 && file.peak <= 1
      && file.lead1 > 0.02 && file.double1 > 0.02 && file.punch > 0.02 && file.leadGoneAtPunch < 0.005 && file.harmonyMoved > 0.02 && file.harmonyOldPlace < 0.005
      && file.gapDb < -70 && file.endDb > -40 && errs.length === 0;
    return { pass, W: innerWidth, at, file, errors: errs.slice(0, 8) };
  } finally { console.error = ce; console.warn = cw; window.removeEventListener('error', onErr); window.removeEventListener('unhandledrejection', onErr); }
}

// ---- rc.17 — the pro hand-off (Philip, 2026-11-06): lossless recording, dry takes in the export, comping.
// Spec: docs/superpowers/specs/2026-11-06-pro-handoff-design.md. Every recording here goes through a page-made microphone
// (a test never opens a real one), measured bit-exact in both engines: what it plays is what a lossless path keeps.
// getUserMedia answers with `buf` (looped) from the page's own audio context.
const hMic = buf => { const md = navigator.mediaDevices, orig = md.getUserMedia;
  md.getUserMedia = async () => { const ac = window.__auraVocal.audioContext(), s = ac.createBufferSource(), d = ac.createMediaStreamDestination();
    s.buffer = buf; s.loop = true; s.connect(d); s.start(); return d.stream; };
  return () => { md.getUserMedia = orig; }; };
// Deterministic noise at the context's own rate (so nothing is resampled on the way in).
const hNoise = (secs, amp = 0.25, seed = 11) => { const ac = window.__auraVocal.audioContext(), sr = ac.sampleRate, n = Math.round(secs * sr);
  const b = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: sr }), d = b.getChannelData(0); let s = seed;
  for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = amp * (s / 2147483647 * 2 - 1); } return b; };
const hDbGet = key => new Promise(res => { const r = indexedDB.open('aura-media'); r.onerror = () => res(null);
  r.onsuccess = () => { try { const g = r.result.transaction('takes', 'readonly').objectStore('takes').get(key); g.onsuccess = () => res(g.result || null); g.onerror = () => res(null); } catch (e) { res(null); } }; });
// A WAV read by the check itself (never by the app's reader): PCM 16/24-bit or 32-bit float, every channel.
const hWav = ab => { const v = new DataView(ab); let p = 12, fmt = null, data = null;
  while (p + 8 <= v.byteLength) { const id = String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3)), size = v.getUint32(p + 4, true);
    if (id === 'fmt ') fmt = { code: v.getUint16(p + 8, true), ch: v.getUint16(p + 10, true), sr: v.getUint32(p + 12, true), bits: v.getUint16(p + 22, true) };
    else if (id === 'data') data = { off: p + 8, size: Math.min(size, v.byteLength - (p + 8)) };
    p += 8 + size + (size & 1); }
  if (!fmt || !data) return null; const bps = fmt.bits / 8, n = Math.floor(data.size / (bps * fmt.ch)), ch = [];
  for (let c = 0; c < fmt.ch; c++) ch.push(new Float32Array(n));
  let o = data.off; for (let i = 0; i < n; i++) for (let c = 0; c < fmt.ch; c++) { let x;
    if (fmt.code === 3) x = v.getFloat32(o, true);
    else if (fmt.bits === 24) { let q = v.getUint8(o) | (v.getUint8(o + 1) << 8) | (v.getUint8(o + 2) << 16); if (q & 0x800000) q -= 0x1000000; x = q / 8388608; }
    else x = v.getInt16(o, true) / 32768;
    ch[c][i] = x; o += bps; }
  return { code: fmt.code, bits: fmt.bits, sr: fmt.sr, n, ch }; };
// Where `seg` of `take` starts inside the looped source `src` (exact match search), and the worst error over `len` samples.
const hMatch = (take, src, from, len) => { const n = src.length, seg = 64; let best = 1e9, at = -1;
  for (let k = 0; k < n; k++) { let e = 0; for (let j = 0; j < seg; j++) { const v = Math.abs(take[from + j] - src[(k + j) % n]); if (v > e) { e = v; if (e > best) break; } } if (e < best) { best = e; at = k; } }
  let maxErr = 0; for (let j = 0; j < len; j++) { const v = Math.abs(take[from + j] - src[(at + j) % n]); if (v > maxErr) maxErr = v; }
  return { at, maxErr }; };
const hFirstSound = d => { for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > 1e-4) return i; return -1; };
// h1. A take is the microphone's own samples: stored (on this device) at 24-bit, within one 24-bit step of what the
// microphone played over at least a second, where a compressed recorder misses by orders of magnitude.
export async function h1Lossless() {
  await settle(300); S().voxSelect('vocals');
  const src = hNoise(2), back = hMic(src); try { await cpRec(1.6); await cpRecStop('vocals'); } finally { back(); }
  await S().voxSaved(); await settle(200);
  const ab = await hDbGet('current|vocals|audio'), w = ab && hWav(ab); if (!w) return { pass: false, why: 'no stored take', stored: !!ab };
  const d = w.ch[0], s0 = hFirstSound(d) + 256, len = Math.min(d.length - s0 - 256, Math.round(w.sr * 1.2));
  if (s0 < 256 || len < w.sr) return { pass: false, why: 'too little sound in the take', firstSound: s0 - 256, samples: d.length, sr: w.sr };
  const m = hMatch(d, src.getChannelData(0), s0, len), lsb = 1 / 8388608;
  // where it stops matching, if it does: the source position of every 2048-sample segment (a jump is frames lost or repeated)
  const segs = []; if (m.maxErr > lsb) for (let f = s0; f + 2048 < Math.min(d.length, s0 + len); f += 2048) { const q = hMatch(d, src.getChannelData(0), f, 2048); segs.push([f, q.at, +q.maxErr.toExponential(1)]); }
  // the zero runs in the take's first 0.3 s (an inserted gap is a run of exact zeros)
  const zr = []; { let st = -1; for (let i = 0; i < Math.min(d.length, w.sr * 0.3); i++) { if (d[i] === 0) { if (st < 0) st = i; } else if (st >= 0) { if (i - st >= 32) zr.push([st, i - st]); st = -1; } } }
  const pass = w.code === 1 && w.bits === 24 && m.maxErr <= lsb && w.sr === src.sampleRate;
  return { pass, zeroRuns: zr, firstSound: s0 - 256, segs: segs.slice(0, 4), al: (() => { const a = S().lastAlign() || {}; delete a.lossy; return a; })(), bits: w.bits, code: w.code, sr: w.sr, comparedSec: +(len / w.sr).toFixed(2), maxErr: m.maxErr, maxErrIn24bitSteps: +(m.maxErr / lsb).toFixed(2), status: ($('recStatus') || {}).textContent };
}
// h2. Lossless recording moves no take: the take sits where the browser recorder's own take of the same moment sits,
// within one sample. The check finds that lag itself, by brute force at full rate (not the app's search).
const hBursts = (secs, at) => { const ac = window.__auraVocal.audioContext(), sr = ac.sampleRate, n = Math.round(secs * sr);
  const b = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: sr }), d = b.getChannelData(0); let s = 5;
  // each burst rises over 10 ms, as a sung onset does: the true match is then a broad peak whose own slope a careless
  // ambiguity rule would mistake for a rival (the rule must look for a separate peak)
  at.forEach(t0 => { const i0 = Math.round(t0 * sr), A = Math.round(0.01 * sr); for (let i = i0; i < Math.min(n, i0 + Math.round(0.08 * sr)); i++) { s = (s * 16807) % 2147483647; d[i] = 0.4 * Math.min(1, (i - i0) / A) * (s / 2147483647 * 2 - 1); } });
  return b; };
// h2 (rc.18, changed on purpose: rc.17's h2PlacementKept held a take to where the recorder's take sat, and the recorder's
// start is not tied to the audio clock). A take is placed by the capture's own clock: the clip sits at the lag the clock
// predicts, uncompressed.
export async function h2PlacementByClock() {
  await settle(300); S().voxSelect('vocals');
  const back = hMic(hBursts(1.0, [0.12, 0.47, 0.71])); try { await cpRec(1.8); await cpRecStop('vocals'); } finally { back(); }
  await settle(200);
  const al = S().lastAlign(), take = S().voxBuffer('vocals'), clip = S().takeClips()[0], status = ($('recStatus') || {}).textContent || '';
  if (!al || !take || !clip) return { pass: false, why: 'no alignment record or take', al: al && { src: al.src, why: al.why } };
  const placedLag = Math.round(((clip.from - clip.at) - al.lossyHead) * take.sampleRate);
  const pass = al.src === 'mic' && al.byClock === true && placedLag === al.predicted && !/compressed/i.test(status);
  return { pass, src: al.src, byClock: al.byClock, placedLag, predicted: al.predicted, trimmed: al.trimmed, status };
}
// h3. Kept at 24-bit: a take comes back from the device store after a reload, and from a .aura file, within half a
// 24-bit step of what was recorded; the file asks for schema 6, says 24-bit, and validates; a 16-bit take in a schema-5
// file (rc.12 to rc.16) still opens.
const hMaxErr = (a, b) => { if (!a || !b || a.length !== b.length) return Infinity; let m = 0; for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i] - b[i]); if (v > m) m = v; } return m; };
const HALF24 = 0.5 / 8388608 + 1e-12;
export async function h3Store24Setup() {
  await settle(300); S().voxSelect('vocals'); const src = hNoise(1.5, 0.25, 23); S().takeInstall(src, 0); await S().voxSaved(); await settle(200);
  const ab = await hDbGet('current|vocals|audio'), w = ab && hWav(ab);
  return { pass: !!w, storedBits: w && w.bits }; }
export async function h3Store24Check() {
  await settle(300); await S().voxReady(); await settle(200);
  const got = S().voxBuffer('vocals'), src = hNoise(1.5, 0.25, 23), err = got ? hMaxErr(got.getChannelData(0), src.getChannelData(0)) : Infinity;
  const ab = await hDbGet('current|vocals|audio'), w = ab && hWav(ab);
  return { pass: err <= HALF24 && !!w && w.bits === 24, maxErr: err, inHalfSteps24: +(err / (0.5 / 8388608)).toFixed(3), storedBits: w && w.bits, len: got && got.length }; }
export async function h3Aura() {
  await settle(300); S().voxSelect('vocals'); const src = hNoise(1.5, 0.25, 31); S().takeInstall(src, 0); await settle(300);
  const f = S().buildFile('QA h3', true), json = JSON.stringify(f);
  const schema = await (await fetch(fromRoot('docs/aura-project.schema.json'), { cache: 'no-store' })).json(); await import('./schema-validate.js');
  const errors = window.AuraSchema.validate(schema, JSON.parse(json));
  S().newProjectNow && S().newProjectNow(); await settle(300);
  const r = S().openFile(JSON.parse(json), 'QA h3.aura'); await settle(300);
  const back = S().voxBuffer('vocals'), err = back ? hMaxErr(back.getChannelData(0), src.getChannelData(0)) : Infinity;
  // the same take as rc.16 wrote it: a 16-bit WAV in a schema-5 file
  const n = src.length, ab = new ArrayBuffer(44 + n * 2), v = new DataView(ab), wr = (o, s) => [...s].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0))), sr = src.sampleRate, d = src.getChannelData(0);
  wr(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); wr(8, 'WAVE'); wr(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); wr(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, Math.round(d[i] * 32768))), true);
  const u = new Uint8Array(ab); let bin = ''; for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  const old = JSON.parse(json); old.schemaVersion = 5; old.media.vocalTakes[0].wav = btoa(bin);
  S().newProjectNow && S().newProjectNow(); await settle(300);
  const r16 = S().openFile(old, 'QA h3 rc16.aura'); await settle(300);
  const back16 = S().voxBuffer('vocals'), err16 = back16 ? hMaxErr(back16.getChannelData(0), src.getChannelData(0)) : Infinity;
  const pass = f.schemaVersion === 6 && !errors.length && /24-bit/.test(f.note || '') && !!(r && r.ok) && err <= HALF24 && !!(r16 && r16.ok) && err16 <= 0.5 / 32768 + 1e-12;
  return { pass, schemaVersion: f.schemaVersion, note: f.note, errors: errors.slice(0, 4), opened: r && r.ok, maxErr: err, opened16: r16 && r16.ok, maxErr16: err16 }; }
// h4. Passes: every recording on a track is a pass, in order, with where it sits in the track's audio (from, to), where
// it was sung (at) and what made it (src). The first take is pass 1; each punch-in adds one. ↶ of a punch-in takes its
// pass away and ↷ brings it back; the device store (across a reload) and a .aura file keep them. A take kept before
// rc.17 gets pass 1 only where its parts still sit where they were sung.
const hTone = (secs, hz, amp = 0.3) => { const ac = window.__auraVocal.audioContext(), sr = ac.sampleRate, n = Math.round(secs * sr);
  const b = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: sr }), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = amp * Math.sin(2 * Math.PI * hz * i / sr); return b; };
// the strength of `hz` over 0.2 s of `buf` from second `t`
const hHz = (buf, t, hz) => { const sr = buf.sampleRate, d = buf.getChannelData(0), p0 = Math.floor(t * sr), n = Math.floor(0.2 * sr), k = 2 * Math.cos(2 * Math.PI * hz / sr); let a = 0, b = 0;
  for (let i = Math.max(0, p0); i < Math.min(d.length, p0 + n); i++) { const x = d[i] + k * a - b; b = a; a = x; } return Math.sqrt(Math.max(0, a * a + b * b - k * a * b)) / (n / 2); };
const hPunch = async (bar, hz, secs = 3) => { cpRulerClick(bar); await settle(250); const back = hMic(hTone(4, hz)); try { await cpRec(secs); await cpRecStop('vocals'); } finally { back(); } };
const hThreePasses = async () => { const go = await cpSingOver(cpFile(cpBeat(40, [30, 32]), 'h-beat.wav')); if (!go.ok) return go;
  await cpSetTempo(140); S().voxSelect('vocals'); await S().recordFromBlob(new Blob([cpTone(20, 1234)], { type: 'audio/wav' }), 0); await settle(300);
  await hPunch(5, 600); await hPunch(5, 880); return { ok: true }; };
// each pass's own audio at a moment it covers, read through its from/at (what a take choice will play)
const hPassTones = (buf, passes) => passes.map(p => { const t = Math.min(p.to - p.from, 2) / 2; return { id: p.id, src: p.src, hz1234: +hHz(buf, p.from + t, 1234).toFixed(3), hz600: +hHz(buf, p.from + t, 600).toFixed(3), hz880: +hHz(buf, p.from + t, 880).toFixed(3) }; });
export async function h4PassesSetup() {
  await settle(300); const go = await hThreePasses(); if (!go.ok) return { pass: false, ...go };
  if (!S().takePasses) return { pass: false, why: 'no takePasses hook: passes are not kept' };
  const ps = S().takePasses(), buf = S().voxBuffer('vocals'), tones = hPassTones(buf, ps);
  $('undoX').click(); await settle(400); const undone = S().takePasses().map(p => p.id);
  $('redoX').click(); await settle(400); const redone = S().takePasses().map(p => p.id);
  const f = JSON.parse(JSON.stringify(S().buildFile('QA h4', true))); const inFile = ((f.media && f.media.vocalTakes) || [])[0];
  await S().voxSaved(); sessionStorage.setItem('h4', JSON.stringify(ps));
  const okTones = tones.length === 3 && tones[0].hz1234 > 0.1 && tones[1].hz600 > 0.1 && tones[2].hz880 > 0.1 && tones[1].hz1234 < 0.02 && tones[2].hz600 < 0.02;
  const okAt = ps.length === 3 && Math.abs(ps[1].at - ps[2].at) < 0.05 && ps[1].at > 6 && ps[1].at < 7.5 && ps[0].at === 0;
  const pass = ps.map(p => p.id).join() === '1,2,3' && ps.map(p => p.src).join() === 'file,mic,mic' && okTones && okAt
    && undone.join() === '1,2' && redone.join() === '1,2,3' && !!inFile && JSON.stringify(inFile.passes) === JSON.stringify(ps);   // the file is written from these very values
  return { pass, passes: ps, tones, undone, redone, inFile: inFile && inFile.passes }; }
export async function h4PassesCheck() {
  await settle(300); await S().voxReady(); await settle(200); S().voxSelect('vocals');
  const want = JSON.parse(sessionStorage.getItem('h4') || 'null'), got = S().takePasses ? S().takePasses() : null;
  // the same passes: ids and sources exactly, positions to a microsecond (a pass's end is held to its recording's own length)
  const same = !!want && !!got && want.length === got.length && want.every((w, i) => w.id === got[i].id && w.src === got[i].src && ['from', 'to', 'at'].every(k => Math.abs(w[k] - got[i][k]) < 1e-6));
  return { pass: same, want, got }; }
// a take from before rc.17 (no passes in its file): pass 1 where its parts sit where they were sung, none where a part moved
export async function h4PassesLegacy() {
  await settle(300); S().voxSelect('vocals'); S().takeInstall(hTone(8, 440), 0); await settle(200);
  const f = JSON.parse(JSON.stringify(S().buildFile('QA h4 legacy', true))), t = f.media.vocalTakes[0]; delete t.passes; f.schemaVersion = 5;
  const moved = JSON.parse(JSON.stringify(f)); moved.media.vocalTakes[0].clips = [{ id: 1, from: 0, to: 4, at: 0, gain: 1, fadeIn: 0, fadeOut: 0 }, { id: 2, from: 4, to: 8, at: 5, gain: 1, fadeIn: 0, fadeOut: 0 }];
  S().openFile(f, 'legacy.aura'); await settle(300); const kept = S().takePasses ? S().takePasses() : null;
  S().openFile(moved, 'legacy-moved.aura'); await settle(300); const none = S().takePasses ? S().takePasses() : null;
  const pass = !!kept && kept.length === 1 && kept[0].id === 1 && kept[0].from === 0 && Math.abs(kept[0].to - 8) < 1e-6 && kept[0].at === 0 && !!none && none.length === 0;
  return { pass, kept, none }; }
// h7. Save everything hands off one dry file per vocal track: the parts exactly as edited and nothing else (no channel
// level, EQ, sends or master; the vocal level ignored), from bar 1 at the export's own vocal placement, the song's
// length (the master's, in seconds), 24-bit mono at the rate the take was recorded at, every part on a whole sample
// (so an unedited part is the recorded samples). take-*.wav (every pass end to end) is no longer written.
const hWavBlob = buf => { const n = buf.length, sr = buf.sampleRate, ab = new ArrayBuffer(44 + n * 4), v = new DataView(ab), w = (o, s) => [...s].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 3, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 32, true); w(36, 'data'); v.setUint32(40, n * 4, true);
  const d = buf.getChannelData(0); for (let i = 0; i < n; i++) v.setFloat32(44 + i * 4, d[i], true); return new Blob([ab], { type: 'audio/wav' }); };
const hBurstTake = (secs, at, seed) => { const b = hBursts(secs, at), d = b.getChannelData(0); let s = seed; for (let i = 0; i < d.length; i++) if (d[i]) { s = (s * 16807) % 2147483647; d[i] = 0.4 * (s / 2147483647 * 2 - 1); } return b; };
const hSetCtl = (g, k, v) => { const c = document.querySelector(`.ctl[data-g="${g}"][data-k="${k}"]`); if (!c || !c.__ctl) return false; c.__ctl.set(v, true); return true; };
const hFirst = (d, thr = 0.01) => { for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > thr) return i; return -1; };
// the lag at which `dry` is `take` exactly (take index = dry index + lag), searched around `want`, and the worst error over `len` from `from`
const hExactLag = (dry, take, from, len, want) => { let best = Infinity, lag = null;
  for (let L = want - 64; L <= want + 64; L++) { let e = 0; for (let k = from; k < from + 256; k++) { const j = k + L; const v = j >= 0 && j < take.length ? Math.abs(dry[k] - take[j]) : 1; if (v > e) e = v; } if (e < best) { best = e; lag = L; } }
  let maxErr = 0; for (let k = from; k < from + len; k++) { const j = k + lag; if (j < 0 || j >= take.length) break; const v = Math.abs(dry[k] - take[j]); if (v > maxErr) maxErr = v; }
  return { lag, maxErr }; };
async function hDryProject() { const go = await cpSingOver(cpFile(cpBeat(20, [30, 32]), 'h7-beat.wav')); if (!go.ok) return go; await cpSetTempo(140);
  const lead = hBurstTake(6, [1.0, 3.0, 4.6], 41), dbl = hBurstTake(6, [1.5, 3.5], 43);
  S().voxSelect('vocals'); await S().recordFromBlob(hWavBlob(lead), 0); await settle(200);
  S().voxSelect('double'); await S().recordFromBlob(hWavBlob(dbl), -1.23456789); await settle(200); S().voxSelect('vocals');   // sits at 1.23456789 s: between samples
  return { ok: true, lead, dbl }; }
export async function h7DryFiles() {
  await settle(300); const p = await hDryProject(); if (!p.ok) return { pass: false, ...p };
  // heavy processing on the Lead channel, and the voice level down: none of it may reach a dry file
  const tab = document.querySelector('#studioETabs .etab[data-ed="mix"]'); if (tab && !tab.classList.contains('on')) { tab.click(); await settle(300); }
  const set = ['lo', 'mid', 'hi', 'rev', 'dly', 'vol'].map(k => hSetCtl('vocals', k, { lo: 12, mid: -9, hi: 10, rev: 90, dly: 70, vol: 60 }[k]));
  const vv = $('vocalVol'); vv.value = '55'; vv.dispatchEvent(new Event('input', { bubbles: true })); await settle(300);
  const cap = await S().completeExportCapture(), names = Object.keys(cap.files).sort();
  const rd = async n => cap.files[n] ? hWav(await cap.files[n].arrayBuffer()) : null;
  const dl = await rd('dry-lead-vocal.wav'), dd = await rd('dry-double-vocal.wav'), ms = await rd('master.wav'), sd = await rd('stem-double-vocal.wav');
  const readme = cap.files['README.txt'] ? await cap.files['README.txt'].text() : '';
  if (!dl || !dd || !ms) return { pass: false, why: 'dry files or master missing', names };
  const shift = S().exportVocalShift ? S().exportVocalShift() : null, take = S().voxBuffer('vocals'), sr = dl.sr;
  const want = Math.round(-shift * sr), ex = hExactLag(dl.ch[0], take.getChannelData(0), Math.max(0, hFirst(dl.ch[0]) - 100), Math.round(4.5 * sr), want);
  const dTake = S().voxBuffer('double'), wantD = -Math.round((1.23456789 + shift) * sr), exD = hExactLag(dd.ch[0], dTake.getChannelData(0), Math.max(0, hFirst(dd.ch[0]) - 100), Math.round(4 * sr), wantD);
  const secs = { master: ms.n / ms.sr, lead: dl.n / dl.sr, double: dd.n / dd.sr };
  const dOn = hFirst(dd.ch[0]) / dd.sr, sOn = sd ? hFirst(sd.ch[0]) / sd.sr : null;
  const pass = names.includes('dry-lead-vocal.wav') && names.includes('dry-double-vocal.wav') && !names.some(n => /^take-/.test(n)) && !names.includes('dry-harmony-vocal.wav')
    && [dl, dd].every(w => w.code === 1 && w.bits === 24 && w.ch.length === 1 && w.sr === take.sampleRate)
    && Math.abs(secs.lead - secs.master) <= 1 / sr + 1e-9 && Math.abs(secs.double - secs.master) <= 1 / sr + 1e-9
    // the processed stem sits 6 ms after the dry file: the vocal chain's compressor (Web Audio's own) looks ahead 6 ms (measured 5.98 ms in both engines)
    && shift !== null && Math.abs(ex.lag - want) <= 1 && ex.maxErr <= HALF24 && Math.abs(exD.lag - wantD) <= 1 && exD.maxErr <= HALF24 && sOn !== null && Math.abs((sOn - dOn) - 0.006) <= 0.001 && /dry-\*\.wav/.test(readme) && /6 ms/.test(readme) && set.every(Boolean);
  return { pass, names, secs, shift, wantLag: want, lag: ex.lag, maxErr: ex.maxErr, double: { wantLag: wantD, lag: exD.lag, maxErr: exD.maxErr }, doubleOnset: +dOn.toFixed(5), doubleStemOnset: sOn && +sOn.toFixed(5), set,
    formats: [dl, dd].map(w => ({ code: w.code, bits: w.bits, ch: w.ch.length, sr: w.sr })), readmeHasDry: /dry-\*\.wav/.test(readme) }; }
// h5. Comping: a part plays the take the singer chooses for it, of the same sung stretch, in the same place; a join with
// a touching part is crossfaded (no step); one ↶ per choice; while playing the change is heard at once.
const hHz3 = [600, 880, 1234];
const hTop = r => r ? Object.entries(r).sort((a, b) => b[1] - a[1])[0][0] : null;   // the strongest tone at a moment
export async function h5Comp() {
  await settle(300); const go = await hThreePasses(); if (!go.ok) return { pass: false, ...go };
  if (!S().takeUsePass || !S().takePassesFor) return { pass: false, why: 'no takeUsePass/takePassesFor hooks: no comping' };
  const ps = S().takePasses(), p3 = ps[2], a = p3.at, len = p3.to - p3.from, mid = a + len / 2;
  const punch = S().takeClips().find(c => Math.abs(c.at - a) < 1e-6); if (!punch) return { pass: false, why: 'no punch-in part', clips: S().takeClips() };
  const clips0 = S().takeClips().map(c => [c.id, +c.at.toFixed(3), +c.from.toFixed(3), +c.to.toFixed(3)]), split = S().takeSplit(mid); await settle(200);
  const clips1 = S().takeClips().map(c => [c.id, +c.at.toFixed(3), +c.from.toFixed(3), +c.to.toFixed(3)]);
  const parts = () => S().takeClips().slice().sort((x, y) => x.at - y.at), L = () => parts().find(c => Math.abs(c.at - a) < 0.02), R = () => parts().find(c => c.at > a + 0.1 && c.at < a + len);
  const offered = S().takePassesFor(L().id), before = { q: hTop(cpTrackAt('vocals', a + len / 4, hHz3)), r: hTop(cpTrackAt('vocals', a + 3 * len / 4, hHz3)) };
  // the right half first, while the left half touches it: it reaches back into the left half (then undone)
  S().takeUsePass(R().id, 2); await settle(150); const ovLeft = +((L().at + (L().to - L().from)) - R().at).toFixed(4); $('undoX').click(); await settle(250);
  const d0 = S().takeHistoryDepth().past; S().takeUsePass(L().id, 2); await settle(200);
  const as2 = { q: hTop(cpTrackAt('vocals', a + len / 4, hHz3)), r: hTop(cpTrackAt('vocals', a + 3 * len / 4, hHz3)), early: hTop(cpTrackAt('vocals', 3, hHz3)), late: hTop(cpTrackAt('vocals', a + len + 1, hHz3)) };
  const lEnd = L().at + (L().to - L().from), overlap = +(lEnd - R().at).toFixed(4), steps = S().takeHistoryDepth().past - d0;
  const xf = S().takeCrossfadeMap(), xfOut = +(xf[L().id] || xf[String(L().id)] || 0), xfIn = +(xf['in:' + R().id] || 0);
  const clipsAtDry = S().takeClips().map(c => [c.id, +c.at.toFixed(4), +c.from.toFixed(4), +c.to.toFixed(4), c.fadeIn, c.fadeOut]);
  const dry = S().renderDry ? await S().renderDry('vocals') : null, sh = S().exportVocalShift(); let step = null, stepAt = null;
  if (dry) { const d = dry.getChannelData(0), sr = dry.sampleRate, j0 = Math.round((R().at + sh - 0.005) * sr), j1 = Math.round((lEnd + sh + 0.005) * sr); step = 0;
    let at = -1; for (let i = Math.max(1, j0); i < Math.min(d.length, j1); i++) { const v = Math.abs(d[i] - d[i - 1]); if (v > step) { step = v; at = i; } } step = +step.toFixed(4);
    stepAt = { msAfterR: +((at / sr - (R().at + sh)) * 1000).toFixed(3), msBeforeLEnd: +(((lEnd + sh) - at / sr) * 1000).toFixed(3), around: Array.from(d.slice(at - 3, at + 3)).map(x => +x.toFixed(4)) }; }
  $('undoX').click(); await settle(300); const undone = hTop(cpTrackAt('vocals', a + len / 4, hHz3));
  S().takeUsePass(L().id, 1); await settle(200); const as1 = hTop(cpTrackAt('vocals', a + len / 4, hHz3));
  // while playing: the choice reschedules the takes
  $('play').click(); await settle(500); const g0 = S().takeLive().gen; S().takeUsePass(L().id, 3); await settle(300); const g1 = S().takeLive().gen, live = S().takeLive().sources; $('stopX').click(); await settle(200);
  const pass = offered.join() === '1,2,3' && before.q === '880' && before.r === '880' && as2.q === '600' && as2.r === '880' && as2.early === '1234' && as2.late === '1234'
    // the join is crossfaded by the scheduler (both sides fade over half the overlap), and the rendered join has no step a
    // cut would make (two 0.3 tones summed move at most 0.063 a sample; a cut between them jumps up to 0.6)
    && ovLeft >= 0.009 && overlap >= 0.009 && xfOut >= 0.0045 && xfIn >= 0.0045 && steps === 1 && step !== null && step < 0.1 && undone === '880' && as1 === '1234' && g1 > g0 && live > 0;
  return { pass, mid: +mid.toFixed(3), split, clips0, clips1, passes: ps.map(q => [q.id, +q.at.toFixed(3), +q.from.toFixed(3), +q.to.toFixed(3)]), offered, before, ovLeft, as2, overlap, xfOut, xfIn, undoSteps: steps, joinStep: step, stepAt, clipsAtDry, undone, as1, liveGen: [g0, g1], liveSources: live }; }
// h2b. A take with no timing in it (a steady tone: every period matches) is placed by the clocks, uncompressed, never
// matched to a wrong period and never handed back to the recorder.
export async function h2SteadyByClock() {
  await settle(300); S().voxSelect('vocals');
  const back = hMic(hTone(2, 440)); try { await cpRec(1.6); await cpRecStop('vocals'); } finally { back(); }
  await settle(200); const al = S().lastAlign() || {}, status = ($('recStatus') || {}).textContent || '', w = await hDbGet('current|vocals|audio');
  const pass = al.src === 'mic' && al.byClock === true && !/compressed/i.test(status) && !!w && hWav(w).bits === 24;
  return { pass, src: al.src, byClock: al.byClock, flat: al.flat, lag: al.lag, predicted: al.predicted, status }; }
// h6. The take picker, where comping is done: a part with two or more takes selected in the Studio lanes shows "Takes" and
// one button per take in the clip bar, the playing one pressed; each on screen, whole, at least 36 px, not over another
// button; a tap switches it and the bar names it ("Take 2 of 3"); a part with one take shows none. Desktop and phone.
const hTxt = e => e ? e.textContent.trim() : '';
const hBox = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
const hOver = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
async function hSelectPart(id) { const t = innerWidth < 481 && document.querySelector('#phoneTabs [data-p="arrange"]'); if (t && t.getAttribute('aria-selected') !== 'true') { t.click(); await settle(300); }
  const el = document.querySelector(`#saLanes .sa-clip[data-lane="voice"][data-take-id="${id}"]`); if (!el) return false; el.scrollIntoView({ block: 'center', inline: 'center' }); await settle(150);
  const r = el.getBoundingClientRect(), x = r.left + Math.min(r.width / 2, 30), y = r.top + r.height / 2;
  el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, button: 0 }));
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x, clientY: y, pointerId: 1, button: 0 })); await settle(300); return true; }
export async function h6Picker() {
  await settle(300); const go = await hThreePasses(); if (!go.ok) return { pass: false, ...go };
  const ps = S().takePasses(), punch = S().takeClips().find(c => Math.abs(c.at - ps[2].at) < 1e-6), first = S().takeClips().find(c => c.from === 0);
  if (!punch || !first) return { pass: false, why: 'no punch-in part or first part' };
  const sel = await hSelectPart(punch.id); const bar = $('saClipBar'), grp = bar && bar.querySelector('.sa-takes');
  if (!sel || !bar || bar.hidden || !grp) return { pass: false, why: 'no take picker for a part with three takes', selected: sel, bar: bar && !bar.hidden, name: hTxt($('saClipName')) };
  grp.scrollIntoView({ block: 'nearest', inline: 'nearest' }); await settle(150);
  const btns = [...grp.querySelectorAll('button')], others = [...bar.querySelectorAll('#saClipActs button')].filter(b => !grp.contains(b));
  const look = btns.map(b => ({ n: b.textContent.trim(), pressed: b.getAttribute('aria-pressed'), shown: shown(b), whole: b.scrollWidth <= b.clientWidth + 0.5, box: hBox(b) }));
  const overlaps = []; btns.forEach((b, i) => { btns.forEach((c, j) => { if (j > i && hOver(hBox(b), hBox(c))) overlaps.push([b.textContent, c.textContent]); });
    others.forEach(c => { if (shown(c) && hOver(hBox(b), hBox(c))) overlaps.push([b.textContent, c.textContent]); }); });
  const label = (grp.querySelector('.sa-takes-lab') || {}).textContent || '', barFits = bar.scrollWidth <= bar.clientWidth + 1 && hBox(bar).r <= innerWidth + 0.5 && hBox(bar).l >= -0.5;
  btns[1].click(); await settle(300);
  const after = { name: hTxt($('saClipName')), pressed: [...document.querySelectorAll('#saClipBar .sa-takes button')].map(b => b.getAttribute('aria-pressed')).join(), plays: hTop(cpTrackAt('vocals', ps[2].at + 1, hHz3)) };
  const sel1 = await hSelectPart(first.id), none = !document.querySelector('#saClipBar .sa-takes');
  const pass = look.map(l => l.n).join() === '1,2,3' && look.map(l => l.pressed).join() === 'false,false,true' && look.every(l => l.shown && l.whole && l.box.h >= 36 && l.box.w >= 36)
    && !overlaps.length && /^takes$/i.test(label.trim()) && barFits && /take 2 of 3/i.test(after.name) && after.pressed === 'false,true,false' && after.plays === '600' && sel1 && none;
  return { pass, W: innerWidth, look, overlaps, label, barFits, after, onePartPickerGone: none }; }
// h5b. A shorter take chosen for a part: it plays as far as it reaches, the rest of the part keeps its take, the join is
// crossfaded, nothing in the part goes silent, and one ↶ puts it back.
export async function h5Shorter() {
  await settle(300); const go = await cpSingOver(cpFile(cpBeat(40, [30, 32]), 'h5b-beat.wav')); if (!go.ok) return { pass: false, ...go };
  await cpSetTempo(140); S().voxSelect('vocals'); await S().recordFromBlob(new Blob([cpTone(20, 1234)], { type: 'audio/wav' }), 0); await settle(300);
  await hPunch(5, 600, 2); await hPunch(5, 880, 3.2);
  const ps = S().takePasses(), p2 = ps[1], p3 = ps[2], part = S().takeClips().find(c => Math.abs(c.at - p3.at) < 1e-6);
  if (!part) return { pass: false, why: 'no punch-in part' };
  const offered = S().takePassesFor(part.id), n0 = S().takeClips().length;
  S().takeUsePass(part.id, 2); await settle(250);
  const e2 = p2.at + (p2.to - p2.from), e3 = p3.at + (p3.to - p3.from);
  const at = { inTake2: hTop(cpTrackAt('vocals', p2.at + 0.8, hHz3)), afterTake2: hTop(cpTrackAt('vocals', (e2 + e3) / 2, hHz3)) };
  const dry = await S().renderDry('vocals'), sh = S().exportVocalShift(), d = dry.getChannelData(0), sr = dry.sampleRate;
  // the quietest 20 ms inside the part, and the biggest one-sample step around the new join
  let quiet = 1; for (let t = p3.at + 0.03; t < e3 - 0.05; t += 0.01) { const i0 = Math.round((t + sh) * sr), m = Math.round(0.02 * sr); let q = 0; for (let i = i0; i < i0 + m; i++) q += d[i] * d[i]; quiet = Math.min(quiet, Math.sqrt(q / m)); }
  let step = 0; for (let i = Math.round((e2 + sh - 0.02) * sr); i < Math.round((e2 + sh + 0.02) * sr); i++) step = Math.max(step, Math.abs(d[i] - d[i - 1]));
  const n1 = S().takeClips().length; $('undoX').click(); await settle(300);
  const undone = { inTake2: hTop(cpTrackAt('vocals', p2.at + 0.8, hHz3)), clips: S().takeClips().length };
  const pass = offered.includes(2) && at.inTake2 === '600' && at.afterTake2 === '880' && quiet > 0.1 && step < 0.1 && n1 === n0 + 1 && undone.inTake2 === '880' && undone.clips === n0;
  return { pass, offered, at, quietestRms: +quiet.toFixed(3), joinStep: +step.toFixed(4), parts: [n0, n1], undone, takeLens: [+(p2.to - p2.from).toFixed(2), +(p3.to - p3.from).toFixed(2)] }; }
// h8. The core loop with the hand-off, as a singer walks it (desktop and phone): their beat in (Sing over my beat, 140),
// a Lead take, two punch-ins over the same bars, the second one's part set to take 2 IN THE CLIP BAR, a Double against
// the Lead, a harmony from a file, the Lead channel processed, then Export (the master: length, every part where it was
// sung, the beat at its own level, no clipping) and Save everything (every dry file 24-bit at bar 1, as long as the
// master, the comp inside it, none of the processing). Zero console errors.
export async function h8Walk() { return h8WalkWith(cpFile(cpBeat(24, [30, 32]), 'walk-beat.wav'), null); }
// `fl`: the beat file's own bytes, when it is a real render (the FL probe): the master must then be the file's length, the
// beat at its own level, and the tempo read as 140 with nothing typed.
async function h8WalkWith(beatFile, fl) {
  const errs = [], ce = console.error, cw = console.warn; console.error = (...a) => { errs.push('error: ' + a.map(String).join(' ').slice(0, 160)); ce.apply(console, a); };
  console.warn = (...a) => { errs.push('warn: ' + a.map(String).join(' ').slice(0, 160)); cw.apply(console, a); };
  try {
    await settle(300); const phone = innerWidth < 481, at = {};
    const go = await cpSingOver(beatFile); if (!go.ok) return { pass: false, ...go };
    if (fl) { await settle(600); at.tempoRead = JSON.parse(S().snapshot()).bpm; at.tempo = at.tempoRead === 140; } else at.tempo = await cpSetTempo(140);
    const sing = async (track, bar, hz, secs) => { S().voxSelect(track); cpRulerClick(bar); await settle(250); const back = hMic(hTone(secs + 1, hz)); let heard;
      try { await cpRec(secs); heard = S().takeLive().tracks.slice(); await cpRecStop(track); } finally { back(); } return heard; };
    await sing('vocals', 1, 600, 3.5); await sing('vocals', 3, 700, 2); await sing('vocals', 3, 750, 2.4);
    // comp: the punch-in part to take 2, from the clip bar
    const ps = S().takePasses(), part = S().takeClips().find(c => Math.abs(c.at - ps[2].at) < 1e-6); at.passes = ps.map(p => p.id + ':' + p.src).join();
    at.selected = part ? await hSelectPart(part.id) : false;
    const t2 = document.querySelector('#saClipBar .sa-takes button[data-pass="2"]'); at.picker = !!t2 && shown(t2); if (t2) { t2.click(); await settle(300); }
    at.barSays = hTxt($('saClipName'));
    at.doubleHeard = await sing('double', 1, 900, 2);
    // a harmony from a file, at bar 5, from the project menu (⋯ on a phone)
    S().voxSelect('harmony'); cpRulerClick(5); await settle(250); const pm = phone ? $('mMore') : ($('projMenuBtn') || $('projX')); pm.click(); await settle(350);
    const imp = [...document.querySelectorAll(phone ? '.msrow' : '#projmenu .projmi')].find(b => /import a vocal/i.test(b.textContent)); const tf = $('takeFile');
    if (imp) { tf.click = () => {}; imp.click(); await settle(250); delete tf.click; } cpGive(tf, cpFile(cpTone(3, 1500), 'harmony.wav')); await cpWait(() => !!S().voxBuffer('harmony'), 8000); await settle(400);
    at.harmony = !!S().voxBuffer('harmony');
    // process the Lead: EQ and a reverb send (none of it may reach its dry file)
    const tab = document.querySelector('#studioETabs .etab[data-ed="mix"]'), ph = phone && document.querySelector('#phoneTabs [data-p="mix"]');
    if (ph) { ph.click(); await settle(300); } else if (tab && !tab.classList.contains('on')) { tab.click(); await settle(300); }
    at.processed = ['hi', 'rev'].map(k => hSetCtl('vocals', k, { hi: 8, rev: 70 }[k])).every(Boolean);
    cpRulerClick(1); await settle(200); $('play').click(); await settle(900); at.playing = S().takeLive().tracks.slice().sort().join(); $('stopX').click(); await settle(300);
    // Export: the master
    const m = await S().renderExport(), sr = m.sampleRate, x = m.getChannelData(0), bar = 240 / 140, sh = S().exportVocalShift();
    const g = (d, rate, t, hz) => { const p0 = Math.floor(t * rate), n = Math.floor(0.3 * rate), k = 2 * Math.cos(2 * Math.PI * hz / rate); let a = 0, b = 0; for (let i = p0; i < p0 + n && i < d.length; i++) { const v = d[i] + k * a - b; b = a; a = v; } return +(Math.sqrt(Math.max(0, a * a + b * b - k * a * b)) / (n / 2)).toFixed(3); };
    let peak = 0, over = 0; for (let c = 0; c < m.numberOfChannels; c++) { const d = m.getChannelData(c); for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; if (v > 1) over++; } }
    const master = { secs: +m.duration.toFixed(3), lead: g(x, sr, 0.6, 600), punchTake2: g(x, sr, 2 * bar + 0.6, 700), notTake3: g(x, sr, 2 * bar + 0.6, 750), double: g(x, sr, 0.6, 900), harmony: g(x, sr, 4 * bar + 1, 1500), peak: +peak.toFixed(4), over };
    // Save everything: the hand-off
    const cap = await S().completeExportCapture(), names = Object.keys(cap.files).sort(), rd = async n => cap.files[n] ? hWav(await cap.files[n].arrayBuffer()) : null;
    const dl = await rd('dry-lead-vocal.wav'), dd = await rd('dry-double-vocal.wav'), dh = await rd('dry-harmony-vocal.wav'), mw = await rd('master.wav');
    const dry = [dl, dd, dh].every(Boolean) ? { formats: [dl, dd, dh].map(w => w.code + '/' + w.bits + '/' + w.ch.length + '/' + w.sr).join(), secs: [dl, dd, dh].map(w => +(w.n / w.sr).toFixed(4)), master: +(mw.n / mw.sr).toFixed(4),
      lead: g(dl.ch[0], dl.sr, 0.6 + sh, 600), punchTake2: g(dl.ch[0], dl.sr, 2 * bar + 0.6 + sh, 700), notTake3: g(dl.ch[0], dl.sr, 2 * bar + 0.6 + sh, 750), double: g(dd.ch[0], dd.sr, 0.6 + sh, 900), harmony: g(dh.ch[0], dh.sr, 4 * bar + 1 + sh, 1500) } : null;
    if (fl) { const ref = await new OfflineAudioContext(2, 1, sr).decodeAudioData(fl.slice(0)), y = ref.getChannelData(0);
      const rms = (d, a, b) => { let q = 0; for (let i = Math.floor(a * sr); i < Math.floor(b * sr); i++) q += d[i] * d[i]; return Math.sqrt(q / (Math.floor(b * sr) - Math.floor(a * sr))); };
      master.flSecs = +ref.duration.toFixed(3); master.beatLevelDb = +(20 * Math.log10(rms(x, 10.5, 13.5) / rms(y, 10.5, 13.5))).toFixed(2); }
    const flOk = !fl || (Math.abs(master.secs - master.flSecs) <= 0.05 && Math.abs(master.beatLevelDb) < 0.3);
    const pass = flOk && at.tempo && at.passes === '1:mic,2:mic,3:mic' && at.selected && at.picker && /take 2 of 3/i.test(at.barSays) && at.doubleHeard.join() === 'vocals' && at.harmony && at.processed
      && at.playing === 'double,harmony,vocals' && master.lead > 0.02 && master.punchTake2 > 0.02 && master.notTake3 < 0.01 && master.double > 0.02 && master.harmony > 0.02 && master.peak <= 0.985 && over === 0
      && !!dry && dry.formats === ['1/24/1/' + dl.sr, '1/24/1/' + dd.sr, '1/24/1/' + dh.sr].join() && dry.secs.every(s => Math.abs(s - dry.master) <= 1 / dl.sr + 1e-6)
      && dry.lead > 0.1 && dry.punchTake2 > 0.1 && dry.notTake3 < 0.01 && dry.double > 0.1 && dry.harmony > 0.1 && !names.some(n => /^take-/.test(n)) && errs.length === 0;
    return { pass, W: innerWidth, at, master, dry, files: names.length, errors: errs.slice(0, 6) };
  } finally { console.error = ce; console.warn = cw; }
}
// h9. "Back to the raw take" and "Trim the quiet bits" after punch-ins: the track as it was recorded (take 1 where it was
// sung, each punch-in over the stretch it covers), never every recording end to end; and a take recorded from a start
// point stays where it was sung. Trim measures the quiet at the song's real first and last parts. The take has 3 s of
// quiet at each end: Trim's floor is the take's quietest tenth, so a take with less quiet than that reads as empty (rc.15).
export async function h9ResetAfterPunch() {
  await settle(300); const go = await cpSingOver(cpFile(cpBeat(40, [30, 32]), 'h9-beat.wav')); if (!go.ok) return { pass: false, ...go };
  await cpSetTempo(140); S().voxSelect('vocals');
  await S().recordFromBlob(new Blob([cpWav(20, t => (t < 3 || t > 17) ? 0 : 0.3 * Math.sin(2 * Math.PI * 1234 * t))], { type: 'audio/wav' }), 0); await settle(300);
  // the second punch runs half a second longer, so it covers the first every run (two 3 s punches ended within ~10 ms of
  // each other by the clock, and when the second ended sooner the first's tail was a fourth part: 1 run in 7, 2026-12-15)
  await hPunch(5, 600); await hPunch(5, 880, 3.5);
  const ps = S().takePasses(), a = ps[2].at, len = ps[2].to - ps[2].from;
  S().takeSplit(a + len / 2); await settle(150); const L = S().takeClips().find(c => Math.abs(c.at - a) < 0.02); S().takeUsePass(L.id, 2); await settle(200);
  const edited = S().takeIsShaped(), rb = document.getElementById('tkReset'), resetOnBefore = rb ? !rb.disabled : null;
  S().takeReset(); await settle(250);
  const reset = { clips: S().takeClips().length, end: +S().takeEnd().toFixed(3), edited: S().takeIsShaped(), early: hTop(cpTrackAt('vocals', 4.5, hHz3)), punch: hTop(cpTrackAt('vocals', a + len / 2, hHz3)),
    late: hTop(cpTrackAt('vocals', 15, hHz3)), past: cpTrackAt('vocals', 21, hHz3),
    summary: (document.getElementById('takeSummary') || {}).textContent || null, resetOnBefore, resetOffAfter: rb ? rb.disabled : null };
  S().takeAutoTrim(); await settle(250);
  const cl = S().takeClips().slice().sort((x, y) => x.at - y.at), last = cl.reduce((m, k) => (k.at + (k.to - k.from) > m.at + (m.to - m.from) ? k : m), cl[0]);
  const trim = { firstAt: +cl[0].at.toFixed(3), lastEnd: +(last.at + (last.to - last.from)).toFixed(3), end: +S().takeEnd().toFixed(3), punch: hTop(cpTrackAt('vocals', a + len / 2, hHz3)) };
  // a take sung from a start point (bar 5), on its own track: Reset keeps it at bar 5
  S().voxSelect('double'); cpRulerClick(5); await settle(250); const back = hMic(hTone(3, 700)); try { await cpRec(1.5); await cpRecStop('double'); } finally { back(); }
  const at0 = S().takeClips()[0].at; S().takeGain(S().takeClips()[0].id, 0.5); S().takeReset(); await settle(200); const at1 = S().takeClips()[0].at; S().voxSelect('vocals');
  const pass = edited && reset.clips === 3 && Math.abs(reset.end - 20) < 0.01 && !reset.edited && reset.early === '1234' && reset.punch === '880' && reset.late === '1234' && reset.past === null
    && !!reset.summary && !/^The whole take/.test(reset.summary) && reset.resetOnBefore === true && reset.resetOffAfter === true
    && trim.firstAt > 2.9 && trim.firstAt < 3.0 && trim.lastEnd > 17.0 && trim.lastEnd < 17.1 && trim.punch === '880' && at0 > 6 && Math.abs(at1 - at0) < 1e-6;
  return { pass, editedBefore: edited, reset, trim, startPoint: { at0: +at0.toFixed(3), afterReset: +at1.toFixed(3) },
    passes: ps.map(p => [+p.at.toFixed(4), +(p.to - p.from).toFixed(4)]) }; }
// h9b. A punch-in sung again from the same start that stops sooner than the first: recording leaves the first punch's
// tail after it and nothing of the first before it (r7), and Reset (the take as recorded) gives that same layout, with no
// part under TAKE_MIN (20 ms, a click). Until 2026-12-15 Reset rebuilt the layout without the re-punch's start rule, so it
// put back a ~10 ms piece of the first punch under the new start, and a take nobody had touched read as shaped. Seen as
// h9 failing 1 run in 7 at 44.1 kHz (5 parts after Reset), when its second 3 s punch ended over 10 ms before the first.
export async function h9bShortRepunch() {
  await settle(300); const go = await cpSingOver(cpFile(cpBeat(40, [30, 32]), 'h9b-beat.wav')); if (!go.ok) return { pass: false, ...go };
  await cpSetTempo(140); S().voxSelect('vocals');
  await S().recordFromBlob(new Blob([cpWav(20, t => (t < 3 || t > 17) ? 0 : 0.3 * Math.sin(2 * Math.PI * 1234 * t))], { type: 'audio/wav' }), 0); await settle(300);
  await hPunch(5, 600, 3); await hPunch(5, 880, 2);
  const lay = () => S().takeClips().slice().sort((x, y) => x.at - y.at).map(c => ({ at: c.at, len: c.to - c.from }));
  const r4 = l => l.map(c => [+c.at.toFixed(4), +c.len.toFixed(4)]);
  const live = lay(), shapedLive = S().takeIsShaped(), passes = S().takePasses().map(p => [+p.at.toFixed(4), +(p.to - p.from).toFixed(4)]);
  S().takeReset(); await settle(250);
  const reset = lay(), shortest = Math.min(...reset.map(c => c.len));
  const same = reset.length === live.length && reset.every((c, i) => Math.abs(c.at - live[i].at) < 1e-6 && Math.abs(c.len - live[i].len) < 1e-6);
  const pass = live.length === 4 && shapedLive === false && same && shortest >= 0.02;
  return { pass, shapedLive, live: r4(live), reset: r4(reset), shortestMs: +(shortest * 1000).toFixed(1), passes }; }
// h2c. The match's refusal rule, decided by the rule alone (no microphone, no clocks, so every run is the same run): one
// sung swell, whose own match stays within 0.05 of its best for well over 20 ms, is accepted to the sample; a train of
// identical bursts, which matches one period off as well as on, is refused. h2's bursts left the best match's own slope at
// 0.946-0.956 against a 0.949 line, so a rule comparing the best match with its own slope survived h2 in 1 run of 7.
export async function h2cAlignRule() {
  await settle(200); if (!S().capAlign) return { pass: false, why: 'no capAlign hook' };
  const sr = 48000, L = 1237;   // the lossless capture 1237 samples behind the recorder's take (not a multiple of a step)
  // two partials with whole cycles in the 256-sample loudness window, so the loudness is exactly the envelope given
  const sig = (sec, env) => { const n = Math.round(sec * sr), b = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: sr }), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = env(i / sr) * 0.25 * (Math.sin(2 * Math.PI * 8 * i / 256) + Math.sin(2 * Math.PI * 9 * i / 256)); return b; };
  const late = (b, k) => { const o = new AudioBuffer({ length: b.length + k, numberOfChannels: 1, sampleRate: sr }); o.getChannelData(0).set(b.getChannelData(0), k); return o; };
  const rc = (u, T) => 0.5 - 0.5 * Math.cos(Math.PI * u / T);
  const swell = t => { const u = t - 0.6; return u < 0 || u > 0.6 ? 0 : u < 0.15 ? rc(u, 0.15) : u < 0.45 ? 1 : rc(0.6 - u, 0.15); };
  const train = t => { const u = t % 0.1; return u < 0.04 ? Math.sin(Math.PI * u / 0.04) ** 2 : 0; };
  const a1 = sig(2, swell), one = S().capAlign(a1, late(a1, L), L + Math.round(0.04 * sr));   // the clocks 40 ms off
  const a2 = sig(3, train), rep = S().capAlign(a2, late(a2, L), L);
  const pass = one.ok === true && one.lag === L && one.second < one.coarse - 0.05 && rep.ok === false && rep.ambiguous === true;
  return { pass, one, rep };
}

// ---- rc.18: a real microphone's takes land where they were sung (docs/superpowers/specs/2026-11-07-real-mic-timing-design.md) ----
// A beat of 3 kHz pips (4 ms, Hann) on every beat, at the context's rate.
const rPips = (secs, bpm = 140) => { const ac = window.__auraVocal.audioContext(), sr = ac.sampleRate, n = Math.round(secs * sr), b = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: sr });
  const L = Math.round(0.004 * sr); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let k = 0; k * 60 / bpm < secs - 0.01; k++) { const i0 = Math.round(k * 60 / bpm * sr);
    for (let j = 0; j < L && i0 + j < n; j++) d[i0 + j] = 0.8 * Math.sin(2 * Math.PI * 3000 * j / sr) * 0.5 * (1 - Math.cos(2 * Math.PI * j / (L - 1))); } } return b; };
const rWavOf = buf => { const n = buf.length, ch = buf.numberOfChannels, sr = buf.sampleRate, dv = new DataView(new ArrayBuffer(44 + n * ch * 2)); const w = (o, s) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); dv.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * ch * 2, true);
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) dv.setInt16(44 + (i * ch + c) * 2, Math.round(Math.max(-1, Math.min(1, buf.getChannelData(c)[i])) * 32767), true); return dv.buffer; };
// Where each pip sits in a rendered vocal track against its grid time (ms; positive = late), by a matched filter.
const rPipErrs = (d, sr, from, to, bpm = 140) => { const L = Math.round(0.004 * sr), t = new Float32Array(L); for (let j = 0; j < L; j++) t[j] = Math.sin(2 * Math.PI * 3000 * j / sr) * 0.5 * (1 - Math.cos(2 * Math.PI * j / (L - 1)));
  const out = []; for (let k = 0; k * 60 / bpm < to; k++) { const g = k * 60 / bpm; if (g < from || g > to) continue; const a = Math.max(0, Math.round((g - 0.09) * sr)), b = Math.min(d.length - L, Math.round((g + 0.12) * sr));
    let best = -1, bi = -1, sum = 0, cnt = 0; for (let i = a; i < b; i++) { let s = 0; for (let j = 0; j < L; j++) s += d[i + j] * t[j]; s = Math.abs(s); sum += s; cnt++; if (s > best) { best = s; bi = i; } }
    if (bi >= 0 && best > 6 * (sum / Math.max(1, cnt))) out.push(+((bi / sr - g) * 1000).toFixed(3)); } return out; };
const rLoopMic = d => { const md = navigator.mediaDevices, orig = md.getUserMedia; md.getUserMedia = async () => S().loopbackStream(d); return () => { md.getUserMedia = orig; }; };
const rMean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
// r1. Three takes of the same pips (bar 1, then two punch-ins at bar 3), heard through a loopback microphone (Aura's own
// output): over the punch-in's stretch, each take's pips sit within 1 ms of every other take's. rc.17 placed a take by
// the recorder's start, which wanders take to take.
// Its result also carries what is in each pass's RAW recording (the loopback carries a 6e-5 floor, so the stream is never
// exact zero): runs of exact zeros of 16 samples or more, pip intervals off the grid by more than 16 samples, and each
// take's skipped blocks. The pass rule is unchanged. (2026-12-16: the gate on a412011 failed here once in WebKit at 48 kHz,
// pass 3's first pip exactly where passes 1 and 2 put theirs and its next three one 128-sample block later; not
// reproduced in 60 runs, 30 in fresh browsers and 30 in one, nor in 64 takes on a page with no Aura code. If it recurs,
// this says whether the block arrived as exact zeros.)
const rRawEvidence = () => { const raw = S().voxBuffer('vocals'); if (!raw) return null; const rx = raw.getChannelData(0), sr = raw.sampleRate, P = 60 / 140 * sr;
  return S().takePasses().map(p => { const i0 = Math.round(p.from * sr), i1 = Math.min(rx.length, Math.round(p.to * sr)), zeroRuns = []; let run = 0;
    for (let i = i0; i <= i1; i++) { if (i < i1 && rx[i] === 0) run++; else { if (run >= 16) zeroRuns.push([+((i - run - i0) / sr).toFixed(4), run]); run = 0; } }
    const on = []; let quiet = 0; for (let i = i0; i < i1; i++) { if (Math.abs(rx[i]) > 0.1) { if (quiet >= 0.1 * sr) on.push(i); quiet = 0; } else quiet++; }
    const offGrid = []; for (let k = 1; k < on.length; k++) { const d = on[k] - on[k - 1], dv = d - Math.round(d / P) * P; if (Math.abs(dv) > 16) offGrid.push([+((on[k] - i0) / sr).toFixed(3), +dv.toFixed(1)]); }
    return { pass: p.id, pips: on.length, zeroRuns, offGrid }; }); };
export async function r1Consistent() {
  await settle(300); if (!S().loopbackStream) return { pass: false, why: 'no loopbackStream hook' };
  const go = await cpSingOver(cpFile(rWavOf(rPips(14)), 'pips 140bpm.wav')); if (!go.ok) return { pass: false, ...go };
  S().micDelaySet(0); S().latOverride(0); const back = rLoopMic(0), took = [], al = () => { const z = S().lastAlign(); took.push(z && { skipped: z.skipped, late: z.late, trimmed: z.trimmed }); };
  try { S().voxSelect('vocals'); cpRulerClick(1); await settle(250); await cpRec(8); await cpRecStop('vocals'); al();
    for (let k = 0; k < 2; k++) { cpRulerClick(3); await settle(250); await cpRec(3); await cpRecStop('vocals'); al(); } } finally { back(); }
  const evidence = { raw: rRawEvidence(), takes: took };
  const ps = S().takePasses(), last = ps[ps.length - 1], part = S().takeClips().find(c => c.from >= last.from - 1e-6 && c.from < last.to);
  if (ps.length !== 3 || !part) { S().latOverride(null); S().micDelaySet(null); return { pass: false, why: 'not three passes and a punch-in part', passes: ps.length, evidence }; }
  const a = part.at + 0.15, z = part.at + (part.to - part.from) - 0.12, per = [];
  await hSelectPart(part.id);
  const diag = [];
  for (const p of ps) { const pick = document.querySelector(`#saClipBar .sa-takes button[data-pass="${p.id}"]`); if (!pick) { per.push(NaN); diag.push({ pass: p.id, pick: false }); continue; } pick.click(); await settle(300);
    const dry = await S().renderDry('vocals'), x = dry.getChannelData(0), e = rPipErrs(x, dry.sampleRate, a, z); let pk = 0; for (let i = 0; i < x.length; i++) pk = Math.max(pk, Math.abs(x[i]));
    per.push(rMean(e)); diag.push({ pass: p.id, pick: true, pips: e.length, errs: e.slice(0, 4), peak: +pk.toFixed(4), secs: +(x.length / dry.sampleRate).toFixed(2) }); }
  S().latOverride(null); S().micDelaySet(null);
  const ok = per.every(Number.isFinite), spread = ok ? Math.max(...per) - Math.min(...per) : null;
  return { pass: ok && spread <= 1, perPassMs: per.map(v => Number.isFinite(v) ? +v.toFixed(3) : null), spreadMs: spread === null ? null : +spread.toFixed(3), span: [+a.toFixed(3), +z.toFixed(3)], diag,
    passes: ps.map(q => [q.id, +q.at.toFixed(4), +q.from.toFixed(4), +q.to.toFixed(4)]), bar: (document.getElementById('saClipName') || {}).textContent || null, evidence }; }
// r2. The timing is the take's: a take recorded, its dry file rendered; the latency reading moved by 100 ms; the dry file
// again: byte-identical (rc.17 read the latency at every render, so the take moved with it).
export async function r2KeptTiming() {
  await settle(300); if (!S().latOverride) return { pass: false, why: 'no latOverride hook' };
  S().micDelaySet(0); S().latOverride(0.02); S().voxSelect('vocals'); const back = hMic(hBursts(2.0, [0.3, 0.9, 1.4]));
  try { cpRulerClick(1); await settle(250); await cpRec(1.8); await cpRecStop('vocals'); } finally { back(); }
  const a = (await S().renderDry('vocals')).getChannelData(0).slice(); S().latOverride(0.12); const b = (await S().renderDry('vocals')).getChannelData(0);
  let diff = 0, first = -1; for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) { diff++; if (first < 0) first = i; }
  S().latOverride(null); S().micDelaySet(null);
  return { pass: a.length === b.length && diff === 0 && a.some(v => v !== 0), samples: a.length, differing: diff, firstDiff: first, lat: (S().takePasses()[0] || {}).lat }; }
// r5. A vocal file imported at bar 3 starts exactly at bar 3 in the dry file (to the sample), before and after the latency
// reading moves, and Sync does not move it (rc.17 pre-shifted a file by the reading at import, then moved it by the
// reading at every render, and by Sync).
export async function r5FileExact() {
  await settle(300); if (!S().latOverride) return { pass: false, why: 'no latOverride hook' };
  const ac = window.__auraVocal.audioContext(), sr = ac.sampleRate, bpm = JSON.parse(S().snapshot()).bpm;
  S().latOverride(0.02); S().voxSelect('vocals'); cpRulerClick(3); await settle(250);
  const pm = $('projMenuBtn') || $('projX'); pm.click(); await settle(350);
  const imp = [...document.querySelectorAll('#projmenu .projmi')].find(b => /import a vocal/i.test(b.textContent)), tf = $('takeFile');
  if (!imp || !tf) { S().latOverride(null); return { pass: false, why: 'no Import a vocal in the project menu' }; }
  tf.click = () => {}; imp.click(); await settle(250); delete tf.click; cpGive(tf, cpFile(cpWav(1, () => 0.3, sr), 'line.wav'));
  await cpWait(() => !!S().voxBuffer('vocals'), 8000); await settle(300);
  const first = async () => { const d = await S().renderDry('vocals'), x = d.getChannelData(0); for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > 1e-4) return i; return -1; };
  const sy = $('sync'), setSync = v => { sy.value = String(v); sy.dispatchEvent(new Event('input', { bubbles: true })); };
  const f0 = await first(); S().latOverride(0.12); const f1 = await first(); setSync(50); const f2 = await first(); setSync(0); S().latOverride(null);
  const want = Math.round(2 * 4 * 60 / bpm * sr);
  return { pass: [f0, f1, f2].every(f => f === want), want, at: [f0, f1, f2], bpm, sr, lat: (S().takePasses()[0] || {}).lat }; }
// r3. No hole at a punch-in, and the punch-in's own sound starts at the punch point: a steady tone is the microphone (each
// Record opens it anew, as a device is opened); a take from bar 1, a punch-in at bar 2. No run of exact zeros of 1 ms or
// more in the dry file between its first and last sound (rc.17: a new source node's start-up zeros were the punch-in's
// first samples), and the punch-in's part starts within 1 ms of bar 2 (dropping the zeros alone would start it ~50 ms late
// and lose a singer's attack).
// The tone is made in Aura's own context (2026-12-15). It came from a second context, and in Chromium at 48 kHz (this Mac's
// output runs at 44.1 kHz) the stream between two contexts dropped one 10 ms chunk inside the take in 6 runs of 10: the
// browser's, not Aura's (a blank page with no Aura code dropped it in 5 rounds of 6; with the tone in the page's own
// context, none in 8). A new stream still starts with its own gap there (10 ms, 31.6 ms after its first sound, at 44.1
// kHz), which Aura's wait for the microphone must skip: with that wait removed, this check fails.
export async function r3NoHole() {
  await settle(300); const hooks = !!S().latOverride; if (hooks) { S().latOverride(0); S().micDelaySet(0); }
  // every Record gets a new stream from the tone, so Aura builds a new source node each time, as it does for a device
  const ac = window.__auraVocal.audioContext(), md = navigator.mediaDevices, orig = md.getUserMedia;
  const osc = ac.createOscillator(), og = ac.createGain(); osc.frequency.value = 330; og.gain.value = 0.3; osc.connect(og); osc.start();
  md.getUserMedia = async () => { const d = ac.createMediaStreamDestination(); og.connect(d); return d.stream; };
  const bar2 = 4 * 60 / JSON.parse(S().snapshot()).bpm;
  // each step has 30 s (it takes under 4): one that never ends fails here, by name, with the clocks (2026-12-15: in WebKit this
  // check twice gave no result in the runner's 300 s; its steps, timed one by one, never stalled in 84 runs)
  const clocks = () => ({ aura: ac.state, auraClock: +ac.currentTime.toFixed(3), rec: ($('recX') || {}).className, said: (($('recStatus') || {}).textContent || '').slice(0, 80) });
  const step = (name, f) => Promise.race([f().then(() => null), new Promise(r => setTimeout(() => r(name), 30000))]);
  let stalled = null;
  try { stalled = await step('the take from bar 1', async () => { S().voxSelect('vocals'); cpRulerClick(1); await settle(250); await cpRec(3); await cpRecStop('vocals'); })
      || await step('the punch-in at bar 2', async () => { cpRulerClick(2); await settle(250); await cpRec(1.5); await cpRecStop('vocals'); }); }
  finally { md.getUserMedia = orig; }
  let dry = null; if (!stalled) { const r = await Promise.race([S().renderDry('vocals'), new Promise(r => setTimeout(() => r('stalled'), 30000))]); if (r === 'stalled') stalled = 'the dry render'; else dry = r; }
  if (stalled) { const st = clocks(); osc.stop(); og.disconnect(); if (hooks) { S().latOverride(null); S().micDelaySet(null); } return { pass: false, stalled, ...st }; }
  const x = dry.getChannelData(0), sr = dry.sampleRate; let a = 0, b = x.length - 1; while (a < x.length && x[a] === 0) a++; while (b > 0 && x[b] === 0) b--;
  let run = 0, worst = 0, at = -1; for (let i = a; i <= b; i++) { if (x[i] === 0) { run++; if (run > worst) { worst = run; at = i - run + 1; } } else run = 0; }
  const ps = S().takePasses(), p1 = ps[1], part = p1 ? S().takeClips().find(c => Math.abs(c.from - p1.from) < 1e-6) : null;
  osc.stop(); og.disconnect(); if (hooks) { S().latOverride(null); S().micDelaySet(null); }
  const lateMs = part ? +((part.at - bar2) * 1000).toFixed(2) : null;
  return { pass: ps.length === 2 && worst < sr / 1000 && lateMs !== null && lateMs <= 1, passes: ps.length, worstZeroRunMs: +(worst / sr * 1000).toFixed(2), zeroRunAt: +(at / sr).toFixed(4),
    punchPartLateMs: lateMs, trimmed: (S().lastAlign() || {}).trimmed, hooks }; }
// r6. A punch-in's joins keep the level flat: the old take and the punch-in are DIFFERENT performances, so across each
// join the two sides' gains must keep the power whole (g_old^2 + g_new^2 within 1 dB of 1). Each side's gain is read on
// its own (the other side's parts at clip gain 0) with a steady 0.3 as the microphone. rc.17 faded each side over half the
// overlap, one after the other, so mid-join both stood at full: +3 dB for different takes (the "bump" rc.17 named).
export async function r6JoinFlat() {
  await settle(300); const hooks = !!S().latOverride; if (hooks) { S().latOverride(0); S().micDelaySet(0); }
  const md = navigator.mediaDevices, orig = md.getUserMedia, o2 = new AudioContext(), others = [o2]; await o2.resume();
  const dc = o2.createConstantSource(); dc.offset.value = 0.3; dc.start();
  md.getUserMedia = async () => { const d = o2.createMediaStreamDestination(); dc.connect(d); return d.stream; };
  const said = [];
  try { S().voxSelect('vocals'); cpRulerClick(1); await settle(250); await cpRec(5.5); await cpRecStop('vocals'); said.push([S().takePasses().length, ($('recStatus') || {}).textContent || '', JSON.stringify(S().lastAlign() || {}).slice(0, 160)]);
    cpRulerClick(2); await settle(250); await cpRec(1.2); await cpRecStop('vocals'); said.push([S().takePasses().length, ($('recStatus') || {}).textContent || '', JSON.stringify(S().lastAlign() || {}).slice(0, 160)]); }
  finally { md.getUserMedia = orig; others.forEach(o => o.close()); }
  const ps = S().takePasses(); if (ps.length !== 2) { if (hooks) { S().latOverride(null); S().micDelaySet(null); } return { pass: false, why: 'not two passes', passes: ps.length, said }; }
  const cl = S().takeClips(), inP = c => c.from >= ps[1].from - 1e-6 && c.from < ps[1].to, newIds = cl.filter(inP).map(c => c.id), oldIds = cl.filter(c => !inP(c)).map(c => c.id);
  const part = cl.find(c => Math.abs(c.from - ps[1].from) < 1e-6), joins = part ? [part.at, part.at + (part.to - part.from)] : [];
  const render = async () => (await S().renderDry('vocals')).getChannelData(0).slice();
  const setG = (ids, g) => ids.forEach(id => S().takeGain(id, g));
  setG(newIds, 0); const ro = await render(); setG(newIds, 1); setG(oldIds, 0); const ri = await render(); setG(oldIds, 1);
  const sr = window.__auraVocal.audioContext().sampleRate, both = await render();
  const worst = joins.map(t => { let w = 0, wAt = null; for (let i = Math.max(0, Math.round((t - 0.03) * sr)); i < Math.min(ro.length, Math.round((t + 0.03) * sr)); i++) {
    const go = ro[i] / 0.3, gn = ri[i] / 0.3; if (go < 0.01 && gn < 0.01) continue; const db = 10 * Math.log10(go * go + gn * gn); if (Math.abs(db) > Math.abs(w)) { w = db; wAt = i / sr; } }
    return { at: +t.toFixed(4), worstDb: +w.toFixed(2), worstAt: wAt === null ? null : +wAt.toFixed(4) }; });
  let lin = 0; for (let i = 0; i < both.length; i++) lin = Math.max(lin, Math.abs(both[i] - ro[i] - ri[i]));
  if (hooks) { S().latOverride(null); S().micDelaySet(null); }
  return { pass: worst.length === 2 && oldIds.length === 2 && worst.every(j => Math.abs(j.worstDb) <= 1) && lin < 1e-4, joins: worst, linearity: +lin.toExponential(2), oldParts: oldIds.length, newParts: newIds.length }; }
// r4. Check my timing: the microphone is Aura's own output through a known delay (80 ms); the check measures the round
// trip, keeps the microphone's side for that microphone, says so, and the next take of the pips lands within 1 ms of the
// grid.
export async function r4Check() {
  await settle(300); if (!S().timingCheck) return { pass: false, why: 'no timingCheck hook' };
  S().micDelaySet(null); S().latOverride(0); const back = rLoopMic(0.08); let res = null, errs = [], go = null;
  try { res = await S().timingCheck();
    go = await cpSingOver(cpFile(rWavOf(rPips(8)), 'pips 140bpm.wav'));
    if (go.ok) { S().voxSelect('vocals'); cpRulerClick(1); await settle(250); await cpRec(4); await cpRecStop('vocals');
      const dry = await S().renderDry('vocals'); errs = rPipErrs(dry.getChannelData(0), dry.sampleRate, 0.3, 3.6); } } finally { back(); S().latOverride(null); }
  const say = ($('timingSay') || {}).textContent || '', kept = localStorage.getItem('aura-mic-delay');
  return { pass: !!res && res.ok === true && !!go && go.ok && errs.length >= 5 && errs.every(e => Math.abs(e) <= 1) && /placed/i.test(say) && !!kept,
    res, errsMs: errs, say, kept, micDelayNow: S().micDelay() }; }
// r4b. With nothing to hear (a silent microphone) the check refuses, says what to do, and keeps nothing.
export async function r4Refused() {
  await settle(300); if (!S().timingCheck) return { pass: false, why: 'no timingCheck hook' };
  const md = navigator.mediaDevices, orig = md.getUserMedia; md.getUserMedia = async () => window.__auraVocal.audioContext().createMediaStreamDestination().stream;
  let res = null; try { res = await S().timingCheck(); } finally { md.getUserMedia = orig; }
  const say = ($('timingSay') || {}).textContent || '';
  return { pass: !!res && res.ok === false && /speakers up/i.test(say) && localStorage.getItem('aura-mic-delay') === null, res, say }; }
// r7. A second punch-in from the same bar (the normal way to try a line again; with placement by the clock the two now
// start at the same moment): its joins keep the power whole across ALL the takes under them (within 1 dB), and nothing
// of the first punch-in sounds under the second's start (rc.15 to rc.18-before kept 10 ms of the replaced punch-in there,
// a third voice at the join, and a part a check or a tap could take for the new one).
export async function r7RepunchFlat() {
  await settle(300); const hooks = !!S().latOverride; if (hooks) { S().latOverride(0); S().micDelaySet(0); }
  const md = navigator.mediaDevices, orig = md.getUserMedia, o2 = new AudioContext(); await o2.resume();
  const dc = o2.createConstantSource(); dc.offset.value = 0.3; dc.start();
  md.getUserMedia = async () => { const d = o2.createMediaStreamDestination(); dc.connect(d); return d.stream; };
  // each step has 30 s (it takes under 7): one that never ends fails here, by name, with the clocks (2026-12-20: in WebKit at
  // 48 kHz this check gave no result in the runner's 300 s once in a gate, 1 in 10 alone on rc.19 and 1 in 20 on rc.18)
  const ac = window.__auraVocal.audioContext();
  const clocks = () => ({ aura: ac.state, auraClock: +ac.currentTime.toFixed(3), tone: o2.state, rec: ($('recX') || {}).className, said: (($('recStatus') || {}).textContent || '').slice(0, 80) });
  const step = (name, f) => Promise.race([f().then(() => null), new Promise(r => setTimeout(() => r(name), 30000))]);
  const fail = stalled => { const st = clocks(); if (hooks) { S().latOverride(null); S().micDelaySet(null); } return { pass: false, stalled, ...st }; };
  let stalled = null;
  try { stalled = await step('the take from bar 1', async () => { S().voxSelect('vocals'); cpRulerClick(1); await settle(250); await cpRec(5.5); await cpRecStop('vocals'); })
      || await step('the first punch-in at bar 2', async () => { cpRulerClick(2); await settle(250); await cpRec(1.6); await cpRecStop('vocals'); })
      || await step('the second punch-in at bar 2', async () => { cpRulerClick(2); await settle(250); await cpRec(1.2); await cpRecStop('vocals'); }); }
  finally { md.getUserMedia = orig; if (stalled) { const r = fail(stalled); o2.close(); return r; } o2.close(); }
  const ps = S().takePasses(); if (ps.length !== 3) { if (hooks) { S().latOverride(null); S().micDelaySet(null); } return { pass: false, why: 'not three passes', passes: ps.length }; }
  const passOf = c => ps.find(p => c.from >= p.from - 1e-6 && c.from < p.to - 1e-6), cl = S().takeClips();
  const p3 = ps[2], part = cl.find(c => Math.abs(c.from - p3.from) < 1e-6), a = part.at, e = part.at + (part.to - part.from);
  const under = cl.filter(c => passOf(c) && passOf(c).id === 2 && c.at < a + 0.02 && c.at + (c.to - c.from) > a).map(c => [c.id, +c.at.toFixed(4), +((c.to - c.from) * 1000).toFixed(2)]);
  const gains = []; for (const p of ps) { const mine = cl.filter(c => passOf(c) && passOf(c).id === p.id).map(c => c.id), rest = cl.filter(c => !mine.includes(c.id)).map(c => c.id);
    rest.forEach(id => S().takeGain(id, 0)); const r = await Promise.race([S().renderDry('vocals'), new Promise(r => setTimeout(() => r('stalled'), 30000))]);
    if (r === 'stalled') { const out = fail('the dry render of take ' + p.id); rest.forEach(id => S().takeGain(id, 1)); return out; }
    gains.push(r.getChannelData(0).slice()); rest.forEach(id => S().takeGain(id, 1)); }
  const sr = window.__auraVocal.audioContext().sampleRate;
  const joins = [a, e].map(t => { let w = 0, wAt = null; for (let i = Math.max(0, Math.round((t - 0.03) * sr)); i < Math.min(gains[0].length, Math.round((t + 0.03) * sr)); i++) {
    const pw = gains.reduce((s, g) => s + (g[i] / 0.3) ** 2, 0); if (pw < 1e-4) continue; const db = 10 * Math.log10(pw); if (Math.abs(db) > Math.abs(w)) { w = db; wAt = i / sr; } }
    return { at: +t.toFixed(4), worstDb: +w.toFixed(2), worstAt: wAt === null ? null : +wAt.toFixed(4) }; });
  if (hooks) { S().latOverride(null); S().micDelaySet(null); }
  return { pass: under.length === 0 && joins.every(j => Math.abs(j.worstDb) <= 1), firstPunchUnderSecond: under, joins, passes: ps.map(p => [p.id, +p.at.toFixed(4)]) }; }
// r8. Every take begins exactly where its transport began (to half a sample), so takes from the same bar begin at the same
// moment: a take from bar 1 and two punch-ins at bar 3. The capture started at the next render block after Record, one to
// four blocks (2.9 ms each) from the transport's start, so two punch-ins from one bar began apart, and choosing one for the
// other's part left a sliver of the other at its head (h5Comp, h5Shorter in WebKit).
export async function r8StartsAtTransport() {
  await settle(300); S().voxSelect('vocals'); const sr = window.__auraVocal.audioContext().sampleRate, rows = [];
  const back = hMic(hNoise(8)); try { for (const [bar, secs] of [[1, 3], [3, 1.6], [3, 1.4]]) { cpRulerClick(bar); await settle(250); await cpRec(secs); await cpRecStop('vocals');
    const al = S().lastAlign() || {}, ps = S().takePasses(), p = ps[ps.length - 1]; rows.push({ bar, at: p.at, transport: -al.lossyHead, offSamples: +((p.at + al.lossyHead) * sr).toFixed(2), lag: al.lag }); } } finally { back(); }
  const same = Math.abs(rows[1].at - rows[2].at) * sr;
  return { pass: rows.length === 3 && rows.every(r => Math.abs(r.offSamples) <= 0.5) && same <= 0.5, rows: rows.map(r => ({ ...r, at: +r.at.toFixed(6), transport: +r.transport.toFixed(6) })), punchInsApartSamples: +same.toFixed(2) }; }
// r9. A clock that moves between two readings in one moment does not move a take. On a loaded machine the audio clock
// can advance while Record runs, by a different amount each time, so a second reading of it falls 0 to a few blocks
// (2.9 ms each) after the one the transport was scheduled from. Placement survives that (the trim and the place use the
// same reading), but two punch-ins from one bar then begin apart and choosing one leaves a sliver of the other (r8 cannot
// see this: in the harness two readings in one task are equal). Here every reading within one task is k blocks later than
// the one before, k = 1, 2, 3 for the three takes; each take begins at its transport, and the two punch-ins together.
export async function r9ClockSteps() {
  await settle(300); S().voxSelect('vocals'); const ac = window.__auraVocal.audioContext(), sr = ac.sampleRate, q = 128 / sr, rows = [];
  const desc = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime'); let n = 0, armed = false, reads = 0, k = 1;
  Object.defineProperty(ac, 'currentTime', { configurable: true, get() { const t = desc.get.call(ac) + n * k * q; n++; reads++;
    if (!armed) { armed = true; setTimeout(() => { n = 0; armed = false; }, 0); } return t; } });
  const back = hMic(hNoise(6));
  try { for (const [bar, secs, step] of [[1, 2, 1], [3, 1.4, 2], [3, 1.2, 3]]) { cpRulerClick(bar); await settle(250); k = step; await cpRec(secs); k = 1; await cpRecStop('vocals');
      const al = S().lastAlign() || {}, ps = S().takePasses(), p = ps[ps.length - 1]; rows.push({ bar, step, at: p.at, offSamples: +((p.at + al.lossyHead) * sr).toFixed(2) }); } }
  finally { back(); delete ac.currentTime; }
  const apart = rows.length === 3 ? +(Math.abs(rows[1].at - rows[2].at) * sr).toFixed(2) : null;
  return { pass: rows.length === 3 && reads > 0 && rows.every(r => Math.abs(r.offSamples) <= 0.5) && apart <= 0.5,
    rows: rows.map(r => ({ ...r, at: +r.at.toFixed(6) })), punchInsApartSamples: apart, reads }; }
// r10. A capture that reports late still gives the lossless take. On a loaded machine (load average 49, then 268 under a
// stress test, 2026-12-07) the capture's "done" missed Stop's 3 s wait; Aura then threw away every block it had already
// received, fell back to the browser recorder's compressed take, and in WebKit that could not be read: "That take could
// not be read" (3 of 3 under stress). Here the wait is cut to 1 ms through a hook (the done message is always "late"):
// the take still comes from the lossless capture, whole, and the line does not say it was compressed.
export async function r10CaptureLate() {
  await settle(300); if (!S().capStopWait) return { pass: false, why: 'no capStopWait hook' };
  S().voxSelect('vocals'); const back = hMic(hNoise(4)); let status = '', align = null, len = null;
  try { cpRulerClick(1); await settle(250); await cpRec(1.6); S().capStopWait(1); await cpRecStop('vocals');
    status = (($('recStatus') || {}).textContent || '').trim(); align = S().lastAlign(); const b = S().voxBuffer('vocals'); len = b ? +(b.duration).toFixed(3) : null; }
  finally { back(); S().capStopWait(null); }
  return { pass: !!align && align.src === 'mic' && len !== null && len >= 1.2 && !/compressed|could not be read/i.test(status), align, takeSeconds: len, status: status.slice(0, 90) }; }
// r11. Record does not start a take on silence. If the audio context will not run (WebKit keeps it suspended without a
// person's gesture; found under stress 2026-12-07: the clock read 0 at Record and 0 at Stop 1.56 s later, nothing was
// captured, and only Stop said "That take could not be read"), Record says at once that Aura's sound did not start and
// does not enter recording; nothing is sung into nothing. Here the context is suspended and resume() does nothing.
export async function r11SoundStarts() {
  await settle(300); const ac = window.__auraVocal.audioContext(); S().voxSelect('vocals');
  const back = hMic(hNoise(3)); const res0 = ac.resume; await ac.suspend(); ac.resume = () => Promise.resolve();
  let said = '', on = null;
  try { const ci = $('countin'); if (ci && ci.checked) ci.click(); $('recX').click(); await settle(3500);
    said = (($('recStatus') || {}).textContent || '').trim(); on = $('recX').classList.contains('on'); if (on) { $('recX').click(); await settle(1500); } }
  finally { ac.resume = res0; await ac.resume(); back(); }
  return { pass: on === false && /sound did not start/i.test(said) && !/could not be read/i.test(said), recording: on, said: said.slice(0, 100) }; }
// r12. Check my timing finds each click in its own window. On the real MacBook (2026-12-09) it said "the clicks disagree by
// 250.0 ms": the clicks were 250 ms apart and each was looked for in the 320 ms after it, so with a ~60 ms round trip the
// next click was in the window too, and in a real room (clicks heard louder and softer) it was sometimes the loudest. Here
// the microphone is Aura's own output with no delay added, and each click arrives louder than the one before (the window's
// next click always wins if it is in the window): the check reads the same as with the clicks steady (a click taken for
// its neighbour is 250 ms out). That old fault shows only when the round trip is under 70 ms (0.32 - 0.25): with 30 ms
// added (to 2026-12-11) Chromium's was 70 ms, the edge, and the fault put back passed in both engines. With none added,
// Chromium's is about 40 ms and the fault put back fails ("the clicks disagree by 250.0 ms", 3 of 3). WebKit's own is
// about 100 ms, so in WebKit this proves the readings agree and cannot show that fault.
export async function r12ClickOwnWindow() {
  await settle(300); if (!S().timingCheck || !S().loopbackStream) return { pass: false, why: 'no hooks' };
  const md = navigator.mediaDevices, orig = md.getUserMedia;
  // the same chain both times (Aura's output, 30 ms late, through a gain): once steady, once rising click by click
  const run = async ramp => { md.getUserMedia = async () => { const ac = window.__auraVocal.audioContext(), st = S().loopbackStream(0), src = ac.createMediaStreamSource(st), g = ac.createGain(), dst = ac.createMediaStreamDestination();
      if (ramp) { g.gain.setValueAtTime(0.15, ac.currentTime); g.gain.linearRampToValueAtTime(1, ac.currentTime + 4.5); } else g.gain.value = 1; src.connect(g); g.connect(dst); return dst.stream; };
    S().micDelaySet(null); S().latOverride(0); try { return await S().timingCheck(); } finally { md.getUserMedia = orig; S().latOverride(null); } };
  const plain = await run(false), ramped = await run(true);
  // 15 ms: a stream's own blocks move the reading, in 2.9 ms steps in WebKit and by up to 10 ms in Chromium (2026-12-11:
  // 33.2 against 43.2 ms once in 15 runs; at 5 ms the check failed 1 run in 10 on this build and on ffc5e35 alike).
  return { pass: !!plain && plain.ok === true && !!ramped && ramped.ok === true && Math.abs(ramped.rt - plain.rt) <= 0.015, plain, ramped }; }
// r13. Check my timing takes clicks that disagree by one audio block. A browser moves sound in blocks of 128 samples (2.9
// ms at 44.1 kHz, 2.7 at 48), so one click heard a block later than the rest is how the audio moves, not a click heard
// wrong; the 2 ms rule refused it and told the singer to turn the speakers up (WebKit, 2 runs in about 14 on 2026-12-15:
// "the clicks disagree by 2.9 ms"; "3.4 ms" at 48 kHz). Philip, 2026-12-15: "whatever you think, do it". The verdict is
// fed eight readings (the round trip 60 ms, the output 10 ms) at both rates: one click a block late is taken and keeps
// the middle reading; past 2 ms and a block, a click taken for its neighbour (250 ms out), and five clicks still refused.
export async function r13OneBlock() {
  await settle(200); if (!S().timingVerdict) return { pass: false, why: 'no timingVerdict hook' };
  const rows = [44100, 48000].map(sr => { const blk = 128 / sr, base = Array(8).fill(0.06), late = (d, n = 1) => base.map((v, i) => i < n ? v + d : v);
    const v = { oneBlock: S().timingVerdict(late(blk), 0.01, sr), oneBlockTwo: S().timingVerdict(late(blk, 2), 0.01, sr),
      past: S().timingVerdict(late(0.002 + blk + 0.0002), 0.01, sr), neighbour: S().timingVerdict(late(0.25), 0.01, sr),
      five: S().timingVerdict(base.slice(0, 5), 0.01, sr) };
    const ok = v.oneBlock.ok === true && Math.abs(v.oneBlock.rt - 0.06) < 1e-9 && Math.abs(v.oneBlock.md - 0.05) < 1e-9 && v.oneBlockTwo.ok === true
      && v.past.ok === false && /disagree/.test(v.past.why) && v.neighbour.ok === false && v.five.ok === false && /heard 5 of 8/.test(v.five.why);
    return { sr, ok, said: Object.fromEntries(Object.entries(v).map(([k, r]) => [k, r.ok ? 'ok' : r.why])) }; });
  return { pass: rows.every(r => r.ok), rows }; }
// ---------------------------------------------------------------------------------------------------------------------
// rc.18 — Make a beat: Aura's own melodic trap (docs/superpowers/specs/2026-11-08-melodic-trap-design.md). Ids start mt-.
const G = () => window.AuraBeatGen;
const MT_OPTS = { seed: 4821, feel: 'emotional', bpm: 140, key: 9 };
// mt1. The score: 64 bars in the five sections, the snare on beat 3, rolls finer than a sixteenth at least once every
// two bars of the hooks and the verse, a glide (from another pitch, 60-120 ms) ending every two-bar phrase of the 808,
// the intro's first four bars with no drums and its last beat empty, the outro's drums out from bar 61; the same seed
// gives the same score, another seed a different one.
export async function mt1Score() {
  if (!G() || typeof G().score !== 'function') return { pass: false, why: 'no window.AuraBeatGen.score' };
  const s = G().score(MT_OPTS), sec = s.sections || [], P = s.parts || {}, spb = 60 / s.bpm;
  const want = [['Intro', 0, 8], ['Hook', 8, 16], ['Verse', 24, 16], ['Hook', 40, 16], ['Outro', 56, 8]];
  const form = s.bars === 64 && sec.length === 5 && want.every(([n, f, b], i) => sec[i] && sec[i].name === n && sec[i].from === f && sec[i].bars === b);
  const drums = ['kick', 'snare', 'clap', 'hat', 'openhat'].flatMap(k => (P[k] || []).map(e => e.b)).concat((P.bass || []).map(e => e.b));
  const snareOn3 = (P.snare || []).length > 0 && P.snare.every(e => Math.abs((e.b % 4) - 2) < 1e-9);
  const snareBars = new Set((P.snare || []).map(e => Math.floor(e.b / 4)));
  const snareEvery = Array.from({ length: 48 }, (_, i) => 8 + i).every(b => snareBars.has(b));
  const introQuiet = drums.every(b => !(b < 16)) && drums.every(b => !(b >= 31 && b < 32));
  const outroOut = drums.every(b => !(b >= 240 && b < 256));
  // a roll: two hat hits closer than a sixteenth (0.25 beat)
  const hats = (P.hat || []).map(e => e.b).sort((a, b) => a - b), gaps = new Set(), rollWin = new Set();
  for (let i = 1; i < hats.length; i++) { const g = hats[i] - hats[i - 1]; if (g > 1e-6 && g < 0.25 - 1e-6) { gaps.add(+g.toFixed(4)); rollWin.add(Math.floor(hats[i] / 8)); } }
  const rollEvery = Array.from({ length: 24 }, (_, i) => 4 + i).every(w => rollWin.has(w));
  const kinds = { t32: gaps.has(0.125), t16trip: [...gaps].some(g => Math.abs(g - 1 / 6) < 1e-3), t64: gaps.has(0.0625) };
  // glides: every two-bar phrase of the 808 from bar 9 to bar 60 ends on a note that slides from another pitch
  const bass = (P.bass || []).slice().sort((a, b) => a.b - b.b), glides = bass.filter(e => Number.isFinite(e.g) && e.g !== e.p);
  const okDur = glides.length > 0 && glides.every(e => e.gd * spb >= 0.06 - 1e-9 && e.gd * spb <= 0.12 + 1e-9);
  const phraseEnds = Array.from({ length: 26 }, (_, i) => 32 + i * 8).map(p0 => { const inP = bass.filter(e => e.b >= p0 && e.b < p0 + 8); const last = inP[inP.length - 1]; return !!last && Number.isFinite(last.g) && last.g !== last.p; });
  const again = JSON.stringify(G().score(MT_OPTS)) === JSON.stringify(s), other = JSON.stringify(G().score({ ...MT_OPTS, seed: MT_OPTS.seed + 1 })) !== JSON.stringify(s);
  const pass = form && snareOn3 && snareEvery && introQuiet && outroOut && rollEvery && kinds.t32 && kinds.t16trip && kinds.t64 && okDur && phraseEnds.every(Boolean) && again && other;
  return { pass, form, snareOn3, snareEvery, introQuiet, outroOut, rollEvery, kinds, rollGaps: [...gaps].slice(0, 8), glides: glides.length, okDur,
    phraseEndsMissing: phraseEnds.map((v, i) => v ? null : i).filter(v => v !== null), again, other, counts: Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v.length])) }; }
// mt2. The render: 64 bars at the tempo plus 2 s, at 48 kHz, stereo; a peak of -1 dBFS (±0.1) and nothing at full scale;
// sound in every section; the same score renders to the same beat twice: no sample more than -60 dBFS apart. A drum moved
// by one sample differs by more than -40 dBFS at its attack, so this also says no note moved. Measured: renders differ in
// their last bits (Chromium -122 to -132 dBFS); WebKit's differ more, -79 to -102 dBFS for the whole beat, inside its own
// rendering of the synth voices (not the echo, the reverb, the render pauses or the filter sweeps: each was cut and the
// difference stayed); bit-identical renders are not possible in either.
const mtMaxDiff = (a, b) => { if (a.length !== b.length || a.numberOfChannels !== b.numberOfChannels) return Infinity; let m = 0;
  for (let c = 0; c < a.numberOfChannels; c++) { const x = a.getChannelData(c), y = b.getChannelData(c); for (let i = 0; i < x.length; i++) { const d = Math.abs(x[i] - y[i]); if (d > m) m = d; } } return m; };
const mtDb = x => 20 * Math.log10(Math.max(1e-12, x));
const mtPeak = buf => { let p = 0; for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > p) p = a; } } return p; };
const mtRms = (buf, t0, t1) => { const sr = buf.sampleRate, a = Math.floor(t0 * sr), b = Math.min(buf.length, Math.floor(t1 * sr)); let q = 0, n = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = a; i < b; i++) { q += d[i] * d[i]; n++; } } return Math.sqrt(q / Math.max(1, n)); };
const mtHash = buf => { let h = 2166136261 >>> 0; for (let c = 0; c < buf.numberOfChannels; c++) { const d = new Uint32Array(buf.getChannelData(c).buffer.slice(0)); for (let i = 0; i < d.length; i++) h = Math.imul(h ^ d[i], 16777619) >>> 0; } return h; };
export async function mt2Render() {
  if (!G() || typeof G().render !== 'function') return { pass: false, why: 'no window.AuraBeatGen.render' };
  const s = G().score(MT_OPTS), t = performance.now(), a = await G().render(s, { rate: 48000 }), ms = Math.round(performance.now() - t);
  const want = Math.round(s.lengthSec * 48000) + 96000, peak = mtPeak(a), spb = 60 / s.bpm;
  const sections = s.sections.map(x => ({ name: x.name, db: +mtDb(mtRms(a, x.from * 4 * spb, (x.from + x.bars) * 4 * spb)).toFixed(1) }));
  const b = await G().render(s, { rate: 48000 }), diff = mtMaxDiff(a, b), same = diff <= Math.pow(10, -60 / 20);
  const shape = a.length === want && a.numberOfChannels === 2 && a.sampleRate === 48000;
  const pass = shape && Math.abs(mtDb(peak) + 1) <= 0.1 && peak < 1 && sections.every(x => x.db > -45) && same;
  return { pass, length: a.length, want, channels: a.numberOfChannels, rate: a.sampleRate, peakDb: +mtDb(peak).toFixed(3), sections, same, diffDb: diff ? +mtDb(diff).toFixed(1) : null, renderMs: ms }; }
// mt3. The 808's glide, heard: two notes of the 808 alone (through its drive), one sliding down an octave in 100 ms and one
// up an octave in 120 ms. The pitch, measured every cycle from the zero crossings, follows the slide the note asks for
// (an exponential ramp from the from-pitch to the note's own) within 3% the whole way, and then holds the note's pitch.
const mtEmptyScore = (bpm, bars) => ({ v: 1, seed: 7, feel: 'emotional', bpm, key: 0, bars, lengthSec: bars * 4 * 60 / bpm,
  parts: { kick: [], snare: [], clap: [], hat: [], openhat: [], bass: [], pad: [], lead: [], counter: [] } });
const mtHz = m => 440 * Math.pow(2, (m - 69) / 12);
const mtCrossings = (d, sr, t0, t1) => { const out = []; for (let i = Math.max(1, Math.floor(t0 * sr)); i < Math.min(d.length, t1 * sr); i++) if (d[i - 1] < 0 && d[i] >= 0) out.push((i - 1 + d[i - 1] / (d[i - 1] - d[i])) / sr); return out; };
export async function mt3Glide() {
  if (!G() || !G().render) return { pass: false, why: 'no render' };
  const bpm = 140, spb = 60 / bpm, s = mtEmptyScore(bpm, 8);
  const notes = [{ b: 1, d: 6, p: 41, g: 53, gd: 0.10 / spb, v: 1 }, { b: 12, d: 6, p: 48, g: 36, gd: 0.12 / spb, v: 1 }];
  s.parts.bass = notes.map(n => ({ ...n }));
  const buf = await G().render(s, { rate: 48000 }), sr = buf.sampleRate, d = buf.getChannelData(0);
  const rows = notes.map(n => { const t = n.b * spb, gd = n.gd * spb, fg = mtHz(n.g), fp = mtHz(n.p);
    const exp = x => x <= 0 ? fg : x >= gd ? fp : fg * Math.pow(fp / fg, x / gd);
    const zc = mtCrossings(d, sr, t + 0.004, t + gd + 0.2), track = [];
    for (let i = 1; i < zc.length; i++) { const m = (zc[i] + zc[i - 1]) / 2, f = 1 / (zc[i] - zc[i - 1]);
      // the expected frequency averaged over the same cycle (the sweep is fast enough that the cycle's midpoint is not enough)
      let acc = 0; const k = 16; for (let j = 0; j < k; j++) acc += exp(zc[i - 1] - t + (zc[i] - zc[i - 1]) * (j + 0.5) / k); const fe = acc / k;
      track.push({ at: +((m - t) * 1000).toFixed(1), f: +f.toFixed(2), want: +fe.toFixed(2), err: +(f / fe - 1).toFixed(4) }); }
    const inGlide = track.filter(r => r.at <= gd * 1000), after = track.filter(r => r.at > gd * 1000 + 15);
    return { from: +fg.toFixed(2), to: +fp.toFixed(2), glideMs: +(gd * 1000).toFixed(1), cycles: track.length, inGlide: inGlide.length,
      worstErr: track.reduce((w, r) => Math.max(w, Math.abs(r.err)), 0), first: track[0], last: track[track.length - 1],
      ok: inGlide.length >= 2 && after.length >= 2 && track.every(r => Math.abs(r.err) <= 0.03) }; });
  return { pass: rows.every(r => r.ok), rows }; }
// mt4. Hat rolls, heard: the hats alone, three rolls a beat long with silence between (32nds, sixteenth triplets, 64th
// ratchets, level rising as Aura writes them). Every hit is found in the audio, each within 1 ms of where the score puts it.
// onsets: a 1 ms level (trailing RMS) every 0.1 ms; a hit begins where the level rises through 10% of the loudest in the
// stretch, and the next can begin once the level has fallen below half that again
const mtOnsets = (buf, t0, t1) => { const sr = buf.sampleRate, d = buf.getChannelData(0), w = Math.round(sr * 0.001), hop = Math.round(sr * 0.0001), a = Math.max(w, Math.floor(t0 * sr)), b = Math.min(d.length, Math.floor(t1 * sr));
  const lv = []; for (let i = a; i < b; i += hop) { let q = 0; for (let j = i - w; j < i; j++) q += d[j] * d[j]; lv.push([i / sr, Math.sqrt(q / w)]); }
  const peak = lv.reduce((m, x) => Math.max(m, x[1]), 0), thr = 0.1 * peak, out = []; let armed = true;
  for (const [t, v] of lv) { if (armed && v >= thr) { out.push(t); armed = false; } else if (!armed && v < thr / 2) armed = true; }
  return out; };
export async function mt4Rolls() {
  if (!G() || !G().render) return { pass: false, why: 'no render' };
  const bpm = 140, spb = 60 / bpm, s = mtEmptyScore(bpm, 4), rolls = [['32', 1, 1 / 8], ['t', 4, 1 / 6], ['64', 7, 1 / 16]];
  for (const [kind, b0, gap] of rolls) { const n = Math.round(1 / gap); for (let i = 0; i < n; i++) s.parts.hat.push({ b: b0 + i * gap, v: 0.4 + 0.5 * i / (n - 1), roll: kind }); }
  const buf = await G().render(s, { rate: 48000, only: 'hat' });
  const rows = rolls.map(([kind, b0, gap]) => { const n = Math.round(1 / gap), want = Array.from({ length: n }, (_, i) => (b0 + i * gap) * spb);
    const got = mtOnsets(buf, b0 * spb - 0.01, (b0 + 1) * spb + 0.01);
    const errs = got.length === n ? got.map((g, i) => +((g - want[i]) * 1000).toFixed(3)) : null;
    return { kind, hits: n, found: got.length, gapMs: +(gap * spb * 1000).toFixed(2), worstMs: errs ? Math.max(...errs.map(Math.abs)) : null, ok: !!errs && errs.every(e => Math.abs(e) <= 1) }; });
  return { pass: rows.every(r => r.ok), rows }; }
// mt5. The 808's drive, heard: one held 808 note alone (82.4 Hz). The saturator puts odd harmonics on it that the clean
// voice cannot have (a sine and its octave layer make only the 1st and 2nd): the 3rd within 30 dB of the fundamental and
// the 5th within 40 dB.
const mtTone = (d, sr, f, a, b) => { let re = 0, im = 0; const n = b - a; for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)), x = d[a + i] * w, ph = 2 * Math.PI * f * (a + i) / sr; re += x * Math.cos(ph); im -= x * Math.sin(ph); } return Math.hypot(re, im) / n; };
export async function mt5Drive() {
  if (!G() || !G().render) return { pass: false, why: 'no render' };
  const bpm = 140, spb = 60 / bpm, s = mtEmptyScore(bpm, 2); s.parts.bass = [{ b: 0, d: 4, p: 40, v: 1 }];
  const buf = await G().render(s, { rate: 48000 }), sr = buf.sampleRate, d = buf.getChannelData(0), a = Math.round(0.3 * sr), b = Math.round(0.8 * sr), f = mtHz(40);
  const h = [1, 2, 3, 5].map(k => mtTone(d, sr, f * k, a, b)), rel = h.map(x => +(20 * Math.log10(x / h[0])).toFixed(1));
  return { pass: rel[2] >= -30 && rel[3] >= -40, fundamentalHz: +f.toFixed(2), harmonicsDb: { h2: rel[1], h3: rel[2], h5: rel[3] } }; }
// mt6. From the first surface, no file anywhere: the Welcome's Make a beat door opens the sheet; Dark, 150, A minor;
// Make the beat → the song's beat is the file Aura made (its name, its length), the tempo is 150 exactly (not detected),
// the project keeps how it was made (beat.gen), the beat plays in the song, the sheet has closed and Record is ready.
// No file input is ever clicked.
const mtFileClicks = () => { const o = HTMLInputElement.prototype.click; let n = 0;
  HTMLInputElement.prototype.click = function () { if (this.type === 'file') { n++; return; } return o.call(this); };
  return { count: () => n, restore: () => { HTMLInputElement.prototype.click = o; } }; };
const mtWait = async (f, ms) => { const t = performance.now(); while (performance.now() - t < ms) { try { if (f()) return true; } catch (e) {} await settle(100); } return false; };
const mtChip = (host, v) => [...document.querySelectorAll('#' + host + ' .createopt')].find(b => b.dataset.v === String(v));
export async function mt6Door() {
  await settle(300); const fc = mtFileClicks();
  try {
    S().openWelcome(); await settle(300);
    const door = document.querySelector('#welcome [data-w="trapbeat"]');
    if (!door || !shown(door)) return { pass: false, why: 'no Make a beat door on the Welcome' };
    door.click(); await settle(400);
    const sheet = $('beatSheet'); if (!sheet || !sheet.classList.contains('on')) return { pass: false, why: 'the Make a beat sheet did not open' };
    const counts = { feel: document.querySelectorAll('#bsFeel .createopt').length, tempo: document.querySelectorAll('#bsTempo .createopt').length, key: document.querySelectorAll('#bsKey .createopt').length };
    for (const [h, v] of [['bsFeel', 'dark'], ['bsTempo', 150], ['bsKey', 9]]) { const c = mtChip(h, v); if (!c) return { pass: false, why: 'no chip ' + h + '=' + v, counts }; c.click(); await settle(80); }
    const t0 = performance.now(); $('bsGo').click();
    const made = await mtWait(() => S().hasSample() && JSON.parse(S().snapshot()).beat && JSON.parse(S().snapshot()).beat.gen, 90000);
    const ms = Math.round(performance.now() - t0); await settle(500);
    const snap = JSON.parse(S().snapshot()), b = snap.beat || {}, g = b.gen || {};
    const want = made ? G().score({ seed: g.seed, feel: 'dark', bpm: 150, key: 9 }) : null;
    const rec = $('recX');
    const res = { made, ms, counts, name: b.name, wantName: want && want.name, dur: b.dur, wantDur: want && +(want.lengthSec + 2).toFixed(3), bpm: snap.bpm, gen: g,
      sampleOn: made && !S().sampleMuted(), sheetClosed: !sheet.classList.contains('on'), recReady: !!rec && !rec.disabled, fileClicks: fc.count() };
    res.pass = made && counts.feel === 3 && counts.tempo === 3 && counts.key === 13 && res.name === res.wantName && Math.abs(res.dur - res.wantDur) <= 0.002 && snap.bpm === 150
      && g.v === G().VERSION && g.feel === 'dark' && g.bpm === 150 && g.key === 9 && Number.isInteger(g.seed) && res.sampleOn && res.sheetClosed && res.recReady && res.fileClicks === 0;
    return res;
  } finally { fc.restore(); } }
// mt7. Recording over a made beat at bar 41 (past the old 32-bar song), the way a singer does it: Check my timing first,
// then the take. The microphone is Aura's own output through a known delay (80 ms, a loopback, which has its own latency in
// each engine besides, as a device does), so the take holds the beat itself, and lined up
// against the made file there its best lag is within 1 ms (the take's clip holds bar 41 onward). The master puts the made beat at 0 samples (bars 9-10).
const mtMake = async choice => { S().openWelcome(); await settle(300); const door = document.querySelector('#welcome [data-w="trapbeat"]'); if (!door) return false;
  door.click(); await settle(300);
  for (const [h, v] of [['bsFeel', choice.feel], ['bsTempo', choice.bpm], ['bsKey', choice.key]]) { const c = mtChip(h, v); if (c) { c.click(); await settle(60); } }
  $('bsGo').click(); const ok = await mtWait(() => S().hasSample() && (JSON.parse(S().snapshot()).beat || {}).gen, 90000); await settle(600); return ok; };
const mtLag = (x, y, a, n, maxLag) => { let best = 0, bv = -Infinity; for (let L = -maxLag; L <= maxLag; L++) { let s = 0; for (let i = 0; i < n; i++) s += x[a + i + L] * y[a + i]; if (s > bv) { bv = s; best = L; } } return best; };
const mtDecodeAt = async (file, rate) => { const c = new OfflineAudioContext(2, 1, rate); return c.decodeAudioData(await file.arrayBuffer()); };
export async function mt7RecordOver() {
  await settle(300); if (!S().beatFile || !S().loopbackStream || !S().timingCheck) return { pass: false, why: 'no beatFile, loopbackStream or timingCheck hook' };
  const bpm = 140, bar41 = 40 * 4 * 60 / bpm; S().micDelaySet(null); S().latOverride(0); const back = rLoopMic(0.08); let check = null, made = false, clip = null;
  try { check = await S().timingCheck();
    made = await mtMake({ feel: 'emotional', bpm, key: 9 });
    if (made) { S().voxSelect('vocals'); cpRulerClick(41); await settle(250); await cpRec(4); await cpRecStop('vocals'); clip = (S().takeClips() || [])[0] || null; } }
  finally { back(); }
  if (!made || !clip) { S().latOverride(null); return { pass: false, why: made ? 'no take' : 'the beat was not made', check }; }
  const f = S().beatFile(), dry = await S().renderDry('vocals'), sr = dry.sampleRate, beatD = await mtDecodeAt(f, sr);
  const takeLag = mtLag(dry.getChannelData(0), beatD.getChannelData(0), Math.round((bar41 + 0.4) * sr), Math.round(1 * sr), Math.round(0.01 * sr));
  const m = await S().renderExport(), beatM = await mtDecodeAt(f, m.sampleRate), msr = m.sampleRate;
  const masterLag = mtLag(m.getChannelData(0), beatM.getChannelData(0), Math.round(8 * 4 * 60 / bpm * msr), Math.round(1 * msr), Math.round(0.01 * msr));
  S().latOverride(null);
  // the clip begins at its transport's start (Aura's lead-in before the start point) and holds bar 41 onward
  const clipOk = clip.at <= bar41 && clip.at > bar41 - 0.5 && clip.at + (clip.to - clip.from) >= bar41 + 3.5;
  return { pass: !!check && check.ok === true && clipOk && Math.abs(takeLag) <= sr * 0.001 && masterLag === 0, check, clipOk, clipAt: +clip.at.toFixed(5), clipSec: +(clip.to - clip.from).toFixed(5), bar41: +bar41.toFixed(5),
    takeLagSamples: takeLag, takeLagMs: +(takeLag / sr * 1000).toFixed(3), masterLagSamples: masterLag, rates: { dry: sr, master: msr } }; }
// mt8. Save the beat, from the project menu (the More sheet on a phone): absent until the song's beat is one Aura made;
// then it writes the exact bytes Aura plays, under the beat's name, as a 48 kHz, stereo, 24-bit PCM WAV; and bar 1 is
// sample 0 in that file (bar 9's first hit, where the drums come in, at its grid time within 1 ms).
const mtMenuItem = async re => { const phone = innerWidth < 768;
  // the opener a person can see: the More sheet on a phone; on a desktop the project name's chevron (#projX is the classic header's)
  const opener = phone ? $('mMore') : [$('projMenuBtn'), $('projX')].find(b => b && shown(b)); if (!opener) return { phone, item: null };
  opener.click(); await settle(350);
  const items = phone ? [...document.querySelectorAll('.msrow')] : [...document.querySelectorAll('#projmenu .projmi')];
  return { phone, item: items.find(b => re.test(b.textContent) && shown(b)) || null }; };
const mtCloseMenus = async () => { key('Escape', { target: document.body }); await settle(250); };
export async function mt8SaveWav() {
  await settle(300);
  const before = await mtMenuItem(/save the beat/i); await mtCloseMenus();
  if (before.item) return { pass: false, why: 'Save the beat shows before any beat is made', phone: before.phone };
  if (!await mtMake({ feel: 'dreamy', bpm: 130, key: 2 })) return { pass: false, why: 'the beat was not made' };
  const blobs = [], names = [], CU = URL.createObjectURL, AC = HTMLAnchorElement.prototype.click;
  URL.createObjectURL = function (b) { if (b instanceof Blob) blobs.push(b); return CU.call(URL, b); };
  HTMLAnchorElement.prototype.click = function () { if (this.download) { names.push(this.download); return; } return AC.call(this); };
  let after = null;
  try { after = await mtMenuItem(/save the beat/i); if (after.item) { after.item.click(); await mtWait(() => blobs.length > 0, 8000); } }
  finally { URL.createObjectURL = CU; HTMLAnchorElement.prototype.click = AC; }
  await mtCloseMenus();
  if (!after || !after.item || !blobs.length) return { pass: false, why: 'no Save the beat item, or nothing written', phone: after && after.phone };
  const f = S().beatFile(), got = new Uint8Array(await blobs[0].arrayBuffer()), plays = new Uint8Array(await f.arrayBuffer());
  let same = got.length === plays.length; for (let i = 0; same && i < got.length; i++) if (got[i] !== plays[i]) same = false;
  const dv = new DataView(got.buffer), tag = o => String.fromCharCode(...got.slice(o, o + 4));
  const header = { riff: tag(0), wave: tag(8), fmt: dv.getUint16(20, true), ch: dv.getUint16(22, true), rate: dv.getUint32(24, true), bits: dv.getUint16(34, true) };
  const buf = await mtDecodeAt(new File([got], 'x.wav'), 48000), bar9 = 8 * 4 * 60 / 130;
  const on = mtOnsets(buf, bar9 - 0.05, bar9 + 0.05), hitErrMs = on.length ? +((on[0] - bar9) * 1000).toFixed(3) : null;
  const pass = same && names[0] === f.name && header.riff === 'RIFF' && header.wave === 'WAVE' && header.fmt === 1 && header.ch === 2 && header.rate === 48000 && header.bits === 24
    && hitErrMs !== null && Math.abs(hitErrMs) <= 1;
  return { pass, phone: after.phone, same, name: names[0], beatName: f.name, bytes: got.length, header, bar9HitErrMs: hitErrMs }; }
// mt9. After a reload the made beat is back by itself: no file asked for (the beat lane's Load again never shows), the
// same name, length and tempo, and the same beat, made again from how the project says it was made: every sampled point
// (one in 997, both channels) within -60 dBFS of the first (mt2's bar: no note moved).
const MT9 = 'mt9-fingerprint';
const mtSparse = buf => { const out = []; for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i += 997) out.push(d[i]); } return out; };
export async function mt9Make() {
  await settle(300); if (!await mtMake({ feel: 'emotional', bpm: 140, key: 4 })) return { pass: false, why: 'the beat was not made' };
  const f = S().beatFile(), buf = await mtDecodeAt(f, 48000), snap = JSON.parse(S().snapshot());
  localStorage.setItem(MT9, JSON.stringify({ name: f.name, length: buf.length, bpm: snap.bpm, gen: snap.beat.gen, pts: mtSparse(buf) }));
  await settle(5000);   // the autosave (every 4 s, and on unload)
  return { pass: true, name: f.name }; }
export async function mt9Back() {
  const was = JSON.parse(localStorage.getItem(MT9) || 'null'); if (!was) return { pass: false, why: 'no fingerprint from before the reload' };
  const t0 = performance.now(), back = await mtWait(() => S().hasSample() && S().beatFile() && S().beatFile().name === was.name, 45000), ms = Math.round(performance.now() - t0);
  const askBtn = $('beatBack'), asked = !!askBtn && shown(askBtn), snap = JSON.parse(S().snapshot());
  if (!back) return { pass: false, why: 'the beat did not come back', asked, beat: snap.beat, hasSample: S().hasSample() };
  const buf = await mtDecodeAt(S().beatFile(), 48000), pts = mtSparse(buf); let worst = 0;
  if (pts.length === was.pts.length) for (let i = 0; i < pts.length; i++) worst = Math.max(worst, Math.abs(pts[i] - was.pts[i])); else worst = Infinity;
  const worstDb = worst ? +(20 * Math.log10(worst)).toFixed(1) : null;
  return { pass: !asked && buf.length === was.length && snap.bpm === was.bpm && JSON.stringify(snap.beat.gen) === JSON.stringify(was.gen) && worst <= Math.pow(10, -60 / 20),
    backInMs: ms, asked, name: S().beatFile().name, length: buf.length, wasLength: was.length, bpm: snap.bpm, worstDb, points: pts.length }; }
// mt10. Make another: with a made beat and a take on it, Make a beat… from the project menu opens the sheet on the last
// choices; Make the beat makes a different beat on those choices (a new seed) as a new song with no takes, and the song
// with the take is in Recent projects first, its beat still the first one.
export async function mt10Another() {
  await settle(300); const choice = { feel: 'dark', bpm: 150, key: 7 };
  if (!await mtMake(choice)) return { pass: false, why: 'the first beat was not made' };
  const first = JSON.parse(S().snapshot()).beat; S().voxSelect('vocals');
  const said = [], say = t => said.push(t + ': ' + ((($('recStatus') || {}).textContent || '').trim().slice(0, 70)) + ' | rec ' + (($('recX') || {}).classList || { contains: () => null }).contains('on'));
  const back = hMic(hNoise(4)); try { cpRulerClick(1); await settle(250); say('before'); await cpRec(1.5); say('recording'); await cpRecStop('vocals'); say('stopped'); said.push('align: ' + JSON.stringify(S().lastAlign() || null).slice(0, 160)); } finally { back(); }
  const tookTake = (S().takePasses() || []).length > 0;
  const m = await mtMenuItem(/make a beat/i); if (!m.item) { await mtCloseMenus(); return { pass: false, why: 'no Make a beat… in the project menu', phone: m.phone }; }
  m.item.click(); await settle(400);
  const checked = h => { const c = document.querySelector('#' + h + ' .createopt[aria-checked="true"]'); return c ? c.dataset.v : null; };
  const kept = { feel: checked('bsFeel'), bpm: checked('bsTempo'), key: checked('bsKey') };
  $('bsGo').click();
  const made = await mtWait(() => { const b = JSON.parse(S().snapshot()).beat; return S().hasSample() && b && b.gen && b.gen.seed !== first.gen.seed && S().beatFile() && S().beatFile().name === b.name; }, 90000);
  await settle(1500);
  const second = JSON.parse(S().snapshot()).beat || {}, recents = (() => { try { return JSON.parse(S().recentsRaw() || '[]'); } catch (e) { return []; } })();
  const kept1 = recents.find(r => /before your beat/i.test(r.name || '') && r.state && r.state.beat && r.state.beat.name === first.name);
  const res = { said, tookTake, kept, made, first: first.name, second: second.name, secondGen: second.gen, takesNow: (S().takePasses() || []).length, inRecents: kept1 ? kept1.name : null, recents: recents.map(r => r.name).slice(0, 5) };
  res.pass = tookTake && kept.feel === 'dark' && kept.bpm === '150' && kept.key === '7' && made && second.gen.feel === 'dark' && second.gen.bpm === 150 && second.gen.key === 7
    && second.gen.seed !== first.gen.seed && second.name !== first.name && res.takesNow === 0 && !!kept1;
  return res; }
// ---------------------------------------------------------------------------------------------------------------------
// rc.18 visual and functional lock (ids start vl-).
// vl1. Every Welcome door lands on what it names, on screen, in the studio (desktop) and on the phone dashboard: Build a
// beat and Start with chords on the beat grid, Write a melody on the piano roll, Write a lyric on the lyrics, Find a sound
// on the sound search, Record a sound on its Record button; never "not available yet". rc.17's doors opened the classic
// views, which exist only on the 481-767 px screen, so in the studio and on the phone they showed nothing they named.
const VL_DOORS = [['beat', 'grid'], ['chords', 'grid'], ['melody', 'piano'], ['lyrics', 'lyrics'], ['sound', '#sndSearch'], ['snd', '#dashRecord']];
export async function vl1DoorsLand() {
  await settle(300); const rows = [];
  for (const [k, want] of VL_DOORS) {
    S().openWelcome(); await settle(350);
    const door = document.querySelector('#welcome [data-w="' + k + '"]'); if (!door) { rows.push({ k, ok: false, why: 'no door' }); continue; }
    door.click(); await settle(700);
    const toastEl = $('toast'), said = toastEl && toastEl.classList.contains('on') ? toastEl.textContent : (toastEl ? toastEl.textContent : '');
    let ok, seen;
    if (want.startsWith('#')) { const el = document.querySelector(want); seen = !!el && shown(el); ok = seen; }
    else { const tab = document.querySelector('#studioETabs .etab[data-ed="' + want + '"]'), host = $('studioEdHost');
      seen = !!tab && tab.getAttribute('aria-selected') === 'true' && !!host && shown(host); ok = seen; }
    const notAvail = /not available/i.test(said);
    rows.push({ k, want, seen, notAvail, said: (said || '').slice(0, 70), ok: ok && !notAvail });
    await settle(200);
  }
  return { pass: rows.every(r => r.ok), rows }; }
// vl2. A song made on a made beat reads as one: the song's key is the beat's (minor), so the coach and Stay in key are right;
// the section row shows the beat's own sections (Intro, Hook, Verse, Hook, Outro, at bars 1, 9, 25, 41, 57), not "No
// sections yet", and a section sets where Play and Record start; the lane the beat plays in is named Beat, not
// Atmosphere; the card says it is the song's beat and in the track (rc.17 said "It is not in your track or your export
// until you include it below" beside a badge saying it was).
export async function vl2MadeBeatReads() {
  await settle(300); if (!await mtMake({ feel: 'dark', bpm: 140, key: 3 })) return { pass: false, why: 'the beat was not made' };
  if (innerWidth < 481) { const t = document.querySelector('#phoneTabs [data-p="arrange"]'); if (t) t.click(); await settle(300); }
  const snap = JSON.parse(S().snapshot()), secs = [...document.querySelectorAll('#saSecs .sa-sec')];
  const names = secs.map(b => b.textContent.trim().split(/\s+/)[0]);
  const lefts = secs.map(b => parseFloat(b.style.left));
  const used = (() => { const r = $('saRuler'); return r ? r.querySelectorAll('.sa-rtick').length : 0; })();
  const barsAt = lefts.map(l => Math.round(l / 100 * used) + 1);
  const hook = secs[1]; let startAfter = null; if (hook) { hook.click(); await settle(300); startAfter = (S().startBar ? S().startBar() : null); }
  const laneBtn = document.querySelector('.sa-lane[data-lane="atmosphere"] .nm'), lane = laneBtn ? laneBtn.textContent.trim() : null;
  const title = ($('refTitle') || {}).textContent || '', note = ($('refNote') || {}).textContent || '', badge = ($('refBadge') || {}).textContent || '';
  const res = { key: snap.k, mode: snap.m, names, barsAt, used, startAfterHook: startAfter, lane, title, note: note.slice(0, 90), badge };
  res.pass = snap.k === 3 && snap.m === 'minor' && JSON.stringify(names) === JSON.stringify(['Intro', 'Hook', 'Verse', 'Hook', 'Outro'])
    && JSON.stringify(barsAt) === JSON.stringify([1, 9, 25, 41, 57]) && startAfter === 8 && lane === 'Beat'
    && /your beat/i.test(title) && !/not in your track/i.test(note) && /in your track/i.test(note) && /^in your track$/i.test(badge.trim());
  return res; }
// vl3. A section one bar long reads "BAR 1" in the Shape panel, not "BARS 1 – 1" (the finished example's intro).
export async function vl3OneBar() {
  await settle(300); S().openWelcome(); await settle(300); const d = document.querySelector('#welcome [data-w="demo"]'); if (!d) return { pass: false, why: 'no demo door' };
  d.click(); await mtWait(() => /Aura Demo/.test(document.body.textContent), 8000); await settle(1500);
  const metas = [...document.querySelectorAll('*')].filter(e => e.children.length === 0 && /·\s*BARS?\s/.test(e.textContent)).map(e => e.textContent.trim());
  return { pass: metas.length > 0 && metas.every(t => !/BARS (\d+) – \1(?!\d)/.test(t)) && metas.some(t => /BAR 1$/.test(t) || /BARS \d+ – \d+/.test(t)), metas: metas.slice(0, 4) }; }
// vl4. The beat sheet's main action looks like one (filled, as Record a sound is; Not now stays quiet), and while a beat is
// being made Not now and ✕ are disabled (they did nothing then), until the song is made and the sheet closes.
export async function vl4SheetActions() {
  await settle(300); S().openWelcome(); await settle(300); document.querySelector('#welcome [data-w="trapbeat"]').click(); await settle(400);
  const bg = id => getComputedStyle($(id)).backgroundImage, goBg = bg('bsGo'), noBg = bg('bsCancel'), crBg = bg('crGo');
  $('bsGo').click(); await settle(120);
  const busy = { cancel: $('bsCancel').disabled, close: $('bsClose').disabled, go: $('bsGo').disabled };
  const done = await mtWait(() => !$('beatSheet').classList.contains('on') && S().hasSample(), 90000);
  const after = { cancel: $('bsCancel').disabled, close: $('bsClose').disabled };
  return { pass: /gradient/.test(goBg) && !/gradient/.test(noBg) && /gradient/.test(crBg) && busy.cancel && busy.close && busy.go && done && !after.cancel && !after.close,
    goFilled: /gradient/.test(goBg), cancelFilled: /gradient/.test(noBg), createFilled: /gradient/.test(crBg), busy, done, after }; }
// vl5. On a phone the first-visit tour's cards never cover Play, Record, Export or Ask (the transport above the tabs): every
// step's card sits clear of it (rc.17 put the card over the bar, "Pla" showing under its corner).
export async function vl5TourClear() {
  await settle(800); const rows = []; const tr = $('phoneTransport'); if (!tr) return { pass: false, why: 'no phone transport' };
  for (let k = 0; k < 8; k++) { const card = $('auraTour'); if (!card || card.hidden) break; await settle(250);
    const a = card.getBoundingClientRect(), b = tr.getBoundingClientRect(), overlap = !(a.bottom <= b.top || a.top >= b.bottom || a.right <= b.left || a.left >= b.right);
    rows.push({ step: ($('auraTourCount') || {}).textContent, cardBottom: Math.round(a.bottom), barTop: Math.round(b.top), overlap });
    const nx = $('auraTourNext'); if (!nx) break; nx.click(); await settle(300); }
  return { pass: rows.length >= 3 && rows.every(r => !r.overlap), rows }; }
// vl6. On a phone the piano roll's first hint ("Tap anywhere to add a note…") is whole on screen (rc.17 centred it on the
// roll's full width, wider than the screen, so it ran off the right edge).
export async function vl6PianoHint() {
  await settle(300); const t = document.querySelector('#phoneTabs [data-p="mix"]'); if (t) t.click(); await settle(250);
  const e = document.querySelector('#studioETabs .etab[data-ed="piano"]'); if (e) e.click(); await settle(500);
  const h = $('prEmpty'); if (!h || h.hidden) return { pass: false, why: 'no hint shown', hidden: h && h.hidden };
  const r = h.getBoundingClientRect();
  let clipR = innerWidth, clipL = 0, a = h.parentElement; while (a && a !== document.body) { const cs = getComputedStyle(a); if (/(auto|scroll|hidden)/.test(cs.overflowX)) { const q = a.getBoundingClientRect(); clipR = Math.min(clipR, q.right); clipL = Math.max(clipL, q.left); } a = a.parentElement; }
  return { pass: r.left >= clipL - 0.5 && r.right <= clipR + 0.5 && r.width > 100, left: Math.round(r.left), right: Math.round(r.right), clipL: Math.round(clipL), clipR: Math.round(clipR), vw: innerWidth }; }
// mt11. The beat renderer never changes its graph while a render runs. WebKit's offline renderer crashed twice on
// 2026-12-07 (both reports: thread "offline renderer", __cxa_pure_virtual in AudioSummingJunction::updateRenderingState,
// from handleDirtyAudioSummingJunctions): the race is between the renderer and connections made from JavaScript while it
// runs, and the generator made them every 4 s (it paused the render and wired in the next notes). Here every
// OfflineAudioContext the generator makes is watched: no suspend() is asked for, and no connect() reaches a context whose
// render has started.
export async function mt11NoMidRenderWiring() {
  if (!G() || !G().render) return { pass: false, why: 'no render' };
  const OAC = window.OfflineAudioContext, NP = AudioNode.prototype, conn = NP.connect, sus = OAC.prototype.suspend, sr = OAC.prototype.startRendering;
  const started = new WeakSet(); let suspends = 0, lateConnects = 0, renders = 0;
  OAC.prototype.suspend = function () { suspends++; return sus.apply(this, arguments); };
  OAC.prototype.startRendering = function () { started.add(this); renders++; return sr.apply(this, arguments); };
  NP.connect = function () { if (this.context && started.has(this.context)) lateConnects++; return conn.apply(this, arguments); };
  let ok = false; try { const s = G().score(MT_OPTS); const b = await G().render(s, { rate: 48000 }); ok = b && b.length === Math.round(s.lengthSec * 48000) + 96000; }
  finally { OAC.prototype.suspend = sus; OAC.prototype.startRendering = sr; NP.connect = conn; }
  return { pass: ok && suspends === 0 && lateConnects === 0 && renders >= 1, suspends, lateConnects, renders, rendered: ok }; }
// mt12. Rendered in pieces, the beat is the beat rendered whole: the hats and the 808 (the parts a piece's edge can touch:
// many short notes, a saturator) match a one-context render to -60 dBFS. Found 2026-12-07: a note moved into a piece is
// placed a floating-point hair earlier against its first gain instruction, and a gain sits at full until its first
// instruction, so one raw sample sounded (a spike at 82.5 s); the render, scaled to its loudest sample, came out 3.3 dB down.
export async function mt12PiecesWhole() {
  if (!G() || !G().render) return { pass: false, why: 'no render' };
  const s = G().score(MT_OPTS), rows = {};
  for (const part of ['hat', 'bass']) { const whole = await G().render(s, { rate: 48000, only: part, pieceBars: 64 }), pieces = await G().render(s, { rate: 48000, only: part });
    const d = mtMaxDiff(whole, pieces); rows[part] = d ? +mtDb(d).toFixed(1) : null; }
  return { pass: Object.values(rows).every(v => v === null || v <= -60), maxDiffDb: rows }; }
// vl7. A vocal track's recording settings are reachable in the studio and on the phone: with Lead selected, Check my
// timing, Sync and Hear my voice are on screen (in the Selected track card); with Drums selected they are not. They lived
// only in the classic vocal room (481-767 px), which the studio and the phone never show: rc.18's Check my timing could
// not be reached there (found on the real-device pass, 2026-12-07).
export async function vl7RecSettings() {
  await settle(300); const phone = innerWidth < 481, tab = p => { const t = document.querySelector('#phoneTabs [data-p="' + p + '"]'); if (t) t.click(); };
  const pick = async id => { if (phone) tab('arrange'); await settle(250); const nm = document.querySelector('.sa-lane[data-lane="' + id + '"] .nm'); if (nm) nm.click(); await settle(350); if (phone) tab('aura'); await settle(350); };
  const seen = id => { const e = $(id); if (!e) return false; e.scrollIntoView({ block: 'center' }); return shown(e); };
  await pick('voice'); const lead = { timing: seen('timingCheck'), sync: seen('sync'), monitor: seen('monitor') };
  await pick('drums'); const drums = { timing: seen('timingCheck'), sync: seen('sync') };
  return { pass: lead.timing && lead.sync && lead.monitor && !drums.timing && !drums.sync, phone, lead, drums }; }
// mt13. Save everything carries a made beat: the very file Aura plays, under its own name (the tempo in it), so the folder
// goes into FL Studio whole. An imported beat stays out, as before (the singer has it). Found on the real-device pass
// (2026-12-09): Save everything said "The imported reference is not among them" of a beat Aura had made.
export async function mt13SaveEverythingBeat() {
  await settle(300); if (!await mtMake({ feel: 'dreamy', bpm: 130, key: 5 })) return { pass: false, why: 'the beat was not made' };
  const f = S().beatFile(), cap = await S().completeExportCapture(), names = Object.keys(cap.files || {});
  const hit = names.find(n => n.endsWith(f.name)); let same = false;
  if (hit) { const a = new Uint8Array(await cap.files[hit].arrayBuffer()), b = new Uint8Array(await f.arrayBuffer()); same = a.length === b.length; for (let i = 0; same && i < a.length; i++) if (a[i] !== b[i]) same = false; }
  const readme = names.find(n => /readme/i.test(n)), text = readme ? await cap.files[readme].text() : '';
  return { pass: !!hit && same && text.includes(f.name), file: hit || null, same, readmeNamesIt: text.includes(f.name), files: names.length }; }

// rc.18 mt14 (found on the iPhone, 2026-12-09): Safari on iOS asks about each download and lost 10 of 11 files. Where a
// browser asks per file, Save everything is one stored .zip: a folder named for the project holding the very files the Mac
// gets, under the same names. Read with this file's own zip reader and CRC-32, never Aura's, against the loose files of the
// same run. Catches: loose files still sent, a file dropped, renamed, compressed or altered, a header that lies.
const mtCrcTable = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const mtCrc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = mtCrcTable[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
export async function mt14SaveEverythingOneZip() {
  await settle(300); if (!await mtMake({ feel: 'dreamy', bpm: 130, key: 5 })) return { pass: false, why: 'the beat was not made' };
  const cap = await S().completeExportCapture({ bundle: true }), b = cap.bundle;
  if (!b || !(b.blob instanceof Blob) || !/\.zip$/.test(b.name || '')) return { pass: false, why: 'no single .zip came out of Save everything', got: b ? b.name : null, loose: Object.keys(cap.files || {}).length };
  const X = b.name.slice(0, -4), z = b.blob, u16 = (d, o) => d.getUint16(o, true), u32 = (d, o) => d.getUint32(o, true);
  const tail = new DataView(await z.slice(Math.max(0, z.size - 65557)).arrayBuffer()); let e = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) if (u32(tail, i) === 0x06054b50) { e = i; break; }
  if (e < 0) return { pass: false, why: 'no end-of-central-directory record', zip: b.name, size: z.size };
  const count = u16(tail, e + 10), cdSize = u32(tail, e + 12), cdOff = u32(tail, e + 16);
  const cd = new DataView(await z.slice(cdOff, cdOff + cdSize).arrayBuffer()), dec = new TextDecoder(), entries = [];
  for (let p = 0, k = 0; k < count; k++) { if (p + 46 > cd.byteLength || u32(cd, p) !== 0x02014b50) return { pass: false, why: 'bad central entry ' + k };
    const n = u16(cd, p + 28), x = u16(cd, p + 30), c = u16(cd, p + 32);
    entries.push({ method: u16(cd, p + 10), crc: u32(cd, p + 16), csize: u32(cd, p + 20), size: u32(cd, p + 24), off: u32(cd, p + 42), name: dec.decode(new Uint8Array(cd.buffer, p + 46, n)) });
    p += 46 + n + x + c; }
  const pre = X + '/' + X + '--', want = Object.keys(cap.files || {}).map(k => pre + k).sort(), got = entries.map(t => t.name).sort(), bad = [];
  if (JSON.stringify(want) !== JSON.stringify(got)) bad.push({ names: { want, got } });
  for (const t of entries) {
    const lh = new DataView(await z.slice(t.off, t.off + 30).arrayBuffer());
    if (u32(lh, 0) !== 0x04034b50 || u16(lh, 8) !== t.method) { bad.push({ name: t.name, why: 'local header missing or disagrees' }); continue; }
    const start = t.off + 30 + u16(lh, 26) + u16(lh, 28), data = new Uint8Array(await z.slice(start, start + t.csize).arrayBuffer());
    const src = cap.files[t.name.slice(pre.length)], ref = src ? new Uint8Array(await src.arrayBuffer()) : null;
    let same = !!ref && ref.length === data.length && t.size === data.length; for (let i = 0; same && i < data.length; i++) if (data[i] !== ref[i]) same = false;
    const crcOk = mtCrc32(data) === t.crc; if (t.method !== 0 || !same || !crcOk) bad.push({ name: t.name, method: t.method, same, crcOk }); }
  const beat = S().beatFile(), hasBeat = !!beat && got.includes(pre + beat.name);
  return { pass: bad.length === 0 && hasBeat && entries.length > 3, zip: b.name, bytes: z.size, entries: entries.length, hasBeat, bad: bad.slice(0, 5) }; }

// rc.18 mt15: which browsers get the one .zip. Hand-written answers for real identities: every iPhone and iPad browser
// (all WebKit, all asking per download; an iPad in desktop mode says Macintosh but has touch) gets it; a Mac, which has no
// touch, and Android keep the loose files the Chrome sound test proved. Catches: the phone missed, or a desktop zipped.
export async function mt15WhoGetsTheZip() {
  if (typeof S().perFilePrompts !== 'function') return { pass: false, why: 'perFilePrompts is missing' };
  const SAFARI_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
  const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';
  const IPAD_OLD = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
  const MAC_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15';
  const MAC_CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Safari/537.36';
  const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/153.0.0.0 Mobile Safari/537.36';
  const table = [
    ['iPhone Safari', SAFARI_IOS, 'iPhone', 5, true], ['iPhone Chrome', CHROME_IOS, 'iPhone', 5, true],
    ['iPad, desktop mode', MAC_SAFARI, 'MacIntel', 5, true], ['iPad, older', IPAD_OLD, 'iPad', 5, true],
    ['Mac Safari', MAC_SAFARI, 'MacIntel', 0, false], ['Mac Chrome', MAC_CHROME, 'MacIntel', 0, false],
    ['Android Chrome', ANDROID, 'Linux armv8l', 5, false], ['nothing known', '', '', 0, false],
  ];
  const wrong = table.filter(([, ua, pf, tp, want]) => S().perFilePrompts(ua, pf, tp) !== want).map(r => r[0]);
  return { pass: wrong.length === 0, wrong }; }

// rc.18 mt16: the Save everything button itself, as a phone and as a Mac. It watches which links with a download name are
// actually clicked (nothing is stubbed: those clicks are the downloads). As an iPhone: exactly one, a .zip. As the Mac the
// Chrome sound test used: the loose files, no .zip. Catches: the switch not wired to the button, or wired the wrong way.
async function mtSaveEverythingClicks(opt) {
  if (!await mtMake({ feel: 'dreamy', bpm: 130, key: 5 })) return { why: 'the beat was not made' };
  if (opt && opt.take) { S().voxSelect('vocals'); await S().recordFromBlob(hWavBlob(hBurstTake(6, [1.0, 3.0], 41)), 0); await settle(300); }
  const ex = document.getElementById('exportAll'); if (!ex) return { why: 'no Save everything button' };
  const names = [], hrefs = [], spy = e => { const a = e.target; if (a && a.tagName === 'A' && a.hasAttribute('download')) { names.push(a.download); hrefs.push(a.href); } };
  document.addEventListener('click', spy, true);
  try { const was = ex.textContent; ex.click(); const t0 = performance.now();
    while (performance.now() - t0 < 90000) { await settle(250); if (!ex.disabled && ex.textContent === was && names.length) break; }
    await settle(500); } finally { document.removeEventListener('click', spy, true); }
  const t = document.getElementById('toast'); return { names, hrefs, toast: t ? t.textContent : '' }; }
export async function mt16SaveButtonPhoneZip() {
  await settle(300); const r = await mtSaveEverythingClicks(); if (r.why) return { pass: false, why: r.why };
  const zips = r.names.filter(n => /\.zip$/.test(n));
  return { pass: r.names.length === 1 && zips.length === 1, downloads: r.names.length, names: r.names.slice(0, 4), ua: navigator.userAgent.slice(0, 60) }; }
export async function mt16SaveButtonMacLoose() {
  await settle(300); const r = await mtSaveEverythingClicks(); if (r.why) return { pass: false, why: r.why };
  const zips = r.names.filter(n => /\.zip$/.test(n)), master = r.names.some(n => /--master\.wav$/.test(n)), beat = S().beatFile();
  const hasBeat = !!beat && r.names.some(n => n.endsWith('--' + beat.name));
  return { pass: zips.length === 0 && master && hasBeat && r.names.length >= 4, downloads: r.names.length, zips: zips.length, master, hasBeat, platform: navigator.platform, touch: navigator.maxTouchPoints }; }

// rc.18 mt17: what Save everything says is what happened. On the iPhone it named 11 files and dry vocals; it had handed
// over one .zip and no vocal had been sung. Catches: the phone told of loose files, or of dry vocals that were never made.
export async function mt17PhoneSaysZip() {
  await settle(300); const r = await mtSaveEverythingClicks(); if (r.why) return { pass: false, why: r.why };
  return { pass: /\.zip/.test(r.toast) && !/dry/i.test(r.toast), toast: r.toast }; }
export async function mt17MacNoDryClaim() {
  await settle(300); const r = await mtSaveEverythingClicks(); if (r.why) return { pass: false, why: r.why };
  const dry = r.names.filter(n => /--dry-/.test(n));
  return { pass: dry.length === 0 && !/dry/i.test(r.toast) && /beat/i.test(r.toast), dryFiles: dry.length, toast: r.toast }; }
export async function mt17MacDryWhenSung() {
  await settle(300); const r = await mtSaveEverythingClicks({ take: true }); if (r.why) return { pass: false, why: r.why };
  const dry = r.names.filter(n => /--dry-lead-vocal\.wav$/.test(n));
  return { pass: dry.length === 1 && /dry vocals at bar 1/i.test(r.toast), dryFiles: dry.length, toast: r.toast }; }

// rc.18 mt18: Safari on the iPhone shows its question first and fetches the file only when Download is tapped. The .zip
// handed over must still be there 5 s later (a person reading the prompt). Catches: the file let go before the tap.
export async function mt18ZipOutlivesThePrompt() {
  await settle(300); const r = await mtSaveEverythingClicks(); if (r.why) return { pass: false, why: r.why };
  const i = r.names.findIndex(n => /\.zip$/.test(n)); if (i < 0) return { pass: false, why: 'no .zip was handed over', names: r.names };
  await settle(5000); let bytes = 0, err = null;
  try { bytes = (await (await fetch(r.hrefs[i])).blob()).size; } catch (e) { err = String(e && e.message || e); }
  return { pass: !err && bytes > 1e6, bytes, err }; }
// vl8 (rc.18, Dec 13): Song tools' Architect and Transitions open what they name. In Studio both switched the editor to
// Perform and then aimed at cards that Perform never showed (the Song view holds them, hidden in Studio): a toast and a tab
// change, so the dead-control sweep counted them as working while a person saw no Architect and no Transitions at all.
// Here the named card's title must be on screen and not covered, and Architect must leave focus on its first action.
export async function vl8SongToolLands(tool) {
  await demoInPanel(); const b = $('dr' + tool); if (!b) return { pass: false, why: 'no #dr' + tool };
  b.click(); await settle(700);
  const card = $(tool === 'Architect' ? 'archCard' : 'transCard'), title = $(tool === 'Architect' ? 'archTitle' : 'transTitle');
  const r = title && title.getBoundingClientRect(); const seen = !!r && r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
  const hit = seen && document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2), uncovered = !!hit && (hit === title || title.contains(hit));
  const focusIn = tool !== 'Architect' || (!!$('archActs') && $('archActs').contains(document.activeElement) && document.activeElement !== $('archActs'));
  return { pass: seen && uncovered && focusIn, W: innerWidth, titleRect: r && [r.left, r.top, r.right, r.bottom].map(Math.round), seen, uncovered, focusIn,
    host: card && card.parentElement && (card.parentElement.id || card.parentElement.className), active: document.activeElement && (document.activeElement.id || document.activeElement.textContent.trim().slice(0, 30)) };
}

// rc.18, Dec 13: and what it opens is not under the panel that opened it. Below 1400 px the Shape panel is a drawer over the
// page; Architect left it open over the card, so "Make it shorter" was cut in half by the drawer's edge. Every action of the
// card that is on screen must be the thing on top at its own centre.
export async function vl9SongToolClear(tool) {
  await demoInPanel(); const b = $('dr' + tool); if (!b) return { pass: false, why: 'no #dr' + tool };
  b.click(); await settle(700);
  const row = tool === 'Architect' ? [...document.querySelectorAll('#archActs button')] : [$('transSuggest'), ...document.querySelectorAll('#transBar button')].filter(Boolean);
  const onScreen = row.filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; });
  const covered = onScreen.filter(e => { const r = e.getBoundingClientRect(), x = Math.min(Math.max((r.left + r.right) / 2, 1), innerWidth - 1), h = document.elementFromPoint(x, (r.top + r.bottom) / 2);
    return !(h && (h === e || e.contains(h))) || r.right > innerWidth || r.left < 0; })
    .map(e => { const r = e.getBoundingClientRect(), h = document.elementFromPoint(Math.min((r.left + r.right) / 2, innerWidth - 1), (r.top + r.bottom) / 2);
      return e.textContent.trim().slice(0, 24) + ' under ' + (h ? (h.closest('[id]') || h).id || h.tagName : 'nothing'); });
  return { pass: onScreen.length > 0 && !covered.length, W: innerWidth, checked: onScreen.length, of: row.length, covered };
}
// vl8. "Start with a feeling", the Welcome's first door, lands on the vibe tiles, on screen, with the Welcome closed: in
// the studio and on the phone dashboard. Found on the real iPhone 14 Pro, 2026-12-17: on the phone it closed the
// Welcome, switched to Guided and opened the desktop vibe drawer, which the phone shows only under its Sounds tab, so
// the singer saw nothing change but the Selected track controls going grey. vl1 never listed this door.
export async function vl8FeelingLands() {
  await settle(300); S().openWelcome(); await settle(350);
  const door = document.querySelector('#welcome [data-w="vibe"]'); if (!door) return { pass: false, why: 'no Start with a feeling door' };
  door.click(); await settle(800);
  const tiles = [...document.querySelectorAll('#vgrid .vtile')], seen = tiles.filter(shown).length;
  const res = { W: innerWidth, tiles: tiles.length, seen, welcomeClosed: !welcomeOpen(), ptab: document.body.dataset.ptab || null,
    guided: document.body.classList.contains('guided'), gmode: document.body.classList.contains('gmode'), phone: document.body.classList.contains('phonedash') };
  const box = el => { if (!el) return null; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height), cs.display, cs.visibility]; };
  res.browser = box($('browser')); res.vgrid = box($('vgrid')); res.tile0 = box(tiles[0]); res.H = innerHeight;
  res.browserOpen = !!$('browser') && $('browser').classList.contains('open');
  // On the phone Guided has no rail to show; switching to it only makes the track and lane controls inert (gmode).
  res.pass = res.tiles > 0 && seen > 0 && res.welcomeClosed && !(res.phone && res.gmode);
  return res; }
