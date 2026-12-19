# בונה את "בועת מסטיק" כקובץ Lottie על תבנית הכפתור: assets/lottie/gum.json
# וגם את הצלילים שלה: assets/oba/gum_blow.mp3 (ניפוח) ו-assets/oba/gum_pop.mp3 (פיצוץ).
#
# שני שלבים:
#   שלב 1 (לחיצה על הכפתור): בועה ורודה ושקופה מתנפחת מהכפתור בכמה נשיפות, ואז מתנודדת בעדינות ומחכה
#   שלב 2 (לחיצה על הבועה): "פופ". הבועה נקרעת, חתיכות מסטיק עפות לעבר המסך ונוחתות עליו
#            (הצל של כל חתיכה מתקרב אליה עד שהיא נוחתת), והקרום קורס על הכפתור. אחר כך הכל נמשך
#            בחזרה לכפתור, כמו מסטיק גמיש.
#
# פריימים (30 בשנייה): 0-36 ניפוח | 36-96 לולאת המתנה | 100-161 פיצוץ וחזרה לכפתור
# הקנבס 900x900, הכפתור בקוטר 200 במרכז (450,450). בשכבה באפליקציה: w=4.5.
# הפריים הראשון והאחרון הם בדיוק הכפתור במנוחה.
#
# הרצה: python3 tools/lottie_gum.py   (צריך numpy, ו-ffmpeg לצלילים)
import json, os, math, subprocess, wave
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FR, W, C = 30, 900, 450
INTRO, LOOP_END, POP, END = 36, 96, 100, 160
OP = END + 1
f = lambda sec: round(sec * FR, 2)
P = POP / FR  # שנייה של הפיצוץ

# ---------- Lottie helpers ----------
def st(v): return {'a': 0, 'k': v}
def hexrgb(h): return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
EASE = {'out': ({'x': [0.15], 'y': [0.85]}, {'x': [0.3], 'y': [1]}), 'inout': ({'x': [0.45], 'y': [0]}, {'x': [0.55], 'y': [1]}),
        'in': ({'x': [0.55], 'y': [0]}, {'x': [0.85], 'y': [0.5]}), 'linear': ({'x': [0], 'y': [0]}, {'x': [1], 'y': [1]})}
def kf(points):
    """points: [(frame, value, ease)]; ease 'hold' = נשאר עד הנקודה הבאה ואז קופץ"""
    k = []
    for n, (t, v, e) in enumerate(points):
        item = {'t': t, 's': v if isinstance(v, list) else [v]}
        if n < len(points) - 1:
            if e == 'hold': item['h'] = 1
            else: item['o'], item['i'] = EASE[e or 'linear']
        k.append(item)
    return {'a': 1, 'k': k}
def tr(p=(0, 0), r=0):
    return {'ty': 'tr', 'p': st(list(p)), 'a': st([0, 0]), 's': st([100, 100]), 'r': st(r), 'o': st(100), 'sk': st(0), 'sa': st(0)}
def group(name, items, p=(0, 0), r=0): return {'ty': 'gr', 'nm': name, 'it': items + [tr(p, r)]}
def path(pts, closed=True):
    p = np.asarray(pts, float); n = len(p); v, ii, oo = [], [], []
    for k in range(n):
        a = p[k - 1] if (closed or k > 0) else p[k]
        b = p[(k + 1) % n] if (closed or k < n - 1) else p[k]
        t = (b - a) / 6
        v.append([round(float(p[k][0]), 2), round(float(p[k][1]), 2)])
        oo.append([round(float(t[0]), 2), round(float(t[1]), 2)]); ii.append([round(float(-t[0]), 2), round(float(-t[1]), 2)])
    return {'ty': 'sh', 'ks': st({'c': closed, 'v': v, 'i': ii, 'o': oo})}
