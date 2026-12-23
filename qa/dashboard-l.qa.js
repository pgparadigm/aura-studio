// L: what a person sees (rc.18, 2026-12-11). Philip, the same day: "some texts and some CTAs look too close to each other,
// and texts not fully visible. This has been the issue since we started." The ship gate's layout check only proved there
// was no sideways scroll, so none of that could fail it. This measures it, on the screen as drawn:
//   text: never cut off (by a box that does not scroll, or by the window), never ended with "…", never covered in part or
//   whole, never wider than the room its control gives it, never missing a space it was written with, no line starting "·",
//   no word broken across two lines;
//   nothing overlaps anything else in the same layer;
//   separate controls keep 8 px apart, text keeps 6 px from a control it is not part of.
// Exempt, by design and named here: controls built as one capsule (the transport, tempo and key, the mode switch, a tab
// strip) and timeline blocks that touch end to end. An open popover, sheet, tour card or dialog is its own layer: it may sit
// over the page, but inside it the same rules hold. A slider is measured by its thumb, the part that is drawn.
const $ = id => document.getElementById(id);
const settle = (ms = 450) => new Promise(r => setTimeout(r, ms));
const S = () => window.__auraSuite;

export const RULES = { controlGap: 8, textGap: 6, edgeGap: 4 };
const TRANSIENT = '#projmenu, [role=menu], #auraTour, .tourcard, .xpop, #guideSheet, #mixFindings, #welcome.on, #msheet, .msheetcard, #createSheet, #beatSheet, [role=dialog], dialog[open], .modal';
const CAPSULE = '#xtrans, #xsong, #modeSwitch, .modeseg, .seg, [role=tablist], [role=group], [role=radiogroup], [role=menu]';
// The Sounds and Shape panels are columns from 1400 px and sheets over the page below that: as sheets they are a layer.
const SHEET_PANELS = '#inspect, #browser';
const TIMELINE = '.sa-clip, .sa-sec';
const CTRL = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=slider], [role=checkbox], [role=switch], [role=menuitem], [role=option], [contenteditable=true]';

const visibleButton = (re, root = document) => [...root.querySelectorAll('button,[role=tab],[role=button]')]
  .find(b => re.test((b.getAttribute('aria-label') || '') + ' ' + b.textContent.replace(/\s+/g, ' ').trim()) && b.getClientRects().length && b.checkVisibility && b.checkVisibility({ opacityProperty: true, visibilityProperty: true }));

// Opens one screen the way a person would, by its own control. Returns false when the control is not on this screen.
export async function openState(name) {
  // `a+b` opens a, then b (the phone's Mix tab, then a group in it)
  if (name.includes('+')) { let ok = true; for (const part of name.split('+')) ok = (await openState(part)) && ok; return ok; }
  const [k, v] = name.split(':');
  const click = el => { if (!el) return false; el.click(); return true; };
  let ok = true;
  if (k === 'base') ok = true;
  else if (k === 'etab') ok = click(document.querySelector(`#studioETabs [data-ed="${v}"]`));
  else if (k === 'ptab') ok = click(document.querySelector(`#phoneTabs [data-p="${v}"]`));
  else if (k === 'mixcheck') ok = click($('mixCheckBtn'));
  else if (k === 'sources') ok = click($('dockSources'));
  else if (k === 'tool') { // Architect, Transitions, Finish, Settings: in the Shape panel, which below 1400 opens by its own button
    const t = $('dr' + v); if (t && !t.getClientRects().length && $('saShape') && $('saShape').getClientRects().length) { $('saShape').click(); await settle(500); }
    ok = click(t && t.getClientRects().length ? t : null); }
  else if (k === 'ask') ok = click($('askOpen'));
  else if (k === 'bpm') ok = click($('tempoBtn'));
  else if (k === 'key') ok = click($('keyBtn'));
  else if (k === 'projmenu') ok = click($('projMenuBtn'));
  else if (k === 'more') ok = click(visibleButton(/more actions|^\s*(…|\.\.\.)\s*$/i));
  else if (k === 'create') ok = !!(S() && S().openCreate && (S().openCreate(), true));
  else if (k === 'welcome') ok = true;
  else if (k === 'group') ok = click($(v === 'drums' ? 'mixDrumsX' : 'mixVoxX'));   // a mixer group opened: its strips share the row
  else if (k === 'export') { // the export formats panel, through Export as… in the project menu (the phone's sheet)
    await openState(document.body.classList.contains('phonedash') ? 'more' : 'projmenu');
    const it = [...document.querySelectorAll('button, [role=menuitem]')].find(e => e.getClientRects().length && /^\s*Export as/.test(e.textContent));
    ok = !!it && click(it); await settle(500);
    ok = ok && !!$('xpPanel') && !$('xpPanel').hidden; }
  else if (k === 'guided') ok = click([...document.querySelectorAll('#modeSwitch button')].find(b => /guided/i.test(b.textContent)));
  else if (k === 'panel') { // a side panel that is a sheet below 1400 px, opened by its own button (Sounds: the rail's or the bar's)
    const btn = (v === 'sounds' ? ['railSounds', 'saSounds'] : ['saShape']).map(i => $(i))
      .find(b => b && b.getClientRects().length && (!b.checkVisibility || b.checkVisibility({ opacityProperty: true, visibilityProperty: true })));
    ok = click(btn); }
  else if (k === 'scrollbar') { // a Mac set to always show scroll bars (or with a mouse): every box that scrolls gives v px of
    // its width to its bar. Test browsers only draw bars that float over the content, so this takes the width the way a bar does
    // (every box here is border-box) and measures what the narrower box does to its words.
    const px = Number(v) || 16; let n = 0;
    for (const el of document.querySelectorAll('body *')) { const c = getComputedStyle(el);
      if (!/(auto|scroll)/.test(c.overflowY) || c.scrollbarWidth === 'none' || el.scrollHeight <= el.clientHeight + 1 || !el.getClientRects().length) continue;
      el.style.paddingRight = (parseFloat(c.paddingRight) + px) + 'px'; n++; }
    ok = n > 0; }
  else ok = false;
  await settle(700);
  return ok;
}

