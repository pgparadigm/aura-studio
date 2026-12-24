# Aura engine — model licence record

**Audited 2026-07-30.** Traced to primary sources on that date: repository `LICENSE` files, model cards,
maintainer statements, dataset terms, patent records. **Brought up to date 2026-12-23 and 2026-12-24** for Sample Desk: the SCNet and Demucs rows, the
section on the splitter Aura now drives, and two lines on patents.

**Aura ships no model weights.** This file exists so that a singer who wants Tier 2 can choose a model
with the evidence in front of them, and so a future session does not repeat the search.

---

## The rule this file applies

**Code licence ≠ weight licence ≠ training-data rights.** Three separate questions needing three
separate sources. A permissive `LICENSE` in a repository root says nothing about a `.th` or `.ckpt`
file, and a Hugging Face licence badge is a string a human typed into a YAML block — not a signed grant,
not an identification of the grantor, and no representation about training data.

Every candidate is traced against four questions:

1. Who holds the **code** licence?
2. Who **published the weights**, and did they grant anything?
3. What was it **trained on**, and do those terms carry forward?
4. Is there an explicit **redistribution** grant *and* an explicit **commercial** grant?

---

## Verdicts

| Model | Code | Weight grant | Training data | Verdict |
|---|---|---|---|---|
| **Demucs** — htdemucs, htdemucs_ft, htdemucs_6s, hdemucs_mmi | MIT (Meta) | **Explicitly excluded by the author** | MUSDB18 + 800 undisclosed songs | **Rejected** |
| **Demucs** — mdx, mdx_extra, *_q | MIT | same exclusion | MUSDB18-HQ; `mdx_extra` includes the **test set** | **Rejected** |
| **Spleeter** (Deezer) | MIT | **Explicit — JOSS paper states pre-trained models are MIT** | Deezer internal ("Bean"), not releasable | **Accepted (available), not adopted** |
| **Open-Unmix** `umxl` | MIT | **CC BY-NC-SA 4.0**, stated | — | **Rejected** — non-commercial |
| **Open-Unmix** `umx` / `umxhq` | MIT | none separate | MUSDB18(-HQ) only | **Rejected** |
| **UVR zoo** — Kim Vocal 2, MDX-Net, MDXC, VR arch | MIT (**GUI only**) | **none** | undisclosed | **Rejected** |
| **MSST zoo** — viperx, unwa, Gabox, aufr33, anvuew | MIT (harness only) | **none for any checkpoint** | undisclosed | **Rejected** |
| **Mel-Band RoFormer** (KimberleyJensen) | network rewritten for Aura, after a MIT reimplementation | HF tag `mit`, set by the author | undisclosed | **Chosen for the voice in Sample Desk, on this Mac only** (Philip, 2026-12-24). Not shipped. **Needs legal review before any commercial release**, see below |
| **BS-RoFormer** | MIT (reimplementation) | **no official weights** | — | **Prototype only** |
| **SCNet, SCNet-large** (starrytong) | MIT | **MIT, stated by the author** (issue 35, 2026-07-17) | MUSDB18-HQ | **Chosen for Sample Desk, on this Mac only** (Philip, 2026-12-23). Not shipped. The training-data question stays open, see below |
| **Bandit-v2** | Apache-2.0 | Zenodo | cinematic corpus | **Requires legal review** — cleanest rights stack found, wrong task |
| **Karaoke / lead-vs-backing models** (aufr33, becruily, Gabox, anvuew, UVR karaoke, MedleyVox and derivatives) | mixed | **none clean** | MoisesDB (CC BY-NC-SA) or undisclosed | **Rejected** — see below |

### The decisive quote

> "The model weights are not covered by the MIT license, and are provided only for scientific purposes."
> — Alexandre Défossez (`adefossez`), `facebookresearch/demucs` issue #327, **2022-05-23**

That is the person who trained Demucs, disclaiming MIT for the weights. In 2026 he tagged them MIT on Hugging Face (11 July), took the
tag off again (31 August), and since 26 October his own README (`adefossez/demucs`) says that the licence of the weights is not clear
and that he cannot grant one. The original repository is archived read-only. Demucs is the default in most open stem-splitters, and this is the
single most common way a product ships something it has no right to ship.

### Lead versus backing vocals

**No licence-clean model exists for this task.** Every candidate fails on weights, training data, or
both. The only public dataset with lead/backing labels is **MoisesDB, CC BY-NC-SA 4.0** — non-commercial
*and* ShareAlike — so the gap cannot be closed by training either. This is why Aura's shipped answer is
DSP, labelled *Approximate*.

### The splitter Aura drives: SCNet-large

