// Aura dashboard sub-project E checks (the mixer). TEST-ONLY; the app never loads this file.
// Driven by qa/run.cjs in Chromium and WebKit, each job on a FRESH load. Every check returns
// {pass, ...evidence}; the evidence is what decided it.
import { settle, skipWelcome } from './dashboard-a.qa.js';
const $ = id => document.getElementById(id);
const S = () => window.__auraSuite;
const M = () => window.__auraMix || {};
const snap = () => JSON.parse(S().snapshot());
const G = { kick: 0, snare: 1, hats: 2, bass: 3, chords: 4, melody: 5, vocals: 6, sample: 7 };
const R = { vol: 0, pan: 1, mute: 2, solo: 3, lo: 4, mid: 5, hi: 6, rev: 7, dly: 8 };
const MINUS = '−';
const txt = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
const near = (a, b, tol) => Math.abs(a - b) <= tol;
// The visible control for group g and key k (a strip control, or the detail row's for the selected channel).
// In the compact mixer a channel's pan, EQ and sends live in the detail row, so when that control is not
// on screen the channel is selected first (what clicking its strip does) and the visible one is used.
export function ctl(g, k) {
  const vis = () => [...document.querySelectorAll(`.ctl[data-g="${g}"][data-k="${k}"]`)].find(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
  let c = vis();
  if (!c && M().selectChannel && g[0] !== '_') { M().selectChannel(g); c = vis(); }
  return c || document.querySelector(`.ctl[data-g="${g}"][data-k="${k}"]`);
}
const valText = c => (c && c.__ctl && c.__ctl.valEl) ? txt(c.__ctl.valEl) : '';
const setCtl = async (c, v) => { c.__ctl.set(v, true); await settle(120); };
const pe = (type, x, y, o = {}) => new PointerEvent(type, Object.assign({ bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 21, isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 }, o));
const center = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
async function openMixer() { await skipWelcome(); await settle(300); const t = document.querySelector('#studioETabs .etab[data-ed="mix"]'); if (t && !t.classList.contains('on')) { t.click(); await settle(300); } }
const fmt = db => M().fmtDb ? M().fmtDb(db) : null;

// ---------------------------------------------------------------------------------------------
// E1: levels read in dB, from the value the audio actually uses.
export async function e1DbLabels() {
  await openMixer();
  const c = ctl('vocals', 'vol'); if (!c || !c.__ctl) return { pass: false, why: 'no dB fader control for Vocals' };
  const want = [[0, `${MINUS}∞ dB`], [50, `${MINUS}6.0 dB`], [100, '0.0 dB'], [140, '+2.9 dB'], [M().VOL_MAX, '+6.0 dB']];
  const got = [];
  for (const [v, w] of want) { await setCtl(c, v); got.push({ vol: v, label: valText(c), aria: c.getAttribute('aria-valuetext'), want: w }); }
  const volOk = got.every(g => g.label === g.want && g.aria === g.want);
  // EQ and sends: the label must equal the gain the live graph is actually using.
  M().ensureAudio();
  const lo = ctl('chords', 'lo'), rev = ctl('chords', 'rev'), dly = ctl('chords', 'dly');
  if (!lo || !rev || !dly) return { pass: false, why: 'no EQ/send controls', got };
  await setCtl(lo, 3.5); await setCtl(rev, 50); await setCtl(dly, 25); await settle(250);
  const n = M().node('chords');
  const eq = { label: valText(lo), want: '+3.5 dB', node: n.lo };
  const rs = { label: valText(rev), want: fmt(20 * Math.log10(n.rs)), node: n.rs };
  const ds = { label: valText(dly), want: fmt(20 * Math.log10(n.ds)), node: n.ds };
  await setCtl(dly, 0); const ds0 = { label: valText(dly), want: `${MINUS}∞ dB` };
  const sendsOk = eq.label === eq.want && near(n.lo, 3.5, 1e-6) && rs.label === rs.want && ds.label === ds.want && ds0.label === ds0.want;
  return { pass: volOk && sendsOk, volume: got, eq, reverbSend: rs, delaySend: ds, delayAtZero: ds0 };
}

// E1: the fader law. 0 dB sits at 78 % of travel, +6 at the top, -inf at the bottom, and the two
// directions agree everywhere in between.
export async function e1Law() {
  const m = M(); if (!m.faderPos) return { pass: false, why: 'no fader law exposed' };
  const pts = [-70, -55, -40, -30, -20, -10, -3, 0, 2.9, 6];
  const trip = pts.map(db => ({ db, pos: +m.faderPos(db).toFixed(4), back: +m.faderDb(m.faderPos(db)).toFixed(4) }));
  const ok = trip.every(t => near(t.back, t.db, 1e-6)) && near(m.faderPos(0), 0.78, 1e-9) && near(m.faderPos(6), 1, 1e-9)
    && m.faderPos(-Infinity) === 0 && m.faderDb(0) === -Infinity && near(m.volToDb(50), -6.0206, 1e-3) && near(m.dbToVol(-6), 50.1187, 1e-3)
    && trip.every((t, i) => i === 0 || t.pos > trip[i - 1].pos);
  return { pass: ok, trip, zeroAt: m.faderPos(0) };
}

// E1: click the value, type an exact number.
export async function e1TypeIn() {
  await openMixer();
  const c = ctl('vocals', 'vol'); if (!c || !c.__ctl) return { pass: false, why: 'no control' };
  const type = async (s, key = 'Enter') => { c.__ctl.valEl.click(); await settle(80);
    const inp = c.parentElement.querySelector('input.ctl-edit') || document.querySelector('input.ctl-edit'); if (!inp) return null;
    inp.value = s; inp.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); await settle(150); return snap().mx[G.vocals][R.vol]; };
  const r = {};
  r.minus35 = await type('-3.5'); r.label35 = valText(c);
  r.inf = await type(`${MINUS}∞`); r.labelInf = valText(c);
  r.over = await type('+9 dB'); r.labelOver = valText(c);
  r.zero = await type('0'); r.labelZero = valText(c);
  r.junk = await type('loud'); r.escape = await type('-20', 'Escape');
  const pass = r.minus35 === 66.83 && r.label35 === `${MINUS}3.5 dB` && r.inf === 0 && r.labelInf === `${MINUS}∞ dB`
    && r.over === M().VOL_MAX && r.labelOver === '+6.0 dB' && r.zero === 100 && r.labelZero === '0.0 dB' && r.junk === 100 && r.escape === 100;
  return { pass, ...r };
}

// E1: double-click resets to the default; the reset is one undo entry.
export async function e1Reset() {
  await openMixer();
  const c = ctl('bass', 'vol'); if (!c || !c.__ctl) return { pass: false, why: 'no control' };
  await setCtl(c, 40); const d0 = S().undoDepth();
  c.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); await settle(200);
  const v = snap().mx[G.bass][R.vol];
  return { pass: v === 100 && valText(c) === '0.0 dB' && S().undoDepth() - d0 === 1, vol: v, label: valText(c), undoEntries: S().undoDepth() - d0 };
}

// E1: drag is relative (no jump on press), and Shift makes it ten times finer.
export async function e1Fine() {
  await openMixer();
  const c = ctl('melody', 'vol'); if (!c || !c.__ctl) return { pass: false, why: 'no control' };
  // 15 % of the track's own length, so the coarse drag cannot hit the top on a short fader.
  const len = (c.querySelector('.ctl-track') || c).getBoundingClientRect().height, dist = -Math.round(len * 0.15);
  const drag = async (dy, shift) => { dy = dist; await setCtl(c, 100); const th = c.querySelector('.ctl-thumb') || c; const [x, y] = center(th);
    th.dispatchEvent(pe('pointerdown', x, y, { shiftKey: shift })); await settle(20);
    const pressed = M().mixOf('melody').vol;
    window.dispatchEvent(pe('pointermove', x, y + dy, { shiftKey: shift })); window.dispatchEvent(pe('pointerup', x, y + dy, { shiftKey: shift })); await settle(150);
    return { pressed, after: M().mixOf('melody').vol }; };
  const coarse = await drag(-20, false), fine = await drag(-20, true);
  const pc = M().faderPos(M().volToDb(coarse.after)) - 0.78, pf = M().faderPos(M().volToDb(fine.after)) - 0.78;
  return { pass: coarse.pressed === 100 && fine.pressed === 100 && pc > 0 && pf > 0 && near(pc / pf, 10, 0.6), coarse, fine, posMovedCoarse: +pc.toFixed(4), posMovedFine: +pf.toFixed(4) };
}

// E1: the mouse wheel moves 0.5 dB a notch (0.1 dB with Shift); a burst of notches is one undo entry.
export async function e1Wheel() {
  await openMixer();
  const c = ctl('chords', 'vol'); if (!c || !c.__ctl) return { pass: false, why: 'no control' };
  await setCtl(c, 100); await settle(600); const d0 = S().undoDepth();
  const wheel = (dy, shift) => c.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, shiftKey: shift, bubbles: true, cancelable: true }));
  wheel(-100); wheel(-100); wheel(-100); await settle(60);
  const three = M().volToDb(M().mixOf('chords').vol);
  wheel(100, true); await settle(900);
  const fineStep = M().volToDb(M().mixOf('chords').vol);
  const entries = S().undoDepth() - d0;
  return { pass: near(three, 1.5, 0.02) && near(fineStep, 1.4, 0.02) && entries === 1, afterThreeNotchesDb: +three.toFixed(3), afterFineNotchDownDb: +fineStep.toFixed(3), undoEntries: entries };
}

// E1: every mixer move undoes and redoes, and so does the SOUND: after Undo the live audio node is
// back where the value is, not only the number on screen.
export async function e1Undo() {
  await openMixer(); M().ensureAudio(); await settle(400);
  const undo = async () => { $('undoX').click(); await settle(400); }, redo = async () => { $('redoX').click(); await settle(400); };
  const node = (id, k) => { const n = M().node(id); return n ? n[k] : NaN; };
  const cases = [
    ['Vocals level', 'vocals', 'vol', 50, () => node('vocals', 'gain'), v => v / 100 * Math.SQRT2],
    ['Chords pan', 'chords', 'pan', -60, () => node('chords', 'pan'), v => v / 100],
    ['Bass low EQ', 'bass', 'lo', 4.5, () => node('bass', 'lo'), v => v],
    ['Melody reverb send', 'melody', 'rev', 40, () => node('melody', 'rs'), v => M().sendGainFor('melody', 'rev', v)],
    ['Snare delay send', 'snare', 'dly', 30, () => node('snare', 'ds'), v => M().sendGainFor('snare', 'dly', v)],
    ['Master level', '__master', 'vol', 120, () => M().masterGain(), v => v / 100],
  ];
  const out = [];
  for (const [name, g, k, v1, live, want] of cases) {
    const c = ctl(g, k); if (!c || !c.__ctl) { out.push({ name, pass: false, why: 'no control' }); continue; }
    const v0 = c.__ctl.get(), d0 = S().undoDepth();
    await setCtl(c, v1); await settle(300);
    const r = { name, v0, v1, entries: S().undoDepth() - d0, liveAfterMove: +live().toFixed(4) };
    await undo(); r.afterUndo = c.__ctl.get(); r.liveAfterUndo = +live().toFixed(4);
    await redo(); r.afterRedo = c.__ctl.get(); r.liveAfterRedo = +live().toFixed(4);
    r.pass = r.entries === 1 && near(r.liveAfterMove, want(v1), 1e-3) && r.afterUndo === v0 && near(r.liveAfterUndo, want(v0), 1e-3)
      && r.afterRedo === v1 && near(r.liveAfterRedo, want(v1), 1e-3);
    out.push(r);
  }
  // Mute, then an exclusive solo: each one entry; undo brings every channel's live gain back.
  const gains = () => Object.keys(G).map(id => +node(id, 'gain').toFixed(4));
  const g0 = gains(), mb = document.querySelector('.strip[data-g="kick"] .mb'), sb = document.querySelector('.strip[data-g="bass"] .sb');
  const d1 = S().undoDepth(); mb.click(); await settle(300); const gMute = gains(), eMute = S().undoDepth() - d1;
  sb.dispatchEvent(new MouseEvent('click', { bubbles: true, altKey: true })); await settle(300); const gSolo = gains(), soloed = Object.keys(G).filter(id => M().mixOf(id).solo);
  await undo(); const gUndoSolo = gains(); await undo(); const gUndoMute = gains(); await redo(); await redo(); const gRedo = gains();
  const ms = { muteEntries: eMute, kickMutedLive: gMute[0] === 0, soloed, onlyBassAudible: gSolo.every((v, i) => i === G.bass ? v > 0 : v === 0),
    undoSoloRestores: JSON.stringify(gUndoSolo) === JSON.stringify(gMute), undoMuteRestores: JSON.stringify(gUndoMute) === JSON.stringify(g0),
    redoBoth: JSON.stringify(gRedo) === JSON.stringify(gSolo) };
  ms.pass = eMute === 1 && ms.kickMutedLive && soloed.join() === 'bass' && ms.onlyBassAudible && ms.undoSoloRestores && ms.undoMuteRestores && ms.redoBoth;
  out.push(Object.assign({ name: 'Mute, exclusive solo' }, ms));
  // Mix effects: Echo time and Repeats are live nodes too.
  const fxSet = (id, v) => { const e = $(id); e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  const f0 = M().fxLive(); fxSet('fxDlyTime', 520); fxSet('fxDlyFb', 60); await settle(900);
  const f1 = M().fxLive(); await undo(); const fU = M().fxLive(); await redo(); const fR = M().fxLive();
  const fxr = { before: f0, moved: f1, afterUndo: fU, afterRedo: fR };
  fxr.pass = near(f1.delayTime, 0.52, 1e-3) && near(f1.feedback, 0.6, 1e-3) && near(fU.delayTime, f0.delayTime, 1e-3) && near(fU.feedback, f0.feedback, 1e-3)
    && near(fR.delayTime, 0.52, 1e-3) && near(fR.feedback, 0.6, 1e-3);
  out.push(Object.assign({ name: 'Echo time and Repeats' }, fxr));
  return { pass: out.every(r => r.pass), cases: out };
}

// E1: a project saved before E opens exactly as it did (integer levels stay integers; the snapshot is
// byte-identical on the old build and this one; the key is compared across builds by the runner).
export async function e1Saved() {
  await skipWelcome(); await settle(300);
  const f = S().buildFile('QA E saved', true), P = f.project;
  const mx = [[100, 0, 0, 0, 0, 0, 0, 0, 0], [140, -30, 0, 0, 3, -2, 1, 20, 0], [67, 60, 0, 0, 0, 0, 0, 0, 15], [120, 0, 0, 0, 5, 0, 0, 0, 0],
              [90, -80, 1, 0, 0, 4, -6, 55, 30], [100, 80, 0, 1, 0, 0, 0, 40, 0], [0, 0, 0, 0, 0, 0, 12, 0, 0], [100, 0, 1, 0, 0, 0, 0, 0, 0]];
  if (Array.isArray(P.mixer)) P.mixer = mx; else if (P.channels) P.channels = mx; else if (P.mx) P.mx = mx;
  const r = S().openFile(JSON.parse(JSON.stringify(f)), 'QA E saved.aura'); await settle(300);
  const s = S().snapshot(), got = JSON.parse(s).mx;
  const buf = new TextEncoder().encode(s), h = await crypto.subtle.digest('SHA-256', buf);
  const key = [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
  return { pass: !!(r && r.ok) && JSON.stringify(got) === JSON.stringify(mx), opened: r, mx: got, key, fileKeys: Object.keys(P).slice(0, 40) };
}

// ---------------------------------------------------------------------------------------------
// E3: the Drums group is a linked control over Kick, Snare and Hats (no new bus).
const DR = ['kick', 'snare', 'hats'];
const volCtlOf = id => document.querySelector(`.strip[data-g="${id}"] .ctl[data-k="vol"]`);
export async function e3Group() {
  await openMixer();
  const g = ctl('__drums', 'vol'), gs = document.querySelector('.strip.grp[data-g="__drums"]');
  if (!g || !g.__ctl || !gs) return { pass: false, why: 'no Drums group strip' };
  const shownG = gs.getBoundingClientRect().width > 0;
  const hiddenMembers = DR.every(id => volCtlOf(id).getBoundingClientRect().width === 0);
  [['kick', 100], ['snare', 50], ['hats', 25]].forEach(([id, v]) => volCtlOf(id).__ctl.set(v, true)); await settle(200);
  const vols = () => DR.map(id => M().mixOf(id).vol), dbs = () => vols().map(v => M().volToDb(v));
  const d0 = S().undoDepth();
  g.__ctl.set(M().dbToVol(-6), true); await settle(200);
  const minus6 = dbs(), want6 = [0, -6.0206, -12.0412].map(x => x - 6), entries = S().undoDepth() - d0;
  const ok6 = minus6.every((d, i) => near(d, want6[i], 0.05)) && entries === 1 && valText(g) === `${MINUS}6.0 dB`;
  g.__ctl.set(M().VOL_MAX, true); await settle(150); const top = vols();
  g.__ctl.set(400, true); await settle(150); const pushed = vols();
  const okTop = top[0] === M().VOL_MAX && near(top[1] / top[0], 0.5, 0.002) && near(top[2] / top[0], 0.25, 0.002) && JSON.stringify(pushed) === JSON.stringify(top);
  g.__ctl.set(0, true); await settle(150); const silent = vols();
  g.__ctl.set(100, true); await settle(150); const back = vols();
  const okBottom = silent.every(v => v === 0) && JSON.stringify(back) === JSON.stringify([100, 50, 25]);
  const mb = gs.querySelector('.mb'); mb.click(); await settle(150); const muted = DR.map(id => M().mixOf(id).mute);
  mb.click(); await settle(150); const unmuted = DR.map(id => M().mixOf(id).mute);
  const x = gs.querySelector('.grp-x'); x.click(); await settle(200);
  const shownAfter = DR.every(id => volCtlOf(id).getBoundingClientRect().width > 0);
  x.click(); await settle(200);
  const mxLen = snap().mx.length;
  return { pass: shownG && hiddenMembers && ok6 && okTop && okBottom && muted.every(Boolean) && unmuted.every(v => !v) && shownAfter && mxLen === 8,
    shownG, hiddenMembers, minus6: minus6.map(d => +d.toFixed(3)), undoEntries: entries, groupLabel: valText(g), top, pushedPastTop: pushed, silent, back, muted, unmuted, expandShowsThree: shownAfter, mxLen };
}

// E3: selecting the Drums lane selects the group; a strip selects its lane; the detail row follows.
export async function e3Select() {
  await openMixer();
  const laneHd = id => document.querySelector(`.sa-lane[data-lane="${id}"] .sa-lane-hd`);
  const onLane = () => (document.querySelector('.sa-lane.on') || {}).dataset?.lane;
  const gs = document.querySelector('.strip.grp[data-g="__drums"]'); if (!gs) return { pass: false, why: 'no group strip' };
  laneHd('drums').click(); await settle(200);
  // Lit: an outline, or (since S12, the picture's style) a border and a glow of at least 8 px.
  const lit = el => { const cs = getComputedStyle(el), blur = Math.max(0, ...[...cs.boxShadow.matchAll(/(-?\d+(?:\.\d+)?)px\s+(-?\d+(?:\.\d+)?)px\s+(\d+(?:\.\d+)?)px/g)].map(x => +x[3])); return cs.outlineStyle !== 'none' || blur >= 8; };
  const a = { lane: onLane(), groupSel: gs.getAttribute('data-dash-sel') === '1', groupLit: lit(gs), detail: M().detailChannel(), detailName: txt($('mixDetailName')) };
  document.querySelector('.strip[data-g="bass"]').click(); await settle(200);
  const b = { lane: onLane(), detail: M().detailChannel(), groupSel: gs.getAttribute('data-dash-sel') === '1' };
  gs.click(); await settle(200); const c = { lane: onLane(), detail: M().detailChannel() };
  gs.querySelector('.grp-x').click(); await settle(200);
  document.querySelector('.strip[data-g="snare"]').click(); await settle(200);
  const d = { lane: onLane(), detail: M().detailChannel(), detailName: txt($('mixDetailName')) };
  gs.querySelector('.grp-x').click(); await settle(150);
  return { pass: a.lane === 'drums' && a.groupSel && a.groupLit && a.detail === 'kick' && b.lane === 'bass' && b.detail === 'bass' && !b.groupSel
    && c.lane === 'drums' && d.lane === 'drums' && d.detail === 'snare' && /Snare/.test(d.detailName), drumsLane: a, bassStrip: b, groupStrip: c, snareStrip: d };
}

// E2 (basics): solo, and exclusive solo on Alt/Cmd-click. Each click one undo entry; the live gains agree.
export async function e2Solo() {
  await openMixer(); M().ensureAudio(); await settle(300);
  const sb = id => document.querySelector(`.strip[data-g="${id}"] .sb`);
  const soloed = () => Object.keys(G).filter(id => M().mixOf(id).solo).join(',');
  const audible = () => Object.keys(G).filter(id => (M().node(id) || {}).gain > 0).join(',');
  const click = async (el, alt) => { const d = S().undoDepth(); el.dispatchEvent(new MouseEvent('click', { bubbles: true, altKey: !!alt })); await settle(250); return S().undoDepth() - d; };
  const steps = [];
  steps.push({ act: 'S bass', entries: await click(sb('bass')), soloed: soloed(), audible: audible() });
  steps.push({ act: 'S vocals', entries: await click(sb('vocals')), soloed: soloed(), audible: audible() });
  steps.push({ act: 'Alt-S chords', entries: await click(sb('chords'), true), soloed: soloed(), audible: audible() });
  steps.push({ act: 'Alt-S chords again', entries: await click(sb('chords'), true), soloed: soloed(), audible: audible() });
  steps.push({ act: 'Alt-S Drums group', entries: await click(document.querySelector('.strip.grp .sb'), true), soloed: soloed(), audible: audible() });
  const want = ['bass', 'bass,vocals', 'chords', '', 'kick,snare,hats'];
  const pass = steps.every((s, i) => s.entries === 1 && s.soloed === want[i] && (want[i] === '' ? s.audible.split(',').length >= 7 : s.audible === want[i]));
  return { pass, steps };
}

// E4: the detail row is the selected channel's pan, EQ and sends; its edits are the channel's.
export async function e4Detail() {
  await openMixer(); M().ensureAudio(); await settle(300);
  const row = $('mixDetail'); if (!row || !row.getBoundingClientRect().height) return { pass: false, why: 'no detail row' };
  M().selectChannel('chords'); await settle(200);
  const lo = row.querySelector('.ctl[data-k="lo"]'), rev = row.querySelector('.ctl[data-k="rev"]');
  const r1 = { rowFor: row.dataset.g, loFor: lo && lo.dataset.g };
  lo.__ctl.set(-4.5, true); rev.__ctl.set(30, true); await settle(300);
  r1.mixLo = M().mixOf('chords').lo; r1.nodeLo = M().node('chords').lo; r1.mixRev = M().mixOf('chords').rev;
  r1.stripLo = valText(document.querySelector('.strip[data-g="chords"] .ctl[data-k="lo"]'));
  M().selectChannel('melody'); await settle(200);
  const r2 = { rowFor: row.dataset.g, loLabel: valText(lo), loFor: lo.dataset.g };
  const pass = r1.rowFor === 'chords' && r1.loFor === 'chords' && r1.mixLo === -4.5 && near(r1.nodeLo, -4.5, 1e-6) && r1.mixRev === 30 && r1.stripLo === `${MINUS}4.5 dB`
    && r2.rowFor === 'melody' && r2.loFor === 'melody' && r2.loLabel === '0.0 dB';
  return { pass, chords: r1, melody: r2 };
}

// E4: every channel and the Master fit with no scrolling, collapsed and expanded, and each control is
// the thing under its own centre (elementFromPoint). The arrangement gets the height back.
const ARR_BEFORE = { 1024: 60, 1280: 184, 1440: 246 };
export async function e4Fits() {
  await openMixer(); await settle(300);
  const host = $('studioEdHost'), strips = $('strips'), mx = $('mixer');
  const hitOk = el => { if (!el) return false; const r = el.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false;
    const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && (h === el || el.contains(h)); };
  const check = () => {
    const vis = [...mx.querySelectorAll('.strip')].filter(s => s.getBoundingClientRect().width > 0);
    const bad = [];
    vis.forEach(s => { const id = s.dataset.g;
      const parts = { thumb: s.querySelector('.fz .ctl .ctl-thumb'), value: s.querySelector(':scope > .ctl-val'), M: s.querySelector('.btns .mb'), S: s.querySelector('.btns .sb') };
      Object.entries(parts).forEach(([k, el]) => { if (id === '__master' && k === 'S') return; if (!hitOk(el)) bad.push(id + ':' + k); }); });
    [...$('mixDetail').querySelectorAll('.ctl .ctl-thumb, .ctl-val')].forEach(el => { if (!hitOk(el)) bad.push('detail:' + (el.dataset.k || el.parentElement.parentElement.dataset.k || 'thumb')); });
    return { strips: vis.map(s => s.dataset.g), bad, hostScroll: [host.scrollHeight, host.clientHeight], stripsScroll: [strips.scrollWidth, strips.clientWidth],
      noScroll: host.scrollHeight <= host.clientHeight + 1 && strips.scrollWidth <= strips.clientWidth + 1 };
  };
  const collapsed = check();
  document.querySelector('.strip.grp .grp-x').click(); await settle(250);
  const expanded = check();
  document.querySelector('.strip.grp .grp-x').click(); await settle(200);
  const arr = $('studioArr').getBoundingClientRect().height, before = ARR_BEFORE[innerWidth];
  const pass = collapsed.bad.length === 0 && expanded.bad.length === 0 && collapsed.noScroll && expanded.noScroll
    && collapsed.strips.includes('__master') && expanded.strips.length === collapsed.strips.length + 3 && (!before || arr > before);
  return { pass, W: innerWidth, collapsed, expanded, arrangementHeight: Math.round(arr), arrangementBefore: before };
}

// E4: the Master's M mutes the speakers only: not the project, not an undo entry.
export async function e4Listen() {
  await openMixer(); M().ensureAudio(); await settle(300);
  const lm = document.querySelector('.strip.master .btns .mb'); if (!lm) return { pass: false, why: 'no Master M' };
  const s0 = S().snapshot(), d0 = S().undoDepth();
  lm.click(); await settle(250); const on = { muted: M().listenMuted(), monitor: M().monitorGain(), pressed: lm.getAttribute('aria-pressed') };
  lm.click(); await settle(250); const off = { muted: M().listenMuted(), monitor: M().monitorGain() };
  return { pass: on.muted && near(on.monitor, 0, 1e-3) && on.pressed === 'true' && !off.muted && near(off.monitor, 1, 1e-3) && S().snapshot() === s0 && S().undoDepth() === d0,
    on, off, projectUnchanged: S().snapshot() === s0, undoEntries: S().undoDepth() - d0 };
}

// ---------------------------------------------------------------------------------------------
// E2: meters, checked against signals whose level is known.
const SR = 44100;
function sineBuf(dbfs, hz, sec, sr = SR, ph = 0) { const b = new AudioBuffer({ length: Math.round(sr * sec), numberOfChannels: 1, sampleRate: sr }), d = b.getChannelData(0), a = Math.pow(10, dbfs / 20);
  for (let i = 0; i < d.length; i++) d[i] = a * Math.sin(2 * Math.PI * hz * i / sr + ph); return b; }
function squareBuf(amp, hz, sec, sr = SR) { const b = new AudioBuffer({ length: Math.round(sr * sec), numberOfChannels: 1, sampleRate: sr }), d = b.getChannelData(0), per = sr / hz;
  for (let i = 0; i < d.length; i++) d[i] = ((i % per) < per / 2) ? amp : -amp; return b; }
async function playFor(ms) { $('play').click(); await settle(ms); }
async function stopPlay() { if ($('play').classList.contains('on')) $('play').click(); await settle(200); }
async function withSample(buf) { await openMixer(); if (!M().meterCollect) return 'no live meter';
  const ok = await M().meterReady(); if (!ok) return 'the meter worklet did not start'; S().refInstall(buf, 0); await settle(250); return null; }

export async function e2Sine() {
  const why = await withSample(sineBuf(-6.0206, 1000, 3)); if (why) return { pass: false, why };
  await playFor(500); const c = await M().meterCollect(1200); await stopPlay();
  const s = c.sample; if (!s) return { pass: false, why: 'no reading for the Sample channel', c };
  const r = { pkDb: s.pkDb.map(v => +v.toFixed(2)), rmsDb: s.rmsDb.map(v => +v.toFixed(2)), messages: s.n };
  return { pass: s.pkDb.every(v => near(v, -6.02, 0.2)) && s.rmsDb.every(v => near(v, -9.03, 0.2)), ...r, want: { pk: -6.02, rms: -9.03 } };
}
// The meter reads each side, not the mono sum: hard left reads 3 dB above centre on the left, silence on the right.
export async function e2HardLeft() {
  const why = await withSample(sineBuf(-6.0206, 1000, 3)); if (why) return { pass: false, why };
  const pan = ctl('sample', 'pan'); pan.__ctl.set(-100, true); await settle(200);
  await playFor(500); const c = await M().meterCollect(1200); await stopPlay();
  const s = c.sample;
  return { pass: near(s.pkDb[0], -3.01, 0.2) && s.pkDb[1] < -80, pkDb: s.pkDb.map(v => +v.toFixed(2)), monoSumWouldRead: -9.03 };
}
// A kept song's live level follows the song now loaded: a mix move while a mono song is in sets the mono level, and
// a stereo song loaded after it still reads -6.02 a side (it read 3 dB hot when the level stayed the mono one).
export async function e2AsIsFollowsSong() {
  const why = await withSample(sineBuf(-6.0206, 1000, 3)); if (why) return { pass: false, why };
  const pan = ctl('sample', 'pan'); pan.__ctl.set(-100, true); await settle(150); pan.__ctl.set(0, true); await settle(150);
  const mono = sineBuf(-6.0206, 1000, 3), st = new AudioBuffer({ length: mono.length, numberOfChannels: 2, sampleRate: SR });
  st.copyToChannel(mono.getChannelData(0), 0); st.copyToChannel(mono.getChannelData(0), 1); S().refInstall(st, 0); await settle(250);
  await playFor(500); const c = await M().meterCollect(1200); await stopPlay();
  const s = c.sample; if (!s) return { pass: false, why: 'no reading for the Sample channel', c };
  return { pass: s.pkDb.every(v => near(v, -6.02, 0.2)), pkDb: s.pkDb.map(v => +v.toFixed(2)), want: -6.02, hotByMonoLevel: -3.01 };
}
// A 0 dBFS square lights the clip light; it stays lit after the signal stops, until it is clicked.
export async function e2Square() {
  const why = await withSample(squareBuf(1.0, 200, 3)); if (why) return { pass: false, why };
  const light = () => document.querySelector('.strip[data-g="sample"] .mtr2 .clip');
  const before = !!(light() && light().classList.contains('on'));
  await playFor(500); const c = await M().meterCollect(600); await settle(200);
  const whilePlaying = light().classList.contains('on'); await stopPlay(); await settle(2500);
  const afterStop = light().classList.contains('on'), rawAfter = (await M().meterCollect(400)).sample.pkDb;
  light().click(); await settle(200); const afterClick = light().classList.contains('on');
  return { pass: !before && c.sample.clip.some(Boolean) && whilePlaying && afterStop && rawAfter.every(v => v < -80) && !afterClick,
    before, flagged: c.sample.clip, whilePlaying, stillLitAfterStop: afterStop, signalAfterStop: rawAfter, clearedByClick: !afterClick, peakDb: c.sample.pkDb.map(v => +v.toFixed(3)) };
}
// After Stop the meters read -inf and the bars fall to the floor.
export async function e2Silence() {
  await openMixer(); if (!M().meterCollect) return { pass: false, why: 'no live meter' }; await M().meterReady();
  await playFor(1500); await stopPlay(); await settle(4000);
  const c = await M().meterCollect(500), ids = Object.keys(G).concat(['__master']);
  const raw = Object.fromEntries(ids.map(id => [id, c[id] ? c[id].pkDb : null]));
  const shown = ids.map(id => M().meterShown(id)).filter(Boolean);
  // Silence is below -140 dBFS (under the 24-bit floor): WebKit's limiter and reverb decay into denormals
  // (seen: -786 dBFS on the Master), which are silence, not an exact zero.
  return { pass: ids.every(id => raw[id] && raw[id].every(v => v < -140)) && shown.length === ids.length && shown.every(v => v.pos.every(p => p === 0)),
    raw: Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v && v.map(String)])), shown };
}
// The bars are drawn on the dBFS scale: a -30 dBFS sine sits half way (the old RMS x 260 bar: 6 %).
export async function e2Scale() {
  const why = await withSample(sineBuf(-30, 1000, 3)); if (why) return { pass: false, why };
  await playFor(1500); const v = M().meterShown('sample'); await stopPlay();
  return { pass: !!v && v.pos.every(p => near(p, 0.5, 0.02)) && v.rmsPos.every(p => near(p, 0.45, 0.02)), shown: v, want: { peakPos: 0.5, rmsPos: 0.45 } };
}