def fill(color, alpha=1.0): return {'ty': 'fl', 'c': st(hexrgb(color) + [1]), 'o': st(alpha * 100), 'r': 1}
def stroke(color, width, alpha=1.0): return {'ty': 'st', 'c': st(hexrgb(color) + [1]), 'o': st(alpha * 100), 'w': st(width), 'lc': 2, 'lj': 2}
def grad(kind, s, e, stops):
    """stops: [(offset, color, alpha)]"""
    cols, alph = [], []
    for o, c, a in stops: cols += [o] + hexrgb(c); alph += [o, a]
    g = {'ty': 'gf', 't': kind, 'o': st(100), 'r': 1, 's': st(list(s)), 'e': st(list(e)), 'g': {'p': len(stops), 'k': st(cols + alph)}}
    if kind == 2: g.update(h=st(0), a=st(0))
    return g
def ellipse(cx, cy, rx, ry, rot, color, alpha):
    return group('ברק', [{'ty': 'el', 'p': st([0, 0]), 's': st([2 * rx, 2 * ry]), 'd': 1}, fill(color, alpha)], (cx, cy), rot)
def layer(name, shapes, ind, anchor, **ks_extra):
    ks = {'o': st(100), 'r': st(0), 'p': st([anchor[0], anchor[1], 0]), 'a': st([anchor[0], anchor[1], 0]), 's': st([100, 100, 100])}
    ks.update(ks_extra)
    return {'ddd': 0, 'ind': ind, 'ty': 4, 'nm': name, 'sr': 1, 'ks': ks, 'ao': 0, 'shapes': shapes, 'ip': 0, 'op': OP, 'st': 0, 'bm': 0}
sc = lambda v, w=None: [v, v if w is None else w, 100]

def noise1d(rng, n, octaves=((3, 1.0), (7, 0.5), (13, 0.25))):
    t = np.linspace(0, 2 * math.pi, n, endpoint=False); v = np.zeros(n)
    for k, a in octaves:
        for _ in range(2): v += a * rng.uniform(-1, 1) * np.sin(k * t + rng.uniform(0, 6.28))
    return v

# ---------- the bubble ----------
rng = np.random.default_rng(3)
BX, BY, R = C + 6, C - 34, 232
n = 64; t = np.linspace(0, 2 * math.pi, n, endpoint=False)
r = R * (1 + 0.018 * noise1d(rng, n, ((2, 1), (3, 0.6), (5, 0.3))))
bubble_pts = np.c_[BX + r * np.cos(t), BY + r * np.sin(t) * 0.97]
items = []
# rim light at the bottom right
a0, a1 = math.radians(15), math.radians(75)
arc = [(BX + R * 0.93 * math.cos(a), BY + R * 0.93 * math.sin(a)) for a in np.linspace(a0, a1, 8)]
items.append(group('אור בשוליים', [path(arc, closed=False), stroke('#FFD6E7', 7, 0.55)]))
# window reflection and a small sparkle
hx, hy = BX - R * 0.42, BY - R * 0.5
win = [(hx - 58, hy + 38), (hx - 50, hy - 8), (hx - 12, hy - 48), (hx + 44, hy - 58), (hx + 20, hy - 28), (hx - 14, hy + 10), (hx - 42, hy + 52)]
items.append(ellipse(hx + 62, hy - 34, 10, 6, -30, '#FFFFFF', 0.8))
items.append(group('השתקפות', [path(win), grad(1, (hx - 58, hy - 58), (hx + 20, hy + 40), [(0, '#FFFFFF', 0.85), (1, '#FFFFFF', 0.05)])]))
# thinner, lighter patches in the film
for k in range(5):
    a = rng.uniform(0, 6.28); rr = rng.uniform(0.25, 0.7) * R
    px, py = BX + rr * math.cos(a), BY + rr * math.sin(a)
    m = 24; tt = np.linspace(0, 2 * math.pi, m, endpoint=False)
    s = rng.uniform(28, 70); q = s * (1 + 0.25 * noise1d(rng, m, ((2, 1), (3, .5))))
    rot = math.radians(rng.uniform(-40, 40))
    xs, ys = q * np.cos(tt) * 1.4, q * np.sin(tt) * 0.8
    pts = np.c_[px + xs * math.cos(rot) - ys * math.sin(rot), py + xs * math.sin(rot) + ys * math.cos(rot)]
    items.append(group('קרום דק', [path(pts), fill('#FFE3EF', 0.13)]))
