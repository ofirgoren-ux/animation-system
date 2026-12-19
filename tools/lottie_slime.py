# בונה את "התזת סליים" כקובץ Lottie על תבנית הכפתור: assets/lottie/slime.json
#
# הצורה: הכתם המקורי מקובץ ה-XD (tools/slime/original_silhouette.png), בשפה החזותית של הציור המקורי:
# צל רך, שוליים כהים שעוברים בהדרגה לפני הסליים, גוון זית לא אחיד, פס ברק ונקודות ברק (tools/slime/stylize.py).
# הקנבס 900x900 והכפתור בקוטר 200 במרכז (450,450), כלומר בשכבה באפליקציה w=4.5.
#
# התנועה בנויה כמו התעטשות, ומסונכרנת לצליל assets/oba/splat.mp3:
#   0-0.45 שנ': "אפ... אפ..." הכפתור מתנפח קצת בכל שאיפה
#   0.47: "צ'י!" הכפתור נרתע, הכתם מתפרץ מתחתיו והטיפות עפות (קודם הקרובות, אחר כך הרחוקות)
#   אחר כך: הכתם רוטט קצת, ושתי טיפות נוזלות מקצות האצבעות התחתונות
#   2.4-2.95: הכל נשאב חזרה מתחת לכפתור, והכפתור "בולע"
# הפריים הראשון והאחרון הם בדיוק הכפתור במנוחה.
#
# הרצה: python3 tools/lottie_slime.py   (צריך opencv-python ו-numpy)
import json, os, sys, math
import cv2, numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'slime'))
from stylize import layers as stylize, S

FR, W, C = 30, 900, 450
T0 = 0.47          # רגע ה"צ'י" בצליל
TR = 2.4           # תחילת השאיבה חזרה
TE = 2.95          # הכל חזר מתחת לכפתור
END = 3.3
OP = round(END * FR)
f = lambda sec: round(sec * FR, 2)

LOOK = dict(rim='#5F8A1C', body_cols=('#C9E070', '#8FB632'), band_a=0.22, spot_a=0.45, spot_k=0.75)

# טיפות שעפו מהכתם: [x, y, רדיוס, מתיחה, זווית] ביחידות הקנבס. רובן ימינה, בכיוון האצבע הארוכה
# (כולן בתוך רוחב של מסך טלפון צר: עד כ-230 יחידות מהמרכז לצדדים)
DROPS = [(664, 248, 13, 1.35, -50), (628, 196, 6, 1.2, -60), (676, 452, 8, 1.3, 10), (650, 690, 11, 1.25, 45), (596, 752, 5, 1.0, 0),
         (300, 190, 8, 1.2, -125), (228, 590, 4, 1.0, 0), (520, 150, 6, 1.3, -80), (676, 520, 5, 1.0, 0)]
# טיפות שנוזלות מקצות האצבעות התחתונות: [x, y של הקצה, אורך הנזילה]
DRIPS = [(387.5, 668, 46), (603.5, 566, 30)]

# ---------- Lottie helpers ----------
def st(v): return {'a': 0, 'k': v}
def hexrgb(h): return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
EASE = {'out': ({'x': [0.15], 'y': [0.85]}, {'x': [0.3], 'y': [1]}), 'inout': ({'x': [0.45], 'y': [0]}, {'x': [0.55], 'y': [1]}),
        'in': ({'x': [0.6], 'y': [0]}, {'x': [0.85], 'y': [0.4]}), 'linear': ({'x': [0], 'y': [0]}, {'x': [1], 'y': [1]})}
def kf(points):
    """points: [(sec, value, ease)] ease של המעבר לנקודה הבאה"""
    k = []
    for n, (t, v, e) in enumerate(points):
        item = {'t': f(t), 's': v if isinstance(v, list) else [v]}
        if n < len(points) - 1:
            item['o'], item['i'] = EASE[e or 'linear']
        k.append(item)
    return {'a': 1, 'k': k}

def path_shape(poly):
    p = np.asarray(poly); n = len(p)
    v, ii, oo = [], [], []
    for k in range(n):
        tan = (p[(k + 1) % n] - p[k - 1]) / 6
        v.append([round(float(p[k][0]), 2), round(float(p[k][1]), 2)])
        oo.append([round(float(tan[0]), 2), round(float(tan[1]), 2)])
        ii.append([round(float(-tan[0]), 2), round(float(-tan[1]), 2)])
    return {'ty': 'sh', 'ks': st({'c': True, 'v': v, 'i': ii, 'o': oo})}

def tr(): return {'ty': 'tr', 'p': st([0, 0]), 'a': st([0, 0]), 's': st([100, 100]), 'r': st(0), 'o': st(100), 'sk': st(0), 'sa': st(0)}

def group(name, items): return {'ty': 'gr', 'nm': name, 'it': items + [tr()]}