// WAV files built to a definition, then DECODED by the browser: the same path a singer's file takes.
function wavBytes(chs, sr) { const n = chs[0].length, nc = chs.length, b = new ArrayBuffer(44 + n * nc * 2), v = new DataView(b);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * nc * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nc, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * nc * 2, true); v.setUint16(32, nc * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * nc * 2, true);
  let o = 44; for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) { const x = Math.max(-1, Math.min(1, chs[c][i])); v.setInt16(o, Math.round(x < 0 ? x * 32768 : x * 32767), true); o += 2; }
  return b; }
function seq(parts, sr, hz = 1000) { const n = parts.reduce((a, p) => a + Math.round(p[1] * sr), 0), x = new Float32Array(n); let o = 0;
  for (const [db, sec] of parts) { const a = Math.pow(10, db / 20), m = Math.round(sec * sr); for (let i = 0; i < m; i++, o++) x[o] = a * Math.sin(2 * Math.PI * hz * o / sr); } return x; }
async function decodeWav(bytes, sr) { return new OfflineAudioContext(2, 1, sr).decodeAudioData(bytes); }
const EBU = [ // EBU Tech 3341 minimal cases: stereo 1 kHz sine, the level per channel, the expected integrated loudness
  ['3341 case 1', [[-23, 20]], -23], ['3341 case 2', [[-33, 20]], -33], ['3341 case 3', [[-36, 10], [-23, 60], [-36, 10]], -23],
  ['3341 case 4', [[-72, 10], [-36, 10], [-23, 60], [-36, 10], [-72, 10]], -23], ['3341 case 5', [[-26, 20], [-20, 20.1], [-26, 20]], -23]];
