# Original soundtrack for the TIMU launch reel: 120 BPM, 45 s, synthesised from scratch (no samples).
import numpy as np, wave, sys
SR = 44100; DUR = 45.0; N = int(SR * DUR); BEAT = 0.5
rng = np.random.default_rng(7)
L = np.zeros(N); R = np.zeros(N)

def lp(x, cut):
    """One-pole low-pass; cut may be a number or an array of Hz."""
    cut = np.broadcast_to(np.asarray(cut, float), x.shape)
    a = 1 - np.exp(-2 * np.pi * cut / SR); y = np.empty_like(x); s = 0.0
    for i in range(len(x)): s += a[i] * (x[i] - s); y[i] = s
    return y
def hp(x, cut): return x - lp(x, cut)
def add(t, sig, gain=1.0, pan=0.0):
    i = int(t * SR); j = min(N, i + len(sig))
    if i >= N or j <= i: return
    s = sig[:j - i] * gain
    L[i:j] += s * np.sqrt((1 - pan) / 2) * 1.414; R[i:j] += s * np.sqrt((1 + pan) / 2) * 1.414
def env(n, a, d): t = np.arange(n) / SR; return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d)

def kick(big=False):
    n = int(SR * (0.9 if big else 0.45)); t = np.arange(n) / SR
    f = 45 + 140 * np.exp(-t * 28); ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) * np.exp(-t * (3.2 if big else 7)) + 0.3 * np.sin(ph * 2) * np.exp(-t * 30)
    click = rng.standard_normal(n) * np.exp(-t * 400) * 0.25
    return np.tanh((s + click) * 1.6)
def clap():
    n = int(SR * 0.3); t = np.arange(n) / SR; x = rng.standard_normal(n)
    e = sum(np.exp(-np.maximum(0, t - o) * 60) * (t >= o) for o in (0, .011, .023)) * np.exp(-t * 9)
    return hp(lp(x * e, 5000), 900) * 1.4
def hat(open_=False):
    n = int(SR * (0.25 if open_ else 0.06)); t = np.arange(n) / SR
    return hp(rng.standard_normal(n), 7000) * np.exp(-t * (14 if open_ else 70))
def impact():
    n = int(SR * 2.2); t = np.arange(n) / SR
    boom = np.sin(2 * np.pi * np.cumsum(30 + 60 * np.exp(-t * 6)) / SR) * np.exp(-t * 1.6)
    crack = lp(rng.standard_normal(n), 3000 * np.exp(-t * 2) + 200) * np.exp(-t * 3)
    return np.tanh(boom * 1.5 + crack * 0.8)
def whoosh(d=0.55, up=True):
    n = int(SR * d); k = np.linspace(0, 1, n); cut = 300 + 7000 * (k ** 2 if up else (1 - k) ** 2)
    return lp(rng.standard_normal(n), cut) * np.sin(np.pi * k) ** 1.5
def riser(d):
    n = int(SR * d); k = np.linspace(0, 1, n)
    noise = lp(rng.standard_normal(n), 400 + 9000 * k ** 2) * k ** 2
    tone = np.sin(2 * np.pi * np.cumsum(200 + 900 * k ** 2) / SR) * k ** 3 * 0.35
    return noise + tone
