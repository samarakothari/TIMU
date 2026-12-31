# Original drift-phonk track for the 15-second TIMU reel: 120 BPM, E minor, cowbell hook, distorted 808. No samples.
import numpy as np, wave, sys
SR = 44100; DUR = 15.0; N = int(SR * DUR); B = 0.5; S = B / 4
rng = np.random.default_rng(23)
DR = np.zeros((N, 2)); MU = np.zeros((N, 2)); KICKS = []

def lp(x, cut):
    cut = np.broadcast_to(np.asarray(cut, float), x.shape); a = 1 - np.exp(-2 * np.pi * cut / SR); y = np.empty_like(x); s = 0.0
    for i in range(len(x)): s += a[i] * (x[i] - s); y[i] = s
    return y
def hp(x, cut): return x - lp(x, cut)
def bp(x, f, q):
    w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); a0 = 1 + al; b0, b2, a1, a2 = al / a0, -al / a0, -2 * np.cos(w) / a0, (1 - al) / a0
    y = np.zeros_like(x); x1 = x2 = y1 = y2 = 0.0
    for i in range(len(x)): xi = x[i]; yi = b0 * xi + b2 * x2 - a1 * y1 - a2 * y2; x2, x1, y2, y1 = x1, xi, y1, yi; y[i] = yi
    return y
def put(bus, t, sig, g=1.0, pan=0.0):
    i = int(round(t * SR)); j = min(N, i + len(sig))
    if i < 0 or i >= N: return
    s = sig[:j - i] * g
    if s.ndim == 1: bus[i:j, 0] += s * (1 - max(0, pan)); bus[i:j, 1] += s * (1 + min(0, pan))
    else: bus[i:j] += s
F = lambda m: 440 * 2 ** ((m - 69) / 12)

def cowbell(m, d=.16):
    # classic 808 cowbell: two detuned squares through a band-pass, pitched to the melody note
    n = int(SR * d); t = np.arange(n) / SR; r = F(m) / F(76)
    s = np.sign(np.sin(2 * np.pi * 540 * r * t)) + np.sign(np.sin(2 * np.pi * 800 * r * t))
    s = bp(s, 2600 * r ** .5, 1.4) * 1.2 + bp(s, 800 * r, 2) * .6
    return s * (np.minimum(1, t / .002) * (np.exp(-t * 28) * .75 + np.exp(-t * 6) * .25)) * .55
def b808(m, d, glide_from=None):
    n = int(SR * d); t = np.arange(n) / SR; f = np.full(n, F(m))
    if glide_from is not None: f = F(m) + (F(glide_from) - F(m)) * np.exp(-t * 18)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR); s = np.tanh(s * 5) * .6 + np.sin(2 * np.pi * np.cumsum(f) / SR) * .5
    e = np.minimum(1, t / .004) * np.where(t < d - .03, 1, np.maximum(0, (d - t) / .03)) * (.6 + .4 * np.exp(-t * 3))
    return lp(s, 1800) * e * .8
def kick():
    n = int(SR * .3); t = np.arange(n) / SR
    s = np.sin(2 * np.pi * np.cumsum(55 + 200 * np.exp(-t * 45)) / SR) * np.exp(-t * 14) + rng.standard_normal(n) * np.exp(-t * 600) * .4
    return np.tanh(s * 3) * .9
def snare():
    n = int(SR * .3); t = np.arange(n) / SR
    body = np.sin(2 * np.pi * 200 * t) * np.exp(-t * 25) * .5
    nz = bp(rng.standard_normal(n), 1900, .5) * np.exp(-t * 13) * 1.7
    clap = sum((t >= o) * np.exp(-np.maximum(0, t - o) * 90) for o in (0, .009, .019)) * bp(rng.standard_normal(n), 1200, .8)
    return np.tanh((body + nz + clap * 1.2) * 1.6)
def hat(d=.04):
    n = int(SR * d); t = np.arange(n) / SR; return hp(hp(rng.standard_normal(n), 9000), 7000) * np.exp(-t * 110)
def impact():
    n = int(SR * 1.8); t = np.arange(n) / SR
    return np.tanh(np.sin(2 * np.pi * np.cumsum(30 + 80 * np.exp(-t * 5)) / SR) * np.exp(-t * 1.8) * 2 + lp(rng.standard_normal(n), 2500 * np.exp(-t * 2) + 150) * np.exp(-t * 3) * .7)
