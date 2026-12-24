# Changelog — Aura Studio `/rc/`

The `/rc/` build (`https://pgparadigm.github.io/aura-studio/rc/`). Since 2026-12-23 the main address opens it too. Every
release here passed the full regression in Chromium and WebKit from a frozen copy, with the export and saved state
matching f304607. Plan: `docs/superpowers/plans/2026-10-25-aura-north-star.md`.

## 13.9.0-rc.20 (2026-12-24): "Sample a song"

Philip's brief of 2026-12-23: "I bring in a song, say what I want from it in plain words, and export only that part." On the plan:
"execute". Spec: `docs/superpowers/specs/2026-12-23-sample-desk-design.md`; plan: `docs/superpowers/plans/2026-12-23-sample-desk.md`.

- **One button.** "Sample a song", in Sounds. Everything below is behind it (`rc/sampledesk.js`, one new file, no new dependency).
- **Bring it in.** A file, several files in line, a link to a file, or a Dropbox link. A YouTube, Spotify or other streaming link only says
  which song is meant: Aura looks for his own copy in the music folder he shows it, and never fetches from the service.
- **Say it.** Eight buttons, or his own words: "only the ad-libs", "drums and bass, no vocals", "the vocal from 0:42 to 0:58", "loop the best
  4 bars". Local rules, no cloud. It says back what it understood before anything runs.
- **Real parts, on this Mac.** `aura-engine/` takes the voice out with Mel-Band RoFormer and splits what is left with SCNet-large; both
  model files are on this Mac only. Aura opened with `Start
  Sample Desk.command` uses it; the website and the phone keep the approximate split, and say so. The instrumental is the song minus
  its voice, so those two add back up to the original exactly, at its own rate, length and start. Drums, bass and melody are the
  splitter's own: with the voice they came within 41 dB of the song on one made for testing.
- **The vocals are gone** (Philip, 2026-12-24: "The vocals must be gone"; after listening: "Good job, you did remove the vocals"). SCNet-large
  left about 3% of the voice in the instrumental, most of it between 4 and 8 kHz. A network made only for the voice now does that part. On
  one song whose own instrumental was there to compare with: 1.0% left instead of 3.0, error 18.4 dB under the voice instead of 16.4. From
  the page, in Brave: the instrumental of 60 s of song in 37 s. He also heard that the music is less than perfect where a voice was taken off it.
- **Only what he asks for is worked out.** The voice is one piece of work, the drums, bass and melody another about as long. Asked for the
  instrumental, he waits for the first only; "Split the music" does the second when he wants it, from the song without its voice.
- **A short browser window gives its height to the tracks** (Philip, 2026-12-24: on Chrome and Brave "things look squished"). At 1440x707, his
  own window, the tracks had 87 px of height; they have 171. The energy graph also redraws when its own height changes.
- **Ad-libs** are found in the voice by their place, their level and the gaps between lead phrases, each one a clip to keep, drop or
  trim. Always called approximate.
- **Listen, then flip.** Solo, mute and the original at the same moment of the song. Then bars, chops, order, rests, reverse, pitch and
  speed, or one of three ideas made from that song. A loop goes into the song muted, onto the pads, or into a file.
- **Save.** Only what is ticked, 24-bit WAV or MP3, `Artist - Title (Part) | Vibe Vibe | BPM BPM`. Unknown names are asked for.
- **The instrumental of a stretch keeps the song around it** (Philip, 2026-12-23, after a test on real songs reported beat sounds removed where nobody
  sings). "The instrumental from 1:02 to 3:50" takes the voice out there and leaves the original everywhere else, in the file and in Play. A
  switch gives silence instead, as every other part does. A beat sound taken for a voice inside the stretch is still removed.
- **Whose it is.** Every recording is Mine, Licensed or Demo Only, and Demo Only until he says otherwise. The tag follows it into Rights &
  Sources. A Demo Only sample in the track blocks the rights confirmation, and every export asks first.
- **The song file** goes to version 7 only when a loop is in it. A song without one is written character for character as rc.19 writes it.
- **The network rule** is written down for the first time, `docs/NETWORK-RULE.md`, with the two requests Philip approved for this.
- **Changed around it:** the lanes draw a muted sample as muted; an editor tab, "Pads", shows while a sound is on the pads, and a pad's
  length no longer breaks over two lines; a section built from a sound says in Rights where its rhythm came from.
- **Nothing sits against its panel's edge** (its own commit, `31d2df4`). Philip, 2026-12-23, with two pictures: "Issues". The pictures were of
  the old build, but the live one had the same bar in windows 600 to 767 px wide, and "Arrangement" and Fit 1 px from their edge at
  every desktop width. The layout check now has a rule for it and the window sizes in between. The room it took above "Arrangement"
  left the lanes 5 px short of their 280 on a 1440x900 screen; Snap and Fit, now as high as the zoom box beside them, gave them back.
- **In Brave a sound no longer gets quieter as Aura reads it** (its own commit, `9d81db7`; the live version has the fault). Brave turns a
  sound down by up to 1 % each time a page reads it, for good, so that sites cannot recognise a browser. Aura reads an imported song 16
  times on import and again at every redraw, so the song sank while he worked, and his export with it. Each sound is now read once, the
  loss is put back, and later readings get the same numbers. Browsers that do not do this are left as they are.
- **With SCNet-large alone** (2026-12-23, before the voice had its own network; in Brave, from the page): a 33 s song split in 25 s, a 3:30 one in about 2 to 3 minutes. On songs
  made for testing, with this Mac's own spoken voices over them, each saved part against the true one: instrumental 27 to 29 dB, melody 24
  to 26, all vocals 23 to 24, bass 17.5, drums 16, lead vocal 14.5 to 17, ad-libs 5 to 8. So the ad-libs are the roughest part by far, and
  the lead without them is the next. (The first of each pair is with a normal reverb on the voice, the second is dry.)
- **What a split costs the Mac:** at most 3.9 GB of memory for a 3:30 song, instead of 5.3, with the same parts to the last digit. (The
  2.9 GB instead of 4.6 in commit `f4efd61` is for a 6 second piece, not for a whole song.) On a Mac that is short of memory this goes to
  its disk: free disk was down to 0.7 GB during one such split, with other programs open.
- **Ad-libs, held to real voices:** a spoken "yeah" was missed, because one loud moment made the whole word count as the lead. A word
  that stands by itself is now judged whole, a short stop inside a phrase is not a gap, and a flick of echo is not a second singer. On 90
  spoken songs: answers 5 dB under the lead found 37 of 54 times (was 4), wrong finds 6 (was 31). In a very wet room some are still missed.
- **Read by a second pair of eyes** (2026-12-23, a separate reviewer over the whole branch). What it found and what was found while mending
  it is fixed, each with a check that failed first:
  - *The loop in his song.* An M on its lane now holds, in the export and after a reload. It goes on under a voice that runs past the last
    written bar. A song keeps its loop however many others are made after it (only the last thirty were kept). "Use the whole thing" made it
    play once and stop; including it during Play started it again out of step; and a tempo changed during Play left it behind the beat.
  - *Its card* offers a loop only what works for one and is kept with the song. Half-time, tempo, low cut, start and end were lost at the
    next reload; bars, order, pitch and speed are set in "Sample a song".
  - *Undo.* A file dropped over his loop took it out of the song for good. Undo brings the loop back now, and Redo the file.
  - *Parts and files.* The approximate parts were handed back as the real ones after a reload. Save and Play follow the request that was
    split, not what he is typing. A file is made from what he had when he pressed Save: a file type changed meanwhile put MP3 sound under
    a .wav name. A second split that he cancels, or that fails, leaves the parts he had.
  - *The engine* erases the song when its window is closed during a split (it did not), and does not split half a song. "The first seventy
    seconds" is understood.
  - *Opened with "Start Sample Desk"*, Aura says that the songs of the website are not at that address, and how to bring one over.
- **Read a second time** (2026-12-23, a separate reviewer over the fixes above): ten more, none that loses a song, all fixed the same way:
  - *Undo* remembers for each step what was on the Sample lane, with its Music only, low cut and half-time. Before, a file set aside for a
    loop could come back into the track at a moment that never had it, and Redo could be gone after a pause. What Undo brings back during
    Play is heard at once, a loop in step with the song.
  - *A loop* keeps to the beat when a vibe is picked during Play, and with nothing arranged the export has all of it, not its first bar.
  - *A corrected tempo* can leave a song without the bars he named. Save wrote a silent file under a full name; now it says why it cannot.
  - *Approximate parts:* the message of a failed split goes away, and an open loop table offers the real parts once they are there.
- **Changed for an ordinary import too: it stays out of the export until he includes it.** "Reset mixer", a new project (its own commit,
  `71e7f01`) and the demo put the mixer back to its first settings, and that un-muted a recording he had never included. One he had included
  went along into the next song he opened, and stayed in after Undo went back past his Include. The live version does all of this. The very
  same song opened again keeps it. Everything else on the mixer resets as before.
