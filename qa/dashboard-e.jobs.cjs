// Runner jobs for sub-project E (qa/dashboard-e.qa.js). Loaded by qa/run.cjs when present.
// `base: true` runs the check on the f304607 build too (served from --base-root) and passes only when
// both runs pass AND their `key` is identical: the way "unchanged" is proven rather than assumed.
module.exports = (job, V) => {
  const e = (id, o) => job('e', id, o);
  // Phase 1: levels in dB and the control
  e('e1DbLabels', { audio: true });
  e('e1Law');
  e('e1TypeIn');
  e('e1Reset');
  e('e1Fine');
  e('e1Wheel');
  e('e1Saved', { base: true });
  e('e1Undo', { audio: true });
  // Phase 2: compact mixer, Drums group, detail row, solo, listening mute
  e('e3Group');
  e('e3Select');
  e('e2Solo', { audio: true });
  e('e4Detail', { audio: true });
  e('e4Listen', { audio: true });
  e('e4Fits@1024', { vp: V.w1024, steps: [{ fn: 'e4Fits' }] });
  e('e4Fits@1280', { vp: V.w1280, steps: [{ fn: 'e4Fits' }] });
  e('e4Fits@1440', { vp: V.w1440, steps: [{ fn: 'e4Fits' }] });
  // Phase 3: meters and the Master's loudness
  e('e2Sine', { audio: true });
  e('e2HardLeft', { audio: true });
  e('e2AsIsFollowsSong', { audio: true });
  e('e2Square', { audio: true });
  e('e2Silence', { audio: true });
  e('e2Scale', { audio: true });
  e('e2Ebu', { audio: true });
  e('e2TruePeak', { audio: true });
  e('e2MasterMatchesExport', { audio: true });
  e('e2Limiting', { audio: true });
  e('e2Hold', { audio: true });
  e('e2MasterDisplay', { audio: true });
  e('e2MasterAsExported', { audio: true });
  e('e2EngineRepeats');
  e('e2ExportGraph', { base: true });
  e('e2GraphSeesThroughGC');   // the instrument e2ExportGraph uses, through a garbage collection
  // The rendered audio against the engine's own run-to-run variation (needs --base-root).
  e('e2ExportJitter');
  // The jitter rule itself, against recorded measurements (no browser audio involved)
  e('e2JitterRule');
  // Phase 4: Check my mix on the measured audio
  e('e6Measured');
  e('e6Show');
  e('e6Demo');
  e('e6Novice');
  e('e6Guided');
  e('e6Windows');
  e('e6PanelFollows');
  // Phase 5: every control's real value and unit
  e('e5Units', { audio: true });
  e('e5Balance');
  // The export's take placement against the live context's settled output latency
  e('e7ExportLatency', { audio: true });
  e('e7ExportLatencyHeld', { audio: true });
  // Two named-not-fixed items, fixed on Philip's word: the undefined --electric-violet, the header Vol readout
  e('e8Violet');
  e('e8HeaderVol@375', { vp: V.phone, steps: [{ fn: 'e8HeaderVol', args: ['header'] }] });
  e('e8HeaderVol@1024', { vp: V.w1024, steps: [{ fn: 'e8HeaderVol', args: ['more'] }] });
  // S7 (13.9.0-rc.5): from 1120 px the sliders live in the tempo popover (they were under ⋯ at 1280 and 1440, in the bar at 1920).
  e('e8HeaderVol@1280', { vp: V.w1280, steps: [{ fn: 'e8HeaderVol', args: ['tempo'] }] });
  e('e8HeaderVol@1440', { vp: V.w1440, steps: [{ fn: 'e8HeaderVol', args: ['tempo'] }] });
  e('e8HeaderVol@1920', { vp: [1920, 1080], steps: [{ fn: 'e8HeaderVol', args: ['tempo'] }] });
  // The header at 1024: reachable, and nothing else moves (against 16f0cbb, the build just before the fix)
  for (const [n, vp] of [['1024', V.w1024], ['1280', V.w1280], ['1440', V.w1440], ['1920', [1920, 1080]]]) e('e9HeaderReach@' + n, { vp, steps: [{ fn: 'e9HeaderReach' }] });
  // The header against the published rc.10 (9a9f19d): the same controls, the height within 2 px, nothing clipped or
  // off screen (13.9.0-rc.1; see e9HeaderSame).
  for (const [n, vp] of [['768', [768, 800]], ['900', [900, 800]], ['1024', V.w1024]]) e('e9HeaderSame@' + n, { vp, base: '9a9f19d', near: { height: 2 }, steps: [{ fn: 'e9HeaderSame' }] });
  // S16 (13.9.0-rc.14): at 480 px and narrower Play and Record left the header for the transport fixed at the bottom on
  // purpose (n16TransportFixed holds it), so 375 no longer matches 9a9f19d; the header still keeps nothing cut or off screen.
  e('e9HeaderSame@375', { vp: V.phone, steps: [{ fn: 'e9HeaderSame' }] });
  // S7 (13.9.0-rc.5): from 1120 px the bar is the picture's on purpose, so these no longer match 9a9f19d; they still
  // require nothing in the bar or its popovers off screen, outside its box, covered or cut (n7Row holds the layout).
  for (const [n, vp] of [['1280', V.w1280], ['1440', V.w1440], ['1920', [1920, 1080]]]) e('e9HeaderSame@' + n, { vp, steps: [{ fn: 'e9HeaderSame' }] });
  // rc.10: room to spare from 768 up to 1280
  for (const w of [768, 800, 900, 1000, 1024, 1100, 1180, 1279]) e('e10HeaderRoom@' + w, { vp: [w, 800], steps: [{ fn: 'e10HeaderRoom' }] });
  for (const w of [1180, 1279]) e('e10HeaderRenamed@' + w, { vp: [w, 800], steps: [{ fn: 'e10HeaderRenamed' }] });
  { const steps = [{ fn: 'e10SweepStart' }]; for (let w = 1279; w >= 768; w -= 4) steps.push({ resize: [w, 800] }, { fn: 'e10SweepPoint' });
    steps.push({ resize: [768, 800] }, { fn: 'e10SweepPoint' }, { fn: 'e10SweepEnd' }); e('e10HeaderSweep', { vp: [1279, 800], steps }); }
  // rc.11: the play mode's two controls agree, and one shows at a time
  e('e11LoopSync');
  // rc.12: the singer's vocals, kept
  e('e12Tracks', { audio: true });
  for (const [n, vp] of [['1024', V.w1024], ['1280', V.w1280], ['1440', V.w1440]]) e('e12MixerFits@' + n, { vp, steps: [{ fn: 'e12MixerFits' }] });
  e('e12Persist', { audio: true, steps: [{ fn: 'e12PersistSetup', setup: true }, { reload: true }, { fn: 'e12PersistCheck' }] });
  e('e12AuraFile', { audio: true });
  e('e12StorageNotice', { audio: true });
  e('e12Recents', { audio: true });
  e('e12RecentsResave', { audio: true });
  e('e12RecentsRemove', { audio: true });
  e('e12RecentsLabel', { audio: true });
  e('e12FiledClockBack', { audio: true });
  e('e12FileDamagedClips', { audio: true });
  e('e12SavedAtStop', { audio: true });
  e('e12SaveFailNotice', { audio: true });
  e('e12StopThenSwitch', { audio: true });
  e('e12NoStaleClaims');
  e('e12ShareOwn', { audio: true, steps: [{ fn: 'e12ShareOwnSetup', setup: true }, { reload: true }, { fn: 'e12ShareOwnCheck' }] });
  e('e12ShareForeign', { audio: true, steps: [{ fn: 'e12ForeignSetup', setup: true }, { goto: true }, { fn: 'e12ForeignOpened', setup: true },
    { reload: true }, { fn: 'e12ForeignReloadedEmpty', setup: true }, { reload: true }, { fn: 'e12ForeignReloadedTake' }] });
  e('e12Stems', { audio: true });
  e('e12VoiceAllTracks', { audio: true });
  for (const [n, vp] of [['1024', V.w1024], ['1440', V.w1440]]) {
    e('e12Lanes@' + n, { vp, audio: true, steps: [{ fn: 'e12Lanes' }] });
    e('e12LaneClipEdit@' + n, { vp, audio: true, steps: [{ fn: 'e12LaneClipEdit' }] });
  }
  e('e12RealRecord', { audio: true, mic: true });
  e('e12LinkKeepsTakes', { audio: true, steps: [{ fn: 'e12LinkKeepSetup', setup: true }, { goto: true }, { fn: 'e12LinkKeepCheck' }] });
  e('e12LinkKeepCap', { audio: true, steps: [{ fn: 'e12LinkKeepSetup', setup: true }, { goto: true }, { fn: 'e12LinkKeepCap' }] });
  e('e12LongTakes', { audio: true, steps: [{ fn: 'e12LongSetup', setup: true }, { reload: true }, { fn: 'e12LongCheck' }] });
  e('e13StopNoFreeze', { audio: true });
  e('e13EncodeSame', { audio: true });
  e('e14MonoTakes', { audio: true });
  e('e14StereoOpens', { audio: true });
  e('e14StereoReload', { audio: true, steps: [{ fn: 'e14StereoSetup', setup: true }, { reload: true }, { fn: 'e14StereoCheck' }] });
  for (const [n, vp, min] of [['1024', V.w1024, 60], ['1280', V.w1280, 80], ['1440', V.w1440, 280], ['1512', [1512, 982], 360],
    ['1440x707', [1440, 707], 150]])   // 2026-12-24: what Brave and Chrome really leave of a 1440x900 Mac: two tracks of nine showed there
    e('e15Height@' + n, { vp, steps: [{ fn: 'e15Height', args: [min] }] });
  e('e15EnergyFollows', { vp: V.w1440, steps: [{ fn: 'e15EnergyTall', setup: true }, { resize: [1440, 707], wait: 600 }, { fn: 'e15EnergyFollows' }] });
  for (const [n, vp] of [['1440', V.w1440], ['1512', [1512, 982]]]) e('e15RailColumn@' + n, { vp, steps: [{ fn: 'e15RailColumn' }] });
  for (const [n, vp] of [['1024', V.w1024], ['1180', [1180, 800]], ['1280', V.w1280]]) e('e15RailNarrow@' + n, { vp, steps: [{ fn: 'e15RailNarrow' }] });
  e('e16SaveNoFreeze', { audio: true });
  e('e16AuraSame', { audio: true });
  e('e16EditDuringSave', { audio: true });
  e('e12NoticeWhere@studio1440', { vp: V.w1440, audio: true, steps: [{ fn: 'e12NoticeWhere', args: ['studio', 'panel'] }] });
  // S8 (13.9.0-rc.6): at 1280 Sounds is the rail and its panel a closed drawer, so Philip's drawer placement applies there.
  e('e12NoticeWhere@studio1280', { vp: V.w1280, audio: true, steps: [{ fn: 'e12NoticeWhere', args: ['studio', 'drawer'] }] });
  e('e12NoticeWhere@studio1024', { vp: V.w1024, audio: true, steps: [{ fn: 'e12NoticeWhere', args: ['studio', 'drawer'] }] });
  e('e12NoticeWhere@studio768', { vp: [768, 1024], audio: true, steps: [{ fn: 'e12NoticeWhere', args: ['studio', 'drawer'] }] });
  // S16 (13.9.0-rc.14): 480 px and narrower is the dashboard, so the notice is where the dashboard puts it, in Sounds (here a
  // tab, marked as the Sounds button is at 1280).
  e('e12NoticeWhere@studio375', { vp: V.phone, audio: true, steps: [{ fn: 'e12NoticeWhere', args: ['studio', 'drawer'] }] });
  // D3 (S14): Guided at 1280 is the Studio screen, so the notice is where Studio puts it at 1280 (Philip's 2026-09-26 rule).
  e('e12NoticeWhere@guided1280', { vp: V.w1280, audio: true, steps: [{ fn: 'e12NoticeWhere', args: ['guided', 'drawer'] }] });
  e('e12NoticeWhere@guided375', { vp: V.phone, audio: true, steps: [{ fn: 'e12NoticeWhere', args: ['guided', 'drawer'] }] });
  for (const w of [768, 900, 1024, 1280, 1440, 1920]) e('e11OneModeControl@' + w, { vp: [w, 800], steps: [{ fn: 'e11OneModeControl' }] });
};
