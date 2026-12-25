"""Renders the street speakers' carols (all public domain) and the choir's original song.
   Needs numpy (Blender's own Python has it) and FFMPEG set   ->  ../public/audio/*.mp3 and ../src/song.json (when each syllable is sung)"""
import json, os, subprocess, wave
import numpy as np
SR = 32000
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'public', 'audio')

FF = os.environ["FFMPEG"]  # full path of an ffmpeg program
rng = np.random.default_rng(7)
N = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
def midi(s):
    k = N[s[0]] + (1 if '#' in s else 0) - (1 if 'b' in s[1:] else 0)
    return 12 * (int(s[-1]) + 1) + k
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
CH = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10)}
def chord(c):
    r = N[c[0]] + (1 if '#' in c else 0)
    return r, CH[c[1:].replace('#', '')]

def env(n, a, r):
    e = np.ones(n); a = min(int(a * SR), n // 2); r = min(int(r * SR), n - a)
    if a: e[:a] = np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    if r: e[-r:] *= np.cos(np.linspace(0, np.pi / 2, r)) ** 2
    return e
class Mix:
    def __init__(s, sec): s.b = np.zeros(int(sec * SR))
    def add(s, t, x, g=1.0):
        i = max(0, int(t * SR)); x = x[:max(0, len(s.b) - i)]; s.b[i:i + len(x)] += x * g
def bell(f, d=1.6):
    t = np.arange(int(d * SR)) / SR
    return sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t * k) for r, a, k in ((1, 1, 2.6), (2.76, .4, 5), (5.4, .2, 9), (2, .25, 4)) if f * r < SR / 2.2)
def pluck(f, d=.5):
    t = np.arange(int(d * SR)) / SR
    return sum(np.sin(2 * np.pi * f * k * t) / k ** 1.6 * np.exp(-t * (3.5 + k)) for k in range(1, 7)) * env(len(t), .004, .05)
def horn(f, d, bright=1.0, vib=.004):
    t = np.arange(int(d * SR)) / SR
    ph = 2 * np.pi * f * (t + vib * np.sin(2 * np.pi * 5.2 * t) * np.clip((t - .25) * 3, 0, 1) / (2 * np.pi * 5.2))
    a = np.clip(t / .07, 0, 1)
    return sum(np.sin(k * ph) / k * np.exp(-k * (.55 - .3 * a) / bright) for k in range(1, 13) if f * k < SR / 2.3) * env(len(t), .03, .08)
def reed(f, d):
    t = np.arange(int(d * SR)) / SR
    return sum(np.sin(2 * np.pi * f * k * t) / k ** 1.25 for k in (1, 3, 5, 7, 9) if f * k < SR / 2.3) * env(len(t), .025, .06)
def string(f, d):
    t = np.arange(int(d * SR)) / SR
    return sum(np.sin(2 * np.pi * f * dt * k * t + rng.random() * 6) / k ** 1.5 for dt in (.997, 1, 1.004) for k in range(1, 7)) / 3 * env(len(t), .22, .3)
def noise(d, lo, hi, k):
    n = int(d * SR); X = np.fft.rfft(rng.standard_normal(n)); f = np.fft.rfftfreq(n, 1 / SR); X[(f < lo) | (f > hi)] = 0
    x = np.fft.irfft(X, n); return x / np.abs(x).max() * np.exp(-np.arange(n) / SR * k)
SLEIGH = noise(.16, 5200, 12000, 26); BRUSH = noise(.2, 1800, 7000, 20)
KICK = np.sin(2 * np.pi * 55 * np.arange(int(.25 * SR)) / SR) * np.exp(-np.arange(int(.25 * SR)) / SR * 16)

def room(x, wet=.2, d=1.5):
    n = int(d * SR); ir = rng.standard_normal(n) * np.exp(-np.arange(n) / SR * 4.6)
    ir[:int(.012 * SR)] = 0; ir = np.convolve(ir, np.ones(5) / 5, 'same'); ir /= np.sqrt((ir ** 2).sum())
    m = len(x) + n; w = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[:len(x)]
    return x + wet * w
