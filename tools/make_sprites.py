#!/usr/bin/env python3
"""Make the game's pixel-art sprites (slightly turned grid: square tiles turned 20 degrees).

Run:  python3 tools/make_sprites.py
Writes assets/sprites.js, which the game loads. Needs Pillow (pip install pillow).

The drawing helpers below come from the approved "v2 Roman pixel art" sample
(art/pixel-gen.py in the project files), drawn here one sprite at a time on a
transparent background.
"""
import os, random, json, base64, io
from PIL import Image, ImageDraw, ImageChops

import math
TT = 28                  # tile edge in native pixels
ANG = 20                 # how far the grid is turned, in degrees
TK = 0.62                # vertical squash (how steeply we look down)
ZS = 1.05                # height scale for walls and roofs
TC, TS = math.cos(math.radians(ANG)), math.sin(math.radians(ANG))
SCALE = 2                # sprites are saved at 2x so they stay crisp when zoomed in
BG = (0, 0, 0, 0)
OX, OY = 0, 0
img = d = smask = sd = None
def anim_view(Q):
    """Screen view for a V3 animal walking along grid +a: 'side' when it moves mostly across the screen."""
    dx, dy = Q(1, 0)[0] - Q(0, 0)[0], Q(1, 0)[1] - Q(0, 0)[1]
    if abs(dy) > abs(dx): return ('front' if dy > 0 else 'back'), False
    return 'side', dx < 0

ANIMAL = None   # V3: draws a rounded, painted animal (horse / ox / elephant) instead of the box models
FIG = None   # V3: draws a hi-res person instead of the small pixel figures (set by v3_sprites)

def hx(h): h = h.lstrip('#'); return tuple(int(h[k:k+2], 16) for k in (0, 2, 4))
def sh(c, f):
    if isinstance(c, str): c = hx(c)
    return tuple(max(0, min(255, int(v*f))) for v in c)


def P(i, j, z=0): return (OX + (i*TC - j*TS)*TT, OY + (i*TS + j*TC)*TT*TK - z*ZS)
def R(p): return (int(round(p[0])), int(round(p[1])))
def poly(ps, fill, ol=None): d.polygon([R(p) for p in ps], fill=fill, outline=ol)
def ln(a, b, col): d.line([R(a), R(b)], fill=col, width=1)
def lerp(a, b, t): return (a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t)
def px(p, col): d.point(R(p), fill=col)

SHX, SHY = 1.15, 0.28
def sp(p, z): return (p[0]+z*SHX, p[1]+z*SHY)
def shadow_box(i0, j0, w, dd, z):
    i1, j1 = i0+w, j0+dd
    base = [P(i0, j0), P(i1, j0), P(i1, j1), P(i0, j1)]
    top = [sp(p, z) for p in base]
    sd.polygon([R(p) for p in base], fill=255)
    sd.polygon([R(p) for p in top], fill=255)
    for k in range(4):
        a, b = base[k], base[(k+1) % 4]
        sd.polygon([R(a), R(b), R(top[(k+1) % 4]), R(top[k])], fill=255)
def shadow_ell(c, rx, ry, z):
    for t in range(0, z+1, 2):
        q = sp(c, t)
        sd.ellipse([q[0]-rx, q[1]-ry, q[0]+rx, q[1]+ry], fill=255)

def noise_face(a, b, c, e, col, n=0.08):
    # a,b bottom edge; e,c top edge (quad a b c e)
    area = int(abs((b[0]-a[0])*(e[1]-a[1]) - (e[0]-a[0])*(b[1]-a[1])))
    for _ in range(int(area*n)):
        u, v = random.random(), random.random()
        p = lerp(lerp(a, b, u), lerp(e, c, u), v)
        px(p, col)

# ---------------- walls ----------------
PL = {'L': hx('#e8c070'), 'R': hx('#cfa055')}
BAND = {'L': hx('#c8452f'), 'R': hx('#a63828')}
BR = {'L': hx('#b3573c'), 'R': hx('#8f432f')}
ST = {'L': hx('#e7dcc0'), 'R': hx('#c9bc9c')}
WD = {'L': hx('#9a6a3e'), 'R': hx('#7c5230')}
MUD = {'L': hx('#9c6e47'), 'R': hx('#7a5235')}

def faces(i0, j0, w, dd, z0, z1):
    i1, j1 = i0+w, j0+dd
    L = [P(i0, j1, z0), P(i1, j1, z0), P(i1, j1, z1), P(i0, j1, z1)]
    Rt = [P(i1, j1, z0), P(i1, j0, z0), P(i1, j0, z1), P(i1, j1, z1)]
    return L, Rt