items.append(group('בועה', [path(bubble_pts), grad(2, (BX - 40, BY - 50), (BX - 40 + R * 1.15, BY - 50),
                    [(0, '#F9B9D3', 0.55), (0.62, '#F29BC0', 0.68), (0.9, '#E879AA', 0.86), (1, '#D9659A', 0.95)])]))
# blown in three puffs, then a gentle wobble while waiting (frames 36-96 loop seamlessly), gone at the pop
bubble_s = kf([(0, sc(18), 'out'), (12, sc(55), 'inout'), (16, sc(57), 'out'), (24, sc(84), 'inout'), (27, sc(85), 'out'), (34, sc(101.5), 'inout'),
               (INTRO, sc(100), 'inout'), (51, sc(101.6, 98.9), 'inout'), (66, sc(99.2, 101.2), 'inout'), (81, sc(100.8, 99.4), 'inout'), (LOOP_END, sc(100), None)])
bubble_o = kf([(0, 0, 'linear'), (3, 100, 'hold'), (POP - 0.01, 100, 'hold'), (POP, 0, None)])
L_bubble = layer('בועה', items, 40, (C, C), s=bubble_s, o=bubble_o)
# soft shadow of the bubble on the surface
sh = group('צל הבועה', [{'ty': 'el', 'p': st([0, 0]), 's': st([R * 1.7, R * 0.44]), 'd': 1},
                        grad(2, (0, 0), (R * 0.85, 0), [(0, '#6B2B47', 0.16), (1, '#6B2B47', 0)])], (BX + 30, BY + R * 0.98))
L_bshadow = layer('צל בועה', [sh], 95, (C, C), s=bubble_s, o=bubble_o)

# ---------- after the pop: pieces flung at the screen ----------
rng = np.random.default_rng(5)
def torn(px, py, size, ang, stretch=1.0, jag=0.22):
    m = 40; tt = np.linspace(0, 2 * math.pi, m, endpoint=False)
    q = size * (1 + 0.35 * noise1d(rng, m, ((2, 1), (3, .6), (5, .4))) + jag * rng.uniform(-1, 1, m))
    x = q * np.cos(tt) * stretch; y = q * np.sin(tt)
    ca, sa = math.cos(ang), math.sin(ang)
    return np.c_[px + x * ca - y * sa, py + x * sa + y * ca]
pieces = []
for i in range(11):
    side = rng.random() < 0.7
    a = rng.normal(-0.6, 0.9) if side else rng.uniform(0, 6.28)
    dist = rng.uniform(150, 330)
    size = rng.uniform(8, 30) * (1.2 if dist < 220 else 0.8)
    px, py = C + dist * math.cos(a), C + dist * math.sin(a) * 0.95
    pieces.append((px, py, torn(px, py, size, a, rng.uniform(1.1, 1.8)), a, dist))

GUM = (2, (0, 0), (0, 0), None)
def gum_fill(pts):
    lo, hi = pts.min(0), pts.max(0); w = hi - lo
    return grad(1, (lo[0] + 0.15 * w[0], lo[1]), (lo[0] + 0.7 * w[0], hi[1]), [(0, '#F6A9C9', 0.93), (1, '#DE6E9F', 0.93)])