export function measure(opt = RULES) {
  const vw = innerWidth, vh = innerHeight, faults = [];
  const name = el => { if (!el || el.nodeType !== 1) return String(el);
    const id = el.id ? '#' + el.id : '', cl = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
    const t = (el.getAttribute('aria-label') || el.textContent || el.value || el.placeholder || '').replace(/\s+/g, ' ').trim().slice(0, 32);
    return el.tagName.toLowerCase() + id + cl + (t ? ' "' + t + '"' : ''); };
  const R = r => [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)];
  const seen = el => el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : true;
  const inter = (a, b) => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });
  const area = r => Math.max(0, r.right - r.left) * Math.max(0, r.bottom - r.top);
  const clips = el => { const a = []; for (let p = el.parentElement; p && p !== document.documentElement; p = p.parentElement) {
    const c = getComputedStyle(p); if (c.overflowX !== 'visible' || c.overflowY !== 'visible' || c.contain.includes('paint')) a.push(p); } return a; };
  const scrolls = p => { const c = getComputedStyle(p); return (/(auto|scroll)/.test(c.overflowY) && p.scrollHeight > p.clientHeight + 1) || (/(auto|scroll)/.test(c.overflowX) && p.scrollWidth > p.clientWidth + 1); };
  // A sticky bar in a panel that scrolls (a header, a footer, a track name) is that panel's edge: the part of anything
  // that has scrolled under it is out of view, as if the panel ended there. Bars are never cut by other bars.
  const BARS = new Map(), isBar = e => getComputedStyle(e).position === 'sticky';
  const barsOf = sc => { if (!BARS.has(sc)) BARS.set(sc, [...sc.querySelectorAll('*')].filter(isBar)); return BARS.get(sc); };
  const inBar = el => { for (let p = el; p && p !== document.body; p = p.parentElement) if (isBar(p)) return true; return false; };
  const vrect = (el, r0) => { let v = inter(r0, { left: 0, top: 0, right: vw, bottom: vh }); const free = !inBar(el);
    for (const p of clips(el)) { v = inter(v, p.getBoundingClientRect());
      if (free && /(auto|scroll)/.test(getComputedStyle(p).overflowY + getComputedStyle(p).overflowX)) for (const bar of barsOf(p)) {
        const b = bar.getBoundingClientRect(), c = getComputedStyle(bar);
        if (!(v.left < b.right && v.right > b.left && v.top < b.bottom && v.bottom > b.top)) continue;
        if (c.top !== 'auto') v.top = Math.max(v.top, b.bottom); else if (c.bottom !== 'auto') v.bottom = Math.min(v.bottom, b.top);
        else if (c.left !== 'auto') v.left = Math.max(v.left, b.right); else if (c.right !== 'auto') v.right = Math.min(v.right, b.left); } }
    return v; };
  const layer = el => { const t = el.closest(TRANSIENT); if (t) return t; const p = el.closest(SHEET_PANELS);
    return p && /^(absolute|fixed)$/.test(getComputedStyle(p).position) ? p : null; };
  const related = (h, el) => h && (h === el || el.contains(h) || h.contains(el));

  // A slider's drawn part is its thumb: an 18 px band through the middle of its box (the box is the touch area).
  const drawn = el => { const r = el.getBoundingClientRect();
    if ((el.matches('input[type=range]') || el.matches('[role=slider]')) && r.height > 18 && r.width > r.height) { const m = (r.top + r.bottom) / 2; return { left: r.left, right: r.right, top: m - 9, bottom: m + 9 }; }
    if (el.matches('[role=slider]') && r.width > 18 && r.height > r.width) { const m = (r.left + r.right) / 2; return { left: m - 9, right: m + 9, top: r.top, bottom: r.bottom }; }
    // A control with no fill, border or shadow (a track name, a text link) is drawn as its words and icon, not its tap area.
    if (!el.matches('input, select, textarea, [role=slider]') && plain(el)) { const c = contentRect(el); if (c) return c; }
    return r; };
  function plain(el) { const c = getComputedStyle(el), clear = v => !v || v === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(v);
    return clear(c.backgroundColor) && c.backgroundImage === 'none' && c.boxShadow === 'none'
      && ['Top', 'Right', 'Bottom', 'Left'].every(k => parseFloat(c['border' + k + 'Width']) === 0 || clear(c['border' + k + 'Color'])); }
  function contentRect(el) { const rg = document.createRange(); rg.selectNodeContents(el);
    const rs = [...rg.getClientRects()].filter(q => q.width > 0 && q.height > 0); if (!rs.length) return null;
    return rs.reduce((a, q) => ({ left: Math.min(a.left, q.left), top: Math.min(a.top, q.top), right: Math.max(a.right, q.right), bottom: Math.max(a.bottom, q.bottom) }),
      { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }); }

  // Every visible line of text, and the part of it on screen.
  const lines = [];
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: n => n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
  for (let n; (n = tw.nextNode());) {
    const el = n.parentElement; if (!el || el.closest('script,style,noscript,template,option,title,[hidden]') || !seen(el)) continue;
    const rg = document.createRange(); rg.selectNodeContents(n);
    for (const r of rg.getClientRects()) { if (r.width < 2 || r.height < 4 || r.right <= 0 || r.bottom <= 0 || r.left >= vw || r.top >= vh) continue;
      const v = vrect(el, r); if (area(v) < 1) continue; lines.push({ el, n, r, v, txt: n.nodeValue.trim().replace(/\s+/g, ' ').slice(0, 40) }); }
  }
  // Only what is on top is seen: a line no sample point of which reaches it is behind an open layer.
  const probe = (r, el) => { const y = (r.top + r.bottom) / 2; return [r.left + Math.min(3, (r.right - r.left) / 4), (r.left + r.right) / 2, r.right - Math.min(3, (r.right - r.left) / 4)]
    .filter(x => x >= 0 && x < vw && y >= 0 && y < vh).map(x => { const h = document.elementFromPoint(x, y); return { ok: related(h, el), h }; }); };
  for (const L of lines) { L.hits = probe(L.v, L.el); L.top = L.hits.some(q => q.ok); }
  const top = lines.filter(L => L.top);
  // Behind means behind another layer (rc.18, Dec 11 evening). A line every point of which shows something of its own layer,
  // or of the page, is covered, not behind: Safari on a Mac that always shows scroll bars drew each preset's waveform over
  // its last lines of tags, and this file skipped those lines as "behind an open layer".
  // Not judged here, and why: a label hidden for screen readers (a 1 px box) is not seen text; a line drawn with
  // pointer-events:none (the toast) is invisible to elementFromPoint, so the probe cannot tell whether it is on top; a sliver
  // under 4 px tall (a line the sticky footer has trimmed to its last pixel) rounds onto the bar.
  const srOnly = el => { const r = el.getBoundingClientRect(); return r.width <= 1 || r.height <= 1; };
  for (const L of lines) if (!L.top && L.hits.length && L.v.bottom - L.v.top >= 4 && !srOnly(L.el) && getComputedStyle(L.el).pointerEvents !== 'none') {
    const bad = L.hits.filter(q => q.h && (layer(q.h) === layer(L.el) || !layer(q.h)));
    if (bad.length === L.hits.length) faults.push({ kind: 'text covered', a: name(L.el), text: L.txt, by: name(bad[0].h), box: R(L.v) }); }

  for (const L of top) {
    // cut: part of the line hidden by a box that does not scroll, or by the window where nothing scrolls it into view
    let vis = inter(L.r, { left: 0, top: 0, right: vw, bottom: vh }), byWindow = area(vis) < area(L.r) - 1, byBox = null, scroller = false;
    for (const p of clips(L.el)) { const v2 = inter(vis, p.getBoundingClientRect()); if (area(v2) < area(vis) - 1) { if (scrolls(p)) scroller = true; else byBox = byBox || p; } vis = v2; }
    const shown = area(L.v) / area(L.r);
    if (shown > 0.02 && shown < 0.98 && (byBox || (byWindow && !scroller))) faults.push({ kind: 'text cut off', a: name(L.el), text: L.txt, by: byBox ? name(byBox) : 'the window', box: R(L.r), shown: +shown.toFixed(2) });
    // covered: some points of the line show something else, in its own layer or a persistent one
    const bad = L.hits.filter(q => !q.ok && q.h && (layer(q.h) === layer(L.el) || !layer(q.h)));
    if (bad.length) faults.push({ kind: 'text partly covered', a: name(L.el), text: L.txt, by: name(bad[0].h), box: R(L.v) });
  }
  for (const el of new Set(top.map(L => L.el))) { if (srOnly(el)) continue;   // a 1 px label for screen readers is not seen text (rc.18, Dec 15: hit at 1440 x 700)
    const c = getComputedStyle(el);
    if (c.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) faults.push({ kind: 'text ends in …', a: name(el), over: el.scrollWidth - el.clientWidth });
    else if (c.overflowX !== 'visible' && !/(auto|scroll)/.test(c.overflowX) && el.scrollWidth > el.clientWidth + 1) faults.push({ kind: 'text cut off', a: name(el), by: 'its own box', over: el.scrollWidth - el.clientWidth });
    else if (c.overflowY !== 'visible' && !/(auto|scroll)/.test(c.overflowY) && el.scrollHeight > el.clientHeight + 2) faults.push({ kind: 'text cut off', a: name(el), by: 'its own box', over: el.scrollHeight - el.clientHeight });
  }
  // A field's own words: its value, else its placeholder, else (a select) the chosen option, must fit its box.
  for (const el of document.querySelectorAll('input:not([type]),input[type=text],input[type=search],input[type=url],select')) {
    const r = el.getBoundingClientRect(); if (!seen(el) || r.width < 1 || r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
    if (!related(document.elementFromPoint(Math.min(vw - 1, Math.max(0, (r.left + r.right) / 2)), Math.min(vh - 1, Math.max(0, (r.top + r.bottom) / 2))), el)) continue;
    const t = el.tagName === 'SELECT' ? (el.options[el.selectedIndex] || {}).text : (el.value || el.placeholder); if (!t) continue;
    const cs = getComputedStyle(el), s = document.createElement('span');
    s.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:${cs.font};letter-spacing:${cs.letterSpacing}`; s.textContent = t; document.body.appendChild(s);
    const need = s.getBoundingClientRect().width, room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - (el.tagName === 'SELECT' ? 14 : 0); s.remove();
    if (need > room + 1) faults.push({ kind: 'text ends in …', a: name(el), text: t.slice(0, 40), over: Math.round(need - room) });
  }

  // Controls on top, measured by the part drawn and on screen.
  const ctrls = [...document.querySelectorAll(CTRL)].filter(el => { const r = el.getBoundingClientRect(); if (!seen(el) || r.width < 1 || r.height < 1) return false;
    if (el.tagName === 'INPUT' && ['checkbox', 'radio'].includes(el.type) && el.closest('label')) return false;
    el.__v = vrect(el, drawn(el)); if (area(el.__v) < 1) return false;
    const P = [[(r.left + r.right) / 2, (r.top + r.bottom) / 2], [r.left + 2, r.top + 2], [r.right - 2, r.bottom - 2]].filter(([x, y]) => x >= 0 && y >= 0 && x < vw && y < vh);
    return P.some(([x, y]) => related(document.elementFromPoint(x, y), el)); });
  const gapOf = (a, b) => { const dx = Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right)), dy = Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom));
    if (dx === 0 && dy === 0) return { overlap: area(inter(a, b)) > 2, gap: 0 }; if (dx > 0 && dy > 0) return null; return { overlap: false, gap: dx || dy }; };
  const capsule = (a, b) => (a.parentElement === b.parentElement && a.parentElement.matches(CAPSULE)) || (a.closest('[role=menu]') && a.closest('[role=menu]') === b.closest('[role=menu]'));
  const timeline = (a, b) => a.matches(TIMELINE) && b.matches(TIMELINE);
  for (let i = 0; i < ctrls.length; i++) for (let j = i + 1; j < ctrls.length; j++) { const a = ctrls[i], b = ctrls[j];
    if (a.contains(b) || b.contains(a) || layer(a) !== layer(b)) continue; const g = gapOf(a.__v, b.__v); if (!g) continue;
    if (g.overlap) faults.push({ kind: 'controls overlap', a: name(a), b: name(b), box: R(a.__v), box2: R(b.__v) });
    else if (g.gap < opt.controlGap && !capsule(a, b) && !timeline(a, b)) faults.push({ kind: 'controls too close', a: name(a), b: name(b), gap: +g.gap.toFixed(1), box: R(a.__v), box2: R(b.__v) }); }
  // A control stays inside the card it sits in, the nearest box drawn with its own border or ground (Song tools' Settings and
  // Finish ran 2 px past theirs at 1440). A box that clips or scrolls ends the search: the cut-off rules measure that.
  const alpha = v => { if (!v || v === 'transparent') return 0; const m = v.match(/rgba?\(([^)]*)\)/); if (!m) return 1; const p = m[1].split(/[\s,\/]+/).filter(Boolean); return p.length > 3 ? parseFloat(p[3]) : 1; };
  const isCard = a => { const c = getComputedStyle(a); if (c.display.startsWith('inline') || c.display === 'contents') return false;
    const edges = ['Top', 'Right', 'Bottom', 'Left'].filter(k => parseFloat(c['border' + k + 'Width']) > 0 && c['border' + k + 'Style'] !== 'none' && alpha(c['border' + k + 'Color']) > 0.05).length;
    return edges >= 2 || alpha(c.backgroundColor) > 0.05; };
  for (const c of ctrls) { if (c.matches(TIMELINE)) continue;
    for (let a = c.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
      const s = getComputedStyle(a); if (s.overflowX !== 'visible' || s.overflowY !== 'visible') break;
      if (!isCard(a)) continue;
      const r = a.getBoundingClientRect(), v = c.__v, out = Math.max(r.left - v.left, v.right - r.right, r.top - v.top, v.bottom - r.bottom);
      if (out > 0.5) faults.push({ kind: 'control spills out of its card', a: name(c), b: name(a), over: +out.toFixed(1) });
      break; } }
  for (const L of top) { const own = L.el.closest(CTRL);
    for (const c of ctrls) { if (c === own || c.contains(L.el) || L.el.contains(c) || (own && (own.contains(c) || c.contains(own) || capsule(own, c))) || layer(c) !== layer(L.el)) continue;
      const g = gapOf(L.v, c.__v); if (!g) continue;
      if (g.overlap) faults.push({ kind: 'text overlaps a control', a: name(L.el), text: L.txt, b: name(c), box: R(L.v), box2: R(c.__v) });
      else if (g.gap < opt.textGap) faults.push({ kind: 'text too close to a control', a: name(L.el), text: L.txt, b: name(c), gap: +g.gap.toFixed(1), box: R(L.v), box2: R(c.__v) }); } }
  for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) { const A = top[i], B = top[j];
    if (A.n === B.n || layer(A.el) !== layer(B.el)) continue; const I = inter(A.v, B.v);
    if (I.right - I.left > 1 && I.bottom - I.top > 2) faults.push({ kind: 'text overlaps text', a: name(A.el), text: A.txt, b: name(B.el), text2: B.txt }); }
  // A control gives its words the room they need: their width on screen never exceeds the width inside its padding. A first
  // visit at 1440 drew "▶ Play" (38 px) in a 36 px button with 14 px sides (8 px of room): the ▶ outside the fill, only 1 px
  // past the edge, so nothing above saw it. Measured as the words' whole width, not where they sit: a timeline clip's name
  // may start in its padding by design and still have room to spare.
  // rc.18 (Dec 15): words in a box positioned absolutely inside their control (a MIDI clip's name, 5 px from each edge) are
  // given that box, not the control's padding: the room is the part of that box on the control, less the box's own padding.
  // Before, a one-bar clip (44 px, 8 px padding) was said to give "Verse" 28 px; its name box gives it 34 and it sits whole.
  const placed = (el, own) => { for (let e = el; e && e !== own; e = e.parentElement) if (/^(absolute|fixed)$/.test(getComputedStyle(e).position)) return e; return null; };
  const words = new Map();
  for (const L of top) { const own = L.el.closest(CTRL);
    if (!own || own.matches('input, select, textarea, [role=slider]') || plain(own) || getComputedStyle(own).overflowX !== 'visible') continue;
    const w = words.get(own) || { left: Infinity, right: -Infinity, txt: [], box: placed(L.el, own) }; w.left = Math.min(w.left, L.v.left); w.right = Math.max(w.right, L.v.right); w.txt.push(L.txt); words.set(own, w); }
  for (const [own, w] of words) { const c = getComputedStyle(own), box = w.box;
    const room = box ? (() => { const q = box.getBoundingClientRect(), o = own.getBoundingClientRect(), bc = getComputedStyle(box);
        return Math.min(q.right, o.right) - Math.max(q.left, o.left) - parseFloat(bc.paddingLeft) - parseFloat(bc.paddingRight); })()
      : own.getBoundingClientRect().width - parseFloat(c.borderLeftWidth) - parseFloat(c.paddingLeft) - parseFloat(c.borderRightWidth) - parseFloat(c.paddingRight);
    const over = (w.right - w.left) - room;
    if (over > 1) faults.push({ kind: 'words wider than their control', a: name(own), text: w.txt.join(' ').slice(0, 40), over: +over.toFixed(1) }); }
  // A control is as tall as its words. Safari does not grow a button laid out as a grid or a flex box (a stretched item with a
  // min-height) when its words wrap to more lines than the layout planned for: "Warm keys / Soft Rhodes · Lush · Warm" drew
  // 78 px of words in a 47 px button, half above its top edge and half into the waveform under it. Every line counts here,
  // covered or not: a line pushed under the next thing is exactly what spilling does. Plain controls too (no fill or border):
  // both buttons that spilled were plain, and a box that does not hold its own words is the fault whether or not it is drawn.
  const tall = new Map();
  for (const L of lines) { const own = L.el.closest(CTRL);
    if (!own || own.matches('input, select, textarea, [role=slider]') || getComputedStyle(own).overflowY !== 'visible') continue;
    const w = tall.get(own) || { top: Infinity, bottom: -Infinity, txt: [] }; w.top = Math.min(w.top, L.r.top); w.bottom = Math.max(w.bottom, L.r.bottom); w.txt.push(L.txt); tall.set(own, w); }
  for (const [own, w] of tall) { const r = own.getBoundingClientRect(), out = Math.max(r.top - w.top, w.bottom - r.bottom);
    if (out > 1) faults.push({ kind: 'words spill out of their control', a: name(own), text: w.txt.join(' ').slice(0, 40), out: +out.toFixed(1), box: R(r) }); }
  // Nothing sits against the side of the panel it is in. Philip, 2026-12-23, "Issues", with two pictures: a headline 1 px from its
  // panel's left edge and a button 1 px from its right one, over content set in by 20 px. Every rule here passed that: the words
  // were whole and nothing overlapped. Only an edge that is drawn counts: a line on that side, or a ground unlike the one behind
  // it (a drum's name sits at the edge of its table cell, but the cell has the grid's own ground, so no edge is seen there).
  // A box that slides that way ends the search: what it holds runs past its edge by design. So does the app itself: its edge is
  // the window's, where a bar's last tile belongs.
  const behind = a => { for (let p = a.parentElement; p; p = p.parentElement) { const c = getComputedStyle(p); if (alpha(c.backgroundColor) > 0.5 || c.backgroundImage !== 'none') return c.backgroundColor + (c.backgroundImage !== 'none' ? ' picture' : ''); } return ''; };
  const drawnEdge = (a, k) => { const c = getComputedStyle(a); return (parseFloat(c['border' + k + 'Width']) > 0 && c['border' + k + 'Style'] !== 'none' && alpha(c['border' + k + 'Color']) > 0.05) || (alpha(c.backgroundColor) > 0.5 && c.backgroundColor !== behind(a)); };
  // Not judged, by design: the numbers of a scale mark the very edge they stand at, and a piano's keys are its keyboard's edge.
  const sides = (el, r, text) => { if (el.matches(TIMELINE) || el.closest(CAPSULE) || el.closest('.sa-escale, .prkeys')) return;
    for (const [k, gapTo] of [['Left', q => r.left - q.left], ['Right', q => q.right - r.right], ['Top', q => r.top - q.top], ['Bottom', q => q.bottom - r.bottom]]) for (let a = el.parentElement; a && a !== document.body && a !== document.documentElement && a.id !== 'app'; a = a.parentElement) {
      const s = getComputedStyle(a), side = k === 'Left' || k === 'Right'; if (side ? /(auto|scroll)/.test(s.overflowX) && a.scrollWidth > a.clientWidth + 1 : /(auto|scroll)/.test(s.overflowY) && a.scrollHeight > a.clientHeight + 1) break; if (!drawnEdge(a, k)) continue;
      const gap = gapTo(a.getBoundingClientRect()); if (gap > -1 && gap < opt.edgeGap) faults.push({ kind: 'against the edge of its panel', a: name(el), text, b: k.toLowerCase() + ' of ' + name(a).split(' "')[0], gap: +gap.toFixed(1), box: R(r) }); break; } };
  for (const L of top) { const own = L.el.closest(CTRL); if ((!own || plain(own)) && !srOnly(L.el)) sides(own || L.el, L.r, L.txt); }
  for (const c of ctrls) if (!plain(c)) sides(c, c.getBoundingClientRect(), '');
  // A space the words were written with is drawn. "▶ Play": the word is a box of its own in a flex button, and a box drops
  // a space it starts with, so the ▶ touched the P. Only a space that is in the words and drawn 0 wide counts.
  for (const n of new Set(top.map(L => L.n))) { const own = n.parentElement.closest(CTRL); if (!own || !/^\s/.test(n.nodeValue)) continue;
    const rg = document.createRange(); rg.setStart(n, 0); rg.setEnd(n, 1); if (rg.getBoundingClientRect().width > 0.5) continue;
    const L = top.find(q => q.n === n), y = (L.r.top + L.r.bottom) / 2;
    const P = top.find(q => q.n !== n && q.el.closest(CTRL) === own && Math.abs((q.r.top + q.r.bottom) / 2 - y) < 4 && q.r.right <= L.r.left + 1 && L.r.left - q.r.right < 2);
    if (P) faults.push({ kind: 'words touch', a: name(own), text: P.txt + ' | ' + L.txt, gap: +(L.r.left - P.r.right).toFixed(1) }); }
  // A word is never broken across lines: "Reggaetó / n", a title in the 215 px Sounds column at 1440 allowed to break
  // anywhere. A break after a space, a hyphen or a slash is a line break, not a broken word.
  for (const n of new Set(top.map(L => L.n))) { const t = n.nodeValue, rg = document.createRange(); rg.selectNodeContents(n); if (rg.getClientRects().length < 2) continue;
    let prevTop = null, prevCh = '';
    for (let i = 0; i < t.length; i++) { const ch = t[i]; if (/\s/.test(ch)) { prevCh = ch; continue; }
      rg.setStart(n, i); rg.setEnd(n, i + 1); const r = rg.getBoundingClientRect(); if (!r.width) { prevCh = ch; continue; }
      if (prevTop !== null && r.top > prevTop + 2 && /[\p{L}\p{N}]/u.test(prevCh) && /[\p{L}\p{N}]/u.test(ch)) {
        faults.push({ kind: 'word broken across lines', a: name(n.parentElement), text: t.slice(Math.max(0, i - 10), i) + '|' + t.slice(i, i + 6) }); break; }
      prevTop = r.top; prevCh = ch; } }
  // A line never starts with a separator: a wrapped "Soft Rhodes · Lush · Warm" put "· Lush ·" on a line of its own.
  // Nor with a unit torn from its number: "Moody · 90" / "BPM · Am" (and earlier today "−14" / "LUFS").
  const UNIT = /^(BPM|LUFS|dBTP|dBFS|dB|kHz|Hz|ms)\b/;
  for (const n of new Set(top.map(L => L.n))) { const t = n.nodeValue; if (!/[·•]/.test(t) && !/\d\s+(BPM|LUFS|dBTP|dBFS|dB|kHz|Hz|ms)\b/.test(t)) continue;
    const rg = document.createRange(); let lastTop = null, lastCh = '';
    for (let i = 0; i < t.length; i++) { if (/\s/.test(t[i])) continue; rg.setStart(n, i); rg.setEnd(n, i + 1); const r = rg.getBoundingClientRect(); if (!r.width) continue;
      if (lastTop !== null && r.top > lastTop + 2 && /[·•]/.test(t[i])) faults.push({ kind: 'line starts with a separator', a: name(n.parentElement), text: t.slice(i, i + 24) });
      if (lastTop !== null && r.top > lastTop + 2 && /\d/.test(lastCh) && UNIT.test(t.slice(i))) faults.push({ kind: 'number split from its unit', a: name(n.parentElement), text: t.slice(Math.max(0, i - 6), i + 6) });
      if (lastTop === null || r.top > lastTop + 2) lastTop = r.top; lastCh = t[i]; } }
  // A label and its value are one thing; the next control's label is another (rc.18, Dec 13). When a word sits nearer the
  // next item's words than its own partner's on the same row, a person reads the two as one: the Lead row drew "C" 13 px
  // from "Low" and about 100 px from its own "Pan", so it read "C Low", "0.0 dB Mid". Words inside controls are left to the
  // control rules; a word with no partner in its item (a lone link, a badge) has nothing to be mistaken for.
  // Each word's group is the child of the two words' nearest shared box that holds it: the Pan control holds "Pan" and "C".
  const groupsOf = (a, b) => { const up = new Set(); for (let p = a; p; p = p.parentElement) up.add(p); let c = b; while (c && !up.has(c)) c = c.parentElement;
    const under = (x) => { let p = x; while (p && p.parentElement !== c) p = p.parentElement; return p || x; }; return [under(a), under(b)]; };
  // Words that are a control's own label are left to the control rules (a slider's readout is not its label). A drawn edge
  // between two words (a strip, a capsule, a badge) separates them already.
  const LABELLED = 'button, a[href], summary, select, [role=button], [role=tab], [role=menuitem], [role=option], [role=checkbox], [role=switch]';
  // ...unless the control is drawn as bare words (no fill, edge or shadow: the mixer's click-to-type readouts), which read as text.
  const drawnControl = el => { const c = el.closest(LABELLED); return !!c && !plain(c); };
  const cardOf = el => { for (let p = el; p && p !== document.body; p = p.parentElement) if (isCard(p)) return p; return null; };
  const sameRow = (a, b) => Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) >= 0.5 * Math.min(a.bottom - a.top, b.bottom - b.top);
  const partner = (L, I) => top.filter(q => q !== L && I.contains(q.el) && sameRow(q.v, L.v))
    .reduce((m, q) => Math.min(m, Math.max(0, q.v.left >= L.v.right ? q.v.left - L.v.right : L.v.left - q.v.right)), Infinity);
  for (const A of top) for (const B of top) { if (A === B || B.v.left < A.v.right - 1 || !sameRow(A.v, B.v) || layer(A.el) !== layer(B.el)) continue;
    const g = B.v.left - A.v.right; if (g >= 40 || drawnControl(A.el) || drawnControl(B.el) || cardOf(A.el) !== cardOf(B.el)) continue;
    const [IA, IB] = groupsOf(A.el, B.el); if (IA === IB || IA.contains(IB) || IB.contains(IA)) continue;
    const pA = partner(A, IA), pB = partner(B, IB);
    if ((isFinite(pA) && g < pA) || (isFinite(pB) && g < pB)) faults.push({ kind: 'words read as one with the next', a: name(A.el), text: A.txt + ' | ' + B.txt, gap: +g.toFixed(1), own: Math.round(Math.min(pA, pB)) }); }
  return { vw, vh, examined: { lines: top.length, behindLayers: lines.length - top.length, controls: ctrls.length }, faults };
}

// One screen: open it, measure it. Fails when the screen could not be opened (that proves nothing) or when anything is found.
export async function spacing(state) {
  const opened = await openState(state);
  const m = measure();
  const kinds = {}; m.faults.forEach(f => kinds[f.kind] = (kinds[f.kind] || 0) + 1);
  return { pass: opened && m.examined.lines > 0 && m.examined.controls > 0 && m.faults.length === 0, opened, state, examined: m.examined, kinds,
    faults: m.faults.slice(0, 12).map(f => [f.kind, f.a, f.text || '', f.b || f.by || '', f.gap != null ? f.gap + 'px' : (f.over != null ? '+' + f.over + 'px' : '')].filter(Boolean).join(' | ')),
    allFaults: m.faults.length };
}

// One screen and every page of one box on it that scrolls (rc.18, Dec 11 evening). A screen at rest is measured at the top
// of its lists only: the Sounds link field ("Paste an audio link…" in 79 px of room) sat under the list's footer at rest
// and was never measured. This scrolls the box a page at a time (a page is what shows between its sticky bars, with 48 px
// kept from the page before) to its end, measures each page, and reports each fault once. Fails when the box is not there
// or does not scroll (that proves nothing). Limit: a sticky bar that appears only after scrolling is not in the page size.
export async function spacingPages(state, id) {
  const opened = await openState(state), sc = $(id);
  if (!opened || !sc || !sc.getClientRects().length || sc.scrollHeight <= sc.clientHeight + 1)
    return { pass: false, opened, state, id, why: !sc ? 'no #' + id : 'nothing to page through' };
  // The box itself must be on screen: below 1400 px the Sounds panel is a closed sheet parked off the left edge, and paging
  // it there measured only the rest of the page and passed over nothing.
  const rb = sc.getBoundingClientRect(), shown = Math.max(0, Math.min(rb.right, innerWidth) - Math.max(rb.left, 0));
  if (shown < rb.width * 0.9 || rb.bottom <= 0 || rb.top >= innerHeight)
    return { pass: false, opened, state, id, why: '#' + id + ' is not on screen (' + Math.round(rb.left) + '..' + Math.round(rb.right) + ' of ' + innerWidth + ')' };
  // A page is the part seen between the box's sticky bars, not its height: the Sounds list shows ~530 of its 778 px between
  // its header and footer, and a step of the whole height carried the link field from under the footer to under the header
  // without it ever being measured in between.
  const r0 = sc.getBoundingClientRect(); let seeTop = r0.top, seeBottom = r0.bottom;
  for (const e of sc.querySelectorAll('*')) { const c = getComputedStyle(e); if (c.position !== 'sticky' || !e.getClientRects().length) continue; const q = e.getBoundingClientRect();
    if (c.top !== 'auto') seeTop = Math.max(seeTop, q.bottom); else if (c.bottom !== 'auto') seeBottom = Math.min(seeBottom, q.top); }
  const step = Math.max(40, Math.round(seeBottom - seeTop) - 48), max = sc.scrollHeight - sc.clientHeight, seen = new Map(),
    examined = { lines: 0, controls: 0, pages: 0, scrollHeight: sc.scrollHeight, seen: Math.round(seeBottom - seeTop), step };
  for (let y = 0; ; y = Math.min(max, y + step)) {
    sc.scrollTop = y; await settle(250); const m = measure();
    examined.lines += m.examined.lines; examined.controls += m.examined.controls; examined.pages++;
    for (const f of m.faults) { const k = [f.kind, f.a, f.text, f.b, f.by].join('|'); if (!seen.has(k)) seen.set(k, Object.assign({ at: y }, f)); }
    if (y >= max) break; }
  const faults = [...seen.values()], kinds = {}; faults.forEach(f => kinds[f.kind] = (kinds[f.kind] || 0) + 1);
  return { pass: examined.lines > 0 && examined.controls > 0 && faults.length === 0, opened, state, id, examined, kinds,
    faults: faults.slice(0, 12).map(f => ['@' + f.at, f.kind, f.a, f.text || '', f.b || f.by || '', f.gap != null ? f.gap + 'px' : (f.over != null ? '+' + f.over + 'px' : '')].filter(Boolean).join(' | ')),
    allFaults: faults.length };
}

// rc.18, Dec 13: the toast. It is a floating message, and covering the page for its two and a half seconds is what one is.
// What it may never do: be hidden itself (it sat under the first-visit tour card and behind every dialog's backdrop, so its
// own words were cut), or sit on the card, sheet, menu or dialog that is open, which is what the person is reading.
// Shown through the app's own toast with a message as long as the long ones are, on the screen as opened.
export async function toastClear(state) {
  if (!(await openState(state))) return { pass: false, why: 'did not open ' + state };
  S().toast('Groove built across every section. The kick is on the floor; one Undo puts it back.'); await settle(450);
  const t = document.querySelector('#toast.show'); if (!t) return { pass: false, why: 'no toast showing' };
  const r = t.getBoundingClientRect(), W = innerWidth, H = innerHeight;
  const pe = t.style.pointerEvents; t.style.pointerEvents = 'auto';   // pointer-events none hides it from elementFromPoint
  const pts = [[.06, .5], [.5, .5], [.94, .5], [.5, .15], [.5, .85]].map(([x, y]) => [r.left + x * r.width, r.top + y * r.height]);
  const hidden = pts.filter(([x, y]) => { const h = document.elementFromPoint(x, y); return !(h && (h === t || t.contains(h))); }).length;
  t.style.pointerEvents = pe;
  const vis = e => e.getClientRects().length && (!e.checkVisibility || e.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
  const big = q => q.width * q.height > 0.85 * W * H;   // a backdrop: what is read is the card inside it
  const layers = [];
  for (const e of document.querySelectorAll(TRANSIENT + ',' + SHEET_PANELS)) { if (!vis(e) || e.contains(t)) continue;
    if (e.matches(SHEET_PANELS) && !/^(absolute|fixed)$/.test(getComputedStyle(e).position)) continue;
    const q = e.getBoundingClientRect(); if (!big(q)) { layers.push(e); continue; }
    for (const c of e.children) if (vis(c) && !big(c.getBoundingClientRect())) layers.push(c); }
  const nm = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.split(/\s+/)[0] : '');
  const over = layers.filter(e => { const q = e.getBoundingClientRect(); return q.left < r.right - 1 && q.right > r.left + 1 && q.top < r.bottom - 1 && q.bottom > r.top + 1; }).map(nm);
  const inView = r.left >= 0 && r.top >= 0 && r.right <= W && r.bottom <= H;
  return { pass: !hidden && !over.length && inView, W, hidden, over, inView, rect: [r.left, r.top, r.right, r.bottom].map(Math.round) };
}