def bbox(polys):
    a = np.concatenate([np.asarray(p) for p in polys]); return a.min(0), a.max(0)

def shapes_from_layers(L):
    """ממיר את השכבות של stylize לצורות Lottie (מלמטה למעלה, ולכן בסדר הפוך ברשימת Lottie)"""
    out = []
    for name, geo, s in L:
        if name == 'spots':
            for x, y, rx, ry in geo:
                g = {'ty': 'gr', 'nm': 'ברק', 'it': [{'ty': 'el', 'p': st([0, 0]), 's': st([2 * rx, 2 * ry]), 'd': 1},
                     {'ty': 'fl', 'c': st(hexrgb('#FFFFFF') + [1]), 'o': st(s['alpha'] * 100), 'r': 1}, tr()]}
                g['it'][-1]['p'] = st([x, y]); g['it'][-1]['r'] = st(-38)
                out.append(g)
            continue
        if not geo: continue
        items = [path_shape(p) for p in geo]
        if 'grad' in s:
            lo, hi = bbox(geo); w, h = hi - lo
            c0, c1 = hexrgb(s['grad'][0]), hexrgb(s['grad'][1])
            items.append({'ty': 'gf', 't': 1, 'o': st(100), 'r': 2, 's': st([lo[0] + 0.2 * w, lo[1]]), 'e': st([lo[0] + 0.65 * w, lo[1] + 0.85 * h]),
                          'g': {'p': 2, 'k': st([0] + c0 + [1] + c1 + [0, 1, 1, 1])}})
        elif 'radial' in s:
            c, a, cx, cy, r = s['radial']; c = hexrgb(c)
            items.append({'ty': 'gf', 't': 2, 'o': st(100), 'r': 2, 's': st([cx, cy]), 'e': st([cx + r, cy]), 'h': st(0), 'a': st(0),
                          'g': {'p': 2, 'k': st([0] + c + [1] + c + [0, a, 1, 0])}})
        else:
            items.append({'ty': 'fl', 'c': st(hexrgb(s['color']) + [1]), 'o': st(s.get('alpha', 1) * 100), 'r': 2})
        out.append(group(name, items))
    return out[::-1]

def layer(name, shapes, ind, anchor, ks_extra=None):
    ks = {'o': st(100), 'r': st(0), 'p': st([anchor[0], anchor[1], 0]), 'a': st([anchor[0], anchor[1], 0]), 's': st([100, 100, 100])}
    if ks_extra: ks.update(ks_extra)
    return {'ddd': 0, 'ind': ind, 'ty': 4, 'nm': name, 'sr': 1, 'ks': ks, 'ao': 0, 'shapes': shapes, 'ip': 0, 'op': OP, 'st': 0, 'bm': 0}

def mask_canvas(): return np.zeros((W * S, W * S), np.uint8)

# ---------- the splat ----------
sil = 255 - cv2.imread(os.path.join(ROOT, 'tools/slime/original_silhouette.png'), 0)
sil = ((sil > 127) * 255).astype(np.uint8)
splat_shapes = shapes_from_layers(stylize(sil, **LOOK))

# התפרצות: מתחת לכפתור, גדל מהר עם קפיצה קטנה, נזרק מעט ימינה (כיוון ההתזה) וחוזר; רוטט קצת; נשאב
sc = lambda v: [v, v, 100]
splat_ks = {
    's': kf([(0, sc(0), None), (T0 - 0.01, sc(0), 'out'), (T0, sc(30), 'out'), (T0 + 0.16, sc(104), 'inout'), (T0 + 0.3, sc(98.5), 'inout'),
             (T0 + 0.45, sc(100.6), 'inout'), (T0 + 0.62, sc(99.7), 'inout'), (T0 + 0.8, sc(100), None),
             (TR + 0.05, sc(100), 'in'), (TE, sc(28), 'inout'), (TE + 0.03, sc(0), None)]),
    'p': kf([(0, [C, C, 0], None), (T0, [C, C, 0], 'out'), (T0 + 0.16, [C + 7, C - 3, 0], 'inout'), (T0 + 0.4, [C, C, 0], None)]),
}
L = [layer('כתם', splat_shapes, 50, (C, C), splat_ks)]

