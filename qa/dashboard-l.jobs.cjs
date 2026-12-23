// Runner jobs for L, what a person sees (qa/dashboard-l.qa.js). Loaded by qa/run.cjs when present; in the default set.
// One job per screen and width: the screen is opened by its own control, then measured as drawn.
module.exports = (job, V) => {
  // rc.18 (2026-12-15): and the sizes Philip actually sees. His Mac is 1440 x 900 points with 778 usable under the menu bar
  // and Dock, so Safari, maximized, shows about 1440 x 700 (the suite measured 1440 x 900, 200 px taller than his window);
  // Safari on his iPhone 14 Pro shows 393 x about 660 between its bars.
  const PHONES = [['375', V.phone], ['390', [390, 844]], ['393x660', [393, 660]]];
  const DESKS = [['1024', V.w1024], ['1280', V.w1280], ['1440', V.w1440], ['1440x700', [1440, 700]]];
  // rc.18 (Dec 15): and every editor the phone's Mix tab holds, which no job had opened on a phone.
  const PHONE_SCREENS = ['ptab:arrange', 'ptab:sounds', 'ptab:mix', 'ptab:mix+group:drums', 'ptab:mix+group:vox', 'ptab:aura', 'more', 'ask', 'create', 'export',
    'ptab:mix+etab:grid', 'ptab:mix+etab:piano', 'ptab:mix+etab:lyrics', 'ptab:mix+etab:coach', 'ptab:mix+etab:perform', 'ptab:mix+mixcheck', 'ptab:mix+sources'];
  const DESK_SCREENS = ['base', 'guided', 'etab:grid', 'etab:piano', 'etab:lyrics', 'etab:coach', 'etab:perform', 'mixcheck', 'sources',
    'ask', 'bpm', 'key', 'projmenu', 'create', 'tool:Architect', 'tool:Transitions', 'tool:Finish', 'tool:Settings',
    'group:drums', 'group:vox', 'group:drums+group:vox', 'export'];
  const add = (w, vp, s) => job('l', 'spacing@' + w + ':' + s, { file: 'l', vp, steps: [{ fn: 'spacing', args: [s] }] });
  PHONES.forEach(([w, vp]) => PHONE_SCREENS.forEach(s => add(w, vp, s)));
  DESKS.forEach(([w, vp]) => DESK_SCREENS.forEach(s => add(w, vp, s)));
  // 2026-12-23: and the windows in between, which no job had opened: half a Mac's screen (720), a tablet held upright (768).
  // A bar with its words 1 px from the panel's edge lived there, and the mixer with a group opened covered its own names.
  [['600', [600, 778]], ['720', [720, 778]]].forEach(([w, vp]) => ['base', 'ask', 'create'].forEach(s => add(w, vp, s)));
  [['768', [768, 778]], ['900', [900, 778]]].forEach(([w, vp]) => ['base', 'guided', 'etab:grid', 'etab:piano', 'ask', 'create', 'group:drums'].forEach(s => add(w, vp, s)));
  job('l', 'spacing@1440:welcome', { file: 'l', vp: V.w1440, firstRun: true, steps: [{ fn: 'spacing', args: ['welcome'] }] });
  job('l', 'spacing@390:welcome', { file: 'l', vp: [390, 844], firstRun: true, steps: [{ fn: 'spacing', args: ['welcome'] }] });
  // rc.18, Dec 11 evening: Philip's Safari showed what these never did. A first visit (the demo, its tour, the Guided bar)
  // at every desk width, and every desk screen's base with the scroll bars a Mac draws when it always shows them.
  job('l', 'spacing@1024:welcome', { file: 'l', vp: V.w1024, firstRun: true, steps: [{ fn: 'spacing', args: ['welcome'] }] });
  job('l', 'spacing@1280:welcome', { file: 'l', vp: V.w1280, firstRun: true, steps: [{ fn: 'spacing', args: ['welcome'] }] });
  job('l', 'spacing@1440x700:welcome', { file: 'l', vp: [1440, 700], firstRun: true, steps: [{ fn: 'spacing', args: ['welcome'] }] });
  job('l', 'spacing@393x660:welcome', { file: 'l', vp: [393, 660], firstRun: true, steps: [{ fn: 'spacing', args: ['welcome'] }] });
  DESKS.forEach(([w, vp]) => add(w, vp, 'scrollbar:16'));
  job('l', 'spacing@1440:welcome+scrollbar:16', { file: 'l', vp: V.w1440, firstRun: true, steps: [{ fn: 'spacing', args: ['welcome+scrollbar:16'] }] });
  // Every page of each box that scrolls, not only its top (the Sounds list is four to five screens deep at every width).
  const pages = (w, vp, s, id) => job('l', 'pages@' + w + ':' + s + '#' + id, { file: 'l', vp, steps: [{ fn: 'spacingPages', args: [s, id] }] });
  // Below 1400 px the Sounds panel is a sheet: opened by its own button, or the page-through has nothing on screen to read.
  DESKS.forEach(([w, vp]) => { pages(w, vp, w.startsWith('1440') ? 'base' : 'panel:sounds', 'browser'); pages(w, vp, 'base', 'studioArr'); });
  pages('1440', V.w1440, 'scrollbar:16', 'browser');
  PHONES.forEach(([w, vp]) => { pages(w, vp, 'ptab:sounds', 'browser'); pages(w, vp, 'ptab:aura', 'inspectHost'); });
  // The toast, on every screen where something is open over the page (and on the first visit, with its tour card).
  const toast = (w, vp, s, first) => job('l', 'toast@' + w + ':' + s, { file: 'l', vp, firstRun: !!first, steps: [{ fn: 'toastClear', args: [s] }] });
  PHONES.forEach(([w, vp]) => { toast(w, vp, 'welcome', true); ['base', 'more', 'ask', 'create', 'export'].forEach(s => toast(w, vp, s)); });
  DESKS.forEach(([w, vp]) => { toast(w, vp, 'welcome', true); ['base', 'ask', 'projmenu', 'create', 'export', 'tool:Settings', 'bpm'].forEach(s => toast(w, vp, s)); });
};
