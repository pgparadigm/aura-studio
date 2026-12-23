# QA runner: the dashboard checks in Chromium and WebKit

`qa/run.cjs` drives the in-page checks (`qa/dashboard-{a,b,c,d,e}.qa.js`) in real browsers, Playwright's
Chromium and WebKit, one FRESH browser context per job (empty storage, as every suite expects), at the
viewport each job names. The checks run inside the page, against the shipped `/rc/` build.

```bash
node qa/run.cjs
```

Useful flags:

| Flag | What it does |
|---|---|
| `--engines chromium,webkit` | which browsers (both by default) |
| `--jobs gate,a,b,c,d,e` | which suites (all by default); `gate` is the ship gate |
| `--only <text>` | only jobs whose id contains the text |
| `--part <k/m>` | every m-th of the chosen jobs, from the k-th: `1/8` to `8/8` are together the whole run, so a run that has to stop loses one piece |
| `--list` | print the jobs this call would run, and run none |
| `--skip <text>` | leave out jobs whose id contains the text (the live run skips `e2ExportJitter`, which needs `/rc-base/` on the same origin) |
| `--snapshot` | serve a frozen copy of `rc/` and `qa/` taken at start, so a long run tests one build while you edit |
| `--base-root <dir>` | an older build (a directory holding its `rc/`) for the `base: true` comparisons, also served at `/rc-base/` |
| `--rc-root <dir>` | serve `/rc/` from `<dir>/rc`: pass the directory that HOLDS `rc/`, as with `--base-root` (a mutated copy, for mutation testing; passing `…/rc` itself 404s the app and every check "fails" on a dead page) |
| `--sr <rate>` | pin every page's AudioContext to `<rate>` (44100 or 48000); without it a page runs at the Mac's output device's rate, which changes when the output does (2026-12-15: speakers 44.1 kHz, AirPods 48 kHz). Run the gate at both. In zsh pass each flag as its own word: `X="--rc-root dir"; node qa/run.cjs $X` sends ONE argument, the runner never sees the flag, and the tree is tested instead of the copy |
| `--base <url>` | run against a published site instead of the local server (for example the live root) |
| `--out <file>` | write every result, with its evidence, as JSON |

An older build for comparison: `git archive f304607 rc | tar -x -C <dir>`.

## What the runner does for every job

- **A real gesture first.** WebKit will not start an AudioContext without one, so the runner clicks a point
  on the page that is not a control.
- **Audio jobs check the clock.** A job marked `audio` first starts a bare AudioContext and measures its
  clock: it waits up to 2 s for the clock to begin, then measures its rate. If it never begins or runs
  under half speed, the job is **NOT RUN** with that evidence, never a pass and never a failure. (A fixed
  window once misread a late WebKit start, 0.142 s of 0.4 s, as frozen; that is why it measures a rate.)
- **Network law, live.** Every request to a host other than the local server (or the `--base` site) is
  counted per job and printed. The rule itself is in `NETWORK-RULE.md`; `node qa/desk/network.test.cjs` reads it from the code.
- **One warm-up load per engine** before its jobs. WebKit's first navigation after launch once took over
  30 s; that is the harness's cost, not a check's.
- **Multi-step jobs.** A `setup` step (such as loading the demo arrangement) must succeed or the job fails
  with that reason; `reload` reloads the page keeping storage.
- **`base: true` jobs** run on both builds and pass only when both pass and their `key` is identical.
- **`base: '<commit>'` jobs** compare against THAT commit's `rc/` instead of `--base-root`: the runner extracts it
  once with `git archive` from this repository and serves it on its own port, and fails loudly if it cannot. The
  `e9HeaderSame` jobs use it to prove nothing moved against the build before a change (rc.10: `cacb4b5`).
- **Multi-step jobs** can also `resize: [w, h]` the SAME page between steps (a window being dragged; the header
  re-fits on resize). `e10HeaderSweep` uses it to check every width from 1279 down to 768, 4 px apart.
