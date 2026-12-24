"""Splits a song into its voice, drums, bass and everything else, on this Mac, with two networks.

The voice is taken out by Mel-Band RoFormer with KimberleyJensen's model file (network: melband_model/, written for Aura). What is left is
split by SCNet-large (network: scnet_model/, the author's own, unmodified; starrytong/SCNet, MIT). SCNet can take the voice out too, but
leaves about 3% of it to be heard, where this leaves 1%. Both model files are downloaded by the singer: nothing here fetches, bundles or
replaces them. See ../MODEL-LICENSES.md.
"""

NAME = "scnet"
DESCRIPTION = "Mel-Band RoFormer for the voice, SCNet-large for drums, bass and everything else."
LICENCE_NOTE = ("SCNet-large: code and model file MIT, by their author (starrytong/SCNet, issue 35, 2026-07-17); it learned from "
                "MUSDB18-HQ, songs released for research only. Mel-Band RoFormer: the model file is tagged MIT by its author "
                "(KimberleyJSN on Hugging Face), who does not say which songs it learned from. What either means for a commercial "
                "release is unsettled.")

import hashlib
import importlib.util
import json
import math
import os
import struct
import time
import traceback

RATE = 44100            # the network's own; a song at another rate is brought here and its parts are taken back
PIECE = 485100          # 11 seconds, the length this was timed on
SOURCES = ("drums", "bass", "other", "vocals")


def split(net, song, device, piece=PIECE, tell=None):
    """song: [2, n] at 44.1 kHz. Gives [4, 2, n], in the order of SOURCES, with the same start and the same length.

    As the author's own script does: the level is evened out on the way in and put back on the way out, and pieces overlap by
    half under a triangular blend. One thing is added: a silent half piece before the song and after it, so that every moment,
    the first and the last included, is heard near the middle of some piece."""
    import torch
    n, half = song.shape[-1], piece // 2
    level = song.mean(0).std().clamp_min(1e-5)
    ramp = torch.arange(1, half + 1, dtype=torch.float32) / half
    blend = torch.cat([ramp, ramp.flip(0)])
    out, weight = torch.zeros(len(SOURCES), song.shape[0], n), torch.zeros(n)
    starts = range(-half, n, half)
    with torch.no_grad():
        for i, at in enumerate(starts):
            a, b = max(0, at), min(n, at + 2 * half)
            x = torch.zeros(1, song.shape[0], 2 * half)
            x[0, :, a - at:b - at] = song[:, a:b] / level
            y = net(x.to(device))[0].to("cpu") * level
            w = blend[a - at:b - at]
            out[:, :, a:b] += y[:, :, a - at:b - at] * w
            weight[a:b] += w
            if tell:
                tell((i + 1) / len(starts))
    out /= weight
    return out


VOICE_PIECE = 352800    # 8 seconds, the length this network learned on


def voice(net, song, device, piece=VOICE_PIECE, tell=None):
    """song: [2, n] at 44.1 kHz. Gives the voice in it, the same length. Pieces of 8 seconds that share a quarter with the next:
    half was twice the wait and no cleaner (0.06 dB, on a song whose own instrumental was there to compare with)."""
    import torch
    n, fade = song.shape[-1], piece // 4
    step, rise = piece - fade, torch.linspace(0, 1, fade + 2)[1:-1]
    blend = torch.cat([rise, torch.ones(piece - 2 * fade), rise.flip(0)])
    out, weight, starts = torch.zeros(2, n), torch.zeros(n), range(-fade, n, step)
    with torch.no_grad():
        for i, at in enumerate(starts):
            a, b = max(0, at), min(n, at + piece)
            x = torch.zeros(1, 2, piece)
            x[0, :, a - at:b - at] = song[:, a:b]
            y, w = net(x.to(device))[0].to("cpu"), blend[a - at:b - at]
            out[:, a:b] += y[:, a - at:b - at] * w
            weight[a:b] += w
            if tell:
                tell((i + 1) / len(starts))
    return out / weight


class Plain(Exception):
    """A failure in words the page may show as they are: no folder names, nothing from a library."""

    def __init__(self, words):
        super().__init__(words)
        self.plain = words