export async function e2Ebu() {
  await openMixer(); if (!M().dsp || !M().meterProbe) return { pass: false, why: 'no metering DSP exposed' };
  const sr = 48000, off = [];
  for (const [name, parts, want] of EBU) { const x = seq(parts, sr), buf = await decodeWav(wavBytes([x, x], sr), sr);
    const L = M().dsp.makeLoudness(sr, false); L.push(buf.getChannelData(0), buf.getChannelData(1)); const i = L.integrated();
    off.push({ name, want, I: +i.toFixed(3), ok: near(i, want, 0.1) }); }
  { const parts = []; for (let k = 0; k < 5; k++) parts.push([-20, 1.34], [-30, 1.66]); const x = seq(parts, sr), buf = await decodeWav(wavBytes([x, x], sr), sr);
    const L = M().dsp.makeLoudness(sr, false); L.push(buf.getChannelData(0), buf.getChannelData(1)); const S3 = [];
    for (let j = 30; j <= L.subs.length; j += 30) { let s = 0; for (let k = j - 30; k < j; k++) s += L.subs[k]; S3.push(-0.691 + 10 * Math.log10(s / 30)); }
    off.push({ name: '3341 short-term (1.34 s at -20 / 1.66 s at -30)', want: -23, S: S3.map(v => +v.toFixed(3)), ok: S3.length > 0 && S3.every(v => near(v, -23, 0.1)) }); }
  // Live: cases 1 and 2 as files, decoded at the live rate, played in real time through the meter worklet.
  const live = await Promise.all([EBU[0], EBU[1]].map(async ([name, parts, want]) => { const x = seq(parts, 48000);
    const buf = await decodeWav(wavBytes([x, x], 48000), M().liveRate()); const r = await M().meterProbe(buf);
    return { name, want, I: r.i == null ? null : +r.i.toFixed(3), S: r.s == null ? null : +r.s.toFixed(3), ok: r.i != null && near(r.i, want, 0.5) }; }));
  return { pass: off.every(o => o.ok) && live.every(o => o.ok), offline: off, live };
}
// True peak: a sine at fs/4 with a 45 degree phase has every SAMPLE at -3.01 dBFS and its real peak at 0.
export async function e2TruePeak() {
  await openMixer(); if (!M().dsp || !M().meterProbe) return { pass: false, why: 'no metering DSP exposed' };
  const sr = 48000, n = sr * 2, x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = 0.99997 * Math.sin(2 * Math.PI * 12000 * i / sr + Math.PI / 4);
  const buf = await decodeWav(wavBytes([x, x], sr), sr);
  const L = M().dsp.makeLoudness(sr, true); L.push(buf.getChannelData(0), buf.getChannelData(1)); const r = L.read();
  const off = { tp: +r.tp.toFixed(3), sp: +r.sp.toFixed(3), ok: r.tp <= 0.2 && r.tp >= -0.4 && near(r.sp, -3.01, 0.05) };
  // Live: the same known signal generated AT the live rate. (Decoding the 48 kHz file at 44.1 kHz resamples
  // it, and the resampler overshoots: its samples reached +0.007 dBFS, so 0 dBTP is no longer the truth.)
  const lr0 = M().liveRate(), lb = new AudioBuffer({ length: lr0 * 2, numberOfChannels: 2, sampleRate: lr0 });
  for (let c = 0; c < 2; c++) { const d = lb.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = 0.99997 * Math.sin(2 * Math.PI * (lr0 / 4) * i / lr0 + Math.PI / 4); }
  const lr = await M().meterProbe(lb);
  const live = { rate: lr0, tp: lr.tp == null ? null : +lr.tp.toFixed(3), samplePeakDb: +lr.pkDb.toFixed(3), ok: lr.tp != null && lr.tp <= 0.2 && lr.tp >= -0.4 && near(lr.pkDb, -3.01, 0.05) };
  return { pass: off.ok && live.ok, offline: off, live, rule: 'within +0.2 / -0.4 dB of the real peak (BS.1770-4)' };
}
// The Master meter reads what the export writes: one play through the demo from the top, and its
// integrated loudness equals the exported file's within 0.5 LU.
export async function e2MasterMatchesExport() {
  const b = await import('./dashboard-b.qa.js'); const demo = await b.loadDemoArrangement();
  await openMixer(); if (!M().meterCollect) return { pass: false, why: 'no live meter' }; await M().meterReady();
  const sn = snap(), bars = sn.song.reduce((m, v, i) => v != null ? i + 1 : m, 0), dur = bars * 4 * 60 / sn.bpm;
  $('play').click(); await settle(dur * 1000 + 300); const live = M().loudness(); await stopPlay();
  const buf = await S().renderExport(), L = M().dsp.makeLoudness(buf.sampleRate, true); L.push(buf.getChannelData(0), buf.getChannelData(1)); const file = L.read();
  return { pass: demo && live.i != null && near(live.i, file.i, 0.5), liveI: live.i && +live.i.toFixed(2), fileI: +file.i.toFixed(2), liveTP: live.tp && +live.tp.toFixed(2), fileTP: +file.tp.toFixed(2), seconds: +dur.toFixed(1) };
}
// "Limiting -x dB" shows when the limiter is working and not when it is not.
export async function e2Limiting() {
  await openMixer(); if (!M().meterCollect) return { pass: false, why: 'no live meter' }; await M().meterReady();
  const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await openMixer();
  Object.keys(G).forEach(id => { const c = document.querySelector(`.strip[data-g="${id}"] .ctl[data-k="vol"]`); if (c) c.__ctl.set(M().VOL_MAX, true); });
  ctl('__master', 'vol').__ctl.set(M().VOL_MAX, true); await settle(200);
  await playFor(2500); const hot = M().limiting();
  ctl('__master', 'vol').__ctl.set(M().dbToVol(-40), true); await settle(2500); const quiet = M().limiting(); await stopPlay();
  const x = parseFloat((hot.text.match(/([\d.]+)\s*dB/) || [])[1]);
  return { pass: hot.shown && x >= 0.5 && !quiet.shown, hot, quiet };
}
// ---------------------------------------------------------------------------------------------
// E2: the export is unchanged at default settings.
// Neither engine renders the same project to the same bytes twice, even on f304607 (measured: Chromium
// differs by up to 6e-6 at defaults and 1.6e-5 with the reverb off; WebKit up to 7e-5, and not at all
// once the reverb is off, so its convolver is its only variation). A hash of the OUTPUT therefore cannot
// prove "unchanged" at defaults. What can: (1) the export's GRAPH, every node, connection, parameter
// value and automation event, buffer content and scheduled start/stop, identical on both builds; and
// (2) where the engine does repeat itself (WebKit, song Reverb at 0), the rendered bytes identical.
function fnv(arr) { const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); let h = 2166136261;
  for (let i = 0; i < u.length; i++) { h ^= u[i]; h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
async function sha16(str) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16); }
async function exportGraph(render = () => S().renderExport()) {
  // A Map, not a WeakMap: holding every node, param and buffer it names keeps WebKit from collecting their wrappers
  // mid-render and handing out new ones it would not know (e2GraphSeesThroughGC). Released when the render returns.
  const log = [], ids = new Map(); let next = 0;
  const OAC = window.OfflineAudioContext, isOff = c => c instanceof OAC;
  const nm = o => { if (!ids.has(o)) ids.set(o, o.constructor.name + '#' + (next++)); return ids.get(o); };
  const bufHash = b => { if (!b) return 'null'; let t = 'buf' + b.numberOfChannels + 'x' + b.length + '@' + b.sampleRate; for (let c = 0; c < b.numberOfChannels; c++) t += ':' + fnv(b.getChannelData(c)); return t; };
  const val = v => v instanceof AudioBuffer ? bufHash(v) : v instanceof AudioNode ? nm(v) : ids.has(v) ? ids.get(v)
    : (v && typeof v === 'object' && v.length !== undefined) ? 'arr' + v.length + ':' + fnv(v instanceof Float32Array ? v : new Float32Array(v)) : typeof v === 'number' ? (Object.is(v, -0) ? '0' : String(v)) : String(v);
  const restore = [];
  const method = (proto, name, fmt) => { const d = Object.getOwnPropertyDescriptor(proto, name); if (!d || typeof d.value !== 'function') return;
    proto[name] = function (...a) { const r = d.value.apply(this, a); const line = fmt(this, a, r); if (line) log.push(line); return r; }; restore.push(() => Object.defineProperty(proto, name, d)); };
  const setter = (proto, name, own) => { const d = Object.getOwnPropertyDescriptor(proto, name); if (!d || !d.set) return;
    Object.defineProperty(proto, name, Object.assign({}, d, { set(v) { if (own(this)) log.push(nm(this) + '.' + name + '=' + val(v)); d.set.call(this, v); } }));
    restore.push(() => Object.defineProperty(proto, name, d)); };
  window.OfflineAudioContext = function (...a) { log.push('OfflineAudioContext ' + a.map(val).join(',')); return new OAC(...a); };
  window.OfflineAudioContext.prototype = OAC.prototype; restore.push(() => { window.OfflineAudioContext = OAC; });
  const CP = BaseAudioContext.prototype;
  Object.getOwnPropertyNames(CP).filter(k => /^create/.test(k)).forEach(k => method(CP, k, (ctx, a, node) => {
    if (!isOff(ctx) || !node) return null;
    if (node instanceof AudioNode) for (const p in node) { try { if (node[p] instanceof AudioParam) ids.set(node[p], nm(node) + '.' + p); } catch (e) {} }
    return k + ' ' + (node instanceof AudioNode ? nm(node) : node instanceof AudioBuffer ? nm(node) + ' ' + node.numberOfChannels + 'x' + node.length : '') + ' (' + a.map(val).join(',') + ')'; }));
  const offNode = n => n instanceof AudioNode && isOff(n.context);
  ['connect', 'disconnect'].forEach(k => method(AudioNode.prototype, k, (t, a) => offNode(t) ? k + ' ' + nm(t) + ' ' + a.map(val).join(',') : null));
  ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'setValueCurveAtTime', 'cancelScheduledValues', 'cancelAndHoldAtTime']
    .forEach(k => method(AudioParam.prototype, k, (t, a) => ids.has(t) ? ids.get(t) + '.' + k + '(' + a.map(val).join(',') + ')' : null));
  { const d = Object.getOwnPropertyDescriptor(AudioParam.prototype, 'value');
    Object.defineProperty(AudioParam.prototype, 'value', Object.assign({}, d, { set(v) { if (ids.has(this)) log.push(ids.get(this) + '=' + val(v)); d.set.call(this, v); } }));
    restore.push(() => Object.defineProperty(AudioParam.prototype, 'value', d)); }
  ['start', 'stop'].forEach(k => method(AudioScheduledSourceNode.prototype, k, (t, a) => offNode(t) ? nm(t) + '.' + k + '(' + a.map(val).join(',') + ')' : null));
  method(OscillatorNode.prototype, 'setPeriodicWave', (t, a) => offNode(t) ? nm(t) + '.setPeriodicWave' : null);
  [[AudioBufferSourceNode, ['buffer', 'loop', 'loopStart', 'loopEnd']], [ConvolverNode, ['buffer', 'normalize']], [BiquadFilterNode, ['type']], [OscillatorNode, ['type']],
   [WaveShaperNode, ['curve', 'oversample']], [AnalyserNode, ['fftSize', 'smoothingTimeConstant']], [AudioNode, ['channelCount', 'channelCountMode', 'channelInterpretation']]]
    .forEach(([C, ks]) => ks.forEach(k => setter(C.prototype, k, offNode)));
  let rendered = null;
  try { rendered = await render(); } finally { restore.reverse().forEach(f => f()); }
  return { lines: log.length, key: await sha16(asIsSetAside(silentFeedSetAside(log)).join('\n')), sampleRate: rendered.sampleRate, length: rendered.length };
}
// rc.18 (2026-12-14): a silent source feeds each vocal track's chain for the whole render, because WebKit cut the chain's
// ring in about one render in six once the take's source had finished (n7VocalTailKept). It adds zero to every sample.
// A ConstantSourceNode is set aside only when every line that names it is exactly: made, offset 0, connected to one
// gain, started at 0. Any other offset, connection, automation or stop leaves it in the key, as does any other node.
function silentFeedSetAside(log) {
  const ids = [...new Set(log.flatMap(l => l.match(/\bConstantSourceNode#\d+\b/g) || []))], drop = new Set();
  for (const id of ids) { const own = log.map((l, i) => [l, i]).filter(([l]) => new RegExp('\\b' + id + '\\b').test(l));
    const ok = own.length === 4 && own.some(([l]) => l === 'createConstantSource ' + id + ' ()') && own.some(([l]) => l === id + '.offset=0')
      && own.some(([l]) => new RegExp('^connect ' + id + ' GainNode#\\d+$').test(l)) && own.some(([l]) => l === id + '.start(0)');
    if (ok) own.forEach(([, i]) => drop.add(i)); }
  return log.filter((l, i) => !drop.has(i)); }
// The kept song's own route (Philip, 2026-11-03: "Allow only that route"). A song kept as the track goes straight to the
// output through its own chain: a level, a low shelf, a mid peak, a high shelf and a panner, the only panner wired to
// the output itself. That chain and its one connection are set aside, the song's source is read as connected to its
// channel's high-pass as on f304607, and every node is renumbered by first appearance, so anything else that differs
// from f304607, an extra node in the song's route included, still changes the key.
function asIsSetAside(log) {
  const tok = /\b([A-Za-z]+)#(\d+)\b/g, conns = log.map(l => /^connect (\S+) (\S+)/.exec(l)).filter(Boolean).map(m => [m[1], m[2]]);
  const pan = (conns.find(([a, b]) => /^StereoPannerNode#/.test(a) && /^AudioDestinationNode#/.test(b)) || [])[0];
  let lines = log;
  if (pan) {
    const feeder = n => (conns.find(([a, b]) => b === n) || [])[0], chain = [pan];
    for (let k = 0; k < 4; k++) { const f = feeder(chain[0]); if (!f) break; chain.unshift(f); }
    const head = chain[0], set = new Set(chain), ci = log.findIndex(l => /^create/.test(l) && l.includes(' ' + head + ' '));
    let hp = null; for (let i = ci - 1; i >= 0 && !hp; i--) { const m = /^(BiquadFilterNode#\d+)\.type=highpass$/.exec(log[i]); if (m) hp = m[1]; }
    lines = log.filter(l => !(l.match(tok) || []).some(n => set.has(n)) || /^connect AudioBufferSourceNode#\d+ /.test(l))
      .map(l => { const m = /^connect (AudioBufferSourceNode#\d+) (\S+)(.*)$/.exec(l); return m && m[2] === head && hp ? 'connect ' + m[1] + ' ' + hp + m[3] : l; });
  }
  const seen = new Map(); return lines.map(l => l.replace(tok, (w, t) => { if (!seen.has(w)) seen.set(w, t + '#' + seen.size); return seen.get(w); })); }
async function threeProjects(each) {
  await skipWelcome(); await settle(300); const out = {};
  // The export places a take by LAT(), which reads the live context's reported output latency: 0 in the
  // instant after the context starts, then its real value (measured: Chromium 16 ms, WebKit 5.2 ms). A render
  // in that first instant schedules the voice differently from one a moment later (it failed sameTwice once,
  // on the live site, in WebKit). Start the context and let it settle first, on both builds.
  if (window.__auraVocal && window.__auraVocal.audioContext) { window.__auraVocal.audioContext(); await settle(900); }
  out.fresh = await each('fresh');
  const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(300);
  out.demo = await each('demo');
  const tk = new AudioBuffer({ length: SR * 4, numberOfChannels: 1, sampleRate: SR }), td = tk.getChannelData(0);
  for (let i = 0; i < td.length; i++) td[i] = 0.25 * Math.sin(2 * Math.PI * 220 * i / SR) * (0.6 + 0.4 * Math.sin(i / SR * 3));
  S().takeInstall(tk, 0); S().refInstall(sineBuf(-18, 330, 3), 0); await settle(300);
  out.withVoiceAndReference = await each('voice');
  return out;
}
// (1) The export's graph, identical on f304607 and this build (the runner compares `key`).
export async function e2ExportGraph() {
  const r = await threeProjects(async () => { const a = await exportGraph(), b = await exportGraph(); return { a, sameTwice: a.key === b.key }; });
  const all = Object.values(r);
  return { pass: all.every(x => x.sameTwice && x.a.lines > 100), key: all.map(x => x.a.key).join('.'), projects: r };
}
// The graph instrument itself (2026-11-01). In WebKit an AudioParam's JS wrapper is collected when nothing in JS
// holds it, and the next read of `node.gain` hands out a new one (measured: 9 of 10 trials; Chromium kept it 10 of
// 10). An instrument that knows params by a WeakMap stops seeing such a param after a collection: once in 30 WebKit
// repeats (rc.20 and S5 alike) one render of e2ExportGraph logged none of the 26 kick-to-bass ducks, and sameTwice
// failed; under added garbage it failed f304607 itself 4 runs in 5. The check: params first used after a collection
// are logged exactly as they are with no garbage. It has to see a collection happen, or it cannot tell.
export async function e2GraphSeesThroughGC() {
  const cOff = new OfflineAudioContext(1, 128, 44100), cNode = cOff.createGain();   // made before the instrument is on
  let seen = null;
  const render = garbage => async () => { const off = new OfflineAudioContext(1, 4410, 44100), gs = [];
    for (let i = 0; i < 20; i++) { const g = off.createGain(); g.connect(off.destination); gs.push(g); }
    if (garbage) { const param = new WeakRef(cNode.gain), plain = new WeakRef({}); let n = 0;
      for (; n < 20 && param.deref(); n++) { let j = []; for (let i = 0; i < 1e6; i++) { j.push({ i }); if (j.length > 1e5) j = []; } await settle(30); }
      seen = { paramCollected: !param.deref(), gcRan: !plain.deref(), bursts: n }; }
    gs.forEach((g, i) => g.gain.setValueAtTime(i / 20, 0.01));
    return off.startRendering(); };
  const calm = await exportGraph(render(false)), pressed = await exportGraph(render(true)), engine = jitterEngine();
  const same = calm.key === pressed.key && calm.lines === pressed.lines;
  // WebKit must show the param's wrapper collected; Chromium, a collection that kept it (the case that cannot fail).
  const tells = engine === 'webkit' ? seen.paramCollected : seen.gcRan;
  if (!tells) return { pass: false, notRun: true, why: 'no collection of the kind this check needs happened in ' + seen.bursts + ' bursts of garbage, so this run cannot tell', engine, seen };
  return { pass: same, engine, seen, lines: { calm: calm.lines, pressed: pressed.lines } };
}
// (2) The rendered audio against the engine's own variation. Measured on f304607 against ITSELF: two
// exports of one project never match bit for bit in either engine (Chromium within one page; WebKit across
// documents), so no build can meet "byte-identical by hash" at defaults, the original included. What this
// proves instead: E's export differs from f304607's by no more than f304607's differs from f304607's,
// as floats and as the 16-bit samples the WAV actually contains (encodeWav's own conversion).
// The jitter rule, ONE function: e2ExportJitter decides with it and e2JitterRule tests it. E passes when its
// difference from every f304607 render is within 3x (RMS) and 10x (largest sample) of the reference, the
// widest f304607-against-f304607 difference in the same run, but never narrower than the FLOOR: the widest
// f304607-against-f304607 difference RECORDED for that engine and project (2026-09-25, 52 measurements from 17
// runs). The engine's own variation is multimodal (WebKit's demo: largest-sample differences near 2e-5, 7e-5
// and 2.5e-4), so three reference renders that happen to land low collapse the threshold and fail an
// unchanged build. It did, twice: WebKit fresh with its references 22 samples apart, and WebKit demo with its
// references at 2.3e-5 while E's renders landed at 2.55e-4, where f304607's own reach.
export const JITTER_FLOOR = {
  chromium: { fresh: { rms: 4.93e-8, max: 6.38e-6 }, demo: { rms: 1.83e-8, max: 5.36e-7 } },
  webkit: { fresh: { rms: 2.27e-6, max: 7.15e-5 }, demo: { rms: 3.53e-6, max: 2.53e-4 } },
};
export const jitterEngine = () => /Chrome\//.test(navigator.userAgent) ? 'chromium' : /AppleWebKit\//.test(navigator.userAgent) ? 'webkit' : null;
export function jitterVerdict(engine, project, self, e, lengthDiffers) {
  const f = (JITTER_FLOOR[engine] || {})[project] || { rms: 1e-10, max: 1e-9 };   // an unknown engine keeps the old absolute floor
  const refRms = Math.max(self.rms, f.rms), refMax = Math.max(self.max, f.max);
  return { ok: !lengthDiffers && e.rms <= refRms * 3 && e.max <= refMax * 10, refRms, refMax, floor: f, floorUsed: refRms > self.rms || refMax > self.max };
}
export async function e2ExportJitter() {
  const probe = await fetch('/rc-base/index.html', { method: 'HEAD' }).catch(() => null);
  if (!probe || !probe.ok) return { pass: false, why: 'the older build is not served at /rc-base/ (run with --base-root)' };
  const renderIn = async (src, project) => {
    try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}
    const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;left:0;top:0;width:1440px;height:900px;opacity:0;pointer-events:none;border:0';
    const loaded = new Promise(r => f.onload = r); f.src = src; document.body.appendChild(f); await loaded; await new Promise(r => setTimeout(r, 900));
    const w = f.contentWindow, d = w.document, wait = ms => new Promise(r => setTimeout(r, ms));
    const skip = async () => { const we = d.getElementById('welcome'); if (we && w.getComputedStyle(we).display !== 'none') { d.getElementById('wSkip').click(); await wait(500); } };
    await skip();
    if (project === 'demo') { const dl = d.querySelector('.wlink[data-w="demo"]'); if (dl) { dl.click(); await wait(700); } await skip(); }
    const buf = await w.__auraSuite.renderExport();
    const chans = []; for (let c = 0; c < buf.numberOfChannels; c++) chans.push(Float32Array.from(buf.getChannelData(c)));
    f.remove(); return chans; };
  const q = v => { v = Math.max(-1, Math.min(1, v)); return Math.trunc(v < 0 ? v * 0x8000 : v * 0x7FFF); };
  const cmp = (a, b) => { let max = 0, pcm = 0, n = 0, ss = 0;
    for (let c = 0; c < a.length; c++) { const x = a[c], y = b[c]; if (!y || x.length !== y.length) return { lengthDiffers: true };
      for (let i = 0; i < x.length; i++) { const dd = Math.abs(x[i] - y[i]); ss += dd * dd; if (dd > max) max = dd; if (dd && q(x[i]) !== q(y[i])) pcm++; n++; } }
    return { maxDiff: +max.toExponential(2), rmsDiff: +Math.sqrt(ss / n).toExponential(2), wavSamplesDiffer: pcm, of: n }; };
  const out = {};
  // f304607 three times, E twice. The engine's own variation is itself variable and heavy-tailed (WebKit's
  // largest single-sample difference between two f304607 renders of the demo: 5.6e-5 in one run, 2.5e-4 in
  // another), so the rule leans on the RMS of the difference: a real change (even 0.1 dB of level) moves the
  // whole waveform and lands orders of magnitude above it. E within 3x (RMS) and 10x (largest sample).
  for (const project of ['fresh', 'demo']) {
    const B = [await renderIn('/rc-base/', project), await renderIn('/rc/', project), await renderIn('/rc-base/', project),
               await renderIn('/rc/', project), await renderIn('/rc-base/', project)];
    const base = [B[0], B[2], B[4]], mine = [B[1], B[3]];
    const bb = [cmp(base[0], base[1]), cmp(base[0], base[2]), cmp(base[1], base[2])];
    const be = []; mine.forEach(m => base.forEach(b => be.push(cmp(b, m))));
    const mx = (arr, k) => Math.max(...arr.map(x => x[k]));
    const bbMax = mx(bb, 'maxDiff'), beMax = mx(be, 'maxDiff'), bbRms = mx(bb, 'rmsDiff'), beRms = mx(be, 'rmsDiff');
    const bbPcm = mx(bb, 'wavSamplesDiffer'), bePcm = mx(be, 'wavSamplesDiffer');
    out[project] = { f304607VsItself: { rmsDiff: bbRms, maxDiff: +bbMax.toExponential(2), wavSamplesDiffer: bbPcm },
      eVsF304607: { rmsDiff: beRms, maxDiff: +beMax.toExponential(2), wavSamplesDiffer: bePcm }, of: bb[0].of,
      engine: jitterEngine() };
    const v = jitterVerdict(out[project].engine, project, { rms: bbRms, max: bbMax }, { rms: beRms, max: beMax }, [...bb, ...be].some(x => x.lengthDiffers));
    Object.assign(out[project], { ok: v.ok, reference: { rms: v.refRms, max: v.refMax, floorUsed: v.floorUsed } });
  }
  return { pass: Object.values(out).every(o => o.ok), projects: out, rule: 'E against every f304607 render: RMS difference within 3x, largest sample within 10x, the widest f304607-against-f304607 in this run or the widest recorded, whichever is wider' };
}
// The jitter rule against measurements recorded on 2026-09-25 (literal numbers from those runs; the last two are
// constructed boundary cases, said so). The break it names: a low-variance reference render collapsing the
// threshold so an unchanged build fails, or a floor so loose a real audio change passes.
export async function e2JitterRule() {
  const cases = [
    { name: 'collapsed reference, unchanged build (WebKit fresh, run final3: f304607 renders 22 samples apart)', engine: 'webkit', project: 'fresh', self: { rms: 5.05e-9, max: 2.38e-7 }, e: { rms: 1.47e-7, max: 6.82e-6 }, want: true },
    { name: 'low-mode reference, unchanged build (WebKit demo, run pre-push: f304607 largest-sample 2.3e-5, E 2.55e-4)', engine: 'webkit', project: 'demo', self: { rms: 2.27e-6, max: 2.3e-5 }, e: { rms: 3.46e-6, max: 2.55e-4 }, want: true },
    { name: 'ordinary run (WebKit fresh, fixed-1)', engine: 'webkit', project: 'fresh', self: { rms: 1.64e-7, max: 6.99e-6 }, e: { rms: 1.62e-7, max: 8.37e-6 }, want: true },
    { name: 'ordinary run (WebKit demo, fixed-2)', engine: 'webkit', project: 'demo', self: { rms: 3.48e-6, max: 2.52e-4 }, e: { rms: 3.43e-6, max: 2.52e-4 }, want: true },
    { name: 'ordinary run (Chromium fresh, final3)', engine: 'chromium', project: 'fresh', self: { rms: 4.39e-8, max: 6.36e-6 }, e: { rms: 5.24e-8, max: 6.39e-6 }, want: true },
    { name: 'real change: limiter ceiling at -1.1 dB (Chromium fresh, recorded mutant)', engine: 'chromium', project: 'fresh', self: { rms: 4.5e-8, max: 6.38e-6 }, e: { rms: 1.63e-3, max: 8.24e-3 }, want: false },
    { name: 'constructed: behind a collapsed reference, an RMS difference 4x the WebKit fresh floor (2.27e-6)', engine: 'webkit', project: 'fresh', self: { rms: 5.05e-9, max: 2.38e-7 }, e: { rms: 9.08e-6, max: 6.82e-6 }, want: false },
    { name: 'constructed: renders of different length', engine: 'webkit', project: 'fresh', self: { rms: 1.64e-7, max: 6.99e-6 }, e: { rms: 1.62e-7, max: 8.37e-6 }, lengthDiffers: true, want: false },
  ];
  const got = cases.map(c => { const v = jitterVerdict(c.engine, c.project, c.self, c.e, !!c.lengthDiffers); return { name: c.name, want: c.want, got: v.ok, reference: { rms: v.refRms, max: v.refMax }, pass: v.ok === c.want }; });
  return { pass: got.every(g => g.pass), cases: got, engineHere: jitterEngine() };
}

// ---------------------------------------------------------------------------------------------
// E6: Check my mix listens to the song. Scenarios are built so a fader-reading check gets them wrong.
// A voice-like take: a sung 220 Hz line with harmonics, vibrato and syllables, `db` dBFS at its peaks.
function voiceBuf(db, sec = 16) { const n = SR * sec, b = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: SR }), d = b.getChannelData(0), a = Math.pow(10, db / 20) / 1.6;
  for (let i = 0; i < n; i++) { const t = i / SR, f = 220 * (1 + 0.01 * Math.sin(2 * Math.PI * 5.5 * t)), ph = 2 * Math.PI * f * t;
    const syl = 0.55 + 0.45 * Math.sin(2 * Math.PI * 2.2 * t) ** 2;
    d[i] = a * syl * (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.3 * Math.sin(3 * ph) + 0.15 * Math.sin(5 * ph)); }
  return b; }
async function demoWith(voiceDb) { const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await openMixer();
  if (voiceDb != null) { S().takeInstall(voiceBuf(voiceDb), 0); await settle(300); } }
const ids = r => (r && r.findings || []).map(f => f.id);
export async function e6Measured() {
  if (!M().mixCheck) return { pass: false, why: 'no measured Check my mix' };
  // (a) a quietly recorded voice, Vocals fader at its default: the settings cannot see it, the audio can
  await demoWith(-32); const a = await M().mixCheck(), oldA = S().mixCheck().map(w => w.id);
  // (b) three channels pushed to +6 dB that play nothing: the settings rule cries clipping, the audio is silent.
  // The demo with its chords and melody emptied (pattern lanes 6-12 are the chord degrees; no reference is
  // loaded, so Sample is silent too), opened, THEN Chords, Melody and Sample pushed to +6 dB.
  const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await openMixer();
  const g2 = S().buildFile('QA E2', true), P2 = g2.project;
  P2.patterns = P2.patterns.map(row => row.map((v, i) => i >= 6 ? 0 : v)); P2.melodies = P2.melodies.map(() => []);
  const opened = S().openFile(JSON.parse(JSON.stringify(g2)), 'QA E2.aura'); await settle(300);
  const quietFaders = await M().mixCheck(), oldQuiet = S().mixCheck().map(w => w.id);
  ['chords', 'melody', 'sample'].forEach(id => { const c = document.querySelector(`.strip[data-g="${id}"] .ctl[data-k="vol"]`); c.__ctl.set(M().VOL_MAX, true); });
  await settle(200);
  const bb = await M().mixCheck(), oldB = S().mixCheck().map(w => w.id);
  const same = JSON.stringify(ids(bb)) === JSON.stringify(ids(quietFaders));
  return { pass: ids(a).includes('voice-buried') && !oldA.some(x => /voice|vocal/.test(x)) && same && !oldQuiet.includes('clip-risk') && oldB.includes('clip-risk'),
    quietVoice: { measured: ids(a), settingsRule: oldA, voiceVsMusic: a && a.findings.find(x => x.id === 'voice-buried') },
    silentChannelsPushedToPlus6: { measuredBefore: ids(quietFaders), measuredAfter: ids(bb), unchanged: same, settingsRuleBefore: oldQuiet, settingsRuleAfter: oldB }, openedOk: !!(opened && opened.ok) };
}
// Show points at the exact controls, and they are on screen.
export async function e6Show() {
  if (!M().mixCheck) return { pass: false, why: 'no measured Check my mix' };
  await demoWith(null);
  const set = (id, k, v) => { const c = k === 'vol' ? document.querySelector(`.strip[data-g="${id}"] .ctl[data-k="vol"]`) : ctl(id, k); c.__ctl.set(v, true); };
  set('bass', 'vol', M().VOL_MAX); set('bass', 'lo', 12); set('kick', 'vol', M().dbToVol(-14)); await settle(200);
  const n0 = M().mixChecks(); $('mixCheckBtn').click(); const r = await M().mixCheckDone(n0);
  const f = (r.findings || []).find(x => x.id === 'kick-under-bass'); if (!f) return { pass: false, why: 'no kick-under-bass finding', found: ids(r) };
  const btn = document.querySelector(`#mixFindings li[data-id="kick-under-bass"] .mfshow`); if (!btn) return { pass: false, why: 'no Show button' };
  btn.click(); await settle(400);
  const hl = [...document.querySelectorAll('.ctl.hl')].map(c => c.dataset.g + ':' + c.dataset.k).sort();
  const onScreen = [...document.querySelectorAll('.ctl.hl')].every(c => { const r2 = c.getBoundingClientRect(); const h = document.elementFromPoint(r2.left + r2.width / 2, r2.top + r2.height / 2); return !!h && c.contains(h); });
  const rows = [...document.querySelectorAll('#mixFindings li:not(.fixed)')], everyHasShow = rows.length > 0 && rows.every(li => !!li.querySelector('.mfshow'));
  return { pass: JSON.stringify(hl) === JSON.stringify(['bass:lo', 'bass:vol', 'kick:vol']) && onScreen && M().detailChannel() === 'bass' && everyHasShow, highlighted: hl, onScreen, everyFindingHasShow: everyHasShow, findings: rows.length, text: f.text, fix: f.fix };
}
// The demo at its defaults with a well-recorded voice: nothing about balance, low end, width or reverb.
export async function e6Demo() {
  if (!M().mixCheck) return { pass: false, why: 'no measured Check my mix' };
  await demoWith(-12); const r = await M().mixCheck();
  const bad = ids(r).filter(x => /^(voice-|kick-under-bass|over-|wide|wash)/.test(x));
  return { pass: bad.length === 0, findings: ids(r), unexpected: bad, file: r.file, analysisMs: r.ms };
}
// A singer who has never used a DAW finds and fixes "vocal too quiet". Scripted at a human pace: every
// click waits the time a person needs to read and aim first; the analysis times are real.
export async function e6Novice() {
  if (!M().mixCheck) return { pass: false, why: 'no measured Check my mix' };
  await demoWith(-23); await settle(300);
  const t0 = performance.now(), steps = [], mark = s => steps.push([s, Math.round(performance.now() - t0)]);
  const human = ms => settle(ms);
  await human(1200); const n0 = M().mixFirstChecks(); $('mixCheckBtn').click(); mark('pressed Check my mix');
  await M().mixFirstDone(n0); mark('findings shown');
  const li = document.querySelector('#mixFindings li[data-id="voice-buried"]'); if (!li) return { pass: false, why: 'no voice finding', steps };
  const say = li.textContent.replace(/\s+/g, ' ').trim();
  await human(1800); li.querySelector('.mfshow').click(); mark('pressed Show');
  const fader = document.querySelector('.ctl.hl[data-k="vol"][data-g="vocals"]'); if (!fader) return { pass: false, why: 'the Vocals fader is not highlighted', steps };
  const want = +(say.match(/by about ([\d.]+) dB/) || [])[1] || 8;
  await human(1000);
  // drag it up the way a hand does: press the thumb, move up by the distance the suggested dB needs, let go
  const track = fader.querySelector('.ctl-track').getBoundingClientRect(), th = fader.querySelector('.ctl-thumb').getBoundingClientRect();
  const x = th.left + th.width / 2, y = th.top + th.height / 2;
  const from = M().faderPos(M().volToDb(M().mixOf('vocals').vol)), to = M().faderPos(Math.min(6, M().volToDb(M().mixOf('vocals').vol) + want));
  const dy = (to - from) * (track.height - 10);
  fader.querySelector('.ctl-thumb').dispatchEvent(pe('pointerdown', x, y)); await settle(120);
  for (let k = 1; k <= 6; k++) { window.dispatchEvent(pe('pointermove', x, y - dy * k / 6)); await settle(50); }
  const n1 = M().mixFirstChecks(); window.dispatchEvent(pe('pointerup', x, y - dy)); mark('released the fader');
  const fixed = await M().mixFirstDone(n1); mark('re-checked');
  // The singer's part ends when the fader is released at the suggested level; Aura then listens again
  // and marks the finding fixed. Both are timed; the first must be under 10 s, the second must arrive.
  const singer = steps.find(s => s[0] === 'released the fader')[1], total = Math.round(performance.now() - t0);
  const done = !ids(fixed).includes('voice-buried'), fixedRow = !!document.querySelector('#mixFindings li[data-id="voice-buried"].fixed');
  return { pass: done && fixedRow && singer < 10000, singerMs: singer, confirmedFixedAtMs: total, steps, finding: say, vocalsNowDb: +M().volToDb(M().mixOf('vocals').vol).toFixed(1), markedFixed: fixedRow,
    humanDelaysMs: 1200 + 1800 + 1000 + 420, analysisMs: [fixed && fixed.ms] };
}
// Guided mode's Mix Check card runs the same measured check, with Show opening the mixer there.
export async function e6Guided() {
  if (!M().mixCheck) return { pass: false, why: 'no measured Check my mix' };
  await demoWith(-32);
  document.querySelector('#modeSwitch button[data-m="guided"]').click(); await settle(500);
  const go = document.querySelector('[data-view="mix"], .wtab[data-v="mix"]'); if (go) { go.click(); await settle(300); }
  const n0 = M().mixChecks(); $('mixRun').click(); const r = await M().mixCheckDone(n0); await settle(200);
  const li = document.querySelector('#mixOut li[data-id="voice-buried"]');
  if (li) { li.querySelector('.mfshow').click(); await settle(500); }
  const hl = document.querySelector('.ctl.hl[data-g="vocals"][data-k="vol"]'), hr = hl && hl.getBoundingClientRect();
  const hit = hr && document.elementFromPoint(hr.left + hr.width / 2, hr.top + hr.height / 2);
  document.querySelector('#modeSwitch button[data-m="studio"]').click(); await settle(300);
  return { pass: !!li && ids(r).includes('voice-buried') && !!hl && !!hit && hl.contains(hit), inGuidedList: !!li, highlighted: !!hl, onScreen: !!hit && !!hl && hl.contains(hit) };
}
// The windowed analysis measures what one full render measures (same findings, same numbers within a
// hair), on two different mixes. Otherwise the speed would be bought with accuracy.
export async function e6Windows() {
  if (!M().mixCheck) return { pass: false, why: 'no measured Check my mix' };
  const out = [];
  for (const vdb of [-12, -30]) {
    await demoWith(vdb);
    const n0 = M().mixChecks(); M().mixCheck({ windows: 1 }); const one = await M().mixCheckDone(n0);
    const n1 = M().mixChecks(); M().mixCheck(); const many = await M().mixCheckDone(n1);
    const d = k => +(Math.abs(many.raw[k] - one.raw[k])).toFixed(3);
    const r = { voiceDb: vdb, windows: many.windows, idsOne: ids(one), idsMany: ids(many),
      lufs: [+one.file.i.toFixed(2), +many.file.i.toFixed(2)], tp: [+one.file.tp.toFixed(2), +many.file.tp.toFixed(2)],
      diffs: { vocal: d('vocal'), backing: d('backing'), dry: d('dry'), reverb: d('reverb'), kickLow: d('kickLow'), bassLow: d('bassLow') },
      frames: [one.raw.frames, many.raw.frames], ms: [one.ms, many.ms] };
    r.ok = many.windows > 1 && JSON.stringify(r.idsOne) === JSON.stringify(r.idsMany) && Math.abs(one.file.i - many.file.i) <= 0.1 && Math.abs(one.file.tp - many.file.tp) <= 0.2
      && Object.values(r.diffs).every(x => x <= 0.3) && Math.abs(one.raw.frames - many.raw.frames) <= 4;
    out.push(r);
  }
  return { pass: out.every(r => r.ok), mixes: out };
}

// ---------------------------------------------------------------------------------------------
// E5: every control shows its real value and its unit. Each readout is checked against the LIVE AUDIO
// NODE it drives (not against the app's own formatter), so a readout cannot say one thing while the
// sound does another.
const dbTxt = db => { if (!(db > -Infinity) || db < -100) return `${MINUS}∞ dB`; const r = +db.toFixed(1); return r === 0 ? '0.0 dB' : (r > 0 ? '+' : MINUS) + Math.abs(r).toFixed(1) + ' dB'; };
const g2db = g => g > 0 ? 20 * Math.log10(g) : -Infinity;
const panTxt = v => { v = Math.round(v); return v === 0 ? 'C' : (v < 0 ? 'L ' + (-v) + '%' : 'R ' + v + '%'); };
export async function e5Units() {
  await openMixer(); M().ensureAudio(); await settle(300);
  const setv = (g, k, v) => { const c = k === 'vol' ? document.querySelector(`.strip[data-g="${g}"] .ctl[data-k="vol"]`) : ctl(g, k); c.__ctl.set(v, true); };
  setv('vocals', 'vol', M().dbToVol(-3.5)); setv('chords', 'pan', -40); setv('bass', 'lo', 2.5); setv('melody', 'rev', 30); setv('snare', 'dly', 20);
  ctl('__master', 'vol').__ctl.set(M().dbToVol(-2), true);
  $('mixFxBtn').click(); await settle(200);
  M().selectChannel('chords'); await settle(400);
  const bad = [], seen = [];
  const expect = c => { const g = c.dataset.g, k = c.dataset.k;
    if (g === '__master') return dbTxt(g2db(M().masterGain()));
    // since S12 the Drums group also has a knob: it shows the three drums' middle pan
    if (g === '__drums') return k === 'pan' ? panTxt(Math.round(['kick', 'snare', 'hats'].reduce((a, id) => a + M().node(id).pan * 100, 0) / 3))
      : dbTxt(g2db(Math.max(...['kick', 'snare', 'hats'].map(id => M().node(id).gain)) / Math.SQRT2));
    const n = M().node(g);
    return { vol: () => dbTxt(g2db(n.gain / Math.SQRT2)), pan: () => panTxt(n.pan * 100), lo: () => dbTxt(n.lo), mid: () => dbTxt(n.mid), hi: () => dbTxt(n.hi),
      rev: () => dbTxt(g2db(n.rs)), dly: () => dbTxt(g2db(n.ds)) }[k](); };
  [...document.querySelectorAll('#mixer .ctl')].filter(c => c.getBoundingClientRect().width > 0).forEach(c => {
    const got = valText(c), want = expect(c); seen.push(c.dataset.g + ':' + c.dataset.k); if (got !== want) bad.push({ ctl: c.dataset.g + ':' + c.dataset.k, got, want }); });
  // the mix effects: each readout against its node
  const fx = M().fxLive(), fxv = id => txt($(id));
  const fxWant = { fxDlyTimeV: Math.round(fx.delayTime * 1000) + ' ms', fxDlyFbV: Math.round(fx.feedback * 100) + '%', fxCompV: (+fx.ratio).toFixed(1) + ':1',
    fxRevSizeV: (0.6 + (+$('fxRevSize').value) / 100 * 2.4).toFixed(1) + ' s' };
  Object.entries(fxWant).forEach(([id, w]) => { seen.push(id); if (fxv(id) !== w) bad.push({ ctl: id, got: fxv(id), want: w }); });
  // the rail: the selected track's High EQ and sends against the channel's nodes; the rest carry their unit
  const rc = M().detailChannel(), rn = M().node(rc);
  const rail = { drCutOut: dbTxt(rn.hi), drRevOut: dbTxt(g2db(rn.rs)), drDlyOut: dbTxt(g2db(rn.ds)) };
  Object.entries(rail).forEach(([id, w]) => { seen.push(id); if (txt($(id)) !== w) bad.push({ ctl: id, got: txt($(id)), want: w }); });
  // Room and Echo left the panel in S6 (Philip's stage-3 ruling).
  ['drInt', 'drMove', 'drSpace', 'drWarm'].forEach(id => { seen.push(id); const w = $(id).value + ' %', got = txt($(id + 'Out'));
    if (got !== w) bad.push({ ctl: id, got, want: w }); });
  const cutLabel = txt($('drCut').closest('label')), cutHonest = /High EQ/.test(cutLabel) && !/cutoff|Hz/i.test(cutLabel);
  return { pass: bad.length === 0 && cutHonest && seen.length > 20, checked: seen.length, mismatched: bad, railChannel: rc, highEqLabel: cutLabel };
}
// Guided's Quick balance and the reference card's level read the same channels, in dB.
export async function e5Balance() {
  await skipWelcome(); await settle(300);
  S().refInstall(sineBuf(-18, 330, 2), 0); await settle(200);
  const c = document.querySelector('.strip[data-g="sample"] .ctl[data-k="vol"]'); c.__ctl.set(M().dbToVol(-4.5), true); await settle(200);
  const ref = txt($('refLevelV'));
  document.querySelector('#modeSwitch button[data-m="guided"]').click(); await settle(500);
  const rows = [...document.querySelectorAll('.balrow')].filter(r => !r.hidden).map(r => txt(r.querySelector('.val')));
  document.querySelector('#modeSwitch button[data-m="studio"]').click(); await settle(300);
  // one drag of the reference level is one undo entry (it used to be one per pixel)
  const lv = $('refLevel'), d0 = S().undoDepth();
  for (const v of [90, 80, 70]) { lv.value = String(v); lv.dispatchEvent(new Event('input', { bubbles: true })); }
  lv.dispatchEvent(new Event('change', { bubbles: true })); await settle(300);
  const entries = S().undoDepth() - d0;
  return { pass: ref === `${MINUS}4.5 dB` && rows.length > 0 && rows.every(t => /dB$/.test(t)) && entries === 1, referenceLevel: ref, quickBalance: rows, undoEntriesForOneDrag: entries };
}

// The peak-hold line holds a peak about 1.5 s while the bar itself falls, then falls too. The tone plays 3 s,
// so the hold has settled on the steady level (a hold keeps the MAXIMUM for 1.5 s from when it happened).
export async function e2Hold() {
  const why = await withSample(sineBuf(-6.0206, 1000, 4)); if (why) return { pass: false, why };
  await playFor(3000); const during = Math.max(...M().meterShown('sample').holdDb); await stopPlay();
  const t0 = performance.now(); await settle(500); const a = M().meterShown('sample'), ta = Math.round(performance.now() - t0);
  await settle(2600); const b = M().meterShown('sample'), tb = Math.round(performance.now() - t0);
  const holdA = Math.max(...a.holdDb), holdB = Math.max(...b.holdDb), posA = Math.max(...a.pos);
  const barFellA = posA < (0.9 - 0.1);          // the peak bar fell below -12 dBFS within half a second
  return { pass: near(during, -6.02, 0.3) && near(holdA, -6.02, 0.3) && barFellA && holdB < -20, holdWhilePlaying: +during.toFixed(2),
    afterStopMs: [ta, tb], holdAfterStop: [+holdA.toFixed(2), +holdB.toFixed(2)], peakBarPosAfterHalfSecond: posA };
}
// The Master shows S, I and TP with their units while playing; TP turns amber over -1; the target marker sits at -14 LUFS.
// The screen and the meter are read in ONE animation frame, right after Aura paints: the meter's reading changes with each
// message (every 100 ms, S by up to 0.3 LU) and the screen follows at its next frame, so the two read at an arbitrary
// moment differed by over 0.15 in about 1 sample in 10, in both engines (2026-12-16; the gate on a412011 failed on one).
// In the frame they agree to the display's rounding (0.05), tighter than the 0.15 this allowed before.
export async function e2MasterDisplay() {
  const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await openMixer(); await M().meterReady();
  await playFor(4200);
  // what the screen shows is the as-exported reading (the export's safety gain applied), so compare with that
  const clean = id => txt($(id)).replace('\u2248', ''), n0 = M().meterPaints();
  const fr = await new Promise(res => { const to = setTimeout(() => res(null), 3000); requestAnimationFrame(() => { clearTimeout(to);
    res({ painted: M().meterPaints() > n0, S1: clean('mLufsS'), I1: clean('mLufsI'), TP: clean('mTp'), loud: M().loudnessShown(), over: $('mTp').classList.contains('over') }); }); });
  const unitRow = id => txt($(id).closest('.lrow'));
  await stopPlay();
  if (!fr) return { pass: false, why: 'no animation frame within 3 s' };
  const { S1, I1, TP, loud, over } = fr;
  const num = t => parseFloat(t.replace(MINUS, '-')), em = document.querySelector('.loud .lbar em'), bar = em && em.parentElement.getBoundingClientRect(), er = em && em.getBoundingClientRect();
  const markerAt = bar ? -30 + ((er.left + er.width / 2 - bar.left) / bar.width) * 24 : null, R = 0.051;
  const ok = fr.painted && near(num(S1), loud.s, R) && near(num(I1), loud.i, R) && near(num(TP), loud.tp, R) && /LUFS/.test(unitRow('mLufsS')) && /LUFS/.test(unitRow('mLufsI'))
    && /dBTP/.test(unitRow('mTp')) && over === (loud.tp > -1) && markerAt != null && near(markerAt, -14, 0.5) && /14 LUFS/.test(txt(document.querySelector('.loud .tgt')));
  return { pass: ok, paintedInFrame: fr.painted, shown: { S: S1, I: I1, TP }, meter: { s: loud.s && +loud.s.toFixed(3), i: loud.i && +loud.i.toFixed(3), tp: loud.tp && +loud.tp.toFixed(3) }, tpAmber: over, targetMarkerLufs: markerAt && +markerAt.toFixed(2) };
}
// The findings panel belongs to the Studio mixer: another editor tab takes it (and its highlights) away.
export async function e6PanelFollows() {
  if (!M().mixCheck) return { pass: false, why: 'no measured Check my mix' };
  await demoWith(-32);
  const n0 = M().mixChecks(); $('mixCheckBtn').click(); await M().mixCheckDone(n0);
  const p = $('mixFindings'), shownBefore = !!p && !p.hidden;
  const btn = document.querySelector('#mixFindings li .mfshow'); if (btn) btn.click(); await settle(300);
  const hlBefore = document.querySelectorAll('.ctl.hl').length;
  document.querySelector('#studioETabs .etab[data-ed="grid"]').click(); await settle(400);
  const hiddenAfter = p.hidden, hlAfter = document.querySelectorAll('.hl').length;
  return { pass: shownBefore && hlBefore > 0 && hiddenAfter && hlAfter === 0, shownBefore, highlightsBefore: hlBefore, hiddenAfterTabSwitch: hiddenAfter, highlightsAfter: hlAfter };
}

// The Master reads what the exported FILE measures. Play the demo from the top to its end, Stop; once the
// export's own measurement is in, the displayed integrated loudness equals an independent measurement of the
// rendered file within half the display step (0.05 LU), with no "≈", and the File line is the file.
export async function e2MasterAsExported() {
  const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await openMixer();
  if (!M().loudnessShown || !M().exportMeasured) return { pass: false, why: 'no as-exported Master readout' }; await M().meterReady();
  const sn = snap(), bars = sn.song.reduce((m, v, i) => v != null ? i + 1 : m, 0), dur = bars * 4 * 60 / sn.bpm;
  $('play').click(); await settle(dur * 1000 + 300);
  const beforeStop = { text: txt($('mLufsI')), shown: M().loudnessShown() };
  await stopPlay();
  let ex = null; for (let k = 0; k < 300 && !(ex = M().exportMeasured()); k++) await settle(100);
  await settle(250);
  const shown = M().loudnessShown(), raw = M().loudness(), iText = txt($('mLufsI')), fileText = txt($('mFile'));
  const buf = await S().renderExport(), L = M().dsp.makeLoudness(buf.sampleRate, true); L.push(buf.getChannelData(0), buf.getChannelData(1)); const file = L.read();
  const f1 = v => (v < 0 ? MINUS : '') + Math.abs(v).toFixed(1), num = s => parseFloat(s.replace('≈', '').replace(MINUS, '-'));
  const gap = Math.abs(shown.i - file.i), rawGap = raw.i - file.i;
  const fileLineOk = !!ex && Math.abs(ex.i - file.i) <= 0.02 && Math.abs(ex.tp - file.tp) <= 0.02 && fileText.includes(f1(file.i) + ' LUFS') && fileText.includes(f1(file.tp) + ' dBTP');
  return { pass: !!ex && !shown.approx && !/≈/.test(iText) && gap <= 0.05 && Math.abs(num(iText) - file.i) <= 0.05 && fileLineOk,
    whatTheMasterShows: iText, theFileMeasures: +file.i.toFixed(3), shownMinusFile: +(shown.i - file.i).toFixed(3),
    withoutTheCorrection: +rawGap.toFixed(3), exportSafetyGainDb: +(20 * Math.log10(shown.g)).toFixed(3),
    fileLine: fileText, fileTP: +file.tp.toFixed(3), beforeStop: { text: beforeStop.text, approx: beforeStop.shown.approx } };
}
// Does the engine render one project to the same bytes twice? The default project, three exports in a row in
// one page, each hashed as the 16-bit WAV data encodeWav writes. PASSES while they differ, which is what the
// record says; if an engine ever repeats itself, this fails and the export proof should become a hash again.
export async function e2EngineRepeats() {
  await skipWelcome(); await settle(300);
  const pcm = buf => { const n = buf.length, nc = buf.numberOfChannels, a = new Int16Array(n * nc), ch = [...Array(nc)].map((_, c) => buf.getChannelData(c)); let o = 0;
    for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) { const v = Math.max(-1, Math.min(1, ch[c][i])); a[o++] = Math.trunc(v < 0 ? v * 0x8000 : v * 0x7FFF); } return a; };
  const hash = async a => { const h = await crypto.subtle.digest('SHA-256', a.buffer); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16); };
  const w = []; for (let k = 0; k < 3; k++) w.push(pcm(await S().renderExport()));
  const hs = await Promise.all(w.map(hash)); const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
  const identical = hs.every(h => h === hs[0]);
  return { pass: !identical, identical, wavDataHashes: hs, samplesDiffer: [diff(w[0], w[1]), diff(w[1], w[2]), diff(w[0], w[2])], of: w[0].length,
    rule: 'passes while the engine does NOT repeat its bytes (the record says it does not)' };
}

// ---------------------------------------------------------------------------------------------
// E7: the export places a voice take by the live context's SETTLED output latency. A new context reports
// outputLatency 0 for its first instant, then its real value (measured 2026-09-25: Chromium 16 ms after
// 13-50 ms, WebKit 5.2 ms after 13-66 ms). An export begun in that instant must place the take exactly
// where one begun a second later does, and where the engine's own settled latency says it belongs.
// The break it names: the export reading LAT() before the context has reported its latency.
// Both engines reach the take about 45 ms after the context starts, so the natural run is a race the
// engine sometimes wins (Chromium settled first in the run that showed it; WebKit did not). `holdMs` makes
// it deterministic: the context's reported outputLatency stays 0 for that long, as a slower device's does,
// then reads the engine's real value. That one boundary is simulated; everything else is the shipped path.
async function exportLatencyRun(holdMs) {
  await skipWelcome(); await settle(300);
  // The natural run needs the audio output idle before the app's context is made: Chromium keeps the output open a
  // moment after the runner's clock probe closes its context, and a context made inside that moment knows its latency
  // at once, so the race cannot be seen. From a fresh load the Welcome's Skip gave ~0.8 s; a returning start gives
  // ~0.45 s, and every run of this check could not tell (2026-10-31). 1.5 s more, before the probe's start.
  if (!holdMs) await settle(1500);
  const V = window.__auraVocal; if (!V || !V.audioContext) return { pass: false, why: 'no __auraVocal.audioContext hook' };
  const tk = new AudioBuffer({ length: SR * 4, numberOfChannels: 1, sampleRate: SR }), td = tk.getChannelData(0);
  for (let i = 0; i < td.length; i++) td[i] = 0.25 * Math.sin(2 * Math.PI * 220 * i / SR);
  S().takeInstall(tk, 0);                                        // a take, installed before the live context exists
  // AudioBufferSourceNode carries its own start(when, offset, duration) in both engines; patch where it lives.
  const OAC = window.OfflineAudioContext, P = Object.getOwnPropertyDescriptor(AudioBufferSourceNode.prototype, 'start') ? AudioBufferSourceNode.prototype : AudioScheduledSourceNode.prototype,
    d = Object.getOwnPropertyDescriptor(P, 'start'), starts = [];
  let ac = null, t0 = 0, held = false;
  P.start = function (...a) { if (this.buffer === tk && this.context instanceof OAC) starts.push(a.slice().concat([{ ms: +(performance.now() - t0).toFixed(1), olNow: ac ? ac.outputLatency : null }])); return d.value.apply(this, a); };
  let ol0, early, late, settledOl, base;
  try {
    t0 = performance.now(); ac = V.audioContext();               // the app's live context, this instant
    if (holdMs) { let p = ac, g = null; while (p && !(g = Object.getOwnPropertyDescriptor(p, 'outputLatency'))) p = Object.getPrototypeOf(p);
      if (!g || !g.get) return { pass: false, why: 'this engine has no outputLatency getter to hold' };
      Object.defineProperty(ac, 'outputLatency', { configurable: true, get() { return performance.now() - t0 < holdMs ? 0 : g.get.call(this); } }); held = true; }
    ol0 = ac.outputLatency;
    let n = starts.length; await S().renderExport(); early = starts.slice(n);
    await settle(1000); settledOl = ac.outputLatency; base = ac.baseLatency || 0;
    n = starts.length; await S().renderExport(); late = starts.slice(n);
  } finally { Object.defineProperty(P, 'start', d); if (held) delete ac.outputLatency; }
  if (!early.length && !late.length) return { pass: false, why: 'the probe saw no start() of the take in either export, so it measured nothing', ol0, settledOl };
  // Chromium sometimes reports its latency before this line can read it: then the natural run cannot tell (NOT RUN).
  if (ol0 !== 0) return { pass: false, notRun: true, why: 'the context had already reported its latency (' + ol0 + ' s) when the export began, so this run cannot tell', ol0 };
  if (!(settledOl > 0)) return { pass: false, why: 'the engine never reported an output latency, so the settled value cannot be checked', settledOl };
  // Settled output latency + base latency + the app's stated 20 ms input estimate, Sync at 0. The take starts
  // before musical zero by that much, so it is scheduled at 0 with that offset into the recording.
  const want = settledOl + base + 0.020;
  const ok = s => s.length === 1 && s[0][0] === 0 && Math.abs(s[0][1] - want) < 1e-9;
  return { pass: ok(early) && ok(late), holdMs, ol0, settledOl, base, want, earlyStart: early, lateStart: late,
    earlyOffByMs: early[0] ? +((want - early[0][1]) * 1000).toFixed(3) : null,
    // whether the early export read the latency before the engine reported it: only then can this run tell
    raced: early[0] ? early[0][3].olNow === 0 : null };
}
export async function e7ExportLatency() { return exportLatencyRun(0); }
export async function e7ExportLatencyHeld() { return exportLatencyRun(150); }

// ---------------------------------------------------------------------------------------------
// E8: two named-not-fixed items, fixed on Philip's word (2026-09-25). The breaks they name:
// (1) a rule painting with var(--electric-violet) and no fallback paints nothing, because the token was never
//     defined: the declaration is invalid at computed-value time and the property falls back to its initial
//     value; (2) the header's Vol slider (the Master level) shows no value. Both read off the rendered page.
const VIOLET = 'rgb(141, 43, 255)';   // #8D2BFF: the colour these rules' own rgba(141,43,255,…) companions assume
export async function e8Violet() {
  await skipWelcome(); await settle(300);
  // The seven rules that used the token bare. Each probe is the smallest markup its selector matches; the
  // Apply button is the real one (its rule is `.dr-guide-acts #drApply`).
  const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:0;top:0;width:320px;opacity:0;pointer-events:none;z-index:-1';
  host.innerHTML = '<div class="feel on" data-feel="dreamlike">x</div><div class="feat-card on">x</div>'
    + '<div class="sa-leg"><i class="t"></i></div><div class="sa-lane on">x</div>'
    + '<div class="sa-lane-hd"><div class="ms"><button class="on">M</button></div></div><button class="xloop on">x</button>';
  document.body.appendChild(host);
  const q = s => host.querySelector(s) || document.querySelector(s);
  const probes = [
    ['.feel.on[data-feel="dreamlike"]', '.feel', 'borderTopColor'],
    ['.feat-card:hover,.feat-card.on', '.feat-card', 'borderTopColor'],
    ['.sa-leg i.t', '.sa-leg i.t', 'backgroundColor'],
    ['.sa-lane.on', '.sa-lane', 'borderTopColor'],
    ['.sa-lane-hd .ms button.on', '.ms button', 'borderTopColor'],
    ['.xloop.on', '.xloop', 'borderTopColor'],
    ['.dr-guide-acts #drApply', '.dr-guide-acts #drApply', 'backgroundImage'],
  ];
  const got = probes.map(([rule, sel, prop]) => { const el = q(sel); if (!el) return { rule, pass: false, why: 'no element for ' + sel };
    const v = getComputedStyle(el)[prop]; return { rule, prop, value: v, pass: prop === 'backgroundImage' ? v.includes(VIOLET) : v === VIOLET }; });
  host.remove();
  return { pass: got.every(g => g.pass), rules: got };
}
export async function e8HeaderVol(wantWhere) {
  await skipWelcome(); await settle(300);
  const m = $('master'), out = $('masterVal'), xp = $('xport'), W = innerWidth;
  // Where the Vol slider lives at this width: the shell's header bar, or moved into the More menu or the phone
  // sheet by the header's own fit cascade. A readout that widens the control must not push it out of the bar
  // at a width where it fit before (`wantWhere`, measured on the build before the readout existed).
  const where = el => !el ? 'missing' : el.closest('#msheet') ? 'sheet' : el.closest('.moremenu, .mm-ctrls') ? 'more' : el.closest('#tempoPop') ? 'tempo' : el.closest('#xport') ? 'header' : el.closest('header') ? 'legacy-header' : 'elsewhere';
  const shown = el => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
  const place = { W, sliderWhere: where(m), sliderShown: !!(m && shown(m)), headerOverflowPx: xp ? xp.scrollWidth - xp.clientWidth : null, docW: document.documentElement.scrollWidth, wantWhere: wantWhere || null };
  if (!m) return { pass: false, why: 'no header Vol slider (#master)', place };
  if (!out) return { pass: false, why: 'the header Vol slider has no readout (#masterVal)', place };
  place.readoutWhere = where(out);
  const placeOk = place.readoutWhere === place.sliderWhere && (!wantWhere || place.sliderWhere === wantWhere) && place.docW <= W;
  // Where a person reaches it: the ⋯ menu when the cascade moved the sliders there, the phone sheet on a phone.
  // S7 (13.9.0-rc.5): from 1120 px the sliders live in the tempo popover, opened by the bar's "N BPM" button.
  if (!shown(m)) { const opener = place.sliderWhere === 'more' ? $('moreX') : place.sliderWhere === 'tempo' ? $('tempoBtn') : W < 768 ? $('mMore') : null;
    if (opener) { opener.click(); await settle(300); } place.revealedBy = opener ? opener.id : null; place.revealedWhere = where(m); place.sliderShownAfterReveal = shown(m);
    m.scrollIntoView({ block: 'center' }); await settle(150); }   // the phone sheet scrolls; a person scrolls to Vol
  // Measured on f304607 and on the live 13.8.0-rc.8, NOT caused here: at 1024 the header bar overflows by
  // 118 px, its ⋯ button sits off the right edge, and the ⋯ menu runs 26 px off-screen, cutting Tempo's own
  // readout. So a readout in that menu must be no less visible than Tempo's beside it; how much of it is on
  // screen is reported either way (fullyOnScreen).
  // On screen, hit-testable, and clear of its neighbours (the rest of its row and the other controls beside it).
  const layout = { checked: false };
  if (shown(m)) {
    const H = innerHeight, r = out.getBoundingClientRect(), row = m.closest('.ctrl');
    const vis = b => Math.max(0, Math.min(b.right, W) - Math.max(b.left, 0)) * Math.max(0, Math.min(b.bottom, H) - Math.max(b.top, 0)) / Math.max(1, b.width * b.height);
    const hit = document.elementFromPoint((Math.max(r.left, 0) + Math.min(r.right, W)) / 2, (Math.max(r.top, 0) + Math.min(r.bottom, H)) / 2);
    const tv = $('bpmVal'), tvf = tv && shown(tv) && where(tv) === where(m) ? vis(tv.getBoundingClientRect()) : null;
    Object.assign(layout, { checked: true, rect: [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)],
      visibleFraction: +vis(r).toFixed(3), tempoVisibleFraction: tvf == null ? null : +tvf.toFixed(3), hitsItself: !!(hit && (hit === out || out.contains(hit))), overlaps: [] });
    layout.fullyOnScreen = layout.visibleFraction >= 0.999;
    layout.asVisibleAsTempo = tvf == null ? layout.fullyOnScreen : vis(r) >= tvf - 0.001;
    const near = row ? [...row.children, ...(row.parentElement ? row.parentElement.children : [])] : [];
    for (const el of near) { if (el === out || el === row || el.contains(out)) continue; const b = el.getBoundingClientRect();
      if (b.width && b.height && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top) layout.overlaps.push(el.id || el.className || el.tagName); }
  }
  const layoutOk = layout.checked && layout.hitsItself && !layout.overlaps.length && (layout.fullyOnScreen || layout.asVisibleAsTempo);
  if (place.revealedBy === 'moreX' || place.revealedBy === 'tempoBtn') $(place.revealedBy).click(); else if (place.revealedBy === 'mMore' && $('msheetClose')) $('msheetClose').click(); await settle(200);
  // Its value, from every way the Master level changes (expected strings worked by hand: 20·log10(0.8) = −1.94).
  const vals = { atLoad: txt(out) };
  m.value = '100'; m.dispatchEvent(new Event('input', { bubbles: true })); m.dispatchEvent(new Event('change', { bubbles: true })); await settle(200);
  vals.headerDragTo100 = txt(out);
  const c = ctl('__master', 'vol'); if (c && c.__ctl) { await setCtl(c, M().VOL_MAX); vals.masterStripToMax = txt(out); } else vals.masterStripToMax = 'no Master strip control';
  $('undoX').click(); await settle(400); vals.afterUndo = txt(out);
  $('redoX').click(); await settle(400); vals.afterRedo = txt(out);
  const want = { atLoad: MINUS + '1.9 dB', headerDragTo100: '0.0 dB', masterStripToMax: '+6.0 dB', afterUndo: '0.0 dB', afterRedo: '+6.0 dB' };
  const valuesOk = Object.keys(want).every(k => vals[k] === want[k]);
  return { pass: placeOk && layoutOk && valuesOk, place, layout, vals, want };
}

// ---------------------------------------------------------------------------------------------
// E9: the header at 1024. Measured on f304607, 13.8.0-rc.8 and 16f0cbb: after the header's whole fit cascade
// (actions into ⋯, labels off, sliders into ⋯) the bar is still 118 px too wide (WebKit 119), because the
// dashboard's Key / Meter / Pos chips and Loop (26ee008) joined the middle group, which cannot shrink and which
// the cascade never manages; its ⋯ button then sits off the right edge. The break these name: at 1024 the ⋯
// button, and Tempo, Swing and Vol behind it, cannot be reached by a pointer.
async function headerReach(label) {
  const W = innerWidth, H = innerHeight, xp = $('xport'), mx = $('moreX');
  const onScr = el => { if (!el) return false; const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.left >= 0 && b.right <= W && b.top >= 0 && b.bottom <= H; };
  const hits = el => { const b = el.getBoundingClientRect(), h = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2); return !!(h && (h === el || el.contains(h))); };
  const out = { label, overflowPx: xp.scrollWidth - xp.clientWidth, moreXOnScreen: onScr(mx) };
  out.moreXHit = out.moreXOnScreen && hits(mx);
  const sl = { tempo: $('bpm'), swing: $('swing'), vol: $('master') };
  // S7 (13.9.0-rc.5): from 1120 px the sliders live in the tempo popover, opened by the bar's "N BPM" button.
  out.where = Object.values(sl).some(e => e && e.closest('.moremenu')) ? 'more' : Object.values(sl).some(e => e && e.closest('#tempoPop')) ? 'tempo' : 'header';
  const opener = out.where === 'more' ? mx : out.where === 'tempo' ? $('tempoBtn') : null;
  out.openerHit = !!opener && onScr(opener) && hits(opener);
  let opened = null;
  if (opener && out.openerHit) { opener.click(); await settle(300); opened = opener; out.menuOnScreen = onScr(out.where === 'more' ? $('moremenu') : $('tempoPop')); }
  out.sliders = {}; for (const [k, e] of Object.entries(sl)) { const on = onScr(e); out.sliders[k] = { onScreen: on, hit: on && hits(e) }; }
  out.readouts = { tempo: onScr($('bpmVal')), vol: onScr($('masterVal')) };
  if (opened) { opened.click(); await settle(200); }
  out.ok = out.overflowPx <= 1 && (out.where === 'header' || (out.openerHit && out.menuOnScreen)) && Object.values(out.sliders).every(s => s.onScreen && s.hit) && out.readouts.tempo && out.readouts.vol;
  return out;
}
export async function e9HeaderReach() {
  await skipWelcome(); await settle(500);
  const runs = [await headerReach('after load')];
  // The middle group's content changes with the mode, so the fit must hold after Guided and back to Studio too.
  const g = document.querySelector('#modeSwitch [data-m="guided"]'), s = document.querySelector('#modeSwitch [data-m="studio"]');
  if (g && s) { g.click(); await settle(600); s.click(); await settle(700); runs.push(await headerReach('after Guided and back to Studio')); }
  return { pass: runs.every(r => r.ok), W: innerWidth, runs };
}
// "Nothing else moves", against the build before a change (job option base: '<commit>'; rc.11: the published
// rc.10, 9a9f19d). Until rc.15 everything outside the header bar was held identical too; rc.15 moves the work area on
// purpose, so from rc.15 only the header was held, box for box at 375 and from 1280 up.
// 13.9.0-rc.1 (S5, Philip 2026-11-01): no longer box for box. S5 changes the type (the system font, title case, the
// 11 px floor) and S7 redesigns the bar, so every box in it moves by design. What must hold until S7, at every width:
//  - the same controls: the bar's set and the open ⋯ menu's set, by tag, id and classes, and the Vol slider in the
//    same place (bar or ⋯). The play mode counts as ONE control in either form, and must show in at least one: since
//    rc.11 the bar shows the Loop button or the Loop | Song segment, whichever fits (rc.10 showed both from 1024 up;
//    at 900 S5's narrower title-case text lets the segment fit where rc.10 showed the button; measured 2026-11-01).
//    "Never both" is e11OneModeControl's to hold, not this check's.
//  - the bar's height within 2 px (the job's near: { height: 2 }; the runner compares it with the base build's);
//  - nothing clipped or off screen: every control in the bar and in the open ⋯ menu inside the viewport, inside the
//    bar (or the menu), hit at its centre, its label whole; the wordmark and the save line whole.
// The base build is judged by the same rules, so a fault rc.10 already had shows as a failure too, never as "same".
export async function e9HeaderSame() {
  await skipWelcome(); await settle(600);
  const W = innerWidth, H = innerHeight, xp = $('xport');
  const nm = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).sort().join('.') : '');
  const vis = el => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
  const play = [$('dashLoop'), $('modeSeg')].filter(Boolean), inLoop = e => play.some(l => l === e || l.contains(e));
  const controls = root => [...root.querySelectorAll('button,input,select,[role=button]')].filter(e => vis(e) && !inLoop(e));
  const faults = [];
  const judge = (e, box, where) => {
    const b = e.getBoundingClientRect(), id = where + ' ' + nm(e);
    if (b.left < -0.5 || b.top < -0.5 || b.right > W + 0.5 || b.bottom > H + 0.5) faults.push('off screen: ' + id);
    else if (b.left < box.left - 0.5 || b.top < box.top - 0.5 || b.right > box.right + 0.5 || b.bottom > box.bottom + 0.5) faults.push('outside the ' + where + ': ' + id);
    else { const h = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2); if (!(h && (h === e || e.contains(h)))) faults.push('covered: ' + id + ' by ' + (h ? nm(h) : 'nothing')); }
    if (e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 0.5) faults.push('label cut: ' + id);
  };
  const xb = xp.getBoundingClientRect(), bar = controls(xp);
  bar.forEach(e => judge(e, xb, 'bar'));
  const brand = xp.querySelector('.brand'), bb = brand && brand.getBoundingClientRect();
  for (const t of xp.querySelectorAll('.brand .wordmark, .brand .savescope')) if (vis(t)) {
    const r = t.getBoundingClientRect();
    if (r.right > bb.right + 0.5 || t.scrollWidth > t.clientWidth + 0.5 || r.right > W + 0.5) faults.push('text cut: ' + nm(t)); }
  const where = $('master') && $('master').closest('.moremenu') ? 'more' : 'header';
  let menu = null; const mx = $('moreX');
  if (mx && vis(mx)) { mx.click(); await settle(300); const mm = $('moremenu');
    if (mm && vis(mm)) { const mb = mm.getBoundingClientRect(), mc = controls(mm); mc.forEach(e => judge(e, mb, 'menu')); menu = mc.map(nm).sort(); }
    else faults.push('the ⋯ menu did not open');
    mx.click(); await settle(200); }
  // S7: the bar's popovers hold the sliders and the key, so their controls are judged the same way.
  const pops = {};
  for (const [btn, pop] of [['tempoBtn', 'tempoPop'], ['keyBtn', 'keyPop']]) { const b = $(btn); if (!b || !vis(b)) continue;
    b.click(); await settle(300); const pp = $(pop);
    if (pp && vis(pp)) { const pb = pp.getBoundingClientRect(), pc = controls(pp); pc.forEach(e => judge(e, pb, pop)); pops[pop] = pc.map(nm).sort(); }
    else faults.push('the ' + pop + ' did not open');
    b.click(); await settle(200); }
  const height = Math.round(xb.height);
  const playForms = play.filter(l => xp.contains(l) && vis(l)).length;
  const set = { W, bar: bar.filter(e => !$('moremenu') || !$('moremenu').contains(e)).map(nm).sort(), menu, where, playMode: playForms ? 'shown' : 'missing' };
  if (Object.keys(pops).length) set.popovers = pops;   // the S7 bar only (from 1120 px); below it the set is as before
  return { pass: faults.length === 0, key: await sha16(JSON.stringify(set)), near: { height }, W, faults, counts: { bar: set.bar.length, menu: menu ? menu.length : 0 }, set };
}

// ---------------------------------------------------------------------------------------------
// E10 (rc.10): the header from 768 px up to 1280, with room to spare. Measured on 13.8.0-rc.9 (Chromium):
// from 768 to 1000 px the bar is 24-153 px too wide after every cascade step (the header scrolls sideways
// there, by design below 1120, so ⋯ was out of view); at 1024 it fits only by spilling 20 px into its own
// padding, 1 px from the edge. The breaks these name: a control in the bar is out of view or covered, or 24 px
// more content (a font that renders wider than the one the bar was fitted with) pushes the right-hand buttons
// out of the bar's content box. 1280 and up are frozen by Philip's word (1280 has 9 px) and not asked for here.
async function headerRoomCheck(label) {
  const W = innerWidth, H = innerHeight, xp = $('xport'), cs = getComputedStyle(xp), xr = xp.getBoundingClientRect();
  const innerL = xr.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft), innerR = xr.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight);
  const vis = e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
  const rightKids = [...$('xright').children].filter(vis), last = rightKids[rightKids.length - 1];
  const em = $('emblem'), eb = em.getBoundingClientRect(), brand = xp.querySelector('.brand').getBoundingClientRect();
  const ctrls = [...xp.querySelectorAll('button,input,select')].filter(vis);
  const unreachable = ctrls.filter(e => { const b = e.getBoundingClientRect(), h = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2);
    return !(h && (h === e || e.contains(h))) || b.left < 0 || b.right > W || b.top < 0 || b.bottom > H; }).map(e => e.id || e.textContent.trim().slice(0, 12));
  // The brand's wordmark and save line have no ellipsis: squeezed, they spill past the brand. Outside the tight
  // step they must stay whole; this is what "room" means for the brand (the project name ellipsizes by design).
  const cut = [...xp.querySelectorAll('.brand .wordmark, .brand .savescope')].filter(vis).filter(e => e.getBoundingClientRect().right > brand.right + 0.5 || e.scrollWidth > e.clientWidth + 0.5).map(e => e.className);
  // The room itself, from each group's natural width (max-content counts margins and gaps; a control squeezed
  // below its label does not hide the shortfall). The brand is owed whole unless it has already given up its
  // wordmark and save line, when only the emblem is owed (the project name ellipsizes by design).
  const natural = el => { const w = el.style.width; el.style.width = 'max-content'; const r = el.getBoundingClientRect().width; el.style.width = w; return r; };
  const brandEl = xp.querySelector('.brand'), shown = sel => { const e = xp.querySelector(sel); return !!e && vis(e); };
  const brandOwed = (shown('.brand .wordmark') || shown('.brand .savescope')) ? natural(brandEl) : eb.width + (parseFloat(getComputedStyle(brandEl).columnGap) || 0);
  const room = (innerR - innerL) - (brandOwed + natural($('xmid')) + natural($('xright')) + 2 * parseFloat(cs.columnGap));
  const squeezed = ctrls.filter(e => e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 0.5).map(e => e.id || e.textContent.trim().slice(0, 12));
  const out = { label, roomPx: Math.round(room * 10) / 10, overflowPx: xp.scrollWidth - xp.clientWidth, scrolledPx: xp.scrollLeft, brandTextCut: cut, squeezed,
    rightEdgeInsideContentBoxBy: last ? Math.round(innerR - last.getBoundingClientRect().right) : null,
    emblemWhole: eb.width > 0 && eb.left >= brand.left - 0.5 && eb.right <= brand.right + 0.5 && eb.left >= innerL - 0.5,
    controls: ctrls.length, unreachable };
  out.ok = out.overflowPx <= 1 && out.scrolledPx === 0 && out.rightEdgeInsideContentBoxBy !== null && out.rightEdgeInsideContentBoxBy >= 0 && out.emblemWhole && !unreachable.length && !cut.length && !squeezed.length && (label.startsWith('with 24') || room >= 24);
  return out;
}
export async function e10HeaderRoom() {
  await skipWelcome(); await settle(600);
  const runs = [await headerRoomCheck('after load')];
  // 24 px more content than the bar was fitted with: an inert spacer in the middle group, then the same checks.
  const sp = document.createElement('span'); sp.setAttribute('aria-hidden', 'true'); sp.style.cssText = 'display:inline-block;flex:none;width:24px;height:1px';
  $('xmid').appendChild(sp); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  runs.push(await headerRoomCheck('with 24 px more content')); sp.remove(); await settle(200);
  const g = document.querySelector('#modeSwitch [data-m="guided"]'), s = document.querySelector('#modeSwitch [data-m="studio"]');
  if (g && s) { g.click(); await settle(600); s.click(); await settle(700); runs.push(await headerRoomCheck('after Guided and back to Studio')); }
  return { pass: runs.every(r => r.ok), W: innerWidth, runs };
}
// The bar's content can grow after it was fitted, with its box unchanged (no resize): a longer project name, a
// longer key, the save line appearing on the switch to Studio. Here a long name, written into the header by the
// app itself (one real edit repaints it), must leave the same room as any other state.
export async function e10HeaderRenamed() {
  await skipWelcome(); await settle(600);
  const before = await headerRoomCheck('before a long name');
  S().setProjectName('A song with a much longer project name');   // past the 28ch cap: the brand grows to its maximum
  const c = ctl('melody', 'vol'); if (!c || !c.__ctl) return { pass: false, why: 'no Melody fader to make an edit with', before };
  await setCtl(c, 80); await settle(500);
  const shownName = txt($('projName')), after = await headerRoomCheck('after a long name');
  return { pass: before.ok && after.ok && shownName.startsWith('A song'), shownName, runs: [before, after] };
}
// Every width from 1279 down to 768 on one page, resized as a window is dragged. Fixed test widths miss the bands
// just below each step of the fit, where the room is tightest (a margin-blind measurement left 17-23 px at
// 1163-1167 and 1239-1243 and passed every fixed width); this looks at all of them.
async function roomWithSpacer() {
  const a = await headerRoomCheck('w' + innerWidth);
  const sp = document.createElement('span'); sp.setAttribute('aria-hidden', 'true'); sp.style.cssText = 'display:inline-block;flex:none;width:24px;height:1px';
  $('xmid').appendChild(sp); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const b = await headerRoomCheck('with 24 px more content'); sp.remove();
  const modes = modeControlsShown();   // rc.11: one mode control at every width
  return { W: innerWidth, ok: a.ok && b.ok && modes.length === 1, room: a.roomPx, modes, a, b };
}
export async function e10SweepStart() { await skipWelcome(); await settle(600); window.__e10sweep = []; return { pass: true }; }
export async function e10SweepPoint() { window.__e10sweep.push(await roomWithSpacer()); return { pass: true }; }
export async function e10SweepEnd() {
  const pts = window.__e10sweep || [], bad = pts.filter(p => !p.ok), least = pts.reduce((m, p) => (p.room < m.room ? p : m), { room: Infinity });
  return { pass: pts.length >= 129 && !bad.length, widths: pts.length, smallestRoom: { px: least.room, at: least.W },
    failing: bad.slice(0, 12).map(p => ({ W: p.W, room: p.room, modeControls: p.modes, after: p.a.ok ? null : p.a, withSpacer: p.b.ok ? null : p.b })) };
}

