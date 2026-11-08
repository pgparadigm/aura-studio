# rc.18 real-mic timing — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a take recorded through a real microphone lands where it was sung (within 1 ms after Check my timing), with no
hole at a punch-in and with its timing fixed when it is recorded.

**Architecture:** placement by the lossless capture's own clock (`cap.t0`), not by matching the MediaRecorder's take; a
per-pass `lat` written when a take is recorded or imported and read by the one scheduler; a per-microphone delay kept by
Check my timing (default 37.5 ms); a warm microphone before Record.

**Tech Stack:** `rc/app.js`, `rc/index.html` (no build step); checks in `qa/dashboard-n.qa.js`, registered in
`qa/dashboard-n.jobs.cjs`, run by `node qa/run.cjs` (Playwright Chromium and WebKit from `~/.local/share/aura-qa`).

**Spec:** `docs/superpowers/specs/2026-11-07-real-mic-timing-design.md`

## Global Constraints

- The root build (`index.html`, `app.js`, `styles.css` at the repository root, 13.6.0-rc.3) is never touched.
- `.aura` stays schema 6; `lat` is an optional pass field in seconds, 0 to 1.
- A pass without `lat` plays and exports exactly as rc.17 places it (`-(LAT() + Sync)`).
- Default microphone delay 37.5 ms (`MIC_DELAY_DEFAULT = 0.0375`); kept per device in localStorage `aura-mic-delay`.
- Check my timing: 8 clicks, 3 kHz, 4 ms, 250 ms apart; refused when under 6 are heard, they disagree by over 2 ms, or
  the delay is outside 0 to 300 ms, with: "Turn your speakers up, or hold your headphones to the microphone, then try
  again."
- Record waits for the microphone at most 500 ms; leading exact zeros under 200 ms are dropped from a capture.
- Every new check is red on the current build first (in both engines where the engine can run it), for the reason the
  check names; a mutant that puts the bug back makes it red again.
- No network request is added; no webfont; house style for words the singer reads (no em dashes in rendered copy).

---

### Task 1: Test hooks, with no behaviour change

**Files:**
- Modify: `rc/app.js` near `const LAT=` (line ~519) and the `window.__auraSuite` block (line ~14630)

