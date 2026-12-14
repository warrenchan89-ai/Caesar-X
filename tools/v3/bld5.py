"""Five more buildings in the V2/V3 'grounded' geometry: prefecture, farm, warehouse, fountain, fort.
Rendered through real2.render for the V3 look (real.block / real.tiles are looked up at call time,
so V3's textures, weathering and lighting apply)."""
import math, random
import numpy as np
from PIL import Image, ImageDraw
import real
from real import P, R, hx, mul, mix, lerp, faces, shade_poly, line, poly

BRICK = hx('#9a5238'); BAND = hx('#9a2e24'); WATER = hx('#4f86a8'); GOLD = hx('#c9a04a')

def B(*a, **k): return real.block(*a, **k)
def T(*a, **k): return real.tiles(*a, **k)

def brick_courses(face, col):
    a, b, c, e = face
    H = abs(e[1]-a[1]); n = int(H // 2.2)
    L = abs(b[0]-a[0])
    for k in range(1, n):
        t = k/n
        line(lerp(a, e, t), lerp(b, c, t), mul(col, .72))
        m = max(1, int(L // 4))
        for s in range(m):
            u = (s + (.5 if k % 2 else 0))/m
            if 0 < u < 1:
                p = lerp(lerp(a, b, u), lerp(e, c, u), t); real.d.point(R((p[0], p[1]-1)), fill=mul(col, .72))

def band(i0, j0, w, dd, z0, z1, col):
    L, Rt = faces(i0, j0, w, dd, z0, z1)
    shade_poly(L, col, 1.08, .9); shade_poly(Rt, mul(col, .74), 1.0, .88)
    line(L[3], L[2], mul(col, 1.3)); line(L[0], L[1], mul(col, .6))

def pyramid_roof(i0, j0, w, z, r, col):
    ap = P(i0+w/2, j0+w/2, z+r)
    front = [P(i0, j0+w, z), P(i0+w, j0+w, z), ap, ap]
    right = [P(i0+w, j0+w, z), P(i0+w, j0, z), ap, ap]
    T([front[0], front[1], ap, ap], col, .98); T([right[0], right[1], ap, ap], col, .8)
    line(P(i0+w, j0+w, z), ap, mul(col, 1.25))

def flag(p, col, h=16):
    x, y = R(p)
    real.d.line([(x, y), (x, y-h)], fill=hx('#3e2a1c'), width=1)
    real.d.polygon([(x+1, y-h), (x+10, y-h+1), (x+9, y-h+4), (x+10, y-h+7), (x+1, y-h+6)], fill=col)
    real.d.polygon([(x+6, y-h+1), (x+10, y-h+1), (x+9, y-h+4), (x+10, y-h+7), (x+6, y-h+6)], fill=mul(col, .78))

def bucket(p):
    x, y = R(p)
    real.d.rectangle([x-2, y-5, x+2, y], fill=hx('#7a5a3c')); real.d.line([(x-2, y-3), (x+2, y-3)], fill=hx('#4e3826'))
    real.d.line([(x-2, y-5), (x+2, y-5)], fill=WATER); real.d.arc([x-2, y-8, x+2, y-3], 180, 360, fill=hx('#4e3826'))

# ---------------------------------------------------------------- prefecture (1x1)
def prefecture(i, j):
    real.shadow_box(i+.12, j+.12, .76, .76, 38)
    def draw():
        L, Rt = B(i+.12, j+.12, .76, .76, 0, 11, real.STONE)
        band(i+.12, j+.12, .76, .76, 5, 8.5, BAND)
        da, db = i+.38, i+.62
        poly([P(da, j+.88, 0), P(db, j+.88, 0), P(db, j+.88, 6), P(da, j+.88, 6)], hx('#2e241e'))
        poly([P(da+.02, j+.88, 0), P(db-.02, j+.88, 0), P(db-.02, j+.88, 5.5), P(da+.02, j+.88, 5.5)], mul(real.WOOD, .85))
        for k in range(3): line(P(da+.06+k*.06, j+.88, 0), P(da+.06+k*.06, j+.88, 5.5), real.DWOOD)
        # brick watch tower
        L2, R2 = B(i+.24, j+.24, .52, .52, 11, 29, BRICK)
        brick_courses(L2, BRICK); brick_courses(R2, mul(BRICK, .75))
        poly([P(i+.42, j+.76, 21), P(i+.58, j+.76, 21), P(i+.58, j+.76, 26), P(i+.42, j+.76, 26)], hx('#2a201a'))
        real.d.point(R(P(i+.5, j+.76, 24)), fill=GOLD)     # alarm bell
        real.darken_band(L2, 4, .75); real.darken_band(R2, 4, .78)
        pyramid_roof(i+.18, j+.18, .64, 29, 9, hx('#a8402e'))
        flag(P(i+.5, j+.5, 38), hx('#9a3226'))
        bucket(P(i+.95, j+.42)); bucket(P(i+.97, j+.62))
    return draw

# ---------------------------------------------------------------- farm (3x3)
def farm(i, j):
    real.shadow_box(i+2.15, j+.12, .75, .7, 18)
    def draw():
        # dark tilled soil
        shade_poly([P(i+.04, j+.04), P(i+2.96, j+.04), P(i+2.96, j+2.96), P(i+.04, j+2.96)], hx('#6e5a3c'), 1.03, .95, noise=.09)
        # wheat field in rows (left two thirds), furrows on the right strip
        for r in range(22):
            jj = j+.12 + r*.125
            if jj > j+2.9: break
            for k in range(54):
                ii = i+.1 + k*.037 + random.uniform(-.01, .01)
                if ii > i+2.05 and jj < j+.9: continue      # leave room for the farmhouse
                if ii > i+2.9: break
                h = random.uniform(3.2, 5.2)
                base = P(ii, jj); top = P(ii, jj, h)
                stalk = mix(hx('#b89a48'), hx('#8a7a3a'), random.random()*.5)
                real.d.line([R(base), R(top)], fill=stalk)
                head = mix(hx('#e0c068'), hx('#c9a04a'), random.random())
                real.d.point(R(top), fill=head); real.d.point(R((top[0], top[1]+1)), fill=mul(head, .85))
            line(P(i+.08, jj+.06), P(i+2.92, jj+.06), hx('#5a4a30'))
        # farmhouse with tiled roof
        L, Rt = B(i+2.2, j+.15, .65, .6, 0, 9, real.PLASTER)
        poly([P(i+2.4, j+.75, 0), P(i+2.55, j+.75, 0), P(i+2.55, j+.75, 6), P(i+2.4, j+.75, 6)], hx('#3a2a20'))
        real.darken_band(L, 3, .78); real.darken_band(Rt, 3, .8)
        a0, b0, ww, dd, z, r = i+2.14, j+.09, .77, .72, 9, 6
        jm = b0+dd/2
        T([P(a0, b0, z), P(a0+ww, b0, z), P(a0+ww, jm, z+r), P(a0, jm, z+r)], real.TERRA, 1.05)
        T([P(a0, b0+dd, z), P(a0+ww, b0+dd, z), P(a0+ww, jm, z+r), P(a0, jm, z+r)], real.TERRA, .9)
        shade_poly([P(a0+ww, b0, z), P(a0+ww, b0+dd, z), P(a0+ww, jm, z+r)], mul(real.PLASTER, .72), 1.0, .9)
        # haystack + fence
        x, y = R(P(i+2.55, j+1.25))
        for k in range(14):
            rr = 13 - k*.8
            real.d.ellipse([x-rr, y-k*1.3-3, x+rr, y-k*1.3+2], fill=mix(hx('#d8b860'), hx('#a8883c'), k/16))
        real.d.ellipse([x-9, y-3, x-2, y+2], fill=hx('#e4c670'))
        for k in range(9):
            p = P(i+2.98, j+.95+k*.24)
            real.d.line([R(p), R((p[0], p[1]-6))], fill=real.DWOOD)
        line(P(i+2.98, j+.95, 4.5), P(i+2.98, j+2.95, 4.5), real.WOOD); line(P(i+2.98, j+.95, 2.5), P(i+2.98, j+2.95, 2.5), real.WOOD)
        # scarecrow
        x, y = R(P(i+1.2, j+1.4))
        real.d.line([(x, y), (x, y-20)], fill=real.DWOOD); real.d.line([(x-6, y-15), (x+6, y-15)], fill=real.DWOOD)
        real.d.rectangle([x-3, y-16, x+3, y-8], fill=hx('#7a6a4a')); real.d.ellipse([x-2, y-21, x+2, y-17], fill=hx('#d8b860'))
        real.d.polygon([(x-4, y-21), (x+4, y-21), (x, y-24)], fill=hx('#8a6a3a'))
    return draw

# ---------------------------------------------------------------- warehouse (3x3)
def warehouse(i, j):
    real.shadow_box(i+.1, j+.1, 2.8, .9, 26)
    real.shadow_box(i+.1, j+1.0, .8, 1.9, 18)
    def draw():
        shade_poly([P(i+.04, j+.04), P(i+2.96, j+.04), P(i+2.96, j+2.96), P(i+.04, j+2.96)], hx('#b9a684'), 1.02, .95, noise=.08)
        for _ in range(80):
            real.d.point(R(P(i+.1+random.random()*2.8, j+.1+random.random()*2.8)), fill=random.choice((hx('#a8946e'), hx('#c9b78e'), hx('#d4bf7a'))))
        # long stone store at the back with arched bays
        L, Rt = B(i+.1, j+.1, 2.8, .9, 0, 18, real.STONE)
        for k in range(5):
            a0 = i+.25+k*.52
            q = [P(a0, j+1.0, 0), P(a0+.32, j+1.0, 0), P(a0+.32, j+1.0, 9)]
            for s in range(9):
                t = s/8*math.pi; q.append(P(a0+.16+.16*math.cos(t), j+1.0, 9+3*math.sin(t)))
            q.append(P(a0, j+1.0, 9))
            poly(q, hx('#2e2620'))
            # goods visible inside
            g = random.choice((real.LINEN, hx('#8a8e94'), hx('#b06a44')))
            for s in range(3): real.d.ellipse([R(P(a0+.06+s*.09, j+1.0, 1))[0]-2, R(P(a0, j+1.0, 4))[1]-2, R(P(a0+.06+s*.09, j+1.0, 1))[0]+2, R(P(a0, j+1.0, 4))[1]+2], fill=g)
        for k in range(10): real.d.point(R(P(i+.3+k*.26, j+1.0, 15)), fill=hx('#2e2620'))    # vent slits
        real.darken_band(L, 4, .72); real.darken_band(Rt, 4, .75)
        a0, b0, ww, dd, z, r = i+.05, j+.05, 2.9, 1.0, 18, 8
        jm = b0+dd/2
        T([P(a0, b0, z), P(a0+ww, b0, z), P(a0+ww, jm, z+r), P(a0, jm, z+r)], real.TERRA, 1.05)
        T([P(a0, b0+dd, z), P(a0+ww, b0+dd, z), P(a0+ww, jm, z+r), P(a0, jm, z+r)], real.TERRA, .9)
        shade_poly([P(a0+ww, b0, z), P(a0+ww, b0+dd, z), P(a0+ww, jm, z+r)], mul(real.STONE, .7), 1.0, .9)
        # timber lean-to shed on the left with a plank roof
        for (pa, pb) in ((.15, 1.15), (.85, 1.15), (.15, 2.85), (.85, 2.85)):
            p0, p1 = P(i+pa, j+pb), P(i+pa, j+pb, 12 if pa < .5 else 10)
            real.d.line([R(p0), R(p1)], fill=real.DWOOD, width=2)
        for s in range(3): real.d.ellipse([R(P(i+.35+s*.15, j+2.2))[0]-4, R(P(i+.35+s*.15, j+2.2))[1]-6, R(P(i+.35+s*.15, j+2.2))[0]+4, R(P(i+.35+s*.15, j+2.2))[1]+1], fill=real.LINEN)
        q = [P(i+.1, j+1.1, 12), P(i+.95, j+1.1, 10), P(i+.95, j+2.9, 10), P(i+.1, j+2.9, 12)]
        shade_poly(q, real.WOOD, 1.1, .9)
        for k in range(1, 14): line(lerp(q[0], q[3], k/14), lerp(q[1], q[2], k/14), mul(real.WOOD, .75))
        line(q[1], q[2], real.DWOOD)
        # yard stacks: stone blocks, iron bars, timber, amphorae, sacks
        for r in range(2):
            for k in range(3 - r):
                B(i+1.25+k*.22+r*.11, j+1.3, .2, .2, r*4, r*4+4, hx('#e2dcc8'), top=hx('#f0ebde'), edge=False)
        for r in range(4):
            a = P(i+2.05, j+1.25+r*.04, r*1.2); b = P(i+2.6, j+1.25+r*.04, r*1.2)
            real.d.line([R(a), R(b)], fill=hx('#6a6e74'), width=2); real.d.line([R((a[0], a[1]-1)), R((b[0], b[1]-1))], fill=hx('#a8aeb4'))
        for r in range(3):
            for k in range(4):
                x, y = R(P(i+1.3, j+2.0+k*.13, r*2.2))
                real.d.ellipse([x-2, y-2, x+2, y+1], fill=hx('#9a7a52')); real.d.point((x, y), fill=hx('#d8b888'))
        for k in range(4):
            x, y = R(P(i+2.1+k*.18, j+2.3))
            real.d.ellipse([x-2, y-9, x+2, y-1], fill=hx('#b06a44')); real.d.rectangle([x-1, y-11, x+1, y-9], fill=hx('#9a5a38'))
        for k in range(3):
            x, y = R(P(i+2.2+k*.2, j+2.75))
            real.d.ellipse([x-4, y-6, x+4, y+1], fill=real.LINEN); real.d.ellipse([x, y-5, x+4, y+1], fill=mul(real.LINEN, .82))
    return draw

# ---------------------------------------------------------------- fountain (1x1)
def fountain(i, j):
    cx, cy = .5, .5
    real.shadow_box(i+.12, j+.12, .76, .76, 14)
    def ring(r, z): return [P(i+cx + r*math.cos(t), j+cy + r*math.sin(t), z) for t in [k*math.pi/24 for k in range(48)]]
    def draw():
        shade_poly([P(i+.03, j+.03), P(i+.97, j+.03), P(i+.97, j+.97), P(i+.03, j+.97)], hx('#d8d0bc'), 1.02, .95, noise=.05)
        for k in (1, 2): line(P(i+.03+k*.31, j+.03), P(i+.03+k*.31, j+.97), hx('#c6bda6')); line(P(i+.03, j+.03+k*.31), P(i+.97, j+.03+k*.31), hx('#c6bda6'))
        # basin wall: shaded band, lighter on the left
        top, bot = ring(.4, 5), ring(.4, 0)
        def grad(w, h):
            t = np.linspace(0, 1, max(w, 1))[None, :]
            return 1.15 - .5*t
        front = [p for p, q in zip(top, bot)][0:25]
        band_pts = top[0:25] + bot[0:25][::-1]
        shade_poly(band_pts, hx('#cdbf9f'), grad=grad)
        poly(ring(.4, 5), hx('#e2d8c0'))
        poly(ring(.34, 5), hx('#3e6e8c'))
        # water surface with light ripples
        shade_poly(ring(.33, 4.2), WATER, 1.15, .8)
        for r in (.1, .18, .26):
            pts = ring(r, 4.3)
            real.d.line([R(p) for p in pts[30:44]], fill=hx('#9cc4dc'))
        # central column + bowl + jet
        c = P(i+cx, j+cy, 4)
        x, y = R(c)
        real.cylinder(x, y, y-16, 2, hx('#e6dcc6'))
        real.d.ellipse([x-7, y-20, x+7, y-15], fill=hx('#e2d8c0')); real.d.ellipse([x-5, y-19, x+5, y-16], fill=WATER)
        for dx in (-1, 1):
            pts = [(x + dx*k*.9, y-22 + (k*k)*.18) for k in range(0, 13)]
            real.d.line(pts, fill=hx('#cfe6f2'))
        real.d.line([(x, y-20), (x, y-27)], fill=hx('#e6f4fa'))
        for k in range(8): real.d.point((x+random.randint(-9, 9), y-random.randint(0, 4)), fill=hx('#e6f4fa'))
    return draw

# ---------------------------------------------------------------- fort (3x3) + drill square with a legion
def fort(i, j):
    Z, TZ = 13, 20
    real.shadow_box(i+.05, j+.05, 2.9, 2.9, Z)
    for a, b in ((i, j), (i+2.55, j), (i, j+2.55), (i+2.55, j+2.55)): real.shadow_box(a, b, .45, .45, TZ)
    legion = [real.legionary(i+.7+c*.55, j+4.05+r*.55) for r in range(4) for c in range(4)]
    def merlons(i0, j0, w, dd, z, along_i):
        n = max(2, int(round((w if along_i else dd)/.2)))
        for k in range(0, n, 2):
            if along_i: B(i0+k*w/n, j0, w/n, dd, z, z+3, real.STONE, top=mul(real.STONE, 1.08), edge=False)
            else: B(i0, j0+k*dd/n, w, dd/n, z, z+3, real.STONE, top=mul(real.STONE, 1.08), edge=False)
    def tower(a, b):
        B(a, b, .45, .45, 0, TZ, real.STONE, top=mul(real.STONE, 1.05))
        merlons(a, b+.35, .45, .1, TZ, True); merlons(a+.35, b, .1, .45, TZ, False)
    def draw():
        # drill square
        shade_poly([P(i+.08, j+3.1), P(i+2.92, j+3.1), P(i+2.92, j+5.9), P(i+.08, j+5.9)], hx('#b49a6c'), 1.03, .95, noise=.1)
        shade_poly([P(i, j), P(i+3, j), P(i+3, j+3), P(i, j+3)], hx('#a8946a'), 1.02, .96, noise=.08)
        tower(i, j); tower(i+2.55, j)
        B(i+.45, j+.08, 2.1, .3, 0, Z, real.STONE, top=mul(real.STONE, 1.05)); merlons(i+.45, j+.08, 2.1, .1, Z, True)
        B(i+.08, j+.45, .3, 2.1, 0, Z, real.STONE, top=mul(real.STONE, 1.05)); merlons(i+.08, j+.45, .1, 2.1, Z, False)
        # barracks inside
        L, Rt = B(i+.55, j+.45, 1.9, .75, 0, 12, real.PLASTER)
        a0, b0, ww, dd, z, r = i+.5, j+.4, 2.0, .85, 12, 7
        jm = b0+dd/2
        T([P(a0, b0, z), P(a0+ww, b0, z), P(a0+ww, jm, z+r), P(a0, jm, z+r)], real.TERRA, 1.05)
        T([P(a0, b0+dd, z), P(a0+ww, b0+dd, z), P(a0+ww, jm, z+r), P(a0, jm, z+r)], real.TERRA, .9)
        shade_poly([P(a0+ww, b0, z), P(a0+ww, b0+dd, z), P(a0+ww, jm, z+r)], mul(real.PLASTER, .72), 1.0, .9)
        L, Rt = B(i+.55, j+1.45, .95, .95, 0, 11, real.PLASTER)
        pyramid_roof(i+.5, j+1.4, 1.05, 11, 7, real.TERRA)
        B(i+2.62, j+.45, .3, 2.1, 0, Z, real.STONE, top=mul(real.STONE, 1.05)); merlons(i+2.82, j+.45, .1, 2.1, Z, False)
        L, Rt = B(i+.45, j+2.62, 2.1, .3, 0, Z, real.STONE, top=mul(real.STONE, 1.05))
        poly([P(i+1.3, j+2.92, 0), P(i+1.7, j+2.92, 0), P(i+1.7, j+2.92, 8)] + [P(i+1.5+.2*math.cos(t), j+2.92, 8+2.5*math.sin(t)) for t in [k*math.pi/8 for k in range(9)]] + [P(i+1.3, j+2.92, 8)], hx('#2a221c'))
        merlons(i+.45, j+2.82, 2.1, .1, Z, True)
        x, y = R(P(i+.85, j+2.92, 7))
        real.d.rectangle([x-6, y-7, x+6, y+7], fill=hx('#8e3528')); real.d.rectangle([x+2, y-7, x+6, y+7], fill=hx('#6e2a20'))
        real.d.line([(x-4, y+4), (x+4, y-4)], fill=GOLD); real.d.line([(x+4, y+4), (x-4, y-4)], fill=GOLD)
        tower(i, j+2.55); tower(i+2.55, j+2.55)
        # banner pole with eagle
        x, y = R(P(i+2.75, j+3.3))
        real.d.line([(x, y), (x, y-74)], fill=hx('#4a3424'), width=2)
        real.d.polygon([(x-7, y-74), (x, y-70), (x+7, y-74), (x+3, y-79), (x-3, y-79)], fill=GOLD)
        real.d.rectangle([x-9, y-68, x+9, y-44], fill=hx('#8e3528')); real.d.rectangle([x+3, y-68, x+9, y-44], fill=hx('#6e2a20'))
        real.d.line([(x-5, y-50), (x+5, y-62)], fill=GOLD); real.d.line([(x+5, y-50), (x-5, y-62)], fill=GOLD)
        for f in legion: f()
    return draw