The audit of 2026-07-30 rejected SCNet because it found no word from the author about the model files. It had missed one: on 2026-07-17
the author wrote in `starrytong/SCNet` issue 35 that the released SCNet and SCNet-large files are MIT, to be passed on with attribution.
Found on 2026-12-23.

1. **Code:** MIT, the author's. Two files are vendored unchanged in `backends/scnet_model/`, with his licence, from commit `5d95bf9`.
2. **Weights:** published by the same author, who says MIT, in writing, in that issue.
3. **Training data:** MUSDB18-HQ, 150 songs released for research. What that means for a commercial release is the unsettled question
   below, and the author's MIT does not settle it.
4. **Redistribution and commercial use:** MIT allows both, for what is the author's to give.

Compared before Philip chose. Average of the four parts, and the voice alone, in dB, higher is better, all on one test set (MVSEP
Multisong), as listed in `ZFTurbo/Music-Source-Separation-Training`, `docs/pretrained_models.md`:

| | Average | Voice | Weights |
|---|---|---|---|
| SCNet-large, by its author | 9.28 | 9.05 | MIT, stated |
| HTDemucs | 9.16 | 8.24 | excluded, then "not clear" |
| BS-RoFormer, four parts | 9.38 | 9.19 | none stated |

Those figures are that list's, not measured here. Aura does not ship the model, fetch it or link the app to it. Philip downloads
it from the author, and the engine opens it as data only.

### The vocal remover Aura drives: Mel-Band RoFormer

SCNet-large left about 3% of the voice in the instrumental, and Philip heard it. On 2026-12-24 he agreed to this model for that one job.

1. **Code:** Aura's own (`backends/melband_model/melband.py`), written to the published method (arXiv 2310.01809) and to the names in the
   model file, after `lucidrains/BS-RoFormer` (MIT). Nothing of KimberleyJensen's repository, which has no licence file, is in Aura.
2. **Weights:** `KimberleyJSN/melbandroformer` on Hugging Face, 913,106,900 bytes, SHA-256
   `87201f4d31afb5bc79993230fc49446918425574db48c01c405e44f365c7559e`. Tagged MIT by the author. A tag is weaker than SCNet's written word.
3. **Training data:** not named. The author says only that others helped with the dataset.
4. **Quality:** voice 10.98 dB on the list below, where SCNet-large has 9.05.

So the same rule holds as for SCNet, more strongly: fine for Philip's own listening and demos, unsettled for a commercial release.

### Why Spleeter is available but not adopted

Deezer's JOSS paper states the pre-trained models are MIT, which is an explicit grant from the entity
that trained them, and the only one the audit of 2026-07-30 found. Aura does not adopt it because it does not solve
the lead/backing problem, its quality is well behind 2026, and its corpus cannot be released, leaving
the derivative-work question open. Recorded here so the finding is not lost.

### The unsettled question under all of it

Whether a trained model is a derivative work of its training corpus is **unresolved in every major
jurisdiction as of 2026-07-30**. MUSDB18-HQ is the field's universal benchmark and nearly everything
touched it. Aura itself does not depend on the answer. Sample Desk's real split does, since SCNet-large learned from it: that is one
reason a sample is Demo Only until Philip says otherwise, and why every export with one in it asks first.

---

## Patents — one hard exclusion

Licence is not the only exposure.

| Technique | Patent | Status 2026-07-30 | Aura |
|---|---|---|---|
| Mid/side, sum-and-difference | none | prior art to 1930s stereo | **used** |
| Inter-channel coherence masking | none found | textbook signal processing | **used** (Tier 1) |
| ADRess — azimuth resynthesis | US8027478B2, TU Dublin | lapsed, expires 2027-03-30 | **not used** |
| Sample Desk's ad-lib finder: left minus right, level, and the gaps between phrases | none | sum-and-difference, as above | **used**. It never searches over positions, so it is not ADRess |
| Sample Desk's loop finder: how alike two bars are, to choose which bars to offer | none | plain comparison; no sound is separated by it | **used**. It builds no repeating model and no mask, so it is not REPET |
| **REPET / REPET-SIM / FT2D** | **US9093056B2, Northwestern** | **ACTIVE until 2033-09-25** | **excluded — do not implement** |

**Do not implement REPET.** Its reference implementation is in `nussl/nussl`, which is MIT-licensed, so
it looks free from the `LICENSE` file. **MIT grants copyright, not patents.** The Northwestern patent
runs another seven years. This line exists so nobody adds repeated-pattern modelling later believing it
is free.

---

## If you are supplying your own model

Aura's engine will drive a model you place yourself. Before you do, satisfy yourself on all four
questions above for that specific weight file — not for the repository it came from.

You are responsible for having the right to use it. Aura does not download it, does not bundle it, does
not check it, and cannot grant you anything with respect to it.