// ---------------------------------------------------------------------------------------------
// E11 (rc.11): one play-mode setting, and the controls that show it. `mode` is the truth ('pattern' = Loop,
// 'song' = Song). Loop | Song and the dashboard's Loop button both set it; on rc.10 only the Loop button
// repainted both, so a click on Loop | Song (or Studio opening, which forces Song) left the Loop button showing
// the old state. The break it names: either control disagreeing with the mode.
const modeTruth = () => (S().playMode ? S().playMode() : (document.querySelector('#modeSeg button.on') || {}).dataset?.mode);
function modeAgreement(label) {
  const m = modeTruth(), segOn = (document.querySelector('#modeSeg button.on') || {}).dataset?.mode, loop = $('dashLoop');
  const loopPressed = loop ? loop.getAttribute('aria-pressed') === 'true' : null, loopOn = loop ? loop.classList.contains('on') : null;
  const l7 = $('loopX'), l7Pressed = l7 ? l7.getAttribute('aria-pressed') === 'true' : null, l7On = l7 ? l7.classList.contains('on') : null;   // S7's Loop
  const ok = !!m && segOn === m && (!loop || (loopPressed === (m === 'pattern') && loopOn === (m === 'pattern')))
    && (!l7 || (l7Pressed === (m === 'pattern') && l7On === (m === 'pattern')));
  return { label, mode: m, segmentShows: segOn, loopButtonPressed: loopPressed, loopButtonLit: loopOn, barLoopPressed: l7Pressed, barLoopLit: l7On, ok };
}
export async function e11LoopSync() {
  await skipWelcome(); await settle(500);
  const seg = m => document.querySelector(`#modeSeg button[data-mode="${m}"]`), steps = [modeAgreement('after load')];
  seg('pattern').click(); await settle(150); steps.push(modeAgreement('Loop | Song → Loop'));
  seg('song').click(); await settle(150); steps.push(modeAgreement('Loop | Song → Song'));
  $('dashLoop').click(); await settle(150); steps.push(modeAgreement('Loop button on'));
  if ($('loopX')) { $('loopX').click(); await settle(150); steps.push(modeAgreement('the bar\'s Loop off')); $('loopX').click(); await settle(150); steps.push(modeAgreement('the bar\'s Loop on')); }
  const g = document.querySelector('#modeSwitch [data-m="guided"]'), s = document.querySelector('#modeSwitch [data-m="studio"]');
  g.click(); await settle(500); s.click(); await settle(600); steps.push(modeAgreement('Guided and back to Studio (forces Song)'));
  const bar7 = !$('loopX') || (steps[4].mode === 'song' && steps[5].mode === 'pattern');
  return { pass: steps.every(x => x.ok) && steps[1].mode === 'pattern' && steps[2].mode === 'song' && steps[3].mode === 'pattern' && bar7, steps };
}
// One control for the mode at a time in the Studio header: Loop | Song where it fits, the compact Loop button
// where it does not (the header's fit swaps them). Two controls for one setting is what let them disagree.
function modeControlsShown() { const shown = e => !!e && e.getBoundingClientRect().width > 0; return ['modeSeg', 'dashLoop', 'loopX'].filter(id => shown($(id))); }
export async function e11OneModeControl() {
  await skipWelcome(); await settle(600);
  const shown = modeControlsShown(), a = modeAgreement('at this width');
  return { pass: shown.length === 1 && a.ok, W: innerWidth, shown, agreement: a };
}