**Interfaces:**
- Produces: `S().micDelaySet(sec|null)`, `S().micDelay()`, `S().latOverride(sec|null)`, `S().loopbackStream(delaySec)`
  (a MediaStream of Aura's own output through a DelayNode), and the module functions `outLat()`, `micDelay()`.

- [ ] **Step 1: Add the latency reading and the microphone delay store**

```js
  // rc.18: the output side of the round trip as the context reports it (a check may set it), and the microphone side,
  // kept per input device by Check my timing; 37.5 ms until a device has been checked (measured 2026-11-07, Chrome,
  // MacBook Pro built-in microphone, speakers into it: the round trip was ~60 ms with 22.8 ms reported for the output).
  let latTest=null, micDelayTest=null;
  const outLat=()=> latTest!=null ? latTest : (ac&&ac.outputLatency?ac.outputLatency:0)+(ac&&ac.baseLatency?ac.baseLatency:0);
  const MIC_DELAY_KEY='aura-mic-delay', MIC_DELAY_DEFAULT=0.0375;
  function micDeviceId(){ try{ const t=micStream&&micStream.getAudioTracks()[0], s=t&&t.getSettings&&t.getSettings(); return (s&&s.deviceId)||'default'; }catch(e){ return 'default'; } }
  function micDelayMap(){ try{ const o=JSON.parse(localStorage.getItem(MIC_DELAY_KEY)||'{}'); return (o&&typeof o==='object'&&!Array.isArray(o))?o:{}; }catch(e){ return {}; } }
  function micDelay(){ if(micDelayTest!=null) return micDelayTest; const e=micDelayMap()[micDeviceId()]; return (e&&Number.isFinite(e.s)&&e.s>=0&&e.s<=0.3)?e.s:MIC_DELAY_DEFAULT; }
  function micDelayKeep(s, dev){ const o=micDelayMap(); o[dev||micDeviceId()]={s:+(+s).toFixed(5), on:new Date().toISOString().slice(0,10)}; try{ localStorage.setItem(MIC_DELAY_KEY, JSON.stringify(o)); }catch(e){} }
```

and make `LAT` read through `outLat()` (same value when no check sets it):

```js
  const LAT=()=> outLat()+INPUT_LAT_EST;
```

- [ ] **Step 2: Add the hooks to `window.__auraSuite`**

```js
    // rc.18 (checks only): the microphone delay and the latency reading, and a microphone that is Aura's own output
    micDelaySet(s){ micDelayTest=(s==null?null:+s); return micDelay(); },
    micDelay(){ return micDelay(); },
    latOverride(s){ latTest=(s==null?null:+s); return outLat(); },
    loopbackStream(d){ ensureCtx(); const dl=ac.createDelay(1); dl.delayTime.value=Math.max(0,+d||0); const m=ac.createMediaStreamDestination();
      liveMaster.connect(dl); clickBus().connect(dl); dl.connect(m); return m.stream; },
```

with `clickBus()` (used again in Task 5) beside `ensureCtx`:

```js
  let clickNode=null;   // rc.18: Check my timing's clicks, straight to the output (no master processing)
  function clickBus(){ ensureCtx(); if(!clickNode||clickNode.context!==ac){ clickNode=ac.createGain(); clickNode.connect(ac.destination); } return clickNode; }
```

- [ ] **Step 3: Full regression on this commit** — `node qa/run.cjs --snapshot --base-root ~/.local/share/aura-qa/base-f304607 --out results/2026-11-07-rc18-t1.json > results/2026-11-07-rc18-t1.txt`. Expected: the rc.17 gate's result (no new failure).

- [ ] **Step 4: Commit** — `git commit -am "rc.18: hooks for the microphone delay, the latency reading and a loopback microphone"`

### Task 2: r1, takes agree with each other (placement by the capture clock)

**Files:** Test: `qa/dashboard-n.qa.js` (append), `qa/dashboard-n.jobs.cjs` (register `rmic-r1Consistent`); Modify: `rc/app.js` `onRecStop`; Modify on purpose: `h2PlacementKept`.

- [ ] **Step 1: Write the check**

```js
// ---- rc.18: a real microphone's takes land where they were sung (docs/superpowers/specs/2026-11-07-real-mic-timing-design.md) ----
const rPips = (secs, bpm = 140) => { const ac = window.__auraVocal.audioContext(), sr = ac.sampleRate, n = Math.round(secs * sr), b = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: sr });
  const L = Math.round(0.004 * sr); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let k = 0; k * 60 / bpm < secs - 0.01; k++) { const i0 = Math.round(k * 60 / bpm * sr);
    for (let j = 0; j < L && i0 + j < n; j++) d[i0 + j] = 0.8 * Math.sin(2 * Math.PI * 3000 * j / sr) * 0.5 * (1 - Math.cos(2 * Math.PI * j / (L - 1))); } } return b; };
const rWavOf = buf => { const n = buf.length, ch = buf.numberOfChannels, sr = buf.sampleRate, dv = new DataView(new ArrayBuffer(44 + n * ch * 2)); const w = (o, s) => [...s].forEach((c, i) => dv.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); dv.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true); dv.setUint32(24, sr, true); dv.setUint32(28, sr * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * ch * 2, true);
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) dv.setInt16(44 + (i * ch + c) * 2, Math.max(-1, Math.min(1, buf.getChannelData(c)[i])) * 32767, true); return dv.buffer; };
// where each pip sits in a rendered vocal track against its grid time (ms; positive late), by a matched filter
const rPipErrs = (d, sr, from, to, bpm = 140) => { const L = Math.round(0.004 * sr), t = new Float32Array(L); for (let j = 0; j < L; j++) t[j] = Math.sin(2 * Math.PI * 3000 * j / sr) * 0.5 * (1 - Math.cos(2 * Math.PI * j / (L - 1)));
  const out = []; for (let k = 0; k * 60 / bpm < to; k++) { const g = k * 60 / bpm; if (g < from + 0.06 || g > to - 0.1) continue; const a = Math.max(0, Math.round((g - 0.09) * sr)), b = Math.min(d.length - L, Math.round((g + 0.12) * sr));
    let best = -1, bi = -1, sum = 0, cnt = 0; for (let i = a; i < b; i++) { let s = 0; for (let j = 0; j < L; j++) s += d[i + j] * t[j]; s = Math.abs(s); sum += s; cnt++; if (s > best) { best = s; bi = i; } }
    if (best > 6 * (sum / Math.max(1, cnt))) out.push(+((bi / sr - g) * 1000).toFixed(3)); } return out; };
const rLoopMic = d => { const md = navigator.mediaDevices, orig = md.getUserMedia; md.getUserMedia = async () => S().loopbackStream(d); return () => { md.getUserMedia = orig; }; };
const rMean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
// r1. Three takes of the same pips (bar 1, then two punch-ins at bar 3), heard through a loopback microphone: each pass's
// pips sit within 1 ms of each other pass's (rc.17 placed by the recorder's start, which wanders take to take).
export async function r1Consistent() {
  await settle(300); if (!S().loopbackStream) return { pass: false, why: 'no loopbackStream hook' };
  const go = await cpSingOver(cpFile(rWavOf(rPips(12)), 'pips 140bpm.wav')); if (!go.ok) return { pass: false, ...go };
  S().micDelaySet(0); S().latOverride(0); const back = rLoopMic(0);
  try { S().voxSelect('vocals'); cpRulerClick(1); await settle(250); await cpRec(5); await cpRecStop('vocals');
    for (let k = 0; k < 2; k++) { cpRulerClick(3); await settle(250); await cpRec(3); await cpRecStop('vocals'); } } finally { back(); }
  const ps = S().takePasses(), per = [];
  for (const p of ps) { const one = S().takeClips().find(c => Math.abs(c.at - p.at) < 1e-6 && Math.abs(c.from - p.from) < 1e-6); if (one) await hSelectPart(one.id);
    const pick = document.querySelector(`#saClipBar .sa-takes button[data-pass="${p.id}"]`); if (pick) { pick.click(); await settle(250); }
    const dry = await S().renderDry('vocals'); per.push(rMean(rPipErrs(dry.getChannelData(0), dry.sampleRate, p.at + 0.15, p.at + (p.to - p.from) - 0.1))); }
  const spread = Math.max(...per) - Math.min(...per);
  return { pass: ps.length === 3 && per.every(Number.isFinite) && spread <= 1, perPassMs: per.map(v => +v.toFixed(3)), spreadMs: +spread.toFixed(3) }; }
