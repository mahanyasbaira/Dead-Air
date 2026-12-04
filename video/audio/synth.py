"""Original music bed and sound effects for the demo, synthesized from scratch (no samples, no licences).
Writes public/music/bed.wav and public/sfx/*.wav. Run: python3 audio/synth.py"""
import numpy as np, wave, os
from scipy.signal import butter, lfilter

SR = 44100
LEN = 165.0
BPM = 96
BEAT = 60 / BPM
BAR = 4 * BEAT
MISS = 38.4          # the missed 11:24 message lands on screen here
rng = np.random.default_rng(971708861)

def t(n): return np.arange(n) / SR
def lp(x, f, o=2): b, a = butter(o, f / (SR / 2)); return lfilter(b, a, x)
def hp(x, f, o=2): b, a = butter(o, f / (SR / 2), 'high'); return lfilter(b, a, x)
def env(n, a, r):
    e = np.ones(n); na = max(1, int(a * SR)); nr = max(1, int(r * SR))
    e[:na] = np.linspace(0, 1, na); e[-nr:] *= np.linspace(1, 0, nr); return e
def midi(m): return 440 * 2 ** ((m - 69) / 12)
def saw(f, n, det=0.0):
    ph = np.cumsum(np.full(n, f * (1 + det)) / SR); return 2 * (ph % 1) - 1

N = int(LEN * SR)
L = np.zeros(N); R = np.zeros(N)
def add(sig, start, gl=1.0, gr=None):
    i = int(start * SR); j = min(N, i + len(sig))
    if j <= i: return
    L[i:j] += sig[:j - i] * gl; R[i:j] += sig[:j - i] * (gl if gr is None else gr)

# A minor, F, C, G: warm and a little uneasy
CHORDS = [[57, 60, 64], [53, 57, 60], [48, 55, 60], [55, 59, 62]]
ROOTS = [45, 41, 36, 43]

def level(s):
    """Section intensity 0..1 over the film."""
    if s < 5: return 0.25
    if s < 15: return 0.45
    if s < MISS: return 0.8
    if s < MISS + 2 * BAR: return 0.15   # everything drops out after the miss
    if s < 95: return 0.75
    if s < 135: return 0.9
    if s < 155: return 1.0
    return 0.5

# Pad: detuned saws, slow filter
bar_n = int(BAR * SR)
nbars = int(LEN / BAR) + 1
for b in range(nbars):
    s0 = b * BAR
    ch = CHORDS[b % 4]
    n = bar_n + int(0.4 * SR)
    pad = sum(saw(midi(m), n, d) for m in ch for d in (-0.004, 0.0, 0.005)) / 9
    pad = lp(pad, 900 + 900 * level(s0)) * env(n, 0.35, 0.5)
    add(pad * 0.16, s0, 0.9, 1.0)
    # sub bass on the root
    if level(s0) > 0.3:
        sub = np.sin(2 * np.pi * midi(ROOTS[b % 4]) * t(bar_n)) * env(bar_n, 0.02, 0.2)
        add(sub * 0.22 * level(s0), s0)

# Drums from 15 s
def kick():
    n = int(0.35 * SR); tt = t(n)
    f = 45 + 90 * np.exp(-tt * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 9)
def hat(dec=40):
    n = int(0.08 * SR); return hp(rng.standard_normal(n), 7000) * np.exp(-t(n) * dec)
def snare():
    n = int(0.25 * SR); tt = t(n)
    return (hp(rng.standard_normal(n), 1500) * 0.6 + np.sin(2 * np.pi * 190 * tt) * 0.5) * np.exp(-tt * 18)
K, H, S = kick(), hat(), snare()
s = 15.0
while s < LEN - 4:
    lv = level(s)
    if lv >= 0.7:
        for k in range(4):
            bt = s + k * BEAT
            if k in (0, 2): add(K * 0.5 * lv, bt)
            if k in (1, 3) and lv >= 0.85: add(S * 0.18, bt)
            add(H * 0.06, bt + BEAT / 2, 0.7, 1.0)
            if lv >= 0.9: add(H * 0.035, bt + BEAT / 4, 1.0, 0.6); add(H * 0.035, bt + 3 * BEAT / 4, 1.0, 0.6)
    s += BAR