// ---------------------------------------------------------------------------------------------
// E12 (rc.12): the singer's vocals, kept. Stage 1: three vocal tracks — Lead (the existing Vocals channel),
// Double and Harmony — each with its own mixer strip, and a new recording replaces only the selected track's
// take. The break it names: one take slot, so a second recording wiped the first.
// A mono 16-bit WAV blob, the kind of thing the recorder hands over when Stop is pressed.
export function e12Tone(freq, sec, amp) {
  const sr = 48000, n = Math.round(sr * sec), b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(amp * 32767 * Math.sin(2 * Math.PI * freq * i / sr)), true);
  return new Blob([b], { type: 'audio/wav' });
}
export const e12Hash = id => { const b = S().voxBuffer && S().voxBuffer(id); return b ? fnv(b.getChannelData(0)) + ':' + b.length : null; };
export async function e12Tracks() {
  await skipWelcome(); await settle(400);
  if (!S().voxTracks) return { pass: false, why: 'no vocal tracks yet (no voxTracks hook)' };
  const ids = S().voxTracks().map(t => t.id);
  const rec = async (id, blob) => { S().voxSelect(id); await S().recordFromBlob(blob); await settle(200); return e12Hash(id); };
  const A = await rec('vocals', e12Tone(220, 2, .3)), B = await rec('double', e12Tone(330, 2, .3)), C = await rec('harmony', e12Tone(440, 2, .3));
  const afterThree = ids.map(e12Hash);
  const D = await rec('double', e12Tone(550, 2, .3));
  const afterRedo = ids.map(e12Hash);
  // the selector: which track is active, which hold a take
  const selector = [...document.querySelectorAll('#voxTrack button')].map(b => ({ vox: b.dataset.vox, on: b.classList.contains('on'), has: b.classList.contains('has') }));
  // playing takes plays the whole stack
  const pt = $('playTake'); pt.click(); await settle(300); const live = S().takeLive(); pt.click(); await settle(200);
  // each track has its own mixer strip, and the Double fader moves only Double
  await openMixer(); M().ensureAudio(); await settle(300);
  const strips = ['vocals', 'double', 'harmony'].map(g => !!document.querySelector(`.ctl[data-g="${g}"][data-k="vol"]`) && !!document.querySelector(`.strip[data-g="${g}"] .mb`));
  await setCtl(ctl('double', 'vol'), 50);
  // The live gain moves on an 8 ms ramp that advances only while the audio thread renders: wait for it (up to 2 s)
  // rather than read it once after a fixed pause, and say what the fader and the node held if it never arrives.
  const settled = () => Math.abs(M().node('double').gain - 0.5 * Math.SQRT2) < 1e-3 && Math.abs(M().node('vocals').gain - Math.SQRT2) < 1e-3;
  const g0 = performance.now(); while (!settled() && performance.now() - g0 < 2000) await settle(25);
  const gains = { double: M().node('double').gain, lead: M().node('vocals').gain, doubleFader: M().mixOf('double').vol, waitedMs: Math.round(performance.now() - g0) };
  // every track is in the export: muting Double changes the file by far more than the engine's own variation
  const a = await S().renderExport(); document.querySelector('.strip[data-g="double"] .mb').click(); await settle(250); const b = await S().renderExport();
  let ss = 0, n = 0; for (let ch = 0; ch < 2; ch++) { const x = a.getChannelData(ch), y = b.getChannelData(ch); for (let i = 0; i < Math.min(x.length, y.length); i++) { const d = x[i] - y[i]; ss += d * d; n++; } }
  const doubleInExportRms = Math.sqrt(ss / n);
  const pass = ids.join() === 'vocals,double,harmony' && !!(A && B && C) && new Set([A, B, C]).size === 3
    && afterThree.join() === [A, B, C].join() && D !== B && afterRedo.join() === [A, D, C].join()
    && selector.length === 3 && selector.filter(s => s.on).map(s => s.vox).join() === 'double' && selector.every(s => s.has)
    && live.tracks.join() === 'vocals,double,harmony' && live.sources >= 3
    && strips.every(Boolean) && Math.abs(gains.double - 0.5 * Math.SQRT2) < 1e-3 && Math.abs(gains.lead - Math.SQRT2) < 1e-3
    && doubleInExportRms > 1e-3;
  return { pass, ids, takes: { A, B, C, D }, afterThree, afterRedo, selector, live, strips, gains, doubleInExportRms: +doubleInExportRms.toExponential(2) };
}
// The two new strips must not cost the no-scroll mixer (E4). The Lead strip keeps its place; an arrow on it shows
// Double and Harmony beside it, and only one group (Drums or the vocals) is open at a time, so the widest state is
// still the one E4 already measures. Every visible strip's fader, value, M and S must be hit-testable.
export async function e12MixerFits() {
  await openMixer(); await settle(300);
  const host = $('studioEdHost'), strips = $('strips'), mx = $('mixer');
  const hitOk = el => { if (!el) return false; const r = el.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false;
    const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!h && (h === el || el.contains(h)); };
  const state = () => { const vis = [...mx.querySelectorAll('.strip')].filter(s => s.getBoundingClientRect().width > 0), bad = [];
    vis.forEach(s => { const id = s.dataset.g; [['thumb', '.fz .ctl .ctl-thumb'], ['M', '.btns .mb'], ['S', '.btns .sb']].forEach(([k, q]) => { if (id === '__master' && k === 'S') return; if (!hitOk(s.querySelector(q))) bad.push(id + ':' + k); }); });
    return { strips: vis.map(s => s.dataset.g), bad, noScroll: host.scrollHeight <= host.clientHeight + 1 && strips.scrollWidth <= strips.clientWidth + 1, stripsScroll: [strips.scrollWidth, strips.clientWidth] }; };
  const x = $('mixVoxX'); if (!x) return { pass: false, why: 'no Double/Harmony expander on the Lead strip (#mixVoxX)' };
  const closed = state();
  x.click(); await settle(250); const voxOpen = state();
  document.querySelector('.strip.grp .grp-x').click(); await settle(250); const drumsOpen = state();
  const order = voxOpen.strips.filter(g => ['vocals', 'double', 'harmony'].includes(g)).join();
  const pass = closed.strips.includes('vocals') && !closed.strips.includes('double') && !closed.strips.includes('harmony') && closed.noScroll && !closed.bad.length
    && order === 'vocals,double,harmony' && voxOpen.noScroll && !voxOpen.bad.length
    && drumsOpen.strips.includes('kick') && !drumsOpen.strips.includes('double') && drumsOpen.noScroll && !drumsOpen.bad.length;
  return { pass, W: innerWidth, closed, voxOpen, drumsOpen };
}