```

Register: `n('rmic-r1Consistent', { steps: [{ fn: 'r1Consistent' }] });` (after the `hoff-` block).

- [ ] **Step 2: Run red** — `node qa/run.cjs --jobs n --only rmic-r1` against the working tree. Expected: FAIL, `spreadMs` over 1 in at least one engine (the recorder match), not a missing hook. If both engines pass, stop: the loopback does not reproduce the wander, and r1 is replaced by the real-device pass for this claim (say so in the CHANGELOG).

- [ ] **Step 3: Place by the clock in `onRecStop`** — replace the block from `const pcm=voxMono(cap.buf)` through the `lastAlign.src='rec'` line with:

```js
    // rc.18: the capture's own clock places the take (its sample 0 sounded at context time cap.t0). The recorder's take
    // only stands in when there is no capture (above). Leading exact zeros (a new source node's start, under 200 ms) are
    // dropped and t0 moves with them, so nothing after them moves.
    const pcm0=voxMono(cap.buf), z=capLeadZeros(pcm0), pcm=z?capTrim(pcm0,z):pcm0, t0=cap.t0+z/pcm0.sampleRate;
    const lag=Math.round((recStartTime-t0)*pcm.sampleRate);
    lastAlign={src:'mic', predicted:lag, lag, byClock:true, trimmed:z, skipped:cap.skipped, lossy, lossyHead:head};
    return acceptTakeBuffer(pcm, head+lag/pcm.sampleRate, target, null, 'mic', recLat());
```

with, beside `capAlign`:

```js
  function capLeadZeros(buf){ const d=buf.getChannelData(0), max=Math.min(d.length, Math.round(0.2*buf.sampleRate)); let i=0; while(i<max&&d[i]===0) i++; return (i<max)?i:0; }
  function capTrim(buf,z){ const o=new AudioBuffer({length:Math.max(1,buf.length-z), numberOfChannels:buf.numberOfChannels, sampleRate:buf.sampleRate});
    for(let c=0;c<buf.numberOfChannels;c++) o.copyToChannel(buf.getChannelData(c).subarray(z), c); return o; }