- **A check that cannot tell** in a run returns `notRun: true` with its reason and is reported **NOT RUN**, never
  a pass. Only `e7ExportLatency` does this: when Chromium reports its output latency before the check can read
  it, the natural race it measures did not happen. `e7ExportLatencyHeld` covers that case in both engines.

## "Sample a song" has tests of its own (`qa/desk/`, 2026-12-23)

They need a splitter behind the page, so they run beside this runner, not in it. All of them use songs made for testing (`song.cjs`),
whose beats, bars, parts and ad-libs are known exactly.

```bash
node --test qa/desk/*.test.cjs                                            # the rules, the sound tools, the network rule (no browser)
~/.local/share/aura-engine/venv/bin/python qa/desk/engine_test.py         # the engine, started as its own program
node qa/desk/browser.cjs --engines chromium,webkit,brave                  # the desk on a real page, with the real engine behind it
```

- `browser.cjs` gives every test its own engine, port and folder, and a stand-in splitter that hands back the made song's true parts
  (`truth/`), so an exported part can be held against the right answer sample by sample. `--only <words>` runs the tests whose names
  hold those words. Two run at a time per browser.
- It listens to what leaves the page's loudspeaker and says how much of each part is in it. The press, the wait and the reading are one
  visit to the page, timed by the sound's own clock, so a busy Mac does not change the answer.
- `brave` is the installed Brave with an empty throwaway profile, never the singer's own.
- Every step of the desk is measured by `dashboard-l.qa.js` here too, at four window sizes.
- What none of them can show: the real model's sound, and anything a person has to hear.

## Installing Playwright here (done 2026-09-25, audited)

Playwright is not a project dependency. Only `playwright-core` is installed, from an audited tarball, into
`~/.local/share/aura-qa` (outside iCloud); the runner finds it there (`AURA_QA_PW` overrides the path).
Browsers: `chromium-headless-shell` and `webkit` in `~/.local/share/aura-qa/browsers` (they were in `~/Library/Caches`, which macOS empties).

The `playwright` and `playwright-core` npm packages carry an agent surface (three `SKILL.md` files, agent
and prompt templates, and `reinstall_*` scripts that delete and reinstall `/Applications/Google Chrome.app`).
`playwright` is not installed at all; from `playwright-core` the skills and the installer scripts were
removed after hashing. The audit is `~/.local/share/aura-qa/.audit-2026-09-25.json`, the firing record
`Records/Firings/2026-09-25__microsoft-playwright.md`. Never run `install --skills`, `install-skill`,
`init-agents`, or `install chrome|msedge`.

## Suite `l`: what a person sees (rc.18, 2026-12-11)

`qa/dashboard-l.jobs.cjs` registers 88 screens; `qa/dashboard-l.qa.js` opens each (`openState`) and measures it
(`measure`). A screen passes only when it opened, has text and controls to measure, and has no finding. It looks only
at what is on top: a line of text counts where the page draws it (checked at three points), a control by the part that
is drawn (a borderless button by its words, a slider by its 18 px band). Findings:

| Finding | Rule |
|---|---|
| text cut off | clipped by a box that does not scroll, by its own box, or by the window where nothing scrolls it |
| text partly covered | another element of the same layer drawn over it |
| text ends in … | an ellipsis, or a field's value, placeholder or chosen option wider than the field |
| controls overlap / too close | under 8 px between two controls (a joined switch, a menu's items and the timeline's clips excepted) |
| text overlaps / too close to a control | under 6 px between a line and a control that is not its own |
| control spills out of its card | a control past the nearest box drawn with its own border or ground |
| text covered | every point of a line under another element of the same layer (a 1 px screen-reader label excepted) |
| words wider than their control | the words' whole width over the width inside the control's padding |
| words spill out of their control | any line, covered or not, more than 1 px above or below its own control's box, drawn or plain |
| words touch | a space the words were written with drawn 0 px wide (a flex button drops it) |
| line starts with a separator | a wrapped line that begins with "·" or "•" |
| number split from its unit | a line that begins with BPM, LUFS, dBTP, dBFS, dB, kHz, Hz or ms after a number |
| word broken across lines | a line break between two letters or digits |