// Stage 2: the takes are kept. On this device (IndexedDB, beside the autosave, never in it), in the .aura file,
// and with a project in Recents. Stored as 16-bit WAV, so what comes back is the recording quantised to 16 bits:
// the expected values below are worked out here, independently, from the audio the app decoded.
const e12Q = buf => { const out = []; for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c), q = new Float32Array(d.length);
  // `+ 0`: Math.round of a tiny negative sample is -0, which an integer sample cannot hold; the round trip gives +0.
  // rc.17: the store is 24-bit (it was 16), so a take comes back quantised to 24 bits.
  for (let i = 0; i < d.length; i++) q[i] = Math.max(-8388608, Math.min(8388607, Math.round(d[i] * 8388608))) / 8388608 + 0; out.push(fnv(q)); } return out.join('/'); };
const e12Shape = id => { const b = S().voxBuffer(id); if (!b) return null; S().voxSelect(id);
  return { q: e12Q(b), ch: b.numberOfChannels, len: b.length, sr: b.sampleRate, head: +S().takeHeadSec().toFixed(6), clips: JSON.stringify(S().takeClips()) }; };
const e12Got = id => { const b = S().voxBuffer(id); if (!b) return null; S().voxSelect(id);
  const q = []; for (let c = 0; c < b.numberOfChannels; c++) q.push(fnv(b.getChannelData(c)));
  return { q: q.join('/'), ch: b.numberOfChannels, len: b.length, sr: b.sampleRate, head: +S().takeHeadSec().toFixed(6), clips: JSON.stringify(S().takeClips()) }; };
async function e12ThreeTakes() {
  const rec = async (id, f, head) => { S().voxSelect(id); await S().recordFromBlob(e12Tone(f, 2, .3), head); await settle(150); };
  await rec('vocals', 220, 0.25); await rec('double', 330, 0.5); await rec('harmony', 440, 0);
  S().voxSelect('double'); S().takeSplit(1.0); await settle(100);                 // Double carries an edit
  S().voxSelect('vocals'); await settle(100);
}
// These checks run in the Studio dashboard at 1440, where the notice a singer sees is the left panel's (e12NoticeWhere
// covers the other layouts). Declared as a function so it can use e12OnScreen, defined further down.
async function e12Notice() { return e12OnScreen($('voxNoticeShell')); }
const e12NoticeText = () => txt($('voxNoticeShell'));
export async function e12PersistSetup() {
  await skipWelcome(); await settle(400);
  if (!S().voxSaved) return { pass: false, why: 'takes are not saved on this device yet (no voxSaved hook)' };
  await e12ThreeTakes();
  await openMixer(); await setCtl(ctl('double', 'vol'), 80); await settle(200);  // a Double mixer setting, saved with the project
  await S().voxSaved();
  const expect = {}; for (const id of ['vocals', 'double', 'harmony']) expect[id] = e12Shape(id);
  S().voxSelect('vocals');
  sessionStorage.setItem('e12expect', JSON.stringify(expect));
  return { pass: Object.values(expect).every(Boolean), expect };
}
export async function e12PersistCheck() {
  await skipWelcome(); await settle(400);
  if (!S().voxReady) return { pass: false, why: 'no voxReady hook' };
  await S().voxReady(); await settle(200);
  const expect = JSON.parse(sessionStorage.getItem('e12expect') || '{}'), got = {}, same = {};
  for (const id of ['vocals', 'double', 'harmony']) { got[id] = e12Got(id); same[id] = !!got[id] && JSON.stringify(got[id]) === JSON.stringify(expect[id]); }
  S().voxSelect('vocals');
  const doubleVol = M().mixOf('double').vol, auto = S().autosaveRaw();
  const autosaveClean = auto.length < 200000 && !/UklGR|RIFF/.test(auto), noticeAfterReload = await e12Notice();
  const pass = Object.values(same).every(Boolean) && doubleVol === 80 && autosaveClean && noticeAfterReload;
  return { pass, same, got, expect, doubleVol, autosaveBytes: auto.length, autosaveClean, noticeAfterReload };
}
export async function e12AuraFile() {
  await skipWelcome(); await settle(400);
  if (!S().voxClearAll) return { pass: false, why: 'no voxClearAll hook' };
  const shareBefore = S().shareData();
  await e12ThreeTakes();
  const expect = {}; for (const id of ['vocals', 'double', 'harmony']) expect[id] = e12Shape(id);
  S().voxSelect('vocals');
  const shareAfter = S().shareData(), f = S().buildFile('QA takes', false);
  const file = { schema: f.schemaVersion, embedded: f.mediaPersistence && f.mediaPersistence.vocalTakesEmbedded, has: f.content && f.content.hasVocalTakes,
    tracks: ((f.media && f.media.vocalTakes) || []).map(t => t.track).join(), note: f.note };
  const plain = JSON.parse(JSON.stringify(f)); delete plain.media;              // the same project with no takes in it
  plain.mediaPersistence = { vocalTakesEmbedded: false, importedAudioEmbedded: false }; plain.content = Object.assign({}, plain.content, { hasVocalTakes: false }); plain.schemaVersion = 3;
  const o1 = S().openFile(plain, 'plain.aura'); await settle(200);
  const afterPlain = ['vocals', 'double', 'harmony'].map(id => !!S().voxBuffer(id));
  const o2 = S().openFile(JSON.parse(JSON.stringify(f)), 'QA takes.aura'); await settle(300);
  const got = {}, same = {}; for (const id of ['vocals', 'double', 'harmony']) { got[id] = e12Got(id); same[id] = !!got[id] && JSON.stringify(got[id]) === JSON.stringify(expect[id]); }
  S().voxSelect('vocals');
  const pass = file.schema === 6 && file.embedded === true && file.has === true && file.tracks === 'vocals,double,harmony'   // rc.17: 6, the takes are 24-bit
    && shareAfter === shareBefore && !/UklGR/.test(shareAfter)
    && !!(o1 && o1.ok) && afterPlain.every(x => !x) && !!(o2 && o2.ok) && Object.values(same).every(Boolean);
  return { pass, file, shareUnchanged: shareAfter === shareBefore, shareBytes: shareAfter.length, opened: [o1, o2], afterPlain, same, got, expect };
}
export async function e12StorageNotice() {
  await skipWelcome(); await settle(400);
  if (!S().saveProjectNow) return { pass: false, why: 'no saveProjectNow hook' };
  const st = navigator.storage, orig = st && st.persist; let calls = 0;
  if (orig) st.persist = function () { calls++; return orig.call(st); };
  const before = await e12Notice();
  S().voxSelect('double'); await S().recordFromBlob(e12Tone(330, 2, .3), 0); await S().voxSaved(); await settle(200);
  const store = S().voxStorage(), afterTake = await e12Notice(), noticeText = e12NoticeText();
  const saved = await S().saveProjectNow('QA notice'); await settle(300); const afterDownload = await e12Notice();
  S().takeSplit(1.0); await S().voxSaved(); await settle(200); const afterEdit = await e12Notice();
  if (orig) st.persist = orig;
  const persistAsked = orig ? calls >= 1 : store.persist === 'unavailable';
  const pass = !before && afterTake && /download/i.test(noticeText) && persistAsked && ['granted', 'not granted', 'unavailable'].includes(store.persist)
    && !!saved && !afterDownload && afterEdit;
  return { pass, persistCalls: calls, persistApi: !!orig, store, noticeText, before, afterTake, afterDownload, afterEdit, saved };
}
export async function e12Recents() {
  await skipWelcome(); await settle(400);
  if (!S().resumeRecentAt) return { pass: false, why: 'no resumeRecentAt hook' };
  await e12ThreeTakes();
  const expect = {}; for (const id of ['vocals', 'double', 'harmony']) expect[id] = e12Shape(id);
  S().voxSelect('vocals');
  await S().saveProjectNow('QA recent'); await S().voxSaved();
  S().newProjectNow(); await S().voxSaved(); await settle(200);
  const afterNew = ['vocals', 'double', 'harmony'].map(id => !!S().voxBuffer(id));
  const ok = await S().resumeRecentAt(0); await S().voxReady(); await settle(300);
  const got = {}, same = {}; for (const id of ['vocals', 'double', 'harmony']) { got[id] = e12Got(id); same[id] = !!got[id] && JSON.stringify(got[id]) === JSON.stringify(expect[id]); }
  S().voxSelect('vocals');
  return { pass: afterNew.every(x => !x) && !!ok && Object.values(same).every(Boolean), afterNew, reopened: ok, same, got, expect };
}

// Found in review, before any of this ran: a project's takes must survive everything Recents does to it.
// The store is read directly here (not through the app), and a store that cannot be opened fails the test.
// It never creates the database: an open that would create it is aborted, so the app's own first open still
// builds the store (a helper that created an empty database first would break every save after it).
function e12Db() { return new Promise(res => { const r = indexedDB.open('aura-media');
  r.onupgradeneeded = () => r.transaction.abort(); r.onsuccess = () => res(r.result); r.onerror = () => res(null); }); }
