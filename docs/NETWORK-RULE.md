# The network rule

**Aura never phones anywhere on its own.** Nothing is asked for because the page opened, because a song was loaded, or because time
passed. There are three requests it can make, each one only after the singer presses a button.

| The press | What is asked | What goes with it | In the code |
|---|---|---|---|
| **Load**, with a link to a sound file | that exact address (a Dropbox link becomes its own direct address first) | no cookies, nothing about the song he is working on | `loadSampleUrl` in `rc/app.js` |
| **Load**, with a YouTube link | YouTube's public oEmbed address, for the video's title | the video's id. No cookies and no page address (a browser always names the site that asks) | `askTitle` in `rc/sampledesk.js` |
| **Split it**, in Sample a song | the splitter on this same Mac (`127.0.0.1`), while it works and to erase the job after | the song and the names of the parts. It does not leave the Mac, and only a page opened from this Mac tries | `engine` in `rc/sampledesk.js` |

The first has been the rule since 13.7. Philip approved the second in his Sample Desk brief and the third with its plan, both on
2026-12-23.

## What never happens

- **No sound is taken from a streaming service.** A YouTube, Spotify, Apple Music or similar link only says which song is meant; Aura then
  looks for the singer's own copy. Such a link is known for what it is before anything is asked.
- **Neither the link nor YouTube's answer is stored**: not in the song, not in this browser, not in a list of recent links. If the
  singer's own file does not say who the artist is, the artist from the title fills that field on the screen, where he can see it and
  change it.
- **His music folder is only read.** Aura gets the list of names and then the one file he picks. It holds no permission to write there.
- **The splitter sends nothing on.** It listens on this Mac only, and nothing in it sends a song anywhere; see `LOCAL-ENGINE-SECURITY.md`.

## What holds it there

- `node qa/desk/network.test.cjs` reads the whole app: exactly three places that call `fetch`, in the three functions above; no other way
  to send or load; no address that is not in this table; nothing that can write into a folder.
- `node qa/desk/browser.cjs` watches the requests themselves, in a real browser: a streaming link never fetches a song, a link to a file is
  one request, and the public page looks for nothing on this Mac.
- `node qa/run.cjs` counts every request to another host in every job of the main suite and prints it.

**A fourth request needs Philip's word first**, then a line in the table, then the check.