- **Tests:** `qa/desk/` (the engine, the rules, the sound tools, and the desk itself in Chromium, Safari's engine and Brave), on songs made
  for testing. Not covered: real records, sung voices into the real splitter, and how any of it sounds to a person.
- **Found on the way, older than this, not changed:** a song's own beat is missing when its saved file is opened, though the file holds
  it; in Guided on a desktop an ordinary import cannot be included; including one after the rights were confirmed leaves them confirmed; a
  chosen part of an ordinary import falls silent in the export at the last written bar, while a longer voice goes on; a click on the clip of
  an import selects it and, depending on the window's layout, lets go of it again at once, so its buttons do not appear.

## 2026-12-23: the main address opens the app at `/rc/` (no change to `rc/`)

Philip was still on `https://pgparadigm.github.io/aura-studio/`, which served 13.6.0-rc.3 from September: none of the fixes
since, and the same saved song as `/rc/`. A few seconds on it dropped the made beat and the energy shape from that song.
His word on the plan, 2026-12-23: "execute".

- The main address is now a small page that goes to `rc/`. It keeps what follows the address, so a share link made on the
  old build opens its song; Back returns to the page before; it works with JavaScript off and from a downloaded copy.
- `app.js` at the main address only moves on to `rc/`. A browser that kept the old page in its cache asks for that file, and
  leaves the old build before it can touch the saved song.
- The old build is commit `1630b4c`. `styles.css` and `knowledge/` beside the page are left from it; nothing loads them.
- **Tests:** `qa/release/mainaddress.cjs` (share link, Back, no JavaScript, cached old page, opened from the disk) and
  `qa/release/liveseen.cjs`, which now expects the app at both addresses. Each failed first in both engines, except Back,
  which passed from the start and fails, in both, on a page that forwards after it has loaded.

## 13.9.0-rc.19: "Start with a feeling" lands on the vibes, on the phone and the laptop

Found on Philip's iPhone 14 Pro over iPhone Mirroring, 2026-12-17, on the live rc.18; Philip, 2026-12-19: "Fix 'Start
with a feeling' so it works on the iPhone".

- **On the phone.** The Welcome's first door closed the Welcome and showed nothing: it opened the vibe drawer, which the
  phone shows only under its Sounds tab, and switched to Guided, which has no rail on the phone and only made the track and
  lane controls inert (they went grey). It now opens the Sounds tab, in Studio, with the vibe tiles on screen.
- **At 1120 to 1399 px** (a laptop's Safari) the drawer opened scrolled to its top, the tiles below the screen. The tiles
  are now brought into view at every width. At 1440 px nothing changes: Guided, as before.
- **Test:** `vl8FeelingLands` at 1440, 1280 and 390 px, and at 390 px as an iPhone with touch. It failed on rc.18 at 1280,
  390 and 390-touch in both engines, and fails again with rc.18's route put back.

## 13.9.0-rc.18 — a real microphone's takes land where they were sung, and Aura makes its own beat

Philip, 2026-11-07, on a pasted brief ("Finish it to 100% without waiting on a user test today"): "Verify first"; on the
fixes: "Approve as proposed"; on the timing: "Add 'Check my timing'". Spec:
`docs/superpowers/specs/2026-11-07-real-mic-timing-design.md`; plan: `docs/superpowers/plans/2026-11-07-real-mic-timing-rc18.md`.

What a real microphone found in rc.17 (Philip's Chrome, the MacBook's speakers into its built-in microphone, the live
`/rc/`): takes sat 22 to 45 ms early against the beat and moved up to 18.7 ms take to take; every take began with 52 ms of
exact zeros, so a punch-in left a 42 to 45 ms hole of silence at its join; the export read the latency when it exported.
The dry file was the take's own samples, the stem carried the compressor's 6 ms and the dry file did not, and the master
put the beat at 0.000 ms: those hold.

- **Placed by its own clock.** A take is placed by the lossless capture's own clock, not by matching it to the browser
  recorder's take, whose start is not tied to the audio clock. The capture now starts just before the transport and
  every take begins exactly on the transport's first sample, so takes from the same bar begin at the same moment. The
  recorder's take is decoded only where the lossless capture cannot start (the take line still says it is compressed).
- **Timing kept with the take.** Each new take keeps its timing when it is recorded: the output latency read when it
  stops and the microphone's delay as Record was pressed. Live, the master, the stems and the dry files place every part
  by its own take's timing, so a later reading (or other headphones) never moves it. A vocal file imported at the start
  point sits there exactly, to the sample, whatever the reading or Sync says. Projects made before rc.18 play and export
  as rc.17 placed them. The `.aura` stays schema 6 (a take's timing is an optional field).
- **Check my timing.** Beside Sync. Aura plays eight clicks, hears them through the microphone, and keeps that
  microphone's delay for every take it sings ("Timing set: takes from this microphone are placed 60 ms earlier, to match
  what you heard."). Speakers on, or headphones held to the microphone, for three seconds. If it cannot hear them clearly
  it says so and keeps nothing. Until a microphone has been checked Aura uses 37.5 ms, measured on a MacBook Pro's
  built-in microphone in Chrome. Kept per microphone by its name.
- **No hole at a punch-in.** Record waits until the microphone's sound is arriving steadily (its first sample and 100 ms
  more; half a second at most), so a take never starts on the silence a newly opened microphone sends first.
- **Joins hold their level.** At a punch-in and between takes in a comp, both sides now hand over across the whole
  overlap, equal-power between two performances and equal-gain within one. rc.13 to rc.17 faded each side over half the
  overlap one after the other, so mid-join both stood at full: +3 dB between two takes, +6 dB for the same voice. A
  second punch-in from the same bar no longer keeps 10 ms of the first under its start.

**Make a beat** (Philip, 2026-11-08: "Melodic trap beat maker. Write the short spec, then build it. Hat rolls, 808 glide,
64-bar structure, WAV output Aura can load and record over. No external beat required for the first surface."). Spec:
`docs/superpowers/specs/2026-11-08-melodic-trap-design.md`.

- **On the Welcome and in the project menu** (desktop and phone): Make a beat. Three choices (Dark, Emotional or Dreamy;
  130, 140 or 150 BPM; a minor key, or Aura picks), then Aura writes a 64-bar melodic trap beat on the device: intro 8,
  hook 16, verse 16, hook 16, outro 8, with hat rolls (32nds, sixteenth triplets, 64th ratchets, at least one every two
  bars), an 808 that slides into the next note at the end of every phrase, saturated on its own bus, chords, a pad and a
  lead. It renders it (48 kHz, 24-bit, a few seconds) and the song is made on it by the Sing over my beat rule: the file
  as it is, the tempo it was made at, exactly.
- **It is a file.** It records, punches in, comps and exports like any beat, and goes into FL Studio at bar 1 (bar 1 is
  sample 0). **Save the beat (WAV)** in the project menu writes the very file Aura plays. After a reload Aura makes it
  again from how the project says it was made and puts it back by itself; no file is asked for.
- **Not on the grid.** The beat is not editable on Aura's sixteen-step grid (the grid has no sub-steps for rolls, and
  songs stop at 32 bars inside the saved format); its controls are the three choices and Make a beat again.

**Visual and functional lock** (Philip, 2026-11-08: "Every screen, control, and state that a user touches must look
finished"; found by a tour of every screen at 390 and 1440 px in both engines, 198 shots, and fixed, each check red
first):

- **The Welcome's doors land where they say.** In the studio and on the phone, Build a beat and Start with chords open the
  beat grid, Write a melody the piano roll, Write a lyric the lyrics, Find a sound the sound search, Record a sound its
  Record button. rc.17 opened the classic views, which exist only between 481 and 767 px, so elsewhere these doors
  showed nothing they named, and three said "That panel is not available yet in this project".
- **A song made on a made beat reads as one.** Its key is the beat's (the coach and Stay in key read it); the section
  row shows the beat's Intro, Hook, Verse, Hook and Outro, and a section sets where Play and Record start; the beat's
  lane is called Beat; the card says it is your beat and in your track (rc.17 said "It is not in your track or your
  export until you include it below" beside a badge saying it was).
- **Finished details.** The sheets' main actions are filled (Make the beat, Create it); Not now and ✕ are off while a
  beat is being made; on the phone the tour's cards stay above Play and Record, and the piano roll's first hint stays on
  screen; a one-bar section reads "BAR 1"; the lyrics note's placeholder fits.
- **A take is never lost to a busy machine.** Stop waited 3 s for the lossless capture to report; on a loaded machine
  (load average 49, 2026-12-07) it reported later, every block already received was thrown away, and the browser
  recorder's take could not be read: the take was lost. Now Stop waits up to 10 s and keeps the blocks it has if the
  report is still late. And Record does not start a take on a sound engine that is not running (WebKit keeps one
  suspended without a person's gesture): it says "Aura's sound did not start" at once, instead of "That take could not
  be read" after the singing.
- **The beat maker cannot crash Safari's tab the way it could.** WebKit's offline renderer crashed twice on 2026-12-07 while
  making a beat (both reports: a race in its summing junctions while the graph was changed from JavaScript mid-render, which
  the generator did every 4 s). The beat now renders in pieces that are wired whole before they render and never touched
  while they do (the 808 whole, the rest in 4-bar pieces added together): a beat takes 4.3 s in WebKit, 8.9 s in Chromium
  (3.1 and 6.3 before). On the way: one raw sample at a hat's start was the loudest in a beat (a gain sits at full until its
  first instruction), so the whole beat came out 3.3 dB down; every envelope and pitch now starts at its first value.
  Against one long render the pieces match to -79 dB or better part by part; the one difference left is the bell's phase in
  notes that start exactly on a whole second (the engines start an FM note exactly on a sample by another path): same
  sample, same level.
- **Making a beat starts Aura's sound in the click.** WebKit starts a sound engine only within a person's gesture, and a
  beat takes seconds to make: started afterwards, the engine stayed off and the first take had nothing to record.
**Found on the real-device pass** (2026-12-09, Philip's Chrome, the MacBook's speakers into its built-in microphone; each
fixed with a check red first):

- **Check my timing and Sync could not be reached in the studio or on the phone.** They lived only in the classic vocal
  room (481 to 767 px). With a vocal track selected, the recording settings (input meter, voice level, Sync, Check my
  timing, Hear my voice) now sit in the Selected track card.
- **Check my timing took a click for its neighbour.** The clicks were 250 ms apart and each was looked for in the 320 ms
  after it, so in a real room the next click, heard louder, could win: "the clicks disagree by 250.0 ms". The clicks are now
  400 ms apart and each is looked for only in its own 300 ms (the most delay the check accepts).
- **Save everything left a made beat out** ("The imported reference is not among them"). A beat Aura made is now written
  with everything else, the very file under its own name, so the folder goes into FL Studio whole.

**Found on the iPhone** (2026-12-09, iPhone Mirroring to Philip's iPhone, Safari over a private tailnet link; each fixed
with a check red first):

- **Save everything kept 1 file of 11 on the iPhone.** Safari asks about every download and fetches the file only when
  Download is tapped; it offered three of the eleven and only the README arrived, while Aura said "Wrote 11 files". On an
  iPhone or iPad Save everything is now one .zip (stored, the same files under the same names, in a folder named for the
  project), so Safari asks once and Files opens it as that folder. The Mac keeps the loose files the Chrome sound test proved.
- **A download was let go 400 ms after it was handed over.** Safari fetches it when Download is tapped, seconds later.
  Every download is now kept for two minutes.
- **Save everything said what had not happened.** On a phone it now names the .zip; anywhere, it mentions dry vocals only
  when one was written.

**Room to read** (Philip, 2026-12-11: "the design is sill not great as some texts and some cta's and so on look too close to
each other, and texts not fully visible. this has been the issue since we started this chat"). A new suite, `l`
(`qa/dashboard-l.qa.js`), opens 88 screens (every editor tab, panel, menu, sheet and dialog, the mixer with each group
open, the export formats, first run; at 375, 390, 1024, 1280 and 1440 px) and measures what a person sees: text cut off
or partly covered, text ending in "…", controls overlapping or under 8 px apart, text under 6 px from a control, and a
control running past its card. On the build before this pass (ffc5e35) it finds 5,320 problems of 124 kinds on 73 of
the 88 screens; on this one, none. Fixed:

- **Ask Aura no longer floats over the page below 1400 px.** It sits at the end of the arrangement's bar, beside Sounds
  and Shape, in Studio and in Guided; floating, it covered the loudness target, the lyrics, Perform's buttons and the last
  lane. From 1400 px it stays in the guidance card; on a phone, in the bottom bar.
- **The lanes.** Mute and Solo are one joined switch (two boxes 2 px apart before); the lock, the switch and the record
  dot 8 px apart; the heads 8 px clear of the clips; the ruler's bar numbers 6 px clear of the bar's buttons and of the
  sections (the ruler is 21 px, 3 px taller).
- **The mixer.** 8 px between a strip's parts; the master's clip light no longer sits on its scale; with Drums or the
  voices open on a phone each strip keeps 88 px and scrolls (ten strips had been squeezed to 20 px, every name
  unreadable); with a group open on a desk the strips start from what each holds and share the rest (equal shares cut
  "Atmosphere" short), and the master keeps 76 px; the loudness restart button whole.
- **Shape.** Architect, Transitions and Finish are a row of their own that fills the card, one row from 1280 px, Finish
  on a row of its own in the 280 px sheet at 1024 (Settings and Finish ran past the card: 2 px at 1440, 6 px at 1280,
  20 px at 1024); 8 px between the section buttons,
  Preserve, the preset, the guidance buttons and the tools; the column still fits 1440 x 900 without scrolling.
- **Words whole.** The sounds search reads "Search sounds"; the chord menu reads "Choose a chord set"; the piano roll's
  Sound label, the coach and sources notes, the phone's transport row and the tour's first line each clear their
  neighbours by 6 to 8 px.
- **Read on screenshots after the check was green.** Suite l does not measure a line breaking between a number and its
  unit, and by its own rule text that has scrolled under a sticky bar is out of view, not cut. The loudness target no longer
  breaks between a number and its unit ("Target −14 LUFS · −1" then "dBTP" on its own line; now "−1 dBTP" stays
  together, and the file's reading likewise); the Sounds list, which scrolls under its footer, fades into it over 24 px
  instead of a line of text being cut through the middle, and ends 24 px above it.

**Read in Safari** (Philip, 2026-12-11: "Check my safari"; this build on his Mac at 1440 x 900). Suite l had passed it
three ways it could not see: its test browsers draw scroll bars that float over the page, where his Mac's take ~14 px
from every box that scrolls; a line covered whole was not a finding, only one covered in part; and a scrolling list was
measured only at its top. Suite l now narrows every scrolling box as a bar does, pages through the Sounds list, the
arrangement and the phone's Sounds and Aura, and fails words that spill out of or are wider than their control, a
dropped space, a line starting with "·", a word broken across lines and a number split from its unit (QA-RUNNER.md,
suite l). Fixed:

- **Safari kept a row's old height when the Sounds column narrowed after it was laid out**, which is what a scroll bar
  appearing does, and dragging the window narrower. Each preset's words (78 px) were drawn in a 47 px row, over the
  card's top edge and into its waveform; the vibe tiles and "Start with a vibe" spilled the same way. Chromium measures
  again, so no screen in Chrome showed it. Measured in WebKit with the column narrowed after load: no property on the
  item fixes it (`min-height:0` changes nothing; `align-self:start` grows the item but not its row, 25 px into the
  waveform), the same boxes as plain divs fail the same way, and the three containers as flex boxes spill 0 px. The
  preset cards, the vibe tiles and the path cards are flex boxes inside and out.
- **The vibe tiles in the 215 px column** (1400 to 1499 px, where Sounds gives 30 px to the mixer; Philip, 2026-11-02,
  kept): the ▶ is 32 px, the sides 8 px, the ✓ 16 px. "Reggaetón" no longer breaks as "Reggaetó / n", and the details
  show whole on a third line where they need one ("Latin Pop · Upbeat · 96…" was cut at two).
- **Separators and units stay put.** A no-break space before each "·" and between a tempo and "BPM", in the tiles and
  the presets' tags: no line starts "· Lush ·" or "· 86 BPM · Cm", none reads "Moody · 90" over "BPM · Am".
- **The three feelings** wrap to a second row where the column is narrow, instead of squeezing "Dreamlike" past its own
  outline (4 to 6 px over).
- **The link field**: its label 8 px above it (4 px read as touching); the field is never narrower than "Paste an audio
  link…", and Load moves under it where the row cannot hold both (the field had 77 px of the 123 its words need).
- **A first visit's Play** takes the width of "▶ Play" with 6 px between them: the bar's 36 px pushed the ▶ outside the
  fill, and the flex button dropped the space.
- **Found wrong on the way.** The first fix made the buttons flex boxes and was measured by "tags under the waveform",
  which it passed; centred, the words still spilled 15 px above the card's edge, seen on a screenshot. The spill rule
  was written for that, and its first version skipped plain controls as the width rule does, which were the very
  buttons that spilled; it passed 5166b93's presets, and that is how the skip was found.
- **Not established:** this build in Safari on Philip's Mac (next: he reloads); a real classic scroll bar in WebKit
  (padding takes the same width, and WebKit's test build draws only floating bars); widths from 1400 to 1499 other than
  1440; a window dragged narrower, which is the same fault by reasoning and not by a check.

**Finished for the test** (Philip, 2026-12-13: "Finish the entire Aura Studio in all aspects… design is still not 100%
either"). Each item with a check was red first, then green in both engines (suite n, `n7*`); the rest were measured by
a sweep and read on screenshots.

- **No em dash reaches the screen** (house style). 153 in app.js's words, 45 in index.html, 3 written as escapes and
  1 in a stylesheet's `content:` became a colon, a comma, a full stop, brackets or " · " by what each sentence needed;
  a bare mark for "no value" is an en dash (n7NoEmDash reads every served literal, attribute and the page's own text).
- **Shortcuts as this computer spells them:** ⌘S and ⇧⌘S on a Mac, Ctrl+S and Ctrl+Shift+S elsewhere ("Cmd S" before;
  n7ShortcutHints).
- **Rows that scroll sideways say so.** The phone's editor tabs, the editor tabs from 768 to 1023 px and the mixer's
  channels fade at the edge they go on past, and a tab tapped while cut scrolls fully into view (n7PhoneTabsFade,
  n7StripsFade). From 768 to 1023 px the tab names stay on one line; "Beat / grid" and "Vocal / coach" broke in two
  (n7TabsOneLine).
- **The strip under the mixer** pairs each value with its own label ("Pan C", "Low 0.0 dB") with 20 px between controls;
  at 768 "−30.9 dB" ran 22 px into "Delay" (n7InspectorFits, 768 to 1440 and the phone).
- **The arrangement's bar** wraps its last buttons to a second row where it cannot hold them; at 768 the overflow went
  off the left edge and cut the "A" of "Arrangement" (n7ArrBarInside).
- **The open project's name is always on screen, whole.** Tight, the bar owed the name nothing: "Untitled" read
  "Untitl…" at 1120 and was 0 px wide at 768 and 900. The bar now gives up 4/4, the position and the rest first; where
  nothing is left (768) the Project button carries the name (n7NameShown, 768 to 1440). At 1440 on a first visit the
  wordmark gives way unless the groups keep 32 px between them ("Saved on this device" read as one with ↶).
- **Labels on one line:** "One-step undo" in the Shape card at 1024 and 1280 (a column is never narrower than its longest
  label), "Import audio" and "Record sound" from 1400 up (they share a row while both fit, otherwise each takes one).
- **Read on screenshots, no check:** the loudness box on two lines each ("File −14.2 LUFS / Peak −1.0 dBTP"); the
  presets' sound on one line and its feel on the next; the lane and group chevrons drawn, not typed; the mix check's
  status under its title.
- **A toast stays clear of the control it answers** and of the words around it (suite l, toastClear, 36 placements).
- **A file stays fetchable for two minutes**, every one: the WAV, the MIDI file, the saved project and the controller
  mappings each let theirs go after 4 s, too soon for an iPhone, where Safari fetches only when Download is tapped
  (n7DownloadsKept).
- **A microphone that can send no sound is refused at Record.** Over iPhone Mirroring Aura showed recording, then kept a
  silent take and did not say why (2026-12-09). A track the system has ended or muted now leaves Record off and says
  "The microphone is sending no sound. Another app may be using it…" (n7DeadMicRefused).
- **Save everything lists each file once:** with the controller mappings asked for, the README named
  controller-mappings.json twice (n7ExportListsOnce).
- **Found by the gate, fixed** (the first gate on this pass, 2026-12-13, died at 13:42 when its browser closed, after 543
  Chromium checks; cause not established, the Mac did not restart): a saved project wrote its file and then failed on
  its own message, "Saved …" read a variable the download change had removed, so the save never said what it wrote
  (16 checks that save, 14 `e12*` and 2 `e16*`, all "a is not defined"; n7DownloadsKept now asks for the message
  too, red on that build); the drawn chevrons hid
  the typed arrow at 0 px, which n5Type counts as text too small to read (the arrow is gone; the button keeps its
  label); and the strip's chevron at 18 px made every channel strip 2 px taller, leaving the arrangement 279 px of
  lanes against e15Height's 280 (back to 16 px, the strips 206 px as before).
- **Gate** on a snapshot of this tree, 2026-12-14 10:20 to 12:12: Chromium 724/724, WebKit 722/724 (e12RealRecord and
  cl13MicRawApplied NOT RUN: WebKit has no synthetic microphone). n7DownloadsKept gained the save's message after the
  snapshot; alone, 1/1 in each engine.
- **Found on the iPhone, fixed** (2026-12-14, an iPhone 14 Pro on iOS 18.7, driven over iPhone Mirroring, build 1ae579c):
  - **A microphone that sends only silence is refused at Record.** Over iPhone Mirroring iOS gives the page a microphone
    that is live, not muted and enabled, and sends nothing but exact zeros (a probe on the phone: 0 non-zero samples in
    4 s, no mute or end event), so n7DeadMicRefused never fired: Aura counted in, recorded three minutes and kept a
    silent take, and said nothing. Record now waits up to 3 s for a sample that is not zero (a working microphone can
    start silent: Chromium's synthetic one is zeros for its first 512 ms, measured; a Bluetooth headset can take a second or two), and without one it says the
    microphone is sending no sound and lets it go (n7SilentMicRefused).
  - **Stop ends a take.** During a take the Play button reads Stop, and on the phone it is the only stop in the dock;
    it stopped the music and left the take recording with the microphone held (n7PlayStopEndsTake).
  - **A Record press that fails says why where it can be seen.** The record status line is hidden in the studio and on
    the phone, so "Nothing was captured", "That take could not be read", "Recording is not supported" and "The
    recorder failed to start" were said to no one; they are toasts as well now, and a recorder that will not start
    lets the microphone go (n7RecordFailSaid).
  - **Save everything works on an iPhone.** iOS closed the page each time and Safari reloaded it, so nothing was written
    and nothing was said (the link's log: a full reload seconds after each press, twice). The phone ends a page at
    about 1.6 GB (a probe holding random data was closed at 1,550 MB) but held 6 GB of Blobs with the page untouched,
    so what counts is the work in hand: every stem came from one render of two channels per stem plus the mix, 756 MB
    for a song of three and a half minutes, and each stem was copied out again. The stems are now rendered a few at a
    time, no pass over 128 MB, each file written straight from the render: the largest render for that song is 68.7 MB,
    and in Chromium the stems still add up to the mix within 2.2e-7 (n7SaveEverythingBounded).
  - **Save everything says it is working.** It takes a while (for a 200 s take in WebKit on the Mac, 11.8 s before the
    bounded passes and 17.7 s after; longer on a phone), and the only thing that said so was the label of a button that
    is hidden in every layout: every sample taken while it worked found nothing on screen. A toast now says "Writing the
    files… This can take a minute. Aura says when they are ready." from the tap until the message that it is done or
    did not finish takes its place (n7SaveEverythingSaysWorking at 1440, 1280 and 390).
  - **Found on the way, in WebKit:** a vocal track's chain rings on for about 0.1 s after its take ends, and WebKit cut
    that ring in about one render in six (3 of 20 on a 200 s take; 12 of 24 on a 60 s one; in 1ae579c as well;
    Chromium never). The take was scheduled identically in cut and whole renders; a silent source feeding each vocal
    chain for the whole render (it adds zero to every sample) ends the cut, so the cause is taken to be WebKit switching
    the chain off once the take's source finished. That is inferred from what fixed it, not read in WebKit's code
    (n7VocalTailKept: red 3 and 9 of 12 renders cut; then 36 of 36 with the ring). Changed on purpose: e2ExportGraph,
    which holds the export's graph to f304607's, failed on it (the project with a take), so its instrument sets aside a
    ConstantSourceNode only when every line naming it is exactly made, offset 0, one connection to a gain, started at 0
    (`silentFeedSetAside`), renumbering the rest as before. Three deliberate breaks, an offset of 1e-6, a second
    connection and a stop, each still fail it.
- **Found by the gate on these fixes, fixed** (2026-12-14/15, WebKit, each pinned by running the check on the build
  before and after each change):
  - **A song kept as the track leaked into a stem.** It plays through its own chain wired straight to the output,
    outside the mix bus; in a stem render the output is a bank of separate channels, so it landed in the first pair.
    Since rc.15 stem-kick carried the whole beat; rendered a few stems a pass, the first stem of every pass did (with a
    made beat and no take: kick, bass and a lead-vocal stem with no vocal, 170 MB of .zip where 55.8 MB is right). A
    stem render now takes that chain off the output (n7StemsLeaveKeptSong: red, the stems off the mix by 0.89 in the
    joint render and 2.66 in Save everything, both engines; green, 0). mt18ZipOutlivesThePrompt failed on it. Not
    covered: a kept song together with Aura's own channels playing (a made beat silences them); and a stem of the kept
    song itself, which Save everything never asks for (it writes the beat as its own file).
  - **Changed on purpose: the test loopback carries a noise floor.** rmic-r1Consistent, rmic-r4Check and
    mt-mt7RecordOver press Record with nothing playing, and the loopback (Aura's own output, standing for speakers heard
    by a microphone) was then exact zeros (0 non-zero samples in 1.5 s, both engines), so the silent-microphone refusal
    refused it. A microphone in a room is never digital silence (taken as given: no test opens a real one), so the
    hook adds a constant 6e-5, about -84 dBFS, two steps of 16-bit, straight into its stream with no extra hop. All
    three pass in both engines, as do the other loopback checks (r12ClickOwnWindow, h2cAlignRule) and r4Refused.
  - **Found: the WebKit the checks run in cannot read a Blob over about 100 MB** (100 MB reads, 104 MB fails with "The
    I/O read operation failed", a plain Blob or a .zip alike; Chromium reads 400 MB). mt18 passes at 55.8 MB. A real
    song's .zip is several hundred MB; whether Safari on an iPhone can read and download one is not established (no
    documented limit was found; WebKit's known failures are at 4 GB).
- **Gate on the final tree** (`results/2026-12-15-rc18-gate-final`, a frozen snapshot, every check in both engines,
  00:27 to 02:19): WebKit 731 of 733 (e12RealRecord and cl13MicRawApplied not run: no synthetic microphone in WebKit),
  Chromium 729 of 733. The Mac's sound output changed during the run, from its speakers at 44.1 kHz to Bluetooth
  headphones at 48 kHz with 0.17 s of output delay (the gate's own results show WebKit's mt7 at 44.1 kHz and
  Chromium's at 48 kHz). All four Chromium failures came after that, and each was run again at both rates (the test
  browser's audio forced to 44.1 or 48 kHz):
  - **n6ImportAsItIs and cp11LoudBeatNoClip fail at 48 kHz in both engines, and on 1ae579c alike** (see below).
    Forced to 44.1 kHz both pass in both engines (n6's null -93.4 dB in Chromium, -90.3 in WebKit).
  - **n7VocalTailKept, changed on purpose.** It installs its tone through a test hook, which places a take as one
    from before rc.18 is placed: earlier by the output's delay. The headphones' 0.17 s is longer than the ring the
    check measures, so the ending fell at 59.895 s on that alone. The check now pins the delay to 0, as the other
    timing checks do. It passes in both engines with the headphones' delay live, and on this tree with the
    keep-alive taken out it still fails in WebKit, 2 runs of 2 (endings 59.98 and 60.08). An imported vocal file
    is not placed this way: its pass's timing is 0.
  - **mt7RecordOver, measured, not changed.** It records through the loopback in real time. At 48 kHz with the
    headphones: Chromium 7 of 7 alone on this tree, and once on 1ae579c (the gate's failure was one render quantum,
    2.7 ms, against a limit of 1 ms);
    WebKit 12 of 14, both failures the first run after launch: once Check my timing refused ("the clicks disagree
    by 3.4 ms", which is it working), once the take was shorter than 3.62 s (worked out from the pass rule; its length
    was not reported then). It reports the take's length now. In the gates run on the Mac's speakers it passed.
- **Found at 48 kHz, then fixed on Philip's word (2026-12-15):** a song was read at the rate the device plays at. An iPhone, AirPods
  and most audio interfaces play at 48 kHz, and the export is 44.1 kHz unless 48 is asked for. So there a 44.1 kHz
  song kept as it is is resampled twice and is no longer the file sample for sample: against the file, correlation
  0.9985 and a null of -25 dB, where the Mac's speakers give -93 dB. Whether anyone can hear it is not established.
  The same file also reads at a different tempo per device (a 100 BPM test song: 101.8 at 44.1 kHz, 100.8 at 48).
  The read predates rc.18 (1ae579c fails the same). The suite never saw it: it runs at whatever rate the Mac's
  output runs at, which has always been its speakers' 44.1 kHz.
  **The fix:** an imported song is decoded at its own rate, read from its header (WAV and RF64, AIFF, FLAC, MP3, M4A,
  MP4 and MOV, Ogg, WebM), on an OfflineAudioContext at that rate; playing it resamples live, as any buffer is. Only
  44.1 and 48 kHz are taken, the two rates Aura exports at: a file at any other rate is resampled on the way out
  whichever way it is read, and a lower reading can be an HE-AAC file's core rate, which read as the rate would cut its
  top octave. A header Aura cannot read keeps the old path. MP3 is read only from three frames in a row, each where the
  one before says it ends: the first reading took the commonest header in the first 64 KB and read random bytes as
  44.1 or 48 kHz 28 times in 200 (0 now). The song's card says 44.1 kHz, where it said 44. An imported **vocal** file
  is still read at the device's rate: read at its own, a punch-in recorded at 48 kHz would be resampled to 44.1 to join
  it, so that one is Philip's call. Now n6ImportAsItIs and cp11LoudBeatNoClip pass at 48 kHz in both engines (null
  -93.4 dB in Chromium, -90.3 in WebKit, as at 44.1), and the test song reads 101.8 BPM at both rates.
  Checks, each red first in both engines, each at 44.1 and 48 kHz: n6OwnRateMp3, n6OwnRateMp3Tagged (a 120 KB tag of
  headers for the other rate: with the tag skip taken out it fails), n6OwnRateFlac (a FLAC built in the check),
  n6OwnRateM4a (Aura's own AAC, which is 44.1 kHz, so it runs only on a 48 kHz page: with the MP4 reading taken out it
  fails in both engines), n6RateReader (17 headers built in the check, three of them noise: with the Ogg reading taken
  out its two Ogg rows fail).
  The runner takes `--sr <rate>`, which pins every page's AudioContext to that rate (OfflineAudioContext is left alone),
  and the gate is run at 44.1 and at 48 kHz.
- **On the iPhone, 2026-12-15** (919f513 over iPhone Mirroring, the same iPhone 14 Pro): Record refused with the
  microphone held by Mirroring, and said why; Save the beat wrote the made beat (48 kHz, 24-bit) and said to put it at
  bar 1; Export wrote the song; **Save everything finished**: one .zip, 142 MB, in Files' Downloads, read on the Mac
  from iCloud Drive: 11 files, every CRC good, the beat, the dry vocal (48 kHz, 24-bit) and the master each as written.
  The .zip of the night before (825 MB, written before 919f513) holds nine stems with one SHA-256 between them: each is
  the whole beat, the stem leak fixed in 919f513. Today's holds none, which is right for that project (Aura's parts
  out, a silent take: every channel is silence, and the beat is its own file). Found there: its README still explained
  stem-*.wav. **Fixed:** the README explains stems and dry vocals only when the folder holds them
  (n7ReadmeOnlyWhatIsThere: red in both engines, the demo with no take and a made beat both said both; green).
  **Also found there, fixed:** on a phone the Sounds rail's footer ("Local project · saved on this device") is sticky,
  and every phone panel has 8 px of bottom padding, where a sticky footer stops; the list scrolled on through that strip
  and the Project intention title showed in it cut in half. The rail now ends at its foot on a phone
  (n8SoundsFootFlush at 390x844, 393x660 and 1440x900: red at both phone sizes in both engines, gap 8 px with list text
  in it; green, gap 0, at every scroll). Desktop had no gap.
- **Found reading the markup, fixed (since S8, 2026-11-03, live in rc.17):** two elements were `intentCard` and two
  `intentTitle`, the Sounds rail's intention card and the Play view's intention section, so that section's
  aria-labelledby named the rail's title and Finish's route to Direction scrolled to the rail. The section is
  `intentSection` now. n8IdsUnique (no id twice, every aria-labelledby names an element): red with exactly those two of
  669 ids in both engines; green. Not walked: Finish never suggests Direction (it is complete or optional), so no path
  reaches that route today.
- **Design at the sizes Philip sees** (Philip, 2026-12-15: "make sure besides 100% functionality, design is 100% too").
  Suite l now also measures Safari maximized on his MacBook (1440 x 700) and on his iPhone 14 Pro (393 x 660), and every
  phone screen with each editor open on the Mix tab (215 jobs). Found and fixed, each check red first in both engines:
  - **The phone's Mix tab editors scroll.** The editor host had a height and no overflow, so the beat grid, piano roll,
    lyrics, coach and Perform ran on under the transport and the tabs (the Delay slider 9 px out of its panel, 1 px from
    Play). It scrolls inside itself now, and the open editor's tab keeps 8 px above the editor.
  - **A message is as wide as its words.** The toast was capped at half the window by its own centring, so on a phone a
    short message wrapped to four lines in 188 to 197 px and sat on the "…" sheet's handle and on the dialogs. It is
    as wide as it needs, up to 528 px (343 to 361 px, two lines, on a phone), and on a phone it keeps 8 px above the
    bottom bar, where it lay 25 px over it (n8ToastWide, n8ToastOverBar).
  - **The energy reading sits under the sliders it reads.** "Target 47 · Measured 47" sat 2 to 2.5 px above Preserve's
    Voice and Melody at 1400 px and wider; it is under Space now, 6 to 7 px from both (n8MeterClear, five sizes).
  - **No keyboard hints on a phone.** The "…" sheet showed Save with Command S and Save As with Shift Command S; a phone
    has no keyboard to press them on (n8PhoneNoKeys; the desk keeps them, n7ShortcutHints).
  - **The editors that are cards sit inside the editor host.** "The words", "Vocal Coach" and "Perform" began on the
    host's left border and the lyric box ran border to border; Perform drew an empty 16 px strip above its title. Every
    line and control keeps 16 px from the host's sides and the first card draws no line of its own (n8EditorInset).
  - **Create something and Make a beat keep their action on screen.** Their questions scroll inside the card, and "Create
    it" sat 133 px under the card's edge at 1440 x 700 and 246 to 430 px on a phone (Make a beat 15 px at 1024 x 640).
    The action row is the card's footer now, as the Welcome's Skip bar is (n8DialogActsShown, seven sizes, a landscape phone among them).
  - **Settings' "Sing in" rows line up.** On the desk Key, Mode, Sound and Sub stopped at 150 px beside a chord menu the
    column wide; on a phone each control sat where it fell, starts 150 to 160 px apart. One grid now: on a phone a label
    column and every control to one right edge; in the narrow desk column the label above (n8SettingsAligned, seven sizes).
  - **The phone's "…" sits at the end of the top bar** (Philip, a photo of his iPhone: "Dont forget to fix this CTA").
    The bar kept the desk's empty third column and centred its middle one, so "…" stood 61 px in from the right against
    the emblem's 13 at 393 px, and its dots were a 14 px text glyph 6 px above the button's middle. The bar's last item
    is now as far in as the emblem (13 px; 9 at 320), the dots are drawn, 18 px across and centred to the pixel, and on
    a landscape phone, where Play, Record and "…" sit before the Key, Meter and Pos line, that line ends at the edge
    instead of 110 px in, and Record and "…" are 44 px like Play instead of 40 (n8MoreAtEnd, five sizes).
  - **Two measuring errors, corrected** (each shown to still catch a planted fault): a 1 px screen-reader label counted
    as cut text, and a clip's name in a one-bar clip measured against the clip's padding instead of its own name box.
  Not changed: with the editor open at 1440 x 700 the arrangement shows two lanes and scrolls; on the desk a message can
  lie over the mixer's M and S until it fades; Safari on the Mac draws its dropdowns at its
  own 22 px whatever height is asked for.
- **Reset after a punch-in sung twice** (found by the gate on 5bcb40c, 2026-12-15). Recording a second punch-in from the
  same start leaves nothing of the first under its start (r7); Reset ("the take as recorded") rebuilt the layout without
  that rule, so when the second punch stopped sooner than the first it put back a 10 ms piece of the first under the new
  start, under the 20 ms the take room calls a click, and a take nobody had touched read as shaped. It builds the layout
  as recording does now (h9b, red first in both engines: 5 parts with a 10 ms one after Reset against recording's 4).
  h9 itself failed 1 run in 7 this way, its two 3 s punches ending within a few ms of each other by the clock; its second
  punch now runs half a second longer, so it covers the first every run.
- **e13StopNoFreeze watches a full second** from Stop. WebKit's test build draws about 30 frames a second, and at 48 kHz
  Stop saved in about 300 ms, so the 300 ms it watched after saw 19 to 21 frames and failed its 20-frame floor 4 runs in
  6, the slowest frame 49 to 82 ms against the 200 ms limit. The limit is unchanged (6 of 6 after, 32 frames).
- **Check my timing takes clicks that disagree by one audio block** (Philip, 2026-12-15: "whatever you think, do it").
  It refused when its eight clicks disagreed by over 2 ms, and sound moves in blocks of 128 samples (2.9 ms at 44.1 kHz,
  2.7 at 48), so one click heard a block late was refused as if unheard, with "Turn your speakers up": WebKit, about 1
  run in 7 of the loopback check ("the clicks disagree by 2.9 ms"; "3.4 ms" at 48 kHz). The limit is 2 ms and one
  block now; the round trip is still the median, which one late click does not move. r13OneBlock, red first in both
  engines (one block late refused at both rates), feeds the verdict eight readings: a block late is taken at both rates,
  while past the limit, a click taken for its neighbour (250 ms) and five clicks heard are still refused. r12 in WebKit,
  10 runs after: 10 of 10, one of them a block late (2.902 ms), which failed before. The spec says so (step 3).
- **r3NoHole's microphone is made in Aura's own audio context** (the gate on 7f7067e, 2026-12-15: Chromium at 48 kHz
  failed with 10 ms of exact zeros inside the punch-in; WebKit at 44.1 kHz gave no result in 300 s). The zeros were in
  the raw recording, not the layout, and they were the browser's: a page with no Aura code, its tone made in a second
  context and recorded in the first, lost one 10 ms chunk inside the take in 5 rounds of 6 at 48 kHz (this Mac's output
  runs at 44.1 kHz, so each context is converted on its own and their clocks drift), and none in 8 with the tone in the
  same context. r3 made its tone in a second context; now in Aura's, still a new stream and source node at every
  Record. 32 of 32 after, both engines at both rates (Chromium at 48 kHz was 4 of 10). Put back rc.17's fault (no wait
  for the microphone, its first zeros kept): fails at both rates in both engines, as the old r3 did. Removing only the
  wait leaves the second defence, which drops a capture's first zeros, and neither r3 caught that alone. The 300 s
  hang was not reproduced (0 in 84 runs of r3's steps, each timed); each step now has 30 s and a stall fails by name
  with the audio clock's state.
- **e2MasterDisplay reads the screen and the meter in one painted frame** (the gate on a412011, 2026-12-16: WebKit at
  48 kHz, the S text -12.0 against the meter's -12.26). The meter's reading changes with each message (every 100 ms, S
  by up to 0.3 LU) and the screen follows at its next frame; sampled at any moment the two differed by over 0.15 in
  about 1 sample in 10 in both engines. I and TP agreed in that same reading, so the gain was applied and the S text was
  one frame old. Now read inside one animation frame after Aura paints, they must agree to the display's rounding
  (0.05; it allowed 0.15): 13 of 13, both engines. The Master painted without the export's safety gain fails it in both.
- **r1Consistent carries what is in each pass's raw recording** (the same gate: WebKit at 48 kHz, pass 3's first pip
  where passes 1 and 2 put theirs, its next three one 128-sample block later). Not reproduced in 60 runs (30 in fresh
  browsers, 30 in one, as the gate runs) nor in 64 takes on a page with no Aura code. Its pass rule is unchanged; its
  result now lists, per pass, runs of exact zeros (the loopback is never exact zero) and pip intervals off the grid,
  with each take's skipped blocks. One silent block put into the third take 0.67 s in gives the gate's numbers to the
  thousandth (50.003, 52.661, 52.673, 52.664) and the result names it: 128 zeros at 0.66 s.
- **On the iPhone** (2026-12-14, over iPhone Mirroring, an iPhone 14 Pro on iOS 18.7): the dock's Export wrote
  aura-studio-song-with-vocals.wav (38 MB, in Safari's Downloads); the Export panel lays out whole; on the build with
  the bounded stems, Save everything ran past two minutes with the page alive, where 1ae579c was closed within seconds,
  twice. Then mirroring froze, and the page loaded again at 22:46:55, 15 minutes after the tap; why is not known.
- **Not established:** on the iPhone, that Save everything's .zip downloads and opens in Files as a folder; Save the
  beat; the Record refusal and the "Writing the files…" message on the phone itself (both proven only in the test
  browsers); a sung take; what the 22:46:55 reload was. Also: a
  muted track (WebKit's test build cannot mute one; only an ended one is tested); Ctrl+S labels on a non-Mac browser;
  the items read on screenshots; at 1400 px with a 16 px scroll bar the intention card's title still wraps.

- **Checks** (each red first, both engines): r1 to r12 the real-microphone timing (r9 kills a second clock reading that r8
  could not see; r10 a late capture keeps its blocks; r11 no take on a stopped sound engine; r12 each click in its own window); mt1 to mt13 Make a beat (the
  score, the render, glide, rolls, drive, the door, a take over it at bar 41, Save the beat, a reload, Make another, no
  wiring mid-render, pieces = one render, the beat in Save everything); mt14 to mt18 the iPhone (the .zip read by the
  check's own reader against the loose files, who gets it, the button as a phone and as a Mac, what it says with and
  without a take, the file still there 5 s after); vl1 to vl7 the visual lock. Changed on purpose: `h2PlacementKept` is
  `h2PlacementByClock` (placement by the capture's clock), `cardStart` reads "BAR 1" as well as "BARS a – b". (2026-12-11) `r12ClickOwnWindow` ran on Aura's output 30 ms
  late, which put Chromium's round trip at 70 ms, exactly where the old fault stops showing: the fault put back (clicks
  0.25 s apart, 0.32 s windows) passed in both engines. It now adds no delay (Chromium about 40 ms, the fault put back
  fails 3 of 3 with "the clicks disagree by 250.0 ms"; WebKit's own round trip, about 100 ms, cannot show that fault),
  and allows 15 ms between the two readings, not 5 (Chromium's stream moved one by 10 ms once in 15 runs; at 5 ms the
  check failed 1 run in 10 on this build and on the one before). Deliberate
  breaks: 13 for the timing (all caught; `capture-after` by WebKit only, where it does harm), 8 for Make a beat (7
  caught; `tempo-detected` survives because the beat's name carries its tempo, so reading it gives the same number), 2 for
  the iPhone (both caught: the .zip forced on every browser, dry vocals never mentioned).
- **Gate** (`results/2026-12-07-rc18-gate`, a frozen snapshot of 73429c0, every check in both engines): no failures and no
  errors. Chromium 525/525; WebKit 523/525 + `e12RealRecord` and `cl13MicRawApplied` NOT RUN (no synthetic microphone in
  WebKit, as at every gate before).
- **Gate on the finished tree** (`results/2026-12-11-rc18-gate-5166b93`, a frozen snapshot of 5166b93, every check in both
  engines, suite l included): Chromium 624/625, `e7ExportLatency` passing; WebKit 610 of the 613 it reached + the same two
  NOT RUN. At 16:58 a Shut Down request (approved at the Mac 8 s later) closed WebKit's browser 12 checks from the end;
  those 12 (suite l at 1440) ran afterwards with the rest of suite l: WebKit 88/88. Two failures, neither from a change
  in this commit (it changes no sound or save code):
  - `mt7RecordOver` (Chromium): the take 128 samples (one render block, 2.9 ms) from the beat, against 1 ms. In that run
    the timing check measured the loopback at 98.71 ms; every other run measures 101.61 ms (16 of 16 alone, lag 0, and
    the Dec 7 gate), and the take itself had 101.61. What made the loopback one block shorter during that check is not
    established.
  - `e16SaveNoFreeze` (WebKit): one frame of 262 ms while saving three 4-minute takes, against 200 ms. Alone it fails 2
    runs in 10 on this build and 3 in 10 on ffc5e35 (worst frames 91 to 287 ms). Timed step by step outside the runner,
    no step of Save takes over 51 ms and the worst frame is 55 to 82 ms (12 runs); where the longer frame comes from
    under the runner is not established. Named, not changed.
- **Gate on the Safari fixes** (`results/2026-12-11-rc18-gate-lfix`, a frozen snapshot of the tree committed with this
  entry, every check in both engines, suite l at 105 jobs): no errors. The run left out `--base-root`, so `e1Saved` and
  `e2ExportGraph` did not run and `e2ExportJitter` failed with "the older build is not served at /rc-base/"; those three,
  run again against base-f304607 as at every gate before, pass in both engines (`-lfix-base1`, `-lfix-base2`). With
  them: Chromium 642/642, `mt7RecordOver` and `e7ExportLatency` passing; WebKit 639/642, the same two NOT RUN and
  `e16SaveNoFreeze` (one frame of 230 ms against 200). Alone on this tree it passes 10 runs of 10
  (`results/e16-lfix-2026-12-11`), against 8 of 10 on 5166b93 and 7 of 10 on ffc5e35: the same flake, not fixed by
  this and not made worse by it.
- **Not established:** a real voice into a real microphone on rc.18 (the Chrome sound test is next); FL Studio with a made
  beat; Save everything on an iPhone; Safari on a phone making a beat (the renderer's crash fix is reasoned from WebKit's
  crash reports, not measured on a phone); how a made beat sounds, which only a person can judge. *(2026-12-09: the Chrome
  sound test and the FL check are done, both files at 0 samples at bar 1; a phone made a beat in about 15 s; Save
  everything as one .zip on the iPhone is checked in WebKit with an iPhone's identity and opened by unzip, ditto and
  Python, not yet on the iPhone itself; a sung voice and a take on the iPhone are still not established.)*

## 13.9.0-rc.17 — the pro hand-off: lossless recording, dry comped takes, comping

Philip, 2026-11-06: "build the pro hand-off before more aura trap-beat work: lossless recording, dry takes in the
export, and comping", and on the design: "Option 1 only: the comped take, dry. One file per vocal track, from bar 1,
24-bit at the song rate, no processing. Drop it into FL or Pro Tools and it lines up." Spec:
`docs/superpowers/specs/2026-11-06-pro-handoff-design.md`; plan: `docs/superpowers/plans/2026-11-06-pro-handoff-rc17.md`.

- **Lossless recording.** A take is now the microphone's own samples: an AudioWorklet keeps them as they arrive (no
  codec anywhere on the way in; the module is built in the page, so no request). The browser's recorder still runs
  beside it only as the timing reference: the uncompressed take is lined up with the recorder's take of the same moment,
  to the sample, so it sits exactly where a take sat before (measured through a page-made microphone: the two paths
  disagree by 23 ms in Chromium and 104 ms in WebKit, and which is right for a real singer is the real-device pass). The
  match is made on the loudness envelope (a waveform alone matched a steady tone 113 ms and 494 ms off) and refused when
  ambiguous; a take with no timing in it (a steady tone, silence) is placed by the clocks. Where uncompressed recording
  cannot start, the take line says the take is compressed and why.
- **Kept at 24-bit.** Takes are stored at 24-bit on the device and in the `.aura` file (schema 6; 16-bit takes from
  rc.12 to rc.16 still open; rc.16 refuses a schema-6 file with its "newer version" message instead of dropping takes).
  1.5x the size: three 4-minute takes make a 138 MB `.aura`.
- **Comping.** Every recording on a vocal track is a take (Take 1, 2, 3 …), kept with the track (undo, the device,
  the file). Select a part in the Studio lanes and the clip bar shows **Takes 1 2 3**: tap one and that part plays that
  take, of the same sung stretch, in the same place, with its gain, fades and shape. A take that does not reach the
  part's end plays as far as it goes and the rest keeps its take; every new join is crossfaded. Split here, then a take
  per part, for a finer comp. One undo step per choice; while playing it is heard at once. Desktop and phone.
- **Dry takes in Save everything.** `dry-lead-vocal.wav`, `dry-double-vocal.wav`, `dry-harmony-vocal.wav`: each vocal
  track exactly as edited (the takes chosen, clip gain, fades, crossfades) and nothing else (no channel level, EQ,
  sends, reverb, delay, master, voice level). 24-bit mono at the rate it was recorded at, from bar 1, as long as the
  master, every part on a whole sample (a part started between samples is interpolated), so an unedited part is the
  recorded samples. `take-*.wav` (every pass end to end) is no longer written; every pass is in the `.aura`.
- **Back to the raw take and Trim the quiet bits, after punch-ins** (the Guided take room, which the phone shows in
  Studio). Both started from one part over the whole recording, so a punched track came back with every pass end to end
  (a 20 s song became 26.2 s, the punch-ins played after its end, the punched bars played the first take) and a take sung
  from a start point went back to bar 1. Both now start from the track as it was recorded: take 1 where it was sung, each
  punch-in over the stretch it covers, crossfaded as it was recorded. Trim measures the quiet before the first part and
  after the part that ends last, each in its own audio. Reset is offered only when the track differs from that, and the
  take room's summary and the export note still say a punched track is not the whole recording.
- **Found building it:** Chromium can skip a new capture node for a few render quanta after the context starts (the
  stream loses nothing); blocks are joined end to end, not by their stamps (which put a 3-12 ms silence into 1 take in 4).
  A whole-sample start could play one sample at the gain node's default before a fade's first event (a 0.25 click at a
  join; the dry render now holds the fade's opening gain). Aura's vocal compressor (Web Audio's own) looks ahead 6 ms,
  so the voice in Aura's own mix, master and stems sits 6 ms after where it was sung (unchanged: it is in the gated
  master); the dry files sit where it was sung, and the README says so. The recorder's own start wanders 5-14 ms from
  take to take in Chromium (WebKit: steady), which a lined-up take inherits. Trim's quiet floor is the take's quietest
  tenth, so a take with less quiet than that is told "This take is silent all the way through, so there is nothing to
  trim" and left as it is (rc.15's rule and wording; named, not changed).
- **Checks** (each red on the live rc.16 first, both engines): h1 a take is the microphone's samples to half a 24-bit
  step; h2 it sits where the recorder's take sat, to the sample; h2b a steady tone placed by the clocks; h2c the refusal rule
  on its own (one swell accepted to the sample, a burst train refused, the same answer every run); h3 24-bit kept
  through a reload and a `.aura`, schema 6, a 16-bit rc.16 take opens; h4 passes kept, undone, reloaded, derived for old
  takes only when unmoved; h7 the dry files (names, 24-bit, rate, the master's length, sample-exact for a part on bar 1
  and one between samples, untouched by heavy processing, 6 ms ahead of the processed stem); h5 and h5b comping; h6 the
  picker at 1920, 1440, 390 and 360; h8 the whole loop with the hand-off at 1440 and 390; h9 Reset and Trim after two
  punch-ins and a comp, and a take sung from bar 5 kept there (red on the code before it). Changed on purpose: `e12Q`,
  `e12AuraFile`, `e12Stems`, `e12LongTakes`, `e13StopNoFreeze` (24-bit sizes, dry files), `n6SchemaValid` (too new is 7). Philip's FL render
  (`Documents/Image-Line/FL Studio/Audio/Rendered/Pattern 1_2.wav`; the folder moved on 2026-11-07 to
  `Documents/Claude/Projects/★ Studio/Image-Line`) through the same walk, both engines, 1440 and 390:
  140 read with nothing typed, the master 23.281 s (the file's length), the beat at 0.00 dB, peak 0.985, nothing over,
  every dry file 24-bit and 23.2812 s with the comp inside, zero console errors.
- **Not established:** a real voice into a real microphone (every recording check uses a page-made one); the
  recorder's timing on a real iPhone; how an iPhone handles Save everything's many downloads; listening.

## 13.9.0-rc.16 — the core loop, polished: Philip's eleven blockers of 2026-11-06

Philip, 2026-11-06: "fix these before that publish, and treat them as blockers, not notes." Plan:
`docs/superpowers/plans/2026-11-06-core-loop-rc16.md`. First, music: a reference beat built in FL Studio through its
own browser and render (no dialog), then walked through the live rc.15 (140 typed read as 134 or 71; the row never
showed the tempo in effect).

- **Release id in the header** (`rc.16`), read from the version, at every width.
- **Tempo:** the tempo you type is the one the row shows as in effect; a tempo in the beat's file name (`… 140bpm …`)
  wins; otherwise what Aura hears is refined to the exact tempo (trap beats at 130, 140, 150 come in exact). A first take
  is its own undo step: ↶ clears the take and keeps the tempo, ↷ brings the take back.
- **Ask's guidance** reads to its last word at every width (it stopped mid-sentence at two lines). Found by the full run:
  once it wrapped whole, the 1440x900 panel scrolled by a line (`n6Fits`). Two rc.15 rules for Aura's note in that card
  had never applied (a more specific rule won: 12 px side padding and a 12 px foot; its links held at 40 px by a line
  height). With them applied the note lines up with the rest of the card and the panel fits with the longest guidance
  and note Aura writes (`cl5PanelFitsLongest`, 0.9 px to spare at 1440x900). Not covered: the note that lists the
  sections a voice competes in can run to a fourth line with six or more sections named, and the panel then scrolls by
  that line rather than cutting it.
- **Song tools:** Architect, Transitions and Finish have room (8 px gaps, whole labels); One-step undo reads at 4.5:1
  when it is off.
- **Clip labels:** a narrow clip shows a readable short name (Ver, Cho), never "V…"; every clip carries its full name.
- **The bass has a note editor:** the piano roll on the bass part of the section (edited in place, one undo step per
  edit, heard live and in the export). The roll follows the clip you pick; the clip bar's Edit notes opens a bass clip
  (it still said there was no bass editor).
- **Export formats:** Finish and Export as… open a format panel: WAV 16, 24 or 32-bit float at 44.1 or 48 kHz, AAC
  (.m4a, 256 kbps) and MP3 (320 kbps). The one-tap Export keeps the last choice; its default is unchanged (16-bit 44.1
  kHz). Every lossy file starts and ends where the song does, to the sample, in Chromium, WebKit, Apple's decoder and
  ffmpeg (AAC by the browser's own encoder with Apple's gapless note; MP3 by lamejs 1.2.1 with LAME's Info frame). AAC in
  WebKit was ~80 kbps for "256" until its encoder was set to constant rate. A format the browser cannot encode is shown
  off with the reason. Save everything is unchanged (project, master, stems at bar 1, vocals as 32-bit float).
- **MP3 encoder:** lamejs 1.2.1, the npm file unchanged, in `vendor/` with the licence texts the package ships and a
  notice (the package declares LGPL-3.0; the text it ships is the GNU Library GPL v2, so the GNU LGPL-3.0 and GPL-3.0
  texts are there too, from gnu.org, on Philip's word of 2026-11-06). It loads with the page (4 to 9 ms
  here; 530 KB on a first visit), because a request after load is what Aura's network rule forbids. Choosing MP3 credits
  LAME. The encoder gives the page a turn every 30 ms, so a long song's MP3 export stalls no more than its WAV export.
- **Phone:** Ask Aura is a button in the bottom bar (it floated over every panel's right edge); the Mix tab opens the
  mixer, and a clip's Edit notes brings its editor up; the beat grid shows all 16 steps of the bar (17 px cells at 390,
  15.6 at 360, short drum tags: Ki, Sn, Cl, HH, OH, Sh).
- **Microphone:** stays raw (no echo cancellation, noise suppression or auto gain), now held by a check.
- **The whole loop, walked and measured on the file** (`clWalk`, 1440 and 390, both engines): a beat named with its
  tempo, Lead, punch-in, Double, a vocal file, a clip moved, EQ and a send on the Lead, Export as… 24-bit 48 kHz: every
  part where it was put, the processing in the file, 40.000 s, peak 0.985, zero console errors.
- **Not established:** a real sung vocal into a real microphone; mic timing on a real iPhone's Safari (a real-device pass
  before vocals are called done); listening.

## 13.9.0-rc.15 — the core path: sing over your own beat, record anywhere, export it whole

Philip, 2026-11-05: "Finish the core path so I can open the live URL today and make a real track without missing
pieces." Plan: `docs/superpowers/plans/2026-11-05-core-path-rc15.md`. Found by walking the live rc.14 the way he works
(a beat from FL Studio, then vocals) and measuring the exported WAV.

- **Sing over my beat** (the Welcome, the project menu, the phone's ⋯, and the import card): a new song built on your own
  file, in the track as it is (its own speed and pitch), with Aura's own parts empty, so what plays and what exports is
  your beat and your voice. An import used to arrive muted as a reference, layered under the open project's parts. The
  project it replaces goes to Recent projects first when it holds takes.
- **The beat's tempo, for the grid:** what Aura heard, its double (or half), or the number you type from FL Studio. The
  beat itself never changes speed.
- **The whole beat is on screen:** the ruler, the lanes and the playhead reach the end of the beat and of the latest take
  (past 8 bars and past 32); a take is drawn at its true length. Aura's own parts no longer loop live past the end of the
  song where the export has them stop.
- **Where Play and Record start:** click (or tap) the ruler. ■ goes back there; ■ again, stopped, goes back to bar 1.
- **▶ plays your recorded vocals.** It played the backing only; the takes were heard in the export and the Vocals room.
- **While recording you hear your other vocal tracks** (sing the Double against the Lead); the track being recorded over
  stays silent from the start point.
- **Punch-in:** recording onto a track that already has a take replaces only the stretch you sing over and keeps the
  rest; ↶ puts the track back, ↷ redoes it, while the punch-in is the last thing you did (a first take on another
  track, or any edit, hands ↶ back to the project). Both punch points are crossfaded (10 ms, as a DAW does), so a voice
  sounding through a join is not cut mid-wave. Recording again used to replace the whole take.
- **Import a vocal…** (project menu, ⋯): a vocal sung elsewhere goes onto the armed track at the start point, by the
  same rule.
- **After a reload:** the beat is never stored (imported audio never is), so the beat lane names the file the song was
  built on and takes it back into the same song: the takes, the song and the history stay.
- **A loud beat with a voice over it keeps its level:** with your beat in the file as it is, the export's safety now
  limits only the moments past full scale. It scaled the whole file before, so an FL beat mastered near 0 dBFS came out
  about 5 dB quieter end to end. Projects without such a beat export exactly as before.
- Checks, each red first: `cp1MyBeatIsTheSong`, `cp2MyBeatWays@1440`/`@390`, `cp3MyBeatTempo`, `cp4WholeBeat`,
  `cp5StartPoint`, `cp6PlayHearsTakes`, `cp7HearWhileRecording`, `cp8PunchIn`, `cp9ImportTake@1440`/`@390`,
  `cp10BeatBack@1440`/`@390`, `cp11LoudBeatNoClip`, `cp12UndoAfterOtherTake` (↶ pressed on the Double after its first
  take undid the Lead's punch-in), `cp13PunchNoClick` (the joins were butt splices: 3 to 8 times the voice's own
  sample-to-sample step where a voice sounded through them; now 1.1), and `cpWalk@1440`/`@390` (the whole loop, measured
  on the file, zero console errors; red on rc.14's live bytes). 37 mutants killed. Recording checks use a microphone
  made in the page, so the real record path (●, MediaRecorder, Stop, decode) runs in both engines.
- Found by the full run: `cpWalk@390` failed once in both engines on "↷ brings the file back to 1e-6". Root cause,
  measured: WebKit renders the very same project two ways (a take that plays to its buffer's end stops one render
  quantum apart, 4e-4 on that fingerprint; Chromium renders it identically). ↷ itself restores the clips exactly. The
  walk now judges ↷ on the clips (exactly) and on the file (within 1% of what ↶ moved), and reports what it measured.
- Retargeted: `e14MonoTakes` measured the track's whole buffer, which under punch-in holds every recording on the track;
  it measures the newest take's own stretch (the same -16.5 dB rule; it still passes on rc.14's live bytes, and a
  one-side downmix fails it).
- Known limit: a punch-in keeps the track's earlier audio (so ↶ can bring it back), so full-length retakes grow the
  stored take. Measured in WebKit: six 3-minute retakes on one track, 18 minutes stored, 333 MB of site storage, each
  save 1.1 s to 3.8 s, no frame over 90 ms, the export and a reload correct. Short punch-ins barely add to it.
- Not a defect, found in the audit: WebKit's High EQ "barely moving the export" was the unpublished S17 sweep measuring a
  4 kHz shelf on Bass; the control moves the export identically in both engines.

## 13.9.0-rc.14 — the phone is the dashboard (north star S16)

- **On a phone (480 px and narrower) the screen is the same dashboard as the desktop, one panel at a time:** four tabs at
  the bottom, Sounds, Arrange, Mix and Aura. Arrange scrolls sideways with the track names staying put; Mix is the dock
  (its editor tabs scroll on one line, Mix check and Sources below them, the selected channel's controls wrapping); Aura
  is the right panel. The classic rooms and their bar are gone there.
- **Play, Record and Export sit in a bar fixed at the bottom**, above the tabs, on every panel (the same buttons, moved).
- From 481 to 767 px the classic phone screen stays as it was.
- The Sounds and Aura tabs show the dashboard's own panels (search, feelings, presets and the foot; the section, track,
  guidance and Song tools cards), without the classic sheets' handle, close or fold. Loading a song brings the Mix tab
  forward, where its card is. The tour points at the tabs; Ask Aura floats above the bottom bar; the Sounds tab is
  marked while a vocal take is not in a downloaded file (the notice is in Sounds, as on a desktop).
- QA, found by the full Chromium run and retargeted for the phone dashboard: `e9HeaderSame@375` (Play and Record moved
  on purpose), `e12NoticeWhere@studio375`/`@guided375` (the Sounds tab, as the dashboard places it), `n14PhoneSeen`
  (now at 600 px, where the classic Guided screen still is), `n15OneFirstAction@390` (on the phone dashboard Play stays
  the one primary), and the beat-grid and piano-roll helpers (on the phone the editors are in the Mix tab).
- Checks: `n16Tabs@390`/`@360`, `n16StickyTracks@390`, `n16TransportFixed@390`, `n16NoOverflow@390`/`@360`, each red
  first; seven mutants killed (one replaced: it removed a rule that another already covered).

## 13.9.0-rc.13 — ease of use (north star S15)

- **A first visit has one thing to press: ▶ Play.** On the demo, before anything has played, Play is the only control
  in the accent colour and says Play; Export, Apply and Ask Aura step back to the outlined style until the first Play,
  then everything looks as before. Returning visitors never see this.
- **Readouts stay quiet until Play.** The Master's File line was measured as soon as a song loaded, so a first visit
  showed loudness numbers before anything had played; now nothing is measured or shown until there has been a Play (the
  meters were already at rest, S13).
- **A plain-words tooltip on every control** in Studio (210 at 1440 px), jargon explained: LUFS, dBTP, EQ, Pan, Mute,
  Solo, sends, Snap, BPM, Intensity, Warmth, Movement, Space, Preserve.
- **Drag a featured sound onto its instrument's lane** (Keys, Bass or Melody) to give that track the sound, one undo step,
  as a press on the card does. Dropped on another lane it changes nothing and says where that sound goes.
- **Fixed:** after Undo or Redo the section card's sliders (Intensity, Warmth, Movement, Space) kept showing the undone
  values until the section was picked again, while the song had gone back; a nudge then started from the wrong value.
- Checks: `n15OneFirstAction@1440`/`@1280`/`@390`, `n15QuietUntilPlaying`, `n15Tooltips`, `n15DropPreset`,
  `n15SliderOneStep` (it found the stale sliders), `n15ApplyInExport` (a guard: Apply already reached the export).
  Eleven mutants killed.
- QA, after this release's first gate: `n15ApplyInExport` failed in WebKit only, on its own bound. It required the file
  after Undo within 1e-6, but WebKit's renders of an unchanged song differ by about 3e-6, while Undo was exact (the
  saved state byte-identical). It now proves the restore by the identical saved state and measures the engine's noise in
  the same run (file after Undo within ten times it, Apply's change over fifty times it). An Undo that does not restore
  and a dead Apply both still fail it.

## 13.9.0-rc.12 — Guided is the same screen (north star S14, D3)

- **On a desktop, Guided is the Studio screen** with the dock collapsed to its tab row. Sounds, the sections, Energy, the
  Shape card and Aura's guidance stay live; the lanes, the dock and the selected-track card are dimmed and cannot be
  pressed or tabbed to. The 1 to 6 step rail, its rooms and the Vibes and Customize drawers over the beat grid are gone
  there. Switching Guided and Studio keeps the song and the selected section, and the choice is kept.
- **Phones keep the Guided screen they had** until the phone stage (S16).
- **Check my mix's Show opens Studio** when you are in Guided (the control it points at lives in the mixer, which Guided
  keeps collapsed), and says so.
- Checks: `n14GuidedSameScreen@1440`/`@1280` (red first), `n14GuidedInactive`, `n14ToggleSet`/`n14ToggleKept`,
  `n14PhoneSet`/`n14PhoneSeen` (guards written after the code); seven mutants killed.
- QA, retargeted for D3: `claimsA` C2 (it asserted the old Guided: the step rail and rooms, the dashboard hidden) and
  `e12NoticeWhere@guided1280` (the take notice is where Studio puts it at 1280: Guided is that screen now, under
  Philip's 2026-09-26 placement rule). `e6Guided` passes again through the Show fix; each proven by a mutant.

## 13.9.0-rc.11 — meters at rest when nothing plays (north star S13)

- **The meters stop painting when nothing sounds.** They used to repaint every meter about 40 times a second (WebKit;
  about 70 in Chromium) with nothing playing. Now, once every meter has fallen to empty after Stop, they paint nothing
  until sound comes back, and wake on the first sound above their floor (play, record, an audition or a preview alike).
- **Found and fixed on the way:** hiding and showing the page started another 10-a-second meter timer each time, never
  cleared, so a page that had been in the background a few times painted its meters more and more often.
- Check my mix's findings still close when you leave the Mixer (that used to ride on the meters' loop; it now runs when
  the editor or the screen changes).
- Checks: `n13IdleNoPaint` (red first in both engines), `n13PlayingPaints` and `n13OneLoop` (guards written after the
  code, `n13OneLoop` red on the rc.10 tree); five mutants killed, one of them by `e6PanelFollows`.

## 13.9.0-rc.10 — the dock and the mixer (north star S12)

- **The dock's row** holds the editor tabs (Mixer, Beat grid, Piano roll, Lyrics, Vocal coach, Perform) and, at its right
  end, **Mix check** (Check my mix, with the mixer brought forward so its findings can point at the strips) and **Sources**
  (the Rights & Sources card, which Studio could not reach before, now opens in the dock).
- **Every strip the same width**, the Master's too, filling the dock. Each shows its track's icon in the lane's colour,
  its whole name, its level in dB above the meter, the meter and the fader, a **pan knob** with L and R, and M and S. The
  knob is the channel's Pan (the same value as the Pan control below it): drag up and down, the wheel or the arrow keys;
  double-click centres it. The Drums knob turns Kick, Snare and Hats together, keeping their spread.
- **The meters are LED columns**, L and R side by side, green at the floor, amber near the top (the same live meters as
  before: nothing of them reaches the export).
- **The selected track's strip is lit** (a violet border and a glow); picking a lane lights its strip, picking a strip
  picks its lane. The Master strip no longer looks selected.
- The Master's loudness readouts (S, I, TP, the file) sit in their own column beside it, with Mix effects and Reset
  mixer under them; the mixer's head row is gone in Studio, as in the picture.
- Checks: `n12Tabs`, `n12StripParts`, `n12EqualWidth@1440`/`@1920`, `n12SelectedStrip`, `n12StereoMeters`. Fourteen
  mutants killed. `n12EqualWidth` was written after the layout it checks (a guard, red on the rc.9 tree and proven by a
  mutant); the stereo half of `n12StereoMeters` guards behaviour that was already there.
- With Drums or the voices open the strips share the row with no sideways scroll, as E required (`e4Fits`): each
  narrower, its name without the icon and a size smaller; every name stays whole.
- QA, retargeted: `e3Select` takes a lit border and glow (this release's style) as well as an outline for the selected
  Drums group; a strip with neither still fails it.
- Each strip's icon follows its name in the markup and shows first (a reader takes the name's first child, and
  `n5OneNamePerTrack` read the icon as an empty name). Mix effects and Reset mixer head the readouts' column: below
  1400 px Ask Aura floats over the dock's bottom-right corner, where Reset mixer had been. The fader zone is 88 px (96)
  so the lanes keep their room (E15).
- QA, extended: `e5Units` reads the new Drums knob as the three drums' middle pan (it read every Drums control as the
  fader).
- The knob's L and R are 11 px (they were 9.5), and an open group's names 11 px (10), held whole by tighter spacing:
  the type floor `n5Type` holds.

## 13.9.0-rc.9 — energy and sections (north star S11)

- **The energy lane** has its name and legend (Target, Measured) in the track-name column, a 0 / 50 / 100 scale at the
  plot's edge, the Target curve filled beneath, and Measured drawn dotted. Musical intensity is a chip in the plot's corner.
- **One point per section on the Target curve**, at the section's middle. Dragging it up or down (or Arrow up and down
  when it has focus) sets that section's Intensity exactly as the Shape panel's slider does; one undo step a drag.
- **Section blocks move and resize:** drag a block along the song to move its bars onto empty bars; drag its right edge to
  lengthen or shorten it. Both go through the arrangement's own move and resize, so energy follows; one undo step a
  gesture. A click without a drag still selects the section.
- **Each section block wears its slot's colour** (six slots); the selected one glows.
- Checks: `n11Scale@1440`/`@1920`, `n11DragPoint`, `n11SectionDrag`, `n11SectionResize`, `n11SectionLook`. Eleven
  mutants killed. `n11SectionResize`, and the part of `n11SectionDrag` that stops the click after a drag from undoing the
  move's selection, were written after the code, as guards, each proven by a mutant rather than a red-green step.
- QA, retargeted: `claimsB` C8 reads the energy lane's whole legend (Target and Measured are two entries now, as in
  the picture; it read only the first). A legend without Measured still fails it.
- The energy scale's numbers are 11 px (they were 10.5, under the type floor `n5Type` holds).

## 13.9.0-rc.8 — lanes and clips (north star S10)

- **Lane heads** show the lane's colour, its instrument icon, the name, M and S. The vocal lanes have a record-arm: it
  makes that track the one Record records into. Melody's lock is Preserve's Melody (the same switch as the panel's); the
  voice shows the badge (Aura never changes it).
- **The Voice group:** Lead, Double and Harmony fold into one Voice row (as in the picture) and back; the fold is kept on
  this device. Folded, the row shows every track's takes, and its M and S act on all three.
- **Clips show what they play:** MIDI clips draw their notes (every drum hit, chord step, melody and bass note, bar by
  bar), audio clips their waveform, read from the take's or the import's own samples.
- **The selected clip glows** in its own colour.
- **Ctrl-drag (⌘ on a Mac) copies a clip** onto empty bars; the original stays; one undo step.
- The track names have a wider column (184 px), so none is cut.
- Checks: `n10LaneHead`, `n10VoiceGroupSet`/`Kept`, `n10NotePreview` (counted from the saved patterns), `n10Waveform`,
  `n10SelectedGlow`, `n10CtrlDragCopy`, one at a time, each red first; ten mutants killed.
- A vocal lane that is not armed shows a grey ● (a faint red read 2.2:1, under `n4Contrast`'s 4.5:1); armed, it is red.
- Clip names are 11 px (they were 9.5, under the type floor `n5Type` holds).

## 13.9.0-rc.7 — the arrangement's ruler and view (north star S9)

- **The arrangement's head:** "Arrangement", Snap, zoom (− slider +) and Fit, as in the picture, at every Studio width.
- **A bar ruler** above the sections: a tick each bar, numbers spaced so they never crowd (every bar on a short song,
  every other bar on a 32-bar song at 1440 px), each exactly over its bar line.
- **Zoom:** up to 8×; the ruler, sections, energy and track lanes widen together and stay lined up, the track names stay
  where they are as the song scrolls sideways, and Fit shows the whole song again. While playing zoomed in, the view
  turns a page so the playhead stays on screen.
- **Snap** (Bar, Beat, Step, Off) sets how far a vocal take moves when dragged: by whole bars, beats or sixteenths, so its
  own timing against the beat is kept; Off moves it freely. Kept on this device. Trims and Split are not snapped.
- **Track rows are 36 px** (they were 44 to 46), so more of the song's tracks fit.
- Checks: `n9RowHeight`, `n9Ruler` (8 and 32 bars), `n9ZoomFit`, `n9PlayheadFollows`, `n9SnapSet`/`n9SnapKept`, one at a
  time, each red first; nine mutants killed.
- QA, retargeted: `claimsB` C7 (the shared playhead covers the lanes) now measures to the last lane's bottom. The lanes
  box takes its own height since this release and so includes 12 px of bottom padding below every lane; before, the box
  was shorter than its lanes and any playhead reached past it. A mutant that stops the playhead short still fails C7.
- **The lanes keep their room (E15):** the head, the ruler, the sections and Energy take 32 px less than this stage first
  gave them (the ruler 18 px, the section blocks 30 px, tighter margins); at 1440 px the lanes show 290 px (280 required).
- QA, retargeted: `e15Height` asks for its minimum or the lanes' whole height when that is less (36 px rows make all
  nine lanes 356 px, so at 1512 px every lane is on screen and 360 px cannot be reached). A dock that takes the lanes'
  room still fails it.
- The ruler's numbers are 11 px (they were 10, under the type floor `n5Type` holds).
- QA: Snap joins the dead-control sweep's behaviour-only list (its job is the next drag; `n9Snap` holds it).

## 13.9.0-rc.6 — the Sounds panel (north star S8)

- **Featured presets you can hear without changing anything.** ▶ on a card plays its sound for about two seconds, in
  your key; it used to apply the preset and start the whole song. A press on the card applies the sound, as one undo
  step (Deep pulse and Air texture could not be undone before).
- **Each card shows its sound:** a thumbnail drawn on your device (nothing is downloaded) and the shape of that same
  two-second phrase: where each note sounds and how it fades.
- **Grounded, Radiant and Dreamlike** sit on one row in their own colours. With none pressed you see Warm keys, Deep
  pulse and Air texture; a feeling features three of its own (nine presets in all, each one of Aura's own sounds); press
  it again for the first three.
- **Search finds presets** by name or tags (and still filters the vibe tiles), and says when nothing matches. The icon
  beside "Sounds" shows everything again; it is greyed out when nothing is filtered.
- **Project intention** is a card: what the record is for, and what Aura keeps (your voice always, the melody while
  Preserve's Melody is on). The pencil edits it; Enter keeps it (one undo step), Escape leaves it.
- **From 1120 to 1399 px Sounds is a slim rail**, so the arrangement gets about 150 px more. Its search icon opens the
  whole panel over the arrangement; Import audio and Record sound are on the rail too. From 1400 px the chevron beside
  "Sounds" folds it to the rail and back, and remembers.
- **Local project** sits at the foot of the column; the column scrolls as one, so in a short window nothing is cut off
  (on a 1024x768 drawer the foot used to fall off the screen). An unsaved take marks the rail's search icon where the
  panel is a closed drawer.
- Checks: `n8PreviewPlays`, `n8CardApplies`, `n8Cards`, `n8Chips`, `n8Search`, `n8Intention`, `n8IconRail`,
  `n8CollapseSet`/`n8CollapseKept`, `n8Foot`, `n8Spacing`, written one at a time, each red first or killed by a mutant
  (fifteen in all). `e12NoticeWhere@studio1280` now checks the drawer placement, as Philip's 2026-09-26 rule gives it.
- QA: rc.5's share-link name check (`n7NameLink`) could not run on the live site: its addresses began with `/rc/`, which
  on the live build left `/aura-studio/` for GitHub's 404 page. They are relative to the page now (the app was not at
  fault; the check never reached it live). Its mutant is still killed.

## 13.9.0-rc.5 — the top bar (north star S7)

- **One row, as in the picture, from 1120 px:** the emblem and AURA STUDIO, the project's name with ⌄, Saved on this
  device; undo and redo; ■ ▶ ● in one box; "92 BPM ⌄ | E minor ⌄ | 4/4"; the position as bar.beat; Loop; Guided |
  Studio; **Export**, the one filled button. 56 px tall (it was 72), so the arrangement gets 16 px more.
- **■ Stop** stops what is playing (a take too) and puts the position back at the start.
- **The tempo button** opens Tempo, Swing, Vol and the metronome (right-click it for its settings). **The key button**
  opens the key and the mode, the same ones Song settings holds. A tempo or key change undoes in one step.
- **One Loop:** on loops this section, off plays the whole song.
- **Export** makes the WAV in one click and shows its progress.
- **Click the name to rename it** (Enter keeps it, Escape leaves it); it comes back after a reload. The ⌄ beside it
  opens the Project menu, which now also holds Recent Projects, Help & shortcuts, Export MIDI and Copy link.
- Narrower windows give up the wordmark first, then the save line. Below 1120 px the bar is as it was.
- Export's violet is deep enough for its white text (5.7:1; 4.2:1 is under the 4.5 floor), the name shows a focus ring
  when reached by Tab, and the bar's smallest text is 11 px.
- **Perform's Section ▶ and ◀ Section with Loop on** move the loop to the next or previous section (they did nothing
  there), or say there is none.
- **Rebuild with Aura's melody ideas work again.** Since 13.9.0-rc.3, ▶ Audition and Apply melody ideas said "Every
  note is dropped" and did nothing: Preserve's new yes-or-no check had the same name as the ideas' own note list and
  replaced it. Correction to 13.9.0-rc.3, which called the core path complete with this broken. A check now fails on
  any two functions of the same name (`n6NoDuplicateFunctions`); `n6MelodyIdeasApply` imports a song with a clear line,
  auditions and applies its ideas (one undo step).
- Checks: the `n7*` set (row and order at 1920, 1512, 1440 and 1280; Stop; tempo; key; 4/4 and position; Loop; Export;
  the name, its reload and a share link; Perform with Loop), each red on 13.9.0-rc.4 or killed by a mutant. Header checks
  that held the old bar now hold this one (see the S7 plan); below 1120 px they still match 9a9f19d.

## 13.9.0-rc.4 — your song, as it is

- **An imported song kept as the track comes out exactly as it went in.** It plays at its own speed (it used to be
  sped up or slowed down like tape to the project's tempo, which also moved its pitch: 10 % slower and about 1.8
  semitones lower when the project sat at 90 BPM and the song at 100) and goes straight to the output at its Level:
  none of Aura's master processing (compressor, treble boost, limiter), high-pass, EQ, pan or effects. Measured on a
  stereo test master: correlation 1.0, level 0.00 dB, cancels against the original by 90 dB or more in both engines.
- **Include it in my track sets the project's tempo to the song's** (the nearest whole BPM), so Aura's parts line up.
  If you move the tempo afterwards your song keeps its own speed and Aura's parts follow the new tempo.
- **Your own Level, Pan and EQ moves on your song still apply**; Aura adds nothing on its own (no reverb or delay
  sends, no master processing). A stereo song is no longer 3 dB hot in the channel. Its live level is set when it
  starts playing, for the song loaded then, mono or stereo.
- **The Remix plan keeps your bass** unless you tick "Cut the sample below 140 Hz" (it was ticked by default).
- A section chosen to loop under the beat keeps the old behaviour (matched to the tempo, through its channel).
- Correction to 13.9.0-rc.3: its export checks held the length of an imported song, not its sound; the 30 s song came
  out 33.33 s because it was slowed down.
- Checks: `n6ImportAsItIs`, `n6RemixKeepsBass`, each red on 13.9.0-rc.3 and with a mutant; `e2AsIsFollowsSong`
  (a stereo song after a mono level) red on this release's build before that, where `e2Sine`, `e2Square`, `e2Scale`
  and `e2Hold` also read a mono song 3 dB low. `e2ExportGraph` sets aside
  exactly the kept song's route (Philip's ruling) and must otherwise match f304607 line for line; a change elsewhere
  and an extra node in that route both still fail it.

## 13.9.0-rc.3 — the core path

- **Your song at the desk:** after Import audio in Studio, the editor opens **Your song** with the song's card (play,
  Include it in my track) and Rebuild with Aura (tempo, Apply the key and chords, the beat). Before, both lived in
  Guided's song room, which Studio hides, so an import left nothing on screen to match Aura to the song. A Your song
  tab is there while a song is imported.
- **Preserve is real:** with Melody on (the default), Architect's room for vocals and the Transitions leave the melody
  alone; off, they change it as before. Voice is a badge: no Aura change reaches the voice.
- **Start with a vibe** gives the vibe tiles the whole Sounds column (they had a strip as short as 36 px at 1280x800);
  the column's close or Escape brings Sounds back.
- **Clear melody** on a section with no melody says so instead of doing nothing; so do Perform's **Next version** with
  one version (Add as variation makes another) and its **Pads** with no sound made (Make a sound fills them).
- **Project-file schema** restored into `docs/` and brought up to schema 5.
- Checks: every visible Studio control pressed once and none does nothing (`n6NoDeadControls`, 144 controls); the
  core path walked at the desk (`n6DeskCorePath`) and on the phone (`n6PhoneCorePath`); exports keep a take past the
  last bar and an imported song longer than the arrangement whole (`n6ExportTakeWhole`, `n6ExportImportWhole`).

## 13.9.0-rc.2 — the right panel (north-star S6)

- **Four cards, all on screen** at 1440×900, 1512×982 and 1920×1113 with nothing scrolling: the section, the
  selected track, Aura guidance and Song tools. The panel column is wider from 1400 px and each slider is one line
  with its value. From 1400 to 1499 px the Sounds column is 30 px narrower, so the mixer keeps its room.
- **Section card:** the section's name and bars with previous and next; Intensity, Warmth, Movement and Space; the
  Preserve chips for Voice and Melody.
- **Warmth is per section** (Philip's ruling): from a section's first bar, the chords' treble and low end lean warmer
  or brighter than the mixer sets them. A section left at the song's Warmth schedules nothing, so existing projects
  sound exactly as before, and a file from before opens with its Warmth in every section. A file that gives a section
  its own Warmth is schema 5: an older build refuses it instead of playing it wrongly.
- **Selected track card:** a Sound menu first (Warm keys: Soft Rhodes, E-Piano, Pad, Nylon; Melody and Bass offer
  theirs), then High EQ, Reverb send and Delay send in dB. The chord sound moved here from Warmth.
- **Aura guidance:** Preview, Apply, Apply to all (every section you have shaped, in one undo step; it replaces "Apply
  to whole song") and One-step undo. Ask Aura sits in this card from 1400 px.
- **Song tools:** Architect, Transitions, Finish, and Settings, which opens the song-wide settings that used to sit
  under the panel (key, chord mood, sounds, levels, Reverb, the beat).
- **Removed** (Philip's stage-3 ruling): Room, Echo and "Apply to whole song". Their saved values still open and save.
- **Fixed:** picking a section spent an undo step a few seconds later, so Cmd+Z walked back through sections instead
  of undoing the last edit.
- Known: the Preserve chips hold Voice and Melody, but no Aura change reaches those tracks in this release, so turning
  one off changes nothing yet. The phone shows no right panel until S16.
- Checks: `c2WholeSong` and claims row C12 retired with the controls they drove; claims row C10 holds the locks'
  guarantee; the S6 checks run where the panel exists (1920, 1512, 1440 as a column, 1280 as a drawer).

## 13.9.0-rc.1 — the spec's palette, type and names (north-star S5; the layout phase begins)

- **Palette and frames:** the page runs #120d1a to #1a1324; the top bar, Sounds, the workspace and the right panel sit
  on #1e1729 with a 1 px #2e2440 border and 10 px corners.
- **Type:** the system font everywhere (no condensed Arial Narrow); title case instead of capitals, except the Aura
  Studio wordmark and the section line; nothing smaller than 11 px.
- **One name per track:** the mixer says Warm keys, Atmosphere and Lead, as the lanes do (it said Chords, Sample and
  Vocals). Saved projects and the export are unchanged.
- Checks: the mixer claim finds the chords channel's strip by its id, not its name; the header is no longer held box
  for box against rc.10 (S5 and S7 change it by design) but to the same controls, its height within 2 px, and nothing
  clipped or off screen, at every width. The export-graph check no longer loses track of an audio parameter when
  WebKit garbage-collects it mid-render (about 1 WebKit run in 30 failed; under added garbage f304607 failed it too;
  the export itself was not at fault), and a new check holds that through a forced collection. The version claim
  accepts any version from 13.8.0-rc.1 up (it accepted only 13.8.0-rc.N, so this release failed it on the live site
  and was withdrawn, then republished unchanged once the claim was fixed).

## 13.8.0-rc.20 — accessibility (north-star S4, part one)

- **Every control has a name** for screen readers: the nine right-panel sliders had none.
- **Keyboard focus is always drawn:** text boxes, links and folding headings had no focus ring.
- **Text contrast:** white text on the Play, pattern, Apply and phone "Play backing" buttons now meets 4.5:1 (the
  lightest part of their violet was too light).
- Not yet: the 32 px minimum size for desktop controls, waiting for Philip's choice of when (now, or region by region
  as each is redesigned).

## 13.8.0-rc.19 — the piano roll fills its panel; the header Key is right (north-star S3)

- **The piano roll fills its panel at every width**, with no empty space either side (it was 640 px wide and centred:
  212 px of empty space each side at 1920). On a phone it still scrolls sideways inside its own frame.
- **The Studio header's Key always shows the project's key** (it showed "C major" until playback, whatever the key).
  Every key change now goes through one place, a restored project included, and a check fails if anything bypasses it.
- Guards added: no sideways page scroll in any view at 1920, 1440, 1280, 1024, 768 or 390; Ask Aura covers no control
  below 1400 (above 1400 it is moved in a later release).

## 13.8.0-rc.18 — undo (north-star S2)

- **Undo starts empty on every load.** A fresh project used to start with two undo steps of Aura's own set-up, so
  the first Undo undid the starting groove.
- **Ctrl/Cmd+Y redoes**, next to Ctrl/Cmd+Shift+Z.
- **The Undo and Redo buttons are disabled when there is nothing to undo or redo** (the top bar and the Perform card).
- Known, not changed here: the Studio header's Key is stale until playback (fixed in rc.19); the project name is not
  autosaved (S7).

## 13.8.0-rc.17 — first run and dialogs (north-star S1)

- **A first visit opens no dialog.** The demo song loads in Studio and a four-step tour (Sounds, your song, the
  mixer, Aura's ideas) points at each part. The tour never covers the top bar; Esc, the X or Done end it for good.
- **Returning visitors open their last project**, as before, with no dialog and no tour.
- **The Welcome moved to the menus:** "Start something new…" in the Project menu, and in the ⋯ sheet on a phone.
- **The Welcome and the Create sheet** close with Esc wherever focus is, and with a click on the backdrop; the Create
  sheet has an X, keeps Tab inside it, and gives focus back to the button that opened it.
- **Fixed:** a page that loaded straight into Studio drew an empty arrangement, and picking a vibe in Studio left the
  lanes showing the old vibe (the arrangement was not redrawn after a vibe).
- Known, not changed here: a reloaded project shows "Untitled" because the project name is not autosaved (S7).
- Known, not changed here: in Studio the header's Key shows the key from before the project loaded (e.g. "C major" for
  a D# minor song) until playback starts; present in rc.16 too. Proposed for the next release (S2).
