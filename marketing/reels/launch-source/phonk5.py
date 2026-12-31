# Original phonk track (v2) for the 15-second TIMU reel: 120 BPM, E minor. Cowbell hook, sliding 808, dark pad, vocal chops. No samples.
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


def saw(f, n, ph=0.0): t = np.arange(n) / SR; return 2 * ((t * f + ph) % 1) - 1
def pad(notes, d, cut=1400):
    n = int(SR * d); t = np.arange(n) / SR; L = np.zeros(n); R = np.zeros(n)
    for m in notes:
        for k, det in enumerate((-.01, -.004, .004, .01)):
            sg = saw(F(m) * (1 + det), n, rng.random()); (L if k % 2 else R)[:] += sg
    e = np.minimum(1, t / .3) * np.minimum(1, (d - t) / .25)
    return np.stack([lp(L, cut), lp(R, cut)], 1) * e[:, None] * .055
def chop(m, d=.14, v=0):
    n = int(SR * d); src = saw(F(m), n); f1, f2 = ((800, 1250), (420, 2000))[v]
    t = np.arange(n) / SR; return (bp(src, f1, 4) + bp(src, f2, 5) * .7) * np.minimum(1, t / .006) * np.exp(-t * 16) * 1.5

ROOTS = [28, 24, 26, 23]
CHORDS = [[64, 67, 71], [60, 64, 67], [62, 66, 69], [59, 63, 66]]
bar = lambda t: int(t // 2.0) % 4
H1 = [76, None, 76, None, 79, None, 76, 74, None, 71, None, None, 74, None, 76, None]
H2 = [76, None, 76, None, 79, None, 81, 79, None, 78, None, 76, None, 74, None, 71]
def hook(t0, t1, g=1.0, cut=None):
    t = t0 - (t0 % 2.0); k = int(t // 2.0)
    while t < t1 - 1e-6:
        for i, m in enumerate(H1 if k % 2 == 0 else H2):
            tt = t + i * S
            if m is not None and t0 <= tt < t1:
                c = cowbell(m)
                if cut: c = lp(c, cut)
                put(MU, tt, c, g, .15 if i % 2 else -.15); put(MU, tt + .375, c, g * .25, .55); put(MU, tt + .75, c, g * .1, -.55)
        t += 2.0; k += 1
def beat(t0, t1, rolls=True, alt=False):
    t = t0
    while t < t1 - 1e-6:
        bp_ = round((t % 2.0) / B) % 4
        for off in ((0,), (.25,) if alt else (), (0,), (.25, .375) if alt else (.25,))[bp_]: put(DR, t + off, kick(), 1.0); KICKS.append(t + off)
        if bp_ in (1, 3): put(DR, t, snare(), .65)
        for q in range(4): put(DR, t + q * S + (.018 if q % 2 else 0), hat(), .28 if q % 2 == 0 else .16, .3)
        if rolls and bp_ == 3:
            for r in range(6): put(DR, t + B / 2 + r * S * 2 / 3, hat(.025), .12 + r * .025, -.3)
        t += B
def bass(t0, t1, alt=False):
    t = t0; prev = None
    while t < t1 - 1e-6:
        r = ROOTS[bar(t)]; pat = ((0, .9, 0), (1.0, .45, 0), (1.5, .45, 12)) if not alt else ((0, .4, 0), (.5, .4, 12), (1.0, .45, 0), (1.5, .2, 7), (1.75, .2, 12))
        for off, ln, o in pat:
            if t + off < t1: put(MU, t + off, b808(r + o, min(ln, t1 - t - off), prev), .55); prev = r + o
        t += 2.0
def chops(t0, t1):
    t = t0
    while t < t1 - 1e-6:
        c = CHORDS[bar(t)]
        for st, v in ((3, 0), (7, 1), (11, 0), (14, 1)): put(MU, t + st * S, chop(c[st % 3] , .13, v), .3, .35 if v else -.35)
        t += 2.0
def pads(t0, t1, cut=1400, g=1.0):
    t = t0
    while t < t1 - 1e-6:
        d = min(2.0 - (t % 2.0), t1 - t); put(MU, t, pad(CHORDS[bar(t)], d + .05, cut), g); t += d


# ---- faster variant: double-time drums, non-stop 16th cowbell, harder 808 ----
def cowbell_s(m): return cowbell(m, .11) * 1.1
H3 = [76, 76, 79, 76, 74, 76, 71, 74, 76, 76, 79, 81, 79, 78, 76, 74]
H4 = [76, 79, 81, 79, 76, 79, 83, 81, 79, 76, 74, 76, 71, 74, 76, 79]
def hook16(t0, t1, g=1.0, cut=None, alt=False):
    t = t0 - (t0 % 2.0); k = int(t // 2.0)
    while t < t1 - 1e-6:
        pat = (H4 if alt else H3) if k % 2 == 0 else (H3 if alt else H4)
        for i, m in enumerate(pat):
            tt = t + i * S
            if t0 <= tt < t1:
                c = cowbell_s(m)
                if cut is not None: c = lp(c, cut(tt) if callable(cut) else cut)
                acc = 1.0 if i % 4 == 0 else .78
                put(MU, tt, c, g * acc, .2 if i % 2 else -.2); put(MU, tt + .375, c, g * .22, .6)
        t += 2.0; k += 1
def kick_h():
    k = kick(); return np.tanh(k * 1.6) * .95
def beat2(t0, t1, busy=False):
    t = t0 - (t0 % 2.0)
    KP = [0, 3, 6, 8, 10, 14] if not busy else [0, 3, 6, 8, 10, 11, 13, 14]
    SP = [4, 12] ; GP = [2, 6, 10, 14]
    while t < t1 - 1e-6:
        for st in range(16):
            tt = t + st * S
            if not (t0 <= tt < t1): continue
            if st in KP: put(DR, tt, kick_h(), 1.0); KICKS.append(tt)
            if st in SP: put(DR, tt, snare(), .8)
            if st in GP: put(DR, tt, snare(), .45 if not busy else .55, .15)
            put(DR, tt, hat(), .3 if st % 2 == 0 else .2, .3)
            if st % 4 == 3: put(DR, tt + S / 2, hat(.02), .16, -.3)
        if busy:
            for r in range(8):
                tt = t + 1.75 + r * S / 4
                if t0 <= tt < t1: put(DR, tt, hat(.018), .12 + r * .02, -.3)
        t += 2.0
def bass2(t0, t1, busy=False):
    t = t0 - (t0 % 2.0); prev = None
    pat = ((0, .3, 0), (.375, .3, 0), (.75, .2, 12), (1.0, .3, 0), (1.375, .3, 7), (1.75, .2, 12)) if not busy else \
          ((0, .2, 0), (.25, .2, 12), (.5, .2, 0), (.75, .2, 10), (1.0, .2, 0), (1.25, .2, 12), (1.5, .2, 7), (1.75, .2, 12))
    while t < t1 - 1e-6:
        r = ROOTS[bar(t)]
        for off, ln, o in pat:
            tt = t + off
            if t0 <= tt < t1: put(MU, tt, np.tanh(b808(r + o, min(ln, t1 - tt), prev) * 2.2) * .7, .6); prev = r + o
        t += 2.0
def roll(t0, t1, n, g0=.25, g1=.8):
    for i in range(n): put(DR, t0 + (t1 - t0) * i / n, snare(), g0 + (g1 - g0) * i / n)

# 0-2: cowbell opens up from muffled, kicks on EVERYONE / HAS A / MESS-UP.
hook16(0, 2, .95, cut=lambda tt: 700 + 6000 * (tt / 2) ** 2)
for h in (0, .5, 1.0): put(DR, h, kick_h(), 1.0); KICKS.append(h)
put(DR, 1.0, impact(), .7); put(MU, 1.0, np.tanh(b808(28, .45) * 2), .6)
roll(1.5, 2.0, 8); put(DR, 1.4, riser(.6), .5)
# 2-7: double-time drop on TIMU
put(DR, 2.0, impact(), 1.0)
beat2(2, 7); bass2(2, 7); hook16(2, 7); pads(2, 7, 2000, .45)
roll(6.75, 7.0, 4, .3, .6)
# 7-11.5: switch-up, busier drums + bass, vocal chops, alt hook
put(DR, 7.0, impact(), .6)
beat2(7, 11.5, busy=True); bass2(7, 11.5, busy=True); hook16(7, 11.5, alt=True); chops(7, 11.5); pads(7, 11.5, 2400, .4)
roll(11.5, 12.0, 12, .3, .95); put(DR, 11.4, riser(.6), .55)
# 12-15: hit on TIMU. then the double-time beat to the end
put(DR, 12.0, impact(), 1.0); put(DR, 12.0, kick_h(), 1.0); KICKS.append(12.0)
beat2(12.25, 14.5); bass2(12.25, 14.5); hook16(12, 14.5); pads(12, 14.5, 2800, .5)
put(DR, 14.5, impact(), .85); put(MU, 14.5, np.tanh(b808(28, .5) * 2), .55); put(MU, 14.5, cowbell(76, .4), .7)

sc = np.ones(N); tt = np.arange(N) / SR
for k in KICKS:
    i = int(k * SR); j = min(N, i + int(SR * .3)); sc[i:j] = np.minimum(sc[i:j], 1 - .35 * np.exp(-(tt[i:j] - k) / .08))
MU *= sc[:, None]
mix = np.tanh((DR * .95 + MU) * 1.4) / np.tanh(1.4)
fade = np.ones(N); fade[-int(SR * .4):] = np.linspace(1, 0, int(SR * .4)); mix *= fade[:, None]
mix *= .92 / np.max(np.abs(mix))
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
print('ok')