def save(name, x):
    x = np.tanh(x / np.abs(x).max() * 1.5); x = x / np.abs(x).max() * .89
    p = os.path.join(HERE, name + '.wav')
    with wave.open(p, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype('<i2').tobytes())
    subprocess.run([FF, '-y', '-loglevel', 'error', '-i', p, '-ac', '1', '-b:a', '64k', os.path.join(OUT, name + '.mp3')], check=True); os.remove(p)
    print(name, round(len(x) / SR, 1), 's', os.path.getsize(os.path.join(OUT, name + '.mp3')) // 1024, 'KB')

def parse(s):  # "B4 1  D5 1.5 ..." -> [(midi, beats)]
    w = s.split(); return [(None if n == 'R' else midi(n), float(d)) for n, d in zip(w[::2], w[1::2])]
def below(m, c, k):
    """the k-th chord tone under the melody"""
    r, iv = chord(c); tones = [p for p in range(m - 1, m - 25, -1) if (p - r) % 12 in iv]; return tones[k]

def carol(name, bpm, per, mel, chords, lead, style, times=2):
    b = 60 / bpm; notes = parse(mel); beats = sum(d for _, d in notes)
    assert abs(beats - per * len(chords)) < 1e-6, (name, beats, per * len(chords))
    mix = Mix((beats * times + 3) * b + 1.5)
    for r in range(times):
        t0 = .15 + r * beats * b; at = 0
        for m, d in notes:
            if m:
                c = chords[min(len(chords) - 1, int(at / per + 1e-6))]; T = t0 + at * b; L = d * b
                for f, g in lead(r):
                    mix.add(T, f(hz(m), L), g)
                    if style != 'box': mix.add(T, f(hz(below(m, c, 0)), L), g * .5); mix.add(T, f(hz(below(m, c, 1)), L), g * .4)
                if r or style in ('box', 'swing'): mix.add(T, bell(hz(m + 12)), .16 if style != 'box' else .34)
            at += d
        for i, c in enumerate(chords):
            root, iv = chord(c); T = t0 + i * per * b; low = 36 + root if root >= 4 else 48 + root
            for q in range(per):
                Q = T + q * b
                if style == 'swing':
                    mix.add(Q, pluck(hz(low + (0, iv[2], 12, iv[1])[q % 4]), .55), .55)
                    if q % 2: mix.add(Q, BRUSH, .16); [mix.add(Q, pluck(hz(60 + (root + j) % 12), .22), .13) for j in iv]
                    mix.add(Q, SLEIGH, .13); mix.add(Q + b * .66, SLEIGH, .07)
                elif style == 'march':
                    mix.add(Q, horn(hz(low + (0 if q % 2 == 0 else iv[2])), b * .8, .6), .42)
                    mix.add(Q, SLEIGH, .1); mix.add(Q + b / 2, SLEIGH, .06)
                    if q % 2: mix.add(Q, BRUSH, .14)
                    else: mix.add(Q, KICK, .35)
                else:  # music box and strings
                    mix.add(Q, bell(hz(48 + (root + iv[q % 3]) % 12 + 12), 1.4), .13)
            if style == 'box':
                for j in iv[:3]: mix.add(T, string(hz(48 + (root + j) % 12), per * b * 1.08), .13)
                mix.add(T, string(hz(low), per * b * 1.08), .22)
    save(name, room(mix.b, .16 if style != 'box' else .3))

# ---- the carols
jv = 'D4 1 B4 1 A4 1 G4 1  D4 3 D4 .5 D4 .5  D4 1 B4 1 A4 1 G4 1  E4 4  E4 1 C5 1 B4 1 A4 1  F#4 4  D5 1 D5 1 C5 1 A4 1  B4 4 ' \
     'D4 1 B4 1 A4 1 G4 1  D4 4  D4 1 B4 1 A4 1 G4 1  E4 3 E4 1  E4 1 C5 1 B4 1 A4 1  D5 1 D5 1 D5 1 D5 1  E5 1 D5 1 C5 1 A4 1  G4 2 D5 2 '
jc = 'B4 1 B4 1 B4 2  B4 1 B4 1 B4 2  B4 1 D5 1 G4 1.5 A4 .5  B4 4  C5 1 C5 1 C5 1.5 C5 .5  C5 1 B4 1 B4 1 B4 .5 B4 .5  '
jingle = jv + jc + 'B4 1 A4 1 A4 1 B4 1  A4 2 D5 2 ' + jc + 'D5 1 D5 1 C5 1 A4 1  G4 4'
carol('jingle-bells', 176, 4, jingle, 'G G G C Am D7 D7 G G G G C Am D7 D7 G G G G G C G A7 D7 G G G G C G D7 G'.split(),
      lambda r: [(reed, .34)] if r == 0 else [(horn, .3), (reed, .12)], 'swing')
dl = 'D5 1.5 C5 .5 B4 1 A4 1  G4 1 A4 1 B4 1 G4 1  A4 .5 B4 .5 C5 .5 A4 .5 B4 1.5 A4 .5  G4 1 F#4 1 G4 2 '
deck = dl * 2 + 'A4 1.5 B4 .5 C5 1 A4 1  B4 1.5 C5 .5 D5 1 A4 1  B4 .5 C#5 .5 D5 1 E5 .5 F#5 .5 G5 1  F#5 1 E5 1 D5 2 ' + \
       'D5 1.5 C5 .5 B4 1 A4 1  G4 1 A4 1 B4 1 G4 1  E5 .5 E5 .5 E5 .5 E5 .5 D5 1.5 C5 .5  B4 1 A4 1 G4 2'
carol('deck-the-halls', 138, 2, deck, 'G G G G D7 G D7 G G G G G D7 G D7 G D7 D7 G D7 G Em A7 D G G G G C G D7 G'.split(), lambda r: [(horn, .34)], 'march', 3)
joy = 'D5 1 C#5 .75 B4 .25  A4 1.5 G4 .5  F#4 1 E4 1  D4 1.5 A4 .5  B4 1.5 B4 .5  C#5 1.5 C#5 .5  D5 1.5 D5 .5  D5 .5 C#5 .5 B4 .5 A4 .5  A4 .75 G4 .25 F#4 .5 D5 .5  ' \
      'D5 .5 C#5 .5 B4 .5 A4 .5  A4 .75 G4 .25 F#4 .5 F#4 .5  F#4 .5 F#4 .5 F#4 .5 F#4 .25 G4 .25  A4 1.5 G4 .25 F#4 .25  E4 .5 E4 .5 E4 .5 E4 .25 F#4 .25  G4 1.5 F#4 .25 E4 .25  ' \
      'D4 .5 D5 1 B4 .5  A4 .75 G4 .25 F#4 .5 G4 .5  F#4 1 E4 1  D4 2'
carol('joy-to-the-world', 92, 2, joy, 'D D A7 D G A7 D D D D D D D A7 A7 D D A7 D'.split(), lambda r: [(horn, .36)], 'march', 2)
sn = 'G4 1.5 A4 .5 G4 1  E4 3  G4 1.5 A4 .5 G4 1  E4 3  D5 2 D5 1  B4 3  C5 2 C5 1  G4 3 ' + 'A4 2 A4 1  C5 1.5 B4 .5 A4 1  G4 1.5 A4 .5 G4 1  E4 3 ' * 2 + \
     'D5 2 D5 1  F5 1.5 D5 .5 B4 1  C5 3  E5 3  C5 1.5 G4 .5 E4 1  G4 1.5 F4 .5 D4 1  C4 3  R 3'
carol('silent-night', 92, 3, sn, 'C C C C G7 G7 C C F F C C F F C C G7 G7 C C C G7 C C'.split(), lambda r: [(string, .3)], 'box')

# ---- the choir: an original song, sung on open vowels that follow the words
FORM = {'a': ((760, 1), (1180, .6), (2600, .25), (3300, .12)), 'e': ((520, 1), (1850, .5), (2550, .3), (3400, .12)), 'i': ((310, 1), (2200, .42), (2950, .3), (3500, .12)),
        'o': ((480, 1), (880, .55), (2500, .13), (3200, .07)), 'u': ((340, 1), (780, .35), (2300, .08), (3100, .05))}
def voice(f, d, v, hiss):
    n = int(d * SR); t = np.arange(n) / SR; out = np.zeros(n)
    for _ in range(3):
        det = 1 + rng.normal(0, .0035); rate = 5 + rng.random(); late = rng.random() * .03
        ph = 2 * np.pi * f * det * (t - .006 * np.sin(2 * np.pi * rate * t + rng.random() * 6) * np.clip((t - .15) * 3, 0, 1) / rate) + rng.random() * 6
        x = np.zeros(n)
        for k in range(1, int(4200 / f) + 1):
            a = sum(g * np.exp(-((k * f - F) / (90 + F * .06)) ** 2) for F, g in FORM[v]) + .05 / k
            x += a / k ** .35 * np.sin(k * ph)
        s = int(late * SR); out[s:] += x[:n - s] if s else x
    out *= env(n, .05, .1)
    if hiss: h = noise(.09, 4500, 9500, 18); out[:len(h)] += h[:n] * .5
    return out
S = lambda s: s.split()
V = [('Am F', 'E4 G4 A4 A4 G4 E4 F4'), ('C G', 'E4 G4 C5 C5 B4 A4 G4'), ('Am F', 'A4 A4 C5 C5 B4 G4 A4'), ('C G', 'G4 E4 G4 A4 G4 E4 D4')]
C = [('F G', 'A4 C5 C5 C5 D5 C5 A4 B4'), ('C Am', 'G4 G4 C5 C5 B4 G4 A4'), ('F G', 'A4 A4 C5 C5 D5 C5 B4'), ('C C', 'G4 E4 G4 E4 D4 C4 D4 C4')]
O = [('F G', 'A4 A4 C5 C5 B4 A4 G4'), ('C C', 'G4 E4 G4 E4 D4 C4 D4 C4')]
R7 = [0, .5, 1, 2, 2.5, 3, 4]; R8a = [0, 1, 1.5, 2, 2.5, 3, 3.5, 4]; R8b = [0, .5, 1, 1.5, 2, 2.5, 3, 4]
verse1 = ['Pa- per stars a- bove the street|e e a a o u i', 'Yel- low win- dows, fro- zen feet|e o i o o e i', 'You were laugh- ing at the sky|u e a i a u a', 'Catch- ing snow- flakes drift- ing by|a i o e i i a']
chorus = ['Oh, the night it snowed on our town|o u a i o o a a', 'Eve- ry light came float- ing down|e i a e o i a', 'Sing it once and sing it slow|i i o a i i o', "I'll re- mem- ber you in the snow|a i e e u i u o"]
verse2 = ['Foot- prints go- ing side by side|u i o i a a a', 'Half the ci- ty came out- side|a u i i e a a', 'Warm your hands and hum a- long|o o a a o a o', 'Eve- ry- bo- dy learns this song|e i o i e i o']
outro = ["When the win- ter's long a- go|e u i e o a o", chorus[3]]
bpm = 100; b = 60 / bpm; t0 = 8 * b; timing = []; mix = Mix((8 + 4 * 32 + 16 + 8) * b + 2)
def pad(T, c, d=4):
    root, iv = chord(c); low = 36 + root if root >= 4 else 48 + root
    for j in iv: mix.add(T, string(hz(60 + (root + j) % 12), d * b * 1.05), .5)
    for q in range(d):
        mix.add(T + q * b, pluck(hz(low), .5), 1.6 if q in (0, 2) else 0)
        mix.add(T + (q + .5) * b, bell(hz(72 + (root + iv[q % 3]) % 12), 1.0), .35)
        mix.add(T + q * b, SLEIGH, .4); mix.add(T + (q + .5) * b, SLEIGH, .2)
        mix.add(T + q * b, KICK if q % 2 == 0 else BRUSH, 1.1 if q % 2 == 0 else .5)
for i, c in enumerate(('F', 'G')): pad(i * 4 * b, c)
at = 8
for lines, tune in ((verse1, V), (chorus, C), (verse2, V), (chorus, C), (outro, O)):
    for text, (cs, ns) in zip(lines, tune):
        words, vow = text.split('|'); words = S(words); vow = S(vow); ns = [midi(x) for x in S(ns)]; cs = S(cs)
        rh = R7 if len(words) == 7 else R8a if words[0] == 'Oh,' else R8b
        assert len(words) == len(vow) == len(ns) == len(rh), text
        for i, c in enumerate(cs): pad((at + i * 4) * b, c)
        last = lines is outro and text is outro[-1]
        for i, (w, v, m, r) in enumerate(zip(words, vow, ns, rh)):
            L = ((rh[i + 1] - r) if i + 1 < len(rh) else (7 if last else 3)) * b; T = (at + r) * b; c = cs[min(1, int(r // 4))]
            hiss = w[0].lower() in 'sc' and v
            mix.add(T, voice(hz(m), L, v, hiss), 1.15)
            for k, g in ((0, .55), (1, .45)): mix.add(T, voice(hz(below(m, c, k)), L, v, False), g)
            mix.add(T, voice(hz(48 + chord(c)[0] if chord(c)[0] < 5 else 36 + chord(c)[0]), L, v, False), .55)
        timing.append({'at': round(at * b, 3), 'end': round((at + 8) * b, 3), 'words': [[w, round((at + r) * b, 3)] for w, r in zip(words, rh)]}); at += 8
pad(at * b, 'C')
save('the-night-it-snowed', room(mix.b, .3, 1.9))
json.dump({'title': 'The Night It Snowed', 'lines': timing}, open(os.path.join(HERE, '..', 'src', 'song.json'), 'w'))