```

and `recLat` (Task 3 fills it; here it returns `undefined`, so no pass carries `lat` yet): `const recLat=()=>undefined;`. Decode the recorder's take only when there is no capture (move the `lossy` decode inside `if(!cap)`), so `lossy` is `null` in `lastAlign` otherwise.

- [ ] **Step 4: Change `h2PlacementKept` on purpose** to `h2PlacementByClock`: the take is placed by `lastAlign().predicted` (`placedLag === al.predicted`, `al.byClock === true`, not compressed). Rename in the jobs file. Note it under "Changed on purpose" in the CHANGELOG.

- [ ] **Step 5: Run green** — `--only rmic-r1` and `--only hoff-h2` in both engines. Expected: PASS.

- [ ] **Step 6: Commit** — `git commit -am "rc.18: a take is placed by the capture's own clock (r1)"`

### Task 3: r2 and r5, the timing is kept with the take

**Files:** `rc/app.js` (`scheduleTakeClips` and its three callers, `acceptTakeBuffer`, `acceptRecording`, `importTakeFile`,
`voxCleanPasses`, `startRecording`); tests appended; jobs `rmic-r2KeptTiming`, `rmic-r5FileExact`.

- [ ] **Step 1: Write r2 and r5**

```js
// r2. The timing is the take's: a take recorded, its dry file rendered; the latency reading changed by 100 ms; the dry
// file again: byte-identical (rc.17 read the latency at every render).
export async function r2KeptTiming() {
  await settle(300); if (!S().latOverride) return { pass: false, why: 'no latOverride hook' };
  S().micDelaySet(0); S().latOverride(0.02); S().voxSelect('vocals'); const back = hMic(hBursts(2.0, [0.3, 0.9, 1.4]));
  try { cpRulerClick(1); await settle(250); await cpRec(1.8); await cpRecStop('vocals'); } finally { back(); }
  const a = (await S().renderDry('vocals')).getChannelData(0).slice(); S().latOverride(0.12); const b = (await S().renderDry('vocals')).getChannelData(0);
  let diff = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) diff++; S().latOverride(null);
  return { pass: a.length === b.length && diff === 0 && a.some(v => v !== 0), samples: a.length, differing: diff, lat: (S().takePasses()[0] || {}).lat }; }
// r5. A vocal file imported at bar 3 starts exactly at bar 3 in the dry file, before and after the latency reading moves,
// and Sync does not move it (rc.17 pre-shifted it by the reading at import).
export async function r5FileExact() {
  await settle(300); if (!S().latOverride) return { pass: false, why: 'no latOverride hook' };
  await cpSetTempo(140); S().latOverride(0.02); S().voxSelect('vocals'); cpRulerClick(3); await settle(250);
  const pm = $('projMenuBtn') || $('projX'); pm.click(); await settle(350); const imp = [...document.querySelectorAll('#projmenu .projmi')].find(b => /import a vocal/i.test(b.textContent)), tf = $('takeFile');
  if (imp) { tf.click = () => {}; imp.click(); await settle(250); delete tf.click; } cpGive(tf, cpFile(cpWav(1, t => 0.3 * Math.sin(2 * Math.PI * 1000 * t)), 'line.wav'));
  await cpWait(() => !!S().voxBuffer('vocals'), 8000); await settle(300);
  const first = async () => { const d = await S().renderDry('vocals'), x = d.getChannelData(0); for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > 1e-4) return { i, sr: d.sampleRate }; return { i: -1, sr: d.sampleRate }; };
  const f0 = await first(); S().latOverride(0.12); const f1 = await first(); const sy = $('sync'); sy.value = '50'; sy.dispatchEvent(new Event('input', { bubbles: true })); const f2 = await first();
  sy.value = '0'; sy.dispatchEvent(new Event('input', { bubbles: true })); S().latOverride(null);
  const want = Math.round(2 * 240 / 140 * f0.sr);
  return { pass: [f0, f1, f2].every(f => f.i === want), want, at: [f0.i, f1.i, f2.i] }; }