def read_wav(path):
    """[2, n] and the rate, from a 16 or 24-bit or 32-bit float WAV. A mono song is given to both sides."""
    import torch
    with open(path, "rb") as f:
        raw = bytearray(f.read())
    if len(raw) < 12 or raw[:4] != b"RIFF" or raw[8:12] != b"WAVE":
        raise Plain("What Aura sent is not a WAV file.")
    at, fmt, data = 12, None, None
    while at + 8 <= len(raw):
        size = struct.unpack_from("<I", raw, at + 4)[0]
        if raw[at:at + 4] == b"fmt ":
            fmt = struct.unpack_from("<HHIIHH", raw, at + 8)
        elif raw[at:at + 4] == b"data":
            data = memoryview(raw)[at + 8:at + 8 + size]
            break
        at += 8 + size + (size & 1)
    if not fmt or data is None:
        raise Plain("What Aura sent is not a complete WAV file.")
    kind, channels, rate, bits = fmt[0], fmt[1], fmt[2], fmt[5]
    data = data[:len(data) - len(data) % (channels * bits // 8)]
    if not len(data):
        raise Plain("There is no sound in what Aura sent.")
    if (kind, bits) == (1, 16):
        x = torch.frombuffer(data, dtype=torch.int16).float() / 32768
    elif (kind, bits) == (1, 24):
        b = torch.frombuffer(data, dtype=torch.uint8).reshape(-1, 3).int()
        x = ((b[:, 0] << 8 | b[:, 1] << 16 | b[:, 2] << 24) >> 8).float() / 8388608
    elif (kind, bits) == (3, 32):
        x = torch.frombuffer(data, dtype=torch.float32).clone()
    else:
        raise Plain("Aura sent a kind of WAV file this splitter does not read.")
    x = x.reshape(-1, channels).t()
    return (x.expand(2, -1) if channels == 1 else x[:2]), rate


def write_wav(path, x, rate):
    """[2, n] as a 32-bit float WAV: what the network gave, not rounded, and never clipped where a part peaks above full."""
    import torch
    frames = bytearray(x.numel() * 4)
    torch.frombuffer(frames, dtype=torch.float32).copy_(x.t().reshape(-1))
    with open(path, "wb") as f:
        f.write(b"RIFF" + struct.pack("<I", 36 + len(frames)) + b"WAVEfmt " +
                struct.pack("<IHHIIHH", 16, 3, 2, rate, rate * 8, 8, 32) + b"data" + struct.pack("<I", len(frames)))
        f.write(frames)


def resample(x, a, b, n):
    """[2, any] at rate `a`, given at rate `b`: exactly n samples, starting at the same moment. A windowed sinc, 64 crossings to
    each side: between 44.1 and 48 kHz it is flat to 20 kHz, and 70 dB down from 22.3 kHz up."""
    import torch
    g = math.gcd(a, b)
    a, b = a // g, b // g
    cut, wide, beta = 0.97 * min(a, b) / a, 64, 9.0
    reach = math.ceil(wide / cut)
    # Every b-th sample out sits at the same place between two samples in, so b short filters, moved on by a, make them all.
    t = torch.arange(-reach, reach + a, dtype=torch.float64) - torch.arange(b, dtype=torch.float64)[:, None] * a / b
    window = torch.special.i0(beta * (1 - (t * cut / wide) ** 2).clamp_min(0).sqrt()) / torch.special.i0(torch.tensor(beta).double())
    filters = cut * torch.sinc(t * cut) * window * ((t * cut).abs() <= wide)
    padded = torch.nn.functional.pad(x[:, None], (reach, reach + a))
    return torch.nn.functional.conv1d(padded, filters.float()[:, None], stride=a).transpose(1, 2).reshape(len(x), -1)[:, :n]


MODELS = os.environ.get("AURA_ENGINE_MODELS") or os.path.expanduser("~/.local/share/aura-engine/models")
MODEL_ENDINGS = (".th", ".pth", ".pt", ".ckpt")


# The two files the singer downloads, side by side in one folder. `ours` tells them apart by name; each has its own record.
PARTS = {"name": "SCNet-large", "for": "the parts", "record": "known.json", "none": "The model file is not here yet.",
         "ours": lambda name: "roformer" not in name.lower(), "weights": lambda saved: saved["best_state"]}
VOICE = {"name": "MelBandRoformer", "for": "the voice", "record": "known-voice.json",
         "none": "The vocal remover's model file is not here yet.",
         "ours": lambda name: "roformer" in name.lower(), "weights": lambda saved: saved.get("state_dict", saved)}


def find_model(folder=MODELS, kind=PARTS):
    """The one model file of this kind in the folder, or None and why."""
    try:
        names = [n for n in sorted(os.listdir(folder))
                 if n.lower().endswith(MODEL_ENDINGS) and not n.startswith(".") and kind["ours"](n)]
    except OSError:
        names = []
    if len(names) == 1:
        return os.path.join(folder, names[0]), None
    return None, ("There are %d model files for %s in the folder. Keep only %s." % (len(names), kind["for"], kind["name"])
                  if names else kind["none"])


def fingerprint(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def load(path, build, kind=PARTS):
    """The network with the singer's own model file in it, ready to run. The file is read as data only: a model file can
    carry a program, and `weights_only` refuses to open one that does. Its fingerprint is written down beside it the first
    time it works, and a file that differs afterwards is refused: what was first used is what goes on being used."""
    import torch
    record, seen = os.path.join(os.path.dirname(path), kind["record"]), fingerprint(path)
    try:
        with open(record, encoding="utf-8") as f:
            known = json.load(f)
    except OSError:
        known = None
    if known and known["sha256"] != seen:
        raise Plain("The model file has changed since it was first used. If you replaced it yourself, delete %s "
                    "beside it and try again." % kind["record"])
    try:
        saved = torch.load(path, map_location="cpu", weights_only=True)
    except Exception as e:
        raise Plain("That file is not a model Aura can open safely, so it was left alone.") from e
    net = build()
    try:
        state = kind["weights"](saved)
        net.load_state_dict({k[7:] if k.startswith("module.") else k: v for k, v in state.items()})
    except (KeyError, TypeError, AttributeError, RuntimeError) as e:
        raise Plain("That is not the {0} model file. Check that it came from the {0} link.".format(kind["name"])) from e
    if not known:
        with open(record, "w", encoding="utf-8") as f:
            json.dump({"file": os.path.basename(path), "sha256": seen, "bytes": os.path.getsize(path),
                       "first_used": time.strftime("%Y-%m-%d")}, f, indent=1)
    return net.eval()


def missing(folder=MODELS):
    """None when a song can be split right now, else one plain sentence. Loads nothing, so it can be asked often."""
    if importlib.util.find_spec("torch") is None:
        return "PyTorch is not set up for the splitter on this Mac."
    return find_model(folder)[1] or find_model(folder, VOICE)[1]


def available(folder=MODELS):
    return missing(folder) is None


def network():
    """SCNet-large, with the author's own settings for it (his conf/config.yaml, with the wider `dims` of the large one)."""
    import sys
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from scnet_model.SCNet import SCNet
    return SCNet(sources=list(SOURCES), audio_channels=2, dims=[4, 64, 128, 256], nfft=4096, hop_size=1024, win_size=4096,
                 normalized=True, band_SR=[0.225, 0.372, 0.403], band_stride=[1, 4, 16], band_kernel=[3, 4, 16],
                 conv_depths=[3, 2, 1], compress=4, conv_kernel=3, num_dplayer=6, expand=1)


def voice_network(**shape):
    """Mel-Band RoFormer, in the shape of KimberleyJensen's model file."""
    import sys
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from melband_model.melband import MelBandRoformer
    return MelBandRoformer(**shape)


def on_the_chip(net):
    """The network on the graphics chip, giving back between its steps what the steps before have left behind. Left alone it piles
    up: the whole splitter then peaked at 5.3 GB on a 3:30 song, and at 3.9 this way. The parts are the same to the last digit."""
    import torch
    for name, step in net.named_modules():
        if name.count(".") == 2 and name.split(".")[-1].isdigit():
            step.register_forward_pre_hook(lambda *_: torch.mps.empty_cache())
    return net.to("mps")


def either(job, on_chip, on_processor):
    """The work on the graphics chip, or on the processor where there is none, or where it runs out of room."""
    import torch
    if torch.backends.mps.is_available():
        try:
            return on_chip()
        except RuntimeError:
            traceback.print_exc()
            job.message += " on the processor, which takes longer"
        finally:
            torch.mps.empty_cache()
    return on_processor()


def separate(job, in_path, want):
    """The voice is taken out first, by the network that does only that. The other parts come from what is left, so it is not heard
    again under them. Whatever is not asked for is not worked on: each network takes a minute or more."""
    import torch
    sung, rest = "vocals" in want, [stem for stem in SOURCES[:3] if stem in want]
    paths = {}
    for kind, needed in ((VOICE, sung), (PARTS, rest)):
        if needed:
            paths[kind["name"]], why = find_model(kind=kind)
            if why:
                raise Plain(why)
    song, rate = read_wav(in_path)
    n = song.shape[-1]
    if rate != RATE:
        song = resample(song, rate, RATE, math.ceil(n * RATE / rate))
    got, meets = {}, 0.6 if sung and rest else 0.96 if sung else 0.0     # where the first network's share of the bar ends

    def tell_voice(done):
        job.progress = done * meets

    def tell_parts(done):
        job.progress = meets + done * (0.96 - meets)

    if sung:
        job.message = "Opening the vocal remover"
        opened = lambda: load(paths["MelBandRoformer"], voice_network, VOICE)
        net = opened()
        job.message = "Taking the voice out"
        got["vocals"] = either(job, lambda: voice(net.lighten().to("mps"), song, "mps", tell=tell_voice),
                               lambda: voice(opened(), song, "cpu", tell=tell_voice))
        del net
        song = song - got["vocals"]
    if rest:
        job.message = "Opening the model"
        net = load(paths["SCNet-large"], network)
        job.message = "Splitting the music"
        parts = either(job, lambda: split(on_the_chip(net), song, "mps", tell=tell_parts),
                       lambda: split(net.to("cpu"), song, "cpu", tell=tell_parts))
        if sung:                                                # what it still takes for a voice stays in the music it came from
            parts[2] += parts[3]
        got.update((stem, parts[SOURCES.index(stem)]) for stem in rest)
    job.message = "Writing the parts"
    for stem in SOURCES:
        if stem in want:
            part = got[stem] if rate == RATE else resample(got[stem], RATE, rate, n)
            write_wav(os.path.join(job.dir, stem + ".wav"), part, rate)
            job.stems[stem] = stem + ".wav"