Lp, Ls = [], []
for i, (px, py, pts, a, dist) in enumerate(pieces):
    lo, hi = pts.min(0), pts.max(0); w = hi - lo
    hl = ellipse(lo[0] + w[0] * 0.32, lo[1] + w[1] * 0.3, max(2, w[0] * 0.13), max(1.5, w[1] * 0.07), -30, '#FFFFFF', 0.55)
    # where it bursts from: the bubble's skin in that direction
    sx, sy = BX + min(dist, R * 0.95) * math.cos(a), BY + min(dist, R * 0.95) * math.sin(a)
    t0 = POP + 0.6 + (i % 4) * 0.5         # a little stagger, not in order
    tl = t0 + 4 + dist / 60                # landing: the farther ones fly a bit longer
    back0 = POP + 38 + (i % 3) * 1.5
    back1 = back0 + 15
    # the piece: comes at the screen (big, near the viewer) and lands (small squash), later pulled back to the button
    s_piece = kf([(0, sc(0), 'hold'), (t0, sc(165), 'out'), (tl, sc(96, 104), 'inout'), (tl + 3, sc(102, 98), 'inout'), (tl + 6, sc(100), 'hold'),
                  (back0, sc(100), 'in'), (back1, sc(20), 'hold'), (back1 + 0.5, sc(0), None)])
    p_piece = kf([(0, [sx, sy, 0], 'hold'), (t0, [sx, sy, 0], 'out'), (tl, [px, py, 0], 'hold'), (back0, [px, py, 0], 'in'), (back1, [C, C, 0], None)])
    Lp.append(layer(f'חתיכה {i + 1}', [hl, group('מסטיק', [path(pts), gum_fill(pts)])], 60 + i, (px, py), s=s_piece, p=p_piece))
    # its shadow: far away, big and faint while the piece is in the air, closing in under it as it lands
    s_sh = kf([(0, sc(0), 'hold'), (t0, sc(150), 'out'), (tl, sc(100), 'hold'), (back0, sc(100), 'in'), (back1, sc(20), 'hold'), (back1 + 0.5, sc(0), None)])
    p_sh = kf([(0, [sx + 40, sy + 60, 0], 'hold'), (t0, [sx + 40, sy + 60, 0], 'out'), (tl, [px + 4, py + 6, 0], 'hold'),
               (back0, [px + 4, py + 6, 0], 'in'), (back1, [C + 4, C + 6, 0], None)])
    o_sh = kf([(0, 0, 'hold'), (t0, 25, 'out'), (tl, 100, None)])
    Ls.append(layer(f'צל חתיכה {i + 1}', [group('צל', [path(pts), fill('#7A2E50', 0.13)])], 80 + i, (px, py), s=s_sh, p=p_sh, o=o_sh))

# ---------- the film that collapses onto the button ----------
film = []
m = 60; tt = np.linspace(0, 2 * math.pi, m, endpoint=False)
q = 1 + 0.2 * noise1d(rng, m, ((2, 1), (3, .7), (6, .4)))
for k in range(m):
    a = tt[k]; r = 96 * q[k]
    for fa, fl in [(1.9, 60), (0.5, 38), (2.7, 30), (-1.2, 22)]:
        dd = math.atan2(math.sin(a - fa), math.cos(a - fa))
        r += fl * math.exp(-(dd / 0.22) ** 2)
    film.append((C + r * math.cos(a), C + r * math.sin(a) + max(0, r - 100) * 0.35))
film = np.array(film)
fitems = [ellipse(C - 48, C - 52, 26, 12, -35, '#FFFFFF', 0.55)]
for k in range(7):
    a = rng.uniform(0, 6.28); r0 = rng.uniform(10, 70); Lw = rng.uniform(30, 70)
    x0, y0 = C + r0 * math.cos(a), C + r0 * math.sin(a); b = a + rng.normal(0, 0.5)
    x1, y1 = x0 + Lw * math.cos(b), y0 + Lw * math.sin(b)
    mx, my = (x0 + x1) / 2 + rng.uniform(-12, 12), (y0 + y1) / 2 + rng.uniform(-12, 12)
    w = rng.uniform(3, 6)
    fitems.append(group('קמט בהיר', [path([(x0 - 3, y0 - 3), (mx - 3, my - 3), (x1 - 3, y1 - 3)], closed=False), stroke('#FFE0EE', 2.5, 0.45)]))
    fitems.append(group('קמט', [path([(x0, y0), (mx, my), (x1, y1)], closed=False), stroke('#B9497B', w, 0.35)]))
fitems.append(group('קרום', [path(film), gum_fill(film)]))
fitems.append(group('צל קרום', [path(film + np.array([5, 8])), fill('#7A2E50', 0.1)]))
film_s = kf([(0, sc(0), 'hold'), (POP, sc(130), 'out'), (POP + 4, sc(97), 'inout'), (POP + 7, sc(100), 'hold'),
             (POP + 40, sc(100), 'in'), (POP + 56, sc(0), None)])
film_o = kf([(0, 0, 'hold'), (POP, 60, 'out'), (POP + 2, 100, None)])
L_film = layer('קרום על הכפתור', fitems, 20, (C, C), s=film_s, o=film_o)

