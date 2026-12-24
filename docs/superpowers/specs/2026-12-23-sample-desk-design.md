# Sample Desk: bring in a song, say what you want from it, take only that

Approved by Philip on 2026-12-23 ("execute", in answer to the plan and its two questions). Branch `wt/sample-desk`.
Nothing here is pushed, merged or deployed until he says SHIP.

## What it is

One button, "Sample a song", opens the desk. Five steps, top to bottom, each appearing when the one before it is done:

1. **Bring in a song.** One box: "Paste a link or drop a song".
2. **Say what you want.** Buttons and a text line. Aura repeats back what it understood in one line before anything runs.
3. **Listen.** Every part can be soloed, muted and compared with the original.
4. **Flip it.** Chop, loop, reverse, pitch, stretch, three suggested ideas, then send to the pads or into the song.
5. **Export.** Only the ticked parts, as separate files or mixed together, named his way, each source tagged.

## Decisions already made

| Question | Answer |
|---|---|
| Splitter | SCNet-large, by its author's own weights. He downloads the model file himself. Never bundled, never fetched by Aura. |
| Where splitting runs | On this Mac only, in `aura-engine/`. The engine also serves Aura, so page and engine share one address. |
| The website and the iPhone | Keep today's approximate split, and say so. A public page cannot reach a program on this Mac. |
| Scheduler and bus graph | Untouched. A finished flip is one loop on the Sample lane, which already loops a chosen section. |
| Melody | Everything except voice, drums and bass. |
| Ad-libs | Found in the vocal part by Aura's own rules, not by a model. Always labelled "Approximate". |
| New network permissions | Two: YouTube's public oEmbed address for a title, on Load only; and the engine on this Mac, after a button press only. |
| New runtime file | `rc/sampledesk.js`. No other dependency. |
| After a reload | The parts he chose stay in this browser. |

## The engine

- Python from `~/.local/share/aura-engine/venv`, model in `~/.local/share/aura-engine/models/`. Neither is ever under `~/Documents`.
- Binds `127.0.0.1` only. Default port **8798** (8788 and 8789 belong to Mnemosyne).
- Serves Aura's runtime from a **fixed list of files** in the code. A request only ever looks a name up in that list.
- Stem names stay a closed list, with `vocals` added.
- **The model runs in its own process** (`aura-engine/worker.py`). Cancel stops that process and erases the job. A model that ignores
  cancel therefore cannot keep running, and its memory goes back to the Mac as soon as a split ends.
- Messages sent to the page never contain a folder path.
- A finished job lives until Aura has its parts: the desk deletes it at once. If the page goes away it asks for the job to be erased
  as it closes; if that message is lost (Safari does lose it when a tab is closed outright), 3 minutes without a question erase it.
- Nothing is written into Aura's own folder.
- Started by hand with one double-click file. Never a login item.

### The SCNet backend

- **Since 2026-12-24 the voice has a network of its own**, Mel-Band RoFormer (`backends/melband_model/`), because SCNet left about 3% of it
  to be heard. The voice is taken out first; SCNet gets the song without it, and only when drums, bass or melody are wanted. What SCNet
  then still takes for a voice stays in the melody. Pieces of 8 seconds that share a quarter; half precision on the graphics chip.
- Network code vendored from `starrytong/SCNet` at `5d95bf9` (MIT), two files, read before use.
- Settings are the author's SCNet-large. The model file must fit them exactly, or the desk says it is the wrong file.
- The file is read as data only (`weights_only=True`), so it cannot run code. Its SHA-256 is recorded on first use; a file that
  changes afterwards is refused until the record is removed by hand.
- Works as the author's own script does: level-matched on the way in and out, pieces overlapped by half, triangular blend.
  Pieces are 11 seconds, the length this Mac was timed on.
- Uses the M1's graphics chip, and the processor when that is not there.
- The network works at 44.1 kHz. A song at another rate is brought there inside the engine and each part is taken back.
- Output has the same rate, the same number of samples and the same start as the input.

## Step 1: bring in a song

| What he pastes | What happens | What leaves the Mac |
|---|---|---|
| A direct audio link | `loadSampleUrl`, as today, but the file goes to the desk | That address |
| A Dropbox link | The same, at Dropbox's direct address. If the browser refuses, "drop the file" | Dropbox's direct address |
| A Google Drive link | "Drop the file". Google gives a browser no permission to read it | Nothing |
| A YouTube link | The title from YouTube's oEmbed address, then his music folder | The oEmbed address, with the video's id only |
| Spotify, Apple Music, SoundCloud, Tidal, Deezer, others | The name, when it is written in the link itself; otherwise he types it. Then his music folder | Nothing |

