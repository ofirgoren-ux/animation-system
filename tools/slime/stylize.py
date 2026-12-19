# Turns a slime silhouette (a mask) into the glossy slime look of the original XD drawing, all in vectors.
# Layers, bottom to top: soft shadow, dark rim, light body (gradient), wet highlight bands, specular dots.
import cv2, numpy as np

S = 2  # mask pixels per canvas unit (canvas 900 x 900)

def contours(mask, eps=0.8):
    m = (mask > 0).astype(np.uint8)
    cs, hier = cv2.findContours(m, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    out = []
    for c in cs:
        if len(c) < 8 or cv2.contourArea(c) < 6 * S * S: continue
        c = cv2.approxPolyDP(c, eps * S, True)[:, 0, :].astype(float) / S
        if len(c) >= 4: out.append(c)
    return out

def smooth_d(poly):
    N = len(poly); d = f'M {poly[0][0]:.1f} {poly[0][1]:.1f}'
    for i in range(N):
        p0, p1, p2, p3 = poly[i - 1], poly[i], poly[(i + 1) % N], poly[(i + 2) % N]
        c1 = p1 + (p2 - p0) / 6; c2 = p2 - (p3 - p1) / 6
        d += f' C {c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}'
    return d + ' Z'

def shift(m, dx, dy):
    M = np.float32([[1, 0, dx * S], [0, 1, dy * S]])
    return cv2.warpAffine(m, M, (m.shape[1], m.shape[0]))

def disk(r):
    r = max(1, int(round(r * S)))
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))

def _mix(a, b, t):
    a = [int(a[i:i + 2], 16) for i in (1, 3, 5)]; b = [int(b[i:i + 2], 16) for i in (1, 3, 5)]
    return '#' + ''.join(f'{round(x + (y - x) * t):02X}' for x, y in zip(a, b))

# tints: (color, alpha, cx, cy, radius) in canvas units
TINTS = (('#D9D46A', 0.55, 620, 300, 260), ('#5E8C1E', 0.45, 330, 610, 280))

def layers(mask, rim='#5AAA08', body_cols=('#B7E937', '#7EC700'), band_a=0.5, spot_a=0.85, spot_k=1.0, tints=TINTS):
    sil = (mask > 0).astype(np.uint8) * 255
    L = []
    # soft shadow: many growing copies with tiny opacity, so its edge fades out gradually
    for grow, a in [(9, 0.018), (7, 0.022), (5.5, 0.026), (4, 0.03), (2.5, 0.034), (1, 0.04), (0, 0.04)]:
        L.append(('shadow', contours(cv2.dilate(shift(sil, 5, 7), disk(grow)) if grow else shift(sil, 5, 7)), dict(color='#3E4A2C', alpha=a)))
    # dark rim = the whole silhouette
    L.append(('rim', contours(sil), dict(color=rim)))
    # soft step from the rim into the body: copies pulled in and nudged up-left, each a bit lighter
    # (the same layered technique as the original drawing, so the edge has no hard line)
    steps = 5
    for k in range(1, steps + 1):
        t = k / steps
        lay = cv2.bitwise_and(shift(cv2.erode(sil, disk(0.4 * k)), -0.55 * k, -0.65 * k), sil)
        name = 'body' if k == steps else 'step'
        st = dict(grad=body_cols) if k == steps else dict(color=_mix(rim, body_cols[1], t), alpha=0.55 + 0.09 * k)
        L.append((name, contours(lay), st))
    # uneven color: a warmer yellow-olive area and a deeper green area over the body, fading out softly
    L.append(('tint', L[-1][1], dict(radial=tints[0])))
    L.append(('tint', L[-2][1], dict(radial=tints[1])))
    # wet highlight band along the upper-left edge of every lobe and drop
    inner = cv2.erode(sil, disk(4.5))
    band = cv2.bitwise_and(inner, cv2.bitwise_not(shift(inner, 4, 5)))
    band = cv2.morphologyEx(band, cv2.MORPH_OPEN, disk(1))
    inner2 = cv2.erode(sil, disk(3))
    band2 = cv2.bitwise_and(inner2, cv2.bitwise_not(shift(inner2, 7, 8)))
    L.append(('band', contours(band2, 0.6), dict(color='#FFFFFF', alpha=band_a * 0.45)))
    L.append(('band', contours(band, 0.6), dict(color='#FFFFFF', alpha=band_a)))
    # specular dot on every round bulb (finger tips, drops, the body)
    dist = cv2.distanceTransform((sil > 0).astype(np.uint8), cv2.DIST_L2, 5) / S
    k = disk(9)
    peaks = (dist >= cv2.dilate(dist, k) - 1e-3) & (dist > 6)
    ys, xs = np.nonzero(peaks)
    spots, used = [], []
    for y, x in sorted(zip(ys, xs), key=lambda p: -dist[p[0], p[1]]):
        r = dist[y, x]; cx, cy = x / S, y / S
        if any((cx - ux) ** 2 + (cy - uy) ** 2 < (max(r, ur) * 1.1) ** 2 for ux, uy, ur in used): continue
        used.append((cx, cy, r))
        rr = min(r, 40)
        spots.append((cx - 0.38 * rr, cy - 0.42 * rr, 0.42 * rr * spot_k, 0.22 * rr * spot_k))
    L.append(('spots', spots, dict(color='#FFFFFF', alpha=spot_a)))
    return L

def svg(L, size=900, button=True, bg='#F5F5F5', bbox=None):
    bc = next((st['grad'] for n, g, st in L if n == 'body'), ('#B7E937', '#7EC700'))
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" width="{size}" height="{size}"><rect width="{size}" height="{size}" fill="{bg}"/>',
           '<defs><linearGradient id="body" x1="0.2" y1="0" x2="0.65" y2="0.85"><stop offset="0" stop-color="' + bc[0] + '"/><stop offset="1" stop-color="' + bc[1] + '"/></linearGradient>'
           '<radialGradient id="btn" cx="0.35" cy="0.3" r="0.75"><stop offset="0" stop-color="#F8F8F8"/><stop offset="0.5" stop-color="#EAEAEA"/><stop offset="0.86" stop-color="#D6D6D6"/><stop offset="1" stop-color="#8A8A8A"/></radialGradient></defs>']
    for name, geo, st in L:
        if name == 'spots':
            for x, y, rx, ry in geo:
                out.append(f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{rx:.1f}" ry="{ry:.1f}" transform="rotate(-38 {x:.1f} {y:.1f})" fill="#fff" fill-opacity="{st["alpha"]}"/>')
            continue
        d = ' '.join(smooth_d(p) for p in geo)
        if 'radial' in st:
            c, a, cx, cy, r = st['radial']; gid = f't{len(out)}'
            out.append(f'<defs><radialGradient id="{gid}" gradientUnits="userSpaceOnUse" cx="{cx}" cy="{cy}" r="{r}"><stop offset="0" stop-color="{c}" stop-opacity="{a}"/><stop offset="1" stop-color="{c}" stop-opacity="0"/></radialGradient></defs>')
            out.append(f'<path d="{d}" fill="url(#{gid})" fill-rule="evenodd"/>')
            continue
        fill = 'url(#body)' if 'grad' in st else st['color']
        out.append(f'<path d="{d}" fill="{fill}" fill-rule="evenodd" fill-opacity="{st.get("alpha", 1)}"/>')
    if button:
        out.append('<circle cx="450" cy="450" r="100" fill="url(#btn)"/>')
    out.append('</svg>')
    return '\n'.join(out)
