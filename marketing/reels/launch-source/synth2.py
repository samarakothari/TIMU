# Original upbeat disco-pop track for the TIMU launch reel. 120 BPM, B minor, 45 s. Synthesised, no samples.
import numpy as np, wave, sys
SR = 44100; DUR = 45.0; N = int(SR * DUR); B = 0.5; S16 = B / 4
rng = np.random.default_rng(11)
DR = np.zeros((N, 2)); MU = np.zeros((N, 2))   # drum bus, music bus (music gets side-chained)
KICKS = []

def lp(x, cut):
    cut = np.broadcast_to(np.asarray(cut, float), x.shape); a = 1 - np.exp(-2 * np.pi * cut / SR); y = np.empty_like(x); s = 0.0
    for i in range(len(x)): s += a[i] * (x[i] - s); y[i] = s
    return y
def hp(x, cut): return x - lp(x, cut)
def bp(x, f, q):
    w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); b0, b2 = al, -al; a0, a1, a2 = 1 + al, -2 * np.cos(w), 1 - al
    b0, b2, a1, a2 = b0 / a0, b2 / a0, a1 / a0, a2 / a0; y = np.zeros_like(x); x1 = x2 = y1 = y2 = 0.0
    for i in range(len(x)): xi = x[i]; yi = b0 * xi + b2 * x2 - a1 * y1 - a2 * y2; x2, x1, y2, y1 = x1, xi, y1, yi; y[i] = yi
    return y
def put(bus, t, sig, g=1.0, pan=0.0):
    i = int(round(t * SR)); j = min(N, i + len(sig))
    if i < 0 or i >= N: return
    s = sig[:j - i] * g
    if s.ndim == 1: bus[i:j, 0] += s * (1 - max(0, pan)); bus[i:j, 1] += s * (1 + min(0, pan))
    else: bus[i:j] += s
def ar(n, a, d): t = np.arange(n) / SR; return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)
NOTE = lambda m: 440 * 2 ** ((m - 69) / 12)
def saw(f, n, ph=0): t = np.arange(n) / SR; return 2 * ((t * f + ph) % 1) - 1
def sq(f, n): t = np.arange(n) / SR; return np.sign(np.sin(2 * np.pi * f * t))

# ---------- drums ----------
def kick(big=False):
    n = int(SR * (1.0 if big else .38)); t = np.arange(n) / SR
    ph = 2 * np.pi * np.cumsum(48 + 160 * np.exp(-t * 35)) / SR
    s = np.sin(ph) * np.exp(-t * (2.8 if big else 8.5)) + rng.standard_normal(n) * np.exp(-t * 500) * .3
    return np.tanh(s * 2.2) * .95
def clap():
    n = int(SR * .28); t = np.arange(n) / SR; x = rng.standard_normal(n)
    e = sum((t >= o) * np.exp(-np.maximum(0, t - o) * 80) for o in (0, .008, .017, .026)) * .6 + np.exp(-t * 14) * .5
    return bp(x * e, 1500, .7) * 2.2
def hat(op=False):
    n = int(SR * (.22 if op else .05)); t = np.arange(n) / SR
    return hp(hp(rng.standard_normal(n), 8000), 6000) * np.exp(-t * (11 if op else 90))
def shaker():
    n = int(SR * .07); t = np.arange(n) / SR; return hp(rng.standard_normal(n), 5000) * np.minimum(1, t / .01) * np.exp(-t * 45) * .5
def snare():
    n = int(SR * .2); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) * .6 + bp(rng.standard_normal(n), 2500, .6) * np.exp(-t * 22) * 1.4)
def impact():
    n = int(SR * 2.4); t = np.arange(n) / SR
    boom = np.sin(2 * np.pi * np.cumsum(32 + 70 * np.exp(-t * 5)) / SR) * np.exp(-t * 1.4)
    return np.tanh(boom * 1.8 + lp(rng.standard_normal(n), 2500 * np.exp(-t * 2) + 150) * np.exp(-t * 2.5) * .7)
def riser(d):
    n = int(SR * d); k = np.linspace(0, 1, n)
    return lp(rng.standard_normal(n), 300 + 10000 * k ** 2.5) * k ** 2 * .8 + np.sin(2 * np.pi * np.cumsum(220 + 1500 * k ** 3) / SR) * k ** 3 * .25
