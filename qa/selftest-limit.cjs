// rc.18 (2026-12-11): proves the runner ends a check that never returns, at that check's limit, says why, and runs
// the next check. Run: node qa/selftest-limit.cjs   (Chromium only; about 15 s when it works, 90 s when it does not).
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aura-selftest-')), 'self.json');
const p = spawn(process.execPath, [path.join(__dirname, 'run.cjs'), '--engines', 'chromium', '--jobs', 'self', '--out', out], { stdio: ['ignore', 'pipe', 'pipe'] });
let log = ''; p.stdout.on('data', d => log += d); p.stderr.on('data', d => log += d);
const t0 = Date.now(), kill = setTimeout(() => { p.kill('SIGKILL'); }, 90000);
p.on('exit', () => { clearTimeout(kill); const s = Math.round((Date.now() - t0) / 1000), faults = [];
  console.log(log.split('\n').filter(l => /self:|SUMMARY/.test(l)).join('\n'));
  if (!fs.existsSync(out)) { console.log(`FAIL: the runner wrote no results in ${s} s (killed at 90 s: ${s >= 89})`); process.exit(1); }
  const r = JSON.parse(fs.readFileSync(out, 'utf8')).all.chromium.results, by = id => r.find(x => x.id === id);
  const h = by('selfHangs'), a = by('selfStillRuns');
  console.log(`examined ${r.length} results from ${out}`);
  if (!h) faults.push('no result for selfHangs');
  else { if (h.status !== 'ERROR') faults.push('selfHangs is ' + h.status + ', not ERROR');
    if (!/no result within 4 s/.test(h.why || '')) faults.push('selfHangs gives no time-limit reason: ' + h.why);
    if (!(h.ms >= 4000 && h.ms < 20000)) faults.push('selfHangs ended after ' + h.ms + ' ms, not between 4 and 20 s'); }
  if (!a) faults.push('no result for selfStillRuns'); else if (a.status !== 'PASS') faults.push('selfStillRuns is ' + a.status);
  console.log(faults.length ? 'FAIL: ' + faults.join('; ') : `PASS: the stuck check ended at its limit with its reason, and the next one ran (${s} s)`);
  process.exit(faults.length ? 1 : 0); });
