# rc.18 design: a real microphone's takes land where they were sung

Philip, 2026-11-07, on the pasted brief "Finish it to 100% without waiting on a user test today": "Verify first";
on the fixes: "Approve as proposed"; on the timing: "Add 'Check my timing'". S17 stays unpublished; Aura's melodic
trap waits for its own spec after this.

## What the real microphone showed (rc.17, live, Philip's Chrome, MacBook Pro built-in mic and speakers)

- The dry file is the take's own samples (bit-exact), the stem carries the compressor's 6 ms and the dry file does not,
  the master puts the beat at 0.000 ms, and Save everything writes 13 files in Chrome on the Mac. These stay as they are.
- **Early takes.** Pips played by Aura and heard by the mic sat -22 to -45 ms against the grid in the export, varying
  up to 18.7 ms take to take. Cause: the lossless take is placed by matching it to the MediaRecorder's take, whose start
  is not tied to the audio clock (the match chose 42.1, 45.0 and 62.4 ms where the capture clock predicted 0). Placed by
  the capture clock alone the same pips sat +16.2, +18.5, +17.8 ms: consistent, with ~17.5 ms of the round trip
  uncounted. The round trip here is ~60 ms: the reported output latency (22.8 ms) and ~37.5 ms on the input side, which
  `INPUT_LAT_EST` guesses at 20 ms. Chrome reports the track's own latency as 2.9 ms; the rest is the browser's input
  path, which no web API reports, and it differs by engine and device.
- **A hole at every punch-in.** A new `MediaStreamAudioSourceNode` on a newly opened stream feeds exactly 52.2 ms of
  zeros into Web Audio (0 ms once it has run). Aura releases the microphone after every take and builds a new source at
  the next Record, so every take starts with zeros and a punch-in's part starts on them: 42 to 45 ms of exact silence at
  the punch point in the dry file.
- **The export reads the latency when it exports.** `-(LAT() + Sync)` is applied by every scheduler at play and export
  time; it read -44.8 ms while recording and -42.8 ms at the save. A different output device at export moves every take.
  An imported vocal file is pre-shifted by the same reading at import, so it moves too.

## The design

1. **Placed by the capture clock.** When the lossless capture ran, a take is placed by its own clock: sample 0 sits at
   context time `cap.t0`, so musical zero is `musicZeroTime - cap.t0` into the take. The MediaRecorder still records
   beside it only as the fallback for a browser where the capture cannot start (rc.17's `compressed:` path, unchanged).
   `capAlign` and `capOffset` no longer place anything.
2. **The take's timing is kept with the take.** Each new pass stores `lat` (seconds): the output latency and base
   latency read when the take stops (after the context has reported them) plus the microphone delay below. Every
   scheduler (live, the master export, the dry files, the stems) shifts a clip by its pass's `lat`, plus Sync for a
   recorded pass, so a later reading never moves a take. A clip's pass is the one whose `from`-`to` holds the clip's
   `from`. An imported file's pass stores `lat: 0` and is not pre-shifted; Sync does not move it.
   A pass without `lat` (every project made before rc.18) plays and exports exactly as rc.17 places it.
3. **Check my timing.** A button beside Sync. Aura plays 8 short clicks (3 kHz, 4 ms, 250 ms apart) through its own
   output, records them through the microphone with the lossless capture, finds each click by a matched filter, and
   takes the round trip as the median of (heard - scheduled). The microphone delay is that minus the output latency
   read at the time. It is kept on this device per microphone (`aura-mic-delay`, keyed by the input's device id) and
   used for every take from that microphone. It is refused, with the reason said on the line, when fewer than 6 clicks
   are heard, when they disagree by more than 2 ms and one audio block (128 samples: 2.9 ms at 44.1 kHz, 2.7 at 48), or
   when the delay is outside 0 to 300 ms ("Turn your speakers up, or hold your headphones to the microphone, then try
   again."). Until a microphone has been checked, Aura uses 37.5 ms, measured here (Chrome, MacBook Pro built-in
   microphone, 2026-11-07).
   *Changed 2026-12-15, Philip: "whatever you think, do it".* It was 2 ms alone. Sound moves in 128-sample blocks, and in
   WebKit one click heard a block late (2.9 ms) was refused as if unheard, about 1 run in 7 of the loopback check. The
   round trip is the median, which one late click does not move (r13).
4. **No hole at the start of a take.** After the microphone opens, Record waits until the microphone's audio is
   reaching Aura (a non-zero sample on the input analyser; at most 500 ms) before the transport and the capture start.
   As a second line, exact zeros at the very start of a capture (under 200 ms) are dropped and `t0` moves by the same
   amount, so the timeline is unchanged.

The `.aura` stays schema 6: `lat` is an optional field on a pass. rc.17 opening an rc.18 file ignores it and places
those takes by its own reading, as it does today.

## Checks, each red on the live rc.17 first, in both engines where the engine can run it

- **r1 clock placement:** a page-made microphone playing clicks at known context times, the microphone delay set to 0
  through a hook: every click lands on its grid time within 1 ms, for a take from bar 1 and two punch-ins.
- **r2 kept timing:** a take recorded, then the latency reading overridden through a hook (+100 ms): the dry file and
  the master do not move (byte-identical dry file).
- **r3 no hole:** a microphone stream from a second audio context (the cross-context path a real device takes, if it
  shows the start-up zeros in the harness; if it does not, the check says so and the real-device pass is the proof):
  a punch-in over a steady tone leaves no run of exact zeros of 1 ms or more anywhere in the dry file, and the level
  across each join stays within 1 dB of either side.
- **r4 Check my timing:** the microphone is Aura's own output through a known delay (a page-made loopback); the check
  measures that delay within 1 ms, keeps it for that microphone, and the next take lands within 1 ms. A loopback with
  the clicks missing is refused with its message.
- **r5 imported file:** a vocal file imported at bar 3 sits exactly at bar 3 in the dry file, before and after the
  latency reading changes, and Sync does not move it.
- Old projects: an rc.17 `.aura` with recorded takes opens, plays and exports exactly as rc.17 does (byte-identical dry
  file on the same machine reading).
- Mutants for each: placement by the recorder match, `lat` ignored by one scheduler, the warm-up skipped, the click
  finder off by one window, `lat` written for a file.

## The real-device pass (the proof, not the tests)

In Philip's Chrome on the MacBook (speakers into the built-in microphone), on the gated build: Check my timing, then
the pip beat with a take from bar 1 and two punch-ins at bar 3, three times: every pass within 1 ms of the grid. Philip's
`Pattern 1_2.wav` with three takes and a comp: no run of exact zeros at any join, the level across each join within 1 dB,
the same export twice byte-identical. Then FL: the dry vocal and the beat at bar 1 in an FL project (full-screen
control), FL renders, and the vocal's offset in FL's render against the dry file is 0 samples.

## Not in this design

Aura's melodic trap (its own spec next); S17; the iPhone (iPhone Mirroring's access is needed from Philip at the Mac);
Safari on the Mac (no tool here drives it); a real singer's feel, which only a person can hear.