# ---------- the button (rest look from button.json) ----------
btn = json.load(open(os.path.join(ROOT, 'assets/lottie/button.json')))
react = kf([(0, sc(100), 'inout'), (5, sc(97), 'inout'), (12, sc(101), 'inout'), (18, sc(100), 'hold'),
            (POP, sc(100), 'out'), (POP + 2, sc(94), 'inout'), (POP + 8, sc(101.5), 'inout'), (POP + 13, sc(100), 'hold'),
            (POP + 55, sc(100), 'inout'), (POP + 57, sc(97), 'inout'), (POP + 59, sc(100), None)])
face, under = [], []
for l in btn['layers']:
    if l['nm'] == 'כפתור לחוץ': continue
    l = json.loads(json.dumps(l))
    l['ks'].update(p=st([C, C, 0]), a=st([0, 0, 0]), o=st(100), s=react if l['nm'] in ('כפתור', 'צל מגע') else st([100, 100, 100]))
    l['ip'] = 0; l['op'] = OP
    (face if l['nm'] in ('כפתור', 'צל מגע') else under).append(l)

# top to bottom: bubble shadow? no: the bubble is in front of the button (the button shows through it)
layers = [L_bubble, L_film] + face + Lp + Ls + under + [L_bshadow]
for i, l in enumerate(layers): l['ind'] = i + 1
data = {'v': '5.12.2', 'fr': FR, 'ip': 0, 'op': OP, 'w': W, 'h': W, 'nm': 'gum', 'ddd': 0, 'assets': [], 'layers': layers,
        'markers': [{'tm': 0, 'dr': INTRO, 'cm': 'blow'}, {'tm': INTRO, 'dr': LOOP_END - INTRO, 'cm': 'wait'}, {'tm': POP, 'dr': END + 1 - POP, 'cm': 'pop'}]}
out = os.path.join(ROOT, 'assets/lottie/gum.json')
json.dump(data, open(out, 'w'), ensure_ascii=False, separators=(',', ':'), default=lambda v: round(float(v), 2))
print('gum.json', os.path.getsize(out), 'bytes,', OP, 'frames')

# ---------- sounds ----------
SR = 44100
def save_mp3(name, x):
    x = np.clip(x, -1, 1); wav = f'/tmp/{name}.wav'
    with wave.open(wav, 'w') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32000).astype(np.int16).tobytes())
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '96k', os.path.join(ROOT, 'assets/oba', name + '.mp3')], check=True)
rs = np.random.default_rng(1)
def bandnoise(n, lo, hi):
    spec = np.fft.rfft(rs.normal(0, 1, n)); fr = np.fft.rfftfreq(n, 1 / SR)
    spec[(fr < lo) | (fr > hi)] = 0
    x = np.fft.irfft(spec, n); return x / (np.abs(x).max() + 1e-9)
# blow: three soft breaths through the lips, in time with the three puffs (0, 0.53, 0.9 s)
blow = np.zeros(int(SR * 1.25))
for start, dur, gain in [(0.0, 0.42, 0.5), (0.53, 0.3, 0.42), (0.9, 0.3, 0.38)]:
    n = int(SR * dur); env = np.sin(np.linspace(0, math.pi, n)) ** 1.5
    seg = bandnoise(n, 300, 2600) * env * gain
    i0 = int(SR * start); blow[i0:i0 + n] += seg
save_mp3('gum_blow', blow * 0.9)
# pop: a sharp crack plus a short low thump, then a soft rubbery snap
n = int(SR * 0.35); tt = np.arange(n) / SR
crack = bandnoise(n, 800, 9000) * np.exp(-tt / 0.012)
thump = np.sin(2 * math.pi * (180 - 120 * tt / 0.35) * tt) * np.exp(-tt / 0.05)
snap = bandnoise(n, 400, 3000) * np.exp(-np.maximum(tt - 0.06, 0) / 0.03) * (tt > 0.06) * 0.35
save_mp3('gum_pop', (crack * 0.9 + thump * 0.7 + snap) * 0.85)
print('sounds ok')
