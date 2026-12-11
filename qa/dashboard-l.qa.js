// L: what a person sees (rc.18, 2026-12-11). Philip, the same day: "some texts and some CTAs look too close to each other,
// and texts not fully visible. This has been the issue since we started." The ship gate's layout check only proved there
// was no sideways scroll, so none of that could fail it. This measures it, on the screen as drawn:
//   text: never cut off (by a box that does not scroll, or by the window), never ended with "…", never partly covered;
//   nothing overlaps anything else in the same layer;
//   separate controls keep 8 px apart, text keeps 6 px from a control it is not part of.
// Exempt, by design and named here: controls built as one capsule (the transport, tempo and key, the mode switch, a tab
// strip) and timeline blocks that touch end to end. An open popover, sheet, tour card or dialog is its own layer: it may sit
// over the page, but inside it the same rules hold. A slider is measured by its thumb, the part that is drawn.
const $ = id => document.getElementById(id);
const settle = (ms = 450) => new Promise(r => setTimeout(r, ms));
const S = () => window.__auraSuite;

export const RULES = { controlGap: 8, textGap: 6 };
const TRANSIENT = '#projmenu, [role=menu], #auraTour, .tourcard, .xpop, #guideSheet, #mixFindings, #welcome.on, #msheet, .msheetcard, #createSheet, #beatSheet, [role=dialog], dialog[open]';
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
  for (const el of new Set(top.map(L => L.el))) {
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