def whoosh(d=.5):
    n = int(SR * d); k = np.linspace(0, 1, n); return lp(rng.standard_normal(n), 400 + 7000 * k ** 2) * np.sin(np.pi * k) ** 1.5

# ---------- music ----------
# B minor: Bm - G - D - A, one chord per bar (2 s)
PROG = [(35, [71, 74, 78]), (31, [67, 71, 74]), (38, [69, 74, 78]), (33, [69, 73, 76])]
chord = lambda t: PROG[int(t // 2) % 4]
def supersaw(notes, n, det=(-.012, -.006, 0, .006, .012)):
    L = np.zeros(n); R = np.zeros(n)
    for m in notes:
        for k, d in enumerate(det):
            s = saw(NOTE(m) * (1 + d), n, rng.random()); (L if k % 2 else R)[:] += s; (R if k % 2 else L)[:] += s * .5
    return np.stack([L, R], 1) / (len(notes) * len(det))
def stab(notes, d=.2, bright=1.0):
    n = int(SR * d); s = supersaw([m for m in notes] + [notes[0] + 12], n); f = 500 + 5000 * bright * np.exp(-np.arange(n) / SR * 16)
    e = ar(n, .002, .1); return np.stack([lp(s[:, 0], f), lp(s[:, 1], f)], 1) * e[:, None] * 1.6
def pad(notes, d, cut=2500):
    n = int(SR * d); s = supersaw(notes, n); t = np.arange(n) / SR; e = np.minimum(1, t / .4) * np.minimum(1, (d - t) / .4)
    return np.stack([lp(s[:, 0], cut), lp(s[:, 1], cut)], 1) * e[:, None] * .9
def bassn(m, d=.2):
    n = int(SR * d); s = saw(NOTE(m), n) * .7 + np.sin(2 * np.pi * NOTE(m) * np.arange(n) / SR) * .8
    f = 250 + 1500 * np.exp(-np.arange(n) / SR * 25); return np.tanh(lp(s, f) * 2) * ar(n, .003, .14) * .55
def lead(m, d, bright=1.0):
    n = int(SR * d); t = np.arange(n) / SR; vib = 1 + .004 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / .15)
    ph = np.cumsum(NOTE(m) * vib) / SR; s = (2 * (ph % 1) - 1) * .5 + np.sign(np.sin(2 * np.pi * ph * 1.0)) * .35 + (2 * ((ph * 2.004) % 1) - 1) * .2
    s = lp(s, (1800 + 4500 * np.exp(-t * 6)) * bright); e = np.minimum(1, t / .005) * np.where(t < d - .03, 1, np.maximum(0, (d - t) / .03)) * (.75 + .25 * np.exp(-t * 4))
    return s * e * .32
def chop(m, d=.13, vowel='ah'):
    n = int(SR * d); src = saw(NOTE(m), n); f1, f2 = (800, 1200) if vowel == 'ah' else (450, 850)
    s = bp(src, f1, 5) * 1.0 + bp(src, f2, 6) * .7 + bp(src, 2600, 8) * .3; return s * ar(n, .006, .07) * 1.3

# The hook: two bars, 16th steps (step, note, length)
HOOK_A = [(0, 78, 2), (2, 78, 1), (3, 76, 1), (4, 74, 2), (6, 71, 2), (8, 74, 1), (10, 76, 2), (12, 78, 3),
          (16, 81, 2), (18, 78, 1), (19, 76, 1), (20, 74, 2), (22, 76, 2), (24, 74, 1), (26, 71, 4)]
HOOK_B = HOOK_A[:8] + [(16, 83, 2), (18, 81, 2), (20, 78, 2), (22, 76, 2), (24, 78, 6)]
def hook(t0, t1, bright=1.0, g=1.0):
    t = t0; k = 0
    while t < t1 - 1e-6:
        for st, m, ln in (HOOK_A if k % 2 == 0 else HOOK_B):
            tt = t + st * S16
            if tt < t1: put(MU, tt, lead(m, ln * S16 * .95, bright), g, .15); put(MU, tt + .19, lead(m, ln * S16 * .9, bright * .6), g * .28, -.4)  # dotted-8th echo
        t += 4.0; k += 1

def drums(t0, t1, full=True, busy=False):
    t = t0
    while t < t1 - 1e-6:
        bi = int(round(t / B)); put(DR, t, kick(), 1.0); KICKS.append(t)
        if full:
            if bi % 2 == 1: put(DR, t, clap(), .55)
            put(DR, t + B / 2, hat(True), .22, .2)
            for s in range(4): put(DR, t + s * S16, shaker(), .28 if s % 2 else .14, -.35)
            if busy and bi % 4 == 3: put(DR, t + 3 * S16, snare(), .25)
        t += B
def music(t0, t1, chops=False, stabs=True):
    t = t0
    while t < t1 - 1e-6:
        bi = int(round(t / B)); root, notes = chord(t)
        for e8 in range(2): put(MU, t + e8 * B / 2, bassn(root + (12 if e8 else 0)), 1.0)
        if stabs: put(MU, t + B / 2, stab(notes), .5)
        if chops and bi % 4 in (1, 3): put(MU, t + 3 * S16, chop(notes[bi % 3] - 12 + 12, .12, 'ah' if bi % 8 < 4 else 'oh'), .35, .3 if bi % 2 else -.3)
        t += B

# 0-4 intro: hits on each word, filtered pad and hook teaser, riser
for h in (0, .5, 2, 2.5): put(DR, h, kick(), .9); put(DR, h, clap(), .4); KICKS.append(h)
for h in (1, 3): put(DR, h, impact(), .8); put(DR, h, kick(True), 1.0); KICKS.append(h)
put(MU, 0, pad(PROG[0][1], 2.0, 900), .9); put(MU, 2, pad(PROG[1][1], 2.0, 1300), .9)
hook(0, 3.75, bright=.35, g=.6)
put(DR, 2.75, riser(1.2), .55)
# 4-19 drop
put(DR, 4, impact(), .8); put(DR, 4, kick(True), 1.0)
drums(4, 19); music(4, 19); hook(4, 19)
for s in (7, 11, 15): put(DR, s - .45, whoosh(), .3)
# 19-22 vent: soft and filtered
put(MU, 19, pad(PROG[2][1], 2.0, 1100), 1.0); put(MU, 21, pad(PROG[3][1], 1.0, 1100), 1.0)
for t in (19, 20, 21): put(DR, t, kick(), .45); KICKS.append(t)
hook(19, 22, bright=.3, g=.35)
put(DR, 21.0, riser(1.0), .4)
# 22-25 back in, no hook; 25-35 full with chops
drums(22, 35, busy=True); music(22, 25, stabs=True); music(25, 35, chops=True); hook(25, 35)
for s in (22, 25, 29, 32, 35): put(DR, s - .45, whoosh(), .3)
for s in (25, 29, 32): put(DR, s, impact(), .35)
# 35-38 build: snare roll, riser, cut
drums(35, 36.5, busy=True); music(35, 36.5)
roll = [36.5 + i * .25 for i in range(2)] + [37 + i * .125 for i in range(4)]
for i, r in enumerate(roll): put(DR, r, snare(), .3 + i * .08)
put(DR, 36.0, riser(1.5), .6)
# 38-45 finale: impact, half-time then full, last stab
put(DR, 38, impact(), 1.0); put(DR, 38, kick(True), 1.0); KICKS.append(38)
put(MU, 38, pad(PROG[0][1], 2.0, 3000), 1.0)
hook(38, 40, bright=.8, g=.8)
drums(40, 44); music(40, 44); hook(40, 44)
put(DR, 42.5, impact(), .6)
put(MU, 44, stab([71, 74, 78], .9, 1.2), 1.2); put(DR, 44, kick(True), 1.0)

# side-chain pump on the music from every kick
sc = np.ones(N); tt = np.arange(N) / SR
for k in KICKS:
    i = int(k * SR); j = min(N, i + int(SR * .45)); sc[i:j] = np.minimum(sc[i:j], 1 - .55 * np.exp(-(tt[i:j] - k) / .11))
MU *= sc[:, None]
# filter the music during Vent Space
cut = np.full(N, 18000.0); a, b = int(18.9 * SR), int(22.1 * SR); cut[a:b] = 900
MU = np.stack([lp(MU[:, 0], cut), lp(MU[:, 1], cut)], 1)
mix = DR * .9 + MU * 1.0
mix = np.tanh(mix * 1.25) / np.tanh(1.25)
fade = np.ones(N); fade[-int(SR * 1.0):] = np.linspace(1, 0, int(SR * 1.0)); mix *= fade[:, None]
mix *= .92 / np.max(np.abs(mix))
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
print('ok')
