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

def face(name, light, mid, dark):
    # פני הכפתור: הדגשה רכה למעלה-שמאל, כהה יותר בשוליים
    return disc(name, 2 * R, radial([(0, light), (0.55, mid), (1, dark)], [(0, 1), (1, 1)], -30, -40, 150))

def button_layers(op, ind=100):
    # צל כהה רך למטה-ימין והילה לבנה למעלה-שמאל, בעזרת מעברי צבע שקופים (בלי טשטוש, כדי שיעבוד בכל נגן)
    shadow = disc('צל', 300, radial([(0, '#000000'), (1, '#000000')], [(0, 0.20), (0.55, 0.10), (1, 0)], 0, 0, 150), 14, 20)
    glow = disc('הילה', 290, radial([(0, '#FFFFFF'), (1, '#FFFFFF')], [(0, 1), (0.6, 0.6), (1, 0)], 0, 0, 145), -14, -14)
    return [
        layer('כפתור', [face('פני הכפתור', '#F4F4F4', '#E9E9E9', '#DDDDDD')], ind, op),
        layer('הילה', [glow], ind + 1, op),
        layer('צל', [shadow], ind + 2, op),
    ]

def comp(name, op, layers):
    return {'v': '5.12.2', 'fr': FR, 'ip': 0, 'op': op, 'w': W, 'h': W, 'nm': name, 'ddd': 0, 'assets': [], 'layers': layers}

def save(name, data):
    p = os.path.join(OUT, name)
    json.dump(data, open(p, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(name, os.path.getsize(p), 'bytes')

# 1) הכפתור במנוחה: פריים אחד שחוזר על עצמו
save('button.json', comp('כפתור', 30, button_layers(30)))

# 2) אזעקה: הכפתור הופך בהדרגה לאדום (2 שניות), נשאר אדום (שנייה), חוזר לאפור (0.4 שניות).
#    הפריים הראשון והאחרון זהים לכפתור, ולכן המעבר מהכפתור ואליו לא נראה.
op = 104
red = layer('אדום', [face('פני הכפתור האדומים', '#FF8A8A', '#E8434B', '#B81E2A')], 1, op,
            opacity=anim([(0, 0), (60, 100), (90, 100), (102, 0)]))
# פעימה עדינה כשהכפתור אדום, כמו אזעקה
pulse = anim([(0, [100, 100, 100]), (60, [100, 100, 100]), (68, [104, 104, 100]), (76, [100, 100, 100]), (84, [104, 104, 100]), (92, [100, 100, 100])])
red['ks']['s'] = pulse
layers = [red] + button_layers(op, 2)
for l in layers[:2]: l['ks']['s'] = pulse
save('alarm.json', comp('אזעקה', op, layers))