async function e12DbKeys(prefix) {
  const db = await e12Db(); if (!db) return { opened: false, store: false, keys: [] };
  if (!db.objectStoreNames.contains('takes')) { db.close(); return { opened: true, store: false, keys: [] }; }
  const keys = await new Promise((res, rej) => { const q = db.transaction('takes').objectStore('takes').getAllKeys(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  db.close(); return { opened: true, store: true, keys: keys.map(String).filter(k => k.startsWith(prefix)) };
}
async function e12DbGet(key) {
  const db = await e12Db(); if (!db || !db.objectStoreNames.contains('takes')) { if (db) db.close(); return undefined; }
  const v = await new Promise((res, rej) => { const q = db.transaction('takes').objectStore('takes').get(key); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  db.close(); return v;
}
const e12DoubleOnly = async () => { S().voxSelect('double'); await S().recordFromBlob(e12Tone(330, 2, .3), 0.5); await settle(150);
  const expect = e12Shape('double'); S().voxSelect('vocals'); return expect; };          // Lead, the selected track, stays empty
const e12Recent = name => JSON.parse(localStorage.getItem('aura-recent') || '[]').find(r => r.name === name);
// A project that falls off Recents and is then saved again under the same name gets its audio written again.
export async function e12RecentsResave() {
  await skipWelcome(); await settle(400);
  if (!S().resumeRecentAt) return { pass: false, why: 'no resumeRecentAt hook' };
  const expect = await e12DoubleOnly();
  await S().saveProjectNow('QA A'); await S().voxSaved();
  for (const n of ['QA B', 'QA C', 'QA D', 'QA E', 'QA F']) { await S().saveProjectNow(n); await S().voxSaved(); }
  const dropped = await e12DbKeys('recent:QA A|');                                     // A fell off the list, its takes with it
  await S().saveProjectNow('QA A'); await S().voxSaved();                             // then saved again, the same takes
  const resaved = await e12DbKeys('recent:QA A|');
  S().newProjectNow(); await S().voxSaved(); await settle(200);
  const ok = await S().resumeRecentAt(0); await S().voxReady(); await settle(300);
  const got = e12Got('double'); S().voxSelect('vocals');
  const back = !!got && JSON.stringify(got) === JSON.stringify(expect);
  return { pass: dropped.store && dropped.keys.length === 0 && resaved.keys.length === 2 && !!ok && back,
    keysWhenDropped: dropped.keys, keysWhenResaved: resaved.keys, reopened: ok, back, got, expect };
}
// Removing a project from Recents removes its takes from the device.
export async function e12RecentsRemove() {
  await skipWelcome(); await settle(400);
  if (!S().resumeRecentAt) return { pass: false, why: 'no resumeRecentAt hook' };
  await e12DoubleOnly(); await S().saveProjectNow('QA A'); await S().voxSaved();
  const before = await e12DbKeys('recent:QA A|');
  document.getElementById('recentX').click(); await settle(250);
  const row = [...document.querySelectorAll('#recentList .recentrow')].find(r => (r.querySelector('b') || {}).textContent === 'QA A');
  const btn = row && row.querySelector('button.del'); if (btn) btn.click();
  await S().voxSaved(); await settle(300);
  const after = await e12DbKeys('recent:QA A|'), listed = !!e12Recent('QA A');
  const close = document.getElementById('recentClose'); if (close) close.click();
  return { pass: before.keys.length === 2 && !!btn && !listed && after.store && after.keys.length === 0,
    keysBefore: before.keys, removeClicked: !!btn, stillListed: listed, keysAfter: after.keys };
}
// The Recents entry says the takes are kept when any track holds one, not only the selected track.
export async function e12RecentsLabel() {
  await skipWelcome(); await settle(400);
  if (!S().resumeRecentAt) return { pass: false, why: 'no resumeRecentAt hook' };
  await e12DoubleOnly(); await S().saveProjectNow('QA A'); await S().voxSaved();
  const entry = e12Recent('QA A') || {};
  document.getElementById('recentX').click(); await settle(250);
  const row = [...document.querySelectorAll('#recentList .recentrow')].find(r => (r.querySelector('b') || {}).textContent === 'QA A');
  const note = row ? txt(row.querySelector('.nomedia')) : '';
  const close = document.getElementById('recentClose'); if (close) close.click();
  return { pass: !!(entry.media && entry.media.vocals) && /kept/i.test(note), media: entry.media, note };
}
// The notice follows what happened, not the wall clock: an edit after a download is unfiled even if the
// system clock has just been set back (a time sync can do that).
export async function e12FiledClockBack() {
  await skipWelcome(); await settle(400);
  if (!S().saveProjectNow) return { pass: false, why: 'no saveProjectNow hook' };
  S().voxSelect('vocals'); await S().recordFromBlob(e12Tone(220, 2, .3), 0); await S().voxSaved(); await settle(150);
  S().saveProjectNow('QA clock'); await settle(200);
  const filed = S().voxStorage().unfiled.slice(), realNow = Date.now, t0 = realNow();
  let afterEdit = null;
  Date.now = () => t0 - 60000;
  try { S().takeSplit(1.0); afterEdit = S().voxStorage().unfiled.slice(); } finally { Date.now = realNow; }
  await S().voxSaved(); await settle(200);
  const shown = await e12Notice();
  return { pass: filed.length === 0 && !!afterEdit && afterEdit.length === 1 && shown, filedAfterDownload: filed, unfiledAfterEdit: afterEdit, noticeShown: shown };
}

// A .aura file is input from outside: damaged clip data in it is cleaned to what the editor itself allows
// (positions finite, a part inside its recording, gain 0-4, rate 0.25-4, fades >= 0, envelope points in range,
// ids unique), a part that cannot be placed is dropped, and the file still opens and renders.
export async function e12FileDamagedClips() {
  await skipWelcome(); await settle(400);
  if (!S().voxClearAll) return { pass: false, why: 'no voxClearAll hook' };
  S().voxSelect('double'); await S().recordFromBlob(e12Tone(330, 2, .3), 0.5); await settle(150);
  S().voxSelect('harmony'); await S().recordFromBlob(e12Tone(440, 2, .3), 0.5); await settle(150); S().voxSelect('vocals');
  const f = JSON.parse(JSON.stringify(S().buildFile('QA damaged', false))), t = f.media.vocalTakes.find(x => x.track === 'double'),
    h = f.media.vocalTakes.find(x => x.track === 'harmony');
  h.clips = 'not a list'; h.head = Infinity; h.seq = Infinity;                               // Harmony: no usable edits, a head and seq that are not numbers
  t.clips = [{ id: 1, from: 'x', to: 1, at: 0, gain: 1 },                                   // position not a number: dropped
    { id: 2, from: 1.5, to: 0.5, at: 0, gain: 1 },                                          // ends before it starts: dropped
    { id: 3, from: 0, to: 99, at: 0.2, gain: -3, fadeIn: -1, rate: 9, env: [{ t: 2, v: 5 }, { t: 'a', v: 1 }, null] },
    null, { id: 3, from: 0.5, to: 1, at: 1 },                                               // a duplicate id
    { id: 6, from: 0, to: 1, at: NaN }, { id: 7, from: 0, to: Infinity, at: 0 }];
  const o = S().openFile(f, 'QA damaged.aura'); await settle(300);
  const b = S().voxBuffer('double'), dur = b ? b.duration : 0; S().voxSelect('double'); const clips = S().takeClips(); S().voxSelect('vocals');
  const num = x => typeof x === 'number' && Number.isFinite(x);
  const ids = clips.map(c => c.id), sane = clips.length === 2 && new Set(ids).size === 2 && ids.every(i => Number.isInteger(i) && i > 0)
    && clips.every(c => [c.from, c.to, c.at, c.gain, c.fadeIn, c.fadeOut].every(num) && c.from >= 0 && c.to <= dur + 1e-9 && c.from < c.to
      && c.gain >= 0 && c.gain <= 4 && c.fadeIn >= 0 && c.fadeOut >= 0 && (c.rate == null || (c.rate >= 0.25 && c.rate <= 4))
      && (c.env == null || c.env.every(p => num(p.t) && num(p.v) && p.t >= 0 && p.t <= 1 && p.v >= 0 && p.v <= 2)));
  S().voxSelect('harmony'); const hHead = S().takeHeadSec(), hClips = S().takeClips(); S().voxSelect('vocals');
  const harmonyOk = hHead === 0 && hClips.length === 1 && num(hClips[0].at) && Number.isInteger(hClips[0].id) && hClips[0].id > 0;
  let rendered = false, err = null; try { const r = await S().renderExport(); rendered = !!r && r.length > 0; } catch (e) { err = String(e); }
  return { pass: !!(o && o.ok) && sane && harmonyOk && rendered, opened: o, dur, clips, harmony: { head: hHead, clips: hClips }, rendered, err };
}
// A new recording is written to the device at once, not after a timer; and an edit still waiting on its timer
// is written when the page is being hidden or closed.
export async function e12SavedAtStop() {
  await skipWelcome(); await settle(400);
  if (!S().voxSaved) return { pass: false, why: 'no voxSaved hook' };
  S().voxSelect('double'); await S().recordFromBlob(e12Tone(330, 2, .3), 0.5);
  let t0 = performance.now(), keys = [];
  while (performance.now() - t0 < 200) { keys = (await e12DbKeys('current|double|')).keys; if (keys.length === 2) break; await settle(10); }
  const atStopMs = Math.round(performance.now() - t0);
  await S().voxSaved(); await settle(100);
  S().takeSplit(1.0); window.dispatchEvent(new Event('pagehide'));
  t0 = performance.now(); let meta;
  while (performance.now() - t0 < 200) { meta = await e12DbGet('current|double|meta'); if (meta && meta.clips && meta.clips.length === 2) break; await settle(10); }
  const hideMs = Math.round(performance.now() - t0), editSaved = !!(meta && meta.clips && meta.clips.length === 2);
  S().voxSelect('vocals');
  return { pass: keys.length === 2 && editSaved, keysAtStop: keys, atStopMs, editSavedOnHide: editSaved, hideMs };
}
// When the device cannot store a take the notice says so, and says so no longer once a save succeeds.
export async function e12SaveFailNotice() {
  await skipWelcome(); await settle(400);
  if (!S().voxStorage) return { pass: false, why: 'no voxStorage hook' };
  const P = IDBObjectStore.prototype, put = P.put; let fail = true;
  P.put = function (...a) { if (fail) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError'); return put.apply(this, a); };
  try {
    S().voxSelect('double'); await S().recordFromBlob(e12Tone(330, 2, .3), 0); await S().voxSaved(); await settle(150);
    const failed = { store: S().voxStorage().store, text: e12NoticeText(), shown: await e12Notice() };
    fail = false; S().takeSplit(1.0); await S().voxSaved(); await settle(150);
    const recovered = { store: S().voxStorage().store, text: e12NoticeText(), shown: await e12Notice() };
    const keys = (await e12DbKeys('current|double|')).keys;
    return { pass: failed.store === 'unavailable' && failed.shown && /not saved/i.test(failed.text)
      && recovered.store === 'ok' && recovered.shown && !/not saved/i.test(recovered.text) && keys.length === 2, failed, recovered, keys };
  } finally { P.put = put; S().voxSelect('vocals'); }
}

// Stop, then pick the next track at once (Lead, then Double): the take is the Lead's, even though Double was
// picked while it was still being decoded. The Record buttons are free again the moment Stop is pressed.
export async function e12StopThenSwitch() {
  await skipWelcome(); await settle(400);
  if (!S().voxBuffer) return { pass: false, why: 'no voxBuffer hook' };
  S().voxSelect('vocals');
  const pending = S().recordFromBlob(e12Tone(220, 2, .3), 0.25);
  S().voxSelect('double');                                                              // before the take has decoded
  const ok = await pending; await settle(200);
  const lead = S().voxBuffer('vocals'), dbl = S().voxBuffer('double'), active = (S().voxTracks().find(t => t.active) || {}).id;
  S().voxSelect('vocals'); const head = +S().takeHeadSec().toFixed(3), clips = S().takeClips().length;
  const pass = !!ok && !!lead && !dbl && active === 'double' && head === 0.25 && clips === 1;
  return { pass, accepted: ok, leadHasTake: !!lead, doubleHasTake: !!dbl, activeAfter: active, leadHead: head, leadClips: clips };
}

// Nothing Aura says, and nothing its source says about itself, may still claim that vocal takes or their edits
// live only in memory or are never written into a project file. A scan of the shipped source, which fails
// loudly if it could not read what it scans.
export async function e12NoStaleClaims() {
  const pats = [/\b(takes?|voice|vocals?)\b[^.;]{0,160}?(in memory|never written|not saved in the project|still does not|memory-only)/gi,
    /(in memory|memory-only)[^.;]{0,80}?\b(takes?|voice|vocals?)\b/gi, /\bedits\b[^.;]{0,80}?(in memory|not saved|never written)/gi,
    /recordings and imports stay in memory/gi];
  const read = {}, hits = [];
  for (const [f, mark] of [['app.js', 'acceptRecording'], ['index.html', 'voxNotice']]) {
    const r = await fetch(f, { cache: 'no-store' }), t = r.ok ? await r.text() : '';
    read[f] = { status: r.status, bytes: t.length, marked: t.includes(mark) };
    for (const p of pats) for (const m of t.matchAll(p)) hits.push(f + ':' + (t.slice(0, m.index).split('\n').length) + ': ' + m[0].replace(/\s+/g, ' ').slice(0, 140));
  }
  const readOk = Object.values(read).every(x => x.status === 200 && x.bytes > 50000 && x.marked);
  return { pass: readOk && hits.length === 0, read, hits };
}

// Share links. Copy link writes the link into the singer's own address bar, so every later reload opens from it:
// the takes must still come back. A link this device has never seen must never bring another project's takes;
// one it has opened and worked in keeps the takes recorded there.
const e12Link = () => JSON.parse(decodeURIComponent(escape(atob(S().shareData()))));
export async function e12ShareOwnSetup() {
  await skipWelcome(); await settle(400);
  if (!S().voxSaved) return { pass: false, why: 'no voxSaved hook' };
  S().voxSelect('vocals'); await S().recordFromBlob(e12Tone(220, 2, .3), 0.25); await S().voxSaved(); await settle(150);
  sessionStorage.setItem('e12own', JSON.stringify(e12Shape('vocals')));
  $('share').click(); await settle(300); await S().voxSaved();
  return { pass: location.hash.startsWith('#p='), hash: location.hash.slice(0, 12) };
}
export async function e12ShareOwnCheck() {
  await skipWelcome(); await settle(400); await S().voxReady(); await settle(200);
  const expect = JSON.parse(sessionStorage.getItem('e12own') || 'null'), got = e12Got('vocals');
  return { pass: location.hash.startsWith('#p=') && !!got && JSON.stringify(got) === JSON.stringify(expect), fromLink: location.hash.startsWith('#p='), got, expect };
}
export async function e12ForeignSetup() {                                   // this device's project has a Lead take
  await skipWelcome(); await settle(400);
  if (!S().voxSaved) return { pass: false, why: 'no voxSaved hook' };
  S().voxSelect('vocals'); await S().recordFromBlob(e12Tone(220, 2, .3), 0.25); await S().voxSaved(); await settle(150);
  const st = e12Link(); st.bpm = st.bpm === 97 ? 98 : 97;                   // someone else's project: a different song
  sessionStorage.setItem('e12bpm', String(st.bpm));
  return { pass: !!S().voxBuffer('vocals'), goto: '?opened=link#p=' + btoa(unescape(encodeURIComponent(JSON.stringify(st)))) };
}
const e12NoTakes = () => ['vocals', 'double', 'harmony'].filter(id => !!S().voxBuffer(id));
export async function e12ForeignOpened() {                                  // opened afresh: the link's song, none of the takes
  await skipWelcome(); await settle(400); await S().voxReady(); await settle(200);
  const bpm = e12Link().bpm, want = +sessionStorage.getItem('e12bpm'), takes = e12NoTakes();
  return { pass: bpm === want && takes.length === 0, bpm, want, takesShown: takes };
}
export async function e12ForeignReloadedEmpty() {                           // reloaded before any recording: still none
  await skipWelcome(); await settle(400); await S().voxReady(); await settle(200);
  const bpm = e12Link().bpm, want = +sessionStorage.getItem('e12bpm'), takes = e12NoTakes();
  const ok = bpm === want && takes.length === 0;
  S().voxSelect('double'); await S().recordFromBlob(e12Tone(330, 2, .3), 0.5); await S().voxSaved(); await settle(150);
  sessionStorage.setItem('e12dbl', JSON.stringify(e12Shape('double'))); S().voxSelect('vocals');
  return { pass: ok && !!S().voxBuffer('double'), bpm, want, takesShown: takes };
}
export async function e12ForeignReloadedTake() {                            // the take recorded on the link's project came back
  await skipWelcome(); await settle(400); await S().voxReady(); await settle(200);
  const bpm = e12Link().bpm, want = +sessionStorage.getItem('e12bpm'), expect = JSON.parse(sessionStorage.getItem('e12dbl') || 'null');
  const got = e12Got('double'), lead = !!S().voxBuffer('vocals'); S().voxSelect('vocals');
  return { pass: bpm === want && !lead && !!got && JSON.stringify(got) === JSON.stringify(expect), bpm, want, leadShown: lead, got, expect };
}

// ---- rc.12 in the layouts singers actually use. The Studio dashboard hides the old Vocals room (and its track
// switch and notice), so these drive only what is on screen there: the voice lanes, the ● button, the left panel.
// Guided mode, and Studio on a phone, still use the Vocals room.
const e12Lane = id => document.querySelector(`.sa-lane[data-lane="${id}"]`);
const e12LaneClips = id => { const l = e12Lane(id); return l ? l.querySelectorAll('.sa-lane-body .sa-clip').length : -1; };
const e12LaneCounts = () => ({ voice: e12LaneClips('voice'), double: e12LaneClips('double'), harmony: e12LaneClips('harmony') });
// On screen means: it has a box inside the viewport once scrolled to, and a point in it hits it (nothing covers it).
const e12OnScreen = el => { if (!el) return false; el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = el.getBoundingClientRect();
  if (!(r.width > 0 && r.height > 0) || r.right <= 0 || r.left >= innerWidth || r.bottom <= 0 || r.top >= innerHeight) return false;
  const hit = document.elementFromPoint(Math.max(r.left, 0) + Math.min(12, r.width / 2), Math.max(r.top, 0) + r.height / 2); return !!hit && (hit === el || el.contains(hit)); };
const e12PickLane = async id => { const b = e12Lane(id) && e12Lane(id).querySelector('.sa-lane-hd .nm'); if (!b || !e12OnScreen(b)) return false; b.click(); await settle(250); return true; };
const e12Armed = () => [...document.querySelectorAll('.sa-lane.armed')].map(l => l.dataset.lane);
// Three voice lanes, each drawing its own track; the picked voice lane is where ● records, and the ● says so.
export async function e12Lanes() {
  await openMixer(); await settle(200);
  const names = ['voice', 'double', 'harmony'].map(id => txt(e12Lane(id) && e12Lane(id).querySelector('.nm')));
  const armed0 = e12Armed();
  const pickedDouble = await e12PickLane('double'), armedDouble = e12Armed(), rec = $('recX'), recLabel = rec ? (rec.getAttribute('aria-label') || rec.title || '') : '';
  await S().recordFromBlob(e12Tone(330, 1, .3), 0); await settle(300);                     // Double: 1 s
  const afterDouble = e12LaneCounts();
  const pickedLead = await e12PickLane('voice'); await S().recordFromBlob(e12Tone(220, 3, .3), 0); await settle(300);   // Lead: 3 s
  const afterLead = e12LaneCounts(), tracks = S().voxTracks().map(t => t.id + ':' + (t.hasTake ? 1 : 0)).join();
  // each lane draws ITS track: counts cannot tell whose clip it is, lengths can (Lead's clip is three times Double's)
  const width = id => { const c = e12Lane(id) && e12Lane(id).querySelector('.sa-lane-body .sa-clip'); return c ? parseFloat(c.style.width) : 0; };
  const widths = { voice: width('voice'), double: width('double') }, ratio = widths.double > 0 ? +(widths.voice / widths.double).toFixed(2) : 0;
  const pass = names.join() === 'Lead,Double,Harmony' && armed0.join() === 'voice' && pickedDouble && armedDouble.join() === 'double' && /double/i.test(recLabel)
    && afterDouble.voice === 0 && afterDouble.double >= 1 && afterDouble.harmony === 0 && pickedLead
    && afterLead.voice >= 1 && afterLead.double === afterDouble.double && afterLead.harmony === 0 && tracks === 'vocals:1,double:1,harmony:0'
    && Math.abs(ratio - 3) < 0.15;
  return { pass, W: innerWidth, names, armed0, armedDouble, recLabel, afterDouble, afterLead, tracks, widths, ratio };
}
// Pressing a clip in the Double lane while Lead is picked edits Double's take: the clip bar names it, and a fade
// lands on Double's clip, not Lead's.
export async function e12LaneClipEdit() {
  await openMixer(); await settle(200);
  await e12PickLane('voice'); await S().recordFromBlob(e12Tone(220, 2, .3), 0);
  await e12PickLane('double'); await S().recordFromBlob(e12Tone(330, 2, .3), 0);
  await e12PickLane('voice'); await settle(200);
  const clip = e12Lane('double') && e12Lane('double').querySelector('.sa-lane-body .sa-clip'); if (!clip || !e12OnScreen(clip)) return { pass: false, why: 'no Double clip on screen' };
  const r = clip.getBoundingClientRect(), x = r.left + Math.min(20, r.width / 2), y = r.top + r.height / 2;
  clip.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, button: 0 }));
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x, clientY: y, pointerId: 1, button: 0 })); await settle(250);
  const bar = txt($('saClipName')), armed = e12Armed();
  const fin = [...document.querySelectorAll('#saClipActs button')].find(b => b.dataset.act === 'fadein'); if (fin) fin.click(); await settle(200);
  S().voxSelect('double'); const dbl = S().takeClips().map(c => c.fadeIn); S().voxSelect('vocals'); const lead = S().takeClips().map(c => c.fadeIn);
  return { pass: /^Double/.test(bar) && armed.join() === 'double' && !!fin && dbl[0] > 0 && lead.every(f => f === 0), bar, armed, doubleFades: dbl, leadFades: lead };
}
// The real path, end to end: a microphone (Chromium's synthetic one, a generated tone), MediaRecorder, the ●
// button, Stop, the decode, the lane, the device store. A lane picked WHILE recording does not redirect the take.
export async function e12RealRecord() {
  await openMixer(); await settle(200);
  const rec = $('recX'); if (!e12OnScreen(rec)) return { pass: false, why: 'the record button is not on screen' };
  const ci = $('countin'); if (ci && ci.checked) ci.click();                                  // no count-in: the take starts at once
  if (!(await e12PickLane('double'))) return { pass: false, why: 'the Double lane is not on screen' };
  rec.click(); let t0 = performance.now();
  while (!rec.classList.contains('on') && performance.now() - t0 < 6000) await settle(50);
  const started = rec.classList.contains('on'); if (!started) return { pass: false, why: 'recording did not start', status: txt($('recStatus')) };
  await settle(1200);
  const pickedDuring = await e12PickLane('harmony'), armedDuring = e12Armed();
  // and if anything else changes the active track mid-take (here the fixture's own switch), the take still goes
  // to the track that was armed when Record was pressed
  S().voxSelect('harmony'); await settle(1000); rec.click();
  t0 = performance.now(); while (!S().voxBuffer('double') && performance.now() - t0 < 10000) await settle(100);
  await settle(400);
  const dbl = S().voxBuffer('double'), har = !!S().voxBuffer('harmony'), lead = !!S().voxBuffer('vocals');
  let peak = 0; if (dbl) for (let c = 0; c < dbl.numberOfChannels; c++) { const d = dbl.getChannelData(c); for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > peak) peak = Math.abs(d[i]); }
  const lanes = e12LaneCounts(), keys = (await e12DbKeys('current|double|')).keys;
  const pass = started && pickedDuring && armedDuring.join() === 'double' && !!dbl && dbl.duration > 1 && peak > 0.001 && !har && !lead
    && lanes.double >= 1 && lanes.harmony === 0 && keys.length === 2;
  return { pass, armedDuring, secs: dbl ? +dbl.duration.toFixed(2) : 0, peak: +peak.toFixed(4), harmonyTake: har, leadTake: lead, lanes, keys, status: txt($('recStatus')) };
}
// Where the notice is, per layout (Philip's placement, 2026-09-26): the left panel's storage line in the Studio
// dashboard (replacing "Local project · saved on this device"); at the widths where that panel is a closed
// drawer, a mark on the Sounds button and the notice inside the drawer; the Vocals room in Guided and on a phone.
// In every layout: shown while a take is not in a downloaded .aura file, gone once it is.
export async function e12NoticeWhere(mode, where) {
  await skipWelcome(); await settle(300);
  const mb = document.querySelector(`#modeSwitch button[data-m="${mode}"]`); if (mb && !mb.classList.contains('on')) { mb.click(); await settle(400); }
  S().voxSelect('double'); await S().recordFromBlob(e12Tone(330, 2, .3), 0); await S().voxSaved(); await settle(250); S().voxSelect('vocals'); await settle(200);
  const seen = async () => {
    if (where === 'panel') { const n = $('voxNoticeShell'); return { notice: e12OnScreen(n), text: txt(n), pill: e12OnScreen(document.querySelector('.local-pill')) }; }
    // The Sounds button on screen: the arrangement's below 1120 px, the rail's from 1120 to 1399 (S8).
    if (where === 'drawer') { const b = [document.querySelector('#phoneTabs [data-p="sounds"]'), $('saSounds'), $('railSounds')].find(x => x && x.getBoundingClientRect().width > 0) || $('saSounds'), marked = !!b && b.classList.contains('note') && /download/i.test(b.getAttribute('aria-label') || ''), btnSeen = e12OnScreen(b);
      if (b) { b.click(); await settle(450); } const n = $('voxNoticeShell'), r = { marked, btnSeen, notice: e12OnScreen(n), text: txt(n) };
      if (b && b.getAttribute('aria-expanded') === 'true') { b.click(); await settle(350); } return r; }
    // the singer's own way in: the rail's "Record your voice" step where the rail shows, else the Vocals tab
    const step = [...document.querySelectorAll('#rail .step')].find(b => /record your voice/i.test(b.textContent)), tab = document.querySelector('.wtab[data-v="voc"]');
    const go = [step, tab].find(e => e && e.getBoundingClientRect().width > 0) || tab; if (go) { go.click(); await settle(350); }
    const n = $('voxNotice'), notice = e12OnScreen(n), trackSwitch = e12OnScreen(document.querySelector('#voxTrack button[data-vox="double"]'));   // where the singer picks the track here
    return { notice, text: txt(n), trackSwitch, via: go === step ? 'rail' : 'tab' };
  };
  const unfiled = await seen();
  await S().saveProjectNow('QA where'); await settle(300);
  const filed = await seen();
  const ok = where === 'panel' ? unfiled.notice && !unfiled.pill && /double/i.test(unfiled.text) && !filed.notice && filed.pill
    : where === 'drawer' ? unfiled.marked && unfiled.btnSeen && unfiled.notice && /double/i.test(unfiled.text) && !filed.marked && !filed.notice
    : unfiled.notice && /double/i.test(unfiled.text) && !filed.notice && unfiled.trackSwitch;
  return { pass: ok, W: innerWidth, mode: document.body.classList.contains('guided') ? 'guided' : 'studio', where, unfiled, filed };
}

// ---- Before push (Philip, 2026-09-26): opening a share link must never lose takes. Before a link replaces the
// project that holds takes, that project goes to Recents with its takes, automatically, and the screen says so.
// Recents never drops a project whose takes are in no downloaded .aura (its takes would exist nowhere else).
const e12Toast = () => { const t = $('toast'); if (!t) return ''; const r = t.getBoundingClientRect(), cs = getComputedStyle(t);
  return (t.classList.contains('show') && +cs.opacity > 0.9 && r.width > 0 && r.bottom <= innerHeight && r.top >= 0) ? txt(t) : ''; };
export async function e12LinkKeepSetup() {
  await skipWelcome(); await settle(400);
  if (!S().voxSaved) return { pass: false, why: 'no voxSaved hook' };
  S().voxSelect('vocals'); await S().recordFromBlob(e12Tone(220, 2, .3), 0.25);
  S().voxSelect('double'); await S().recordFromBlob(e12Tone(330, 2, .3), 0.5); await S().voxSaved(); await settle(200);
  const keep = { vocals: e12Shape('vocals'), double: e12Shape('double'), bpm: e12Link().bpm }; S().voxSelect('vocals');
  sessionStorage.setItem('e12keep', JSON.stringify(keep));
  const st = e12Link(); st.bpm = st.bpm === 97 ? 98 : 97; sessionStorage.setItem('e12bpm', String(st.bpm));   // someone else's song
  return { pass: !!S().voxBuffer('vocals') && !!S().voxBuffer('double'), goto: '?opened=link#p=' + btoa(unescape(encodeURIComponent(JSON.stringify(st)))) };
}
const e12KeptIndex = () => JSON.parse(localStorage.getItem('aura-recent') || '[]').findIndex(r => /before a shared link/i.test(r.name || ''));
const e12KeptBack = async () => { const i = e12KeptIndex(); if (i < 0) return { found: false };
  const ok = await S().resumeRecentAt(i); await S().voxReady(); await settle(300); const keep = JSON.parse(sessionStorage.getItem('e12keep') || '{}');
  const got = { vocals: e12Got('vocals'), double: e12Got('double') }; S().voxSelect('vocals');
  return { found: true, reopened: !!ok, bpm: e12Link().bpm, bpmWas: keep.bpm, vocals: JSON.stringify(got.vocals) === JSON.stringify(keep.vocals),
    double: JSON.stringify(got.double) === JSON.stringify(keep.double), harmony: !!S().voxBuffer('harmony') }; };
export async function e12LinkKeepCheck() {                                       // the link opened afresh
  await skipWelcome(); await settle(300);
  const said = e12Toast(); await S().voxReady(); await settle(200);
  const bpm = e12Link().bpm, want = +sessionStorage.getItem('e12bpm'), shown = e12NoTakes();
  const list = JSON.parse(localStorage.getItem('aura-recent') || '[]'), entry = list[e12KeptIndex()] || null;
  const back = await e12KeptBack();
  const pass = bpm === want && shown.length === 0 && /recent/i.test(said) && /take/i.test(said) && !!entry && !!(entry.media && entry.media.vocals)
    && back.found && back.reopened && back.bpm === back.bpmWas && back.vocals && back.double && !back.harmony;
  return { pass, linkBpm: bpm, want, takesOnLink: shown, said, entry: entry && { name: entry.name, media: entry.media }, back };
}
export async function e12LinkKeepCap() {                                         // five saves later, the kept project is still there
  await skipWelcome(); await settle(300); await S().voxReady(); await settle(200);
  const before = e12KeptIndex();
  for (const n of ['QA 1', 'QA 2', 'QA 3', 'QA 4', 'QA 5']) { await S().saveProjectNow(n); await S().voxSaved(); }
  const names = JSON.parse(localStorage.getItem('aura-recent') || '[]').map(r => r.name), back = await e12KeptBack();
  return { pass: before >= 0 && back.found && back.reopened && back.vocals && back.double, keptIndexBefore: before, recents: names, back };
}

