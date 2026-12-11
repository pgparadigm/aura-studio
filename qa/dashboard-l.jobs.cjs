// Runner jobs for L, what a person sees (qa/dashboard-l.qa.js). Loaded by qa/run.cjs when present; in the default set.
// One job per screen and width: the screen is opened by its own control, then measured as drawn.
module.exports = (job, V) => {
  const PHONES = [['375', V.phone], ['390', [390, 844]]];
  const DESKS = [['1024', V.w1024], ['1280', V.w1280], ['1440', V.w1440]];
  const PHONE_SCREENS = ['ptab:arrange', 'ptab:sounds', 'ptab:mix', 'ptab:mix+group:drums', 'ptab:mix+group:vox', 'ptab:aura', 'more', 'ask', 'create', 'export'];
  const DESK_SCREENS = ['base', 'guided', 'etab:grid', 'etab:piano', 'etab:lyrics', 'etab:coach', 'etab:perform', 'mixcheck', 'sources',
    'ask', 'bpm', 'key', 'projmenu', 'create', 'tool:Architect', 'tool:Transitions', 'tool:Finish', 'tool:Settings',
    'group:drums', 'group:vox', 'group:drums+group:vox', 'export'];
  const add = (w, vp, s) => job('l', 'spacing@' + w + ':' + s, { file: 'l', vp, steps: [{ fn: 'spacing', args: [s] }] });
  PHONES.forEach(([w, vp]) => PHONE_SCREENS.forEach(s => add(w, vp, s)));
  DESKS.forEach(([w, vp]) => DESK_SCREENS.forEach(s => add(w, vp, s)));
  job('l', 'spacing@1440:welcome', { file: 'l', vp: V.w1440, firstRun: true, steps: [{ fn: 'spacing', args: ['welcome'] }] });
  job('l', 'spacing@390:welcome', { file: 'l', vp: [390, 844], firstRun: true, steps: [{ fn: 'spacing', args: ['welcome'] }] });
};