```

Register both. (`cpWav` and `cpSetTempo` are the existing helpers in this file.)

- [ ] **Step 2: Run red** in both engines: r2 `differing` > 0; r5 `at` moves. Not a missing hook (Task 1 added them).

- [ ] **Step 3: Write `lat` and read it**

`startRecording`, right after `if(!(await ensureMic())) return;`: `recMicDelay=micDelay();` (declared `let recMicDelay=MIC_DELAY_DEFAULT;`), and replace Task 2's `recLat` with:

```js
  // rc.18: a recorded take's timing, kept with it: the output side read when it stops, the microphone side as it was
  // when Record was pressed (the device that sang it).
  const recLat=()=> +(outLat()+recMicDelay).toFixed(6);
```

`acceptTakeBuffer(buf, headSec, target, note, src, lat)`: both pass literals get `...(Number.isFinite(lat)?{lat}:{})`.
`acceptRecording(blob, headSec, target, lat)` passes `lat` through. `importTakeFile`: `acceptRecording(file, -fromSec, id, 0)`
(no pre-shift). `recordFromBlob` keeps calling `acceptRecording(blob, headSec)` (no `lat`: legacy placement, as rc.17).
`voxCleanPasses`: `out.push({id:q.id, from, to, at:q.at, src:…, ...(voxNum(q.lat)&&q.lat>=0&&q.lat<=1?{lat:q.lat}:{})})`.

`scheduleTakeClips(ctx, dest, zeroTime, extra, floor, snap)`: the fourth argument becomes the callers' EXTRA shift only;
at the top `const L=LAT(), sy=+syncEl.value/1000;` and in the loop `let off = c.from, when = zeroTime + c.at + extra + takeShiftOf(c, L, sy);` with

```js
  // rc.18: a clip is moved earlier by its pass's own timing (and Sync, for a recording); a pass from before rc.18 has
  // none and is moved by the reading now, exactly as rc.17 moved it.
  function takePassOf(c){ const ps=take.passes||[]; return ps.find(p=>c.from>=p.from-1e-9 && c.from<p.to-1e-9)||null; }
  function takeShiftOf(c, L, sy){ const p=takePassOf(c); if(!p||!Number.isFinite(p.lat)) return -(L+sy); return -(p.lat+(p.src==='file'?0:sy)); }
```

Callers: line ~805 `scheduleTakeClips(off, vg, 0, -(win?w0:0))`; `renderDryTrack` `scheduleTakeClips(off, off.destination, 0, 0, null, true)`; line ~2234 `scheduleTakeClips(ac, vg, musicZeroTime, 0, fl)`. `exportVocalShift` stays (`-(LAT()+Sync)`, the legacy shift a check reads).

- [ ] **Step 4: Run green** — r2, r5, and the `hoff-` block (`--only hoff`) and `rmic` in both engines.

- [ ] **Step 5: Commit** — `git commit -am "rc.18: a take's timing is kept with it; an imported file sits exactly where it was put (r2, r5)"`

### Task 4: r3, no hole at a punch-in

**Files:** `rc/app.js` (`startRecording`); test appended; jobs `rmic-r3NoHole`.

- [ ] **Step 1: Write r3** (a microphone from a second audio context, the path a real device takes)

```js
// r3. No hole at a punch-in: a steady tone from a SECOND audio context is the microphone (each Record opens it anew, as
// a device is); a take from bar 1 and a punch-in at bar 2: no run of exact zeros of 1 ms or more in the dry file between
// the take's first and last sound, and the level across the join within 1 dB of either side.
export async function r3NoHole() {
  await settle(300); await cpSetTempo(140); S().latOverride(0); S().micDelaySet(0);
  const md = navigator.mediaDevices, orig = md.getUserMedia; let other = null;
  md.getUserMedia = async () => { other = new AudioContext(); await other.resume(); const o = other.createOscillator(), g = other.createGain(), d = other.createMediaStreamDestination();
    o.frequency.value = 330; g.gain.value = 0.3; o.connect(g); g.connect(d); o.start(); return d.stream; };
  try { S().voxSelect('vocals'); cpRulerClick(1); await settle(250); await cpRec(3); await cpRecStop('vocals'); cpRulerClick(2); await settle(250); await cpRec(1.5); await cpRecStop('vocals'); }
  finally { md.getUserMedia = orig; }
  const dry = await S().renderDry('vocals'), x = dry.getChannelData(0), sr = dry.sampleRate; let a = 0, b = x.length - 1; while (a < x.length && x[a] === 0) a++; while (b > 0 && x[b] === 0) b--;
  let run = 0, worst = 0, at = -1; for (let i = a; i <= b; i++) { if (x[i] === 0) { run++; if (run > worst) { worst = run; at = i - run + 1; } } else run = 0; }
  const ps = S().takePasses();
  const rms = (s, e) => { let q = 0, n = 0; for (let i = Math.max(0, Math.round(s * sr)); i < Math.min(x.length, Math.round(e * sr)); i++) { q += x[i] * x[i]; n++; } return Math.sqrt(q / Math.max(1, n)); };
  const p1 = ps[1], joinT = p1 ? (S().takeClips().find(c => Math.abs(c.from - p1.from) < 1e-6) || {}).at : null;
  const lv = joinT == null ? null : (() => { const db = v => 20 * Math.log10(Math.max(v, 1e-9)); const side = Math.max(rms(joinT - 0.03, joinT - 0.01), rms(joinT + 0.01, joinT + 0.03)); let worstDb = 0;
    for (let t = joinT - 0.01; t < joinT + 0.01; t += 0.001) worstDb = Math.max(worstDb, Math.abs(db(rms(t, t + 0.001)) - db(side))); return +worstDb.toFixed(2); })();
  if (other) other.close();
  return { pass: worst < sr / 1000 && lv !== null && lv <= 1, worstZeroRunMs: +(worst / sr * 1000).toFixed(2), at: +(at / sr).toFixed(4), joinLevelDb: lv, trimmed: (S().lastAlign() || {}).trimmed }; }