# Pluck arpeggio over the Night Desk and Kiro stretches
def pluck(f):
    n = int(0.4 * SR); tt = t(n)
    return lp(saw(f, n), 2500) * np.exp(-tt * 9)
s = 15.0; step = BEAT / 2; i = 0
while s < 155:
    lv = level(s)
    if lv >= 0.75:
        b = int(s / BAR) % 4
        m = CHORDS[b][i % 3] + 12
        pan = 0.6 + 0.4 * ((i % 2) * 2 - 1) * 0.5
        add(pluck(midi(m)) * 0.07, s, pan, 1.2 - pan)
    s += step; i += 1

# Tension drone + riser into the miss
n = int(2 * BAR * SR)
drone = lp(saw(midi(33), n) + saw(midi(33), n, 0.01), 300) * env(n, 0.1, 1.5)
add(drone * 0.2, MISS)
def riser(dur):
    n = int(dur * SR); tt = t(n)
    noise = hp(rng.standard_normal(n), 2000) * (tt / dur) ** 2
    tone = np.sin(2 * np.pi * np.cumsum(200 + 1200 * (tt / dur) ** 2) / SR) * (tt / dur) ** 2
    return (noise * 0.4 + tone * 0.3) * env(n, 0.01, 0.05)
add(riser(2.5) * 0.25, MISS - 2.5)

# Global fade in/out, soft limiter
fade = np.ones(N); fade[:int(1.5 * SR)] = np.linspace(0, 1, int(1.5 * SR)); fade[-int(5 * SR):] = np.linspace(1, 0, int(5 * SR))
L *= fade; R *= fade

def write(path, l, r=None, peak=0.5):
    r = l if r is None else r
    st = np.stack([l, r], 1)
    st = np.tanh(st * 1.2)
    st = st / (np.abs(st).max() + 1e-9) * peak
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with wave.open(path, 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((st * 32767).astype('<i2').tobytes())

here = os.path.dirname(os.path.abspath(__file__))
pub = os.path.join(here, '..', 'public')
write(os.path.join(pub, 'music', 'bed.wav'), L, R, peak=0.45)

# Sound effects
def click():
    n = int(0.05 * SR); tt = t(n)
    return (np.sin(2 * np.pi * 2200 * tt) * 0.6 + hp(rng.standard_normal(n), 3000) * 0.4) * np.exp(-tt * 140)
def whoosh(d=0.45):
    n = int(d * SR); tt = t(n); x = rng.standard_normal(n)
    out = np.zeros(n); seg = 512
    for k in range(0, n, seg):
        f = 400 + 5000 * np.sin(np.pi * k / n); out[k:k + seg] = lp(x[k:k + seg], min(f, 18000))
    return out * np.sin(np.pi * tt / d) ** 2
def impact():
    n = int(1.2 * SR); tt = t(n)
    f = 40 + 120 * np.exp(-tt * 12)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 3.5) + lp(rng.standard_normal(n), 800) * np.exp(-tt * 10) * 0.5
def glitch():
    n = int(0.5 * SR); tt = t(n)
    x = np.sign(np.sin(2 * np.pi * 330 * tt * (1 + 3 * (tt % 0.07)))) * 0.5 + rng.standard_normal(n) * 0.3
    gate = (np.floor(tt * 40) % 3 != 1).astype(float)
    return np.round(x * gate * 6) / 6 * env(n, 0.002, 0.05)
def ping():
    n = int(0.7 * SR); tt = t(n)
    return (np.sin(2 * np.pi * 1318.5 * tt) * np.exp(-tt * 7) + np.sin(2 * np.pi * 1760 * np.maximum(tt - 0.09, 0)) * np.exp(-np.maximum(tt - 0.09, 0) * 7) * (tt > 0.09))
def pop():
    n = int(0.12 * SR); tt = t(n)
    return np.sin(2 * np.pi * np.cumsum(900 - 500 * tt / 0.12) / SR) * np.exp(-tt * 35)
for name, sig, pk in [('click', click(), 0.5), ('whoosh', whoosh(), 0.45), ('impact', impact(), 0.8),
                      ('glitch', glitch(), 0.45), ('ping', ping(), 0.5), ('pop', pop(), 0.45), ('riser', riser(1.5), 0.5)]:
    write(os.path.join(pub, 'sfx', name + '.wav'), sig, peak=pk)
print('ok')