def saw(f, n): t = np.arange(n) / SR; return 2 * ((t * f) % 1) - 1
NOTE = lambda m: 440 * 2 ** ((m - 69) / 12)
# A minor: Am - F - C - G, one chord per bar (2 s)
PROG = [(45, [57, 60, 64]), (41, [57, 60, 65]), (48, [55, 60, 64]), (43, [55, 59, 62])]
def chord_at(t): return PROG[int(t // 2) % 4]
def stab(notes, d=0.22):
    n = int(SR * d); s = sum(saw(NOTE(m) * (1 + det), n) for m in notes for det in (-.004, .004))
    return lp(s, 600 + 4000 * np.exp(-np.arange(n) / SR * 18)) * env(n, .003, .09) * 0.18
def pad(notes, d):
    n = int(SR * d); t = np.arange(n) / SR
    s = sum(np.sin(2 * np.pi * NOTE(m) * (1 + det) * t) for m in notes for det in (-.003, 0, .003))
    a = np.minimum(1, t / 0.6) * np.minimum(1, (d - t) / 0.6); return s * a * 0.05
def bass(m, d=0.24):
    n = int(SR * d); s = saw(NOTE(m), n) * 0.6 + np.sin(2 * np.pi * NOTE(m) * np.arange(n) / SR)
    return np.tanh(lp(s, 380) * 1.8) * env(n, .004, .16) * 0.5

def groove(a, b, busy=False, soft=False):
    t = a
    while t < b - 1e-6:
        bi = int(round(t / BEAT))
        if not soft or bi % 2 == 0: add(t, kick(), 0.9 if not soft else 0.55)
        if not soft:
            if bi % 2 == 1: add(t, clap(), 0.55)
            add(t + BEAT / 2, hat(), 0.22, 0.3)
            if busy: add(t + BEAT / 4, hat(), 0.12, -0.3); add(t + 3 * BEAT / 4, hat(), 0.12, -0.3)
            if bi % 4 == 3: add(t + BEAT / 2, hat(True), 0.15, 0.2)
            root, notes = chord_at(t)
            add(t + BEAT / 2, bass(root + 12 if bi % 2 else root), 1.0)
            add(t + 3 * BEAT / 4, bass(root), 0.6)
            if bi % 2 == 1: add(t + BEAT / 2, stab(notes), 1.0, 0.25 if bi % 4 == 1 else -0.25)
        t += BEAT

# 0-4 hook: hits on every word, drone, riser into the drop
for h in (0, .5, 2, 2.5): add(h, kick(), 1.0); add(h, clap(), .35)
for h in (1, 3): add(h, impact(), 0.9); add(h, kick(True), 1.0)
add(0, pad([45, 57, 64], 4.0), 1.4)
add(3.0, riser(1.0), 0.5)
# 4-19 main groove (big hit on the logo)
add(4, impact(), 0.9); add(4, kick(True), 1.0)
groove(4, 19)
for b in range(2, 10): add(b * 2, pad(chord_at(b * 2)[1], 2.0), 1.0)
# 19-22 vent: calm, soft kick and pads only
for t0 in (19, 21): add(t0, pad(chord_at(t0)[1] + [69], 2.2), 1.6)
groove(19, 22, soft=True)
# 22-35 groove again, busier from 25
groove(22, 25); groove(25, 35, busy=True)
for b in range(11, 18): add(b * 2, pad(chord_at(b * 2)[1], 2.0), 0.9)
for h in (25, 29, 32): add(h, impact(), 0.45)
# 35-38 build: everything's new, snare roll, riser, half-beat of silence
groove(35, 37, busy=True)
roll = [37 + i * .125 for i in range(4)]
for i, r in enumerate(roll): add(r, clap(), 0.3 + i * .1)
add(36.0, riser(1.5), 0.6)
# whooshes into each scene
for s in (7, 11, 15, 19, 22, 25, 29, 32, 35): add(s - 0.45, whoosh(), 0.35, 0.0)
# 38-45 reveal
add(38, impact(), 1.0); add(38, kick(True), 1.0)
add(38, pad([45, 57, 60, 64, 69], 7.0), 1.6)
for t in np.arange(40, 44, BEAT): add(t, kick(), 0.7); add(t + .25, hat(), .15)
add(40, impact(), 0.5)
for h in (41.5, 42.0): add(h, clap(), 0.4)
add(42.5, impact(), 0.9); add(42.5, kick(True), 1.0)
add(43.2, stab([69, 72, 76], 0.6), 2.0)

mix = np.stack([L, R], 1)
mix = np.tanh(mix * 1.1)  # gentle glue
fade = np.ones(N); fade[-int(SR * 1.2):] = np.linspace(1, 0, int(SR * 1.2)); mix *= fade[:, None]
mix *= 0.89 / np.max(np.abs(mix))
with wave.open(sys.argv[1], 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype('<i2').tobytes())
print('ok', np.max(np.abs(mix)))