**Added the same evening, from Safari on Philip's Mac** (17 jobs; 105 in all). The test browsers draw only scroll
bars that float over the page; a Mac set to always show them, or with a mouse, gives each box that scrolls ~14 px of
its width. `scrollbar:16` narrows every scrolling box by 16 px of right padding after the page is laid out, which is
the same width (every box is border-box) and the same order (a bar appears once the list is longer than its box).
`pages@<w>:<state>#<id>` pages through one scrolling box (the Sounds list, the arrangement, the phone's Sounds and
Aura) in steps of the window between its sticky bars less 48 px, measuring each step; it fails if the box is not on
screen (below 1400 px Sounds is a sheet, opened by its own button: `panel:sounds`). On 5166b93 the final rules fail 10
of the 105 jobs in each engine, the same 10 in both (`results/2026-12-11-rc18-l-red-final`); on the fixed tree none
fail, alone and inside the gate (`results/l-green-2026-12-11`, `results/2026-12-11-rc18-gate-lfix`). The spill rule first skipped plain controls, as the width rule does, and so passed the
very buttons that spilled (both plain); without that skip it finds, at 1440 with a bar, 2 spills on the screen and 11
through the list in WebKit, 0 and 5 in Chromium.

**Added 2026-12-15, at the sizes Philip uses** (215 jobs in all). `1440x700` is Safari maximized on his MacBook (1440 x 900
points, 778 under the menu bar and with the Dock, less the toolbar) and `393x660` is Safari on his iPhone 14 Pro. Every
phone screen is also measured with each editor open on the Mix tab (`ptab:mix+etab:grid`, `piano`, `lyrics`, `coach`,
`perform`, `mixcheck`, `sources`), and the Welcome at both sizes. Two corrections to `measure`, each shown on a planted
fault to still catch the real one: a 1 px screen-reader label is skipped where text covered by its own box is checked, as
it already was elsewhere (it flagged the Sounds search's label as cut); and a word placed in an absolutely positioned
box between it and its control (a clip's name) is measured against that box, not the control's padding (it flagged
"Verse" whole in a one-bar clip; a name box spilling past the clip and a name too long for its box both still fail).

The runner refuses to start without `qa/dashboard-l.jobs.cjs`, so the gate cannot pass without measuring this.
**It does not establish** taste (whether a screen looks right), states it does not open (a take recording, a long
project name, a long lyric line, many lanes), fonts other than the engines' own, or Safari on a real phone. Nor where
a line breaks ("−1" at the end of one line and "dBTP" at the start of the next passes), nor text that has scrolled under
a sticky bar: by its rule that text is out of view, not cut, so a line half under a footer at rest passes. Both were
found on screenshots after the suite was green. *(Same evening: a number split from its unit is now a finding; text under
a sticky bar is still out of view by rule, but `pages@` measures every step of the list between its bars.)* Nor a real
classic scroll bar in WebKit (emulated by padding; WebKit's test build draws only floating bars), widths between 1400
and 1499 other than 1440, a window dragged narrower (the same Safari fault as a bar appearing, by reasoning, not by a
job), or whether a pointer-events:none layer (the toast) covers text: the point test cannot see such a layer.

## What a green run does not establish

- How anything sounds. A meter can read correctly and a mix still sound wrong.
- A real finger or pen, and real trackpad behaviour: the checks dispatch pointer, wheel and key events.
- Safari itself: this is Playwright's WebKit build (26.6), close to Safari but not Safari.app.
- The human timing in `e6Novice` is a stated model (1.2 s to find the button, 1.8 s to read, 1.0 s to aim,
  about 0.4 s to drag); the analysis times in it are real.
