# Local engine: security boundary

**Rewritten 2026-12-23 for Sample Desk, against `aura-engine/server.py`, `worker.py` and `backends/scnet.py` as they stand on that
branch.** First audited 2026-07-30 at `13.2.0-rc.1`, when nothing in Aura called the engine yet.

`aura-engine/` is an **optional, removable** helper that splits a song into its parts on this Mac. It is not installed, not started and
not contacted by default, and it is never a login item: Philip starts it by double-clicking `Start Sample Desk.command` and stops it by
closing that window. Delete the folder and Aura works as before, with its approximate split.

A program that answers web requests is the one part of this project that could become a way in, so this page says exactly what it does,
and which test fails if it stops being true. Tests: `~/.local/share/aura-engine/venv/bin/python qa/desk/engine_test.py`.

---

## What it is, and what it is not

| | |
|---|---|
| Ships model weights | **No.** None. See `aura-engine/MODEL-LICENSES.md` |
| Downloads anything | **No.** The engine fetches nothing. The two model files were put there with Philip's yes, from their authors |
| Sends anything to the internet | **No.** The one request it makes is to its own address on this Mac, to see whether Aura is already running |
| Needs an account, a key or a login item | **No** |
| Reachable from another device | **No**, see control 1 |
| Required for Aura | **No** |
| Approved for cloud use | **No.** Cloud processing is not approved |

---

## The controls, and the test that holds each one

**1. This Mac only.** It listens on `127.0.0.1`, never `0.0.0.0` and never the network's address. *Test:* a request to the Mac's own network
address is refused (`test_no_other_device_can_reach_it`).

**2. Only a page from this Mac is answered.** Every request's `Host` must be `127.0.0.1` or `localhost`, which stops a web page that points
its own name at this Mac, and an `Origin`, when there is one, must be this Mac too. A page on the internet, Aura's public page included,
cannot drive it. *Test:* `test_only_a_page_from_this_mac_is_answered`.

**3. It hands out Aura and nothing else.** Since 2026-12-23 it also serves Aura's own page, because a browser lets a page talk to a program
on this Mac only when the page came from this Mac. The files are a fixed list in the code (`APP_FILES`). A request is looked up in that
list and never made into a path. *Test:* `test_nothing_but_aura_can_be_read`.

**4. Part names are a closed list.** `STEM_NAMES` in the code. A splitter's answer counts only when its name is on the list and its file is
that name, really there, in that job's folder, and not a link to somewhere else. *Test:*
`test_a_splitter_cannot_hand_over_a_file_from_elsewhere`.

**5. Songs do not stay.** Each job has a folder of its own under the Mac's temporary folder, readable by this user only. It goes:
- as soon as Aura has the parts, and the song itself the moment the split ends;
- on Cancel, which first stops the splitter's process;
- when the page is closed, and at the latest after 3 minutes without a question about it. That clock stands still while the Mac sleeps;
- when the engine stops, by Ctrl+C or by its window being closed, also in the middle of a split
  (`test_closing_its_window_during_a_split_erases_too`);
- at the next start, if the engine crashed. It erases only folders named like its own jobs.

A song that arrives only in part, because the page went away while handing it over, is not kept or split (`test_half_a_song_is_not_taken`).

*Tests:* the class `LeavesNothing`, `test_a_job_nobody_asks_about_erases_itself`, and in a real browser the cancel, close and reload tests of
`qa/desk/browser.cjs`.

**6. The splitter runs in a process of its own** (`worker.py`), one song at a time. Cancel ends that process at once instead of asking it, and
it ends with the engine however the engine ends. With the real network and blank weights, a split stopped in the middle was gone from
the Mac 0.4 seconds after Cancel (2026-12-23). *Tests:* the class `OwnProcess`.

**7. A model file is data, never a program.** Such files can carry code that runs when they are opened. Both are opened with
`weights_only=True`, which refuses that, and each must fit its own network exactly. The SHA-256 of each is written down beside it the
first time it works (`known.json`, `known-voice.json`), and a file that differs afterwards is refused until that record is removed by hand. *Tests:*
`test_a_model_file_cannot_run_anything`, `test_the_wrong_model_file_is_named_as_that`, `test_a_model_file_that_changed_is_refused`,
`test_the_voices_own_model_file_is_opened_too`.

**8. Nothing private in its answers.** The page is told a plain sentence. A library's own words, which can carry folder names, stay in the
engine's window. The log has one line per request, with no song names. *Test:* `test_a_failure_says_so_without_showing_a_folder`.

**9. Nothing is written into Aura's folder.** *Test:* `test_auras_own_folder_is_left_as_it_was`.

**What it runs on.** Python 3.13 and PyTorch, from PyPI, in `~/.local/share/aura-engine/venv`, outside iCloud. Each package was opened and
listed before it was installed; the record, with a SHA-256 for each, is `~/.local/share/aura-engine/wheels-audit.json`. The network's code
is two files copied unchanged from its author (`backends/scnet_model/`), read before use, and one written for Aura
(`backends/melband_model/`).

---

## Residual risks, stated plainly

- **Any program on this Mac can reach the engine while it runs.** Listening on this Mac only stops the network. It does not stop other
  software here. That is why it is started by hand and not always on.
- **A splitter runs with Philip's own rights.** Aura does not fence it in. Treat a new file in `backends/` as any other program.
- **Aura keeps what he ticked.** That is the browser's storage, not the engine's: the ticked parts of the latest song stay in that browser
  until he erases them or splits another song. Aura says so beside them.
- **It has not been attacked on purpose by an outside tester.** It has been read, and tested against the list above. That is not the same.

## What the tests do not show

- The vocal remover's file went through it on 2026-12-24 (SHA-256 begins `87201f4d31afb5bc`, as its page on Hugging Face says).
  `weights_only=True` opened it, and all 684 of its weights fitted the network.
- The real model file went through it on 2026-12-23, after Philip downloaded it (SHA-256 begins `719e5abb8ed92030`). Before Aura
  opened it, it was read as plain data: one zip of 374 entries in one folder, whose only instructions name a tensor, a float store and an
  ordered dictionary. `weights_only=True` opened it, and all 42 million numbers fitted the network. A file that carries more has still
  only been seen refused in tests.
- These have passed but were never seen failing: `test_nothing_but_aura_can_be_read`, `test_only_a_page_from_this_mac_is_answered`,
  `test_no_other_device_can_reach_it`, `test_a_waiting_song_can_be_cancelled`, `test_a_job_nobody_asks_about_erases_itself`. Their controls
  were read in the code instead.
