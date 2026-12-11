// The runner's own checks (rc.18, 2026-12-11). Never part of a gate: `--jobs self` runs them, and
// qa/selftest-limit.cjs reads the result. On 2026-12-10 one check never returned and held the gate still for hours.
// A check that never returns: the runner must end it at its time limit and say so.
export function hangForever() { return new Promise(() => {}); }
// An ordinary check after it: proves the run goes on once the stuck one is ended.
export function stillRuns() { return { pass: document.readyState === 'complete', readyState: document.readyState }; }