def riser(d):
    n = int(SR * d); k = np.linspace(0, 1, n); return lp(rng.standard_normal(n), 300 + 10000 * k ** 2.5) * k ** 2

# E minor phonk: bars of 2 s; roots E, C, D, B (808 at E1 etc.)
ROOTS = [28, 24, 26, 23]
# cowbell hook, one bar of 16ths (None = rest); second bar answers
HOOK1 = [76, None, 76, 79, None, 76, 74, None, 71, None, 74, 76, None, 74, 71, 69]
HOOK2 = [76, None, 76, 79, None, 81, 79, None, 76, None, 74, 76, None, 79, 76, 74]
def hook(t0, t1, g=1.0):
    t = t0; k = 0
    while t < t1 - 1e-6:
        for i, m in enumerate(HOOK1 if k % 2 == 0 else HOOK2):
            tt = t + i * S
            if m is not None and tt < t1: put(MU, tt, cowbell(m), g, .12 if i % 2 else -.12); put(MU, tt + .375, cowbell(m), g * .22, .5)  # 3/16 echo
        t += 2.0; k += 1
def beat(t0, t1, rolls=True):
    t = t0
    while t < t1 - 1e-6:
        bar_pos = round(((t % 2.0) / B)) % 4
        # kick on 1, the "and" of 2, and 3 (bouncy phonk pattern)
        for off in ((0,), (), (0,), (.25,))[bar_pos]: put(DR, t + off, kick(), 1.0); KICKS.append(t + off)
        if bar_pos in (1, 3): put(DR, t, snare(), .7)
        for s in range(4):
            put(DR, t + s * S, hat(), .3 if s % 2 == 0 else .18, .3)
        if rolls and bar_pos == 3:
            for r in range(6): put(DR, t + B / 2 + r * S / 1.5, hat(.025), .14 + r * .02, -.3)
        t += B
def bass(t0, t1):
    t = t0; prev = None
    while t < t1 - 1e-6:
        r = ROOTS[int(t // 2.0) % 4]
        for off, ln, oct_ in ((0, .9, 0), (1.0, .4, 0), (1.5, .5, 12 if int(t // 2) % 2 else 0)):
            if t + off < t1: put(MU, t + off, b808(r + oct_, min(ln, t1 - t - off), prev), .55); prev = r + oct_
        t += 2.0

# 0-1.5: word slams with the hook, no drums yet
for h in (0, .5): put(DR, h, kick(), .8); KICKS.append(h)
put(DR, 1.0, impact(), .7); put(DR, 1.0, kick(), 1.0)
hook(0, 1.5, .8); put(DR, .5, riser(1.0), .45)
# 1.5-7: drop
put(DR, 1.5, impact(), .9)
beat(1.5, 7); bass(1.5, 7); hook(1.5, 7)
# 7-8: Vent Space, filtered breath; 8-12.5 full again
hook(7, 8, .5); put(MU, 7, b808(ROOTS[3], 1.0), .5); put(DR, 7.5, riser(.5), .5)
beat(8, 12.5); bass(8, 12.5); hook(8, 12.5)
for c in (3, 4.5, 6, 9, 10.5, 11.5): put(DR, c, impact(), .25)
# 12.5-15: logo hit, last bar, final hit
put(DR, 12.5, impact(), 1.0); put(DR, 12.5, kick(), 1.0); KICKS.append(12.5)
hook(12.5, 14.25, .9); beat(13.5, 14.5, rolls=False); bass(13.5, 14.5)
put(DR, 14.5, impact(), .9); put(MU, 14.5, b808(28, .5), .9)

sc = np.ones(N); tt = np.arange(N) / SR
for k in KICKS:
    i = int(k * SR); j = min(N, i + int(SR * .3)); sc[i:j] = np.minimum(sc[i:j], 1 - .35 * np.exp(-(tt[i:j] - k) / .08))
MU *= sc[:, None]
cut = np.full(N, 16000.0); cut[int(6.95 * SR):int(8.0 * SR)] = 700
MU = np.stack([lp(MU[:, 0], cut), lp(MU[:, 1], cut)], 1)
mix = np.tanh((DR * .9 + MU) * 1.15) / np.tanh(1.15)   # gritty phonk saturation
fade = np.ones(N); fade[-int(SR * .4):] = np.linspace(1, 0, int(SR * .4)); mix *= fade[:, None]
mix *= .92 / np.max(np.abs(mix))
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
print('ok')