```

(The join is `joinT`, the punch-in part's `at`, which with `latOverride(0)`, `micDelaySet(0)` and Sync 0 is its place
in the dry file.)

- [ ] **Step 2: Run red** in Chromium (WebKit may not deliver a cross-context stream; a NOT RUN there is recorded, not
  forced). Expected: `worstZeroRunMs` about 50. If it is 0 on rc.17, the harness does not reproduce the hole: the check
  stays (it guards the join level), and the real-device pass is the proof of the hole's fix; say so.

- [ ] **Step 3: Warm the microphone** — in `startRecording`, after `if(!(await ensureMic())) return;`:

```js
    await micWarm();   // rc.18: a new source node feeds ~52 ms of zeros before the microphone's sound arrives
```

and beside `ensureMic`:

```js
  // rc.18 (measured 2026-11-07, Chrome, 3 of 3): a MediaStreamAudioSourceNode made on a newly opened microphone feeds
  // 52.2 ms of exact zeros into the graph before the microphone's sound; a take started then begins with that hole, and
  // a punch-in's part starts on it. Record starts once a sample has arrived (500 ms at most: a silent input still records).
  async function micWarm(){ if(!micAnalyser) return; const b=new Float32Array(micAnalyser.fftSize), t0=performance.now();
    while(performance.now()-t0<500){ micAnalyser.getFloatTimeDomainData(b); for(let i=0;i<b.length;i++) if(b[i]!==0) return; await new Promise(r=>setTimeout(r,10)); } }
```

- [ ] **Step 4: Run green** (r3, and `--only hoff`, `--only rmic`). **Step 5: Commit** — `"rc.18: Record waits for the microphone; no hole at a punch-in (r3)"`.

### Task 5: r4, Check my timing

**Files:** `rc/index.html` (Sync row), `rc/styles.css` (one rule), `rc/app.js` (`timingCheck`, its wiring, hook); test appended; jobs `rmic-r4Check`, `rmic-r4Refused`.

- [ ] **Step 1: Write r4**

```js
// r4. Check my timing measures the round trip of a loopback microphone with a known delay (80 ms), keeps it for that
// microphone, and the next take of the pips lands within 1 ms of the grid; with the clicks missing it refuses and says why.
export async function r4Check() {
  await settle(300); if (!S().timingCheck) return { pass: false, why: 'no timingCheck hook' };
  S().micDelaySet(null); S().latOverride(0); const back = rLoopMic(0.08); let res, errs = [];
  try { res = await S().timingCheck();
    const go = await cpSingOver(cpFile(rWavOf(rPips(8)), 'pips 140bpm.wav')); if (!go.ok) return { pass: false, ...go };
    S().voxSelect('vocals'); cpRulerClick(1); await settle(250); await cpRec(4); await cpRecStop('vocals');
    const dry = await S().renderDry('vocals'); errs = rPipErrs(dry.getChannelData(0), dry.sampleRate, 0.3, 3.8); } finally { back(); S().latOverride(null); }
  const say = ($('timingSay') || {}).textContent || '';
  return { pass: !!res && res.ok && errs.length >= 5 && errs.every(e => Math.abs(e) <= 1) && /placed/i.test(say), res, errsMs: errs, say }; }