- **Music folder:** he shows it once per visit, in every browser. (Changed while building: Brave, the browser he uses, and Safari have no
  way to remember a folder. The one way that all of them have is read-only by nature.) Only names are read until he confirms a match.
  Nothing in the folder is ever written, renamed or moved, and the desk has no code that could.
- **Matches:** the best 3, for him to confirm. No match: "drop a file you have the right to use".
- **Several files** queue up and open one at a time.
- Neither the link nor YouTube's reply is stored anywhere.

## Step 2: say what you want

Buttons: Full Instrumental, Lead Vocal, All Vocals, Ad-Libs, Drums, Bass, Melody, Custom. The text line understands parts, "no" and
"without", times ("from 0:42 to 0:58", "the first 30 seconds") and loops ("loop the best 4 bars"). Local rules only.

Aura always answers in one line: "Drums and bass, without the voice, from 0:42 to 0:58." If it caught nothing it says which words work.
It does not pretend to know where a hook or a verse is; it asks for a time.

## Step 3: the parts

| Part | Made from |
|---|---|
| Drums, Bass, Melody | The model |
| All Vocals | The model |
| Full Instrumental | The original minus All Vocals, so the two add back up to the original exactly |
| Lead Vocal | All Vocals minus the kept ad-libs |
| Ad-Libs | The kept ad-lib clips, with silence between them |

Every part has the original's length and start. Solo, mute, and one Original / Parts switch. Tempo, key and bar one are shown with
their confidence and can be corrected.

**Ad-libs.** The voice is measured three ways: how far off centre it is, how loud it is next to the lead, and whether it sits in a gap
between lead phrases. A word that stands by itself is judged whole, by the level it holds and not by its peak, so one loud vowel does not make it the lead.
A stop of under 0.4 s inside a lead phrase is not a gap, and what stands off to a side has to last 0.2 s to count as a second singer.
Each find is a clip he can keep, drop or trim. This is not ADRess and not REPET (see `MODEL-LICENSES.md`).

**No engine running:** Aura's own split gives an approximate instrumental and an approximate voice. Drums, bass and melody are not
offered, and the desk says why.

## Step 4: flip it

- Source: whichever parts he leaves on. Region: bars, or the best 1, 2, 4 or 8 bars, chosen by how well the music there repeats.
- Chop by bar, beat or hit (at most 16). Reverse and pitch per chop; stretch for the whole flip. Pitch and length are independent.
- A row of slots holds the order of the chops. A slot can be a rest.
- The result is rendered at the song's tempo, in whole bars.
- **To the pads:** the chops go to "Make a sound". **Into the song:** the loop goes on the Sample lane, muted until he includes it.
  That lane holds a sample or the song's beat, not both, so Aura asks before replacing a beat.
- **Three ideas**, made from measurements of this song only. Each states its bars, chops, pitch and what it leaves out, and each leaves
  room for his voice. "Hear it" plays one. Nothing changes until he taps "Use this".

## Step 5: export

- Ticked parts only: each its own file, or mixed into one. 24-bit WAV by default; MP3 with the encoder Aura already carries.
- `Artist - Title (Part) | Vibe Vibe | BPM BPM`. Artist, title and vibe are asked for when unknown. A producer is never added.
- Several files go into one `.zip`, because Chrome changes `|` to `_` in a download's own name.
- When a time was asked for, files keep the full length by default, silent outside it, so they line up. A switch cuts to the section.
  The Full Instrumental, alone or in a mix, has the original song outside it instead, unless he switches that off (Philip, 2026-12-23).
  Listening starts at that time and stops where it ends.
- A finished loop can be saved on its own, exactly its bars long.

## Rights

Each source is **Mine**, **Licensed** or **Demo Only**. Demo Only is the default. The tag goes into Rights & Sources with the
sample, follows chops onto the pads, and is saved with the song. A Demo Only sample that can be heard blocks the rights confirmation,
and every export of the song asks first.

## Saved with the song

One new optional block holds the sample's name, tag, bars, tempo and an id. The audio is never written to the file or a share link.
On this browser the id finds the audio again after a reload, however many loops were made since; anywhere else Aura says the sample is
missing and names it. Undo and Redo bring back whatever was on the lane, the loop or a file that made room for it. A file that
uses the block needs the next schema number; a song without a sample keeps the number it has today.

## Proofs

1. A streaming link never starts an audio download.
2. "Only the instrumental" and "only the ad-libs" export only that.
3. Parts line up with the original, sample for sample.
4. Cancelling erases the job and stops the model.
5. The music folder is byte for byte unchanged.
6. Imported audio stays muted in his own export until he includes it.
7. Nothing leaves the Mac except the addresses in the table above.

All with audio made for testing. The splitter's real sound cannot be tested until he has downloaded the model file.

## Not in this version

Naming the hook or the verse, splitting the drum kit into single drums, saving audio in the song file, and splitting on the website or
the iPhone.
