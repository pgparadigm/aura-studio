# rc.18 design: Make a beat (Aura's own melodic trap)

Philip, 2026-11-08, pasted: "Melodic trap beat maker. Write the short spec, then build it. Hat rolls, 808 glide, 64-bar
structure, WAV output Aura can load and record over. No external beat required for the first surface. Do not wait for a
separate approval step. Ship the generator." Nothing goes live; S17 stays unpublished and untouched.

## What it is

**Make a beat** writes a 64-bar melodic trap beat on the device, renders it to a WAV, and makes that WAV the song's beat
through the same path as Sing over my beat. From there it is a beat like any other: Play, Record, punch-in, comp, the dry
files and the master all work on it unchanged, and the same WAV goes into FL Studio at bar 1.

## The one decision, named so it can be overruled

The beat is a **file Aura writes**, not a pattern on Aura's grid. The grid is 16 steps a bar with no sub-steps (hat rolls
cannot be written on it; `app.js` says so where the import analyser meets one), the 808's glide flag is saved but never
played, a song stops at 32 bars, and the 32 and the 16 are both inside the saved-project format. Extending the grid means a
schema change under every saved project and under ~500 checks. A rendered file gets all four asks in one self-contained
unit, and the beat is then the same object in every path (play, record, export, FL). **The cost:** this beat is not
editable on the grid. Its controls are the three choices and Make another.

## Units

1. **`rc/beatgen.js`**, `window.AuraBeatGen` (no DOM, no network, loaded before `app.js` like the knowledge modules):
   `score(opts)` → the whole 64 bars as events, pure and deterministic from a seed; `render(score, {rate, only})` → an
   `AudioBuffer` (`only` renders one part, for the checks). **Corrected 2026-12-07:** it renders in offline contexts that
   are wired whole before they render and never touched while they do: the 808 in one context (its saturator is not
   linear), everything else in 4-bar pieces, each starting on a render block of the whole, 2048 samples before its first
   note, with a 3.5 s tail, added into the whole. The first version paused one long render every 4 s to wire in the next
   notes, and WebKit's offline renderer crashed twice on that (a race in its summing junctions, `__cxa_pure_virtual` in
   `AudioSummingJunction::updateRenderingState`). Every envelope and pitch starts at its note's first value (a parameter
   sits at its default until its first instruction, and one raw sample was the loudest in the beat). No compressor or limiter
   (no lookahead, so nothing is late); the finished render is scaled by one factor to a peak of −1 dBFS.
2. **The sheet** `#beatSheet`, built like Create something: Feel (Dark, Emotional, Dreamy), Tempo (130, 140, 150, counted
   the way FL counts trap), Key (Aura picks, or one of the 12 minor keys); **Make the beat** and **Not now**. While it
   renders the button says so and the line under it says what is happening; a failure says so there and changes nothing.
3. **Where it opens:** a door on the Welcome ("Make a beat"), and **Make a beat…** in the project menu on desktop and on
   the phone, beside Sing over my beat…. A first visit opens on the demo, so it is one menu away from the first screen.
4. **The project keeps how it was made:** `beat.gen = {v, seed, feel, bpm, key}` beside the beat's name, length and size.
   After a reload Aura makes the same beat again from those and puts it back by itself (the beat lane does not ask for a
   file). If the generator's version is not the one that made it, the beat lane asks for the file as it does today.
5. **Save the beat (WAV)** in the project menu (desktop and phone) when the song's beat is one Aura made: the exact bytes
   Aura is playing. Make a beat… again is Make another: the sheet keeps the last choices and draws a new seed.

Making a beat starts a new project, by the Sing over my beat rule (a project with takes goes to Recents first). The
project's tempo is set to the chosen tempo exactly (no detection). Bar 1 is sample 0.

## The music (generator version 1)

- **Form, 64 bars:** Intro 8, Hook 16, Verse 16, Hook 16, Outro 8. The file is the 64 bars plus a 2 s tail.
  48 kHz, stereo, 24-bit PCM. Name: `Aura beat <seed> - <key> minor <bpm>bpm.wav` (the tempo in the name is what
  Aura and FL users read).
- **Drums, half time:** snare and clap on beat 3 of every bar; kick with the 808 on two-bar phrases that change by
  section. Intro: no drums in bars 1-4, hats in 5-8, everything stops on beat 4 of bar 8 before the hook lands.
  Outro: drums out from bar 61.
- **Hats with rolls:** eighths and sixteenths, and rolls finer than a sixteenth (32nds, sixteenth triplets, 64th
  ratchets), with a rising level, at least one every two bars in the hooks and the verse; open hat at phrase ends.
- **808 with glide and drive:** a sine 808 on the chord roots through a saturator (tanh curve, 4x oversampled) on its
  own bus. A glide note starts at the previous note's pitch and slides to its own over 60 to 120 ms (its octave layer
  follows);
  every two-bar phrase ends on one, at least two in every eight bars.
- **Harmony and melody:** one chord a bar on a four-bar cycle chosen by feel (Dark i-VI-iv-V, Emotional i-VI-III-VII,
  Dreamy VI-VII-i-v, each with a seeded variant); a pad; a lead (bell for Dark, pluck for Emotional, soft keys for
  Dreamy) playing a two-bar motif that varies; the second hook adds a line an octave up.

## Checks, each red before its code, in both engines

- `mt1Score` the score: 64 bars, the five sections at those bars, rolls (hits closer than a sixteenth) at the stated
  rate, glides at the stated rate (from pitch ≠ to pitch), snare on beat 3; the same seed gives the same score, another
  seed a different one.
- `mt2Render` the file: exact length (64 bars at the tempo + 2 s at 48 kHz), peak −1 dBFS ±0.1, nothing over full
  scale, sound in every section; the same score renders to the same beat twice, no sample more than -60 dBFS apart
  (corrected 2026-11-08 on measurement: renders differ in their last bits, Chromium -122 to -132 dBFS; WebKit's differ
  more, -79 to -102 dBFS for the whole beat, from inside its own rendering of the synth voices, cause not found further;
  a drum moved by one sample differs by more than -40 dBFS, so the bar still says no note moved). Save the beat is the
  exact bytes Aura plays; after a reload the remade beat meets the same bar against the first.
- `mt3Glide` the 808 alone: a glide note's pitch measured at its start and end matches the two notes within 3%, and it
  moves the whole way between.
- `mt4Rolls` the hats alone: in a roll, onsets land at the roll's spacing within 1 ms.
- `mt5Drive` the 808 alone: odd harmonics the clean voice cannot have (it is a sine and its octave layer): the 3rd within
  30 dB of the fundamental, the 5th within 40 dB.
- `mt6Door` a fresh page, no file chosen anywhere: Make a beat → the song's beat is the made file, the tempo is the one
  picked exactly, Record is ready.
- `mt7RecordOver` a recording (the page-made microphone) over the made beat at bar 41 lands on its grid time within
  1 ms; the master export puts the beat at 0 samples.
- `mt8SaveWav` Save the beat writes bytes identical to the file Aura plays; the header says 48 kHz, stereo, 24-bit.
- `mt9Reload` after a reload the beat is back with no file asked for, identical to the first one.
- `mt10Another` Make another keeps the choices and makes a different beat; a project with takes goes to Recents first.

Mutants for each: rolls on the sixteenth grid, the glide ramp removed, the drive bypassed, 32 bars, the tempo detected
instead of set, the reload asking for the file.

## Not in this

Editing a made beat on the grid; other genres; and whether it sounds good, which only a person's ear can judge.
