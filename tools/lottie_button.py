# בונה את הכפתור כקובץ Lottie, ואנימציות שמתחילות ונגמרות בדיוק בכפתור.
# תבנית: קנבס 600x600, הכפתור בקוטר 200 במרכז (300,300). כלומר הקנבס גדול פי 3 מהכפתור,
# כדי שיהיה מקום לצל ולאפקטים מסביב. 30 פריימים בשנייה.
# הרצה: python3 tools/lottie_button.py
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'lottie')
FR, W, C, R = 30, 600, 300, 100

def hexrgb(h): h = h.lstrip('#'); return [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
def st(v): return {'a': 0, 'k': v}
def anim(keys):  # keys: [(frame, value), ...]  ערך מספר או רשימה
    k = []
    for i, (t, v) in enumerate(keys):
        e = {'t': t, 's': v if isinstance(v, list) else [v]}
        if i < len(keys) - 1: e.update(i={'x': [0.45], 'y': [1]}, o={'x': [0.55], 'y': [0]})
        k.append(e)
    return {'a': 1, 'k': k}

def tr(x=0, y=0, o=100):
    return {'ty': 'tr', 'p': st([x, y]), 'a': st([0, 0]), 's': st([100, 100]), 'r': st(0), 'o': st(o), 'sk': st(0), 'sa': st(0)}

def radial(stops, alphas, cx, cy, rad, hl=0, ha=0):
    k = []
    for off, col in stops: k += [off] + hexrgb(col)
    for off, a in alphas: k += [off, a]
    return {'ty': 'gf', 't': 2, 'o': st(100), 'r': 1, 's': st([cx, cy]), 'e': st([cx + rad, cy]),
            'h': st(hl), 'a': st(ha), 'g': {'p': len(stops), 'k': st(k)}}

def disc(name, d, fill, x=0, y=0):
    return {'ty': 'gr', 'nm': name, 'it': [{'ty': 'el', 'p': st([0, 0]), 's': st([d, d]), 'd': 1}, fill, tr(x, y)]}

def layer(name, shapes, ind, op, opacity=None, scale=None):
    return {'ddd': 0, 'ind': ind, 'ty': 4, 'nm': name, 'sr': 1,
            'ks': {'o': opacity or st(100), 'r': st(0), 'p': st([C, C, 0]), 'a': st([0, 0, 0]), 's': scale or st([100, 100, 100])},
            'ao': 0, 'shapes': shapes, 'ip': 0, 'op': op, 'st': 0, 'bm': 0}

def face(name, light, mid, dark, rim=None):
    # פני הכפתור: הדגשה רכה למעלה-שמאל, כהה יותר בשוליים.
    # rim: גוון כהה לקצה התחתון-ימני. הוא נותן לכפתור גבול ברור מול הרקע (ניגודיות של כ-3:1)
    # בלי קו שמקיף אותו: מרכז מעבר הצבע מוזז למעלה-שמאל, ולכן רק הקצה הרחוק (למטה-ימין) מגיע לגוון הזה
    stops = [(0, light), (0.55, mid), (1, dark)] if rim is None else [(0, light), (0.5, mid), (0.86, dark), (1, rim)]
    return disc(name, 2 * R, radial(stops, [(0, 1), (1, 1)], -30, -40, 150))

# צבעי הכפתור במנוחה
REST = ('#F8F8F8', '#EAEAEA', '#D6D6D6', '#8A8A8A')

def button_layers(op, ind=100):
    # צל כהה רך למטה-ימין, צל מגע קצר וכהה ממש מתחת לקצה, והילה לבנה למעלה-שמאל.
    # הכל ממעברי צבע שקופים (בלי טשטוש), כדי שיעבוד בכל נגן
    shadow = disc('צל', 300, radial([(0, '#000000'), (1, '#000000')], [(0, 0.20), (0.55, 0.10), (1, 0)], 0, 0, 150), 14, 20)
    contact = disc('צל מגע', 212, radial([(0, '#000000'), (1, '#000000')], [(0, 0.32), (0.92, 0.32), (1, 0)], 0, 0, 106), 3, 4)
    glow = disc('הילה', 290, radial([(0, '#FFFFFF'), (1, '#FFFFFF')], [(0, 1), (0.6, 0.6), (1, 0)], 0, 0, 145), -14, -14)
    return [
        layer('כפתור', [face('פני הכפתור', *REST)], ind, op),
        layer('צל מגע', [contact], ind + 1, op),
        layer('הילה', [glow], ind + 2, op),
        layer('צל', [shadow], ind + 3, op),
    ]

def pressed_face():
    # הכפתור הלחוץ: האור מתהפך (קעור, מואר למטה-ימין), צל פנימי למעלה-שמאל והדגשה לבנה פנימית למטה-ימין
    base = disc('פנים קעורות', 2 * R, radial([(0, '#F0F0F0'), (0.5, '#E0E0E0'), (1, '#D2D2D2')], [(0, 1), (1, 1)], 30, 40, 150))
    inner = disc('צל פנימי', 2 * R, radial([(0, '#000000'), (1, '#000000')], [(0, 0), (0.6, 0), (1, 0.24)], 22, 28, 140))
    light = disc('אור פנימי', 2 * R, radial([(0, '#FFFFFF'), (1, '#FFFFFF')], [(0, 0), (0.62, 0), (1, 0.9)], -22, -28, 140))
    return [light, inner, base]

def comp(name, op, layers):
    return {'v': '5.12.2', 'fr': FR, 'ip': 0, 'op': op, 'w': W, 'h': W, 'nm': name, 'ddd': 0, 'assets': [], 'layers': layers}

def save(name, data):
    p = os.path.join(OUT, name)
    json.dump(data, open(p, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(name, os.path.getsize(p), 'bytes')

def keys(points):
    # points: [(frame, value, ease)] ease: 'out' (מהיר בהתחלה), 'inout', או None לאחרון
    E = {'out': ({'x': [0.2], 'y': [0.8]}, {'x': [0.2], 'y': [1]}), 'inout': ({'x': [0.45], 'y': [0]}, {'x': [0.55], 'y': [1]})}
    k = []
    for t, v, e in points:
        item = {'t': t, 's': v if isinstance(v, list) else [v]}
        if e: item['o'], item['i'] = E[e]
        k.append(item)
    return {'a': 1, 'k': k}

# 1) הכפתור: מנוחה ולחיצה, 60 פריימים בשנייה כדי שהלחיצה תהיה חדה
#    פריים 0: מנוחה | 0-4: לחיצה פנימה (כ-70 מילישניות) | 4-5: מוחזק | 5-17: שחרור עם קפיצה קטנה (קפיץ)
#    (הנגן עוצר פריים אחד לפני סוף קטע, לכן לכל מצב יש פריים נוסף זהה בסופו)
#    האנימציות שמתחילות מהכפתור משתמשות רק בפריים 0, ולכן הרציפות שלהן לא משתנה
P_IN, P_HOLD, P_REL, P_OVER, P_END = 0, 4, 5, 12, 17
BOP = P_END + 1
def press(rest, down, over=None):
    pts = [(P_IN, rest, 'out'), (P_HOLD, down, 'inout'), (P_REL, down, 'inout')]
    if over is not None: pts.append((P_OVER, over, 'inout'))
    return keys(pts + [(P_END, rest, None)])
SC = press([100, 100, 100], [94, 94, 100], [100.8, 100.8, 100])
POS = press([C, C, 0], [C, C + 2.2, 0], [C, C - 0.2, 0])
blay = button_layers(BOP)
for l in blay:
    if l['nm'] in ('כפתור', 'צל מגע'):
        l['ks']['s'] = SC; l['ks']['p'] = POS
shadow_l = next(l for l in blay if l['nm'] == 'צל')
shadow_l['ks']['o'] = press(100, 18); shadow_l['ks']['s'] = press([100, 100, 100], [92, 92, 100])
next(l for l in blay if l['nm'] == 'הילה')['ks']['o'] = press(100, 30)
next(l for l in blay if l['nm'] == 'צל מגע')['ks']['o'] = press(100, 55)
down = layer('כפתור לחוץ', pressed_face(), 99, BOP, opacity=press(0, 100))
down['ks']['s'] = SC; down['ks']['p'] = POS
data = comp('כפתור', BOP, [down] + blay)
data['fr'] = 60
data['markers'] = [{'tm': P_IN, 'dr': P_HOLD - P_IN, 'cm': 'press'}, {'tm': P_REL, 'dr': P_END - P_REL, 'cm': 'release'}]
save('button.json', data)

# 2) אזעקה: הכפתור הופך בהדרגה לאדום (2 שניות), נשאר אדום (שנייה), חוזר לאפור (0.4 שניות).
#    הפריים הראשון והאחרון זהים לכפתור, ולכן המעבר מהכפתור ואליו לא נראה.
op = 104
red = layer('אדום', [face('פני הכפתור האדומים', '#FF8A8A', '#E8434B', '#B81E2A')], 1, op,
            opacity=anim([(0, 0), (60, 100), (90, 100), (102, 0)]))
# פעימה עדינה כשהכפתור אדום, כמו אזעקה
pulse = anim([(0, [100, 100, 100]), (60, [100, 100, 100]), (68, [104, 104, 100]), (76, [100, 100, 100]), (84, [104, 104, 100]), (92, [100, 100, 100])])
red['ks']['s'] = pulse
layers = [red] + button_layers(op, 2)
for l in layers[:2]: l['ks']['s'] = pulse  # האדום והכפתור האפור פועמים יחד
save('alarm.json', comp('אזעקה', op, layers))