export async function r4Refused() {
  await settle(300); if (!S().timingCheck) return { pass: false, why: 'no timingCheck hook' };
  const md = navigator.mediaDevices, orig = md.getUserMedia; md.getUserMedia = async () => { const ac = window.__auraVocal.audioContext(), d = ac.createMediaStreamDestination(); return d.stream; };
  let res; try { res = await S().timingCheck(); } finally { md.getUserMedia = orig; }
  const say = ($('timingSay') || {}).textContent || '';
  return { pass: !!res && res.ok === false && /speakers up/i.test(say) && localStorage.getItem('aura-mic-delay') === null, res, say }; }
```

(`r4Refused` runs with `firstRun: true`, so storage starts empty.)

- [ ] **Step 2: Run red** (no hook → then, once the hook exists as a stub returning `{ok:false}`, red on the measurement).

- [ ] **Step 3: The control** — in `rc/index.html`, after the `syncVal` span:

```html
      <button type="button" class="ghost" id="timingCheck">Check my timing</button><span id="timingSay" class="tsay" role="status" aria-live="polite"></span>
```

`rc/styles.css`: `.tsay{font-size:12px;opacity:.85;margin-left:8px}`. Label for the a11y pass: `label($('timingCheck'),'Check my timing: Aura plays eight clicks and listens for them');`

- [ ] **Step 4: `timingCheck`** (beside `micWarm`):

```js
  // rc.18 CHECK MY TIMING. Aura plays 8 clicks (3 kHz, 4 ms, 250 ms apart) straight to the output, the microphone hears
  // them through the lossless capture, and each click is found by a matched filter; the round trip is the median of
  // heard minus scheduled, and the microphone's side is that minus the output latency read now. Kept for this microphone.
  async function timingCheck(){
    const say=t=>{ const el=document.getElementById('timingSay'); if(el) el.textContent=t; };
    if(recording) return {ok:false, why:'recording'};
    stop(); if(!(await ensureMic())) return {ok:false, why:'no microphone'}; await micWarm(); await latencySettled();
    const mon=monitorGain?monitorGain.gain.value:0; if(monitorGain) monitorGain.gain.value=0;
    say('Listening for eight clicks…'); const sr=ac.sampleRate, N=8, L=Math.round(0.004*sr), T0=ac.currentTime+0.4, ts=[];
    if(!capStart()){ if(monitorGain) monitorGain.gain.value=mon; releaseMic(); say('This browser cannot run the check.'); return {ok:false, why:'no capture'}; }
    const tpl=new Float32Array(L); for(let j=0;j<L;j++) tpl[j]=Math.sin(2*Math.PI*3000*j/sr)*0.5*(1-Math.cos(2*Math.PI*j/(L-1)));
    const clickBuf=new AudioBuffer({length:L, numberOfChannels:1, sampleRate:sr}); clickBuf.copyToChannel(tpl.map(v=>v*0.5),0);
    for(let k=0;k<N;k++){ const t=T0+k*0.25, s=ac.createBufferSource(); s.buffer=clickBuf; s.connect(clickBus()); s.start(t); ts.push(t); }
    await new Promise(r=>setTimeout(r, Math.round((T0-ac.currentTime+N*0.25+0.4)*1000)));
    const cap=await capStop(); if(monitorGain) monitorGain.gain.value=mon; const outNow=outLat(); releaseMic();
    const fail=why=>{ say('Aura could not hear the clicks clearly. Turn your speakers up, or hold your headphones to the microphone, then try again.'); return {ok:false, why}; };
    if(!cap) return fail('nothing captured');
    const x=cap.buf.getChannelData(0), rts=[];
    for(const t of ts){ const a=Math.max(0,Math.round((t-cap.t0)*sr)), b=Math.min(x.length-L, a+Math.round(0.32*sr)); let best=-1, bi=-1, sum=0, n=0;
      for(let i=a;i<b;i++){ let s=0; for(let j=0;j<L;j++) s+=x[i+j]*tpl[j]; s=Math.abs(s); sum+=s; n++; if(s>best){ best=s; bi=i; } }
      if(n && best>8*(sum/n)) rts.push(cap.t0+bi/sr-t); }
    if(rts.length<6) return fail('heard '+rts.length+' of '+N);
    const srt=rts.slice().sort((p,q)=>p-q), rt=srt[srt.length>>1], spread=srt[srt.length-1]-srt[0], md=rt-outNow;
    if(spread>0.002) return fail('clicks disagree by '+(spread*1000).toFixed(1)+' ms');
    if(!(md>=0&&md<=0.3)) return fail('delay '+(md*1000).toFixed(1)+' ms is out of range');
    micDelayKeep(md); say('Timing set: takes from this microphone are placed '+Math.round(rt*1000)+' ms earlier, to match what you heard.');
    return {ok:true, rt:+rt.toFixed(5), micDelay:+md.toFixed(5), heard:rts.length, spreadMs:+(spread*1000).toFixed(3)}; }