// Three 4-minute takes (Lead, Double, Harmony; 48 kHz mono) through everything that keeps them: the device store and a
// reload, a downloaded .aura and reopening it, and the complete export. Sizes and times are the report.
const e12LongBuf = (f, sec, sr) => { const n = sr * sec, b = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: sr }), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = 0.3 * Math.sin(2 * Math.PI * f * i / sr) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 0.5 * i / sr)); return b; };
const e12Ms = t => Math.round(performance.now() - t);
export async function e12LongSetup() {
  await skipWelcome(); await settle(400);
  if (!S().voxSaved) return { pass: false, why: 'no voxSaved hook' };
  for (const [id, f] of [['vocals', 220], ['double', 330], ['harmony', 440]]) { S().voxSelect(id); S().takeInstall(e12LongBuf(f, 240, 48000), 0.1); }
  S().voxSelect('vocals'); await settle(100);
  const t = performance.now(); await S().voxSaved(); const saveMs = e12Ms(t);
  // the device's bytes, read from the store itself (Chromium's storage.estimate() reported 663 KB for these 69 MB)
  let deviceBytes = 0; for (const id of ['vocals', 'double', 'harmony']) { const a = await e12DbGet('current|' + id + '|audio'); deviceBytes += a ? a.byteLength : 0; }
  const expect = {}; for (const id of ['vocals', 'double', 'harmony']) expect[id] = e12Shape(id); S().voxSelect('vocals');
  sessionStorage.setItem('e12long', JSON.stringify({ expect, saveMs, deviceBytes }));
  return { pass: Object.values(expect).every(e => e && e.len === 240 * 48000) && deviceBytes === 3 * (44 + 240 * 48000 * 3), saveMs, deviceBytes };   // rc.17: 24-bit
}
export async function e12LongCheck() {
  await skipWelcome(); await S().voxReady(); const reloadToTakesMs = Math.round(performance.now());   // from the reload's navigation start
  const prev = JSON.parse(sessionStorage.getItem('e12long') || '{}'), expect = prev.expect || {};
  const same = () => { const r = {}; for (const id of ['vocals', 'double', 'harmony']) r[id] = JSON.stringify(e12Got(id)) === JSON.stringify(expect[id]); S().voxSelect('vocals'); return r; };
  const afterReload = same();
  let t = performance.now(); const f = S().buildFile('QA long', false), json = JSON.stringify(f, null, 2); const auraBuildMs = e12Ms(t), auraBytes = new Blob([json]).size;
  t = performance.now(); const o = S().openFile(JSON.parse(json), 'QA long.aura'); await settle(300); const auraReopenMs = e12Ms(t) - 300;
  const afterReopen = same();
  t = performance.now(); const saved = await S().saveProjectNow('QA long'); const downloadMs = e12Ms(t);
  t = performance.now(); let cap = null, exportError = null;
  try { cap = await S().completeExportCapture(); } catch (e) { exportError = String(e).slice(0, 300); }
  const exportMs = e12Ms(t);
  const files = cap ? Object.fromEntries(Object.entries(cap.files).map(([n, b]) => [n, b.size])) : {};
  const n = 240 * 48000, takeBytes = 44 + n * 3, totalExportBytes = Object.values(files).reduce((a, b) => a + b, 0);
  // rc.17: the dry files (24-bit at the takes' own 48 kHz, as long as the song) in place of the take files
  const takesOk = ['dry-lead-vocal.wav', 'dry-double-vocal.wav', 'dry-harmony-vocal.wav'].every(k => files[k] >= takeBytes) && !Object.keys(files).some(k => /^take-/.test(k));
  const stemsOk = ['stem-lead-vocal.wav', 'stem-double-vocal.wav', 'stem-harmony-vocal.wav'].every(k => files[k] > 200 * 44100 * 8);   // stereo 32-bit, at least 200 s
  const pass = Object.values(afterReload).every(Boolean) && !!(o && o.ok) && Object.values(afterReopen).every(Boolean) && !!saved && !!cap && !exportError
    && takesOk && stemsOk && files['project.aura'] > 3 * n * 2 && files['master.wav'] > 0;
  return { pass, sizes: { deviceBytes: prev.deviceBytes, auraBytes, exportFiles: files, totalExportBytes },
    timesMs: { deviceSave: prev.saveMs, reloadToTakes: reloadToTakesMs, auraBuild: auraBuildMs, auraReopen: auraReopenMs, auraDownload: downloadMs, completeExport: exportMs },
    afterReload, afterReopen, exportError };
}

// ---- rc.13 (Philip, 2026-09-26): the WAV conversion off the main thread, so Stop never freezes the page.
// A 16-bit mono WAV of `sec` seconds, as the recorder would hand it over.
const e13Wav = (sec, sr, f = 262) => { const n = Math.round(sec * sr), ab = new ArrayBuffer(44 + n * 2), v = new DataView(ab);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(8000 * Math.sin(2 * Math.PI * f * i / sr)), true);
  return new Blob([ab], { type: 'audio/wav' }); };
// Stop on a 4-minute take: every frame while the take is decoded, placed and written to the device is watched, and
// none may take longer than 200 ms (it froze for about 565 ms in WebKit when the encode ran on the page).
export async function e13StopNoFreeze() {
  await skipWelcome(); await settle(400);
  if (!S().voxSaved) return { pass: false, why: 'no voxSaved hook' };
  // the audit's case: a real project already holding three 4-minute takes (memory pressure is part of the freeze)
  const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(300);
  for (const [id, f] of [['vocals', 220], ['double', 330], ['harmony', 440]]) { S().voxSelect(id); S().takeInstall(e12LongBuf(f, 240, 48000), 0); }
  await S().voxSaved(); await settle(300);
  const blob = e13Wav(240, 48000); S().voxSelect('double'); await settle(300);
  const gaps = []; let on = true, last = 0;
  const loop = t => { if (!on) return; if (last) gaps.push(t - last); last = t; requestAnimationFrame(loop); }; requestAnimationFrame(loop); await settle(100);
  // the frames are watched for at least 1 s from Stop (2026-12-15: WebKit's test build draws ~30 frames a second, and at
  // 48 kHz Stop saved in ~300 ms, so the old fixed 300 ms after it saw 19-21 frames and failed the 20-frame floor 4 runs
  // in 6 with its slowest frame 49-82 ms)
  const t0 = performance.now(); await S().recordFromBlob(blob, 0.2); await S().voxSaved(); const took = performance.now() - t0; await settle(Math.max(300, 1000 - took)); on = false;
  const buf = S().voxBuffer('double'), a = await e12DbGet('current|double|audio'), want = buf ? 44 + buf.length * buf.numberOfChannels * 3 : -1;   // stored at the decoded rate, 24-bit (rc.17)
  const worst = gaps.length ? Math.max(...gaps) : 0; S().voxSelect('vocals');
  return { pass: gaps.length > 20 && worst < 200 && !!a && a.byteLength === want && !!buf, worstFrameMs: Math.round(worst), frames: gaps.length,
    stopToSavedMs: Math.round(took), storedBytes: a ? a.byteLength : null, wantBytes: want };
}
// The worker's bytes are the page encoder's bytes, exactly: stereo and mono, full scale, past full scale (clamped),
// and tiny negative samples (which round to -0 on the page). And if a worker cannot be made, the page encodes.
export async function e13EncodeSame() {
  await skipWelcome(); await settle(300);
  if (!S().takeWavBytesAsync || !S().takeWavBytesSync || !S().takeEncodeWorker) return { pass: false, why: 'no worker encoder hooks' };
  const mk = (ch, n, sr) => { const b = new AudioBuffer({ length: n, numberOfChannels: ch, sampleRate: sr });
    for (let c = 0; c < ch; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = [1, -1, 1.7, -1.7, 0, -0.000001, 0.000001, 0.5 * Math.sin(i / (7 + c))][i % 8] * (c ? 0.9 : 1); } return b; };
  const same = (a, b) => { if (a.byteLength !== b.byteLength) return false; const x = new Uint8Array(a), y = new Uint8Array(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false; return true; };
  const out = {};
  for (const [name, b] of [['mono', mk(1, 48000, 48000)], ['stereo', mk(2, 44100, 44100)]]) { const w = await S().takeWavBytesAsync(b), p = S().takeWavBytesSync(b); out[name] = { same: same(w, p), bytes: w.byteLength }; }
  S().takeEncodeWorker(false); const f = await S().takeWavBytesAsync(mk(1, 1000, 48000)); S().takeEncodeWorker(true);
  out.fallback = { resolved: !!f, same: same(f, S().takeWavBytesSync(mk(1, 1000, 48000))) };
  out.viaWorker = S().takeEncodeWorker();
  return { pass: out.mono.same && out.stereo.same && out.fallback.resolved && out.fallback.same && out.viaWorker === true, ...out };
}

// ---- rc.14 (Philip, 2026-09-26): new takes are mono, whatever the browser's recorder hands over (Safari records stereo
// though the app asks for one channel); takes already stereo (older projects) still open and play as they were.
const e14StereoWav = (sec, sr, fl, fr, al, ar) => { const n = Math.round(sec * sr), ab = new ArrayBuffer(44 + n * 4), v = new DataView(ab);
  const w = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, Math.round(32767 * al * Math.sin(2 * Math.PI * fl * i / sr)), true); v.setInt16(46 + i * 4, Math.round(32767 * ar * Math.sin(2 * Math.PI * fr * i / sr)), true); }
  return new Blob([ab], { type: 'audio/wav' }); };
const e14Db = d => { let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; return 20 * Math.log10(Math.sqrt(s / d.length) || 1e-12); };
export async function e14MonoTakes() {
  await skipWelcome(); await settle(300);
  if (!S().voxSaved) return { pass: false, why: 'no voxSaved hook' };
  // a 0.3 sine is -13.5 dB RMS; two different 0.3 sines averaged are -16.5 dB
  const cases = { sameBothSides: [220, 220, .3, .3, -13.5], oneSideOnly: [220, 220, .3, 0, -13.5], differentSides: [220, 330, .3, .3, -16.5] }, out = {};
  for (const [k, [fl, fr, al, ar, want]] of Object.entries(cases)) {
    S().voxSelect('double'); await S().recordFromBlob(e14StereoWav(2, 44100, fl, fr, al, ar), 0); await S().voxSaved(); await settle(150);
    const b = S().voxBuffer('double'), a = await e12DbGet('current|double|audio'), stored = a ? new DataView(a).getUint16(22, true) : null;
    // rc.15 (punch-in): a recording onto a track that has one is appended to the track's audio, so the newest take is
    // the newest clip's stretch of the buffer, not the whole buffer (which now holds all three).
    const c = S().takeClips().slice(-1)[0], sr = b ? b.sampleRate : 1;
    const db = b && c ? +e14Db(b.getChannelData(0).subarray(Math.round(c.from * sr), Math.round(c.to * sr))).toFixed(2) : null;
    out[k] = { channels: b ? b.numberOfChannels : null, storedChannels: stored, db, want, ok: !!b && b.numberOfChannels === 1 && stored === 1 && Math.abs(db - want) < 0.5 }; }
  S().voxSelect('vocals');
  return { pass: Object.values(out).every(x => x.ok), ...out };
}
// An rc.12-era stereo take (stored as it came) opens from a .aura file stereo and is heard in the export.
const e14StereoBuf = sec => { const sr = 44100, n = sr * sec, b = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: sr });
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = 0.3 * Math.sin(2 * Math.PI * (c ? 330 : 220) * i / sr); } return b; };
export async function e14StereoOpens() {
  await skipWelcome(); await settle(300);
  S().voxSelect('harmony'); S().takeInstall(e14StereoBuf(3), 0); S().voxSelect('vocals'); await settle(200);
  const f = JSON.parse(JSON.stringify(S().buildFile('QA stereo', false))), tk = (f.media && f.media.vocalTakes || []).find(t => t.track === 'harmony');
  const o = S().openFile(f, 'QA stereo.aura'); await settle(300);
  const b = S().voxBuffer('harmony'), with1 = await S().renderExport();
  S().voxSelect('harmony'); S().takeReplaceClips([]); await settle(200); const without = await S().renderExport(); S().voxSelect('vocals');
  let ss = 0, n = 0; for (let c = 0; c < 2; c++) { const x = with1.getChannelData(c), y = without.getChannelData(c); for (let i = 0; i < Math.min(x.length, y.length); i++) { const d = x[i] - y[i]; ss += d * d; n++; } }
  const heard = Math.sqrt(ss / n);
  return { pass: !!(o && o.ok) && !!tk && tk.channels === 2 && !!b && b.numberOfChannels === 2 && heard > 1e-3, fileChannels: tk && tk.channels, opened: o, bufferChannels: b && b.numberOfChannels, heardInExportRms: +heard.toExponential(2) };
}
// ...and from the device store, across a reload.
export async function e14StereoSetup() { await skipWelcome(); await settle(300); S().voxSelect('harmony'); S().takeInstall(e14StereoBuf(3), 0); S().voxSelect('vocals');
  await S().voxSaved(); const a = await e12DbGet('current|harmony|audio'); return { pass: !!a && new DataView(a).getUint16(22, true) === 2, storedChannels: a && new DataView(a).getUint16(22, true) }; }
export async function e14StereoCheck() { await skipWelcome(); await S().voxReady(); await settle(300); const b = S().voxBuffer('harmony');
  return { pass: !!b && b.numberOfChannels === 2 && b.length === 44100 * 3, channels: b && b.numberOfChannels, length: b && b.length }; }

// ---- rc.15 (Philip, 2026-09-26; stage 2 of the handoff plan, option (d)): Studio's grid gives the arrangement the
// height, and 1024 no longer collapses. The right panel stays a drawer below 1400 px and a column from 1400.
const e15Studio = async () => { await skipWelcome(); await settle(300); const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(300);
  const t = document.querySelector('#studioETabs .etab[data-ed="mix"]'); if (t && !t.classList.contains('on')) { t.click(); } await settle(500); };
const e15Box = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
// the lanes' visible height: the part of the lanes box inside the arrangement's own scroll viewport
const e15LanesVisible = () => { const a = $('studioArr'), l = $('saLanes'); if (!a || !l) return 0; const A = a.getBoundingClientRect(), L = l.getBoundingClientRect();
  return Math.round(Math.max(0, Math.min(A.bottom, L.bottom, innerHeight) - Math.max(A.top, L.top))); };
// The bordered work panel reaches the page's own bottom padding (a dead grid row left 97 px, 217 px at 1024), the editor
// sits at the panel's foot (its own 12 px margin and the 1 px border), and the lanes get at least `minLanes` px.
export async function e15Height(minLanes) {
  await e15Studio();
  const ed = e15Box($('studioEdHost')), work = e15Box(document.querySelector('.work')), pad = parseFloat(getComputedStyle(document.querySelector('.app')).paddingBottom);
  const blankBelow = innerHeight - work.b, edGap = work.b - ed.b, lanesPx = e15LanesVisible();
  // The lanes need `minLanes` px, or all of their own height when that is less (since S9's 36 px rows, every lane fits in
  // 356 px: with all of them on screen there is no more room they could use).
  const lanesAll = Math.round($('saLanes').getBoundingClientRect().height), need = Math.min(minLanes, lanesAll);
  return { pass: blankBelow <= pad + 1 && edGap <= 14 && lanesPx >= need, W: innerWidth, H: innerHeight, blankBelowPanel: blankBelow, pagePadding: pad, editorToPanelFoot: edGap,
    lanesVisiblePx: lanesPx, minLanes, lanesAllPx: lanesAll, arrangement: e15Box($('studioArr')), editor: ed };
}
// A window made shorter makes the Energy graph shorter: its picture and its points are drawn again to fit, none left on the lanes below.
export async function e15EnergyTall() { await e15Studio(); return { pass: true }; }
export async function e15EnergyFollows() {
  const cv = $('saEnergyCanvas'), box = cv.getBoundingClientRect(), pts = [...document.querySelectorAll('#saEPoints .sa-epoint')].map(p => { const r = p.getBoundingClientRect(); return Math.round(r.top + r.height / 2 - box.top); });
  const drawn = cv.height / Math.min(2, devicePixelRatio || 1), t = document.querySelector('#saEnergy .sa-etog').getBoundingClientRect();
  const covered = [...document.querySelectorAll('#saEPoints .sa-epoint')].filter(p => { const r = p.getBoundingClientRect(); return r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top; }).length;
  return { covered, pass: !covered && pts.length > 2 && pts.every(y => y >= 0 && y <= box.height) && Math.abs(drawn - box.height) <= 1, graph: Math.round(box.height), drawnFor: drawn, points: pts };
}
// From 1400 px the right panel is a column beside the arrangement, and Aura's one-line observation sits in it, not
// above the arrangement.
export async function e15RailColumn() {
  await e15Studio();
  const ins = $('inspect'), r = e15Box(ins), arr = e15Box($('studioArr')), cs = getComputedStyle(ins);
  const onScreen = !!r && r.w > 200 && r.r <= innerWidth && r.l >= 0 && cs.visibility !== 'hidden';
  const beside = !!r && !!arr && r.l >= arr.r;
  const hitEl = r ? document.elementFromPoint(r.l + r.w / 2, r.t + 60) : null, hit = !!hitEl && ins.contains(hitEl);
  const p = $('auraPresence'), presInRail = !p || p.hidden || ins.contains(p);
  return { pass: onScreen && beside && hit && presInRail, W: innerWidth, rail: r, arrangement: arr, hit, presInRail };
}
// Below 1400 the right panel is still a drawer the Shape button opens, and the observation stays above the arrangement.
export async function e15RailNarrow() {
  await e15Studio();
  const ins = $('inspect'), shp = $('saShape'), p = $('auraPresence');
  const presOk = !p || p.hidden || (!ins.contains(p) && e15Box(p).h > 0);
  if (ins.classList.contains('open')) { const c = $('inspectClose'); if (c) c.click(); await settle(400); }
  const closedOff = !ins.classList.contains('open');
  shp.click(); await settle(500); const r = e15Box(ins), open = ins.classList.contains('open') && r.w > 200 && r.r <= innerWidth + 1;
  const c = $('inspectClose'); if (c) c.click(); await settle(300);
  return { pass: presOk && closedOff && open, W: innerWidth, presOk, openedByShape: open };
}

// ---- rc.16 (Philip, 2026-09-26): the .aura Save encode off the main thread, on the rc.13 worker.
const e16Loaded = async () => { await skipWelcome(); await settle(300); const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(300);
  for (const [id, f] of [['vocals', 220], ['double', 330], ['harmony', 440]]) { S().voxSelect(id); S().takeInstall(e12LongBuf(f, 240, 48000), 0); }
  S().voxSelect('vocals'); await S().voxSaved(); await settle(300); };
// Save with three 4-minute takes: no frame longer than 200 ms while the .aura is written (WebKit froze ~1.5 s).
export async function e16SaveNoFreeze() {
  if (!S().saveProjectNow) return { pass: false, why: 'no saveProjectNow hook' };
  await e16Loaded();
  const gaps = []; let on = true, last = 0; const loop = t => { if (!on) return; if (last) gaps.push(t - last); last = t; requestAnimationFrame(loop); }; requestAnimationFrame(loop); await settle(100);
  const t0 = performance.now(); const saved = await S().saveProjectNow('QA big'); const took = performance.now() - t0; await settle(300); on = false;
  const worst = gaps.length ? Math.max(...gaps) : 0, st = S().voxStorage();
  return { pass: !!saved && gaps.length > 10 && worst < 200 && st.unfiled.length === 0, worstFrameMs: Math.round(worst), frames: gaps.length, saveMs: Math.round(took), unfiledAfter: st.unfiled };
}
// What Save writes is exactly what the page's own builder writes (the time stamp aside).
export async function e16AuraSame() {
  await skipWelcome(); await settle(300);
  if (!S().buildProjectText) return { pass: false, why: 'no buildProjectText hook' };
  const mk = (f, sec, ch) => { const sr = 44100, n = sr * sec, b = new AudioBuffer({ length: n, numberOfChannels: ch, sampleRate: sr });
    for (let c = 0; c < ch; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = 0.3 * Math.sin(2 * Math.PI * (f + 50 * c) * i / sr) + (i % 97 === 0 ? -0.000001 : 0); } return b; };
  S().voxSelect('vocals'); S().takeInstall(mk(220, 3, 1), 0.2); S().voxSelect('double'); S().takeInstall(mk(330, 2, 2), 0); S().takeSplit(1); S().voxSelect('vocals'); await settle(200);
  const norm = t => t.replace(/"updatedAt": "[^"]*"/, '"updatedAt": "X"');
  const viaWorker = await S().buildProjectText('QA same', false, 2), onPage = JSON.stringify(S().buildFile('QA same', false), null, 2);
  const viaWorker1 = await S().buildProjectText('QA same', false, 1), onPage1 = JSON.stringify(S().buildFile('QA same', false), null, 1);
  return { pass: norm(viaWorker) === norm(onPage) && norm(viaWorker1) === norm(onPage1) && viaWorker.length > 100000, bytes: viaWorker.length, same2: norm(viaWorker) === norm(onPage), same1: norm(viaWorker1) === norm(onPage1) };
}
// An edit made while Save is still writing is not in the file: that take stays "not yet in a downloaded file".
export async function e16EditDuringSave() {
  await e16Loaded();
  const p = S().saveProjectNow('QA edit'); S().voxSelect('double'); S().takeSplit(60); S().voxSelect('vocals');
  await p; await S().voxSaved(); await settle(200);
  const st = S().voxStorage();
  return { pass: st.unfiled.includes('Double') && !st.unfiled.includes('Lead'), unfiled: st.unfiled };
}

// Stage 3: stems. Each channel's contribution to the mix bus, plus the reverb and delay returns, all through the
// master level and before the master processing (the 30 Hz high-pass, glue, air and limiter), rendered in ONE pass
// that also records the mix bus itself: so the stems must add up to it sample for sample, not roughly. The
// imported reference is left out by default (the rights rule the complete export already has).
export async function e12Stems() {
  await skipWelcome(); await settle(300);
  if (!S().renderStems) return { pass: false, why: 'no stems yet (no renderStems hook)' };
  const b = await import('./dashboard-b.qa.js'); await b.loadDemoArrangement(); await settle(300);
  await e12ThreeTakes();
  const r = await S().renderStems({ check: true });
  const names = r.names, chk = r.check; let maxDiff = 0, peakMix = 0;
  for (let c = 0; c < 2; c++) { const m = chk.getChannelData(c), stems = names.map(n => r.stems[n].getChannelData(c));
    for (let i = 0; i < m.length; i++) { let s = 0; for (const d of stems) s += d[i]; const e = Math.abs(s - m[i]); if (e > maxDiff) maxDiff = e; if (Math.abs(m[i]) > peakMix) peakMix = Math.abs(m[i]); } }
  const rms = buf => { let s = 0, n = 0; for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) { s += d[i] * d[i]; n++; } } return Math.sqrt(s / n); };
  const vocalRms = ['lead-vocal', 'double-vocal', 'harmony-vocal'].map(n => r.stems[n] ? +rms(r.stems[n]).toExponential(2) : 0);
  const cap = await S().completeExportCapture();
  const files = Object.keys(cap.files).sort();
  const aura = JSON.parse(await cap.files['project.aura'].text());
  const want = ['project.aura', 'master.wav', 'stem-lead-vocal.wav', 'stem-double-vocal.wav', 'stem-harmony-vocal.wav', 'dry-lead-vocal.wav', 'dry-double-vocal.wav', 'dry-harmony-vocal.wav', 'README.txt'];   // rc.17: dry files, no take files
  const pass = ['lead-vocal', 'double-vocal', 'harmony-vocal', 'kick', 'bass'].every(n => names.includes(n)) && !names.includes('imported')
    && maxDiff < 1e-5 && peakMix > 0.01 && vocalRms.every(x => x > 1e-3)
    && want.every(f => files.includes(f)) && ((aura.media && aura.media.vocalTakes) || []).length === 3
    && names.every(n => files.includes('stem-' + n + '.wav'));
  return { pass, names, sumVsMixMaxDiff: +maxDiff.toExponential(2), peakMix: +peakMix.toFixed(3), vocalRms, files, auraTakes: ((aura.media && aura.media.vocalTakes) || []).length };
}

// Stage 4: Check my mix hears every vocal track as the voice. A quiet Lead with a strong Double is not a buried
// voice; counted as backing, the Double would bury the Lead further, and the finding would tell the singer the
// opposite of the truth.
export async function e12VoiceAllTracks() {
  await demoWith(-32); await openMixer(); await settle(200);
  const leadOnly = ids(await M().mixCheck());
  S().voxSelect('double'); S().takeInstall(voiceBuf(-12), 0); await settle(300); S().voxSelect('vocals'); await settle(200);
  const withDouble = ids(await M().mixCheck());
  return { pass: leadOnly.includes('voice-buried') && !withDouble.includes('voice-buried'), leadOnly, withDouble };
}
