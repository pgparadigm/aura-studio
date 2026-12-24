"""Mel-Band RoFormer (arXiv 2310.01809), the network only, in plain PyTorch. Written for Aura to fit KimberleyJensen's model file,
after lucidrains/BS-RoFormer (MIT), with the same names for the same weights, so load_state_dict checks every one of them."""
import math
import torch
from torch import nn
import torch.nn.functional as F


class Norm(nn.Module):
    def __init__(self, dim):
        super().__init__()
        self.gamma = nn.Parameter(torch.ones(dim))

    def forward(self, x):
        y = x.float()                       # always in full: in half precision, silence is divided by a floor that rounds to nothing
        return (y * torch.rsqrt((y * y).mean(-1, keepdim=True).clamp_min(1e-20)) * self.gamma.float()).to(x.dtype)


class Rotary(nn.Module):
    def __init__(self, dim):
        super().__init__()
        self.freqs = nn.Parameter(1 / 10000 ** (torch.arange(0, dim, 2).float() / dim), requires_grad=False)

    def forward(self, n):
        a = torch.outer(torch.arange(n, device=self.freqs.device).float(), self.freqs)
        return a.cos(), a.sin()


def turn(x, at):
    cos, sin = at
    a, b = x[..., 0::2], x[..., 1::2]
    return torch.stack((a * cos - b * sin, b * cos + a * sin), -1).flatten(-2)


class Attention(nn.Module):
    def __init__(self, dim, heads, head, rotary):
        super().__init__()
        self.heads, self.rotary_embed, self.norm = heads, rotary, Norm(dim)
        self.to_qkv = nn.Linear(dim, heads * head * 3, bias=False)
        self.to_gates = nn.Linear(dim, heads)
        self.to_out = nn.Sequential(nn.Linear(heads * head, dim, bias=False))

    def forward(self, x):
        x = self.norm(x)
        b, n, _ = x.shape
        q, k, v = self.to_qkv(x).view(b, n, 3, self.heads, -1).permute(2, 0, 3, 1, 4)
        at = [a.to(q.dtype) for a in self.rotary_embed(n)]
        y = F.scaled_dot_product_attention(turn(q, at), turn(k, at), v)
        y = y * self.to_gates(x).transpose(1, 2)[..., None].sigmoid()
        return self.to_out(y.transpose(1, 2).reshape(b, n, -1))


class Feed(nn.Module):
    def __init__(self, dim):
        super().__init__()
        self.net = nn.Sequential(Norm(dim), nn.Linear(dim, dim * 4), nn.GELU(), nn.Identity(), nn.Linear(dim * 4, dim))

    def forward(self, x):
        return self.net(x)


class Block(nn.Module):
    def __init__(self, dim, heads, head, rotary):
        super().__init__()
        self.layers = nn.ModuleList([nn.ModuleList([Attention(dim, heads, head, rotary), Feed(dim)])])
        self.norm = Norm(dim)

    def forward(self, x):
        for attend, feed in self.layers:
            x = attend(x) + x
            x = feed(x) + x
        return self.norm(x)


def bands(rate, size, count):
    """Which steps of the spectrum each band holds: [count, size // 2 + 1], on Slaney's mel scale, neighbours overlapping by half."""
    def mel(f):
        return f * 3 / 200 if f < 1000 else 15 + math.log(f / 1000) * 27 / math.log(6.4)
    m = torch.linspace(0, mel(rate / 2), count + 2, dtype=torch.float64)
    edge = torch.where(m < 15, m * 200 / 3, 1000 * torch.exp((m - 15) * math.log(6.4) / 27))
    f = torch.linspace(0, rate / 2, size // 2 + 1, dtype=torch.float64)[None]
    inside = (f > edge[:-2, None]) & (f < edge[2:, None])
    inside[0, 0] = inside[-1, -1] = True
    return inside


class Bands(nn.Module):
    def __init__(self, dim, sizes):
        super().__init__()
        self.sizes = sizes
        self.to_features = nn.ModuleList(nn.Sequential(Norm(s), nn.Linear(s, dim)) for s in sizes)

    def forward(self, x):
        return torch.stack([f(p) for p, f in zip(x.split(self.sizes, -1), self.to_features)], -2)


class Masks(nn.Module):
    def __init__(self, dim, sizes):
        super().__init__()
        h = dim * 4
        self.to_freqs = nn.ModuleList(nn.Sequential(nn.Sequential(
            nn.Linear(dim, h), nn.Tanh(), nn.Linear(h, h), nn.Tanh(), nn.Linear(h, s * 2)), nn.GLU(-1)) for s in sizes)

    def forward(self, x):
        return torch.cat([f(p) for p, f in zip(x.unbind(-2), self.to_freqs)], -1)


class MelBandRoformer(nn.Module):
    """[b, 2, n] at 44.1 kHz in, the voice in it out."""

    def __init__(self, dim=384, depth=6, heads=8, head=64, count=60, rate=44100, size=2048, hop=441):
        super().__init__()
        self.size, self.hop, self.work = size, hop, torch.float32
        inside = bands(rate, size, count)
        at = inside.nonzero()[:, 1]
        self.register_buffer("at", (at[:, None] * 2 + torch.arange(2)).flatten(), persistent=False)
        self.register_buffer("shared", inside.sum(0).repeat_interleave(2)[:, None], persistent=False)
        self.register_buffer("window", torch.hann_window(size), persistent=False)
        sizes = [int(n) * 4 for n in inside.sum(1)]
        time, freq = Rotary(head), Rotary(head)
        self.layers = nn.ModuleList(nn.ModuleList([Block(dim, heads, head, time), Block(dim, heads, head, freq)]) for _ in range(depth))
        self.band_split = Bands(dim, sizes)
        self.mask_estimators = nn.ModuleList([Masks(dim, sizes)])

    def lighten(self):
        """The weights in half precision, for a graphics chip: 5.2 seconds a piece instead of 7.1 on an M1, and what comes out differs by
        a two-thousandth. The spectrum, the levels and the turning angles stay in full."""
        angles = {m: m.freqs.data for m in self.modules() if isinstance(m, Rotary)}
        for part in (self.band_split, self.layers, self.mask_estimators):
            part.half()
        for m, freqs in angles.items():
            m.freqs.data = freqs
        self.work = torch.float16
        return self

    def forward(self, song):
        b, s, n = song.shape
        spec = torch.stft(song.reshape(b * s, n), self.size, self.hop, window=self.window, return_complex=True)
        spec = spec.view(b, s, *spec.shape[1:]).transpose(1, 2).flatten(1, 2)                       # [b, steps x sides, t]
        x = torch.view_as_real(spec[:, self.at]).permute(0, 2, 1, 3).flatten(2)
        x = self.band_split(x.to(self.work))                                                                    # [b, t, band, dim]
        t, k = x.shape[1:3]
        for time, freq in self.layers:
            x = time(x.transpose(1, 2).flatten(0, 1)).view(b, k, t, -1).transpose(1, 2)
            x = freq(x.flatten(0, 1)).view(b, t, k, -1)
        m = self.mask_estimators[0](x).float().view(b, t, -1, 2).transpose(1, 2)
        whole = torch.zeros(b, spec.shape[1], t, 2, device=song.device, dtype=m.dtype).index_add_(1, self.at, m) / self.shared[..., None]
        out = spec * torch.view_as_complex(whole.contiguous())
        out = out.view(b, -1, s, t).transpose(1, 2).flatten(0, 1)
        return torch.istft(out, self.size, self.hop, window=self.window, length=n).view(b, s, n)