```

Wiring (where the Sync input is wired): `document.getElementById('timingCheck').addEventListener('click',()=>{ timingCheck(); });`.
Hook: `timingCheck(){ return timingCheck(); },`. The device id must be read while the microphone is open: in
`timingCheck`, `const dev=micDeviceId();` right after `ensureMic()`, and the keep is `micDelayKeep(md, dev)`.

- [ ] **Step 5: Run green** (r4, r4Refused in both engines; WebKit runs the loopback). **Step 6: Commit** — `"rc.18: Check my timing (r4)"`.

### Task 6: Mutants, full regression, CHANGELOG

- [ ] **Step 1: Mutants** (each a copy of `rc/` served with `--rc-root`): `place-by-recorder` (Task 2's block back to
  `capAlign`), `lat-ignored-live` (`takeShiftOf` returns `-(L+sy)` in the live caller only), `no-warm` (`micWarm` returns at
  once), `no-trim` (`capLeadZeros` returns 0), `click-off-by-window` (`rts.push(... - L/sr)`), `file-gets-sync`
  (`p.src==='file'?0:sy` → `sy`). Each must turn its check red (`no-warm` and `no-trim` together for r3 if the harness
  reproduces the hole).
- [ ] **Step 2: Full regression** from a frozen copy, both engines: `node qa/run.cjs --snapshot --base-root ~/.local/share/aura-qa/base-f304607 --out results/2026-11-07-rc18-gate.json > results/2026-11-07-rc18-gate.txt`. Bar: zero failures, zero errors; only the
  NOT RUNs rc.17 had (and r3 in WebKit if it cannot run). Any older check that assumed rc.17's placement is examined: a
  check about where a page-made microphone's take lands sets `micDelaySet(0)` and `latOverride(0)` (that microphone has
  no input path) and is listed under "Changed on purpose".
- [ ] **Step 3: CHANGELOG** entry (rc.18: what changed, found building it, checks, changed on purpose, mutants, not
  established). **Step 4: Commit.**

### Task 7: The real-device pass and FL (the proof, before any publish)

- [ ] **Step 1:** Serve the gated `rc/` on loopback (`127.0.0.1`), open it in Philip's Chrome (back up and restore his
  `aura-*` keys and takes as on 2026-11-07), Check my timing with the MacBook speakers into the built-in microphone.
- [ ] **Step 2:** The pip beat, a take from bar 1 and two punch-ins at bar 3, three runs: every pass within 1 ms of the grid.
- [ ] **Step 3:** `Pattern 1_2.wav`, three takes with a voice, a comp: no exact-zero run of 1 ms or more at any join, the
  join level within 1 dB, Save everything twice: the two dry files byte-identical.
- [ ] **Step 3b (old projects):** open the rc.17 `.aura` saved in the real-microphone pass (its passes have no `lat`),
  with the latency reading set to rc.17's at that save (`latOverride(0.022805)`, so `LAT()` is 42.805 ms): its dry file
  is byte-identical to the rc.17 dry file from that pass.
- [ ] **Step 4:** FL (full-screen control): a new project, `Pattern 1_2.wav` and the dry vocal at bar 1, FL renders the
  vocal track alone; its offset against the dry file is 0 samples.
- [ ] **Step 5:** Record it; stop for Philip's yes to publish (version bump `13.9.0-rc.18`, release steps 4 to 8).