# ---------- loose drops ----------
for i, (x, y, r, stretch, ang) in enumerate(DROPS):
    m = mask_canvas()
    cv2.ellipse(m, (int(x * S), int(y * S)), (int(r * stretch * S), int(r * S)), ang, 0, 360, 255, -1, lineType=cv2.LINE_AA)
    m = ((cv2.GaussianBlur(m, (0, 0), 1.2 * S) > 127) * 255).astype(np.uint8)
    shapes = shapes_from_layers(stylize(m, **LOOK))
    dist = math.hypot(x - C, y - C)
    t0 = T0 + 0.02 + (dist - 200) / 2600            # הרחוקות יוצאות מעט מאוחר יותר
    fly = 0.16 + dist / 2400                        # ועפות קצת יותר זמן
    tl = t0 + fly
    back = TR + 0.02 * (i % 3)
    ks = {
        'p': kf([(0, [C, C, 0], None), (t0, [C, C, 0], 'out'), (tl, [x, y, 0], None), (back, [x, y, 0], 'in'), (TE - 0.05, [C, C, 0], None)]),
        's': kf([(0, sc(0), None), (t0, sc(35), 'out'), (tl, sc(112), 'inout'), (tl + 0.12, sc(94), 'inout'), (tl + 0.24, sc(100), None),
                 (back, sc(100), 'in'), (TE - 0.05, sc(30), None), (TE - 0.02, sc(0), None)]),
    }
    L.append(layer(f'טיפה {i + 1}', shapes, 60 + i, (x, y), ks))

# ---------- drips from the lower finger tips ----------
for i, (x, y, length) in enumerate(DRIPS):
    m = mask_canvas()
    rr = 9 if i == 0 else 7.5
    # a tear: a thin neck from the tip down to a round drop
    for k in range(14):
        cv2.circle(m, (int(x * S), int((y + k * 1.3) * S)), int((4 + k * 0.3) * S), 255, -1, lineType=cv2.LINE_AA)
    cv2.circle(m, (int(x * S), int((y + 19 + rr * 0.4) * S)), int(rr * S), 255, -1, lineType=cv2.LINE_AA)
    m = ((cv2.GaussianBlur(m, (0, 0), 1.2 * S) > 127) * 255).astype(np.uint8)
    shapes = shapes_from_layers(stylize(m, **LOOK))
    d0 = T0 + 0.55 + 0.25 * i
    # הנזילה יורדת מהקצה: מופיעה, נמתחת ויורדת לאט, ונשאבת חזרה לפני הכתם
    ks = {
        's': kf([(0, sc(0), None), (d0, sc(0), 'out'), (d0 + 0.3, [100, 100, 100], 'inout'), (TR - 0.1, [88, 150, 100], 'in'),
                 (TR + 0.15, [60, 40, 100], None), (TR + 0.2, sc(0), None)]),
        'p': kf([(0, [x, y, 0], None), (d0 + 0.3, [x, y, 0], 'inout'), (TR - 0.1, [x, y + length * 0.45, 0], 'in'), (TR + 0.15, [x, y, 0], None)]),
    }
    L.append(layer(f'נזילה {i + 1}', shapes, 80 + i, (x, y), ks))

# ---------- the button on top (rest look from button.json) ----------
btn = json.load(open(os.path.join(ROOT, 'assets/lottie/button.json')))
sneeze = kf([(0, sc(100), 'inout'), (0.12, sc(101.5), 'inout'), (0.25, sc(103), 'inout'), (0.44, sc(104.5), 'out'),
             (T0 + 0.05, sc(93), 'inout'), (T0 + 0.18, sc(102.5), 'inout'), (T0 + 0.34, sc(100), None),
             (TE - 0.05, sc(100), 'inout'), (TE + 0.08, sc(96), 'inout'), (TE + 0.2, sc(101.5), 'inout'), (TE + 0.3, sc(100), None)])
top = []
for l in btn['layers']:
    if l['nm'] == 'כפתור לחוץ': continue
    l = json.loads(json.dumps(l))
    # הכפתור יושב ב-(300,300) בתבנית של 600; כאן המרכז הוא (450,450)
    l['ks'].update(p=st([C, C, 0]), a=st([0, 0, 0]), o=st(100), s=sneeze if l['nm'] in ('כפתור', 'צל מגע') else st([100, 100, 100]))
    l['ind'] = 10 + len(top); l['ip'] = 0; l['op'] = OP
    top.append(l)

# ההילה הלבנה והצל של הכפתור עוברים מתחת לסליים (אחרת ההילה נראית כמו אובך לבן מעליו).
# הסדר ביניהם נשמר כמו ב-button.json, כדי שהפריים הראשון והאחרון יהיו זהים לכפתור
glow = [l for l in top if l['nm'] in ('הילה', 'צל')]
top = [l for l in top if l['nm'] not in ('הילה', 'צל')]
data = {'v': '5.12.2', 'fr': FR, 'ip': 0, 'op': OP, 'w': W, 'h': W, 'nm': 'slime', 'ddd': 0, 'assets': [],
        'layers': top + L[::-1] + glow}   # הכפתור למעלה; מתחתיו הנזילות, הטיפות, הכתם, ובתחתית ההילה
out = os.path.join(ROOT, 'assets/lottie/slime.json')
json.dump(data, open(out, 'w'), ensure_ascii=False, separators=(',', ':'), default=lambda v: round(float(v), 2))
print('slime.json', os.path.getsize(out), 'bytes,', OP, 'frames')
