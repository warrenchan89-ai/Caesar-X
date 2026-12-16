"""V3 pictures the art review didn't cover: forts without their legion, walls by neighbour mask, gates,
port, farm with tools, rubble, building plot. Same helpers and look as real/bld5/bld6."""
import math, random
from PIL import Image, ImageDraw
import real, bld5, bld6
from real import P, R, hx, mul, mix, lerp, faces, shade_poly, line, poly
from bld5 import B, T, pyramid_roof, GOLD
from bld6 import ell, door, gable_front, gable, WATERC

def dd(): return real.d
STONE = real.STONE
TOPC = hx('#e6d8b4')


def ashlar(face, col):
    a, b, c, e = face
    H = abs(e[1]-a[1]); n = max(1, int(H // 5)); Lw = math.hypot(b[0]-a[0], b[1]-a[1])
    for k in range(1, n):
        t = k/n; line(lerp(a, e, t), lerp(b, c, t), mul(col, .76))
    for k in range(n):
        t0, t1 = k/n, (k+1)/n; m = max(1, int(Lw // 10)); off = .5/m if k % 2 else 0
        for s in range(m):
            u = s/m + off
            if 0 < u < 1: line(lerp(lerp(a, b, u), lerp(e, c, u), t0), lerp(lerp(a, b, u), lerp(e, c, u), t1), mul(col, .78))


def stone_box(i0, j0, w, d_, z0, z1, top=TOPC):
    L, Rt = B(i0, j0, w, d_, z0, z1, STONE, top=top)
    ashlar(L, STONE); ashlar(Rt, mul(STONE, .72))
    return L, Rt


def merlons(i0, j0, w, d_, z, along_i, h=4):
    n = max(2, int(round((w if along_i else d_)/.17)))
    for k in range(0, n, 2):
        if along_i: B(i0+k*w/n, j0, w/n, d_, z, z+h, STONE, top=mul(STONE, 1.1), edge=False)
        else: B(i0, j0+k*d_/n, w, d_/n, z, z+h, STONE, top=mul(STONE, 1.1), edge=False)


# ---------------------------------------------------------------- walls (one tile, joined to neighbours)
def wall(i, j, conn):
    """conn = (back y-1, right x+1, front y+1, left x-1). 0.5 tile thick, merlons on the outer/back edge."""
    back, right, front, left = conn
    T0, T1, Z = .25, .75, 16
    parts = []
    xrun = (i + (0 if left else T0), j+T0, (1 if right else T1) - (0 if left else T0), T1-T0) if (left or right or not (back or front)) else None
    if back or front:
        if xrun:
            if back: parts.append((i+T0, j, T1-T0, T0, False))
            parts.append(xrun + (True,))
            if front: parts.append((i+T0, j+T1, T1-T0, 1-T1, False))
        else:
            y0 = j if back else j+T0; y1 = j+1 if front else j+T1
            parts.append((i+T0, y0, T1-T0, y1-y0, False))
    else: parts.append(xrun + (True,))
    for (a, b, w_, d_, _) in parts: real.shadow_box(a, b, w_, d_, Z)
    def draw():
        for (a, b, w_, d_, al) in parts:
            stone_box(a, b, w_, d_, 0, Z)
            if al: merlons(a, b, w_, .1, Z, True)
            else: merlons(a, b, .1, d_, Z, False)
    return draw


def gate(i, j, road_along_i=False):
    """Gatehouse on a road: two towers and an arched tunnel with daylight at the far end."""
    sw = road_along_i
    def box(u0, v0, wu, wv): return (i+v0, j+u0, wv, wu) if sw else (i+u0, j+v0, wu, wv)
    def Q(u, v, z=0): return P(i+v, j+u, z) if sw else P(i+u, j+v, z)
    Z, TZ, T0, T1 = 18, 28, .2, .8
    a0, a1, hs, rz = .27, .73, 8, 7
    for (u0, wu, z) in ((0, .22, TZ), (.78, .22, TZ), (.22, .56, Z)):
        real.shadow_box(*box(u0, T0 if u0 == .22 else .15, wu, (T1-T0) if u0 == .22 else .7), z)
    def arch(v):
        return [Q(a0, v), Q(a1, v)] + [Q((a0+a1)/2 + (a1-a0)/2*math.cos(t), v, hs + rz*math.sin(t)) for t in [k*math.pi/12 for k in range(13)]]
    def tower(u0):
        stone_box(*box(u0, .15, .22, .7), 0, TZ)
        a, b, w_, d_ = box(u0, .15, .22, .7)
        merlons(a, b, w_, .08, TZ, True); merlons(a, b, .08, d_, TZ, False)
        merlons(a, b+d_-.08, w_, .08, TZ, True); merlons(a+w_-.08, b, .08, d_, TZ, False)
    def draw():
        shade_poly([Q(.3, -.05), Q(.7, -.05), Q(.7, 1.05), Q(.3, 1.05)], hx('#b49a6c'), 1.02, .95, noise=.1)
        tower(0)
        a, b, w_, d_ = box(.22, T0, .56, T1-T0)
        stone_box(a, b, w_, d_, 0, Z)
        if sw: merlons(a, b, .1, d_, Z, False)
        else: merlons(a, b, w_, .1, Z, True)
        before = real.img.copy()
        poly(arch(T1), hx('#2a221e'))
        poly(arch(T0), hx('#f0e6c8')); poly([Q(a0+.05, T0), Q(a1-.05, T0), Q(a1-.05, T0, 3), Q(a0+.05, T0, 3)], hx('#8a9a62'))
        shade_poly([Q(a0, T1), Q(a0, T0), Q(a0, T0, hs+rz), Q(a0, T1, hs+rz)], hx('#6a5c4a'), 1.0, .8)
        shade_poly([Q(a0, T1), Q(a1, T1), Q(a1, T0), Q(a0, T0)], hx('#8a7450'), 1.0, .9)
        m = Image.new('L', real.img.size, 0); ImageDraw.Draw(m).polygon([R(p) for p in arch(T1)], fill=255)
        real.img.paste(Image.composite(real.img.copy(), before, m)); real.d = ImageDraw.Draw(real.img)
        pts = arch(T1)[2:]; c = Q((a0+a1)/2, T1, hs)
        for s in range(len(pts)-1):
            line(lerp(c, pts[s], 1.15), lerp(c, pts[s+1], 1.15), hx('#f4e9c8'))
            if s % 2 == 0: line(lerp(c, pts[s], 1.04), lerp(c, pts[s], 1.26), hx('#8a7a5a'))
            line(pts[s], pts[s+1], hx('#1a1410'))
        tower(.78)
        for u0 in (0, .78):
            x, y = R(Q(u0+.11, .85, TZ-5)); dd().rectangle([x-3, y, x+3, y+10], fill=hx('#8e3528')); dd().rectangle([x+1, y, x+3, y+10], fill=hx('#6e2a20')); dd().point((x-1, y+4), fill=GOLD)
    return draw


# ---------------------------------------------------------------- forts (3 wide, fort + drill square in front)
def fort(i, j, kind='jav'):
    Z, TZ = 13, 20
    real.shadow_box(i+.05, j+.05, 2.9, 2.9, Z)
    for a, b in ((i, j), (i+2.55, j), (i, j+2.55), (i+2.55, j+2.55)): real.shadow_box(a, b, .45, .45, TZ)
    def tower(a, b):
        stone_box(a, b, .45, .45, 0, TZ, top=mul(STONE, 1.05))
        merlons(a, b+.35, .45, .1, TZ, True); merlons(a+.35, b, .1, .45, TZ, False)
    def emblem(x, y, s=1):
        if kind == 'jav':
            dd().line([(x-4*s, y+4*s), (x+4*s, y-4*s)], fill=GOLD); dd().line([(x+4*s, y+4*s), (x-4*s, y-4*s)], fill=GOLD)
        elif kind == 'cav':
            dd().arc([x-4*s, y-4*s, x+4*s, y+5*s], 180, 360, fill=GOLD, width=max(1, int(s)+1)); dd().line([(x-4*s, y), (x-4*s, y+4*s)], fill=GOLD); dd().line([(x+4*s, y), (x+4*s, y+4*s)], fill=GOLD)
        else:
            dd().line([(x-4*s, y+4*s), (x+4*s, y-4*s)], fill=GOLD); dd().polygon([(x+4*s, y-4*s), (x+1*s, y-3*s), (x+3*s, y-1*s)], fill=GOLD)
    def draw():
        shade_poly([P(i+.08, j+3.1), P(i+2.92, j+3.1), P(i+2.92, j+5.9), P(i+.08, j+5.9)], hx('#b49a6c'), 1.03, .95, noise=.1)
        for _ in range(160):
            p = P(i+.1+random.random()*2.8, j+3.1+random.random()*2.8); dd().point(R(p), fill=random.choice((hx('#9a8258'), hx('#c8b080'))))
        shade_poly([P(i, j), P(i+3, j), P(i+3, j+3), P(i, j+3)], hx('#a8946a'), 1.02, .96, noise=.08)
        tower(i, j); tower(i+2.55, j)
        stone_box(i+.45, j+.08, 2.1, .3, 0, Z); merlons(i+.45, j+.08, 2.1, .1, Z, True)
        stone_box(i+.08, j+.45, .3, 2.1, 0, Z); merlons(i+.08, j+.45, .1, 2.1, Z, False)
        B(i+.55, j+.45, 1.9, .75, 0, 12, real.PLASTER)
        a0, b0, ww, d_, z, r = i+.5, j+.4, 2.0, .85, 12, 7
        jm = b0+d_/2
        T([P(a0, b0, z), P(a0+ww, b0, z), P(a0+ww, jm, z+r), P(a0, jm, z+r)], real.TERRA, 1.05)
        T([P(a0, b0+d_, z), P(a0+ww, b0+d_, z), P(a0+ww, jm, z+r), P(a0, jm, z+r)], real.TERRA, .9)
        shade_poly([P(a0+ww, b0, z), P(a0+ww, b0+d_, z), P(a0+ww, jm, z+r)], mul(real.PLASTER, .72), 1.0, .9)
        B(i+.55, j+1.45, .95, .95, 0, 11, real.PLASTER)
        pyramid_roof(i+.5, j+1.4, 1.05, 11, 7, real.TERRA)
        stone_box(i+2.62, j+.45, .3, 2.1, 0, Z); merlons(i+2.82, j+.45, .1, 2.1, Z, False)
        stone_box(i+.45, j+2.62, 2.1, .3, 0, Z)
        poly([P(i+1.3, j+2.92, 0), P(i+1.7, j+2.92, 0), P(i+1.7, j+2.92, 8)] + [P(i+1.5+.2*math.cos(t), j+2.92, 8+2.5*math.sin(t)) for t in [k*math.pi/8 for k in range(9)]] + [P(i+1.3, j+2.92, 8)], hx('#2a221c'))
        merlons(i+.45, j+2.82, 2.1, .1, Z, True)
        x, y = R(P(i+.85, j+2.92, 7))
        dd().rectangle([x-6, y-7, x+6, y+7], fill=hx('#8e3528')); dd().rectangle([x+2, y-7, x+6, y+7], fill=hx('#6e2a20')); emblem(x, y)
        tower(i, j+2.55); tower(i+2.55, j+2.55)
        x, y = R(P(i+2.75, j+3.3))
        dd().line([(x, y), (x, y-74)], fill=hx('#4a3424'), width=2)
        dd().polygon([(x-7, y-74), (x, y-70), (x+7, y-74), (x+3, y-79), (x-3, y-79)], fill=GOLD)
        dd().rectangle([x-9, y-68, x+9, y-44], fill=hx('#8e3528')); dd().rectangle([x+3, y-68, x+9, y-44], fill=hx('#6e2a20'))
        emblem(x, y-56, 1.4)
    return draw


# ---------------------------------------------------------------- farm with a set of tools
def farm_tools(i, j):
    inner = bld6.farm(i, j)
    def draw():
        inner()
        # plough leaning on the hut, a rack of hoes and a bronze tools badge over the roof
        x, y = R(P(i+1.1, j+.95))
        dd().line([(x, y), (x+10, y-6)], fill=hx('#6a4a2e'), width=2); dd().polygon([(x-3, y-1), (x+2, y-2), (x, y+2)], fill=hx('#8a9094'))
        x, y = R(P(i+.2, j+1.05))
        dd().line([(x, y-10), (x+12, y-6)], fill=real.DWOOD)
        for k in range(4):
            dd().line([(x+2+k*3, y-9+k), (x+1+k*3, y+1+k)], fill=hx('#8a6a44')); dd().line([(x+k*3, y+1+k), (x+3+k*3, y+1+k)], fill=hx('#9aa2a8'))
        x, y = R(P(i+.55, j+.55, 26))
        ell(x, y, 7, 7, hx('#6a4a2e')); ell(x, y, 6, 6, hx('#2f5f9a')); dd().line([(x-3, y+3), (x+3, y-3)], fill=GOLD, width=2)
        dd().line([(x+2, y-4), (x+4, y-2)], fill=hx('#d0d6da'), width=2)
    return draw


# ---------------------------------------------------------------- rubble and an empty plot
def rubble(i, j, n=1):
    def draw():
        shade_poly([P(i+.05, j+.05), P(i+n-.05, j+.05), P(i+n-.05, j+n-.05), P(i+.05, j+n-.05)], hx('#5e5048'), 1.05, .9, noise=.14)
        rnd = random.Random(n)
        for _ in range(int(60*n*n)):     # broken stone and brick, charred beams
            a, b = i+rnd.uniform(.1, n-.1), j+rnd.uniform(.1, n-.1)
            x, y = R(P(a, b))
            k = rnd.random()
            if k < .55:
                c = rnd.choice((hx('#b8aa90'), hx('#9a8a74'), hx('#b8aa90'), hx('#8a5a44'), hx('#7a6a5c'), hx('#a89a84')))
                w_ = rnd.randint(2, 5); h_ = rnd.randint(1, 3)
                dd().polygon([(x-w_, y), (x-w_+1, y-h_), (x+w_-1, y-h_-1), (x+w_, y)], fill=c); dd().line([(x-w_+1, y-h_), (x+w_-1, y-h_-1)], fill=mul(c, 1.2))
            elif k < .75:
                L = rnd.randint(6, 12); dx = rnd.choice((-1, 1))
                dd().line([(x, y), (x+L*dx, y-L*.4)], fill=hx('#1e1814'), width=2); dd().point((x+L*dx//2, y-L//5), fill=hx('#6a3a20'))
            else:
                dd().point((x, y), fill=hx('#2a2420'))
    return draw


def plot(i, j):
    def draw():
        shade_poly([P(i+.15, j+.15), P(i+.85, j+.15), P(i+.85, j+.85), P(i+.15, j+.85)], hx('#a8865c'), 1.04, .94, noise=.12)
        for (a, b) in ((.15, .15), (.85, .15), (.85, .85), (.15, .85)):
            x, y = R(P(i+a, j+b)); dd().line([(x, y), (x, y-6)], fill=real.WOOD, width=2)
        for (p, q) in (((.15, .15), (.85, .15)), ((.85, .15), (.85, .85)), ((.85, .85), (.15, .85)), ((.15, .85), (.15, .15))):
            line(P(i+p[0], j+p[1], 4.5), P(i+q[0], j+q[1], 4.5), hx('#d8c8a0'))
        x, y = R(P(i+.5, j+.62))
        dd().line([(x, y), (x, y-14)], fill=real.DWOOD, width=2); dd().rectangle([x-7, y-20, x+7, y-13], fill=hx('#c8a870')); dd().line([(x-5, y-17), (x+5, y-17)], fill=hx('#6a4a2e'))
    return draw


# ---------------------------------------------------------------- port (3x3): stone quay on the water, arcade storehouse, crane
def port(i, j, ship=False):
    real.shadow_box(i+.25, j+.2, 2.1, .8, 22)
    def draw():
        shade_poly([P(i-.2, j+1.9), P(i+3.2, j+1.9), P(i+3.2, j+3.3), P(i-.2, j+3.3)], WATERC, 1.05, .82, noise=.03)
        for _ in range(40):
            x, y = R(P(i-.1+random.random()*3.2, j+2.1+random.random()*1.1)); dd().line([(x, y), (x+random.randint(3, 8), y)], fill=hx('#9cc4dc'))
        L, Rt = B(i, j, 3, 2.1, 0, 4, STONE, top=hx('#d8ceb4'))
        ashlar(L, STONE)
        for k in range(1, 6): line(P(i+k*.5, j), P(i+k*.5, j+2.1, 4), mul(hx('#d8ceb4'), .88))
        for k in range(1, 4): line(P(i, j+k*.5, 4), P(i+3, j+k*.5, 4), mul(hx('#d8ceb4'), .88))
        for a in (.4, 1.4, 2.4):   # bollards
            x, y = R(P(i+a, j+1.95, 4)); dd().rectangle([x-1, y-4, x+2, y], fill=hx('#4a3a2e'))
        L, Rt = B(i+.25, j+.2, 2.1, .8, 4, 18, real.PLASTER)
        for k in range(4):
            a0 = i+.38+k*.5
            poly([P(a0, j+1.0, 4), P(a0+.28, j+1.0, 4), P(a0+.28, j+1.0, 11)] + [P(a0+.14+.14*math.cos(t), j+1.0, 11+3*math.sin(t)) for t in [s*math.pi/8 for s in range(9)]] + [P(a0, j+1.0, 11)], hx('#2e241e'))
        real.darken_band(L, 4, .75)
        gable(i+.2, j+.15, 2.2, .9, 18, 8, real.TERRA, real.PLASTER)
        for k in range(4):   # amphorae and crates on the quay
            x, y = R(P(i+.5+k*.25, j+1.5, 4)); ell(x, y-4, 2, 4, hx('#b06a44')); dd().rectangle([x-1, y-10, x+1, y-8], fill=hx('#9a5a38'))
        B(i+1.7, j+1.35, .3, .3, 4, 8, real.WOOD); B(i+2.0, j+1.45, .25, .25, 4, 7, mul(real.WOOD, 1.1))
        # timber crane at the quay edge
        base = P(i+2.6, j+1.6, 4); top = P(i+2.6, j+1.6, 34); x0, y0 = R(base); x1, y1 = R(top)
        dd().line([(x0-5, y0), (x1, y1)], fill=real.WOOD, width=2); dd().line([(x0+5, y0+1), (x1, y1)], fill=real.DWOOD, width=2)
        tip = R(P(i+2.9, j+2.6, 30)); dd().line([(x1, y1), tip], fill=real.WOOD, width=2)
        dd().line([tip, (tip[0], tip[1]+20)], fill=hx('#3a2a1e')); dd().rectangle([tip[0]-3, tip[1]+20, tip[0]+3, tip[1]+25], fill=hx('#8a6a44'))
        if ship:
            ship_side(i+1.3, j+2.7)
    return draw


def ship_side(ci, cj):
    """Merchant ship moored along the quay: dark hull, curved square sail with Roman red bands."""
    x, y = R(P(ci, cj))
    hull = [(x-50, y-22), (x+50, y-24), (x+40, y-2), (x-36, y)]
    shade_poly(hull, hx('#5a3e2a'), 1.15, .7, noise=.05)
    dd().line([(x-50, y-22), (x+50, y-24)], fill=hx('#8a6a44'), width=2)
    for k in range(-30, 34, 8): dd().line([(x+k, y-14), (x+k-2, y-5)], fill=hx('#3e2a1c'))
    dd().polygon([(x+50, y-24), (x+60, y-36), (x+54, y-20)], fill=hx('#5a3e2a'))
    dd().line([(x, y-23), (x, y-96)], fill=hx('#4a3424'), width=2)
    dd().line([(x-28, y-88), (x+28, y-90)], fill=hx('#4a3424'), width=2)
    sail = [(x-27, y-87), (x+27, y-89), (x+31, y-44), (x-23, y-42)]
    shade_poly(sail, hx('#e8dcc0'), 1.05, .86)
    for t in (.3, .62): dd().line([lerp(sail[0], sail[3], t), lerp(sail[1], sail[2], t)], fill=hx('#9a3428'), width=3)
    for k in range(8):
        dd().line([(x-28+k*8, y-12), (x-31+k*8, y+3)], fill=hx('#6a4a2e'))   # oars


# ---------------------------------------------------------------- small additions to the reviewed drafts
def tent(i, j):
    inner = bld6.tent(i, j)
    def draw():
        inner()
        x, y = R(P(i+.5, j+.2, 11))
        dd().line([(x, y), (x, y-12)], fill=hx('#3e2a1c'))
        dd().polygon([(x+1, y-12), (x+8, y-11), (x+7, y-9), (x+8, y-7), (x+1, y-7)], fill=hx('#a8352a'))
    return draw


def fountain_lux(i, j):
    """Luxury fountain (inside the Senate's aura): marble plaza with a mosaic border and a gilded finial."""
    inner = bld6.fountain(i, j, True)
    def draw():
        inner()
        for k in range(12):
            t = k/12
            for (a, b) in ((lerp((.06, .06), (.94, .06), t)), (lerp((.94, .06), (.94, .94), t)), (lerp((.94, .94), (.06, .94), t)), (lerp((.06, .94), (.06, .06), t))):
                x, y = R(P(i+a, j+b)); dd().point((x, y), fill=hx('#9a3428') if k % 2 else hx('#2f5f9a'))
        x, y = R(P(i+.5, j+.5)); y -= 9 + 26
        dd().line([(x, y+4), (x, y-2)], fill=hx('#a8823f')); ell(x, y-4, 2.5, 2.5, hx('#e0b84a')); dd().point((x-1, y-5), fill=hx('#fff0b0'))
    return draw


def mine(i, j):
    """Iron mine: ore mound and tunnel (V3 draft) plus a timber headframe and a tiled tool shed."""
    inner = bld6.mine(i, j)
    real.shadow_box(i+1.3, j+.15, .55, .55, 14)
    def draw():
        inner()
        B(i+1.32, j+.18, .5, .5, 0, 8, real.PLASTER)
        gable_front(i+1.28, j+.14, .58, .58, 8, 6, real.TERRA, real.PLASTER)
        # headframe over the tunnel: two legs and a pulley wheel
        x0, y0 = R(P(i+.62, j+1.25)); x1, y1 = R(P(i+1.1, j+1.25)); top = R(P(i+.86, j+1.25, 34))
        dd().line([(x0, y0), top], fill=real.WOOD, width=2); dd().line([(x1, y1), top], fill=real.DWOOD, width=2)
        dd().ellipse([top[0]-5, top[1]-5, top[0]+5, top[1]+5], outline=real.DWOOD, width=2); dd().point(top, fill=hx('#2a1a12'))
        dd().line([(top[0]+5, top[1]), (top[0]+5, top[1]+30)], fill=hx('#3a2a1e'))
    return draw


# ---------------------------------------------------------------- roads (flat, one tile, by neighbour mask)
def _tile_pixels(fn, pad=.02):
    """Call fn(x, y, u, v) for every pixel whose tile-space point (u, v) is inside the tile (plus pad)."""
    q = [P(0, 0), P(1, 0), P(1, 1), P(0, 1)]
    x0, x1 = int(min(p[0] for p in q))-2, int(max(p[0] for p in q))+3
    y0, y1 = int(min(p[1] for p in q))-2, int(max(p[1] for p in q))+3
    for y in range(y0, y1):
        for x in range(x0, x1):
            a, b = (x+.5-real.OX)/real.TT, (y+.5-real.OY)/(real.TT*real.TK)
            u, v = a*real.TC + b*real.TS, -a*real.TS + b*real.TC
            if -pad <= u <= 1+pad and -pad <= v <= 1+pad: fn(x, y, u, v)


def dirt_road(conn):
    """Rutted dirt track: packed earth about 0.6 tile wide with two wheel ruts, edges feathered into the grass."""
    def draw():
        h, feather = .31, .08
        ends = [(.5, -.25), (1.25, .5), (.5, 1.25), (-.25, .5)]
        segs = [e for on, e in zip(conn, ends) if on] or [(.5, .5)]
        rnd = random.Random(sum(1 << k for k, c in enumerate(conn) if c))
        px = real.img.load()
        def fn(x, y, u, v):
            best = 9
            for ex, ey in segs:
                dx, dy = ex-.5, ey-.5; L = dx*dx + dy*dy
                t = 0 if L == 0 else max(0, min(1, ((u-.5)*dx + (v-.5)*dy)/L))
                best = min(best, math.hypot(.5 + dx*t - u, .5 + dy*t - v))
            wob = .02*math.sin(u*17 + v*11)
            r = best + wob
            if r > h: return
            a = 1.0 if r < h - feather else (h - r)/feather
            k = 1 + .08*(rnd.random()*2-1)
            if abs(r - .12) < .022: k *= .8            # wheel ruts
            elif r < .05: k *= 1.04                     # hump between them
            c = (int(170*k), int(140*k), int(100*k))
            if rnd.random() < .015: c = rnd.choice(((150, 140, 120), (210, 200, 176), (120, 110, 96)))
            al = int(255*min(1, a)**.8)
            if al > 0: px[x, y] = c + (al,)
        _tile_pixels(fn)
    return draw


def paved(edge):
    """Main road: stone setts in staggered courses, a pale kerb along the open sides."""
    def draw():
        rnd = random.Random(sum(1 << k for k, c in enumerate(edge) if c) + 50)
        px = real.img.load()
        def fn(x, y, u, v):
            uu, vv = min(max(u, 0), .9999), min(max(v, 0), .9999)
            row = math.floor(vv*6)
            setts = (((uu*6 + row*.5) % 1) < .12) or ((vv*6) % 1 < .12)
            k = 1 + .07*(rnd.random()*2-1) + .05*math.sin(math.floor(uu*6 + row*.5)*7.3 + row*3.1)
            c = [168*k, 160*k, 140*k]
            if setts: c = [v_*.76 for v_ in c]
            for on, dist in zip(edge, (vv, 1-uu, 1-vv, uu)):
                if on and dist < .08: c = [200*k, 192*k, 172*k] if dist > .015 else [120, 114, 100]
            px[x, y] = tuple(int(min(255, v_)) for v_ in c) + (255,)
        _tile_pixels(fn)
    return draw


# ---------------------------------------------------------------- trees
def tree(i, j, kind='olive', seed=1):
    x, y = R(P(i+.5, j+.5))
    ImageDraw.Draw(real.SH).ellipse([x-4, y-6, x+(30 if kind == 'olive' else 22), y+6], fill=255)
    def draw():
        rnd = random.Random(seed); d = real.d
        if kind == 'olive':
            d.line([(x, y), (x, y-16)], fill=hx('#5a4028'), width=3); d.line([(x+1, y), (x+1, y-16)], fill=hx('#3a2a1a'))
            base = hx('#5d7a3e') if seed % 2 else hx('#6a7e48')
            blobs = [(rnd.randint(-10, 10), 22 + rnd.randint(-6, 10), rnd.randint(7, 11)) for _ in range(9)]
            for (dx, dy, r) in blobs:
                cx, cy = x+dx, y-dy
                for rr in range(r, 0, -1):
                    t = rr/r
                    d.ellipse([cx-rr-(1-t)*2, cy-rr*.85-(1-t)*2, cx+rr-(1-t)*2, cy+rr*.85-(1-t)*2], fill=mul(base, .7 + .5*(1-t)))
            for k in range(40): d.point((x + rnd.randint(-16, 16), y - 12 - rnd.randint(0, 30)), fill=mul(base, rnd.choice((.6, 1.25))))
        elif kind == 'cypress':
            d.line([(x, y), (x, y-6)], fill=hx('#4a3424'), width=2)
            base = hx('#3e5e34')
            for k in range(46):
                t = k/46; w = 7*math.sin(min(1, t*1.25)*math.pi)**.8 + 1
                yy = y-4-k
                for xx in range(int(-w), int(w)+1):
                    s_ = .75 + .45*(1 - (xx + w)/(2*w+1)) + rnd.uniform(-.08, .08)
                    d.point((x+xx, yy), fill=mul(base, s_))
        else:   # pine: stacked dark-green tiers on a straight trunk
            d.line([(x, y), (x, y-40)], fill=hx('#5a3e28'), width=2)
            base = hx('#40603a')
            for k, (yy, w) in enumerate(((14, 15), (22, 12), (30, 9), (37, 6), (43, 3))):
                pts = [(x-w, y-yy+3), (x, y-yy-9), (x+w, y-yy+3)]
                d.polygon(pts, fill=mul(base, .8)); d.polygon([(x-w, y-yy+3), (x, y-yy-9), (x+1, y-yy+3)], fill=mul(base, 1.12))
                for _ in range(12): d.point((x + rnd.randint(-w+1, w-1), y - yy + rnd.randint(-5, 2)), fill=mul(base, rnd.choice((.65, 1.3))))
    return draw


# ---------------------------------------------------------------- boulders on rock land
def rock(i, j, k=0):
    rnd = random.Random(95 + k)
    stones = sorted([(rnd.uniform(.25, .75), rnd.uniform(.25, .75), rnd.randint(13, 22), rnd.randint(16, 30)) for _ in range(2 + k % 2)], key=lambda s: s[0]*real.TS + s[1]*real.TC)
    for (a, b, rx, h) in stones:
        x, y = R(P(i+a, j+b)); ImageDraw.Draw(real.SH).polygon([(x-rx, y), (x-rx//2+h, y-h//3), (x+rx+h, y+2), (x+rx, y+4)], fill=255)
    def draw():
        base = hx('#a89e8c')
        shade_poly([P(i+.05, j+.05), P(i+.95, j+.05), P(i+.95, j+.95), P(i+.05, j+.95)], hx('#8a8a64'), 1.03, .95, noise=.12)
        for _ in range(40):
            x, y = R(P(i+rnd.uniform(.08, .92), j+rnd.uniform(.08, .92))); dd().point((x, y), fill=rnd.choice((hx('#b4aa96'), hx('#787062'), hx('#6a7a48'))))
        for (a, b, rx, h) in stones:
            x, y = R(P(i+a, j+b))
            j1 = [rnd.uniform(.8, 1.1) for _ in range(6)]
            pts = [(x-rx, y), (x-rx*.85, y-h*.6*j1[0]), (x-rx*.35, y-h*j1[1]), (x+rx*.3, y-h*.95*j1[2]), (x+rx*.9, y-h*.5*j1[3]), (x+rx, y), (x+rx*.4, y+3), (x-rx*.5, y+3)]
            shade_poly(pts, base, 1.22, .78, noise=.09)
            dd().polygon([(x+rx*.05, y-h*.95), (x+rx*.3, y-h*.95*j1[2]), (x+rx*.9, y-h*.5*j1[3]), (x+rx, y), (x+rx*.4, y+3), (x+rx*.05, y+3)], fill=mul(base, .7))
            dd().line([(x-rx*.85, y-h*.6*j1[0]), (x-rx*.35, y-h*j1[1]), (x+rx*.3, y-h*.95*j1[2])], fill=mul(base, 1.3))
            for _ in range(int(rx*.8)):
                dd().point((x + rnd.randint(-rx+2, rx-2), y - rnd.randint(1, max(2, h-2))), fill=rnd.choice((mul(base, .6), hx('#7a8a5a'), mul(base, 1.25))))
            dd().line([(x-rx*.3, y-h*.5), (x-rx*.1, y-h*.2)], fill=mul(base, .6))
    return draw
