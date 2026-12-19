# מכין את קובץ ה-Lottie של המים לאפליקציה, מתוך הייצוא של Lottie Creator (tools/water_creator_export.json).
#
# בייצוא המקורי: 0-60 המים עולים, 60-120 הגלים נעים (לולאה), 120-135 המים מתנקזים.
# הבעיה: לחיצה יכולה להגיע בכל רגע של הלולאה, וקפיצה לניקוז שמתחיל תמיד מאותו מקום של הגלים
# הייתה נראית כמו קפיצה של הגלים. לכן כאן נבנים 6 עותקים של הניקוז, כל אחד מתחיל ממקום אחר
# של הגלים בלולאה (כל 10 פריימים = שליש שנייה). אחרי לחיצה, המנוע ממשיך את הלולאה עד נקודת
# ההתחלה הקרובה (עד שליש שנייה) ומשם עובר לניקוז המתאים, בלי שום קפיצה.
#
# פריימים בקובץ שנוצר: 0-60 עלייה | 60-120 לולאה | 120+16*j עד 135+16*j ניקוז מספר j (j=0..5)
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
d = json.load(open(os.path.join(ROOT, 'tools/water_creator_export.json')))

LOOP = (60, 120)       # לולאת הגלים
EVERY = 10             # כל כמה פריימים יש נקודת מעבר לניקוז
N = (LOOP[1] - LOOP[0]) // EVERY
FIRST, STRIDE, LEN = 120, 16, 15
OP = FIRST + STRIDE * N
DRAIN = 150.0          # כמה המים יורדים בניקוז (פיקסלים בתבנית 600x600)

water = next(l for l in d['layers'] if l['nm'] == 'water')
level = next(s for s in water['shapes'] if s.get('nm') == 'level')
tr = lambda g: next(s for s in g['it'] if s['ty'] == 'tr')
LIN = {'o': {'x': [0.0], 'y': [0.0]}, 'i': {'x': [1.0], 'y': [1.0]}}
EASE = {'o': {'x': [0.42], 'y': [0.0]}, 'i': {'x': [0.58], 'y': [1.0]}}

# בקובץ ה-XD שני חלקי הגל באותה שכבה רחוקים זה מזה בגובה בפיקסל אחד. כדי שהלולאה תחזור על עצמה
# בדיוק (בלי קפיצה קטנה של פיקסל), מיישרים את כל החלקים של כל שכבה לגובה הממוצע שלהם
for g in level['it']:
    if g.get('ty') != 'gr': continue
    tiles = [t for t in g['it'] if t.get('ty') == 'gr']
    ys = [next(x for x in t['it'] if x['ty'] == 'sh')['ks']['k']['v'][0][1] for t in tiles]
    target = sum(ys) / len(ys)
    for t, y0 in zip(tiles, ys):
        sh = next(x for x in t['it'] if x['ty'] == 'sh')
        sh['ks']['k']['v'] = [[x, y + target - y0] for x, y in sh['ks']['k']['v']]

# הגלים: אותה מהירות כמו בייצוא (מרחק לפריים)
for g in level['it']:
    if g.get('ty') != 'gr': continue
    k = tr(g)['p']['k']
    speed = k[-1]['s'][0] / (k[-1]['t'] - k[0]['t'])
    keys = [dict(t=0.0, s=[0.0, 0.0], **LIN)]
    for j in range(N):
        start = FIRST + STRIDE * j
        # הפריים בלולאה שהעותק הזה ממשיך ממנו. הגלים חוזרים על עצמם כל 60 פריימים,
        # לכן מקום של פריים f זהה למקום של f+60 (וכך העותק הראשון ממשיך ישר מסוף הלולאה)
        f0 = LOOP[0] + EVERY * j + (LOOP[1] - LOOP[0])
        keys.append(dict(t=float(start), s=[speed * f0, 0.0], **LIN))
        keys.append(dict(t=float(start + LEN), s=[speed * (f0 + LEN), 0.0], h=1))
    keys.append(dict(t=float(OP), s=keys[-1]['s']))
    tr(g)['p'] = {'a': 1, 'k': keys}

# גובה המים: עולה 0-60, מלא בלולאה, ובכל עותק יורד מהר למטה
keys = [dict(t=0.0, s=[0.0, DRAIN], **EASE), dict(t=float(LOOP[0]), s=[0.0, 0.0], h=1)]
for j in range(N):
    start = FIRST + STRIDE * j
    keys.append(dict(t=float(start), s=[0.0, 0.0], **EASE))
    keys.append(dict(t=float(start + LEN), s=[0.0, DRAIN], h=1))
keys.append(dict(t=float(OP), s=[0.0, DRAIN]))
tr(level)['p'] = {'a': 1, 'k': keys}

# הכפתור עצמו (מתחת למים) נלקח מ-assets/lottie/button.json, במצב מנוחה, כדי שהמים יתחילו וייגמרו
# בדיוק בציור הכפתור הנוכחי. (מריצים קודם את tools/lottie_button.py)
btn = json.load(open(os.path.join(ROOT, 'assets/lottie/button.json')))
st = lambda v: {'a': 0, 'k': v}
rest = []
for l in btn['layers']:
    if l['nm'] == 'כפתור לחוץ': continue
    l = json.loads(json.dumps(l))
    l['ks'].update(s=st([100, 100, 100]), p=st([300, 300, 0]), o=st(100))
    l['ind'] = 10 + len(rest)
    rest.append(l)
d['layers'] = [l for l in d['layers'] if l['nm'] == 'water'] + rest

d['op'] = float(OP)
for l in d['layers']: l['ip'] = 0.0; l['op'] = float(OP)
d['nm'] = 'water'
d['markers'] = [{'tm': 0, 'dr': LOOP[0], 'cm': 'intro'}, {'tm': LOOP[0], 'dr': LOOP[1] - LOOP[0], 'cm': 'loop'}] + \
    [{'tm': FIRST + STRIDE * j, 'dr': LEN, 'cm': f'outro{j}'} for j in range(N)]
json.dump(d, open(os.path.join(ROOT, 'assets/lottie/water.json'), 'w'), separators=(',', ':'))
print('ok', OP, os.path.getsize(os.path.join(ROOT, 'assets/lottie/water.json')))
