"""Splits a song into drums, bass, voice and everything else with SCNet-large, on this Mac.

The network code is the author's own, vendored unmodified in scnet_model/ (starrytong/SCNet, MIT). The model file is his too, and
the singer downloads it: nothing here fetches, bundles or replaces it. See ../MODEL-LICENSES.md.
"""

NAME = "scnet"
DESCRIPTION = "SCNet-large: drums, bass, voice and everything else."
LICENCE_NOTE = ("Code and model file: MIT, by their author (starrytong/SCNet, issue 35, 2026-07-17). The model learned from "
                "MUSDB18-HQ, songs released for research only; what that means for a commercial release is unsettled.")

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


def find_model(folder=MODELS):
    """The one model file in the folder, or None and why. Its name is not known in advance, so its ending decides."""
    try:
        names = [n for n in sorted(os.listdir(folder)) if n.lower().endswith(MODEL_ENDINGS) and not n.startswith(".")]
    except OSError:
        names = []
    if len(names) == 1:
        return os.path.join(folder, names[0]), None
    return None, ("There are %d model files in the folder. Keep only SCNet-large." % len(names) if names
                  else "The model file is not here yet.")


def fingerprint(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def load(path, build):
    """The network with the singer's own model file in it, ready to run. The file is read as data only: a model file can
    carry a program, and `weights_only` refuses to open one that does. Its fingerprint is written down beside it the first
    time it works, and a file that differs afterwards is refused: what was first used is what goes on being used."""
    import torch
    record, seen = os.path.join(os.path.dirname(path), "known.json"), fingerprint(path)
    try:
        with open(record, encoding="utf-8") as f:
            known = json.load(f)
    except OSError:
        known = None
    if known and known["sha256"] != seen:
        raise Plain("The model file has changed since it was first used. If you replaced it yourself, delete known.json "
                    "beside it and try again.")
    try:
        saved = torch.load(path, map_location="cpu", weights_only=True)
    except Exception as e:
        raise Plain("That file is not a model Aura can open safely, so it was left alone.") from e
    net = build()
    try:
        state = saved["best_state"]
        net.load_state_dict({k[7:] if k.startswith("module.") else k: v for k, v in state.items()})
    except (KeyError, TypeError, AttributeError, RuntimeError) as e:
        raise Plain("That is not the SCNet-large model file. Check that it came from the SCNet-large link.") from e
    if not known:
        with open(record, "w", encoding="utf-8") as f:
            json.dump({"file": os.path.basename(path), "sha256": seen, "bytes": os.path.getsize(path),
                       "first_used": time.strftime("%Y-%m-%d")}, f, indent=1)
    return net.eval()


def missing(folder=MODELS):
    """None when a song can be split right now, else one plain sentence. Loads nothing, so it can be asked often."""
    if importlib.util.find_spec("torch") is None:
        return "PyTorch is not set up for the splitter on this Mac."
    return find_model(folder)[1]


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


def on_the_chip(net):
    """The network on the graphics chip, giving back between its steps what the steps before have left behind. Left alone it piles
    up: the whole splitter then peaked at 5.3 GB on a 3:30 song, and at 3.9 this way. The parts are the same to the last digit."""
    import torch
    for name, step in net.named_modules():
        if name.count(".") == 2 and name.split(".")[-1].isdigit():
            step.register_forward_pre_hook(lambda *_: torch.mps.empty_cache())
    return net.to("mps")


def separate(job, in_path, want):
    import torch
    path, why = find_model()
    if not path:
        raise Plain(why)
    job.message = "Opening the model"
    net = load(path, network)
    song, rate = read_wav(in_path)
    n = song.shape[-1]
    if rate != RATE:
        song = resample(song, rate, RATE, math.ceil(n * RATE / rate))

    def tell(done):
        job.progress = done * 0.96

    job.message = "Splitting the song"
    parts = None
    if torch.backends.mps.is_available():
        try:
            parts = split(on_the_chip(net), song, "mps", tell=tell)
        except RuntimeError:                                    # the graphics chip ran out of room
            traceback.print_exc()
            job.message = "Splitting the song on the processor, which takes longer"
    if parts is None:
        parts = split(net.to("cpu"), song, "cpu", tell=tell)
    job.message = "Writing the parts"
    for k, stem in enumerate(SOURCES):
        if stem in want:
            part = parts[k] if rate == RATE else resample(parts[k], RATE, rate, n)
            write_wav(os.path.join(job.dir, stem + ".wav"), part, rate)
            job.stems[stem] = stem + ".wav"