def wall_box(i0, j0, w, dd, z0, z1, mat='plaster', top=None, band=True):
    L, Rt = faces(i0, j0, w, dd, z0, z1)
    cols = {'plaster': PL, 'brick': BR, 'stone': ST, 'wood': WD, 'mud': MUD}[mat]
    for side, q in (('L', L), ('R', Rt)):
        poly(q, cols[side])
        a, b, c, e = q
        if mat == 'plaster':
            noise_face(a, b, c, e, sh(cols[side], .92), .06)
            if band:
                hb = min(4, z1-z0)
                poly([a, b, (b[0], b[1]-hb), (a[0], a[1]-hb)], BAND[side])
            ln(a, b, sh(ST[side], 1))
        elif mat == 'brick':
            mort = sh(cols[side], .72)
            k = 0
            for zz in range(2, z1-z0, 3):
                ln((a[0], a[1]-zz), (b[0], b[1]-zz), mort)
                n = int(abs(b[0]-a[0]) // 4)
                for m in range(n):
                    u = (m + (0.5 if k % 2 else 0)) / max(n, 1)
                    p = lerp(a, b, u)
                    ln((p[0], p[1]-zz+1), (p[0], p[1]-zz+2), mort)
                k += 1
            noise_face(a, b, c, e, sh(cols[side], 1.1), .03)
            if band:
                hb = min(4, z1-z0)
                poly([a, b, (b[0], b[1]-hb), (a[0], a[1]-hb)], BAND[side])
                ln((a[0], a[1]-hb), (b[0], b[1]-hb), sh(BAND[side], .7))
        elif mat == 'stone':
            mort = sh(cols[side], .8)
            k = 0
            for zz in range(3, z1-z0, 4):
                ln((a[0], a[1]-zz), (b[0], b[1]-zz), mort)
                n = int(abs(b[0]-a[0]) // 6)
                for m in range(n):
                    u = (m + (0.5 if k % 2 else 0)) / max(n, 1)
                    p = lerp(a, b, u)
                    ln((p[0], p[1]-zz+1), (p[0], p[1]-zz+3), mort)
                k += 1
        elif mat == 'mud':
            noise_face(a, b, c, e, sh(cols[side], .82), .14)
            noise_face(a, b, c, e, sh(cols[side], 1.12), .06)
            ln(a, b, sh(cols[side], .7))
        elif mat == 'wood':
            n = int(abs(b[0]-a[0]) // 2)
            for m in range(1, n):
                u = m/n; ln(lerp(a, b, u), lerp(e, c, u), sh(cols[side], .8))
        poly(q, None, sh(cols[side], .55))
    i1, j1 = i0+w, j0+dd
    if top:
        poly([P(i0, j0, z1), P(i1, j0, z1), P(i1, j1, z1), P(i0, j1, z1)], hx(top), sh(top, .6))

def on_L(i0, i1, j1, za, zb, col, arch=False):
    q = [P(i0, j1, za), P(i1, j1, za), P(i1, j1, zb), P(i0, j1, zb)]
    poly(q, col)
    if arch:
        ln(P(i0, j1, zb), P(i0, j1, zb), BG)  # trim corner pixels
        px(P(i1, j1, zb), PL['L'])
        px(P(i0, j1, zb), PL['L'])
def on_R(j0, j1, i1, za, zb, col):
    poly([P(i1, j1, za), P(i1, j0, za), P(i1, j0, zb), P(i1, j1, zb)], col)

ROOF = hx('#c9673d')
def tile_slope(q, base, rows=2, cols=3):
    a, b, c, e = q   # a,b eave ; e,c ridge
    poly(q, base)
    L = max(abs(e[1]-a[1]), 1)
    n = max(2, int(L // rows))
    for k in range(1, n):
        t = k/n
        ln(lerp(a, e, t), lerp(b, c, t), sh(base, .78))
        ln((lerp(a, e, t)[0], lerp(a, e, t)[1]+1), (lerp(b, c, t)[0], lerp(b, c, t)[1]+1), sh(base, 1.12))
    m = max(2, int(abs(b[0]-a[0]) // cols))
    for k in range(1, m):
        u = k/m
        p0, p1 = lerp(a, b, u), lerp(e, c, u)
        for s in range(0, 10):
            t0 = s/10
            if s % 2 == 0: px(lerp(p0, p1, t0+.05), sh(base, .85))
    ln(a, b, sh(base, .55))
    poly(q, None, sh(base, .6))

def thatch_slope(q, base):
    a, b, c, e = q
    poly(q, base)
    xs = [p[0] for p in q]; ys = [p[1] for p in q]
    area = int((max(xs)-min(xs))*(max(ys)-min(ys)))
    for _ in range(int(area*.45)):
        u, v = random.random(), random.random()
        p = R(lerp(lerp(a, b, u), lerp(e, c, u), v))
        h = random.choice((1, 1, 2, 2, 3))
        col = random.choice((sh(base, .72), sh(base, .85), sh(base, 1.15), sh(base, .95)))
        d.line([p, (p[0], p[1]-h+1)], fill=col)
    ln(a, b, sh(base, .5))
    for k in range(int(abs(b[0]-a[0]))):
        if k % 2 == 0: px((lerp(a, b, k/abs(b[0]-a[0]))[0], lerp(a, b, k/abs(b[0]-a[0]))[1]+1), sh(base, .6))
    poly(q, None, sh(base, .55))

def gable_i(i0, j0, w, dd, z, r, col=ROOF, wall=PL, thatch=False):
    i1, j1 = i0+w, j0+dd; jm = j0+dd/2
    sl = thatch_slope if thatch else tile_slope
    sl([P(i0, j0, z), P(i1, j0, z), P(i1, jm, z+r), P(i0, jm, z+r)], sh(col, 1.08))
    sl([P(i0, j1, z), P(i1, j1, z), P(i1, jm, z+r), P(i0, jm, z+r)], sh(col, .95))
    poly([P(i1, j0, z), P(i1, j1, z), P(i1, jm, z+r)], wall['R'], sh(wall['R'], .55))
    ln(P(i0, jm, z+r), P(i1, jm, z+r), sh(col, .5))

def gable_j(i0, j0, w, dd, z, r, col=ROOF, wall=PL):
    i1, j1 = i0+w, j0+dd; im = i0+w/2
    tile_slope([P(i0, j0, z), P(i0, j1, z), P(im, j1, z+r), P(im, j0, z+r)], sh(col, 1.08))
    tile_slope([P(i1, j0, z), P(i1, j1, z), P(im, j1, z+r), P(im, j0, z+r)], sh(col, .8))
    poly([P(i0, j1, z), P(i1, j1, z), P(im, j1, z+r)], wall['L'], sh(wall['L'], .55))
    ln(P(im, j0, z+r), P(im, j1, z+r), sh(col, .5))

def pyramid(i0, j0, w, z, r, col=ROOF):
    i1, j1 = i0+w, j0+w; ap = P(i0+w/2, j0+w/2, z+r)
    tile_slope([P(i0, j1, z), P(i1, j1, z), ap, ap], sh(col, .98))
    tile_slope([P(i1, j1, z), P(i1, j0, z), ap, ap], sh(col, .78))

# ---------------- props ----------------
def cypress(i, j, h=26):
    b = P(i, j); x, y = b
    shadow_ell((x, y-2), 3, 2, h)
    def draw():
        pts = [(x, y-h), (x+3, y-h*.7), (x+4, y-h*.35), (x+3.5, y-2), (x, y), (x-3.5, y-2), (x-4, y-h*.35), (x-3, y-h*.7)]
        poly(pts, hx('#2f6b3a'), hx('#1d4426'))
        poly([(x, y-h), (x-3, y-h*.7), (x-4, y-h*.35), (x-3.5, y-2), (x, y)], hx('#3f8a4a'))
        for _ in range(18):
            px((x+random.uniform(-3, 3), y-random.uniform(2, h-3)), hx('#25552e'))
        for k in range(1, 4):
            ln((x-3, y-h*k/4.2), (x+3, y-h*k/4.2+1), hx('#24532d'))
        poly(pts, None, hx('#1d4426'))
    return draw

def pine(i, j):
    b = P(i, j); x, y = b
    shadow_ell((x, y-20), 10, 4, 6)
    def draw():
        ln((x, y), (x, y-18), hx('#4a3020')); ln((x+1, y), (x+1, y-18), hx('#6b4a30'))
        d.ellipse([x-11, y-27, x+11, y-17], fill=hx('#3f7d4a'), outline=hx('#1f4428'))
        d.ellipse([x-10, y-27, x+5, y-20], fill=hx('#4f9459'))
        for _ in range(25):
            px((x+random.uniform(-9, 9), y-random.uniform(19, 26)), hx('#336a3c'))
    return draw

def olive(i, j):
    b = P(i, j); x, y = b
    shadow_ell((x, y-6), 5, 3, 10)
    def draw():
        ln((x, y), (x+1, y-7), hx('#5a3a22')); ln((x+1, y), (x+2, y-7), hx('#5a3a22'))
        d.ellipse([x-6, y-15, x+6, y-6], fill=hx('#8f9c5a'), outline=hx('#545c2f'))
        d.ellipse([x-5, y-15, x+2, y-10], fill=hx('#a9b46e'))
        for _ in range(10): px((x+random.uniform(-5, 5), y-random.uniform(7, 14)), hx('#6f7a42'))
    return draw

def person(i, j, tunic, extra=None, f=0):
    """f = walk frame 0-3: 0 and 2 are strides (legs apart), 1 and 3 pass (body bobs up)."""
    x, y = R(P(i, j))
    sd.ellipse([x-1, y-1, x+4, y+1], fill=255)
    def draw():
        leg, back = (hx('#0b0a0d'), hx('#1c1a20')) if extra == 'thief' else (hx('#3a2418'), hx('#5a4030'))
        if f % 2 == 0:
            d.line([(x-1, y-2), (x-2, y)], fill=leg if f == 0 else back)
            d.line([(x+1, y-2), (x+2, y)], fill=back if f == 0 else leg)
        else:
            d.line([(x, y-2), (x, y)], fill=leg); d.point((x+1 if f == 1 else x-1, y-1), fill=back)
        u = y - (f % 2)   # body bobs up a pixel mid-step
        d.rectangle([x-2, u-6, x+2, u-3], fill=hx(tunic)); d.point((x+2, u-6), fill=sh(tunic, .7))
        arm = {0: (x-3, u-4), 1: (x-2, u-3), 2: (x+3, u-4), 3: (x+2, u-3)}[f]
        d.point(arm, fill=hx('#e9b98f'))
        d.rectangle([x-1, u-8, x+1, u-7], fill=hx('#e9b98f'))
        if extra == 'helmet':
            d.rectangle([x-1, u-9, x+1, u-9], fill=hx('#d9a63a')); d.point((x, u-10), fill=hx('#c0392b'))
            d.rectangle([x+3, u-4, x+4, u-3], fill=hx('#3b7fc4'))
        if extra == 'water':   # helmet + a full bucket held out in front, water slopping
            d.rectangle([x-1, u-9, x+1, u-9], fill=hx('#d9a63a')); d.point((x, u-10), fill=hx('#c0392b'))
            d.rectangle([x+3, u-6, x+6, u-2], fill=hx('#8a6a42'), outline=hx('#4a2e1c'))
            d.line([(x+3, u-6), (x+6, u-6)], fill=hx('#7cc4f0'))
            d.point((x+2, u-5), fill=hx('#e9b98f'))
            d.point((x+5 + (f % 2), u-8 + (f % 2)), fill=hx('#9fd8ff'))
        if extra == 'basket':
            d.rectangle([x-2, u-10, x+2, u-9], fill=hx('#b8874f')); d.point((x-1, u-11), fill=hx('#e0782a')); d.point((x+1, u-11), fill=hx('#7aa83a'))
        if extra == 'bundle':
            d.rectangle([x-4, u-7, x-2, u-5], fill=hx('#c9a26b'))
        if extra == 'sword':   # prefect fighting: helmet, round shield, sword swinging up (f 0/1) and down (2/3)
            d.rectangle([x-1, u-9, x+1, u-9], fill=hx('#d9a63a')); d.point((x, u-10), fill=hx('#c0392b'))
            d.ellipse([x-5, u-7, x-2, u-3], fill=hx('#b8322a'), outline=hx('#d9a63a'))
            if f < 2: d.line([(x+2, u-5), (x+4, u-11)], fill=hx('#dfe6ea')); d.point((x+2, u-5), fill=hx('#e9b98f'))
            else: d.line([(x+2, u-4), (x+7, u-3)], fill=hx('#dfe6ea')); d.point((x+2, u-4), fill=hx('#e9b98f'))
        if extra == 'cheer':   # prefect cheering: helmet, both arms (and sword) up
            d.rectangle([x-1, u-9, x+1, u-9], fill=hx('#d9a63a')); d.point((x, u-10), fill=hx('#c0392b'))
            d.line([(x-2, u-6), (x-3, u-10)], fill=hx('#e9b98f')); d.line([(x+2, u-6), (x+3, u-10)], fill=hx('#e9b98f'))
            d.line([(x+3, u-10), (x+4, u-14)], fill=hx('#dfe6ea'))
        if extra == 'thief':   # bandit: black hooded cloak, masked face, dagger
            d.rectangle([x-2, u-6, x+2, u-3], fill=hx('#17151b')); d.point((x+2, u-6), fill=hx('#2a2730'))
            d.line([(x-3, u-6), (x-4, u-1 + (f % 2))], fill=hx('#0e0d11')); d.line([(x-2, u-2), (x-3, u)], fill=hx('#0e0d11'))   # cloak tail
            d.rectangle([x-2, u-10, x+2, u-7], fill=hx('#0e0d11')); d.point((x, u-11), fill=hx('#0e0d11'))   # pointed hood
            d.line([(x-1, u-8), (x+1, u-8)], fill=hx('#e9b98f')); d.point((x+1, u-8), fill=hx('#f2f2f2'))   # eye slit
            d.line([(x+2, u-5), (x+5, u-8 + (f % 2) * 2)], fill=hx('#cfd6da')); d.point((x+2, u-5), fill=hx('#3a2a20'))
        if extra == 'dance':   # prefect victory dance: helmet, arms waving, sword up on 0/2
            d.rectangle([x-1, u-9, x+1, u-9], fill=hx('#d9a63a')); d.point((x, u-10), fill=hx('#c0392b'))
            la = [(x-3, u-10), (x-4, u-6), (x-3, u-11), (x-4, u-7)][f]; ra = [(x+4, u-6), (x+3, u-10), (x+4, u-7), (x+3, u-11)][f]
            d.line([(x-2, u-6), la], fill=hx('#e9b98f')); d.line([(x+2, u-6), ra], fill=hx('#e9b98f'))
            if f in (1, 3): d.line([ra, (ra[0]+1, ra[1]-4)], fill=hx('#dfe6ea'))
        if extra == 'hood':    # bandit: dark hood and a club
            d.rectangle([x-2, u-9, x+2, u-7], fill=hx('#2b2622')); d.point((x, u-8), fill=hx('#e9b98f'))
            d.line([(x+2, u-5), (x+5, u-9 + (f % 2) * 2)], fill=hx('#6b4528'))
    return draw

CART_LOAD = 'grain'   # what a plain cart carries: grain, stone or iron
def cart_load(x0, y0, x1, y1):
    if CART_LOAD == 'grain':
        d.ellipse([x0, y0, x1, y1], fill=hx('#e9bd45'), outline=hx('#a07d22'))
    elif CART_LOAD == 'stone':   # pale cut blocks
        w = (x1 - x0) // 2
        for bx, by in ((x0, y0+3), (x0+w, y0+3), (x0+w//2, y0)):
            d.rectangle([bx, by, bx+w, by+3], fill=hx('#e4ddd0'), outline=hx('#8a8478'))
    elif CART_LOAD == 'fish':    # wicker basket of silver fish
        d.ellipse([x0, y0+2, x1, y1+1], fill=hx('#b8874f'), outline=hx('#6b4528'))
        for k in range(3):
            fx = x0 + 1 + k * (x1 - x0 - 2) // 3
            d.line([(fx, y0+2), (fx+3, y0+1)], fill=hx('#c9d6dc')); d.point((fx+3, y0+2), fill=hx('#7f97a3'))
    elif CART_LOAD == 'tools':   # crate with tool handles sticking out
        d.rectangle([x0+1, y0+2, x1-1, y1], fill=hx('#9a6a3e'), outline=hx('#4a2e1c'))
        for k, fx in enumerate((x0+2, x0+4, x1-3)):
            d.line([(fx, y0+2), (fx+1, y0-3)], fill=hx('#c9a26b')); d.point((fx+1, y0-4), fill=hx('#8a8f96'))
    elif CART_LOAD == 'weapons': # spears and a red shield
        for k, fx in enumerate((x0+1, x0+3, x0+5)):
            d.line([(fx, y1), (fx+3, y0-4)], fill=hx('#6b4528')); d.point((fx+3, y0-5), fill=hx('#c9ced4'))
        d.ellipse([x1-6, y0, x1, y1], fill=hx('#b8322a'), outline=hx('#5a1410')); d.point((x1-3, y0+3), fill=hx('#e8b923'))
    elif CART_LOAD == 'baggage': # a family's belongings: chest, rolled blanket, pot, bundle
        w, h = x1 - x0, y1 - y0
        d.rectangle([x0, y0+h//2-1, x0+w//2, y1], fill=hx('#8a5a30'), outline=hx('#3a2214'))
        d.line([(x0, y0+h//2+1), (x0+w//2, y0+h//2+1)], fill=hx('#e0b040'))
        d.ellipse([x0+w//2-1, y0+1, x1+1, y0+h//2+2], fill=hx('#b8322a'), outline=hx('#5a1410'))
        d.line([(x0+w//2+2, y0+2), (x0+w//2+2, y0+h//2+1)], fill=hx('#e8d8b0'))
        d.ellipse([x0+w//2+1, y0+h//2, x1, y1+1], fill=hx('#c8703a'), outline=hx('#6b3418'))
        d.ellipse([x0+1, y0-2, x0+w//2, y0+h//2], fill=hx('#e6dcc2'), outline=hx('#8a7a5a'))
    else:                        # dark rusty iron ore lumps
        for k, (bx, by) in enumerate(((x0+1, y0+3), (x0+(x1-x0)//2, y0+3), (x0+(x1-x0)//3, y0))):
            d.ellipse([bx-1, by, bx+4, by+4], fill=hx('#5a3a33') if k % 2 else hx('#7a4434'), outline=hx('#2a1a18'))
            d.point((bx+1, by+1), fill=hx('#c0603a'))

def cart(i, j, horse=False, f=0):
    """f = frame 0-3: legs trot and the wheel turns."""
    x, y = R(P(i, j))
    sd.polygon([(x-8, y), (x+12, y+2), (x+16, y-2), (x-2, y-4)], fill=255)
    def draw():
        nonlocal y
        # ox
        if horse:
            up = (6, 13) if f % 2 == 0 else (7, 12)          # diagonal leg pairs lift in turn
            for k in (6, 7, 12, 13):
                lift = 1 if k in up else 0
                d.line([(x+k + (lift if k > 9 else -lift), y-5), (x+k + (lift if k > 9 else -lift), y - lift)], fill=hx('#3a2214'))
            bob = f % 2
            y0 = y; y = y - bob
            d.rectangle([x+5, y-10, x+14, y-5], fill=hx('#9a5a30'), outline=hx('#3a2214'))
            d.line([(x+6, y-9), (x+12, y-9)], fill=hx('#b8743f'))
            d.polygon([(x+13, y-9), (x+15, y-15), (x+18, y-15), (x+19, y-12), (x+17, y-12), (x+15, y-8)], fill=hx('#9a5a30'), outline=hx('#3a2214'))
            d.line([(x+14, y-15), (x+13, y-10)], fill=hx('#2a1810')); d.point((x+15, y-16), fill=hx('#2a1810'))
            d.point((x+17, y-14), fill=hx('#1a1010'))
            d.line([(x+4, y-9), (x+3, y-5)], fill=hx('#2a1810'))
            d.line([(x+1, y-6), (x+5, y-7)], fill=hx('#5a3a22'))
            y = y0
        else:
            d.rectangle([x+5, y-6, x+11, y-3], fill=hx('#8b5a3a'), outline=hx('#4a2e1c'))
            d.rectangle([x+11, y-7, x+13, y-5], fill=hx('#7a4b2e')); d.point((x+12, y-8), fill=hx('#efe6d2'))
            for k in (6, 10):
                lift = 1 if (k == 6) == (f % 2 == 0) else 0
                d.line([(x+k, y-2), (x+k, y-lift)], fill=hx('#4a2e1c'))
        d.line([(x+1, y-4), (x+5, y-4)], fill=hx('#5a3a22'))
        # cart
        d.polygon([(x-8, y-7), (x+1, y-5), (x+1, y-1), (x-8, y-3)], fill=hx('#9a6a3e'), outline=hx('#4a2e1c'))
        if horse and CART_LOAD == 'baggage':
            cart_load(x-9, y-13, x+0, y-5)
        elif horse:
            for q, (dx, dy) in enumerate(((-7, -9), (-4, -8), (-6, -12))):
                d.ellipse([x+dx-2, y+dy-3, x+dx+2, y+dy+2], fill=hx('#c8673a'), outline=hx('#7a3b20'))
            d.rectangle([x-3, y-11, x+0, y-8], fill=hx('#b8874f'), outline=hx('#6b4528'))
        else:
            cart_load(x-9, y-12, x+0, y-5)
        d.ellipse([x-6, y-3, x-2, y+1], fill=hx('#5a3a22'), outline=hx('#3a2418'))
        # spokes turn with the frame
        sp_ = [((x-5, y-1), (x-3, y-1)), ((x-5, y-2), (x-3, y)), ((x-4, y-2), (x-4, y)), ((x-3, y-2), (x-5, y))][f % 4]
        d.line(list(sp_), fill=hx('#c9a26b'))
    return draw

def person_v(i, j, tunic, extra=None, f=0, facing='d'):
    """Walking toward the viewer (facing 'd', down the screen) or away ('u')."""
    x, y = R(P(i, j))
    sd.ellipse([x-2, y-1, x+3, y+1], fill=255)
    def draw():
        leg = hx('#3a2418')
        # legs side by side; one lifts each step
        la = 1 if f == 1 else 0; lb = 1 if f == 3 else 0
        d.line([(x-1, y-2), (x-1, y-la)], fill=leg); d.line([(x+1, y-2), (x+1, y-lb)], fill=leg)
        u = y - (f % 2)
        d.rectangle([x-2, u-6, x+2, u-3], fill=hx(tunic)); d.line([(x+2, u-6), (x+2, u-3)], fill=sh(tunic, .75))
        skin = hx('#e9b98f')
        sw = (0, 1, 0, -1)[f]                      # arms swing up and down
        d.point((x-3, u-4 - max(0, sw)), fill=skin); d.point((x+3, u-4 - max(0, -sw)), fill=skin)
        if facing == 'd':
            d.rectangle([x-1, u-8, x+1, u-7], fill=skin); d.point((x-1, u-8), fill=hx('#5a3a22')); d.point((x+1, u-8), fill=hx('#5a3a22'))
            d.line([(x-1, u-9), (x+1, u-9)], fill=hx('#5a3a22'))
        else:
            d.rectangle([x-1, u-9, x+1, u-7], fill=hx('#5a3a22'))
        if extra == 'helmet':
            d.rectangle([x-1, u-10, x+1, u-9], fill=hx('#d9a63a')); d.point((x, u-11), fill=hx('#c0392b'))
            d.rectangle([x+3, u-5, x+4, u-3], fill=hx('#3b7fc4'))
        if extra == 'water':
            d.rectangle([x-1, u-10, x+1, u-9], fill=hx('#d9a63a')); d.point((x, u-11), fill=hx('#c0392b'))
            bx = x+2 if facing == 'd' else x-6
            d.rectangle([bx, u-5, bx+4, u-1], fill=hx('#8a6a42'), outline=hx('#4a2e1c'))
            d.line([(bx, u-5), (bx+4, u-5)], fill=hx('#7cc4f0'))
            d.point((bx+1 + (f % 2) * 2, u-7), fill=hx('#9fd8ff'))
        if extra == 'bundle':
            if facing == 'u': d.rectangle([x-2, u-7, x+2, u-4], fill=hx('#c9a26b'), outline=hx('#9a7a48'))
            else: d.rectangle([x+2, u-8, x+4, u-6], fill=hx('#c9a26b'))
    return draw

def _animal_front(x, y, f, horse, facing):
    """Horse or ox seen from the front ('d') or from behind ('u'), feet at (x, y)."""
    body, dark = (hx('#9a5a30'), hx('#3a2214')) if horse else (hx('#8b5a3a'), hx('#4a2e1c'))
    lift = (f % 2 == 0)
    for k, lx in enumerate((-3, -1, 1, 3)):
        up = 1 if ((k in (0, 3)) == lift) else 0
        d.line([(x+lx, y-5), (x+lx, y-up)], fill=dark)
    b = f % 2
    d.rectangle([x-4, y-11-b, x+4, y-5-b], fill=body, outline=dark)
    if facing == 'd':
        if horse:
            d.rectangle([x-1, y-17-b, x+1, y-8-b], fill=body, outline=dark)
            d.point((x-2, y-17-b), fill=dark); d.point((x+2, y-17-b), fill=dark)
            d.point((x-1, y-14-b), fill=hx('#1a1010')); d.point((x+1, y-14-b), fill=hx('#1a1010'))
            d.line([(x, y-18-b), (x, y-15-b)], fill=hx('#2a1810'))
        else:
            d.rectangle([x-2, y-10-b, x+2, y-6-b], fill=hx('#7a4b2e'), outline=dark)
            d.point((x-3, y-11-b), fill=hx('#efe6d2')); d.point((x+3, y-11-b), fill=hx('#efe6d2'))
    else:
        d.line([(x, y-11-b), (x + (1 if f in (1, 2) else -1), y-6-b)], fill=hx('#2a1810'))   # tail swishes
        if horse:
            d.rectangle([x-1, y-15-b, x+1, y-11-b], fill=body); d.point((x-1, y-16-b), fill=dark); d.point((x+1, y-16-b), fill=dark)

def _cart_box(x, y, f, horse, facing):
    """The cart seen end-on, wheels at its sides."""
    d.rectangle([x-5, y-7, x+5, y-2], fill=hx('#9a6a3e'), outline=hx('#4a2e1c'))
    if horse and CART_LOAD == 'baggage':
        cart_load(x-5, y-13, x+5, y-6)
    elif horse:
        for dx, dy in ((-3, -9), (1, -9), (-1, -12)):
            d.ellipse([x+dx-2, y+dy-2, x+dx+2, y+dy+2], fill=hx('#c8673a'), outline=hx('#7a3b20'))
        d.rectangle([x+2, y-12, x+5, y-9], fill=hx('#b8874f'), outline=hx('#6b4528'))
    else:
        cart_load(x-4, y-12, x+4, y-6)
    for wx in (x-7, x+6):
        d.rectangle([wx, y-5, wx+1, y+1], fill=hx('#5a3a22'), outline=hx('#3a2418'))
        d.point((wx, y-4 + (f % 4) * 1.5), fill=hx('#c9a26b'))   # a spoke moving round

def cart_v(i, j, horse=False, f=0, facing='d'):
    """Cart going down the screen (animal in front, nearer us) or up (cart nearer us)."""
    x, y = R(P(i, j))
    sd.ellipse([x-8, y-8, x+8, y+3], fill=255)
    def draw():
        if facing == 'd':
            _cart_box(x, y - 6, f, horse, facing)
            d.line([(x-1, y-7), (x-1, y-4)], fill=hx('#5a3a22')); d.line([(x+1, y-7), (x+1, y-4)], fill=hx('#5a3a22'))
            _animal_front(x, y + 3, f, horse, 'd')
        else:
            _animal_front(x, y - 6, f, horse, 'u')
            d.line([(x-1, y-5), (x-1, y-2)], fill=hx('#5a3a22')); d.line([(x+1, y-5), (x+1, y-2)], fill=hx('#5a3a22'))
            _cart_box(x, y + 3, f, horse, facing)
    return draw

def flames(c):
    x, y = R(c)
    for k in range(30):
        dx = random.randint(-7, 7); h = random.randint(8, 20) - abs(dx)
        d.line([(x+dx, y), (x+dx, y-max(h, 2))], fill=hx('#f07a23'))
        if h > 5: d.line([(x+dx, y-1), (x+dx, y-h+3)], fill=hx('#ffd04a'))
    for k, (dx, dy, r) in enumerate([(2, -16, 3), (5, -22, 4), (9, -29, 5)]):
        d.ellipse([x+dx-r, y+dy-r, x+dx+r, y+dy+r], fill=sh('#8a8a8e', 1 + k*.12))

# ---------------- buildings ----------------
LBL = []
def label(i, j, z, text):
    LBL.append((P(i, j, z), text))

def tent(i, j, fire=False):
    i0, j0, w = i+.2, j+.15, .6
    shadow_box(i0, j0, w, .7, 6)
    def draw():
        before = img.copy() if fire else None
        _tent_draw(i0, j0, w)
        if fire: burn(before, (i+.25, j+.25, .5), 3)
    return draw
def _tent_draw(i0, j0, w):
    if True:
        gable_j(i0, j0, w, .7, 0, 11, col=hx('#8f6a42'), wall={'L': hx('#a57c4e'), 'R': hx('#7a5a36')})
        poly([P(i0+.22, j0+.7, 0), P(i0+.38, j0+.7, 0), P(i0+.3, j0+.7, 7)], hx('#3a2418'))
        t = P(i0+.3, j0+.35, 11)
        ln(t, (t[0], t[1]-6), hx('#5a3a22'))
        poly([(t[0]+1, t[1]-6), (t[0]+5, t[1]-5), (t[0]+1, t[1]-3)], hx('#c0392b'))

CHAR = .84
def burn(before, fp, flames_n=None):
    global d
    diff = ImageChops.difference(img, before).convert('L').point(lambda v: 255 if v else 0)
    dark = Image.blend(img, Image.new('RGBA', img.size, (14, 10, 9, 255)), CHAR)
    img.paste(Image.composite(dark, img, diff))
    d = ImageDraw.Draw(img)
    bb = diff.getbbox()
    if bb:
        for _ in range(int((bb[2]-bb[0])*(bb[3]-bb[1])*.05)):
            x, y = random.randint(bb[0], bb[2]-1), random.randint(bb[1], bb[3]-1)
            if diff.getpixel((x, y)): d.point((x, y), fill=random.choice([(60, 40, 32), (10, 8, 8), (120, 50, 20)]))
    i0, j0, w = fp
    for k in range(flames_n if flames_n is not None else int(w*w*5)+3):
        a, b = i0+random.uniform(.1, w-.1), j0+random.uniform(.1, w-.1)
        x, y = R(P(a, b, random.randint(4, 12)))
        h = random.randint(5, 10)
        d.polygon([(x-2, y), (x, y-h), (x+2, y)], fill=hx('#ff5a1f'))
        d.polygon([(x-1, y), (x, y-h//2), (x+1, y)], fill=hx('#ffd23f'))

def house(i, j, fire=False):
    i0, j0, w = i+.15, j+.15, .7
    shadow_box(i0, j0, w, w, 16)
    def draw():
        before = img.copy() if fire else None
        wall_box(i0, j0, w, w, 0, 9, band=False)
        on_L(i0+.25, i0+.45, j0+w, 0, 6, hx('#2b1f22'), arch=True)
        on_R(j0+.3, j0+.42, i0+w, 4, 6, hx('#2b1f22'))
        gable_i(i0-.06, j0-.06, w+.12, w+.12, 9, 7)
        if fire: burn(before, (i, j, 1))
    return draw

def hovel(i, j, fire=False):
    i0, j0, w = i+.18, j+.18, .64
    shadow_box(i0, j0, w, w, 13)
    def draw():
        before = img.copy() if fire else None
        wall_box(i0, j0, w, w, 0, 7, 'mud')
        on_L(i0+.22, i0+.4, j0+w, 0, 5, hx('#2b1f22'))
        gable_i(i0-.08, j0-.08, w+.16, w+.16, 7, 7, col=hx('#d4aa45'), wall=MUD, thatch=True)
        if fire: burn(before, (i, j, 1))
    return draw

def hut(i, j, fire=False):
    i0, j0, w = i+.15, j+.15, .7
    shadow_box(i0, j0, w, w, 16)
    def draw():
        wall_box(i0, j0, w, w, 0, 9)
        on_L(i0+.25, i0+.45, j0+w, 0, 6, hx('#2b1f22'), arch=True)
        on_R(j0+.3, j0+.42, i0+w, 4, 6, hx('#2b1f22'))
        gable_i(i0-.06, j0-.06, w+.12, w+.12, 9, 7)
        if fire: flames(P(i+.5, j+.5, 16))
    return draw

def villa(i, j):
    i0, j0, w = i+.08, j+.08, 1.84; ww = .58; i1, j1 = i0+w, j0+w; z = 10; r = 6
    shadow_box(i0, j0, w, w, 16)
    trees = [cypress(i0+.35, j0-.15, 30), cypress(i1+.1, j0+.4, 26)]
    def draw():
        trees[0]()
        poly([P(i0, j0), P(i1, j0), P(i1, j1), P(i0, j1)], hx('#d8cdb2'))
        # courtyard pool
        poly([P(i0+.75, j0+.75), P(i1-.75, j0+.75), P(i1-.75, j1-.75), P(i0+.75, j1-.75)], hx('#4a9fd0'), hx('#2f6f97'))
        wall_box(i0, j0, w, ww, 0, z)                  # back wing
        gable_i(i0-.05, j0-.05, w+.1, ww+.1, z, r)
        wall_box(i0, j0, ww, w, 0, z)                  # left wing
        gable_j(i0-.05, j0-.05, ww+.1, w+.1, z, r)
        trees[1]()
        wall_box(i1-ww, j0, ww, w, 0, z)               # right wing
        gable_j(i1-ww-.05, j0-.05, ww+.1, w+.1, z, r)
        wall_box(i0, j1-ww, w, ww, 0, z)               # front wing
        on_L(i0+.2, i0+.4, j1, 0, 7, hx('#2b1f22'), arch=True)
        on_L(i0+.82, i0+1.02, j1, 0, 8, hx('#7a5230'))
        on_L(i1-.4, i1-.2, j1, 0, 7, hx('#2b1f22'), arch=True)
        gable_i(i0-.05, j1-ww-.05, w+.1, ww+.1, z, r)
    return draw

def farm(i, j, n=3):
    shadow_box(i+.15, j+.15, .8, .8, 16)
    def draw():
        poly([P(i+.05, j+.05), P(i+n-.05, j+.05), P(i+n-.05, j+n-.05), P(i+.05, j+n-.05)], hx('#7a5634'), hx('#4f3620'))
        pts = []
        for a in range(int(n*19)):
            for b in range(int(n*19)):
                ii, jj = i+.08+a*.051+random.uniform(-.018, .018), j+.08+b*.051+random.uniform(-.018, .018)
                if ii < i+1.15 and jj < j+1.15: continue
                if ii > i+n-.08 or jj > j+n-.08: continue
                pts.append((ii+jj, ii, jj))
        pts.sort()
        for _, ii, jj in pts:
            p = R(P(ii, jj))
            hgt = random.choice((1, 1, 2, 2, 2, 3, 3, 4))
            stalk = random.choice((hx('#b8862a'), hx('#c9962c'), hx('#a87a24')))
            d.line([p, (p[0], p[1]-hgt+1)], fill=stalk)
            d.point((p[0], p[1]-hgt), fill=random.choice((hx('#f3d35a'), hx('#e9c24a'), hx('#ffe27a'))))
        # farmhouse
        wall_box(i+.15, j+.15, .8, .8, 0, 9)
        on_L(i+.35, i+.6, j+.95, 0, 7, hx('#2b1f22'), arch=True)
        gable_j(i+.1, j+.1, .9, .9, 9, 7)
        # hay + amphora
        c = R(P(i+1.3, j+.35)); d.ellipse([c[0]-4, c[1]-5, c[0]+4, c[1]+1], fill=hx('#e9bd45'), outline=hx('#9a7a22'))
    return draw

def market(i, j):
    shadow_box(i+.1, j+.1, 1.8, 1.8, 6)
    stalls = [(i+.15, j+.15), (i+1.05, j+.15), (i+.15, j+1.05), (i+1.05, j+1.05)]
    for a, b in stalls: shadow_box(a, b, .8, .8, 11)
    goods = ['#e0782a', '#7aa83a', '#c0392b', '#f0c93a']
    def draw():
        poly([P(i+.05, j+.05), P(i+1.95, j+.05), P(i+1.95, j+1.95), P(i+.05, j+1.95)], hx('#d9cfb6'), hx('#a89b7c'))
        for k in range(1, 6):
            ln(P(i+.05+k*.32, j+.05), P(i+.05+k*.32, j+1.95), hx('#c9bea2'))
        for idx, (a, b) in enumerate(stalls):
            wall_box(a+.1, b+.45, .6, .3, 0, 4, 'wood', top='#b8874f')
            for q in range(6):
                p = R(P(a+.15+q*.1, b+.6, 4)); d.rectangle([p[0], p[1]-2, p[0]+1, p[1]-1], fill=hx(goods[(idx+q) % 4]))
            for pa, pb in ((a+.1, b+.1), (a+.7, b+.1), (a+.1, b+.75), (a+.7, b+.75)):
                ln(P(pa, pb, 0), P(pa, pb, 12 if pb < b+.5 else 9), hx('#5a3a22'))
            # striped awning sloping toward front (j+)
            N = 6
            for s in range(N):
                u0, u1 = a+.05+.7*s/N, a+.05+.7*(s+1)/N
                col = hx('#1f9e93') if s % 2 == 0 else hx('#f1ead6')
                poly([P(u0, b+.05, 13), P(u1, b+.05, 13), P(u1, b+.8, 9), P(u0, b+.8, 9)], col)
            poly([P(a+.05, b+.05, 13), P(a+.75, b+.05, 13), P(a+.75, b+.8, 9), P(a+.05, b+.8, 9)], None, hx('#155f58'))
            for s in range(N):
                u = a+.05+.7*(s+.5)/N; p = R(P(u, b+.8, 9))
                d.point((p[0], p[1]+1), fill=hx('#1f9e93') if s % 2 == 0 else hx('#f1ead6'))
    return draw

def well(i, j):
    c = P(i+.5, j+.5); x, y = R(c)
    shadow_ell((x, y-2), 6, 3, 14)
    def draw():
        d.rectangle([x-7, y-5, x+7, y], fill=hx('#cfc4a6'))
        d.ellipse([x-7, y-3, x+7, y+3], fill=hx('#cfc4a6'), outline=hx('#8a7f63'))
        for k in (-4, 0, 4): d.line([(x+k, y-4), (x+k, y+2)], fill=hx('#b3a785'))
        d.ellipse([x-7, y-8, x+7, y-2], fill=hx('#e6dcc0'), outline=hx('#8a7f63'))
        d.ellipse([x-5, y-7, x+5, y-3], fill=hx('#3d9ad6'), outline=hx('#26658f'))
        d.point((x-2, y-6), fill=hx('#bfe6ff'))
        for k in (-7, 7): d.line([(x+k, y-5), (x+k, y-16)], fill=hx('#6b4a2e'))
        poly([(x-9, y-16), (x+9, y-16), (x, y-21)], hx('#c9673d'), hx('#7a3b20'))
        d.line([(x, y-16), (x, y-11)], fill=hx('#3a2418')); d.rectangle([x-1, y-11, x+1, y-9], fill=hx('#7c5230'))
    return draw

def prefecture_burning(i, j):
    inner = prefecture(i, j)
    def draw():
        before = img.copy(); inner(); burn(before, (i, j, 2))
    return draw
def prefecture(i, j):
    shadow_box(i+.1, j+.1, 1.8, 1.8, 18)
    shadow_box(i+.15, j+.15, .6, .6, 40)
    def draw():
        wall_box(i+.15, j+.15, .6, .6, 0, 32, 'brick')
        on_L(i+.33, i+.57, j+.75, 24, 29, hx('#2b1f22'))
        b = R(P(i+.45, j+.75, 27)); d.rectangle([b[0]-1, b[1]-1, b[0]+1, b[1]+1], fill=hx('#e0a632'))
        pyramid(i+.1, j+.1, .7, 32, 9, col=hx('#c8392a'))
        t = R(P(i+.45, j+.45, 41)); d.line([t, (t[0], t[1]-7)], fill=hx('#3a2418')); d.rectangle([t[0]+1, t[1]-7, t[0]+4, t[1]-4], fill=hx('#c0392b'))
        for (a0, b0, ww, dd) in ((i+.8, j+.1, 1.1, .75), (i+.1, j+.8, 1.8, 1.1)):
            wall_box(a0, b0, ww, dd, 0, 12, 'stone', band=False)
            L, Rt = faces(a0, b0, ww, dd, 4, 9)
            poly(L, hx('#c8352a'), hx('#7e1f18')); poly(Rt, hx('#a32b22'), hx('#6a1a14'))
        on_L(i+.75, i+1.15, j+1.9, 0, 9, hx('#2b1f22'), arch=True)
        for k in (.25, 1.45): on_L(i+k, i+k+.12, j+1.9, 5, 8, hx('#2b1f22'))
        gable_i(i+.05, j+.75, 1.9, 1.2, 12, 7, col=hx('#c8392a'), wall=ST)
        gable_j(i+.75, j+.05, 1.2, .75, 12, 6, col=hx('#c8392a'), wall=ST)
        # red banner on facade + water buckets
        bp = P(i+1.55, j+1.9, 12); ln(bp, (bp[0], bp[1]-8), hx('#3a2418'))
        bx, by = R(bp); d.rectangle([bx+1, by-8, bx+4, by-4], fill=hx('#c0392b')); d.point((bx+2, by-7), fill=hx('#e0a632'))
        for a in (.4, .7):
            p = R(P(i+1.97, j+a)); d.rectangle([p[0]-1, p[1]-4, p[0]+2, p[1]], fill=hx('#3b7fc4'), outline=hx('#22507e'))
    return draw

def trading_post(i, j):
    shadow_box(i+.1, j+.1, 1.8, 1.8, 18)
    def draw():
        wall_box(i+.1, j+.1, 1.5, 1.8, 0, 4, 'stone', band=False)
        wall_box(i+.1, j+.1, 1.5, 1.8, 4, 14, 'plaster', band=False)
        on_L(i+.5, i+1.1, j+1.9, 0, 10, hx('#6b4528'))
        ln(P(i+.8, j+1.9, 0), P(i+.8, j+1.9, 10), hx('#3a2418'))
        for k in (.4, 1.0, 1.5): on_R(j+.1+k, j+.1+k+.12, i+1.6, 8, 10, hx('#2b1f22'))
        gable_j(i+.05, j+.05, 1.6, 1.9, 14, 9)
        # purple awning over door
        poly([P(i+.4, j+1.9, 11), P(i+1.2, j+1.9, 11), P(i+1.2, j+2.15, 8), P(i+.4, j+2.15, 8)], hx('#7b4fc4'), hx('#4a2c80'))
        for s in range(1, 4): ln(P(i+.4+s*.2, j+1.9, 11), P(i+.4+s*.2, j+2.15, 8), hx('#9b74de'))
        # amphora stack + crates on the right
        for q, (a, b) in enumerate([(i+1.75, j+.4), (i+1.85, j+.6), (i+1.75, j+.8), (i+1.8, j+.5)]):
            p = R(P(a, b, 4 if q == 3 else 0)); d.ellipse([p[0]-2, p[1]-6, p[0]+2, p[1]], fill=hx('#c8673a'), outline=hx('#7a3b20'))
        wall_box(i+1.68, j+1.2, .3, .3, 0, 5, 'wood', top='#b8874f')
        wall_box(i+1.68, j+1.5, .3, .3, 0, 5, 'wood', top='#b8874f')
        # tall purple pennant
        b0 = P(i+.2, j+1.95); ln(b0, (b0[0], b0[1]-34), hx('#4a3020'))
        tx, ty = R((b0[0], b0[1]-34)); d.polygon([(tx+1, ty), (tx+10, ty+2), (tx+1, ty+5)], fill=hx('#8a5ad8'), outline=hx('#4a2c80'))
    return draw


# ---------------------------------------------------------------- extra pieces for the game
def prefecture1(i, j):
    """One-tile prefecture: stone base with a red band, brick tower, red roof, flag."""
    shadow_box(i+.12, j+.12, .76, .76, 36)
    def draw():
        wall_box(i+.12, j+.12, .76, .76, 0, 11, 'stone', band=False)
        L, Rt = faces(i+.12, j+.12, .76, .76, 4, 8)
        poly(L, hx('#c8352a'), hx('#7e1f18')); poly(Rt, hx('#a32b22'), hx('#6a1a14'))
        on_L(i+.36, i+.62, j+.88, 0, 8, hx('#2b1f22'), arch=True)
        wall_box(i+.24, j+.24, .52, .52, 11, 27, 'brick')
        on_L(i+.4, i+.58, j+.76, 20, 24, hx('#2b1f22'))
        pyramid(i+.19, j+.19, .62, 27, 8, col=hx('#c8392a'))
        t = R(P(i+.5, j+.5, 35)); d.line([t, (t[0], t[1]-7)], fill=hx('#3a2418'))
        d.rectangle([t[0]+1, t[1]-7, t[0]+4, t[1]-4], fill=hx('#c0392b'))
        p = R(P(i+.95, j+.45)); d.rectangle([p[0]-1, p[1]-4, p[0]+2, p[1]], fill=hx('#3b7fc4'), outline=hx('#22507e'))
    return draw

def plot(i, j):
    """Empty house plot waiting for settlers: bare earth and a small sign."""
    def draw():
        poly([P(i+.2, j+.2), P(i+.8, j+.2), P(i+.8, j+.8), P(i+.2, j+.8)], hx('#a98a5e'), hx('#7a6040'))
        noise_face(P(i+.2, j+.8), P(i+.8, j+.8), P(i+.8, j+.2), P(i+.2, j+.2), hx('#8f7350'), .15)
        x, y = R(P(i+.5, j+.5))
        d.line([(x, y), (x, y-9)], fill=hx('#5a3a22'))
        d.rectangle([x-4, y-12, x+4, y-8], fill=hx('#d9c08a'), outline=hx('#6b4a2e'))
    return draw

def rubble(i, j, n=1):
    """What is left after a fire."""
    def draw():
        poly([P(i+.05, j+.05), P(i+n-.05, j+.05), P(i+n-.05, j+n-.05), P(i+.05, j+n-.05)], hx('#3e3530'), hx('#231c18'))
        for _ in range(int(40*n*n)):
            a, b = i+random.uniform(.1, n-.1), j+random.uniform(.1, n-.1)
            x, y = R(P(a, b))
            c = random.choice((hx('#8a8070'), hx('#6b6258'), hx('#a49a88'), hx('#2a2220')))
            d.rectangle([x-1, y-random.randint(1, 3), x+random.randint(0, 2), y], fill=c)
        for _ in range(int(3*n)):
            a, b = i+random.uniform(.2, n-.2), j+random.uniform(.2, n-.2)
            p, q = R(P(a, b, 2)), R(P(a+.3, b-.1, 5))
            d.line([p, q], fill=hx('#1a1210'), width=2)
    return draw

def with_fire(maker, n):
    def mk(i, j):
        inner = maker(i, j)
        def draw():
            before = img.copy(); inner(); burn(before, (i, j, n), 3 if n == 1 else None)
        return draw
    return mk

def tp_cart(i, j):
    a = trading_post(i, j); b = cart(i+2.35, j+.75, True)
    return lambda: (a(), b())

# ---------------------------------------------------------------- stone and iron (Phase 2)
def rock(i, j, k=0):
    """A grey rock outcrop standing on one tile (cannot be built on)."""
    random.seed(300 + k)
    blobs = [(random.uniform(.25, .75), random.uniform(.25, .75), random.randint(6, 9), random.randint(9, 16)) for _ in range(3)]
    blobs.sort(key=lambda t: t[0] + t[1])
    for a, b, r, hgt in blobs:
        c = P(i+a, j+b); shadow_ell((c[0], c[1]-2), r, r*.5, hgt)
    def draw():
        poly([P(i+.05, j+.05), P(i+.95, j+.05), P(i+.95, j+.95), P(i+.05, j+.95)], hx('#8f9a62'))
        for a, b, r, hgt in blobs:
            x, y = R(P(i+a, j+b))
            pts = [(x-r, y), (x-r+1, y-hgt*.6), (x-r//2, y-hgt), (x+r//2, y-hgt+1), (x+r, y-hgt*.5), (x+r, y), (x, y+2)]
            poly(pts, hx('#9d968a'), hx('#4e4a44'))
            poly([(x-r//2, y-hgt), (x+r//2, y-hgt+1), (x+r, y-hgt*.5), (x+1, y-hgt*.45)], hx('#c4beb2'))
            poly([(x+1, y-hgt*.45), (x+r, y-hgt*.5), (x+r, y), (x, y+2)], hx('#7c766c'))
            for _ in range(6): px((x+random.uniform(-r+1, r-1), y-random.uniform(1, hgt-1)), hx('#6b665e'))
            ln((x-r//2+1, y-hgt+2), (x, y-hgt*.4), hx('#5d5850'))
    return draw

def ore_tile():
    def draw():
        diamond('#8f8a55', (('#7d6a44', .14), ('#9c5a3a', .07), ('#4e3a34', .05)))()
        for _ in range(9):
            a, b = random.uniform(.15, .85), random.uniform(.15, .85)
            x, y = R(P(a, b))
            d.rectangle([x, y-1, x+1, y], fill=random.choice((hx('#6a3a2c'), hx('#a0502e'), hx('#3e2a26'))))
    return draw

def stone_blocks(i, j, n=3, z=0):
    for k in range(n):
        a, b = i + (k % 2) * .28, j + (k // 2) * .22
        wall_box(a, b, .24, .18, z, z+4, 'stone', top='#efe9dc', band=False)

def quarry(i, j):
    """2x2: a pale cut pit, stacked blocks and a wooden lifting crane."""
    shadow_box(i+1.3, j+.2, .4, .4, 30)
    shadow_box(i+.2, j+1.3, .6, .5, 10)
    def draw():
        poly([P(i+.05, j+.05), P(i+1.95, j+.05), P(i+1.95, j+1.95), P(i+.05, j+1.95)], hx('#cbc3b0'), hx('#8a8272'))
        for _ in range(30):
            x, y = R(P(i+random.uniform(.1, 1.9), j+random.uniform(.1, 1.9)))
            d.point((x, y), fill=random.choice((hx('#a69d88'), hx('#ddd6c6'))))
        # the pit: two stepped terraces cut DOWN into the rock. We see the far
        # walls (inner back faces) and the floor; the near rim hides the rest.
        GROUND = hx('#cbc3b0')
        def pit(i0, j0, i1, j1, z0, z1, wall_l, wall_r, floor):
            poly([P(i0, j0, z0), P(i1, j0, z0), P(i1, j0, z1), P(i0, j0, z1)], hx(wall_l), hx('#6b6352'))
            poly([P(i0, j0, z0), P(i0, j1, z0), P(i0, j1, z1), P(i0, j0, z1)], hx(wall_r), hx('#6b6352'))
            poly([P(i0, j0, z1), P(i1, j0, z1), P(i1, j1, z1), P(i0, j1, z1)], hx(floor))
            for k in range(1, 4):   # chisel marks on the back wall
                a = P(i0 + (i1-i0)*k/4, j0, z0-1); ln(a, (a[0], a[1] + (z0-z1)*ZS*.6), hx('#8a8272'))
            # near rim: the ground in front of the pit covers the floor's front edge
            above = GROUND if z0 == 0 else hx(rimcol[0])
            poly([P(i0, j1, z0), P(i1, j1, z0), P(i1, j1, z1-1), P(i0, j1, z1-1)], above)
            poly([P(i1, j0, z0), P(i1, j1, z0), P(i1, j1, z1-1), P(i1, j0, z1-1)], above)
            ln(P(i0, j1, z0), P(i1, j1, z0), hx('#8a8272')); ln(P(i1, j0, z0), P(i1, j1, z0), hx('#8a8272'))
        rimcol = ['#a69d88']
        pit(i+.2, j+.2, i+1.2, j+1.15, 0, -7, '#a69d88', '#bdb4a0', '#a69d88')
        pit(i+.38, j+.36, i+.95, j+.9, -7, -14, '#8a8170', '#9c937e', '#857c68')
        stone_blocks(i+.48, j+.45, 2, -14)
        # cut blocks waiting for carts
        stone_blocks(i+1.35, j+1.3, 4)
        stone_blocks(i+1.45, j+1.4, 2, 4)
        # small tool shed
        wall_box(i+.2, j+1.35, .6, .45, 0, 7, 'wood')
        gable_i(i+.15, j+1.3, .7, .55, 7, 4, col=hx('#a0522d'), wall=WD)
        # treadwheel crane: a tall A-frame with a jib over the pit
        base = P(i+1.5, j+.4); top = (base[0], base[1]-28)
        ln((base[0]-4, base[1]), top, hx('#6b4528')); ln((base[0]+4, base[1]), top, hx('#6b4528'))
        ln((base[0]-3, base[1]-1), (top[0]-1, top[1]+1), hx('#9a6a3e'))
        jib = P(i+.75, j+.6, 30)
        ln(top, jib, hx('#5a3a22')); ln((top[0], top[1]+1), (jib[0], jib[1]+1), hx('#8b5a3a'))
        ln(jib, (jib[0], jib[1]+14), hx('#3a2418'))
        bx, by = R((jib[0], jib[1]+14)); d.rectangle([bx-2, by, bx+2, by+3], fill=hx('#e4ddd0'), outline=hx('#8a8478'))
        wx, wy = R((base[0], base[1]-8)); d.ellipse([wx-5, wy-5, wx+5, wy+5], outline=hx('#6b4528'))
        ln((wx-5, wy), (wx+5, wy), hx('#8b5a3a')); ln((wx, wy-5), (wx, wy+5), hx('#8b5a3a'))
    return draw

def mine(i, j):
    """2x2: a timber headframe over a dark shaft, an ore heap and a miners' hut."""
    shadow_box(i+.3, j+.3, .7, .7, 26)
    shadow_box(i+1.15, j+.2, .7, .6, 12)
    def draw():
        poly([P(i+.05, j+.05), P(i+1.95, j+.05), P(i+1.95, j+1.95), P(i+.05, j+1.95)], hx('#8a6a4e'), hx('#5a4230'))
        for _ in range(60):
            x, y = R(P(i+random.uniform(.1, 1.9), j+random.uniform(.1, 1.9)))
            d.point((x, y), fill=random.choice((hx('#6a3a2c'), hx('#9c5a3a'), hx('#4e3a34'), hx('#7a6040'))))
        # shaft
        poly([P(i+.4, j+.4), P(i+.9, j+.4), P(i+.9, j+.9), P(i+.4, j+.9)], hx('#1e1614'), hx('#5a3a22'))
        # headframe
        for a, b in ((.35, .35), (.95, .35), (.35, .95), (.95, .95)):
            ln(P(i+a, j+b), P(i+.65, j+.65, 26), hx('#6b4528'))
        ln(P(i+.35, j+.95), P(i+.95, j+.95), hx('#5a3a22'))
        t = R(P(i+.65, j+.65, 26)); d.ellipse([t[0]-4, t[1]-4, t[0]+4, t[1]+4], fill=None, outline=hx('#3a2418'))
        d.point(t, fill=hx('#3a2418')); ln(t, P(i+.65, j+.65, 4), hx('#2a1810'))
        # miners' hut
        wall_box(i+1.15, j+.2, .7, .6, 0, 9, 'brick', band=False)
        on_L(i+1.35, i+1.55, j+.8, 0, 6, hx('#2b1f22'))
        gable_i(i+1.1, j+.15, .8, .7, 9, 5)
        # ore heap and a little ore cart on rails
        c = R(P(i+1.4, j+1.45))
        d.polygon([(c[0]-12, c[1]+2), (c[0]-3, c[1]-9), (c[0]+4, c[1]-7), (c[0]+12, c[1]+2)], fill=hx('#5a3a33'), outline=hx('#2a1a18'))
        for _ in range(16):
            d.point((c[0]+random.randint(-8, 8), c[1]-random.randint(0, 6)), fill=random.choice((hx('#a0502e'), hx('#c0603a'), hx('#3e2a26'))))
        ln(P(i+.6, j+1.0), P(i+.6, j+1.9), hx('#4a4440')); ln(P(i+.8, j+1.0), P(i+.8, j+1.9), hx('#4a4440'))
        r = R(P(i+.7, j+1.45)); d.rectangle([r[0]-4, r[1]-5, r[0]+4, r[1]-1], fill=hx('#5a4a40'), outline=hx('#2a2220'))
        d.rectangle([r[0]-3, r[1]-7, r[0]+3, r[1]-5], fill=hx('#7a4434'))
    return draw

def warehouse(i, j):
    """2x2: a long brick storehouse (like a horreum) with a big door, crates and blocks."""
    shadow_box(i+.1, j+.15, 1.8, 1.2, 20)
    def draw():
        poly([P(i+.05, j+.05), P(i+1.95, j+.05), P(i+1.95, j+1.95), P(i+.05, j+1.95)], hx('#cdbf9c'), hx('#9a8b66'))
        wall_box(i+.1, j+.15, 1.8, 1.2, 0, 15, 'brick', band=True)
        on_L(i+.75, i+1.25, j+1.35, 0, 11, hx('#3a2a20'), arch=True)
        ln(P(i+1.0, j+1.35, 0), P(i+1.0, j+1.35, 11), hx('#6b4528'))
        for k in (.3, .7, 1.1): on_R(j+.15+k, j+.15+k+.1, i+1.9, 10, 13, hx('#2b1f22'))
        gable_i(i+.05, j+.1, 1.9, 1.3, 15, 9)
        # goods out front: crates, amphorae, stone blocks, an iron pile
        wall_box(i+.15, j+1.5, .3, .3, 0, 5, 'wood', top='#b8874f')
        wall_box(i+.2, j+1.55, .2, .2, 5, 9, 'wood', top='#c9985f')
        for q, (a, b) in enumerate([(i+.55, j+1.65), (i+.65, j+1.75)]):
            p = R(P(a, b)); d.ellipse([p[0]-2, p[1]-6, p[0]+2, p[1]], fill=hx('#c8673a'), outline=hx('#7a3b20'))
        stone_blocks(i+1.3, j+1.5, 2)
        c = R(P(i+1.75, j+1.75)); d.polygon([(c[0]-5, c[1]+1), (c[0]-1, c[1]-4), (c[0]+5, c[1]+1)], fill=hx('#5a3a33'), outline=hx('#2a1a18'))
    return draw

def senate(i, j):
    """3x3: marble steps, a row of white columns, a red-tiled pediment roof, gold eagle and red banners."""
    shadow_box(i+.2, j+.3, 2.6, 2.2, 30)
    MAR = {'L': hx('#f2efe6'), 'R': hx('#d6d1c4')}
    def draw():
        # paved forecourt
        poly([P(i+.05, j+.05), P(i+2.95, j+.05), P(i+2.95, j+2.95), P(i+.05, j+2.95)], hx('#e3dccb'), hx('#a89f88'))
        for k in range(1, 9): ln(P(i+.05+k*.32, j+.05), P(i+.05+k*.32, j+2.95), hx('#d3cab4'))
        # podium with steps at the front
        wall_box(i+.25, j+.3, 2.5, 2.0, 0, 6, 'stone', top='#ece6d8', band=False)
        for st in range(3):
            wall_box(i+.7, j+2.3+st*.12-.12, 1.6, .14, 0, 6-st*2, 'stone', top='#f0ebdf', band=False)
        # cella walls behind the columns
        L, Rt = faces(i+.45, j+.45, 2.1, 1.4, 6, 26)
        poly(L, MAR['L'], sh(MAR['L'], .6)); poly(Rt, MAR['R'], sh(MAR['R'], .6))
        on_L(i+1.25, i+1.75, j+1.85, 6, 18, hx('#3a2a20'), arch=True)
        # red band
        L2, R2 = faces(i+.45, j+.45, 2.1, 1.4, 22, 25)
        poly(L2, hx('#b8322a')); poly(R2, hx('#8f2620'))
        # columns along the front and right side
        for k in range(7):
            a = i+.4+k*.36
            p0, p1 = P(a, j+2.15, 6), P(a, j+2.15, 27)
            d.rectangle([R(p1)[0]-1, R(p1)[1], R(p0)[0]+1, R(p0)[1]], fill=hx('#fbf8f0'), outline=hx('#9a9484'))
            d.line([(R(p1)[0], R(p1)[1]+1), (R(p0)[0], R(p0)[1]-1)], fill=hx('#dcd6c8'))
        for k in range(1, 5):
            b = j+.45+k*.38
            p0, p1 = P(i+2.65, b, 6), P(i+2.65, b, 27)
            d.rectangle([R(p1)[0]-1, R(p1)[1], R(p0)[0]+1, R(p0)[1]], fill=hx('#e9e4d8'), outline=hx('#8a8474'))
        # entablature and roof
        wall_box(i+.3, j+.35, 2.45, 1.9, 27, 30, 'stone', band=False)
        gable_i(i+.25, j+.3, 2.55, 2.0, 30, 13, col=hx('#c0503a'), wall=MAR)
        # gold eagle on the ridge, red banners at the steps
        e = R(P(i+1.5, j+1.3, 44))
        d.line([(e[0], e[1]), (e[0], e[1]-7)], fill=hx('#6b4a2e'))
        d.polygon([(e[0]-5, e[1]-9), (e[0], e[1]-6), (e[0]+5, e[1]-9), (e[0]+2, e[1]-12), (e[0]-2, e[1]-12)], fill=hx('#e8b923'), outline=hx('#8a6a10'))
        for a in (i+.45, i+2.55):
            b0 = P(a, j+2.75); ln(b0, (b0[0], b0[1]-26), hx('#4a3020'))
            bx, by = R((b0[0], b0[1]-26))
            d.rectangle([bx+1, by, bx+5, by+11], fill=hx('#b8322a'), outline=hx('#6a1a14'))
            d.point((bx+3, by+3), fill=hx('#e8b923')); d.line([(bx+2, by+6), (bx+4, by+6)], fill=hx('#e8b923'))
    return draw

# ---------------------------------------------------------------- Phase 2 round 3
GOOD_KINDS = ('grain', 'fish', 'stone', 'iron', 'tools', 'weapons')

def good_stack(i, j, good, n):
    """n (1-4) stacks of one good sitting on a warehouse bay (one tile)."""
    spots = [(.3, .3), (.68, .3), (.3, .68), (.68, .68)][:n]
    spots.sort(key=lambda t: t[0] + t[1])
    def draw():
        for a, b in spots:
            x, y = R(P(i+a, j+b))
            if good == 'grain':
                for dx, dy in ((-3, 0), (2, 0), (0, -4)):
                    d.ellipse([x+dx-3, y+dy-5, x+dx+3, y+dy+1], fill=hx('#e2c27a'), outline=hx('#8f6f2e'))
                    d.point((x+dx, y+dy-5), fill=hx('#8f6f2e'))
            elif good == 'fish':
                d.ellipse([x-5, y-4, x+5, y+2], fill=hx('#b8874f'), outline=hx('#5a3a22'))
                d.line([(x-4, y-3), (x+4, y-3)], fill=hx('#8a5e34'))
                for k in range(3):
                    d.line([(x-3+k*2, y-4), (x-1+k*2, y-6)], fill=hx('#c9d6dc')); d.point((x-1+k*2, y-5), fill=hx('#6f8793'))
            elif good == 'stone':
                for dx, dy, h in ((-4, 0, 0), (1, 0, 0), (-2, -4, 1)):
                    d.rectangle([x+dx, y+dy-4, x+dx+4, y+dy], fill=hx('#e4ddd0'), outline=hx('#8a8478'))
                    d.line([(x+dx, y+dy-4), (x+dx+4, y+dy-4)], fill=hx('#f6f2ea'))
            elif good == 'iron':
                for row in range(3):
                    for k in range(3 - row):
                        bx = x - 5 + k * 4 + row * 2; by = y - row * 2
                        d.rectangle([bx, by-2, bx+3, by], fill=hx('#4a4f57'), outline=hx('#22262b'))
                        d.point((bx+1, by-2), fill=hx('#8a929c'))
            elif good == 'tools':
                d.rectangle([x-5, y-5, x+4, y], fill=hx('#9a6a3e'), outline=hx('#4a2e1c'))
                d.line([(x-5, y-3), (x+4, y-3)], fill=hx('#7c5230'))
                for fx in (x-3, x, x+3):
                    d.line([(fx, y-5), (fx+1, y-10)], fill=hx('#c9a26b')); d.rectangle([fx, y-11, fx+2, y-10], fill=hx('#8a8f96'))
            elif good == 'weapons':
                for fx in (x-4, x-2, x, x+2):
                    d.line([(fx, y), (fx, y-12)], fill=hx('#6b4528')); d.point((fx, y-13), fill=hx('#d9dee4'))
                d.line([(x-5, y-6), (x+3, y-6)], fill=hx('#4a2e1c'))
                d.ellipse([x+2, y-8, x+7, y], fill=hx('#b8322a'), outline=hx('#5a1410')); d.point((x+4, y-4), fill=hx('#e8b923'))
    return draw

def warehouse3(i, j):
    """3x3 store yard: timber decking in 8 bays, a small tiled gatehouse at the back-left corner."""
    shadow_box(i+.05, j+.05, .9, .9, 22)
    def draw():
        poly([P(i+.02, j+.02), P(i+2.98, j+.02), P(i+2.98, j+2.98), P(i+.02, j+2.98)], hx('#8a5e3a'), hx('#3a2418'))
        # raised deck edge
        L, Rt = faces(i+.02, j+.02, 2.96, 2.96, 0, 3)
        poly(L, hx('#6b4528'), hx('#3a2418')); poly(Rt, hx('#55361f'), hx('#3a2418'))
        for k in range(1, 30):   # planks
            a = i + .02 + k * .099
            ln(P(a, j+.04, 3), P(a, j+2.96, 3), hx('#7a5032') if k % 3 else hx('#9a6c44'))
        poly([P(i+.02, j+.02, 3), P(i+2.98, j+.02, 3), P(i+2.98, j+2.98, 3), P(i+.02, j+2.98, 3)], None, hx('#3a2418'))
        for k in (1, 2):         # bay dividers
            ln(P(i+k, j+.02, 3), P(i+k, j+2.98, 3), hx('#3a2418')); ln(P(i+.02, j+k, 3), P(i+2.98, j+k, 3), hx('#3a2418'))
            ln(P(i+k, j+.02, 4), P(i+k, j+2.98, 4), hx('#b8874f')); ln(P(i+.02, j+k, 4), P(i+2.98, j+k, 4), hx('#b8874f'))
        # gatehouse
        wall_box(i+.12, j+.12, .76, .76, 3, 15, 'stone', band=False)
        on_L(i+.3, i+.7, j+.88, 3, 12, hx('#2b1f22'), arch=True)
        on_R(j+.3, j+.7, i+.88, 3, 12, hx('#2b1f22'))
        pyramid(i+.05, j+.05, .9, 15, 9)
        # blue sign post at the front corner
        b0 = P(i+2.9, j+2.9); ln(b0, (b0[0], b0[1]-14), hx('#6b6b6b'))
        bx, by = R((b0[0], b0[1]-14)); d.rectangle([bx-5, by-3, bx+5, by+1], fill=hx('#2f5fa8'), outline=hx('#1a3560'))
    return draw

def wharf(i, j):
    """2x2 at the water's edge, Caesar 3 style: a big timber deck on piles over the water,
    an open timber frame for drying nets and fish, two small white sheds with tiled roofs,
    and steps down to a little landing jetty."""
    shadow_box(i+1.0, j+.12, .65, .5, 14+4)
    shadow_box(i+1.2, j+.75, .5, .45, 12+4)
    def draw():
        poly([P(i, j+.9), P(i+2, j+.9), P(i+2, j+2), P(i, j+2)], hx('#4a8fc4'))     # water
        for k in range(8):
            x, y = R(P(i+random.uniform(.1, 1.9), j+random.uniform(1.2, 1.95))); d.line([(x, y), (x+3, y)], fill=hx('#7cbbe3'))
        poly([P(i, j), P(i+2, j), P(i+2, j+.9), P(i, j+.9)], hx('#c9b48a'), hx('#8f7a50'))   # shore
        Z = 4; a0, a1, b0, b1 = i+.05, i+1.85, j+.08, j+1.55
        # stone-and-timber quay wall with piles, then the deck
        L, Rt = faces(a0, b0, a1-a0, b1-b0, -3, Z)
        poly(L, hx('#5a3a22')); poly(Rt, hx('#4a2e1c'))
        for k in range(10):
            ln(P(a0 + (a1-a0)*k/9, b1, -4), P(a0 + (a1-a0)*k/9, b1, Z), hx('#2e1c12'))
        for k in range(6):
            ln(P(a1, b0 + (b1-b0)*k/5, -4), P(a1, b0 + (b1-b0)*k/5, Z), hx('#2e1c12'))
        poly([P(a0, b0, Z), P(a1, b0, Z), P(a1, b1, Z), P(a0, b1, Z)], hx('#a8784a'), hx('#4a2e1c'))
        for k in range(1, 16): ln(P(a0 + (a1-a0)*k/16, b0, Z), P(a0 + (a1-a0)*k/16, b1, Z), hx('#8a5f38'))
        # steps down from the deck to a landing jetty at the front
        for k in range(3):
            poly([P(i+.4, b1 + k*.06, Z-1-k), P(i+.62, b1 + k*.06, Z-1-k), P(i+.62, b1+.06 + k*.06, Z-1-k), P(i+.4, b1+.06 + k*.06, Z-1-k)], hx('#8a5f38'), hx('#4a2e1c'))
        poly([P(i+.36, j+1.73, 0), P(i+.66, j+1.73, 0), P(i+.66, j+1.97, 0), P(i+.36, j+1.97, 0)], hx('#a8784a'), hx('#4a2e1c'))
        for u in (.38, .64):
            ln(P(i+u, j+1.95, 0), P(i+u, j+1.95, 5), hx('#2e1c12'))
        # open timber frame (posts and beams) over the left of the deck, nets and fish hung on it
        f0, f1, g0, g1, H = i+.15, i+.85, j+.35, j+1.3, 16
        posts = [(f0, g0), (f1, g0), (f0, g1), (f1, g1), ((f0+f1)/2, g0), ((f0+f1)/2, g1)]
        back = [q for q in posts if q[1] == g0]; front = [q for q in posts if q[1] == g1]
        for (u, v) in back: ln(P(u, v, Z), P(u, v, Z+H), hx('#4a2e1c'))
        # goods under the frame
        for (u, v) in ((.3, .6), (.45, .62), (.3, .85)):
            bx, by = R(P(i+u, j+v, Z)); d.rectangle([bx-3, by-7, bx+3, by], fill=hx('#8b5a3a'), outline=hx('#3a2418'))
            d.line([(bx-3, by-4), (bx+3, by-4)], fill=hx('#3a2418'))
        for (u, v) in ((.62, .75), (.7, 1.0), (.5, 1.05)):
            bx, by = R(P(i+u, j+v, Z)); d.ellipse([bx-4, by-4, bx+4, by+1], fill=hx('#b8874f'), outline=hx('#6b4528'))
            for t in range(3): d.point((bx-2+t*2, by-3), fill=hx('#c9d6dc'))
        for (u, v) in front: ln(P(u, v, Z), P(u, v, Z+H), hx('#4a2e1c'))
        for (u0, v0), (u1, v1) in (((f0, g0), (f1, g0)), ((f0, g1), (f1, g1)), ((f0, g0), (f0, g1)), ((f1, g0), (f1, g1))):
            ln(P(u0, v0, Z+H), P(u1, v1, Z+H), hx('#6b4528'))
        for k in range(1, 5):   # cross rafters
            u = f0 + (f1-f0)*k/5; ln(P(u, g0, Z+H), P(u, g1, Z+H), hx('#8b5a3a'))
        for k in range(1, 7):   # fish hung along the front beam
            q = R(lerp(P(f0, g1, Z+H), P(f1, g1, Z+H), k/7)); d.line([q, (q[0], q[1]+4)], fill=hx('#c9d6dc'))
        # two small white sheds with tiled roofs on the right of the deck
        WH = {'L': hx('#efe8d8'), 'R': hx('#d2cab6')}
        def shed(i0, j0, w, dd, h, along_i=True):
            L, Rt = faces(i0, j0, w, dd, Z, Z+h)
            poly(L, WH['L'], sh(WH['L'], .6)); poly(Rt, WH['R'], sh(WH['R'], .6))
            on_L(i0+w*.35, i0+w*.6, j0+dd, Z, Z+6, hx('#3a2a22'))
            on_R(j0+dd*.3, j0+dd*.5, i0+w, Z+4, Z+6, hx('#3a2a22'))
            if along_i: gable_i(i0-.05, j0-.05, w+.1, dd+.1, Z+h, 6, wall=WH)
            else: gable_j(i0-.05, j0-.05, w+.1, dd+.1, Z+h, 6, wall=WH)
        shed(i+1.0, j+.12, .65, .5, 10)
        shed(i+1.2, j+.75, .5, .45, 9, along_i=False)
        rx, ry = R(P(i+1.05, j+1.35, Z)); d.ellipse([rx-3, ry-2, rx+3, ry+1], outline=hx('#c9a26b'))
    return draw

def boat(f=0, facing='r', big=False):
    """Fishing boat seen from above at an angle (Caesar 3 style): a long pointed hull with a
    curled prow, open deck with benches, a fisherman, and a Roman rig: a square linen sail
    (red band at the foot) with a small triangular topsail (supparum) above the yard."""
    import math
    def draw():
        cx, cy = R(P(.5, .5)); cy += 2
        fl = -1 if facing == 'l' else 1
        ang = math.radians(22)
        ux, uy = math.cos(ang)*fl, math.sin(ang)          # along the hull (towards the prow)
        vx, vy = -math.sin(ang)*.5*fl, math.cos(ang)*.5   # across the hull, squashed for the view
        k = 1.4 if big else 1
        def at(a, b, z=0): return (cx + (ux*a + vx*b)*k, cy + (uy*a + vy*b)*k - z*k)
        bob = (0, 1, 0, -1)[f] * .4
        # wake ripples
        for k in range(3):
            d.point(R(at(-15-k*3, (k % 2)*3 - 1 + (f+k) % 2)), fill=hx('#bfe6ff'))
        # outer hull (dark rim) and its shadowed side
        hull = [at(-12, 0, 2), at(-9, -5, 3), at(4, -6, 3), at(12, -1, 4), at(14, 0, 7), at(12, 2, 4), at(4, 6, 2), at(-9, 5, 2)]
        side = [at(-9, 5, 2), at(4, 6, 2), at(12, 2, 4), at(11, 3, 0), at(3, 7, -1), at(-9, 6, -1)]
        d.polygon([R(q) for q in side], fill=hx('#4a2e1c'))
        d.polygon([R(q) for q in hull], fill=hx('#6b4528'), outline=hx('#2b1a10'))
        # deck inside the rim
        deck = [at(-10, 0, 2), at(-8, -3.5, 2), at(4, -4.5, 2), at(10, 0, 3), at(4, 4.5, 2), at(-8, 3.5, 2)]
        d.polygon([R(q) for q in deck], fill=hx('#c9a26b'))
        for a in (-5, 0, 5): d.line([R(at(a, -3.8, 2)), R(at(a, 3.8, 2))], fill=hx('#8b5a3a'))
        # curled prow post
        pr = at(14, 0, 7); d.line([R(pr), R(at(15, 0, 10))], fill=hx('#2b1a10')); d.point(R(at(14, 0, 11)), fill=hx('#2b1a10'))
        # net basket and catch
        b = R(at(-6, 1.5, 3)); d.ellipse([b[0]-2, b[1]-2, b[0]+2, b[1]+1], fill=hx('#b8874f'), outline=hx('#6b4528'))
        d.point((b[0]-1, b[1]-2), fill=hx('#c9d6dc')); d.point((b[0]+1, b[1]-2), fill=hx('#c9d6dc'))
        # fisherman at the stern with an oar
        m = R(at(-8, -1, 3)); d.rectangle([m[0]-1, m[1]-6, m[0]+1, m[1]-1], fill=hx('#d8cdb0')); d.rectangle([m[0]-1, m[1]-8, m[0]+1, m[1]-7], fill=hx('#e9b98f'))
        o = (0, -1, -2, -1)[f]; d.line([(m[0], m[1]-4), R(at(-14, 5 + o, -1))], fill=hx('#c9a26b'))
        # mast, yard and curved sail
        mb = at(1, 0, 2); mt = at(1, 0, 30)
        d.line([R(mb), R(mt)], fill=hx('#3a2418'))
        bl = (3, 4, 3, 2)[f]
        y0, y1 = at(-6, -2, 23), at(8, 2, 23)
        d.line([R(y0), R(y1)], fill=hx('#3a2418'))
        lo0, lo1 = at(-5, -1, 9), at(7, 1, 9)
        belly = (fl*bl, -1)
        sail = [y0, y1, (y1[0]+belly[0], y1[1]+7), (lo1[0]+belly[0], lo1[1]), (lo0[0]+belly[0], lo0[1]), (y0[0]+belly[0], y0[1]+7)]
        d.polygon([R(q) for q in sail], fill=hx('#e8d9b0') if big else hx('#f1ead6'), outline=hx('#7a6a4a'))
        # Roman topsail: a small linen triangle from the yard's ends up to the masthead
        top_sail = [at(-5, -1.7, 23), at(7, 1.7, 23), at(1, 0, 29)]
        d.polygon([R(q) for q in top_sail], fill=hx('#efe4c4'), outline=hx('#7a6a4a'))
        # bands on the sail, mapped onto the sail's own (slanted, bellied) shape
        TL, TR = y0, y1
        BR, BL = (lo1[0]+belly[0], lo1[1]), (lo0[0]+belly[0], lo0[1])
        def on_sail(u, v):
            top = lerp(TL, TR, u); bot = lerp(BL, BR, u); q = lerp(top, bot, v)
            return (q[0] + belly[0]*.5*math.sin(math.pi*v), q[1])
        def patch(u0, u1, v0, v1):
            d.polygon([R(on_sail(u0, v0)), R(on_sail(u1, v0)), R(on_sail(u1, v1)), R(on_sail(u0, v1))], fill=hx('#6a3fa8') if big else hx('#b8322a'))
        if big:   # merchant ship: purple stripes, oars along the side
            for v0 in (.15, .45, .75): patch(0, 1, v0, v0 + .12)
            # artemon: the small foresail on a raked spar over the prow
            fa, fb = at(11, 0, 6), at(17, 0, 15)
            d.line([R(fa), R(fb)], fill=hx('#3a2418'))
            d.polygon([R(at(13, -2, 14)), R(at(17, 0, 15)), R(at(16, 2, 8)), R(at(12, 0, 8))], fill=hx('#efe4c4'), outline=hx('#7a6a4a'))
            for a in range(-8, 10, 3): d.line([R(at(a, 6, 1)), R(at(a - 2, 10, -2))], fill=hx('#4a2e1c'))
        else: patch(0, 1, .8, .95)   # a plain linen sail with a red band near its foot
        # shading on the sail's lee side
        d.line([R((y1[0]+belly[0], y1[1]+7)), R((lo1[0]+belly[0], lo1[1]))], fill=hx('#cfc4a6'))
        d.polygon([R(mt), R((mt[0]+5*fl, mt[1]+1 + f % 2)), R((mt[0], mt[1]+2))], fill=hx('#b8322a'))
    return draw

def smithery(i, j):
    """2x2 brick forge: open front with a glowing hearth, anvil, smoking chimney, iron and finished goods."""
    shadow_box(i+.15, j+.15, 1.4, 1.0, 16)
    shadow_box(i+1.15, j+.2, .3, .3, 34)
    def draw():
        poly([P(i+.05, j+.05), P(i+1.95, j+.05), P(i+1.95, j+1.95), P(i+.05, j+1.95)], hx('#a89880'), hx('#6b5a40'))
        for _ in range(40):
            x, y = R(P(i+random.uniform(.1, 1.9), j+random.uniform(.1, 1.9))); d.point((x, y), fill=hx('#4a4038'))
        wall_box(i+.15, j+.15, 1.4, 1.0, 0, 13, 'brick', band=False)
        # open forge front with a glowing hearth
        on_L(i+.35, i+1.0, j+1.15, 0, 9, hx('#2a1a14'), arch=True)
        # hearth fire: a bed of embers with tongues of flame licking up
        g = R(P(i+.65, j+1.15, 1))
        d.rectangle([g[0]-7, g[1]-2, g[0]+7, g[1]+1], fill=hx('#5a1a0e'))
        for k in range(14): d.point((g[0]-6+k, g[1]-1 + (k % 2)), fill=random.choice((hx('#ff6a1a'), hx('#ffb03a'), hx('#c8320e'))))
        for dx, h in ((-5, 6), (-3, 10), (-1, 13), (1, 11), (3, 14), (5, 8), (6, 5)):
            x0, y0 = g[0]+dx, g[1]-1
            d.polygon([(x0-2, y0), (x0+2, y0), (x0+1, y0-h*.6), (x0 + (1 if dx % 2 else -1), y0-h)], fill=hx('#e8501a'))
            d.polygon([(x0-1, y0), (x0+1, y0), (x0, y0-h*.65)], fill=hx('#ff9a2a'))
            if h > 8: d.line([(x0, y0-1), (x0, y0-h*.35)], fill=hx('#ffe27a'))
        for dx, dy in ((-4, -15), (2, -17), (5, -13)): d.point((g[0]+dx, g[1]+dy), fill=hx('#ffd04a'))
        gable_i(i+.1, j+.1, 1.5, 1.1, 13, 7)
        # chimney + smoke
        wall_box(i+1.15, j+.2, .3, .3, 13, 30, 'brick', band=False)
        t = R(P(i+1.3, j+.35, 31))
        for k, (dx, dy, r) in enumerate([(1, -4, 3), (4, -10, 4), (8, -17, 5)]):
            d.ellipse([t[0]+dx-r, t[1]+dy-r, t[0]+dx+r, t[1]+dy+r], fill=sh('#8a8a8e', 1 + k*.12))
        # anvil out front
        a = R(P(i+1.2, j+1.5))
        d.rectangle([a[0]-1, a[1]-4, a[0]+2, a[1]], fill=hx('#3a3e44'))
        d.polygon([(a[0]-5, a[1]-7), (a[0]+5, a[1]-7), (a[0]+3, a[1]-4), (a[0]-3, a[1]-4)], fill=hx('#4a4f57'), outline=hx('#1e2124'))
        d.point((a[0]-4, a[1]-7), fill=hx('#9aa3ad'))
        # iron bars and a rack of finished tools
        good_stack(i+.95, j+1.05, 'iron', 1)()
        r0 = P(i+1.65, j+1.35)
        for k in range(3):
            fx, fy = R(r0); fx += k * 3
            d.line([(fx, fy), (fx+1, fy-9)], fill=hx('#c9a26b')); d.rectangle([fx, fy-10, fx+2, fy-9], fill=hx('#8a8f96'))
    return draw

def villa1(i, j, fire=False):
    """House level 4 (one tile): white walls, a taller red-tiled roof, a little walled garden and a cypress."""
    i0, j0, w = i+.12, j+.12, .62
    WH = {'L': hx('#f3eee2'), 'R': hx('#d8d1c0')}
    shadow_box(i0, j0, w, w, 20)
    tree = cypress(i+.88, j+.2, 22)
    def draw():
        before = img.copy() if fire else None
        poly([P(i+.05, j+.05), P(i+.95, j+.05), P(i+.95, j+.95), P(i+.05, j+.95)], hx('#7a9a4a'), hx('#56703a'))
        tree()
        L, Rt = faces(i0, j0, w, w, 0, 12)
        poly(L, WH['L'], sh(WH['L'], .6)); poly(Rt, WH['R'], sh(WH['R'], .6))
        L2, R2 = faces(i0, j0, w, w, 9, 11)
        poly(L2, hx('#b8322a')); poly(R2, hx('#8f2620'))
        on_L(i0+.22, i0+.42, j0+w, 0, 7, hx('#2b1f22'), arch=True)
        on_R(j0+.14, j0+.26, i0+w, 4, 5, hx('#2b1f22')); on_R(j0+.38, j0+.5, i0+w, 4, 5, hx('#2b1f22'))
        gable_i(i0-.06, j0-.06, w+.12, w+.12, 12, 8, wall=WH)
        if fire: burn(before, (i, j, 1))
    return draw

def farm_tools(i, j, n=3):
    """Farm upgraded with iron tools: an iron plough and a pair of oxen, and fuller, golden rows."""
    base = farm(i, j, n)
    def draw():
        base()
        # extra fullness: bright heads over the field
        for _ in range(220):
            a, b = i+random.uniform(.1, n-.1), j+random.uniform(.1, n-.1)
            if a < i+1.15 and b < j+1.15: continue
            x, y = R(P(a, b)); d.point((x, y-random.randint(3, 5)), fill=random.choice((hx('#ffe27a'), hx('#f3d35a'))))
        # plough with an iron blade, pulled by an ox
        c = R(P(i+2.2, j+.45))
        d.line([(c[0]-8, c[1]), (c[0], c[1]-3)], fill=hx('#6b4528')); d.polygon([(c[0]-10, c[1]+1), (c[0]-7, c[1]-1), (c[0]-7, c[1]+2)], fill=hx('#9aa3ad'), outline=hx('#3a3e44'))
        d.rectangle([c[0], c[1]-6, c[0]+8, c[1]-2], fill=hx('#8b5a3a'), outline=hx('#3a2214'))
        d.rectangle([c[0]+8, c[1]-7, c[0]+10, c[1]-4], fill=hx('#7a4b2e')); d.point((c[0]+9, c[1]-8), fill=hx('#efe6d2'))
        for k in (1, 6): d.line([(c[0]+k, c[1]-2), (c[0]+k, c[1])], fill=hx('#3a2214'))
        # small tool badge
        t = R(P(i+.5, j+.5, 22)); d.ellipse([t[0]-5, t[1]-5, t[0]+5, t[1]+5], fill=hx('#2f5fa8'), outline=hx('#e8b923'))
        d.line([(t[0]-2, t[1]+3), (t[0]+2, t[1]-3)], fill=hx('#c9a26b')); d.rectangle([t[0]+1, t[1]-4, t[0]+3, t[1]-2], fill=hx('#d9dee4'))
    return draw

def fountain(i, j, luxury=False):
    """A well that has become a fountain (near a river or lake): a round stone basin with a jet of water.
    luxury = the Senate-aura version: a two-tier marble fountain with a gold-topped column."""
    c = P(i+.5, j+.5); x, y = R(c)
    shadow_ell((x, y-2), 9, 4, 16 if luxury else 10)
    def draw():
        rim = hx('#f2efe6') if luxury else hx('#cfc4a6'); edge = hx('#9a9484') if luxury else hx('#8a7f63')
        if luxury:   # paved square under it
            poly([P(i+.04, j+.04), P(i+.96, j+.04), P(i+.96, j+.96), P(i+.04, j+.96)], hx('#e3dccb'), hx('#a89f88'))
            for k in (1, 2): ln(P(i+.04+k*.3, j+.04), P(i+.04+k*.3, j+.96), hx('#d3cab4'))
        d.rectangle([x-10, y-5, x+10, y], fill=rim)
        d.ellipse([x-10, y-3, x+10, y+3], fill=rim, outline=edge)
        d.ellipse([x-10, y-8, x+10, y-2], fill=rim, outline=edge)
        d.ellipse([x-8, y-7, x+8, y-3], fill=hx('#3d9ad6'), outline=hx('#26658f'))
        d.point((x-4, y-6), fill=hx('#bfe6ff')); d.point((x+3, y-4), fill=hx('#bfe6ff'))
        if luxury:
            d.rectangle([x-2, y-16, x+2, y-5], fill=rim, outline=edge)
            d.ellipse([x-6, y-17, x+6, y-13], fill=rim, outline=edge)
            d.ellipse([x-4, y-16, x+4, y-14], fill=hx('#3d9ad6'))
            d.rectangle([x-1, y-24, x+1, y-17], fill=rim, outline=edge)
            d.ellipse([x-2, y-27, x+2, y-23], fill=hx('#e8b923'), outline=hx('#8a6a10'))
            for dx in (-5, 5): d.line([(x+dx, y-14), (x+dx*1.6, y-6)], fill=hx('#9fd8ff'))
            for k in range(6): d.point((x - 9 + k * 3, y - 1 + (k % 2)), fill=hx('#e8b923'))   # gold trim
        else:
            d.line([(x, y-5), (x, y-15)], fill=hx('#9fd8ff')); d.line([(x+1, y-5), (x+1, y-14)], fill=hx('#7cc4f0'))
            for dx in (-3, 3): d.line([(x, y-15), (x+dx, y-8)], fill=hx('#9fd8ff'))
    return draw

def aura_badge():
    """Small gold laurel badge shown over a building inside its Senate's aura."""
    def draw():
        x, y = R(P(.5, .5))
        d.ellipse([x-6, y-6, x+6, y+6], fill=hx('#7a1f1a'), outline=hx('#e8b923'))
        for k in range(5):
            d.point((x-4+k, y+3-abs(2-k)), fill=hx('#e8b923')); d.point((x-4+k, y-3+abs(2-k)), fill=hx('#e8b923'))
        d.rectangle([x-1, y-1, x+1, y+1], fill=hx('#ffe27a'))
    return draw

# ---------------------------------------------------------------- ground tiles
def diamond(fill, noise=()):
    def draw():
        q = [P(0, 0), P(1, 0), P(1, 1), P(0, 1)]
        cx, cy = sum(p[0] for p in q)/4, sum(p[1] for p in q)/4
        q = [(p[0] + (0.9 if p[0] > cx else -0.9), p[1] + (0.9 if p[1] > cy else -0.9)) for p in q]  # overlap so no gaps
        poly(q, hx(fill))
        for col, amt in noise: noise_face(q[3], q[2], q[1], q[0], hx(col), amt)
    return draw

def main_road():
    def draw():
        diamond('#bdb4a0', (('#cfc7b4', .05),))()
        for t in (1/3, 2/3):
            ln(P(t, 0), P(t, 1), hx('#a39a86')); ln(P(0, t), P(1, t), hx('#a39a86'))
        ln(P(0, 0), P(1, 0), hx('#8a8270')); ln(P(0, 1), P(1, 1), hx('#8a8270'))
    return draw

def paved(i=0, j=0, edge=(True, True, True, True)):
    """Pebbled paving, Caesar 3 style: pale cobbles of mixed sizes and tones set in darker
    mortar, with a kerb of larger stones along the road's edges (edge = back, right, front, left)."""
    def draw():
        q = [P(i, j), P(i+1, j), P(i+1, j+1), P(i, j+1)]
        cx, cy = sum(p[0] for p in q)/4, sum(p[1] for p in q)/4
        q = [(p[0] + (0.9 if p[0] > cx else -0.9), p[1] + (0.9 if p[1] > cy else -0.9)) for p in q]
        poly(q, hx('#5e5b54'))                       # mortar
        tones = ('#b9b8b0', '#a7a8a2', '#cac6bb', '#9a9b96', '#d4d0c4', '#b3ae9f')
        n = 5
        for a in range(n):
            for b in range(n):
                u = (a + .5 + random.uniform(-.22, .22)) / n
                v = (b + .5 + random.uniform(-.22, .22)) / n
                x, y = P(i+u, j+v)
                rw, rh = random.choice((2.4, 2.9, 3.4)), random.choice((1.6, 2.0))
                col = hx(random.choice(tones))
                d.ellipse([x-rw, y-rh, x+rw, y+rh], fill=col)
                d.point((round(x-rw*.4), round(y-rh*.5)), fill=sh(col, 1.12))   # light top
                d.point((round(x+rw*.3), round(y+rh*.6)), fill=sh(col, .75))    # shade under
        # kerb stones along the open edges
        sides = [((0, 0), (1, 0)), ((1, 0), (1, 1)), ((0, 1), (1, 1)), ((0, 0), (0, 1))]
        for on, ((a0, b0), (a1, b1)) in zip(edge, sides):
            if not on: continue
            for k in range(5):
                t0, t1 = k/5 + .02, (k+1)/5 - .02
                pa = P(i + a0 + (a1-a0)*t0, j + b0 + (b1-b0)*t0); pb = P(i + a0 + (a1-a0)*t1, j + b0 + (b1-b0)*t1)
                d.line([R(pa), R(pb)], fill=hx('#9a988f'), width=2)
                d.line([R(pa), R(pb)], fill=hx('#55534c'))
    return draw

def dirt_road(i=0, j=0, conn=(False, False, False, False)):
    """Thin dirt track on grass: a band about 0.56 of a tile wide running from the tile centre
    to each connected side (conn = back, right, front, left), with rounded corners, a darker rim
    and grass showing on the sides. Drawn per pixel in tile space."""
    def draw():
        h, rim = .28, .07
        ends = [(.5, -.2), (1.2, .5), (.5, 1.2), (-.2, .5)]
        segs = [e for on, e in zip(conn, ends) if on] or [(.5, .5)]
        def dist(u, v):
            best = 9
            for ex, ey in segs:
                dx, dy = ex-.5, ey-.5; L = dx*dx + dy*dy
                t = 0 if L == 0 else max(0, min(1, ((u-.5)*dx + (v-.5)*dy)/L))
                qx, qy = .5 + dx*t - u, .5 + dy*t - v
                best = min(best, math.hypot(qx, qy))
            return best
        q = [P(i, j), P(i+1, j), P(i+1, j+1), P(i, j+1)]
        x0, x1 = int(min(p[0] for p in q))-1, int(max(p[0] for p in q))+2
        y0, y1 = int(min(p[1] for p in q))-1, int(max(p[1] for p in q))+2
        sand, edge, dark = hx('#cdb07c'), hx('#a8875a'), hx('#7c6040')
        for y in range(y0, y1):
            for x in range(x0, x1):
                a, b = (x+.5-OX)/TT, (y+.5-OY)/(TT*TK)
                u, v = a*TC + b*TS - i, -a*TS + b*TC - j
                if not (-.02 <= u <= 1.02 and -.02 <= v <= 1.02): continue
                r = dist(u, v)
                if r > h: continue
                if r > h - rim*.5: col = dark
                elif r > h - rim: col = edge
                else:
                    col = sand if random.random() > .18 else random.choice((hx('#bb9c6a'), hx('#dcc28f'), hx('#b0915f')))
                d.point((x, y), fill=col)
    return draw

BRIDGE_Z = 14  # deck height of the stone ship bridge (native px before ZS)

def bridge(kind='mid'):
    """Raised stone ship bridge (Caesar 3 style): pale stone deck with parapets on
    arches over the water. kind = 'up' (ramp rising toward +x), 'mid', 'dn' (ramp falling)."""
    Z = BRIDGE_Z
    def zf(u):
        if kind == 'up': return 1.5 + (Z - 1.5) * u
        if kind == 'dn': return Z - (Z - 1.5) * u
        return Z
    def draw():
        diamond('#4a8fc4', (('#6fb0dd', .05),))()
        j0, j1, N = .14, .86, 12
        us = [k / N for k in range(N + 1)]
        top_s, face, face_d, dark, edge = hx('#d9d2c2'), hx('#bdb39e'), hx('#9c927c'), hx('#2b587d'), hx('#5f584b')
        # shadow on the water in front of the bridge
        poly([P(u, j1 + .02) for u in us] + [P(u, j1 + .22) for u in reversed(us)], hx('#3d7aab'))
        # front face (j = j1), from the water up to the deck
        poly([P(u, j1, 0) for u in us] + [P(u, j1, zf(u)) for u in reversed(us)], face)
        # stone courses on the face
        for zz in range(2, int(Z), 3):
            for k in range(N):
                a_, b_ = us[k], us[k+1]
                if zf(a_) > zz + .5 and zf(b_) > zz + .5: ln(P(a_, j1, zz), P(b_, j1, zz), face_d)
        # piers at each tile edge, standing out in front of the face like cutwaters
        for (u0, u1) in ((0, .14), (.86, 1)):
            if min(zf(u0), zf(u1)) < 5: continue
            front = j1 + .07
            poly([P(u0, front, 0), P(u1, front, 0), P(u1, front, zf(u1) - 4), P(u0, front, zf(u0) - 4)], hx('#cbc2ad'), edge)
            poly([P(u0, j1, zf(u0) - 4), P(u1, j1, zf(u1) - 4), P(u1, front, zf(u1) - 4), P(u0, front, zf(u0) - 4)], hx('#ddd5c4'))
        # the arch opening: ships pass under the middle spans
        if kind == 'mid' or True:
            pts = []
            a0, a1 = .14, .86
            for k in range(13):
                u = a0 + (a1 - a0) * k / 12
                hgt = max(0, zf(u) - 4.5) * (math.sin(math.pi * k / 12) ** .45)
                pts.append(P(u, j1, hgt))
            if max(zf(a0), zf(a1)) > 6:
                poly([P(a1, j1, 0), P(a0, j1, 0)] + pts, dark)
                for k in range(12): ln(pts[k], pts[k+1], face_d)
                # pier faces either side (light edge)
                ln(P(a0, j1, 0), pts[0], hx('#e6dfd0')); ln(P(a1, j1, 0), pts[-1], face_d)
        # deck top: pale paving with little pebbles
        for k in range(N):
            a_, b_ = us[k], us[k+1]
            poly([P(a_, j0, zf(a_)), P(b_, j0, zf(b_)), P(b_, j1, zf(b_)), P(a_, j1, zf(a_))], top_s)
        for _ in range(60):
            u, v = random.random(), j0 + .05 + random.random() * (j1 - j0 - .1)
            x, y = P(u, v, zf(u))
            c = random.choice((hx('#c7bfae'), hx('#e6dfd1'), hx('#b3ab9a')))
            d.point((round(x), round(y)), fill=c)
        # parapets: the back one shows its inner face, the front one its outer face
        PH = 4
        for k in range(N):
            a_, b_ = us[k], us[k+1]
            poly([P(a_, j0, zf(a_)), P(b_, j0, zf(b_)), P(b_, j0, zf(b_) + PH), P(a_, j0, zf(a_) + PH)], hx('#c4bba7'))
            ln(P(a_, j0, zf(a_) + PH), P(b_, j0, zf(b_) + PH), hx('#ece6da'))
        for k in range(N):
            a_, b_ = us[k], us[k+1]
            poly([P(a_, j1, zf(a_)), P(b_, j1, zf(b_)), P(b_, j1, zf(b_) + PH), P(a_, j1, zf(a_) + PH)], hx('#d3cab7'))
            ln(P(a_, j1, zf(a_) + PH), P(b_, j1, zf(b_) + PH), hx('#ece6da'))
            ln(P(a_, j1, zf(a_)), P(b_, j1, zf(b_)), face_d)
        ln(P(0, j1, zf(0)), P(0, j1, zf(0) + PH), edge); ln(P(0, j0, zf(0)), P(0, j0, zf(0) + PH), edge)
    return draw

def water():
    def draw():
        diamond('#4a8fc4', (('#3a78ab', .08), ('#7cbbe3', .04)))()
    return draw

def tree(kind):
    def draw_maker(i, j):
        return {'olive': olive, 'pine': pine, 'cypress': cypress}[kind](i+.5, j+.5)
    return draw_maker

# ---------------------------------------------------------------- rendering
def port(i, j):
    """3x3 harbour on the shore: a white stone quay over the water with bollards, a big
    timber treadwheel crane, a stone warehouse with a terracotta roof and arches, amphorae
    and bales waiting, and a purple-sailed merchant ship moored alongside."""
    shadow_box(i+.2, j+.15, 1.7, .9, 22)
    def draw():
        poly([P(i, j+1.5), P(i+3, j+1.5), P(i+3, j+3), P(i, j+3)], hx('#3f86bd'))     # deep water
        for k in range(14):
            x, y = R(P(i+random.uniform(.1, 2.9), j+random.uniform(1.8, 2.95))); d.line([(x, y), (x+3, y)], fill=hx('#7cbbe3'))
        poly([P(i, j), P(i+3, j), P(i+3, j+1.5), P(i, j+1.5)], hx('#c9b48a'), hx('#8f7a50'))   # shore
        Z = 5; a0, a1, b0, b1 = i+.05, i+2.95, j+.05, j+1.85
        L, Rt = faces(a0, b0, a1-a0, b1-b0, -4, Z)
        poly(L, hx('#d8d2c4')); poly(Rt, hx('#b9b2a2'))
        for k in range(1, 12): ln(P(a0 + (a1-a0)*k/12, b1, -4), P(a0 + (a1-a0)*k/12, b1, Z), hx('#9c9482'))
        ln(P(a0, b1, 0), P(a1, b1, 0), hx('#9c9482'))
        poly([P(a0, b0, Z), P(a1, b0, Z), P(a1, b1, Z), P(a0, b1, Z)], hx('#e9e3d3'), hx('#8f877a'))
        for k in range(1, 9): ln(P(a0 + (a1-a0)*k/9, b0, Z), P(a0 + (a1-a0)*k/9, b1, Z), hx('#d3ccba'))
        for k in range(1, 5): ln(P(a0, b0 + (b1-b0)*k/5, Z), P(a1, b0 + (b1-b0)*k/5, Z), hx('#d3ccba'))
        for u in (.4, 1.2, 2.0, 2.7):   # bollards on the quay edge
            q = R(P(i+u, b1-.08, Z)); d.rectangle([q[0]-1, q[1]-3, q[0]+1, q[1]], fill=hx('#4a3a2e'))
        # stone warehouse with arches and a terracotta roof (back left)
        wall_box(i+.15, j+.15, 1.5, .8, Z, Z+14, 'plaster', band=False)
        for k in range(3): on_L(i+.3+k*.45, i+.55+k*.45, j+.95, Z, Z+9, hx('#4a3226'), arch=True)
        gable_i(i+.1, j+.1, 1.6, .9, Z+14, 9)
        # treadwheel crane (right): A-frame, jib over the water, rope and a hanging bale
        cx0, cy0 = i+2.3, j+.6
        for (u, v) in ((cx0-.25, cy0-.2), (cx0+.25, cy0-.2), (cx0-.25, cy0+.2), (cx0+.25, cy0+.2)):
            ln(P(u, v, Z), P(cx0, cy0, Z+26), hx('#5a3a22'))
        jt = P(cx0+.1, cy0+1.4, Z+30); ln(P(cx0, cy0, Z+26), jt, hx('#6b4528'))
        ln(jt, (jt[0], jt[1]+20), hx('#c9a26b'))
        bx, by = R((jt[0], jt[1]+20)); d.rectangle([bx-3, by, bx+3, by+5], fill=hx('#b8874f'), outline=hx('#5a3a22'))
        wc = R(P(cx0, cy0-.05, Z+10)); d.ellipse([wc[0]-8, wc[1]-11, wc[0]+8, wc[1]+11], outline=hx('#6b4528'))
        for a in range(0, 360, 45):
            import math
            d.line([wc, (wc[0]+7*math.cos(math.radians(a)), wc[1]+10*math.sin(math.radians(a)))], fill=hx('#8b5a3a'))
        # amphorae and bales on the quay
        for q, (a, b) in enumerate([(i+.4, j+1.3), (i+.55, j+1.4), (i+.7, j+1.3), (i+1.0, j+1.45), (i+1.2, j+1.35)]):
            p_ = R(P(a, b, Z)); d.ellipse([p_[0]-2, p_[1]-6, p_[0]+2, p_[1]], fill=hx('#c8673a'), outline=hx('#7a3b20'))
        for (a, b) in ((i+1.6, j+1.3), (i+1.8, j+1.45)):
            wall_box(a, b, .25, .22, Z, Z+5, 'wood', top='#b8874f')
    return draw

def port_ship():
    """The port with its moored merchant ship."""
    def mk(i, j):
        a = port(i, j)
        def draw():
            a()
            global OX, OY
            ox, oy = OX, OY
            q = P(i+2.0, j+2.7); OX, OY = OX + (q[0] - P(.5, .5)[0]), OY + (q[1] - P(.5, .5)[1])
            boat(1, 'r', True)()
            OX, OY = ox, oy
        return draw
    return mk

def harbour_site():
    """Where the one port can go: a stone mooring post with a ring and a little anchor sign."""
    def draw():
        c = R(P(.5, .5))
        d.ellipse([c[0]-9, c[1]-3, c[0]+9, c[1]+4], outline=hx('#f2c14e'))
        d.rectangle([c[0]-2, c[1]-12, c[0]+2, c[1]], fill=hx('#d8d2c4'), outline=hx('#7a7266'))
        d.ellipse([c[0]-3, c[1]-8, c[0]+3, c[1]-4], outline=hx('#4a3a2e'))
        a = (c[0]+7, c[1]-14)   # anchor sign
        d.line([a, (a[0], a[1]+8)], fill=hx('#2b2622')); d.line([(a[0]-2, a[1]+1), (a[0]+2, a[1]+1)], fill=hx('#2b2622'))
        d.arc([a[0]-3, a[1]+4, a[0]+3, a[1]+10], 0, 180, fill=hx('#2b2622'))
    return draw

def blockade(i, j):
    """Bandits' road block: sharpened stakes, an overturned cart, crates and a black rag flag."""
    shadow_box(i+.1, j+.3, .8, .4, 8)
    def draw():
        for k in range(6):
            u = i + .1 + k*.16
            ln(P(u, j+.35, 0), P(u+.05, j+.55, 11), hx('#5a3a22')); ln(P(u+.02, j+.35, 0), P(u+.07, j+.55, 11), hx('#7a5232'))
        ln(P(i+.05, j+.45, 4), P(i+1.0, j+.45, 4), hx('#4a2e1c'))
        wall_box(i+.15, j+.6, .3, .25, 0, 5, 'wood', top='#8b5a3a')
        wall_box(i+.55, j+.65, .25, .25, 0, 4, 'wood', top='#8b5a3a')
        wc = R(P(i+.8, j+.3, 4)); d.ellipse([wc[0]-4, wc[1]-4, wc[0]+4, wc[1]+4], outline=hx('#3a2418'))
        d.line([(wc[0]-3, wc[1]), (wc[0]+3, wc[1])], fill=hx('#3a2418'))
        fp = P(i+.1, j+.4, 0); ln(fp, (fp[0], fp[1]-22), hx('#3a2418'))
        tx, ty = R((fp[0], fp[1]-22)); d.polygon([(tx+1, ty), (tx+9, ty+3), (tx+5, ty+4), (tx+1, ty+6)], fill=hx('#1c1a1a'))
    return draw


# ---------------------------------------------------------------- walls, raids and the army
STW = {'L': hx('#d9cfb4'), 'R': hx('#b7ab8c')}
def merlons(i0, j0, w, dd, z, along_i=True):
    """Little battlement blocks along the top of a wall run."""
    n = max(1, int(round((w if along_i else dd) / .22)))
    for k in range(n):
        if k % 2: continue
        if along_i: wall_box(i0 + k * w / n, j0, w / n, dd, z, z + 3, 'stone', top='#e6dec8', band=False)
        else: wall_box(i0, j0 + k * dd / n, w, dd / n, z, z + 3, 'stone', top='#e6dec8', band=False)

def wall_piece(i, j, conn=(False, False, False, False)):
    """Stone town wall; conn = joined to (back y-1, right x+1, front y+1, left x-1).
    Drawn as one run along x and one along y, so the pieces join without seams."""
    back, right, front, left = conn
    T0, T1 = .32, .68; Z = 14
    xrun = (i + (0 if left else T0), j+T0, (1 if right else T1) - (0 if left else T0), T1-T0) if (left or right or not (back or front)) else None
    yback = (i+T0, j, T1-T0, T0) if back else None
    yfront = (i+T0, j+T1, T1-T0, 1-T1) if front else None
    ymid = (i+T0, j+T0, T1-T0, T1-T0) if (back or front) and not xrun else None
    parts = [q for q in (yback, ymid, xrun, yfront) if q]
    # join the y-run's back and front halves through the middle when there is no x-run
    if back and front and not xrun: parts = [(i+T0, j, T1-T0, 1)]
    elif ymid and back: parts = [(i+T0, j, T1-T0, T1)]
    elif ymid and front: parts = [(i+T0, j+T0, T1-T0, 1-T0)]
    for (a, b_, w_, dd) in parts: shadow_box(a, b_, w_, dd, Z)
    def draw():
        for (a, b_, w_, dd) in parts:
            wall_box(a, b_, w_, dd, 0, Z, 'stone', top='#e6dec8', band=False)
            # battlements: small blocks along the front edge of the top
            along_i = w_ >= dd
            n = max(2, int(round((w_ if along_i else dd) / .17)))
            for k in range(0, n, 2):
                if along_i: wall_box(a + k*w_/n, b_ + dd*.55, w_/n, dd*.45, Z, Z+3, 'stone', top='#efe8d4', band=False)
                else: wall_box(a + w_*.55, b_ + k*dd/n, w_*.45, dd/n, Z, Z+3, 'stone', top='#efe8d4', band=False)
    return draw

def gatehouse(i, j, along_x=True):
    """Two square towers either side of a road with an arch between them (the road runs through)."""
    Z = 22
    if along_x:   # road runs along x: towers at the back and front edges
        towers = [(i+.2, j-.05, .6, .3), (i+.2, j+.75, .6, .3)]
    else:
        towers = [(i-.05, j+.2, .3, .6), (i+.75, j+.2, .3, .6)]
    for (a, b, w_, dd) in towers: shadow_box(a, b, w_, dd, Z)
    def draw():
        a, b, w_, dd = towers[0]
        wall_box(a, b, w_, dd, 0, Z, 'stone', top='#ece4cf', band=False)
        merlons(a, b, w_, .1, Z, True)
        # the arch beam over the road
        if along_x: wall_box(i+.25, j+.2, .5, .6, 15, Z - 3, 'stone', top='#e6dec8', band=False); on_L(i+.3, i+.7, j+.8, 9, 15, hx('#3a2a20'))
        else: wall_box(i+.2, j+.25, .6, .5, 15, Z - 3, 'stone', top='#e6dec8', band=False)
        a, b, w_, dd = towers[1]
        wall_box(a, b, w_, dd, 0, Z, 'stone', top='#ece4cf', band=False)
        merlons(a, b, w_, .1, Z, True)
        # red banner on the front tower
        fp = P(a + w_ * .5, b + dd, Z)
        ln(fp, (fp[0], fp[1]-8), hx('#3a2418'))
        bx, by = R((fp[0], fp[1]-8)); d.rectangle([bx+1, by, bx+4, by+5], fill=hx('#b8322a')); d.point((bx+2, by+2), fill=hx('#e8b923'))
    return draw

def palisade(i0, j0, w, dd, z=10):
    """A ring of sharpened wooden stakes round a w x dd yard (back and left runs, then front and right)."""
    def run(a0, b0, a1, b1):
        n = int(max(abs(a1-a0), abs(b1-b0)) / .12) + 1
        for k in range(n):
            t = k / max(n-1, 1)
            u, v = a0 + (a1-a0)*t, b0 + (b1-b0)*t
            p0, p1 = P(u, v, 0), P(u, v, z + (k % 2))
            ln(p0, p1, hx('#7a5232')); ln((p0[0]+1, p0[1]), (p1[0]+1, p1[1]), hx('#5a3a22'))
            px((p1[0], p1[1]-1), hx('#c9a26b'))
    return run

def barracks(i, j):
    """3x3: long brick barracks with a red-tiled roof, a sandy drill yard, straw dummies and a weapons rack."""
    shadow_box(i+.15, j+.15, 2.7, 1.2, 20)
    def draw():
        poly([P(i+.05, j+1.4), P(i+2.95, j+1.4), P(i+2.95, j+2.95), P(i+.05, j+2.95)], hx('#d8c08a'), hx('#a8915a'))
        for _ in range(60):
            p = P(i+.1+random.random()*2.8, j+1.45+random.random()*1.45); px(p, hx('#c4a870'))
        wall_box(i+.15, j+.15, 2.7, 1.2, 0, 16, 'brick')
        for k in range(5): on_L(i+.35+k*.5, i+.55+k*.5, j+1.35, 4, 11, hx('#2b1f22'))
        gable_i(i+.1, j+.1, 2.8, 1.3, 16, 9, col=hx('#c0503a'), wall=BR)
        # straw dummies
        for a, b in ((i+.7, j+2.2), (i+1.4, j+2.5), (i+2.1, j+2.2)):
            p = R(P(a, b)); d.line([p, (p[0], p[1]-12)], fill=hx('#5a3a22'))
            d.line([(p[0]-3, p[1]-9), (p[0]+3, p[1]-9)], fill=hx('#5a3a22'))
            d.ellipse([p[0]-3, p[1]-12, p[0]+3, p[1]-5], fill=hx('#d8b45a'), outline=hx('#8a6a2a'))
            d.ellipse([p[0]-1, p[1]-15, p[0]+2, p[1]-12], fill=hx('#d8b45a'), outline=hx('#8a6a2a'))
        # weapons rack with spears and shields
        a = P(i+2.6, j+1.6); b = P(i+2.6, j+2.7)
        ln((a[0], a[1]-9), (b[0], b[1]-9), hx('#5a3a22'))
        for k in range(5):
            q = lerp(a, b, k/4); ln(q, (q[0]+1, q[1]-14), hx('#cfd6da'))
        for k in range(2):
            q = lerp(a, b, .25 + k*.5); d.rectangle([q[0]-2, q[1]-8, q[0]+2, q[1]-2], fill=hx('#b8322a'), outline=hx('#e8b923'))
        # red banner
        fp = P(i+.25, j+1.5); ln(fp, (fp[0], fp[1]-30), hx('#3a2418'))
        bx, by = R((fp[0], fp[1]-30)); d.rectangle([bx+1, by, bx+7, by+9], fill=hx('#b8322a'), outline=hx('#6a1a14'))
        d.line([(bx+3, by+3), (bx+5, by+3)], fill=hx('#e8b923')); d.point((bx+4, by+5), fill=hx('#e8b923'))
    return draw

def fort(i, j, cav=False):
    """3x3 legion fort: wooden palisade with corner towers. Javelins: red tents + javelin racks.
    Cavalry: a long stable with horses looking out + a blue-and-white pennant."""
    shadow_box(i+.1, j+.1, 2.8, 2.8, 10)
    for a, b in ((i+.05, j+.05), (i+2.6, j+.05), (i+.05, j+2.6), (i+2.6, j+2.6)): shadow_box(a, b, .35, .35, 22)
    def draw():
        poly([P(i+.1, j+.1), P(i+2.9, j+.1), P(i+2.9, j+2.9), P(i+.1, j+2.9)], hx('#b9a06a'), hx('#8a744a'))
        for _ in range(50): px(P(i+.2+random.random()*2.6, j+.2+random.random()*2.6), hx('#a68e58'))
        run = palisade(i, j, 3, 3)
        wall_box(i+.05, j+.05, .35, .35, 0, 22, 'wood', top='#8b5a3a')
        wall_box(i+2.6, j+.05, .35, .35, 0, 22, 'wood', top='#8b5a3a')
        run(i+.4, j+.15, i+2.6, j+.15); run(i+.15, j+.4, i+.15, j+2.6)
        if cav:
            wall_box(i+.5, j+.4, 2.0, .7, 0, 12, 'wood')
            gable_i(i+.45, j+.35, 2.1, .8, 12, 6, col=hx('#a0703a'), wall=WD, thatch=True)
            for k in range(4):
                c = P(i+.75+k*.45, j+1.1, 6)
                x, y = R(c); d.rectangle([x-2, y-3, x+2, y+3], fill=hx('#2b1f22'))
                col = hx(['#9a5a30', '#3a2a20', '#c8a070', '#9a5a30'][k])
                d.rectangle([x-1, y-5, x+1, y+1], fill=col, outline=hx('#2a1810')); d.point((x, y-6), fill=hx('#2a1810'))
            # a hay pile and a water trough
            h = R(P(i+1.0, j+2.0)); d.ellipse([h[0]-6, h[1]-6, h[0]+6, h[1]+1], fill=hx('#e0c050'), outline=hx('#a08020'))
            wall_box(i+1.7, j+1.9, .7, .25, 0, 3, 'wood', top='#5a9ad0')
        else:
            for a, b in ((i+.6, j+.6), (i+1.4, j+.6), (i+.6, j+1.4), (i+1.4, j+1.4)):
                c0 = P(a, b+.4); c1 = P(a+.6, b+.4); ap = P(a+.3, b+.2, 11)
                poly([c0, c1, ap], hx('#c8452f'), hx('#7a1f14'))
                poly([c1, P(a+.6, b), ap], hx('#a33424'), hx('#6a1a14'))
                on_L(a+.25, a+.35, b+.4, 0, 5, hx('#3a1a14'))
            a = P(i+2.3, j+1.0); b = P(i+2.3, j+2.3)
            ln((a[0], a[1]-8), (b[0], b[1]-8), hx('#5a3a22'))
            for k in range(6): q = lerp(a, b, k/5); ln((q[0], q[1]+1), (q[0]+2, q[1]-15), hx('#cfd6da'))
        run(i+2.85, j+.4, i+2.85, j+2.6); run(i+.4, j+2.85, i+2.6, j+2.85)
        on_L(i+1.25, i+1.75, j+2.95, 0, 8, hx('#3a2a20'))
        wall_box(i+.05, j+2.6, .35, .35, 0, 22, 'wood', top='#8b5a3a')
        wall_box(i+2.6, j+2.6, .35, .35, 0, 22, 'wood', top='#8b5a3a')
        fp = P(i+1.5, j+1.5, 0); ln(fp, (fp[0], fp[1]-40), hx('#3a2418'))
        bx, by = R((fp[0], fp[1]-40))
        if cav:
            d.polygon([(bx+1, by), (bx+14, by+3), (bx+1, by+7)], fill=hx('#3b7fc4'), outline=hx('#1f4a7a'))
            d.line([(bx+2, by+3), (bx+10, by+3)], fill=hx('#f4f1ea'))
        else:
            d.line([(bx-4, by+1), (bx+4, by+1)], fill=hx('#3a2418'))
            d.rectangle([bx-4, by+1, bx+4, by+11], fill=hx('#b8322a'), outline=hx('#6a1a14'))
            d.polygon([(bx-2, by-3), (bx, by-6), (bx+2, by-3), (bx, by-1)], fill=hx('#e8b923'))
            d.line([(bx-2, by+5), (bx+2, by+5)], fill=hx('#e8b923'))
    return draw

def raider(i, j, f=0, fight=False):
    """Barbarian pikeman: fur vest, bare arms, blond braids, round wooden shield, long pike."""
    x, y = R(P(i, j))
    sd.ellipse([x-1, y-1, x+4, y+1], fill=255)
    def draw():
        leg, back = hx('#4a3a2a'), hx('#6a5440')
        if f % 2 == 0:
            d.line([(x-1, y-2), (x-2, y)], fill=leg if f == 0 else back); d.line([(x+1, y-2), (x+2, y)], fill=back if f == 0 else leg)
        else:
            d.line([(x, y-2), (x, y)], fill=leg)
        u = y - (f % 2)
        d.rectangle([x-2, u-6, x+2, u-3], fill=hx('#7a5a3a')); d.point((x-1, u-5), fill=hx('#5a4028')); d.point((x+1, u-4), fill=hx('#9a7a52'))
        d.rectangle([x-1, u-8, x+1, u-7], fill=hx('#e9b98f'))
        d.line([(x-1, u-9), (x+1, u-9)], fill=hx('#e8c860')); d.point((x-2, u-7), fill=hx('#e8c860')); d.point((x-2, u-6), fill=hx('#e8c860'))
        d.ellipse([x-6, u-7, x-2, u-2], fill=hx('#8a5a30'), outline=hx('#4a2e1c')); d.point((x-4, u-5), fill=hx('#c9a26b'))
        if fight and f >= 2: d.line([(x+1, u-5), (x+11, u-6)], fill=hx('#6b4528')); d.point((x+11, u-6), fill=hx('#dfe6ea')); d.point((x+12, u-6), fill=hx('#dfe6ea'))
        else: d.line([(x+2, u-3), (x+5, u-17)], fill=hx('#6b4528')); d.line([(x+5, u-17), (x+6, u-19)], fill=hx('#dfe6ea'))
        d.point((x+2, u-4), fill=hx('#e9b98f'))
    return draw

def legionary(i, j, f=0, throw=False):
    """Javelin soldier: red tunic, bronze helmet with red crest, tall red shield, javelin."""
    x, y = R(P(i, j))
    sd.ellipse([x-1, y-1, x+4, y+1], fill=255)
    def draw():
        leg = hx('#3a2418')
        if f % 2 == 0:
            d.line([(x-1, y-2), (x-2, y)], fill=leg); d.line([(x+1, y-2), (x+2, y)], fill=leg)
        else:
            d.line([(x, y-2), (x, y)], fill=leg)
        u = y - (f % 2)
        d.rectangle([x-2, u-6, x+2, u-3], fill=hx('#b8322a')); d.line([(x-2, u-5), (x+2, u-5)], fill=hx('#c9a24a'))
        d.rectangle([x-1, u-8, x+1, u-7], fill=hx('#e9b98f'))
        d.rectangle([x-1, u-9, x+1, u-9], fill=hx('#c9a24a')); d.line([(x-1, u-10), (x+1, u-10)], fill=hx('#d8382a'))
        d.rectangle([x-5, u-8, x-2, u-1], fill=hx('#b8322a'), outline=hx('#e8b923')); d.point((x-4, u-5), fill=hx('#e8b923'))
        if throw:
            arm = [(x+3, u-9), (x+4, u-8), (x+4, u-5), (x+3, u-6)][f]
            d.point(arm, fill=hx('#e9b98f'))
            if f < 2: d.line([(arm[0]-5, arm[1]+2), (arm[0]+6, arm[1]-3)], fill=hx('#cfd6da'))
        else:
            d.point((x+3, u-4), fill=hx('#e9b98f')); d.line([(x+3, u-2), (x+4, u-15)], fill=hx('#cfd6da'))
    return draw

def rider(i, j, f=0, fight=False):
    """Cavalryman: brown horse, rider in red cloak with helmet and spear."""
    x, y = R(P(i, j))
    x -= 9
    sd.polygon([(x+2, y), (x+20, y+2), (x+22, y-2), (x+6, y-4)], fill=255)
    def draw():
        up = (6, 13) if f % 2 == 0 else (7, 12)
        for k in (6, 7, 12, 13):
            lift = 2 if k in up else 0
            d.line([(x+k + (lift if k > 9 else -lift), y-5), (x+k + (lift if k > 9 else -lift), y - lift)], fill=hx('#3a2214'))
        yy = y - (f % 2)
        d.rectangle([x+5, yy-10, x+14, yy-5], fill=hx('#7a4424'), outline=hx('#2a1810'))
        d.polygon([(x+13, yy-9), (x+15, yy-15), (x+18, yy-15), (x+19, yy-12), (x+17, yy-12), (x+15, yy-8)], fill=hx('#7a4424'), outline=hx('#2a1810'))
        d.line([(x+14, yy-15), (x+13, yy-10)], fill=hx('#1a1010')); d.point((x+17, yy-14), fill=hx('#1a1010'))
        d.line([(x+5, yy-9), (x+3, yy-5 + (f % 2))], fill=hx('#1a1010'))
        # saddle cloth and rider
        d.rectangle([x+7, yy-11, x+11, yy-9], fill=hx('#b8322a'))
        d.rectangle([x+8, yy-16, x+10, yy-11], fill=hx('#b8322a')); d.point((x+7, yy-12), fill=hx('#8f2620')); d.point((x+6, yy-11), fill=hx('#8f2620'))
        d.rectangle([x+8, yy-18, x+10, yy-17], fill=hx('#e9b98f'))
        d.rectangle([x+8, yy-19, x+10, yy-19], fill=hx('#c9a24a')); d.point((x+9, yy-20), fill=hx('#d8382a'))
        d.ellipse([x+5, yy-16, x+8, yy-12], fill=hx('#3b7fc4'), outline=hx('#e8b923'))
        if fight and f >= 2: d.line([(x+10, yy-14), (x+22, yy-10)], fill=hx('#cfd6da'))
        else: d.line([(x+11, yy-12), (x+15, yy-26)], fill=hx('#cfd6da'))
    return draw

def rally_flag():
    """A legion standard: pole, gold eagle and a red vexillum, on a little mound."""
    def draw():
        x, y = R(P(.5, .5))
        d.ellipse([x-6, y-2, x+6, y+2], fill=hx('#8a7a50'), outline=hx('#5a4a2a'))
        d.line([(x, y), (x, y-34)], fill=hx('#4a3020'))
        d.line([(x-5, y-26), (x+5, y-26)], fill=hx('#4a3020'))
        d.rectangle([x-5, y-26, x+5, y-14], fill=hx('#b8322a'), outline=hx('#6a1a14'))
        d.line([(x-3, y-21), (x+3, y-21)], fill=hx('#e8b923')); d.line([(x-2, y-18), (x+2, y-18)], fill=hx('#e8b923'))
        for k in range(-4, 5, 2): d.point((x+k, y-13), fill=hx('#e8b923'))
        d.polygon([(x-5, y-35), (x, y-32), (x+5, y-35), (x+2, y-38), (x-2, y-38)], fill=hx('#e8b923'), outline=hx('#8a6a10'))
    return draw

def ruined(i, j):
    """Smoke-free wreck left by raiders is the normal rubble; this is a smashed fence for flavour (unused)."""
    return lambda: None

# ---- new art from the art thread (fort2.py, approved by Warren 2026-12-10)

EMB = hx('#e8b923'); RED = hx('#b8322a'); DRK = hx('#6a1a14')

def emblem(x, y, cav):
    # small gold device on a red field: cavalry = horseshoe, javelins = two crossed javelins, scorpions = a bolt
    if cav == 'sco':
        d.line([(x-4, y+3), (x+3, y-3)], fill=EMB); d.polygon([(x+4, y-4), (x+1, y-3), (x+3, y-1)], fill=hx('#f4f1ea'))
        d.line([(x-4, y+3), (x-4, y+1)], fill=EMB); d.line([(x-4, y+3), (x-2, y+3)], fill=EMB)
    elif cav:
        d.arc([x-3, y-3, x+3, y+4], 200, 340, fill=EMB, width=2)
        d.line([(x-3, y), (x-3, y+3)], fill=EMB); d.line([(x+3, y), (x+3, y+3)], fill=EMB)
    else:
        d.line([(x-3, y+3), (x+3, y-3)], fill=EMB); d.line([(x+3, y+3), (x-3, y-3)], fill=EMB)
        d.point((x+3, y-3), fill=hx('#f4f1ea')); d.point((x-3, y-3), fill=hx('#f4f1ea'))

def banner_pole(i, j, cav, h=44):
    p = P(i, j); ln(p, (p[0], p[1]-h), hx('#4a3020')); ln((p[0]+1, p[1]), (p[0]+1, p[1]-h), hx('#8a6a3a'))
    x, y = R((p[0], p[1]-h))
    # gold eagle on top
    d.polygon([(x-5, y-2), (x, y+1), (x+5, y-2), (x+2, y-5), (x-2, y-5)], fill=EMB, outline=hx('#8a6a10'))
    d.line([(x-6, y+4), (x+6, y+4)], fill=hx('#4a3020'))
    d.rectangle([x-6, y+4, x+6, y+17], fill=RED, outline=EMB)
    emblem(x, y+10, cav)
    for k in range(-5, 6, 2): d.point((x+k, y+18), fill=EMB)


def jav2(i, j, f=0):
    """Javelin thrower, bigger: crested bronze helmet, red tunic and cape, dark greaves, javelin held upright."""
    x, y = R(P(i, j))
    sd.ellipse([x-2, y-1, x+6, y+2], fill=255)
    def draw():
        leg = hx('#2b1f18')
        st = f % 2
        d.line([(x-1, y-5), (x-2 + st, y)], fill=leg); d.line([(x+1, y-5), (x+2 - st, y)], fill=leg)
        d.point((x-2 + st, y), fill=hx('#5a3a22')); d.point((x+2 - st, y), fill=hx('#5a3a22'))
        d.polygon([(x-4, y-12), (x-2, y-12), (x-2, y-4), (x-5, y-4)], fill=hx('#8f2620'))          # cape
        d.rectangle([x-2, y-11, x+2, y-5], fill=hx('#c8392c')); d.line([(x+2, y-11), (x+2, y-5)], fill=hx('#9a2a20'))
        d.line([(x-2, y-7), (x+2, y-7)], fill=hx('#7a5230')); d.point((x, y-7), fill=hx('#e8b923'))
        d.rectangle([x-1, y-14, x+1, y-12], fill=hx('#e9b98f')); d.point((x+1, y-13), fill=hx('#c48a64'))
        d.line([(x-2, y-15), (x+2, y-15)], fill=hx('#c9a24a')); d.line([(x-1, y-16), (x+1, y-16)], fill=hx('#e0bc5a'))
        d.line([(x-3, y-17), (x+3, y-17)], fill=hx('#d8382a')); d.line([(x-2, y-18), (x+2, y-18)], fill=hx('#d8382a'))
        d.point((x+3, y-9), fill=hx('#e9b98f'))
        d.line([(x+4, y-2), (x+6, y-24)], fill=hx('#8a6a3a')); d.line([(x+6, y-24), (x+6, y-27)], fill=hx('#dfe6ea'))
    return draw

def stone_fort(i, j, cav):
    """3x3 stone legion fort: crenellated walls, four towers, red-tiled barracks inside, gate + emblem panel."""
    Z, TZ = 13, 19
    shadow_box(i+.05, j+.05, 2.9, 2.9, Z)
    for a, b in ((i, j), (i+2.55, j), (i, j+2.55), (i+2.55, j+2.55)): shadow_box(a, b, .45, .45, TZ)
    def tower(a, b):
        wall_box(a, b, .45, .45, 0, TZ, 'stone', top='#ece4cf', band=False)
        merlons(a, b+.33, .45, .12, TZ, True); merlons(a+.33, b, .12, .45, TZ, False)
    def draw():
        poly([P(i, j), P(i+3, j), P(i+3, j+3), P(i, j+3)], hx('#c9b98c'), hx('#8a7a50'))
        # back + left walls
        tower(i, j); tower(i+2.55, j)
        wall_box(i+.45, j+.08, 2.1, .3, 0, Z, 'stone', top='#e6dec8', band=False); merlons(i+.45, j+.28, 2.1, .1, Z, True)
        wall_box(i+.08, j+.45, .3, 2.1, 0, Z, 'stone', top='#e6dec8', band=False); merlons(i+.28, j+.45, .1, 2.1, Z, False)
        # buildings inside: long barracks at the back, headquarters (or stable) at the front left
        wall_box(i+.55, j+.45, 1.9, .75, 0, 12, 'plaster')
        gable_i(i+.5, j+.4, 2.0, .85, 12, 7, col=hx('#c0503a'))
        if cav is True:
            wall_box(i+.5, j+1.45, 1.1, .9, 0, 10, 'wood')
            gable_i(i+.45, j+1.4, 1.2, 1.0, 10, 6, col=hx('#c0503a'), wall=WD)
            h = R(P(i+2.0, j+2.0)); d.ellipse([h[0]-5, h[1]-5, h[0]+5, h[1]+1], fill=hx('#e0c050'), outline=hx('#a08020'))
        else:
            wall_box(i+.55, j+1.45, .95, .95, 0, 11, 'plaster')
            pyramid(i+.5, j+1.4, 1.05, 11, 7, col=hx('#c0503a'))
            if cav == 'sco':
                scorpion_machine(*R(P(i+2.05, j+2.05)), 0, small=True)
            else:
                a = P(i+1.9, j+1.6); b = P(i+2.3, j+2.3)
                ln((a[0], a[1]-7), (b[0], b[1]-7), hx('#5a3a22'))
                for k in range(5): q = lerp(a, b, k/4); ln((q[0], q[1]+1), (q[0]+2, q[1]-13), hx('#cfd6da'))
        # right + front walls, front towers
        wall_box(i+2.62, j+.45, .3, 2.1, 0, Z, 'stone', top='#e6dec8', band=False); merlons(i+2.82, j+.45, .1, 2.1, Z, False)
        wall_box(i+.45, j+2.62, 2.1, .3, 0, Z, 'stone', top='#e6dec8', band=False)
        on_L(i+1.3, i+1.7, j+2.92, 0, 9, hx('#2e241e'))           # gate
        on_L(i+1.27, i+1.73, j+2.92, 9, 10, hx('#8a8272'))
        merlons(i+.45, j+2.82, 2.1, .1, Z, True)
        # red emblem panel on the front wall, left of the gate
        c = P(i+.85, j+2.92, 7); x, y = R(c)
        d.rectangle([x-4, y-5, x+4, y+5], fill=RED, outline=EMB); emblem(x, y, cav)
        tower(i, j+2.55); tower(i+2.55, j+2.55)
    return draw

def drill_square(i0, j0, w, dd):
    def draw():
        poly([P(i0, j0), P(i0+w, j0), P(i0+w, j0+dd), P(i0, j0+dd)], hx('#b89a6a'), hx('#e6dcc2'))
        for _ in range(int(w*dd*25)):
            px(P(i0+random.random()*w, j0+random.random()*dd), random.choice((hx('#a3855a'), hx('#c9ad7c'), hx('#8f7a52'))))
        # dotted chalk border like a parade ground
        for k in range(int(w/.12)):
            px(P(i0+k*.12, j0+.04), hx('#efe6d0')); px(P(i0+k*.12, j0+dd-.04), hx('#efe6d0'))
        for k in range(int(dd/.12)):
            px(P(i0+.04, j0+k*.12), hx('#efe6d0')); px(P(i0+w-.04, j0+k*.12), hx('#efe6d0'))
    return draw


# ---- new art from the art thread (senate2.py, approved by Warren 2026-12-10)

MARB = {'L': hx('#f4f1e8'), 'R': hx('#d9d4c6')}
CELLA = {'L': hx('#cfc8b6'), 'R': hx('#b3ab98')}
def mbox(i0, j0, w, dd, z0, z1, top='#f1ede3', cols=MARB):
    L, Rt = faces(i0, j0, w, dd, z0, z1)
    poly(L, cols['L'], sh(cols['L'], .62)); poly(Rt, cols['R'], sh(cols['R'], .62))
    poly([P(i0, j0, z1), P(i0+w, j0, z1), P(i0+w, j0+dd, z1), P(i0, j0+dd, z1)], hx(top), sh(hx(top), .62))

def column(a, b, z0, z1):
    p0, p1 = R(P(a, b, z0)), R(P(a, b, z1))
    x = p0[0]
    d.rectangle([x-2, p1[1]+2, x+1, p0[1]-1], fill=hx('#fbf9f3'))
    d.line([(x+1, p1[1]+2), (x+1, p0[1]-1)], fill=hx('#c9c3b4'))
    d.line([(x-2, p1[1]+2), (x-2, p0[1]-1)], fill=hx('#e4dfd2'))
    d.line([(x-1, p1[1]+3), (x-1, p0[1]-2)], fill=hx('#efebe2'))
    d.rectangle([x-3, p0[1]-1, x+2, p0[1]], fill=hx('#e2ddd0'), outline=None)        # base
    d.rectangle([x-3, p1[1], x+2, p1[1]+1], fill=hx('#f4f1e8'))                        # capital
    d.point((x-3, p1[1]+1), fill=hx('#9a9484')); d.point((x+2, p1[1]+1), fill=hx('#9a9484'))

def senate_banner(a, b, col, dark):
    base = P(a, b); mbox(a-.06, b-.06, .12, .12, 0, 4)
    p = P(a, b, 4); ln(p, (p[0], p[1]-30), hx('#4a3020'))
    x, y = R((p[0], p[1]-30)); d.point((x, y-1), fill=hx('#e8b923'))
    d.line([(x-4, y+1), (x+4, y+1)], fill=hx('#4a3020'))
    d.rectangle([x-4, y+2, x+4, y+11], fill=hx(col), outline=hx(dark))
    d.line([(x-2, y+6), (x+2, y+6)], fill=hx('#f4e08a'))

def senate2(i, j):
    """3x3 Senate: marble temple on a two-tier podium, columns all round, front pediment with a red frieze,
    wide front steps, red/blue/yellow banners, mosaic plaza and a cypress garden corner."""
    shadow_box(i+.2, j+.2, 2.6, 2.3, 44)
    cyp = cypress(i+2.75, j+2.72, 30)
    def draw():
        # marble plaza with joints and a mosaic rosette
        poly([P(i+.02, j+.02), P(i+2.98, j+.02), P(i+2.98, j+2.98), P(i+.02, j+2.98)], hx('#e6e1d4'), hx('#a8a08c'))
        for k in range(1, 10):
            ln(P(i+.02+k*.3, j+.02), P(i+.02+k*.3, j+2.98), hx('#d6d0c0')); ln(P(i+.02, j+.02+k*.3), P(i+2.98, j+.02+k*.3), hx('#d6d0c0'))
        def rosette(a, b):
            poly([P(a, b-.1), P(a+.22, b), P(a, b+.1), P(a-.22, b)], hx('#b8322a'))
            poly([P(a, b-.05), P(a+.12, b), P(a, b+.05), P(a-.12, b)], hx('#3b6fb0'))
            px(P(a, b), hx('#e8b923'))
        for a in (i+.55, i+1.2, i+1.8, i+2.45): rosette(a, j+2.86)
        # garden corner: hedge square + cypress
        poly([P(i+2.6, j+2.57), P(i+2.9, j+2.57), P(i+2.9, j+2.87), P(i+2.6, j+2.87)], hx('#4f7a34'), hx('#2f4f20'))
        # podium: two tiers
        mbox(i+.15, j+.15, 2.7, 2.15, 0, 4, top='#ece7db')
        mbox(i+.3, j+.25, 2.4, 1.95, 4, 9, top='#f1ede3')
        # cella (shaded so the columns stand out)
        mbox(i+.62, j+.5, 1.76, 1.3, 9, 31, cols=CELLA)
        on_L(i+1.3, i+1.7, j+1.8, 9, 21, hx('#3a2a20'))
        on_L(i+1.27, i+1.73, j+1.8, 21, 22, hx('#e8b923'))
        # columns: right side (back to front), then the front row
        for k in range(5):
            column(i+2.58, j+.42+k*.4, 9, 31)
        for k in range(7):
            column(i+.42+k*.36, j+2.1, 9, 31)
        # entablature with a gold-trimmed frieze, then the roof with the pediment at the front
        mbox(i+.32, j+.32, 2.38, 1.9, 31, 35)
        L, Rt = faces(i+.32, j+.32, 2.38, 1.9, 32, 34)
        poly(L, hx('#b8322a')); poly(Rt, hx('#8f2620'))
        ln(L[3], L[2], hx('#e8b923')); ln(Rt[3], Rt[2], hx('#c9a020'))
        gable_j(i+.27, j+.27, 2.48, 2.0, 35, 10, col=hx('#c0503a'), wall=MARB)
        # tile courses running eave to ridge, like the reference's terracotta roof
        i0r, j0r, wr, dr, zr, rr = i+.27, j+.27, 2.48, 2.0, 35, 10
        imr = i0r + wr/2
        for k in range(1, 26):
            jj = j0r + dr*k/26
            for ie, base in ((i0r, hx('#c0503a')), (i0r+wr, sh(hx('#c0503a'), .8))):
                ln(P(ie, jj, zr), P(imr, jj, zr+rr), sh(base, .8 if k % 2 else .7))
        for k in range(1, 4):
            t = k/4
            for ie, base in ((i0r, hx('#c0503a')), (i0r+wr, sh(hx('#c0503a'), .8))):
                ie2 = ie + (imr-ie)*t
                ln(P(ie2, j0r, zr+rr*t), P(ie2, j0r+dr, zr+rr*t), sh(base, 1.12))
        # tympanum: red field with gold figures inside the white cornice
        a, b, c = P(i+.45, j+2.27, 36), P(i+2.57, j+2.27, 36), P(i+1.51, j+2.27, 44)
        poly([a, b, c], hx('#b8322a'), hx('#f4f1e8'))
        for t in (.3, .42, .5, .58, .7):
            q = lerp(a, b, t); h = 3 if t in (.42, .58) else (5 if t == .5 else 2)
            ln((q[0], q[1]-1), (q[0], q[1]-1-h), hx('#e8b923'))
        # gold acroterion eagle on the front gable peak
        e = R(P(i+1.51, j+2.27, 46))
        d.polygon([(e[0]-5, e[1]-1), (e[0], e[1]+2), (e[0]+5, e[1]-1), (e[0]+2, e[1]-4), (e[0]-2, e[1]-4)], fill=hx('#e8b923'), outline=hx('#8a6a10'))
        # wide front steps down from the podium
        for st in range(4):
            jj = j+2.2+st*.13
            mbox(i+.85, jj, 1.3, .13, 0, 9-st*2.2, top='#f6f3ea')
        # banners in front: red and blue left of the steps, yellow right
        senate_banner(i+.4, j+2.62, '#c8302a', '#6a1a14'); senate_banner(i+.68, j+2.66, '#2f5fb0', '#16305a')
        senate_banner(i+2.32, j+2.62, '#e0b820', '#7a5a10')
        cyp()
    return draw

# ---- new art from the art thread (wall2.py, approved by Warren 2026-12-10)

WL = {'L': hx('#d9cba6'), 'R': hx('#b5a682')}
def ashlar(q, base, ch=4, bw=.16):
    """Big dressed blocks in courses: horizontal joints every ch px, staggered vertical joints."""
    a, b, c, e = q
    poly(q, base)
    H = abs(e[1]-a[1]); n = max(1, int(H // ch))
    L = max(abs(b[0]-a[0]), 1)
    for k in range(n+1):
        t0, t1 = k/n, min(1, (k+1)/n)
        p0, p1 = lerp(a, e, t0), lerp(b, c, t0)
        if 0 < k: ln(p0, p1, sh(base, .72))
        # vertical joints, staggered each course
        m = max(1, int(L // 7)); off = .5/m if k % 2 else 0
        for s in range(m):
            u = s/m + off
            if 0 < u < 1:
                q0 = lerp(lerp(a, e, t0), lerp(b, c, t0), u); q1 = lerp(lerp(a, e, t1), lerp(b, c, t1), u)
                ln(q0, q1, sh(base, .75))
        # a few lighter/darker blocks for variety
        for s in range(m):
            if random.random() < .3:
                u = (s+.5)/m + off
                if 0 < u < 1: px(lerp(lerp(a, e, (t0+t1)/2), lerp(b, c, (t0+t1)/2), u), sh(base, random.choice((.88, 1.08))))
    ln(a, b, sh(base, .5)); ln(e, c, sh(base, .62))

def wall_seg(i0, j0, w, dd, Z, along_i):
    L, Rt = faces(i0, j0, w, dd, 0, Z)
    ashlar(L, WL['L']); ashlar(Rt, WL['R'])
    top = [P(i0, j0, Z), P(i0+w, j0, Z), P(i0+w, j0+dd, Z), P(i0, j0+dd, Z)]
    poly(top, hx('#e9d9b0'))
    ln(top[3], top[2], hx('#8a7a5a')); ln(top[1], top[2], hx('#8a7a5a'))
    # darker plinth course at the foot
    for q in (L, Rt):
        for zz in (1, 2): ln(lerp(q[0], q[3], zz/Z), lerp(q[1], q[2], zz/Z), sh(WL['L'], .7))
    # walkway paving slabs
    if along_i:
        n = max(1, int(w/.18))
        for k in range(1, n): ln(P(i0+k*w/n, j0, Z), P(i0+k*w/n, j0+dd, Z), hx('#d4c294'))
        ln(P(i0, j0+dd/2, Z), P(i0+w, j0+dd/2, Z), hx('#d4c294'))
    else:
        n = max(1, int(dd/.18))
        for k in range(1, n): ln(P(i0, j0+k*dd/n, Z), P(i0+w, j0+k*dd/n, Z), hx('#d4c294'))
        ln(P(i0+w/2, j0, Z), P(i0+w/2, j0+dd, Z), hx('#d4c294'))

def merl(i0, j0, w, dd, Z, along_i, edge):
    """Merlons along one long edge of the walkway: edge 'front' (+j / +i side) or 'back'."""
    t = .09
    if along_i:
        n = max(2, int(round(w/.17)))
        jj = j0+dd-t if edge == 'front' else j0
        for k in range(0, n, 2): wall_box(i0+k*w/n, jj, w/n, t, Z, Z+4, 'stone', top='#efe3c2', band=False)
    else:
        n = max(2, int(round(dd/.17)))
        ii = i0+w-t if edge == 'front' else i0
        for k in range(0, n, 2): wall_box(ii, j0+k*dd/n, t, dd/n, Z, Z+4, 'stone', top='#efe3c2', band=False)

def wall2(i, j, conn):
    back, right, front, left = conn
    T0, T1 = .25, .75; Z = 16
    xrun = (i + (0 if left else T0), j+T0, (1 if right else T1) - (0 if left else T0), T1-T0) if (left or right or not (back or front)) else None
    parts = []
    if back or front:
        y0 = j if back else j+T0; y1 = j+1 if front else j+T1
        if xrun: 
            if back: parts.append((i+T0, j, T1-T0, T0, False))
            parts.append((xrun[0], xrun[1], xrun[2], xrun[3], True))
            if front: parts.append((i+T0, j+T1, T1-T0, 1-T1, False))
        else: parts.append((i+T0, y0, T1-T0, y1-y0, False))
    else: parts.append(xrun + (True,))
    for (a, b, w_, dd, _) in parts: shadow_box(a, b, w_, dd, Z)
    def draw():
        for (a, b, w_, dd, al) in parts:
            merl(a, b, w_, dd, Z, al, 'back')
            wall_seg(a, b, w_, dd, Z, al)
    return draw


# ---- new art from the art thread (barracks2.py, approved by Warren 2026-12-10)

CR = {'L': hx('#efe2c0'), 'R': hx('#d2c29c')}
def cbox(i0, j0, w, dd, z0, z1):
    """Cream plaster walls over a red brick base course."""
    L, Rt = faces(i0, j0, w, dd, z0, z1)
    for side, q in (('L', L), ('R', Rt)):
        a, b, c, e = q
        poly(q, CR[side]); noise_face(a, b, c, e, sh(CR[side], .93), .06)
        poly([a, b, (b[0], b[1]-4), (a[0], a[1]-4)], BR[side])
        ln((a[0], a[1]-2), (b[0], b[1]-2), sh(BR[side], .72))
        ln((a[0], a[1]-4), (b[0], b[1]-4), sh(BR[side], .6))
        poly(q, None, sh(CR[side], .55))
    return L, Rt

def win_L(i0, j1, z, w=.09, h=5):
    q = [P(i0, j1, z), P(i0+w, j1, z), P(i0+w, j1, z+h), P(i0, j1, z+h)]
    poly(q, hx('#2b2220')); px(P(i0+w/2, j1, z+h+1), hx('#8a7a5a'))
def win_R(i1, j0, z, w=.09, h=5):
    q = [P(i1, j0+w, z), P(i1, j0, z), P(i1, j0, z+h), P(i1, j0+w, z+h)]
    poly(q, hx('#2b2220')); px(P(i1, j0+w/2, z+h+1), hx('#8a7a5a'))

def arch_L(i0, i1, j1, z0, z1, col='#2e2420'):
    poly([P(i0, j1, z0), P(i1, j1, z0), P(i1, j1, z1-2), P(i0, j1, z1-2)], hx(col))
    m = P((i0+i1)/2, j1, z1)
    poly([P(i0, j1, z1-2), P(i1, j1, z1-2), m], hx(col))
    ln(P(i0-.02, j1, z1-2), m, hx('#8a8272')); ln(m, P(i1+.02, j1, z1-2), hx('#8a8272'))

def barrel(i, j):
    x, y = R(P(i, j))
    d.rectangle([x-2, y-6, x+2, y], fill=hx('#8b5a3a'), outline=hx('#4a2e1c'))
    d.line([(x-2, y-4), (x+2, y-4)], fill=hx('#3a2418')); d.line([(x-2, y-2), (x+2, y-2)], fill=hx('#3a2418'))
    d.line([(x-1, y-6), (x+1, y-6)], fill=hx('#a87a4a'))

def shield(p):
    x, y = R(p); d.ellipse([x-2, y-3, x+2, y+3], fill=hx('#b8322a'), outline=hx('#e8b923')); d.point((x, y), fill=hx('#e8b923'))

def barracks2(i, j):
    """3x3 barracks: long two-storey hall with an arcade facing a drill yard, a half-timbered wing
    with a big arched gate, low crenellated yard walls with a corner tower, barrels, shields, blocks."""
    shadow_box(i+.15, j+.15, 2.7, .85, 29)
    shadow_box(i+.15, j+1.0, .95, 1.8, 21)
    shadow_box(i+2.45, j+2.45, .42, .42, 16)
    def draw():
        # straw-strewn ground
        poly([P(i+.02, j+.02), P(i+2.98, j+.02), P(i+2.98, j+2.98), P(i+.02, j+2.98)], hx('#cdb27a'), hx('#9a8050'))
        for _ in range(140):
            p = P(i+.05+random.random()*2.9, j+.05+random.random()*2.9)
            px(p, random.choice((hx('#e0c88a'), hx('#b3955c'), hx('#d9bf7a'))))
        # yard: packed earth
        poly([P(i+1.15, j+1.05), P(i+2.85, j+1.05), P(i+2.85, j+2.85), P(i+1.15, j+2.85)], hx('#b89a6a'))
        for _ in range(60): px(P(i+1.2+random.random()*1.6, j+1.1+random.random()*1.7), hx('#a3855a'))
        # main hall along the back
        L, Rt = cbox(i+.15, j+.15, 2.7, .85, 0, 20)
        for k in range(4): win_L(i+.3+k*.2, j+1.0, 12)
        win_R(i+2.85, j+.35, 12); win_R(i+2.85, j+.65, 12)
        # arcade facing the yard: dark arches between square piers, both storeys
        for k in range(4):
            a0 = i+1.25+k*.4
            arch_L(a0, a0+.28, j+1.0, 4, 11)
            arch_L(a0+.04, a0+.24, j+1.0, 12, 18, '#3a2c24')
        gable_i(i+.1, j+.1, 2.8, .95, 20, 9, col=hx('#c0503a'), wall=CR)
        # banner over the arcade
        bp = P(i+1.85, j+1.0, 16); x, y = R(bp); d.rectangle([x-3, y, x+3, y+7], fill=hx('#b8322a'), outline=hx('#e8b923')); d.point((x, y+3), fill=hx('#e8b923'))
        # drill yard props: straw dummy, weapon rack, barrels
        p = R(P(i+1.7, j+1.7)); d.line([p, (p[0], p[1]-12)], fill=hx('#5a3a22'))
        d.line([(p[0]-3, p[1]-9), (p[0]+3, p[1]-9)], fill=hx('#5a3a22'))
        d.ellipse([p[0]-3, p[1]-12, p[0]+3, p[1]-5], fill=hx('#d8b45a'), outline=hx('#8a6a2a'))
        d.ellipse([p[0]-1, p[1]-15, p[0]+2, p[1]-12], fill=hx('#d8b45a'), outline=hx('#8a6a2a'))
        a = P(i+2.35, j+1.2); b = P(i+2.35, j+1.9)
        ln((a[0], a[1]-8), (b[0], b[1]-8), hx('#5a3a22'))
        for k in range(5): q = lerp(a, b, k/4); ln((q[0], q[1]+1), (q[0]+1, q[1]-14), hx('#cfd6da'))
        shield(lerp(a, b, .3)); shield(lerp(a, b, .8))
        barrel(i+1.35, j+1.25); barrel(i+1.5, j+1.2)
        # half-timbered wing at the front left with a big arched gate at its end
        L, Rt = cbox(i+.15, j+1.0, .95, 1.8, 0, 14)
        a, b, c, e = Rt
        for k in range(4):
            u0, u1 = k/4, (k+1)/4
            p0, p1 = lerp(a, b, u0), lerp(a, b, u1); q0, q1 = lerp(e, c, u0), lerp(e, c, u1)
            ln(p0, q0, hx('#5a3a22')); ln((p0[0], p0[1]-4), q1, hx('#5a3a22'))
        ln(e, c, hx('#5a3a22')); ln(lerp(a, e, .55), lerp(b, c, .55), hx('#5a3a22'))
        arch_L(i+.42, i+.85, j+2.8, 0, 11)
        on_L(i+.47, i+.8, j+2.8, 0, 8, hx('#4a3020'))
        for k in range(3): ln(P(i+.52+k*.11, j+2.8, 0), P(i+.52+k*.11, j+2.8, 8), hx('#2b1f18'))
        gable_j(i+.1, j+.95, 1.05, 1.9, 14, 7, col=hx('#c0503a'), wall=CR)
        shield(P(i+1.1, j+2.4, 6))
        # low crenellated yard walls on the right and front, corner tower
        wall_box(i+2.7, j+1.05, .15, 1.45, 0, 8, 'stone', top='#e6dec8', band=False)
        merlons(i+2.7, j+1.05, .15, 1.45, 8, False)
        wall_box(i+1.15, j+2.7, 1.35, .15, 0, 8, 'stone', top='#e6dec8', band=False)
        merlons(i+1.15, j+2.7, 1.35, .15, 8, True)
        on_L(i+1.55, i+1.9, j+2.85, 0, 6, hx('#3a2a20'))
        wall_box(i+2.45, j+2.45, .42, .42, 0, 14, 'stone', top='#ece4cf', band=False)
        merlons(i+2.45, j+2.75, .42, .12, 14, True); merlons(i+2.75, j+2.45, .12, .42, 14, False)
        # cut blocks and barrels outside
        stone_blocks(i+1.25, j+2.95, 2)
        barrel(i+2.95, j+1.6)
    return draw

def jav2_throw(i, j, f=0):
    """Javelin thrower in the fight: arm back with the javelin (f 0-1), then thrown forward (f 2-3)."""
    x, y = R(P(i, j))
    sd.ellipse([x-2, y-1, x+6, y+2], fill=255)
    def draw():
        leg = hx('#2b1f18')
        d.line([(x-1, y-5), (x-3, y)], fill=leg); d.line([(x+1, y-5), (x+3, y)], fill=leg)
        d.polygon([(x-4, y-12), (x-2, y-12), (x-2, y-4), (x-6, y-4)], fill=hx('#8f2620'))
        d.rectangle([x-2, y-11, x+2, y-5], fill=hx('#c8392c')); d.line([(x+2, y-11), (x+2, y-5)], fill=hx('#9a2a20'))
        d.line([(x-2, y-7), (x+2, y-7)], fill=hx('#7a5230'))
        d.rectangle([x-1, y-14, x+1, y-12], fill=hx('#e9b98f'))
        d.line([(x-2, y-15), (x+2, y-15)], fill=hx('#c9a24a')); d.line([(x-1, y-16), (x+1, y-16)], fill=hx('#e0bc5a'))
        d.line([(x-3, y-17), (x+3, y-17)], fill=hx('#d8382a')); d.line([(x-2, y-18), (x+2, y-18)], fill=hx('#d8382a'))
        if f < 2:
            d.point((x-3, y-13), fill=hx('#e9b98f'))
            d.line([(x-7, y-10), (x+5, y-17)], fill=hx('#8a6a3a')); d.line([(x+5, y-17), (x+7, y-18)], fill=hx('#dfe6ea'))
        else:
            d.line([(x+2, y-10), (x+5, y-12)], fill=hx('#e9b98f'))
            d.line([(x+8, y-15), (x+17, y-13)], fill=hx('#8a6a3a')); d.line([(x+17, y-13), (x+19, y-13)], fill=hx('#dfe6ea'))
    return draw


# ---- Invasion v2 (Warren 2026-12-13): Carthaginian army, war elephants, Roman scorpions, cheering legionaries
PURP, PURD, BRZ, BRZD, SKIN2 = hx('#6a2c8a'), hx('#43195a'), hx('#c9973a'), hx('#7a5a1c'), hx('#c48a5c')

def carth(i, j, f=0, fight=False):
    """Carthaginian spearman: purple tunic with white hem, bronze crested helmet with white plume,
    big round bronze shield, long spear."""
    x, y = R(P(i, j))
    sd.ellipse([x-2, y-1, x+6, y+2], fill=255)
    def draw():
        leg = hx('#2b1f18'); st = f % 2
        d.line([(x-1, y-5), (x-2 + st, y)], fill=leg); d.line([(x+1, y-5), (x+2 - st, y)], fill=leg)
        d.rectangle([x-2, y-11, x+2, y-5], fill=PURP); d.line([(x-2, y-5), (x+2, y-5)], fill=hx('#f1ead8'))
        d.line([(x+2, y-11), (x+2, y-6)], fill=PURD)
        d.rectangle([x-1, y-14, x+1, y-12], fill=SKIN2); d.point((x-1, y-12), fill=hx('#3a2418'))   # beard
        d.line([(x-2, y-15), (x+2, y-15)], fill=BRZ); d.line([(x-1, y-16), (x+1, y-16)], fill=BRZ); d.point((x, y-17), fill=BRZ)
        d.line([(x-2, y-18), (x+2, y-18)], fill=hx('#f4f1ea')); d.point((x-3, y-17), fill=hx('#f4f1ea'))       # plume
        d.ellipse([x-7, y-12, x-1, y-5], fill=BRZ, outline=BRZD); d.point((x-4, y-9), fill=hx('#f0d070'))      # aspis
        d.arc([x-6, y-11, x-2, y-6], 200, 300, fill=hx('#e8c060'))
        if fight and f >= 2:
            d.line([(x+1, y-9), (x+13, y-11)], fill=hx('#6b4528')); d.line([(x+13, y-11), (x+15, y-11)], fill=hx('#dfe6ea'))
        else:
            d.point((x+3, y-8), fill=SKIN2)
            d.line([(x+3, y-3), (x+6, y-24)], fill=hx('#6b4528')); d.line([(x+6, y-24), (x+6, y-27)], fill=hx('#dfe6ea'))
    return draw

def elephant(i, j, f=0, fight=False):
    """War elephant: grey, big ears, tusks, purple and gold blanket, a small tower with a spearman.
    fight: trunk up, rearing a little."""
    x, y = R(P(i, j)); x -= 12
    sd.ellipse([x, y-3, x+28, y+3], fill=255)
    def draw():
        G1, G2, G3 = hx('#8f8a84'), hx('#6e6a64'), hx('#4a4642')
        rear = 2 if fight and f >= 2 else 0
        st = f % 2
        # legs (two pairs, stepping)
        for k, lift in ((4, st), (9, 1 - st), (17, 1 - st), (22, st)):
            d.rectangle([x+k, y-9 - (rear if k > 14 else 0), x+k+3, y - lift*2 - (rear if k > 14 else 0)], fill=G2, outline=G3)
        # body
        d.ellipse([x+1, y-22 - rear, x+26, y-6 - rear//2], fill=G1, outline=G3)
        d.arc([x+3, y-20 - rear, x+24, y-8], 20, 160, fill=G2)
        # head, ear, trunk, tusk
        hy = y - 20 - rear
        d.ellipse([x+21, hy-4, x+31, hy+9], fill=G1, outline=G3)
        d.ellipse([x+19, hy-2, x+25, hy+8], fill=G2, outline=G3)                       # ear
        if fight and f >= 2:
            d.line([(x+30, hy+2), (x+34, hy-4), (x+33, hy-9)], fill=G1, width=2)         # trunk raised
        else:
            d.line([(x+30, hy+4), (x+32, hy+12), (x+31, hy+17)], fill=G1, width=2)
        d.line([(x+28, hy+8), (x+33, hy+10)], fill=hx('#f1ead8'))                         # tusk
        d.point((x+27, hy+1), fill=hx('#1a1410'))
        d.line([(x+1, y-14 - rear), (x-2, y-8 - rear)], fill=G3)                         # tail
        # blanket
        d.polygon([(x+6, y-21 - rear), (x+20, y-21 - rear), (x+21, y-12 - rear), (x+5, y-12 - rear)], fill=PURP, outline=PURD)
        d.line([(x+5, y-12 - rear), (x+21, y-12 - rear)], fill=BRZ)
        for k in range(7, 21, 3): d.point((x+k, y-13 - rear), fill=hx('#f0d070'))
        # tower (howdah) with a spearman
        d.rectangle([x+8, y-29 - rear, x+18, y-21 - rear], fill=hx('#9a6a3e'), outline=hx('#4a2e1c'))
        for k in range(9, 18, 3): d.point((x+k, y-30 - rear), fill=hx('#9a6a3e'))
        d.rectangle([x+12, y-33 - rear, x+14, y-30 - rear], fill=SKIN2)
        d.line([(x+11, y-34 - rear), (x+15, y-34 - rear)], fill=BRZ); d.point((x+13, y-35 - rear), fill=hx('#f4f1ea'))
        d.ellipse([x+7, y-29 - rear, x+11, y-24 - rear], fill=BRZ, outline=BRZD)
        d.line([(x+15, y-28 - rear), (x+20, y-45 - rear + (6 if fight and f >= 2 else 0))], fill=hx('#6b4528'))
    return draw

def scorpion_machine(x, y, f=0, small=False, k=None):
    """Roman scorpion: a bolt-thrower on a post, bow arms, a bolt loaded (f 2: just fired)."""
    k = k or (.6 if small else 1)
    W = hx('#7c5230'); WD2 = hx('#4a2e1c'); w2 = max(1, int(k))
    d.line([(x, y), (x - 5*k, y + 3*k)], fill=WD2, width=w2); d.line([(x, y), (x + 5*k, y + 3*k)], fill=WD2, width=w2); d.line([(x, y), (x, y + 4*k)], fill=WD2, width=w2)
    d.line([(x, y), (x, y - 8*k)], fill=W, width=w2)
    d.rectangle([x - 9*k, y - 10*k, x + 9*k, y - 8*k], fill=W, outline=WD2)                    # stock
    d.rectangle([x + 2*k, y - 13*k, x + 5*k, y - 6*k], fill=hx('#b8322a'), outline=WD2)        # frame (red, metal shield)
    d.point((x + 3.5*k, y - 9.5*k), fill=hx('#e8b923'))
    d.line([(x + 3*k, y - 13*k), (x - 2*k, y - 17*k)], fill=W, width=w2); d.line([(x + 3*k, y - 6*k), (x - 2*k, y - 2*k)], fill=W, width=w2)   # arms
    d.line([(x - 2*k, y - 17*k), (x - 7*k, y - 9*k)], fill=hx('#d8d0c0')); d.line([(x - 2*k, y - 2*k), (x - 7*k, y - 9*k)], fill=hx('#d8d0c0'))
    if f < 2:
        d.line([(x - 6*k, y - 9*k), (x + 11*k, y - 9*k)], fill=hx('#5a3a22'), width=w2); d.point((x + 11*k, y - 9*k), fill=hx('#dfe6ea'))

def scorpion(i, j, f=0, fire=False):
    """Scorpion on wheels (carroballista), about 4x the size of a soldier: a two-wheeled cart with the
    bolt-thrower on top, a legionary pushing it from behind. fire: the pusher stands, the bolt flies (f 2-3)."""
    x, y = R(P(i, j)); x += 4
    sd.ellipse([x-22, y-2, x+20, y+5], fill=255)
    def draw():
        W, WD2, WL = hx('#7c5230'), hx('#3a2418'), hx('#a8743f')
        roll = 0 if fire else f
        # cart bed with planks and an iron band
        d.rectangle([x-16, y-17, x+16, y-10], fill=W, outline=WD2)
        for k in range(-12, 16, 5): d.line([(x+k, y-16), (x+k, y-11)], fill=WD2)
        d.line([(x-16, y-14), (x+16, y-14)], fill=hx('#5a5a5a'))
        d.line([(x-16, y-13), (x-24, y-17)], fill=WD2, width=2)                     # push handles
        # two big spoked wheels; the spokes turn as it rolls
        for wx, col in ((x+9, hx('#5a3a22')), (x-8, WL)):
            d.ellipse([wx-8, y-15, wx+8, y+1], outline=WD2, width=2)
            d.ellipse([wx-6, y-13, wx+6, y-1], outline=col)
            ang = (roll % 4) * math.pi / 8
            for q in range(4):
                t = ang + q * math.pi / 4
                d.line([(wx - 6*math.cos(t), y-7 - 6*math.sin(t)), (wx + 6*math.cos(t), y-7 + 6*math.sin(t))], fill=col)
            d.ellipse([wx-1, y-8, wx+1, y-6], fill=WD2)
        # the machine on top, twice the old size
        scorpion_machine(x + 2, y - 17, 2 if fire and f >= 2 else 0, k=2)
        if fire and f >= 2:
            bx = x + 30 + 8*(f-2)
            d.line([(bx, y - 35), (bx + 12, y - 36)], fill=hx('#5a3a22'), width=2); d.point((bx + 13, y - 36), fill=hx('#dfe6ea'))
        # the legionary pushing (leaning in, striding) or standing to shoot
        cx = x - 28
        st = f % 2
        lean = 0 if fire else 2
        d.line([(cx-1, y-5), (cx-3 + (0 if fire else st*2), y)], fill=hx('#2b1f18')); d.line([(cx+1, y-5), (cx+2 - (0 if fire else st), y)], fill=hx('#2b1f18'))
        d.rectangle([cx-2 + lean, y-11, cx+2 + lean, y-5], fill=hx('#c8392c'))
        d.rectangle([cx-1 + lean*2, y-14, cx+1 + lean*2, y-12], fill=hx('#e9b98f'))
        d.line([(cx-2 + lean*2, y-15), (cx+2 + lean*2, y-15)], fill=hx('#c9a24a')); d.line([(cx-3 + lean*2, y-17), (cx+3 + lean*2, y-17)], fill=hx('#d8382a'))
        d.line([(cx+2 + lean, y-9), (x-24, y-16)], fill=hx('#e9b98f'))   # arms on the handles
    return draw


# ---- Scorpion on wheels, built in the map's own 3D grid (Warren 2026-12-13, mockup art/battle-fx v5).
# Four facings along the grid: e (+i, down-right), w (-i, up-left), s (+j, down-left), n (-j, up-right).
SCORP_FACE = {'e': (1, 0), 'w': (-1, 0), 's': (0, 1), 'n': (0, -1)}
def scorpion3d_draw(ci, cj, u, f=0, fire=False):
    """u = facing along the grid: (1,0), (-1,0), (0,1), (0,-1). Everything is placed with P(i, j, z)."""
    W_, WD, WL = hx('#7c5230'), hx('#3a2418'), hx('#a8743f')
    RED, GOLD, SKIN, STR = hx('#b8322a'), hx('#e8b923'), hx('#e9b98f'), hx('#e8e0d0')
    def sh(c, k): return tuple(int(v * k) for v in c[:3])
    ux, uy = u; vx, vy = -uy, ux
    KS = .7   # Warren 2026-12-14: the machine 30% smaller (its pusher stays a normal-sized man)
    def Q(a, b, z=0): return P(ci + (ux*a + vx*b) * KS, cj + (uy*a + vy*b) * KS, z * KS)
    def depth(a, b): p = Q(a, b); return p[1]
    def poly(pts, fill, out=WD): d.polygon([R(p) for p in pts], fill=fill, outline=out)
    def line(p, q, col, w=1): d.line([R(p), R(q)], fill=col, width=w)
    def box(a0, a1, b0, b1, z0, z1, col):
        # draw the faces that face the viewer (screen-down): pick by which side is nearer
        faces = []
        for (pa, pb, qa, qb) in ((a0, b0, a1, b0), (a1, b0, a1, b1), (a1, b1, a0, b1), (a0, b1, a0, b0)):
            mid = Q((pa+qa)/2, (pb+qb)/2); ctr = Q((a0+a1)/2, (b0+b1)/2)
            if mid[1] >= ctr[1] - .01: faces.append((mid[1], [Q(pa, pb, z0), Q(qa, qb, z0), Q(qa, qb, z1), Q(pa, pb, z1)]))
        for _, pts in sorted(faces): poly(pts, sh(col, .78))
        poly([Q(a0, b0, z1), Q(a1, b0, z1), Q(a1, b1, z1), Q(a0, b1, z1)], col)
    def wheel(a, b, z0, r, roll):
        pts = [Q(a + r*math.cos(t)/28, b, z0 + r*math.sin(t)*1.0) for t in [k*math.pi/8 for k in range(16)]]
        poly(pts, hx('#5a3a22'))
        inner = [Q(a + (r-2)*math.cos(t)/28, b, z0 + (r-2)*math.sin(t)) for t in [k*math.pi/8 for k in range(16)]]
        d.polygon([R(p) for p in inner], outline=WL)
        for q in range(4):
            t = roll * math.pi / 8 + q * math.pi / 4
            line(Q(a + (r-2)*math.cos(t)/28, b, z0 + (r-2)*math.sin(t)), Q(a - (r-2)*math.cos(t)/28, b, z0 - (r-2)*math.sin(t)), WL)
        hub = Q(a, b, z0); d.ellipse([hub[0]-1, hub[1]-1, hub[0]+1, hub[1]+1], fill=WD)
    def pusher(a, b, toward):
        x, y = R(Q(a, b)); leg = hx('#2b1f18')
        if FIG: FIG('pusher', x, y, 'front' if toward else 'back', False, 'full'); return
        d.line([(x-1, y-5), (x-1, y)], fill=leg); d.line([(x+1, y-5), (x+1, y)], fill=leg)
        if toward:
            d.polygon([(x-4, y-12), (x-2, y-12), (x-2, y-4), (x-5, y-4)], fill=hx('#8f2620'))
            d.rectangle([x-2, y-11, x+2, y-5], fill=hx('#c8392c')); d.line([(x-2, y-7), (x+2, y-7)], fill=hx('#7a5230'))
            d.rectangle([x-1, y-14, x+1, y-12], fill=SKIN)
        else:
            d.rectangle([x-3, y-12, x+3, y-4], fill=hx('#8f2620')); d.rectangle([x-1, y-14, x+1, y-12], fill=hx('#c9a24a'))
        d.line([(x-2, y-15), (x+2, y-15)], fill=hx('#c9a24a'))
        d.line([(x-3, y-17), (x+3, y-17)], fill=hx('#d8382a')); d.line([(x-2, y-18), (x+2, y-18)], fill=hx('#d8382a'))
        h = R(Q(-.62, 0, 11)); d.line([(x, y-9), h], fill=SKIN)

    roll = 0 if fire else f
    WR = 8   # wheel radius in px
    toward = depth(1, 0) > depth(0, 0)            # moving down the screen = we see the pusher's face
    pusher_first = depth(-.85, 0) < depth(0, 0)   # pusher is further away than the cart: draw him first
    parts = []
    def cart():
        far_b, near_b = (-.34, .34) if depth(0, -.34) < depth(0, .34) else (.34, -.34)
        wheel(.05, far_b, WR, WR, roll)
        line(Q(-.45, 0, 9), Q(-.65, 0, 11), WD, 2)                        # push bar
        box(-.45, .5, -.17, .17, WR, WR + 4, W_)                        # bed (thin)
        for a in (-.25, 0, .25): line(Q(a, -.17, WR + 4), Q(a, .17, WR + 4), WD)
        line(Q(.05, -.34, WR), Q(.05, .34, WR), WD, 2)                     # axle
        # scorpion on top: short mount, stock along the shot, flat bow in the ground plane
        Z = WR + 7
        line(Q(0, 0, WR + 4), Q(0, 0, Z), W_, 2)
        fa = .18
        tip = [(-.12, -.78), (-.12, .78)]
        pull = (-.4, 0) if not (fire and f >= 2) else (fa - .04, 0)
        def arm(ta, tb, sb):
            t = Q(ta, tb, Z - 3)                                           # tips sit a little lower: a flatter bow
            line(Q(fa, sb, Z), t, WD, 4); line(Q(fa, sb, Z), t, hx('#a06a3a'), 2)   # slightly darker wood
            e = R(t); d.ellipse([e[0]-2, e[1]-2, e[0]+2, e[1]+2], fill=GOLD, outline=WD)
            line(t, Q(*pull, Z), STR, 1)                                     # thin string
        arms = sorted(zip(tip, (-.16, .16)), key=lambda a: depth(a[0][0], a[0][1]))   # far arm first
        (fta, ftb), fsb = arms[0]; arm(fta, ftb, fsb)                    # far arm BEHIND the stock, springs and bolt
        line(Q(-.45, 0, Z), Q(.5, 0, Z), W_, 3)                            # stock
        line(Q(fa, -.16, Z), Q(fa, .16, Z), WD, 3)
        for sb in sorted((-.16, .16), key=lambda b: depth(fa, b)):           # springs, far one first
            p0, p1 = R(Q(fa, sb, Z - 2)), R(Q(fa, sb, Z + 7))
            d.rectangle([p1[0]-2, p1[1], p1[0]+2, p0[1]], fill=RED, outline=WD); d.line([(p1[0]-2, p1[1]), (p1[0]+2, p1[1])], fill=GOLD)
        def bolt(a0, a1, z):
            line(Q(a0, 0, z), Q(a1, 0, z), WD, 3); line(Q(a0, 0, z), Q(a1, 0, z), hx('#8a5a32'), 1)
            h0, h1 = Q(a1, 0, z), Q(a1 + .14, 0, z)
            dx_, dy_ = h1[0] - h0[0], h1[1] - h0[1]; nx_, ny_ = -dy_ * .45, dx_ * .45
            d.polygon([R(h1), R((h0[0] + nx_, h0[1] + ny_)), R((h0[0] - nx_, h0[1] - ny_))], fill=hx('#dfe6ea'), outline=hx('#5a6066'))
            f0 = Q(a0 + .05, 0, z); d.line([R((f0[0], f0[1] - 3)), R((f0[0], f0[1] + 3))], fill=hx('#5a3a22'), width=2)   # dark fletching (no white)
        if not (fire and f >= 2):
            bolt(-.35, .62, Z + 2)
        wheel(.05, near_b, WR, WR, roll)
        (nta, ntb), nsb = arms[1]; arm(nta, ntb, nsb)                    # near arm last, in front of everything
        if fire and f >= 2:
            # (Warren 2026-12-16) no bolt in the firing picture: the game's own bolt flies from here to the enemy
            for n in range(3):
                c = R(Q(.5 + n * .1, 0, Z + 4 + n * 3)); r = 3 + n
                d.ellipse([c[0]-r, c[1]-r, c[0]+r, c[1]+r], fill=(205, 200, 190))
    if pusher_first: pusher(-.85, 0, toward); cart()
    else: cart(); pusher(-.85, 0, toward)


def scorpion_grid(i, j, facing='e', f=0, fire=False):
    ux, uy = SCORP_FACE[facing]; vx, vy = -uy, ux
    def Q(a, b): return P(i + ux*a + vx*b, j + uy*a + vy*b)
    k = .7
    sd.polygon([R(Q(-.9*k, -.4*k)), R(Q(.6*k, -.4*k)), R(Q(.6*k, .4*k)), R(Q(-.9*k, .4*k))], fill=255)
    def draw(): scorpion3d_draw(i, j, SCORP_FACE[facing], f, fire)
    return draw


# ---------------- Carts and horses built in the map's own 3D grid (Warren 2026-12-14) ----------------
# Like the scorpion: every part is placed with P(i, j, z) on the turned grid, so the carts' edges follow
# the map's lines. Four facings = the four grid directions (e, w, s, n).
CART_FACE = {'e': (1, 0), 'w': (-1, 0), 's': (0, 1), 'n': (0, -1)}

def cart3d_draw(ci, cj, u, f=0, load='grain', animal='ox'):
    WD, WL = hx('#3a2418'), hx('#c9a26b')
    def shd(c, k): return tuple(int(v * k) for v in c[:3])
    ux, uy = u; vx, vy = -uy, ux
    KA, KZ = .62, .6     # the whole rig is drawn at this size (about one tile long, like the old carts)
    def Q(a, b, z=0): return P(ci + (ux*a + vx*b) * KA, cj + (uy*a + vy*b) * KA, z * KZ)
    def dep(a, b): return Q(a, b)[1]
    def poly(pts, fill, out=WD): d.polygon([R(p) for p in pts], fill=fill, outline=out)
    def line(p, q, col, w=1): d.line([R(p), R(q)], fill=col, width=w)
    def box(a0, a1, b0, b1, z0, z1, col, out=WD):
        faces = []
        ctr = Q((a0+a1)/2, (b0+b1)/2)
        for (pa, pb, qa, qb, k) in ((a0, b0, a1, b0, .72), (a1, b0, a1, b1, .86), (a1, b1, a0, b1, .72), (a0, b1, a0, b0, .86)):
            mid = Q((pa+qa)/2, (pb+qb)/2)
            if mid[1] >= ctr[1] - .01: faces.append((mid[1], [Q(pa, pb, z0), Q(qa, qb, z0), Q(qa, qb, z1), Q(pa, pb, z1)], k))
        for _, pts, k in sorted(faces): poly(pts, shd(col, k), out)
        poly([Q(a0, b0, z1), Q(a1, b0, z1), Q(a1, b1, z1), Q(a0, b1, z1)], col, out)
    def ring(a, b, z, ra, rb, n=12):
        return [Q(a + ra*math.cos(t), b + rb*math.sin(t), z) for t in [k*2*math.pi/n for k in range(n)]]
    def wheel(a, b, r, roll):
        T = TT * KA / KZ   # wheel px -> grid units (the wheel stays round)
        pts = [Q(a + r*math.cos(t)/T, b, r + r*math.sin(t)) for t in [k*math.pi/8 for k in range(16)]]
        poly(pts, hx('#6b4528'), hx('#2e1c12'))
        for q in range(2):   # two spokes cross and turn
            t = roll * math.pi / 4 + q * math.pi / 2
            line(Q(a + (r-1)*math.cos(t)/T, b, r + (r-1)*math.sin(t)), Q(a - (r-1)*math.cos(t)/T, b, r - (r-1)*math.sin(t)), WL)
        hub = R(Q(a, b, r)); d.point(hub, fill=hx('#2e1c12'))

    big = animal == 'horse'
    WR = 5 if not big else 5.5
    BED = (-.62, -.06, -.18, .18)          # a0, a1, b0, b1 of the cart bed
    ZB = WR + 1                            # bed floor height
    bob = f % 2

    def draw_load():
        a0, a1, b0, b1 = BED; ac = (a0 + a1) / 2; zt = ZB + 3
        if load == 'grain':   # a golden heap of grain
            for k, (ra, rb, z, c) in enumerate(((.25, .16, zt, '#c99a2e'), (.2, .13, zt + 2.5, '#e2b23e'), (.12, .08, zt + 4.5, '#f0c85a'))):
                poly(ring(ac, 0, z, ra, rb), hx(c), hx('#8a6a1c') if k == 0 else None)
        elif load == 'stone':   # pale cut blocks
            for (a, b, z) in ((ac - .12, -.07, zt), (ac + .1, -.07, zt), (ac - .01, .08, zt), (ac, 0, zt + 3.5)):
                box(a - .09, a + .09, b - .06, b + .06, z, z + 3.5, hx('#e4ddd0'), hx('#8a8478'))
        elif load == 'iron':    # dark rusty lumps
            for (a, b, z) in ((ac - .14, -.06, zt), (ac + .1, -.05, zt), (ac - .02, .07, zt), (ac + .02, -.01, zt + 2.5)):
                poly(ring(a, b, z + 1.5, .07, .05, 8), hx('#6a3c30'), hx('#2a1a18'))
                d.point(R(Q(a - .02, b - .01, z + 2.5)), fill=hx('#c0603a'))
        elif load == 'fish':    # wicker baskets of silver fish
            for a in (ac - .12, ac + .12):
                box(a - .1, a + .1, -.12, .12, zt, zt + 3, hx('#b8874f'), hx('#6b4528'))
                for k in range(3): line(Q(a - .06 + k * .05, -.06, zt + 3.4), Q(a - .03 + k * .05, .06, zt + 3.4), hx('#c9d6dc'))
        elif load == 'tools':   # a crate with handles sticking up
            box(ac - .18, ac + .18, -.12, .12, zt, zt + 3.5, hx('#9a6a3e'), hx('#4a2e1c'))
            for k, b in enumerate((-.06, 0, .06)):
                p0 = Q(ac - .1 + k * .1, b, zt + 3.5); p1 = Q(ac - .1 + k * .1, b, zt + 9)
                line(p0, p1, hx('#c9a26b')); d.point(R(p1), fill=hx('#8a8f96')); d.point(R(Q(ac - .1 + k * .1, b, zt + 9.8)), fill=hx('#8a8f96'))
        elif load == 'weapons': # spears lying along the cart, a round red shield standing up
            for b in (-.08, 0, .08):
                line(Q(a0 - .05, b, zt + 1), Q(a1 + .08, b, zt + 1.5), hx('#6b4528')); d.point(R(Q(a1 + .1, b, zt + 1.5)), fill=hx('#c9ced4'))
            sp = [Q(ac - .05, .13 + 0 * math.cos(t), zt + 4 + 4 * math.sin(t)) for t in [k*math.pi/6 for k in range(12)]]
            sp = [Q(ac - .05 + .14 * math.cos(t), .13, zt + 4 + 4 * math.sin(t)) for t in [k*math.pi/6 for k in range(12)]]
            poly(sp, hx('#b8322a'), hx('#5a1410')); d.point(R(Q(ac - .05, .13, zt + 4)), fill=hx('#e8b923'))
        elif load == 'baggage': # a family's things: chest, rolled red blanket, pot, white bundle
            box(ac - .2, ac + .02, -.13, .1, zt, zt + 4, hx('#8a5a30'), hx('#3a2214'))
            line(Q(ac - .2, .1, zt + 2), Q(ac + .02, .1, zt + 2), hx('#e0b040'))
            poly(ring(ac + .14, -.05, zt + 2.5, .08, .07, 10), hx('#b8322a'), hx('#5a1410'))
            poly(ring(ac + .13, .08, zt + 2, .06, .05, 10), hx('#c8703a'), hx('#6b3418'))
            poly(ring(ac - .08, 0, zt + 6, .09, .07, 10), hx('#e6dcc2'), hx('#8a7a5a'))
        elif load == 'caravan': # trade goods: amphorae and sacks
            for (a, b) in ((ac - .15, -.07), (ac - .15, .07), (ac + .02, -.07)):
                poly(ring(a, b, zt + 2, .06, .05, 10), hx('#c8673a'), hx('#7a3b20'))
                line(Q(a, b, zt + 3), Q(a, b, zt + 6), hx('#a8502a'), 2)
            box(ac + .06, ac + .22, -.02, .13, zt, zt + 3.5, hx('#b8874f'), hx('#6b4528'))
            poly(ring(ac + .14, .05, zt + 3.5, .08, .07, 8), hx('#7a3b8a'), hx('#3a1a4a'))

    def draw_cart():
        a0, a1, b0, b1 = BED
        box(a0, a1, b0, b1, ZB, ZB + 3, hx('#9a6a3e'), hx('#4a2e1c'))
        poly([Q(a0 + .03, b0 + .03, ZB + 3), Q(a1 - .03, b0 + .03, ZB + 3), Q(a1 - .03, b1 - .03, ZB + 3), Q(a0 + .03, b1 - .03, ZB + 3)], hx('#6b4528'), hx('#4a2e1c'))
        draw_load()

    def draw_shafts():
        for b in (-.1, .1):
            line(Q(BED[1], b, ZB + 1), Q(.3, b * .8, ZB + 3 if not big else ZB + 4), hx('#5a3a22'))

    def draw_animal():
        if ANIMAL:
            ba, bb = (.22, .62) if big else (.14, .52)
            x, y = R(Q((ba + bb) / 2, 0))
            view, flip = anim_view(Q)
            ANIMAL('horse' if big else 'ox', x, y, view, flip, f)
            return
        if big:   # horse: same build as the cavalry horse (long legs, neck up, head forward)
            BA, BB, BW, ZL, ZT = .22, .62, .11, 9, 15
            col, dark, mane = hx('#9a5a30'), hx('#3a2214'), hx('#2a1810')
        else:     # ox: low, broad, horns
            BA, BB, BW, ZL, ZT = .14, .52, .14, 5, 11
            col, dark, mane = hx('#8b5a3a'), hx('#4a2e1c'), hx('#4a2e1c')
        legs = [(BA + .04, -BW + .02), (BA + .04, BW - .02), (BB - .04, -BW + .02), (BB - .04, BW - .02)]
        lift = [1 if ((k in (0, 3)) == (f % 2 == 0)) else 0 for k in range(4)]
        for k, (a, b) in sorted(enumerate(legs), key=lambda e: dep(e[1][0], e[1][1])):
            if dep(a, b) > dep((BA + BB) / 2, 0): continue   # near legs after the body
            sw = (.04 if lift[k] else -.02) * (1 if k < 2 else -1)
            line(Q(a + sw, b, lift[k]), Q(a, b, ZL), dark)
        z0, z1 = ZL - bob * .5, ZT - bob * .5
        tail = Q(BA, 0, z1 - 1); line(tail, Q(BA - .08, 0, z1 - 5 + (f in (1, 2))), mane)
        box(BA, BB, -BW, BW, z0, z1, col, dark)
        if big:   # same neck/head as the cavalry horse
            box(BB - .07, BB + .05, -.045, .045, z1 - 2, z1 + 6, col, dark)               # neck
            box(BB - .01, BB + .2, -.04, .04, z1 + 4, z1 + 8, col, dark)                  # head
            line(Q(BB - .06, 0, z1 + 6.5), Q(BB - .03, 0, z1 + 1), mane, 1)               # mane
            d.point(R(Q(BB + .02, 0, z1 + 9.5)), fill=dark)                               # ears
        else:
            box(BB - .02, BB + .12, -.05, .05, z1 - 4, z1, hx('#7a4b2e'), dark)             # head, low
            for b in (-.08, .08): line(Q(BB + .02, b * .6, z1), Q(BB + .04, b, z1 + 2), hx('#efe6d2'))   # horns
        for k, (a, b) in enumerate(legs):
            if dep(a, b) <= dep((BA + BB) / 2, 0): continue
            sw = (.04 if lift[k] else -.02) * (1 if k < 2 else -1)
            line(Q(a + sw, b, lift[k]), Q(a, b, ZL), dark)

    roll = f
    far_b, near_b = (-.24, .24) if dep(-.34, -.24) < dep(-.34, .24) else (.24, -.24)
    animal_far = dep(.35, 0) < dep(-.34, 0)
    wheel(-.34, far_b, WR, roll)
    if animal_far: draw_animal(); draw_shafts(); draw_cart()
    else: draw_cart(); draw_shafts(); draw_animal()
    line(Q(-.34, -.24, WR), Q(-.34, .24, WR), WD)   # axle
    wheel(-.34, near_b, WR, roll)
    if not animal_far: pass

def cart_grid(i, j, facing='e', f=0, load='grain', animal='ox'):
    ux, uy = CART_FACE[facing]; vx, vy = -uy, ux
    def Q(a, b): return P(i + ux*a + vx*b, j + uy*a + vy*b)
    k = .62
    sd.polygon([R(Q(-.66*k, -.26*k)), R(Q(.62*k, -.12*k)), R(Q(.62*k, .12*k)), R(Q(-.66*k, .26*k))], fill=255)
    def draw(): cart3d_draw(i, j, CART_FACE[facing], f, load, animal)
    return draw


def rider3d_draw(ci, cj, u, f=0, fight=False):
    """Cavalryman on the map grid: the horse is a 3D box model like the cart horses; the rider sits upright
    (people stay upright pixel figures), shield on his left, spear raised (or thrust when fighting)."""
    ux, uy = u; vx, vy = -uy, ux
    KA, KZ = .62, .6
    def Q(a, b, z=0): return P(ci + (ux*a + vx*b) * KA, cj + (uy*a + vy*b) * KA, z * KZ)
    def dep(a, b): return Q(a, b)[1]
    def poly(pts, fill, out=hx('#2a1810')): d.polygon([R(p) for p in pts], fill=fill, outline=out)
    def line(p, q, col, w=1): d.line([R(p), R(q)], fill=col, width=w)
    def shd(c, k): return tuple(int(v * k) for v in c[:3])
    def box(a0, a1, b0, b1, z0, z1, col, out=hx('#2a1810')):
        faces = []; ctr = Q((a0+a1)/2, (b0+b1)/2)
        for (pa, pb, qa, qb, k) in ((a0, b0, a1, b0, .72), (a1, b0, a1, b1, .86), (a1, b1, a0, b1, .72), (a0, b1, a0, b0, .86)):
            mid = Q((pa+qa)/2, (pb+qb)/2)
            if mid[1] >= ctr[1] - .01: faces.append((mid[1], [Q(pa, pb, z0), Q(qa, qb, z0), Q(qa, qb, z1), Q(pa, pb, z1)], k))
        for _, pts, k in sorted(faces): poly(pts, shd(col, k), out)
        poly([Q(a0, b0, z1), Q(a1, b0, z1), Q(a1, b1, z1), Q(a0, b1, z1)], col, out)
    if ANIMAL:
        x, y = R(Q(0, 0))
        view, fl = anim_view(Q); aw = view == 'back'
        side = -1 if fl else 1
        def shield2(sx, sy):
            d.ellipse([sx - 3, sy - 4, sx + 3, sy + 3], fill=hx('#3b7fc4'), outline=hx('#e8b923')); d.point((sx, sy), fill=hx('#e8b923'))
        shield_far = view == 'side' or aw
        if view == 'front': pass
        sx, sy = ANIMAL('horse', x, y, view, side < 0, f, 'gallop', ('cav', view, side < 0))
        hand = (sx + side * 3, sy - 6)
        zl = 0
        if fight and f >= 2:
            tip = R(Q(.75, 0, 0)); tip = (tip[0], hand[1] - 1)
        else:
            tip = (hand[0] + side * 4, hand[1] - 16)
        d.line([hand, tip], fill=hx('#8a6a3a')); d.point(tip, fill=hx('#cfd6da'))
        if view == 'side': shield2(sx - side * 1, sy - 4)
        elif view == 'front': shield2(sx + 4, sy - 4)
        return
    col, dark, mane = hx('#7a4424'), hx('#2a1810'), hx('#1a1010')
    BA, BB, BW, ZL, ZT = -.25, .25, .11, 9, 15          # a gallop: legs stretch out in turn
    bob = f % 2
    gal = [(.16, -.12), (.03, .03), (-.12, .16), (.03, .03)][f % 4]    # front / back leg reach per frame
    legs = [(BA + .05, -BW + .03, gal[1]), (BA + .05, BW - .03, gal[1] * .6), (BB - .05, -BW + .03, gal[0]), (BB - .05, BW - .03, gal[0] * .6)]
    mid = dep(0, 0)
    def leg(a, b, s):
        line(Q(a + s, b, 0 if abs(s) < .05 else 2.5), Q(a, b, ZL), dark)
    for a, b, s in legs:
        if dep(a, b) <= mid: leg(a, b, s)
    z0, z1 = ZL - bob * .6, ZT - bob * .6
    line(Q(BA, 0, z1 - 1), Q(BA - .14, 0, z1 - 5 + bob), mane, 2)     # tail streams out
    shield_far = dep(0, .2) < dep(0, -.2)                            # shield on the rider's left (+b side)
    def shield():
        sp = [Q(-.02 + .1 * math.cos(t), .17, z1 + 6 + 4.5 * math.sin(t)) for t in [k*math.pi/6 for k in range(12)]]
        poly(sp, hx('#3b7fc4'), hx('#e8b923')); d.point(R(Q(-.02, .17, z1 + 6)), fill=hx('#e8b923'))
    if shield_far: shield()
    box(BA, BB, -BW, BW, z0, z1, col, dark)
    box(BA + .14, BA + .36, -BW - .01, BW + .01, z1, z1 + 1.5, hx('#b8322a'), hx('#6a1a14'))   # red saddle cloth
    box(BB - .07, BB + .05, -.045, .045, z1 - 2, z1 + 6, col, dark)                             # neck
    box(BB - .01, BB + .2, -.04, .04, z1 + 4, z1 + 8, col, dark)                                # head
    line(Q(BB - .06, 0, z1 + 6.5), Q(BB - .03, 0, z1 + 1), mane, 1)
    d.point(R(Q(BB + .02, 0, z1 + 9.5)), fill=dark)
    # rider: upright pixel figure sitting on the saddle (same build as the other soldiers); k scales it with TT
    k = TT / 28
    x, y = R(Q(BA + .25, 0, z1 + 1.5)); y -= bob
    toward = dep(1, 0) > dep(0, 0) + .5            # riding down the screen: we see his face
    away = dep(1, 0) < dep(0, 0) - .5
    side = 1 if Q(1, 0)[0] >= Q(0, 0)[0] else -1   # which way he faces on screen
    def o(dx, dy): return (x + dx * k, y + dy * k)
    def rect(x0, y0, x1, y1, c): d.rectangle([o(x0, y0), (o(x1, y1)[0] + k - 1, o(x1, y1)[1] + k - 1)], fill=c)
    W = max(1, int(k))
    if FIG: FIG('cav', x, y, 'back' if away else 'front' if toward else 'side', side < 0, 'upper')
    else:
      d.line([o(-1, 0), o(-2 * side, 3)], fill=hx('#3a2214'), width=W)   # leg over the side
      rect(-1, -6, 1, -1, hx('#b8322a'))
      rect(-side * 2, -5, -side * 2, -5, hx('#8f2620')); rect(-side * 2, -3, -side * 2, -3, hx('#8f2620'))   # cloak
      if away: rect(-1, -8, 1, -7, hx('#c9a24a'))
      else:
        rect(-1, -8, 1, -7, hx('#e9b98f'))
        if toward: rect(-1, -8, -1, -8, hx('#3a2214')); rect(1, -8, 1, -8, hx('#3a2214'))
      rect(-1, -9, 1, -9, hx('#c9a24a')); rect(0, -10, 0, -10, hx('#d8382a'))
    hand = o(side, -4) if not FIG else (x + side * 5, y - 11)
    if fight and f >= 2:   # thrust the spear forward
        tip = Q(BB + .75, 0, z1 + 4); d.line([hand, R(tip)], fill=hx('#8a6a3a'), width=W); d.point(R(tip), fill=hx('#cfd6da'))
        t2 = Q(BB + .7, 0, z1 + 4.2); d.line([R(t2), R(tip)], fill=hx('#cfd6da'), width=W)   # silver tip
    else:                  # spear held high, leaning forward
        tip = Q(BA + .55, 0, z1 + 22); d.line([hand, R(tip)], fill=hx('#8a6a3a'), width=W); d.point(R(tip), fill=hx('#cfd6da'))
        t2 = Q(BA + .54, 0, z1 + 21); d.line([R(t2), R(tip)], fill=hx('#cfd6da'), width=W)
    if not shield_far: shield()
    for a, b, s in legs:
        if dep(a, b) > mid: leg(a, b, s)

def rider_grid(i, j, facing='e', f=0, fight=False):
    ux, uy = CART_FACE[facing]; vx, vy = -uy, ux
    def Q(a, b): return P(i + (ux*a + vx*b) * .62, j + (uy*a + vy*b) * .62)
    if ANIMAL:
        x, y = R(P(i, j)); sd.ellipse([x - 8, y - 2, x + 10, y + 3], fill=255)
    else: sd.polygon([R(Q(-.35, -.14)), R(Q(.42, -.1)), R(Q(.42, .1)), R(Q(-.35, .14))], fill=255)
    def draw(): rider3d_draw(i, j, CART_FACE[facing], f, fight)
    return draw


# ---------------- Soldiers in 4 facings on the map grid (Warren 2026-12-14) ----------------
# People stay upright pixel figures, seen from the side (east/west), the front (south) or the back (north);
# what they hold (javelins, spears, pikes) and how they thrust or throw follows the grid direction in 3D.
SOLDIER = {
    'jav':    dict(tunic='#c8392c', tunic_d='#9a2a20', belt='#7a5230', cape='#8f2620', helm='#c9a24a', top='#d8382a', skin='#e9b98f',
                   shield=None, wood='#8a6a3a', hair=None),
    'carth':  dict(tunic='#6a2c8a', tunic_d='#43195a', belt='#f1ead8', cape=None, helm='#c9973a', top='#f4f1ea', skin='#c48a5c',
                   shield=('#c9973a', '#7a5a1c', '#f0d070'), wood='#6b4528', hair=None),
    'raider': dict(tunic='#7a5a3a', tunic_d='#5a4028', belt='#9a7a52', cape=None, helm=None, top=None, skin='#e9b98f',
                   shield=('#8a5a30', '#4a2e1c', '#c9a26b'), wood='#6b4528', hair='#e8c860'),
}

def soldier3d_draw(i, j, kind, facing, f=0, act=None):
    """act: None (walk), 'fight' (thrust along the grid), 'throw' (javelin: f 0-1 drawn back, 2-3 thrown)."""
    k = SOLDIER[kind]; H = lambda c: hx(c)
    ux, uy = CART_FACE[facing]
    x, y = R(P(i, j))
    def G(a, z):   # a point a tiles ahead along the facing, z px up, relative to the figure
        return P(i + ux * a, j + uy * a, z)
    view = {'e': 'side', 'w': 'side', 's': 'front', 'n': 'back'}[facing]
    s = 1 if facing == 'e' else -1 if facing == 'w' else 0
    st = f % 2
    walk = act is None
    leg = hx('#2b1f18')
    def weapon_upright(hx_, top):
        d.line([(hx_, y - 2), (hx_ + (2 * s if s else 0), y - 24)], fill=H(k['wood']))
        d.line([(hx_ + (2 * s if s else 0), y - 24), (hx_ + (2 * s if s else 0), y - 27)], fill=hx('#dfe6ea'))
    def thrust(hand):
        tip = G(.5 if kind != 'raider' else .62, 9); back = G(-.12, 10)
        d.line([R(back), R(tip)], fill=H(k['wood'])); d.point(R(tip), fill=hx('#dfe6ea'))
        t2 = G(.47 if kind != 'raider' else .59, 9); d.point(R(t2), fill=hx('#dfe6ea'))
    def javelin_back():
        a, b = G(-.25, 6), G(.2, 20)
        d.line([R(a), R(b)], fill=H(k['wood'])); d.point(R(b), fill=hx('#dfe6ea'))
    def round_shield(cx, cy, r=3):
        sc_ = k['shield']
        d.ellipse([cx - r, cy - r - 1, cx + r, cy + r], fill=H(sc_[0]), outline=H(sc_[1])); d.point((cx, cy), fill=H(sc_[2]))
    def head_and_helmet(face):
        d.rectangle([x - 1, y - 14, x + 1, y - 12], fill=H(k['skin']))
        if face == 'front':
            d.point((x - 1, y - 13), fill=hx('#3a2418')); d.point((x + 1, y - 13), fill=hx('#3a2418'))
            if kind == 'carth': d.line([(x - 1, y - 12), (x + 1, y - 12)], fill=hx('#3a2418'))   # beard
        elif face == 'side':
            d.point((x + s, y - 13), fill=hx('#3a2418') if kind != 'jav' else hx('#c48a64'))
        else:   # back of the head
            d.rectangle([x - 1, y - 14, x + 1, y - 12], fill=H(k['hair'] or '#5a3a22'))
        if k['helm']:
            d.line([(x - 2, y - 15), (x + 2, y - 15)], fill=H(k['helm'])); d.line([(x - 1, y - 16), (x + 1, y - 16)], fill=H(k['helm']))
            if kind == 'jav':   # Roman crest across the helmet
                d.line([(x - 3, y - 17), (x + 3, y - 17)], fill=H(k['top'])); d.line([(x - 2, y - 18), (x + 2, y - 18)], fill=H(k['top']))
            else:               # white plume, front to back
                d.point((x, y - 17), fill=H(k['helm']))
                if view == 'side': d.line([(x - 2 * s, y - 18), (x + 2 * s, y - 18)], fill=H(k['top'])); d.point((x - 3 * s, y - 17), fill=H(k['top']))
                else: d.line([(x, y - 18), (x, y - 19)], fill=H(k['top'])); d.point((x - 1, y - 18), fill=H(k['top'])); d.point((x + 1, y - 18), fill=H(k['top']))
        else:   # bare blond head with braids
            d.line([(x - 2, y - 15), (x + 2, y - 15)], fill=H(k['hair']))
            if view == 'side': d.point((x - 2 * s, y - 13), fill=H(k['hair'])); d.point((x - 2 * s, y - 12), fill=H(k['hair']))
            else: d.point((x - 2, y - 13), fill=H(k['hair'])); d.point((x + 2, y - 13), fill=H(k['hair']))
    def legs():
        if view == 'side' or act == 'throw':
            sp = 3 if act == 'throw' else 2
            d.line([(x - 1, y - 5), (x - sp + st, y)], fill=leg); d.line([(x + 1, y - 5), (x + sp - st, y)], fill=leg)
        else:
            la = 1 if f == 1 else 0; lb = 1 if f == 3 else 0
            d.line([(x - 1, y - 5), (x - 1, y - la)], fill=leg); d.line([(x + 1, y - 5), (x + 1, y - lb)], fill=leg)
    def torso():
        d.rectangle([x - 2, y - 11, x + 2, y - 5], fill=H(k['tunic']))
        if view == 'side': d.line([(x + 2 * s, y - 11), (x + 2 * s, y - 5)], fill=H(k['tunic_d']))
        else: d.line([(x + 2, y - 11), (x + 2, y - 5)], fill=H(k['tunic_d']))
        if kind == 'raider': d.point((x - 1, y - 9), fill=H(k['tunic_d'])); d.point((x + 1, y - 8), fill=H(k['belt']))
        elif kind == 'carth': d.line([(x - 2, y - 5), (x + 2, y - 5)], fill=H(k['belt']))
        else:
            d.line([(x - 2, y - 7), (x + 2, y - 7)], fill=H(k['belt']))
            if view != 'back': d.point((x, y - 7), fill=hx('#e8b923'))
    # ---- draw, back to front
    if view == 'side':
        if k['cape']: d.polygon([(x - 4 * s, y - 12), (x - 2 * s, y - 12), (x - 2 * s, y - 4), (x - (5 + (act == 'throw')) * s, y - 4)], fill=H(k['cape']))
        legs(); torso(); head_and_helmet('side')
        if k['shield']: round_shield(x - 3 * s, y - 8, 3 if kind == 'carth' else 2)
        if act == 'fight' and f >= 2: d.point((x + 3 * s, y - 9), fill=H(k['skin'])); thrust((x + 3 * s, y - 9))
        elif act == 'throw':
            if f < 2: d.point((x - 3 * s, y - 13), fill=H(k['skin'])); javelin_back()
            else: d.line([(x + 2 * s, y - 10), (x + 5 * s, y - 12)], fill=H(k['skin']))
        else: d.point((x + 3 * s, y - 9), fill=H(k['skin'])); weapon_upright(x + 4 * s, y - 24)
    elif view == 'front':
        hand = x - 3   # his right hand is on our left
        if act == 'fight' and f >= 2: pass
        legs(); torso(); head_and_helmet('front')
        if k['cape']: d.line([(x - 3, y - 11), (x - 3, y - 5)], fill=H(k['cape'])); d.line([(x + 3, y - 11), (x + 3, y - 5)], fill=H(k['cape']))
        if act == 'fight' and f >= 2: d.point((hand, y - 9), fill=H(k['skin'])); thrust((hand, y - 9))
        elif act == 'throw':
            if f < 2: d.point((hand, y - 13), fill=H(k['skin'])); javelin_back()
            else: d.point((hand, y - 7), fill=H(k['skin']))
        else: d.point((hand, y - 9), fill=H(k['skin'])); weapon_upright(hand - 1, y - 24)
        if k['shield']: round_shield(x + 3, y - 8, 3 if kind == 'carth' else 2)   # on his left = our right, in front
    else:   # back
        hand = x + 3
        if act == 'fight' and f >= 2: thrust((hand, y - 9))
        legs(); torso()
        if k['cape']: d.rectangle([x - 2, y - 12, x + 2, y - 5], fill=H(k['cape'])); d.line([(x - 2, y - 12), (x + 2, y - 12)], fill=hx('#6a1a14'))
        head_and_helmet('back')
        if act == 'throw' and f < 2: javelin_back()   # held over the shoulder, pointing away up the grid
        if k['shield']: round_shield(x - 3, y - 8, 3 if kind == 'carth' else 2)
        if act == 'fight' and f >= 2: d.point((hand, y - 9), fill=H(k['skin']))
        elif act == 'throw': d.point((hand, y - 13 if f < 2 else y - 7), fill=H(k['skin']))
        else: d.point((hand, y - 9), fill=H(k['skin'])); weapon_upright(hand + 1, y - 24)

def soldier_grid(i, j, kind, facing='e', f=0, act=None):
    x, y = R(P(i, j))
    sd.ellipse([x - 2, y - 1, x + 6, y + 2], fill=255)
    return lambda: soldier3d_draw(i, j, kind, facing, f, act)


def elephant3d_draw(ci, cj, u, f=0, fight=False):
    """War elephant on the grid: a 3D box model (body, thick legs, head, flat ears, trunk, tusks), purple and
    gold blanket, a wooden tower with a Carthaginian spearman."""
    ux, uy = u; vx, vy = -uy, ux
    KA, KZ = 1.15, 1.1
    def Q(a, b, z=0): return P(ci + (ux*a + vx*b) * KA, cj + (uy*a + vy*b) * KA, z * KZ)
    def dep(a, b): return Q(a, b)[1]
    G1, G2, G3 = hx('#8f8a84'), hx('#6e6a64'), hx('#4a4642')
    def poly(pts, fill, out=G3): d.polygon([R(p) for p in pts], fill=fill, outline=out)
    def line(p, q, col, w=1): d.line([R(p), R(q)], fill=col, width=w)
    def shd(c, k): return tuple(int(v * k) for v in c[:3])
    def box(a0, a1, b0, b1, z0, z1, col, out=G3, top=True):
        faces = []; ctr = Q((a0+a1)/2, (b0+b1)/2)
        for (pa, pb, qa, qb, k) in ((a0, b0, a1, b0, .78), (a1, b0, a1, b1, .9), (a1, b1, a0, b1, .78), (a0, b1, a0, b0, .9)):
            mid = Q((pa+qa)/2, (pb+qb)/2)
            if mid[1] >= ctr[1] - .01: faces.append((mid[1], [Q(pa, pb, z0), Q(qa, qb, z0), Q(qa, qb, z1), Q(pa, pb, z1)], k))
        for _, pts, k in sorted(faces): poly(pts, shd(col, k), out)
        if top: poly([Q(a0, b0, z1), Q(a1, b0, z1), Q(a1, b1, z1), Q(a0, b1, z1)], col, out)
    if ANIMAL:
        x, y = R(Q(0, 0))
        view, flip = anim_view(Q)
        tx, ty = ANIMAL('elephant', x, y, view, flip, f, 'charge' if fight and f >= 2 else None, ('crew', view, flip))
        side = -1 if flip else 1
        h = (tx + side * 2, ty - 9)
        tip = (h[0] + side * (12 if fight and f >= 2 else 6), h[1] - (2 if fight and f >= 2 else 12)) if view == 'side' else (h[0], h[1] - 14)
        d.line([h, tip], fill=hx('#6b4528')); d.point(tip, fill=hx('#dfe6ea'))
        return
    rear = 3 if fight and f >= 2 else 0
    st = f % 2
    legs = [(-.28, -.13, st), (-.28, .13, 1 - st), (.22, -.13, 1 - st), (.22, .13, st)]
    mid = dep(0, 0)
    def leg(a, b, lift):
        r = rear if a > 0 else 0
        box(a - .06, a + .06, b - .055, b + .055, lift * 2 + r, 10 + r, G2)
    for a, b, l in legs:
        if dep(a, b) <= mid: leg(a, b, l)
    ear_side = lambda b: dep(.36, b)
    def ear(b):
        sgn = 1 if b > 0 else -1
        poly([Q(.36, b, 21 + rear), Q(.28, b + .07 * sgn, 22 + rear), Q(.22, b + .08 * sgn, 14 + rear), Q(.34, b, 11 + rear)], G2)
    def body():
        line(Q(-.42, 0, 17), Q(-.5, 0, 9), G3)                                         # tail
        box(-.42, .38, -.2, .2, 9 + rear // 2, 22 + rear // 2, G1)
        box(-.24, .24, -.215, .215, 14 + rear // 2, 22.5 + rear // 2, hx('#6a2c8a'), hx('#43195a'))     # blanket
        line(Q(-.24, .215, 14 + rear // 2), Q(.24, .215, 14 + rear // 2), hx('#c9973a')); line(Q(-.24, -.215, 14 + rear // 2), Q(.24, -.215, 14 + rear // 2), hx('#c9973a'))
    def head():
        box(.36, .56, -.12, .12, 12 + rear, 22 + rear, G1)
        if fight and f >= 2:
            pts = [Q(.58, 0, 16 + rear), Q(.7, 0, 22 + rear), Q(.68, 0, 29 + rear)]
        else:
            pts = [Q(.58, 0, 15), Q(.66, 0, 8 + st), Q(.64, 0, 2 + st)]
        d.line([R(p) for p in pts], fill=G1, width=3); d.line([R(p) for p in pts], fill=G2, width=1)
        for b in (-.07, .07): line(Q(.55, b, 13 + rear), Q(.7, b, 11 + rear), hx('#f1ead8'))      # tusks
        e = R(Q(.5, .121 if dep(.5, .12) > dep(.5, -.12) else -.121, 19 + rear)); d.point(e, fill=hx('#1a1410'))
    def tower():
        z = 22.5 + rear // 2
        box(-.16, .16, -.15, .15, z, z + 7, hx('#9a6a3e'), hx('#4a2e1c'))
        # spearman standing in the tower (upright pixel figure), spear leaning forward along the grid
        x, y = R(Q(0, 0, z + 7))
        if FIG:
            tw, aw = dep(1, 0) > dep(0, 0) + .5, dep(1, 0) < dep(0, 0) - .5
            FIG('crew', x, y + 4, 'back' if aw else 'front' if tw else 'side', Q(1, 0)[0] < Q(0, 0)[0], 'upper')
        else:
            d.rectangle([x - 1, y - 4, x + 1, y], fill=hx('#6a2c8a'))
            d.rectangle([x - 1, y - 7, x + 1, y - 5], fill=hx('#c48a5c'))
            d.line([(x - 2, y - 8), (x + 2, y - 8)], fill=hx('#c9973a')); d.point((x, y - 9), fill=hx('#f4f1ea'))
        a, b = Q(-.05, 0, z + 10), Q(.4 + (.2 if fight and f >= 2 else 0), 0, z + (16 if not (fight and f >= 2) else 11))
        line(a, b, hx('#6b4528')); d.point(R(b), fill=hx('#dfe6ea'))
    far_ear = min((-.13, .13), key=ear_side); near_ear = -far_ear
    head_far = dep(.46, 0) < mid
    ear(far_ear)
    if head_far: head(); body()
    else: body(); head()
    tower()
    ear(near_ear)
    for a, b, l in legs:
        if dep(a, b) > mid: leg(a, b, l)

def elephant_grid(i, j, facing='e', f=0, fight=False):
    ux, uy = CART_FACE[facing]; vx, vy = -uy, ux
    def Q(a, b): return P(i + (ux*a + vx*b) * 1.15, j + (uy*a + vy*b) * 1.15)
    if ANIMAL:
        x, y = R(P(i, j)); sd.ellipse([x - 13, y - 4, x + 15, y + 4], fill=255)
    else: sd.polygon([R(Q(-.46, -.22)), R(Q(.6, -.16)), R(Q(.6, .16)), R(Q(-.46, .22))], fill=255)
    return lambda: elephant3d_draw(i, j, CART_FACE[facing], f, fight)


def cheer(i, j, f=0):
    """Legionary celebrating: jumps, shield and javelin raised high."""
    x, y = R(P(i, j))
    sd.ellipse([x-2, y-1, x+6, y+2], fill=255)
    def draw():
        up = 2 if f % 2 else 0
        yy = y - up
        leg = hx('#2b1f18')
        d.line([(x-1, yy-5), (x-2, yy)], fill=leg); d.line([(x+1, yy-5), (x+2, yy)], fill=leg)
        d.polygon([(x-4, yy-12), (x-2, yy-12), (x-2, yy-4), (x-5, yy-4)], fill=hx('#8f2620'))
        d.rectangle([x-2, yy-11, x+2, yy-5], fill=hx('#c8392c'))
        d.rectangle([x-1, yy-14, x+1, yy-12], fill=hx('#e9b98f'))
        d.line([(x-2, yy-15), (x+2, yy-15)], fill=hx('#c9a24a')); d.line([(x-3, yy-17), (x+3, yy-17)], fill=hx('#d8382a'))
        # both arms up: shield high on the left, javelin waved on the right
        d.line([(x-2, yy-11), (x-4, yy-17)], fill=hx('#e9b98f')); d.line([(x+2, yy-11), (x+4, yy-17)], fill=hx('#e9b98f'))
        d.rectangle([x-8, yy-24, x-3, yy-17], fill=hx('#b8322a'), outline=hx('#e8b923')); d.point((x-6, yy-21), fill=hx('#e8b923'))
        tilt = 3 if f >= 2 else -2
        d.line([(x+4, yy-16), (x+4 + tilt, yy-30)], fill=hx('#8a6a3a')); d.point((x+4 + tilt, yy-31), fill=hx('#dfe6ea'))
    return draw

def rescue_legionary(i, j, f=0, fight=False):
    """Roman rescue legionary: like the javelin man, with a big curved red scutum, fighting with a sword."""
    x, y = R(P(i, j))
    sd.ellipse([x-2, y-1, x+6, y+2], fill=255)
    def draw():
        leg = hx('#2b1f18'); st = f % 2
        d.line([(x-1, y-5), (x-2 + st, y)], fill=leg); d.line([(x+1, y-5), (x+2 - st, y)], fill=leg)
        d.rectangle([x-2, y-11, x+2, y-5], fill=hx('#9aa2a8')); d.line([(x-2, y-9), (x+2, y-9)], fill=hx('#6a7278'))   # mail
        d.rectangle([x-1, y-14, x+1, y-12], fill=hx('#e9b98f'))
        d.line([(x-2, y-15), (x+2, y-15)], fill=hx('#c9a24a')); d.line([(x-3, y-17), (x+3, y-17)], fill=hx('#d8382a')); d.line([(x-2, y-18), (x+2, y-18)], fill=hx('#d8382a'))
        d.rectangle([x-6, y-13, x-2, y-3], fill=hx('#b8322a'), outline=hx('#e8b923')); d.line([(x-4, y-12), (x-4, y-4)], fill=hx('#e8b923'))
        if fight and f >= 2: d.line([(x+2, y-9), (x+9, y-11)], fill=hx('#dfe6ea'))
        else: d.line([(x+3, y-6), (x+3, y-11)], fill=hx('#dfe6ea'))
    return draw

def fort_sco(i, j):
    sq = drill_square(i+.08, j+3.08, 2.84, 2.84)
    ft = stone_fort(i, j, 'sco')
    pole = lambda: banner_pole(i+2.75, j+3.25, 'sco')
    def draw():
        sq(); ft(); pole()
    return draw

def fort3(i, j, cav):
    """Fort (3x3) with its drill square in front (3x3): footprint 3 wide, 6 deep."""
    sq = drill_square(i+.08, j+3.08, 2.84, 2.84)
    ft = stone_fort(i, j, cav)
    pole = lambda: banner_pole(i+2.75, j+3.25, cav)
    def draw():
        sq(); ft(); pole()
    return draw

def gatehouse2(i, j, along_x=True):
    """Gatehouse in the new wall style: two ashlar towers either side of the road, an arch between."""
    Z = 22
    towers = [(i+.2, j-.05, .6, .3), (i+.2, j+.75, .6, .3)] if along_x else [(i-.05, j+.2, .3, .6), (i+.75, j+.2, .3, .6)]
    for (a, b, w_, dd) in towers: shadow_box(a, b, w_, dd, Z)
    def draw():
        a, b, w_, dd = towers[0]
        merl(a, b, w_, dd, Z, along_x, 'back'); wall_seg(a, b, w_, dd, Z, along_x)
        if along_x:
            wall_seg(i+.25, j+.2, .5, .6, Z-2, False)
            on_L(i+.32, i+.68, j+.8, 0, 13, hx('#2e241e'))
        else:
            wall_seg(i+.2, j+.25, .6, .5, Z-2, True)
        a, b, w_, dd = towers[1]
        merl(a, b, w_, dd, Z, along_x, 'back'); wall_seg(a, b, w_, dd, Z, along_x)
        fp = P(a + w_ * .5, b + dd, Z)
        ln(fp, (fp[0], fp[1]-9), hx('#3a2418'))
        bx, by = R((fp[0], fp[1]-9)); d.rectangle([bx+1, by, bx+5, by+6], fill=hx('#b8322a')); d.point((bx+3, by+3), fill=hx('#e8b923'))
    return draw


# --- Gatehouse with a visible arched tunnel (Warren 2026-12-11, art/gate2.py), both directions ---
def gate_tunnel(i, j, road_along_i=False):
    """Gate in the wall; the road runs through an arched tunnel. Default: wall along i, road along j.
    road_along_i swaps the axes (arch on the R face)."""
    sw = road_along_i
    Q = (lambda u, v, z=0: P(i+v, j+u, z)) if sw else (lambda u, v, z=0: P(i+u, j+v, z))
    def box(u0, v0, wu, wv): return (i+v0, j+u0, wv, wu) if sw else (i+u0, j+v0, wu, wv)
    def WS(u0, v0, wu, wv, Z, along_u):
        a, b, c, e = box(u0, v0, wu, wv); wall_seg(a, b, c, e, Z, along_u != sw)
    def MR(u0, v0, wu, wv, Z, along_u, edge):
        a, b, c, e = box(u0, v0, wu, wv); merl(a, b, c, e, Z, along_u != sw, edge)
    def SB(u0, v0, wu, wv, Z):
        a, b, c, e = box(u0, v0, wu, wv); shadow_box(a, b, c, e, Z)
    Z, TZ = 18, 27
    T0, T1 = .2, .8
    a0, a1 = .25, .75
    hs, rz = 8, 7
    SB(0, T0, 1, T1-T0, Z); SB(0, .2, .2, .6, TZ); SB(.75, .2, .2, .6, TZ)
    def arch_pts(vv):
        pts = [Q(a0, vv), Q(a1, vv)]
        for s_ in range(13):
            t = s_/12*math.pi
            pts.append(Q((a0+a1)/2 + (a1-a0)/2*math.cos(t), vv, hs + rz*math.sin(t)))
        return pts
    def draw():
        poly([Q(.32, -.02), Q(.68, -.02), Q(.68, 1.02), Q(.32, 1.02)], hx('#c4a978'))
        for _ in range(30): px(Q(.34+random.random()*.32, random.random()), hx('#a88e5e'))
        def tower(uu):
            MR(uu, .2, .2, .6, TZ, True, 'back'); MR(uu, .2, .2, .6, TZ, False, 'back')
            WS(uu, .2, .2, .6, TZ, False)
            MR(uu, .2, .2, .6, TZ, True, 'front'); MR(uu, .2, .2, .6, TZ, False, 'front')
        tower(0)
        MR(.2, T0, .6, T1-T0, Z, True, 'back')
        WS(.2, T0, .6, T1-T0, Z, True)
        before = d._image.copy()
        poly(arch_pts(T1), hx('#2a221e'))
        poly(arch_pts(T0), hx('#f4ecd0')); poly([Q(a0+.04, T0), Q(a1-.04, T0), Q(a1-.04, T0, 3), Q(a0+.04, T0, 3)], hx('#9ab06a'))
        poly([Q(a0, T1), Q(a0, T0), Q(a0, T0, hs+rz), Q(a0, T1, hs+rz)], hx('#6a5c4a'))
        for zz in range(3, hs+rz, 3): ln(Q(a0, T1, zz), Q(a0, T0, zz), hx('#5a4e3e'))
        poly([Q(a0, T1), Q(a1, T1), Q(a1, T0), Q(a0, T0)], hx('#8a7450'))
        poly([Q(a0, T1, hs+rz), Q(a0, T0, hs+rz), Q(a0, T0, hs+1), Q(a0, T1, hs+1)], hx('#2a221e'))
        m = Image.new('L', before.size, 0); ImageDraw.Draw(m).polygon([R(p_) for p_ in arch_pts(T1)], fill=255)
        d._image.paste(Image.composite(d._image.copy(), before, m))
        pts = arch_pts(T1)[2:]
        c = Q((a0+a1)/2, T1, hs)
        for s_ in range(len(pts)-1):
            p_ = pts[s_]
            ln(lerp(c, p_, 1.08), lerp(c, pts[s_+1], 1.08), hx('#f4e9c8')); ln(lerp(c, p_, 1.2), lerp(c, pts[s_+1], 1.2), hx('#f4e9c8'))
            if s_ % 2 == 0: ln(lerp(c, p_, 1.05), lerp(c, p_, 1.25), hx('#8a7a5a'))
            ln(pts[s_], pts[s_+1], hx('#1a1410'))
        k = R(Q((a0+a1)/2, T1, hs+rz+1)); d.rectangle([k[0]-1, k[1]-3, k[0]+1, k[1]], fill=hx('#f2e6c4'), outline=hx('#8a7a5a'))
        tower(.8)
        for uu in (0, .8):
            x, y = R(Q(uu+.1, .8, TZ-3))
            d.rectangle([x-2, y, x+2, y+6], fill=hx('#b8322a'), outline=hx('#6a1a14')); d.point((x, y+3), fill=hx('#e8b923'))
    return draw

# --- Quarry v4 (approved by Warren 2026-12-10): current pit + ladder, A-frame crane, big drum treadwheel ---
def wheel_ij(ic, jc, zc, r):
    # thick wheel standing in the plane j = jc (axle along j), projected through P
    rz = r*TT/ZS; DEP = .2
    ring = lambda rr, o: [P(ic + rr*math.cos(t), jc + o, zc + rr/r*rz*math.sin(t)) for t in [k*math.pi/32 for k in range(64)]]
    def draw_ring(pts, col, w=1):
        d.line([R(p) for p in pts] + [R(pts[0])], fill=col, width=w)
    # back rim
    draw_ring(ring(r, -DEP), hx('#3a2418'), 2)
    draw_ring(ring(r*.86, -DEP), hx('#4a2e1c'))
    # tread boards across the rim (the drum's thickness)
    for k in range(64):
        t = k*math.pi/32
        a = P(ic + r*math.cos(t), jc - DEP, zc + rz*math.sin(t)); b = P(ic + r*math.cos(t), jc, zc + rz*math.sin(t))
        ln(a, b, hx('#a8743f') if k % 4 else hx('#5a3a22'))
    # back spokes peek through
    for k in range(8):
        t = k*math.pi/4 + math.pi/8
        ln(P(ic, jc-DEP, zc), P(ic + r*.86*math.cos(t), jc-DEP, zc + rz*.86*math.sin(t)), hx('#5a3a22'))
    # axle
    ln(P(ic, jc-DEP-.06, zc), P(ic, jc+.06, zc), hx('#2b1f18'))
    # front face: thick rim + thick spokes
    for k in range(8):
        t = k*math.pi/4
        p0, p1 = P(ic, jc, zc), P(ic + r*.88*math.cos(t), jc, zc + rz*.88*math.sin(t))
        d.line([R(p0), R(p1)], fill=hx('#7c5230'), width=2)
    draw_ring(ring(r, 0), hx('#3a2418'), 2)
    draw_ring(ring(r*.93, 0), hx('#b07a44'), 2)
    draw_ring(ring(r*.84, 0), hx('#4a2e1c'))
    c = R(P(ic, jc, zc)); d.ellipse([c[0]-2, c[1]-2, c[0]+2, c[1]+2], fill=hx('#3a2418'))

def quarry4(i, j):
    shadow_box(i+1.35, j+.2, .4, .45, 32)
    shadow_box(i+.2, j+1.3, .6, .5, 10)
    def draw():
        poly([P(i+.05, j+.05), P(i+1.95, j+.05), P(i+1.95, j+1.95), P(i+.05, j+1.95)], hx('#cbc3b0'), hx('#8a8272'))
        for _ in range(30):
            x, y = R(P(i+random.uniform(.1, 1.9), j+random.uniform(.1, 1.9)))
            d.point((x, y), fill=random.choice((hx('#a69d88'), hx('#ddd6c6'))))
        GROUND = hx('#cbc3b0')
        def pit(i0, j0, i1, j1, z0, z1, wall_l, wall_r, floor):
            poly([P(i0, j0, z0), P(i1, j0, z0), P(i1, j0, z1), P(i0, j0, z1)], hx(wall_l), hx('#6b6352'))
            poly([P(i0, j0, z0), P(i0, j1, z0), P(i0, j1, z1), P(i0, j0, z1)], hx(wall_r), hx('#6b6352'))
            poly([P(i0, j0, z1), P(i1, j0, z1), P(i1, j1, z1), P(i0, j1, z1)], hx(floor))
            for k in range(1, 4):
                a = P(i0 + (i1-i0)*k/4, j0, z0-1); ln(a, (a[0], a[1] + (z0-z1)*ZS*.6), hx('#8a8272'))
            above = GROUND if z0 == 0 else hx(rimcol[0])
            poly([P(i0, j1, z0), P(i1, j1, z0), P(i1, j1, z1-1), P(i0, j1, z1-1)], above)
            poly([P(i1, j0, z0), P(i1, j1, z0), P(i1, j1, z1-1), P(i1, j0, z1-1)], above)
            ln(P(i0, j1, z0), P(i1, j1, z0), hx('#8a8272')); ln(P(i1, j0, z0), P(i1, j1, z0), hx('#8a8272'))
        rimcol = ['#a69d88']
        pit(i+.2, j+.2, i+1.2, j+1.15, 0, -7, '#a69d88', '#bdb4a0', '#a69d88')
        pit(i+.38, j+.36, i+.95, j+.9, -7, -14, '#8a8170', '#9c937e', '#857c68')
        stone_blocks(i+.6, j+.42, 2, -14)
        # ladder standing up out of the deep floor, poking above the rim.
        # Below ground it is clipped to the pit opening, so the near rim hides its foot.
        lb, lt = (i+.5, j+.62, -14), (i+.44, j+.5, 9)
        def at(z):
            t = (z-lb[2])/(lt[2]-lb[2]); return lb[0]+(lt[0]-lb[0])*t, lb[1]+(lt[1]-lb[1])*t
        def ladder(z0, z1):
            for o in (-.07, .07):
                a0, a1 = at(z0), at(z1)
                ln(P(a0[0]+o, a0[1], z0), P(a1[0]+o, a1[1], z1), hx('#5a3a22'))
                ln(P(a0[0]+o+.02, a0[1], z0), P(a1[0]+o+.02, a1[1], z1), hx('#9a6a3e'))
            for zz in range(-12, 9, 3):
                if z0 <= zz <= z1:
                    ci, cj = at(zz); ln(P(ci-.07, cj, zz), P(ci+.08, cj, zz), hx('#c8925a'))
        before = d._image.copy()
        ladder(-14, 0)
        m = Image.new('L', before.size, 0)
        ImageDraw.Draw(m).polygon([R(P(i+.2, j+.2)), R(P(i+1.2, j+.2)), R(P(i+1.2, j+1.15)), R(P(i+.2, j+1.15))], fill=255)
        d._image.paste(Image.composite(d._image.copy(), before, m))
        ladder(0, 9)
        stone_blocks(i+1.35, j+1.3, 4)
        stone_blocks(i+1.45, j+1.4, 2, 4)
        wall_box(i+.2, j+1.35, .6, .45, 0, 7, 'wood')
        gable_i(i+.15, j+1.3, .7, .55, 7, 4, col=hx('#a0522d'), wall=WD)
        # crane: A-frame with its legs on the grid (spread along j), jib over the pit
        fa, fb = P(i+1.3, j+.3), P(i+1.7, j+.3); top = P(i+1.5, j+.3, 32)
        ln(fa, top, hx('#6b4528')); ln(fb, top, hx('#6b4528'))
        ln((fa[0]+1, fa[1]), (top[0]+1, top[1]), hx('#9a6a3e'))
        ln(lerp(fa, top, .45), lerp(fb, top, .45), hx('#6b4528'))
        jib = P(i+.7, j+.62, 32)
        ln(top, jib, hx('#5a3a22')); ln((top[0], top[1]+1), (jib[0], jib[1]+1), hx('#8b5a3a'))
        c = R(jib); d.ellipse([c[0]-2, c[1]-2, c[0]+2, c[1]+2], outline=hx('#3a2418'))
        hook = P(i+.7, j+.62, -4)
        ln(jib, hook, hx('#3a2418'))
        bx, by = R(hook); d.rectangle([bx-2, by, bx+2, by+3], fill=hx('#e4ddd0'), outline=hx('#8a8478'))
        # big treadwheel beside the crane, on two posts, rope up to the crane top
        WI, WJ, WZ, WR = i+1.55, j+.66, 15, .46
        for o in (-.27, .07):
            ln(P(WI-.08, WJ+o), P(WI, WJ+o, WZ), hx('#5a3a22')); ln(P(WI+.08, WJ+o), P(WI, WJ+o, WZ), hx('#5a3a22'))
        wheel_ij(WI, WJ, WZ, WR)
        ln(P(WI, WJ, WZ), top, hx('#3a2418'))
    return draw

def render(maker, w=1, seed=1, flat=False):
    """Draw one sprite. Returns (PIL image at SCALE, anchor x, anchor y): the anchor is
    where the top corner of the footprint, P(0, 0), sits in the image."""
    global img, d, smask, sd, OX, OY
    random.seed(seed)
    Wd, Ht = 40*w + 110, 26*w + 140
    OX, OY = Wd//2, 100
    img = Image.new('RGBA', (Wd, Ht), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    smask = Image.new('L', (Wd, Ht), 0); sd = ImageDraw.Draw(smask)
    fn = maker(0, 0) if not flat else maker()
    shade = Image.new('RGBA', (Wd, Ht), (40, 34, 52, 92))
    img = Image.composite(shade, img, smask); d = ImageDraw.Draw(img)
    fn()
    bb = img.getbbox()
    img = img.crop(bb)
    ax, ay = OX - bb[0], OY - bb[1]
    return img.resize((img.width*SCALE, img.height*SCALE), Image.NEAREST), ax*SCALE, ay*SCALE

import old_fixes as OF   # approved previous-style fixes (Warren 2026-12-15); patches the makers above

SPRITES = {}
def add(name, maker, w=1, seed=1, flat=False):
    im, ax, ay = render(maker, w, seed, flat)
    buf = io.BytesIO(); im.save(buf, 'PNG', optimize=True)
    SPRITES[name] = {'src': 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode(), 'ax': ax, 'ay': ay}

# ground
for k in range(3): add('grass%d' % k, lambda: diamond('#93a65a', (('#86994f', .14), ('#a3b56a', .06))), flat=True, seed=10+k)
for k in range(2): add('fertile%d' % k, lambda: diamond('#7c8a43', (('#6a5a34', .14), ('#8f7a4a', .05))), flat=True, seed=20+k)
# Roads: one picture per set of joined neighbours (bits: 1 back/y-1, 2 right/x+1, 4 front/y+1, 8 left/x-1).
# roadN = thin dirt track on transparent ground; paveN = pebbled paving with a kerb where NOT joined.
def bits(m): return tuple(bool(m & (1 << k)) for k in range(4))
for m in range(16):
    add('road%d' % m, lambda m=m: dirt_road(0, 0, bits(m)), flat=True, seed=30+m)
    add('pave%d' % m, lambda m=m: paved(0, 0, tuple(not b for b in bits(m))), flat=True, seed=130+m)
for kind in ('up', 'mid', 'dn'): add('bridge_' + kind, lambda kind=kind: bridge(kind), flat=True)
SPRITES['bridge_mid']['lift'] = BRIDGE_Z * ZS * SCALE   # how far walkers on the deck are lifted
for k in range(2): add('water%d' % k, water, flat=True, seed=40+k)
# trees (Warren 2026-12-15): broadleaf, fir, cypress, round tree
add('tree0', lambda i, j: OF.broadleaf(i+.5, j+.5, 1, 1), seed=50); add('tree1', lambda i, j: OF.fir(i+.5, j+.5, 1, 2), seed=51)
add('tree2', lambda i, j: cypress(i+.5, j+.5, 30), seed=52); add('tree3', lambda i, j: OF.roundtree(i+.5, j+.5, 1, 3), seed=53)
for k in range(2): add('ore%d' % k, ore_tile, flat=True, seed=90+k)
for k in range(3): add('rock%d' % k, lambda i, j, k=k: rock(i, j, k), seed=95+k)

# buildings
add('plot', plot)
add('tent', tent); add('hovel', hovel); add('house', house)
add('farm', farm, 3); add('market', market, 2); add('well', well)
add('prefecture', prefecture1); add('tradepost', tp_cart, 2)
add('quarry', quarry4, 2); add('mine', mine, 2); add('warehouse', warehouse3, 3)
add('senate', senate2, 3)
# Phase 2 round 3
add('wharf', wharf, 2); add('smithery', smithery, 2); add('villa', villa1)
add('fountain', fountain); add('fountain_lux', lambda i, j: fountain(i, j, True))
add('farm_tools', farm_tools, 3, seed=1)
for gd in GOOD_KINDS:
    for n in (1, 2, 3, 4): add('good_%s%d' % (gd, n), lambda i, j, gd=gd, n=n: good_stack(i, j, gd, n))
for f in range(4): add('boat%d' % f, lambda f=f: boat(f), flat=True)
for f in range(4): add('ship%d' % f, lambda f=f: boat(f, 'r', True), flat=True)
add('port', port, 3); add('port_ship', port_ship(), 3); add('harbour', harbour_site, flat=True); add('blockade', blockade)
for n in (1, 2, 3): add('rubble%d' % n, lambda i, j, n=n: rubble(i, j, n), n, seed=60+n)
FIRE = {'tent': (tent, 1), 'hovel': (hovel, 1), 'house': (house, 1), 'farm': (farm, 3), 'market': (market, 2),
        'well': (well, 1), 'prefecture': (prefecture1, 1), 'tradepost': (tp_cart, 2),
        'quarry': (quarry4, 2), 'mine': (mine, 2), 'warehouse': (warehouse3, 3),
        'wharf': (wharf, 2), 'smithery': (smithery, 2), 'farm_tools': (farm_tools, 3), 'port': (port, 3)}
for name, (mk, n) in FIRE.items():
    for f in range(2): add('%s_fire%d' % (name, f), with_fire(mk, n), n, seed=70+f)
for f in range(2): add('villa_fire%d' % f, lambda i, j: villa1(i, j, True), 1, seed=70+f)


# walls, raids and the army (new art 2026-12-10)
for m in range(16): add('wall%d' % m, lambda i, j, m=m: wall2(i, j, bits(m)), seed=300+m)
add('gate_x', lambda i, j: gate_tunnel(i, j, True)); add('gate_y', lambda i, j: gate_tunnel(i, j, False))
FORT_ART = {'barracks': (barracks2, 3), 'fort_jav': (lambda i, j: fort3(i, j, False), 3), 'fort_cav': (lambda i, j: fort3(i, j, True), 3), 'fort_sco': (fort_sco, 3)}
for name, (mk, n) in FORT_ART.items():
    add(name, mk, n, seed=5)
add('barracks_fire0', with_fire(barracks2, 3), 3, seed=70); add('barracks_fire1', with_fire(barracks2, 3), 3, seed=71)
add('rally', rally_flag, flat=True)
for f in range(4):
    # Units on the map's grid, 4 facings like the scorpion: name%d = e, name_w%d / _s%d / _n%d
    for fc in ('e', 'w', 's', 'n'):
        sfx = '' if fc == 'e' else '_' + fc
        add('raider%s%d' % (sfx, f), lambda i, j, f=f, fc=fc: soldier_grid(i+.5, j+.5, 'raider', fc, f))
        add('raiderhit%s%d' % (sfx, f), lambda i, j, f=f, fc=fc: soldier_grid(i+.5, j+.5, 'raider', fc, f, 'fight'))
        add('legion%s%d' % (sfx, f), lambda i, j, f=f, fc=fc: soldier_grid(i+.5, j+.5, 'jav', fc, f))
        add('legionthrow%s%d' % (sfx, f), lambda i, j, f=f, fc=fc: soldier_grid(i+.5, j+.5, 'jav', fc, f, 'throw'))
        add('carth%s%d' % (sfx, f), lambda i, j, f=f, fc=fc: soldier_grid(i+.5, j+.5, 'carth', fc, f))
        add('carthhit%s%d' % (sfx, f), lambda i, j, f=f, fc=fc: soldier_grid(i+.5, j+.5, 'carth', fc, f, 'fight'))
        add('rider%s%d' % (sfx, f), lambda i, j, f=f, fc=fc: rider_grid(i+.5, j+.5, fc, f))
        add('riderhit%s%d' % (sfx, f), lambda i, j, f=f, fc=fc: rider_grid(i+.5, j+.5, fc, f, True))
        add('elephant%s%d' % (sfx, f), lambda i, j, f=f, fc=fc: elephant_grid(i+.5, j+.5, fc, f))
        add('elephanthit%s%d' % (sfx, f), lambda i, j, f=f, fc=fc: elephant_grid(i+.5, j+.5, fc, f, True))
    # scorpion%d / scorpionhit%d = facing e (down-right); scorpion_w0, scorpion_s0, scorpion_n0 (+hit) the other ways
    add('scorpion%d' % f, lambda i, j, f=f: scorpion_grid(i+.5, j+.5, 'e', f))
    add('scorpionhit%d' % f, lambda i, j, f=f: scorpion_grid(i+.5, j+.5, 'e', f, True))
    for fc in ('w', 's', 'n'):
        add('scorpion_%s%d' % (fc, f), lambda i, j, f=f, fc=fc: scorpion_grid(i+.5, j+.5, fc, f))
        add('scorpionhit_%s%d' % (fc, f), lambda i, j, f=f, fc=fc: scorpion_grid(i+.5, j+.5, fc, f, True))
    add('legioncheer%d' % f, lambda i, j, f=f: cheer(i+.5, j+.5, f))
    add('roman%d' % f, lambda i, j, f=f: rescue_legionary(i+.5, j+.5, f))
    add('romanhit%d' % f, lambda i, j, f=f: rescue_legionary(i+.5, j+.5, f, True))

# walkers
# walkers: 4 animation frames each (prefect0 .. prefect3 and so on)
for f in range(4):
    add('prefect%d' % f, lambda i, j, f=f: person(i+.5, j+.5, '#c0392b', 'helmet', f))
    add('settler%d' % f, lambda i, j, f=f: person(i+.5, j+.5, '#8a6a4a', 'bundle', f))
    add('firefighter%d' % f, lambda i, j, f=f: person(i+.5, j+.5, '#c0392b', 'water', f))
    add('fighter%d' % f, lambda i, j, f=f: person(i+.5, j+.5, '#c0392b', 'sword', f))
    add('cheer%d' % f, lambda i, j, f=f: person(i+.5, j+.5, '#c0392b', 'cheer', f))
    add('bandit%d' % f, lambda i, j, f=f: person(i+.5, j+.5, '#17151b', 'thief', f))
    add('dance%d' % f, lambda i, j, f=f: person(i+.5, j+.5, '#c0392b', 'dance', f))
    for fc in ('u', 'd'):   # walking up the screen (away) and down (toward us)
        add('prefect%s%d' % (fc, f), lambda i, j, f=f, fc=fc: person_v(i+.5, j+.5, '#c0392b', 'helmet', f, fc))
        add('settler%s%d' % (fc, f), lambda i, j, f=f, fc=fc: person_v(i+.5, j+.5, '#8a6a4a', 'bundle', f, fc))
        add('firefighter%s%d' % (fc, f), lambda i, j, f=f, fc=fc: person_v(i+.5, j+.5, '#c0392b', 'water', f, fc))

# carts on the map's grid, 4 facings: cart%d = e, cart_w%d / _s%d / _n%d. Goods carts pulled by an ox,
# settlers' baggage and trade caravans by a horse (cavalry build).
for name, load, animal in (('cart', 'grain', 'ox'), ('stonecart', 'stone', 'ox'), ('ironcart', 'iron', 'ox'), ('fishcart', 'fish', 'ox'),
                           ('toolscart', 'tools', 'ox'), ('weaponscart', 'weapons', 'ox'), ('baggage', 'baggage', 'horse'), ('caravan', 'caravan', 'horse')):
    for f in range(4):
        for fc in ('e', 'w', 's', 'n'):
            add('%s%s%d' % (name, '' if fc == 'e' else '_' + fc, f), lambda i, j, f=f, fc=fc, load=load, animal=animal: OF.grid_cart(i+.5, j+.5, fc, f, animal == 'horse', load))

# birds (white gulls, wings up / level / down) and their small shadow
def bird(f):
    def draw():
        x, y = OX, OY
        wing = [-3, -1, 1][f]
        body = hx('#f4f1ea'); edge = hx('#8a8a90')
        d.line([(x-6, y+wing), (x-3, y-0), (x, y)], fill=body, width=2)
        d.line([(x+6, y+wing), (x+3, y-0), (x, y)], fill=body, width=2)
        d.point((x-6, y+wing), fill=edge); d.point((x+6, y+wing), fill=edge)
        d.rectangle([x-1, y-1, x+1, y+1], fill=body)
        d.point((x+1, y-1), fill=hx('#e0a020'))
    return draw
for f in range(3): add('bird%d' % f, lambda f=f: bird(f), flat=True)
def bird_shadow():
    def draw():
        x, y = OX, OY
        d.ellipse([x-5, y-1, x+5, y+1], fill=(30, 34, 30, 90))
    return draw
add('birdshadow', bird_shadow, flat=True)

# fish shoal: ripples and dark fish shapes under the surface (2 frames)
def shoal(f):
    def draw():
        random.seed(500 + f)
        c = P(.5, .5)
        for k in range(8):
            a = random.uniform(0, 6.28); r = random.uniform(2, 11)
            fx, fy = c[0] + math.cos(a) * r * 1.4 + (f * 2 - 1) * (1 if k % 2 else -1), c[1] + math.sin(a) * r * .6
            dx = 3 if (k + f) % 2 else -3
            d.ellipse([fx - 3, fy - 1, fx + 3, fy + 1], fill=(22, 50, 84, 220))
            d.line([(fx + dx, fy), (fx + dx + (2 if dx > 0 else -2), fy - 1)], fill=(22, 50, 84, 220))
            d.line([(fx + dx, fy), (fx + dx + (2 if dx > 0 else -2), fy + 1)], fill=(22, 50, 84, 220))
            if k % 3 == 0: d.point((fx - dx // 3, fy - 1), fill=(170, 200, 214, 230))   # a silver flash
        for k in range(3):
            rx, ry = c[0] + random.uniform(-8, 8), c[1] + random.uniform(-4, 4)
            r = 3 + ((k + f) % 3)
            d.arc([rx - r, ry - r * .45, rx + r, ry + r * .45], 200, 340, fill=(214, 236, 246, 210))
    return draw
for f in range(2): add('shoal%d' % f, lambda f=f: shoal(f), flat=True)

# V3 realistic art (Warren 2026-12-14), switched OFF 2026-12-15 at Warren's request (back to the pixel art). V3=1 turns it on.
if os.environ.get('V3', '0') == '1':
    import v3_sprites
    v3_sprites.apply(SPRITES, ms_globals=globals())

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'sprites.js')
os.makedirs(os.path.dirname(out), exist_ok=True)
with open(out, 'w') as f:
    f.write('// Made by tools/make_sprites.py - do not edit by hand.\n')
    f.write('// Each sprite: src (PNG image), ax/ay = where the top corner of its footprint sits.\n')
    f.write('window.SPRITE_TILE = { size: %d, angle: %d, squash: %s };\n' % (TT*SCALE, ANG, TK))
    f.write('window.SPRITES = ' + json.dumps(SPRITES, indent=0) + ';\n')
print('wrote', len(SPRITES), 'sprites,', os.path.getsize(out)//1024, 'KB')
