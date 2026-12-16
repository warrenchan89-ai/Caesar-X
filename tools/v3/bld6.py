"""V3 reworks (farm, warehouse, fountain) and the rest of the buildings and units, for review."""
import math, random
import numpy as np
from PIL import Image, ImageDraw
import real
from real import P, R, hx, mul, mix, lerp, faces, shade_poly, line, poly
from bld5 import B, T, pyramid_roof, flag, bucket, brick_courses, band, GOLD, WATER

def dd(): return real.d
MUD = hx('#8f6a48'); THATCH = hx('#b8944e'); LEATHER = hx('#6e5038'); PURPLE = hx('#6a4a7a'); ORE = hx('#6a5a52')
WATERC = hx('#4f7f9c')

def gable(i0, j0, w, d_, z, r, col, wall, light=1.0):
    jm = j0 + d_/2
    T([P(i0, j0, z), P(i0+w, j0, z), P(i0+w, jm, z+r), P(i0, jm, z+r)], col, 1.05*light)
    T([P(i0, j0+d_, z), P(i0+w, j0+d_, z), P(i0+w, jm, z+r), P(i0, jm, z+r)], col, .9*light)
    shade_poly([P(i0+w, j0, z), P(i0+w, j0+d_, z), P(i0+w, jm, z+r)], mul(wall, .72), 1.0, .9)

def gable_front(i0, j0, w, d_, z, r, col, wall):
    im = i0 + w/2
    T([P(i0, j0+d_, z), P(i0, j0, z), P(im, j0, z+r), P(im, j0+d_, z+r)], col, 1.05)
    T([P(i0+w, j0, z), P(i0+w, j0+d_, z), P(im, j0+d_, z+r), P(im, j0, z+r)], col, .82)
    shade_poly([P(i0, j0+d_, z), P(i0+w, j0+d_, z), P(im, j0+d_, z+r)], wall, 1.04, .92)

def thatch(q, base, light=1.0):
    a, b, c, e = q
    shade_poly(q, mul(base, light), 1.1, .82, noise=.1)
    for _ in range(int(abs(b[0]-a[0])*abs(e[1]-a[1])*.25)):
        u, v = random.random(), random.random()
        p = lerp(lerp(a, b, u), lerp(e, c, u), v)
        dd().line([R(p), R((p[0]+random.uniform(-.6, .6), p[1]+random.randint(2, 4)))], fill=mul(base, light*random.choice((.7, .85, 1.2))))
    for k in range(int(abs(b[0]-a[0])//2)):     # ragged eave
        p = lerp(a, b, k/max(1, abs(b[0]-a[0])//2))
        dd().line([R(p), R((p[0], p[1]+random.randint(1, 3)))], fill=mul(base, .7))

def door(i0, i1, j1, h, wood=True):
    poly([P(i0, j1, 0), P(i1, j1, 0), P(i1, j1, h), P(i0, j1, h)], hx('#2e241e'))
    if wood: poly([P(i0+.02, j1, 0), P(i1-.02, j1, 0), P(i1-.02, j1, h-.6), P(i0+.02, j1, h-.6)], mul(real.WOOD, .85))

def ell(cx, cy, rx, ry, col):
    dd().ellipse([cx-rx, cy-ry, cx+rx, cy+ry], fill=col)

# ================================================================ reworks
def farm(i, j, n=3):
    """Hut back at the back-left corner; vivid golden wheat like the current farm, with V3 depth."""
    real.shadow_box(i+.15, j+.15, .8, .8, 17)
    def draw():
        shade_poly([P(i+.04, j+.04), P(i+n-.04, j+.04), P(i+n-.04, j+n-.04), P(i+.04, j+n-.04)], hx('#7a5634'), 1.04, .94, noise=.09)
        pts = []
        for a in range(int(n*26)):
            for b in range(int(n*26)):
                ii, jj = i+.07+a*.0375+random.uniform(-.012, .012), j+.07+b*.0375+random.uniform(-.012, .012)
                if ii < i+1.12 and jj < j+1.12: continue
                if ii > i+n-.06 or jj > j+n-.06: continue
                pts.append((ii*real.TS+jj*real.TC, ii, jj))
        pts.sort()
        gust = lambda ii, jj: math.sin(ii*3.1 + jj*1.7)
        for _, ii, jj in pts:
            p = P(ii, jj); x, y = R(p)
            h = random.choice((3, 4, 4, 5, 5, 6, 7)) + int(1.2*gust(ii, jj))
            lean = 1 if gust(ii, jj) > .4 else 0
            stalk = random.choice((hx('#c9962c'), hx('#b8862a'), hx('#d8a838')))
            dd().line([(x, y), (x+lean, y-h+2)], fill=stalk)
            head = random.choice((hx('#f3d35a'), hx('#ffe27a'), hx('#e9c24a'), hx('#f8dc68')))
            dd().line([(x+lean, y-h), (x+lean, y-h+2)], fill=head)
            if random.random() < .35: dd().point((x+lean+1, y-h+1), fill=mul(head, .82))   # shade side of the ear
        # farmhouse in its old spot (back-left), V3 plaster and tiles
        L, Rt = B(i+.15, j+.15, .8, .8, 0, 9, real.PLASTER)
        door(i+.36, i+.58, j+.95, 6.5)
        real.darken_band(L, 3, .78); real.darken_band(Rt, 3, .8)
        gable_front(i+.1, j+.1, .9, .9, 9, 7, real.TERRA, real.PLASTER)
        # haystack + amphora beside it
        x, y = R(P(i+1.35, j+.4))
        for k in range(10):
            rr = 8 - k*.7; ell(x, y-k*1.2-2, rr, rr*.6, mix(hx('#f0c850'), hx('#c09a38'), k/12))
        ell(x-3, y-3, 3, 2, hx('#fbe08a'))
        x, y = R(P(i+1.05, j+.85)); ell(x, y-4, 2, 4, hx('#b06a44')); dd().rectangle([x-1, y-10, x+1, y-8], fill=hx('#9a5a38'))
    return draw

def plank_face(q, base, n, along_u=True):
    a, b, c, e = q
    shade_poly(q, base, 1.06, .9, noise=.06)
    for k in range(1, n):
        t = k/n
        p0, p1 = (lerp(a, b, t), lerp(e, c, t)) if along_u else (lerp(a, e, t), lerp(b, c, t))
        line(p0, p1, mul(base, .62))
        q0, q1 = (lerp(a, b, t+.3/n), lerp(e, c, t+.3/n)) if along_u else (lerp(a, e, t+.3/n), lerp(b, c, t+.3/n))
        line(q0, q1, mul(base, 1.14))

def warehouse(i, j):
    """Same layout as the current: open timber deck in bays, low beams, stone gatehouse back-left, blue sign.
    V3 wood: grain, knots, uneven sun-bleached and darker planks, nail heads, worn edges."""
    real.shadow_box(i+.05, j+.05, .9, .9, 24)
    def draw():
        # raised deck sides
        L, Rt = faces(i+.02, j+.02, 2.96, 2.96, 0, 3)
        plank_face(L, hx('#5e3e24'), 3, along_u=False); plank_face(Rt, hx('#4a301c'), 3, along_u=False)
        # deck planks, each with its own tone and grain
        N = 30
        for k in range(N):
            a0, a1 = i+.02+k*2.96/N, i+.02+(k+1)*2.96/N
            q = [P(a0, j+.02, 3), P(a1, j+.02, 3), P(a1, j+2.98, 3), P(a0, j+2.98, 3)]
            tone = mul(hx('#8a5e3a'), random.choice((.86, .94, 1.0, 1.08, 1.16)))
            shade_poly(q, tone, 1.04, .94, noise=.08)
            for g in range(3):     # grain streaks
                u = random.uniform(.2, .8); v0 = random.uniform(0, .6)
                line(lerp(lerp(q[0], q[1], u), lerp(q[3], q[2], u), v0), lerp(lerp(q[0], q[1], u), lerp(q[3], q[2], u), v0+random.uniform(.1, .35)), mul(tone, .8))
            if random.random() < .5:
                p = lerp(lerp(q[0], q[1], .5), lerp(q[3], q[2], .5), random.random()); ell(p[0], p[1], 1.2, .8, mul(tone, .6))
            line(q[0], q[3], mul(tone, .55))
            for v in (.02, .34, .67, .98):    # nails over the joists
                p = lerp(lerp(q[0], q[1], .5), lerp(q[3], q[2], .5), v); dd().point(R(p), fill=hx('#3a3a3a'))
        # bay beams (raised timbers) with lit tops
        for k in (1, 2):
            for (s, e) in (((i+k, j+.02), (i+k, j+2.98)), ((i+.02, j+k), (i+2.98, j+k))):
                if s[0] == e[0]:
                    B(s[0]-.035, j+.02, .07, 2.96, 3, 5, hx('#6a4428'), top=hx('#a87a4e'), edge=False)
                else:
                    B(i+.02, s[1]-.035, 2.96, .07, 3, 5, hx('#6a4428'), top=hx('#a87a4e'), edge=False)
        B(i+.02, j+2.9, 2.96, .08, 3, 5, hx('#6a4428'), top=hx('#a87a4e'), edge=False)
        B(i+2.9, j+.02, .08, 2.96, 3, 5, hx('#6a4428'), top=hx('#a87a4e'), edge=False)
        # stone gatehouse
        L2, R2 = B(i+.12, j+.12, .76, .76, 3, 15, real.STONE)
        door(i+.3, i+.7, j+.88, 0, False)
        for face, (u0, u1) in ((L2, (.25, .75)),):
            pass
        poly([P(i+.32, j+.88, 3), P(i+.68, j+.88, 3), P(i+.68, j+.88, 11)] + [P(i+.5+.18*math.cos(t), j+.88, 11+2*math.sin(t)) for t in [k*math.pi/8 for k in range(9)]] + [P(i+.32, j+.88, 11)], hx('#2a221c'))
        poly([P(i+.88, j+.32, 3), P(i+.88, j+.68, 3), P(i+.88, j+.68, 11), P(i+.88, j+.32, 11)], hx('#241c18'))
        real.darken_band(L2, 3, .75); real.darken_band(R2, 3, .78)
        pyramid_roof(i+.05, j+.05, .9, 15, 9, real.TERRA)
        # blue sign post
        x, y = R(P(i+2.9, j+2.9))
        dd().line([(x, y), (x, y-28)], fill=hx('#5a4a3a'), width=2)
        dd().rectangle([x-10, y-34, x+10, y-25], fill=hx('#2f5a96')); dd().rectangle([x+3, y-34, x+10, y-25], fill=hx('#244a7c'))
        dd().line([(x-10, y-34), (x+10, y-34)], fill=hx('#6a8ec4'))
    return draw

def fountain(i, j, luxury=False):
    """Water surface drawn as a flat ellipse (about 2:1) so it lies on the ground in perspective."""
    real.shadow_box(i+.15, j+.15, .7, .7, 12)
    def draw():
        shade_poly([P(i+.03, j+.03), P(i+.97, j+.03), P(i+.97, j+.97), P(i+.03, j+.97)], hx('#d8d0bc'), 1.02, .95, noise=.05)
        for k in (1, 2): line(P(i+.03+k*.31, j+.03), P(i+.03+k*.31, j+.97), hx('#c6bda6')); line(P(i+.03, j+.03+k*.31), P(i+.97, j+.03+k*.31), hx('#c6bda6'))
        x, y = R(P(i+.5, j+.5))
        RX, RY, H = 23, 11, 9
        # basin wall: front half of an elliptic cylinder, shaded left to right
        for k in range(-RX, RX+1):
            yy = RY*math.sqrt(max(0, 1-(k/RX)**2))
            t = (k+RX)/(2*RX)
            f = 1.12 - .5*t
            dd().line([(x+k, y+yy), (x+k, y+yy-H)], fill=mul(hx('#cdbf9f'), f))
        for k in range(-RX, RX+1, 4):        # stone joints
            yy = RY*math.sqrt(max(0, 1-(k/RX)**2)); dd().line([(x+k, y+yy-1), (x+k, y+yy-H+1)], fill=mul(hx('#cdbf9f'), .75))
        ell(x, y-H, RX, RY, hx('#e6dcc4'))                 # rim top
        ell(x, y-H+.5, RX-3, RY-2, hx('#9a8e72'))          # inner wall shadow
        # water: flat, darker toward the far rim, with horizontal sun glints
        ell(x, y-H+1.5, RX-4, RY-3, WATERC)
        dd().ellipse([x-RX+5, y-H+2.5, x+RX-5, y-H+RY-2], fill=mul(WATERC, 1.15))
        for (dx, dy, w) in ((-9, 2, 6), (4, 4, 8), (-2, 6, 5), (8, 1, 4)):
            dd().line([(x+dx, y-H+dy), (x+dx+w, y-H+dy)], fill=hx('#bcdcec'))
        for r in (5, 9):   # ripple rings round the jet
            dd().ellipse([x-r, y-H+3-r*.45, x+r, y-H+3+r*.45], outline=hx('#86b4cc'))
        # column, small bowl, jets
        real.cylinder(x, y-H+3, y-H-14, 2, hx('#e6dcc6'))
        ell(x, y-H-15, 8, 3.5, hx('#e2d8c0')); ell(x, y-H-15, 6, 2.4, WATERC); dd().line([(x-4, y-H-15), (x+1, y-H-15)], fill=hx('#bcdcec'))
        for sgn in (-1, 1):
            pts = [(x + sgn*k*.8, y-H-17 + (k*k)*.11) for k in range(0, 15)]
            dd().line(pts, fill=hx('#d6ecf6'))
        dd().line([(x, y-H-16), (x, y-H-24)], fill=hx('#eef8fc'))
        for k in range(10): dd().point((x+random.randint(-10, 10), y-H+random.randint(1, 6)), fill=hx('#e6f4fa'))
    return draw

# ================================================================ other buildings
def tent(i, j):
    real.shadow_box(i+.2, j+.2, .6, .6, 11)
    def draw():
        a0, b0, w, d_, r = i+.2, j+.2, .6, .62, 11
        im = a0 + w/2
        L = [P(a0, b0+d_, 0), P(a0, b0, 0), P(im, b0, r), P(im, b0+d_, r)]
        Rr = [P(a0+w, b0, 0), P(a0+w, b0+d_, 0), P(im, b0+d_, r), P(im, b0, r)]
        shade_poly(L, LEATHER, 1.12, .82, noise=.06); shade_poly(Rr, mul(LEATHER, .72), 1.0, .85, noise=.06)
        for k in range(1, 4):
            line(lerp(L[0], L[1], k/4), lerp(L[3], L[2], k/4), mul(LEATHER, .65)); line(lerp(Rr[0], Rr[1], k/4), lerp(Rr[3], Rr[2], k/4), mul(LEATHER, .5))
        front = [P(a0, b0+d_, 0), P(a0+w, b0+d_, 0), P(im, b0+d_, r)]
        shade_poly(front, mul(LEATHER, .95), 1.08, .85)
        poly([P(im-.08, b0+d_, 0), P(im+.08, b0+d_, 0), P(im, b0+d_, 7)], hx('#241a14'))
        poly([P(im+.02, b0+d_, 0), P(im+.12, b0+d_, 0), P(im+.02, b0+d_, 6)], mul(LEATHER, 1.2))     # tied-back flap
        line(P(im, b0, r), P(im, b0+d_, r), mul(LEATHER, 1.35))
        for (p, q) in ((P(im, b0+d_, r), P(im+.2, b0+d_+.16)), (P(im, b0, r), P(im+.25, b0-.1)), (P(a0+w, b0+d_*.5, 2), P(a0+w+.15, b0+d_*.5))):
            line(p, q, hx('#cbb894')); x, y = R(q); dd().line([(x, y), (x, y-2)], fill=hx('#4e3826'))
        x, y = R(P(a0-.04, b0+d_+.05)); ell(x, y-3, 2.5, 3, hx('#8a6a3a'))     # bedroll / sack
    return draw

def hovel(i, j):
    real.shadow_box(i+.18, j+.18, .64, .64, 14)
    def draw():
        L, Rt = B(i+.18, j+.18, .64, .64, 0, 7, MUD)
        for face in (L, Rt):
            for _ in range(10):
                p = lerp(lerp(face[0], face[1], random.random()), lerp(face[3], face[2], random.random()), random.random())
                dd().line([R(p), R((p[0]+random.randint(1, 3), p[1]))], fill=mul(MUD, .78))
        door(i+.36, i+.52, j+.82, 5.5)
        real.darken_band(L, 3, .7); real.darken_band(Rt, 3, .72)
        a0, b0, w, d_, z, r = i+.1, j+.1, .8, .8, 7, 7
        jm = b0 + d_/2
        thatch([P(a0, b0, z), P(a0+w, b0, z), P(a0+w, jm, z+r), P(a0, jm, z+r)], THATCH, 1.05)
        thatch([P(a0, b0+d_, z), P(a0+w, b0+d_, z), P(a0+w, jm, z+r), P(a0, jm, z+r)], THATCH, .88)
        shade_poly([P(a0+w, b0, z), P(a0+w, b0+d_, z), P(a0+w, jm, z+r)], mul(MUD, .72), 1.0, .9)
        x, y = R(P(i+.7, j+.92)); ell(x, y-3, 3, 3, hx('#8a5a3a')); ell(x, y-5, 3, 1, hx('#5a3a24'))
    return draw

def villa(i, j):
    real.shadow_box(i+.1, j+.1, .8, .8, 20)
    def draw():
        shade_poly([P(i+.03, j+.03), P(i+.97, j+.03), P(i+.97, j+.97), P(i+.03, j+.97)], hx('#7d8a4e'), 1.04, .94, noise=.1)
        L, Rt = B(i+.12, j+.12, .76, .66, 0, 12, hx('#efe8da'))
        band(i+.12, j+.12, .76, .66, 0, 2, hx('#9a5238'))
        for k in range(3):
            a = i+.22+k*.2
            poly([P(a, j+.78, 6), P(a+.08, j+.78, 6), P(a+.08, j+.78, 9.5), P(a, j+.78, 9.5)], hx('#2a221c'))
        # porch with columns
        for k in range(4):
            x, y = R(P(i+.16+k*.22, j+.9))
            real.cylinder(x, y, y-22, 1, hx('#f4f0e6'))
        B(i+.12, j+.76, .76, .16, 11, 12.5, hx('#efe8da'), top=hx('#f6f2e8'))
        real.darken_band(L, 4, .72); real.darken_band(Rt, 4, .74)
        a0, b0, w, d_, z, r = i+.06, j+.06, .88, .9, 12.5, 7
        im = a0+w/2; jm = b0+d_/2
        ap0, ap1 = P(a0+.25, jm, z+r), P(a0+w-.25, jm, z+r)
        T([P(a0, b0+d_, z), P(a0+w, b0+d_, z), ap1, ap0], real.TERRA, .95)
        T([P(a0+w, b0+d_, z), P(a0+w, b0, z), ap1, ap1], real.TERRA, .8)
        line(ap0, ap1, mul(real.TERRA, 1.3))
        x, y = R(P(i+.95, j+.95))
        for k in range(34):
            wdt = int(4*math.sin(min(1, k/34*1.25)*math.pi*.9)) + 1
            for xx in range(-wdt, wdt+1):
                dd().point((x+xx, y-k), fill=mul(hx('#3f6a3a'), .8 + .45*(xx < 0) + random.uniform(-.08, .08)))
    return draw

def well(i, j):
    real.shadow_box(i+.25, j+.25, .5, .5, 18)
    def draw():
        x, y = R(P(i+.5, j+.5))
        RX, RY, H = 13, 6.5, 8
        for k in range(-RX, RX+1):
            yy = RY*math.sqrt(max(0, 1-(k/RX)**2)); t = (k+RX)/(2*RX)
            dd().line([(x+k, y+yy), (x+k, y+yy-H)], fill=mul(real.STONE, 1.12-.5*t))
        for k in range(-RX, RX+1, 4):
            yy = RY*math.sqrt(max(0, 1-(k/RX)**2)); dd().line([(x+k, y+yy-1), (x+k, y+yy-H+1)], fill=mul(real.STONE, .72))
        for hh in (3, 6):
            for k in range(-RX, RX+1, 2):
                yy = RY*math.sqrt(max(0, 1-(k/RX)**2)); dd().point((x+k, y+yy-hh), fill=mul(real.STONE, .78))
        ell(x, y-H, RX, RY, mul(real.STONE, 1.08)); ell(x, y-H, RX-3, RY-2, hx('#2a2a2c'))
        ell(x, y-H+1, RX-6, RY-3.5, hx('#2d4a5a')); dd().line([(x-3, y-H+1), (x+1, y-H+1)], fill=hx('#7aa6bc'))
        # wooden frame, windlass, bucket
        for sx in (-11, 11):
            dd().line([(x+sx, y-H), (x+sx, y-H-20)], fill=real.DWOOD, width=2); dd().line([(x+sx-1, y-H), (x+sx-1, y-H-20)], fill=mul(real.WOOD, 1.2))
        dd().line([(x-12, y-H-16), (x+12, y-H-16)], fill=real.WOOD, width=2)
        dd().polygon([(x-15, y-H-19), (x, y-H-27), (x+15, y-H-19), (x+15, y-H-17), (x, y-H-25), (x-15, y-H-17)], fill=real.TERRA)
        dd().line([(x+3, y-H-15), (x+3, y-H-4)], fill=hx('#cbb894'))
        bucket((x+3, y-H-1))
    return draw

def trading_post(i, j):
    real.shadow_box(i+.15, j+.15, 1.2, .9, 20)
    cart = real.horse_cart(i+1.35, j+1.55)
    def draw():
        shade_poly([P(i+.03, j+.03), P(i+1.97, j+.03), P(i+1.97, j+1.97), P(i+.03, j+1.97)], hx('#bba886'), 1.02, .95, noise=.08)
        L, Rt = B(i+.15, j+.15, 1.2, .9, 0, 12, real.PLASTER)
        band(i+.15, j+.15, 1.2, .9, 0, 2.5, hx('#8a7a64'))
        door(i+.55, i+.85, j+1.05, 8)
        poly([P(i+1.35, j+.35, 5), P(i+1.35, j+.55, 5), P(i+1.35, j+.55, 9), P(i+1.35, j+.35, 9)], hx('#2a221c'))
        real.darken_band(L, 4, .74); real.darken_band(Rt, 4, .76)
        gable(i+.08, j+.08, 1.34, 1.04, 12, 8, PURPLE, real.PLASTER)
        flag(P(i+1.45, j+.2, 18), hx('#7a4a92'), 20)
        # crates + amphorae out front
        for k in range(3): B(i+.2+k*.22, j+1.15, .18, .18, 0, 4, real.WOOD, top=mul(real.WOOD, 1.25), edge=False)
        B(i+.31, j+1.15, .18, .18, 4, 8, real.WOOD, top=mul(real.WOOD, 1.25), edge=False)
        for k in range(3):
            x, y = R(P(i+.3+k*.15, j+1.6)); ell(x, y-4, 2, 4, hx('#b06a44')); dd().rectangle([x-1, y-10, x+1, y-8], fill=hx('#9a5a38'))
        cart()
    return draw

def treadwheel(ic, jc, zc, r, depth=.18):
    rz = r*real.TT/real.ZS
    ring = lambda rr, o: [P(ic + rr*math.cos(t), jc + o, zc + rr/r*rz*math.sin(t)) for t in [k*math.pi/32 for k in range(64)]]
    dd().line([R(p) for p in ring(r, -depth)] + [R(ring(r, -depth)[0])], fill=real.DWOOD, width=2)
    for k in range(0, 64, 2):
        t = k*math.pi/32
        line(P(ic + r*math.cos(t), jc-depth, zc + rz*math.sin(t)), P(ic + r*math.cos(t), jc, zc + rz*math.sin(t)), hx('#a8743f') if k % 4 else real.DWOOD)
    for k in range(8):
        t = k*math.pi/4
        dd().line([R(P(ic, jc, zc)), R(P(ic + r*.9*math.cos(t), jc, zc + rz*.9*math.sin(t)))], fill=real.WOOD, width=2)
    dd().line([R(p) for p in ring(r, 0)] + [R(ring(r, 0)[0])], fill=real.DWOOD, width=2)
    dd().line([R(p) for p in ring(r*.93, 0)] + [R(ring(r*.93, 0)[0])], fill=hx('#b07a44'))
    x, y = R(P(ic, jc, zc)); ell(x, y, 2.5, 2.5, real.DWOOD)

def quarry(i, j):
    real.shadow_box(i+1.45, j+.4, .3, .3, 30)
    def draw():
        shade_poly([P(i+.03, j+.03), P(i+1.97, j+.03), P(i+1.97, j+1.97), P(i+.03, j+1.97)], hx('#c9c0aa'), 1.03, .95, noise=.08)
        # stepped pit: back and left inner walls, terraces, floor
        before = real.img.copy()
        steps = [(.2, .2, 1.2, 1.15, 0, -7), (.38, .36, .95, .9, -7, -14)]
        for (a, b, a1, b1, z0, z1) in steps:
            shade_poly([P(i+a, j+b, z0), P(i+a1, j+b, z0), P(i+a1, j+b, z1), P(i+a, j+b, z1)], hx('#b3a88e'), 1.05, .82, noise=.07)
            shade_poly([P(i+a, j+b, z0), P(i+a, j+b1, z0), P(i+a, j+b1, z1), P(i+a, j+b, z1)], hx('#c9bfa6'), 1.05, .85, noise=.07)
            shade_poly([P(i+a, j+b, z1), P(i+a1, j+b, z1), P(i+a1, j+b1, z1), P(i+a, j+b1, z1)], mul(hx('#a89c80'), 1 + z1/40), 1.0, .95, noise=.07)
            for k in range(1, 5):
                p = P(i+a+(a1-a)*k/5, j+b, z0-1); dd().line([R(p), R((p[0], p[1]+(z0-z1)*real.ZS*.6))], fill=hx('#8a8070'))
        for k in range(3): B(i+.5+k*.14, j+.45, .12, .12, -14, -11, hx('#e8e2d0'), top=hx('#f4f0e4'), edge=False)
        m = Image.new('L', real.img.size, 0); ImageDraw.Draw(m).polygon([R(P(i+.2, j+.2)), R(P(i+1.2, j+.2)), R(P(i+1.2, j+1.15)), R(P(i+.2, j+1.15))], fill=255)
        real.img.paste(Image.composite(real.img.copy(), before, m)); real.d = ImageDraw.Draw(real.img)
        line(P(i+.2, j+1.15), P(i+1.2, j+1.15), hx('#8a8070')); line(P(i+1.2, j+.2), P(i+1.2, j+1.15), hx('#8a8070'))
        # ladder up out of the pit
        for o in (-.07, .07):
            line(P(i+.5+o, j+.62, -14), P(i+.44+o, j+.5, 9), real.DWOOD)
        for zz in range(-12, 9, 3):
            t = (zz+14)/23; line(P(i+.43+.06*(1-t), j+.62-.12*t, zz), P(i+.58+.06*(1-t), j+.62-.12*t, zz), hx('#c8925a'))
        # cut blocks waiting
        for r in range(2):
            for k in range(3-r): B(i+1.3+k*.2+r*.1, j+1.3, .18, .18, r*4, r*4+4, hx('#e8e2d0'), top=hx('#f4f0e4'), edge=False)
        # shed
        L, Rt = B(i+.2, j+1.35, .6, .45, 0, 7, real.WOOD)
        gable(i+.15, j+1.3, .7, .55, 7, 4, real.TERRA, real.WOOD)
        # A-frame crane and big treadwheel
        fa, fb, top = P(i+1.3, j+.3), P(i+1.7, j+.3), P(i+1.5, j+.3, 32)
        for f in (fa, fb): dd().line([R(f), R(top)], fill=real.DWOOD, width=2)
        jib = P(i+.7, j+.62, 32); dd().line([R(top), R(jib)], fill=real.WOOD, width=2)
        line(jib, P(i+.7, j+.62, -4), hx('#2a1e14')); x, y = R(P(i+.7, j+.62, -4)); dd().rectangle([x-3, y, x+3, y+4], fill=hx('#e8e2d0'))
        treadwheel(i+1.55, j+.66, 15, .46)
        line(P(i+1.55, j+.66, 15), top, hx('#2a1e14'))
    return draw

def mine(i, j):
    real.shadow_box(i+.1, j+.1, 1.3, 1.0, 16)
    def draw():
        shade_poly([P(i+.03, j+.03), P(i+1.97, j+.03), P(i+1.97, j+1.97), P(i+.03, j+1.97)], hx('#9a8a74'), 1.03, .95, noise=.1)
        # rocky ore mound: stacked shaded boulders, rust streaks
        rocks = [(.4, .35, 14, 10), (.9, .3, 16, 12), (1.3, .45, 12, 9), (.6, .75, 13, 8), (1.15, .85, 11, 7)]
        for (a, b, rx, h) in rocks:
            x, y = R(P(i+a, j+b))
            pts = [(x-rx, y), (x-rx*.8, y-h*.7), (x-rx*.3, y-h), (x+rx*.4, y-h*.9), (x+rx, y-h*.4), (x+rx*.9, y)]
            shade_poly(pts, ORE, 1.2, .75, noise=.1)
            dd().polygon([(x+rx*.1, y-h*.95), (x+rx*.4, y-h*.9), (x+rx, y-h*.4), (x+rx*.9, y), (x+rx*.1, y)], fill=mul(ORE, .7))
            for _ in range(5): dd().point((x+random.randint(-rx+2, rx-2), y-random.randint(1, h-1)), fill=hx('#a8582e'))
        # timber-framed tunnel mouth
        x, y = R(P(i+.85, j+1.05))
        dd().polygon([(x-8, y), (x-7, y-14), (x+7, y-14), (x+8, y)], fill=hx('#1e1814'))
        dd().line([(x-8, y), (x-8, y-15)], fill=real.WOOD, width=2); dd().line([(x+8, y), (x+8, y-15)], fill=real.DWOOD, width=2)
        dd().line([(x-10, y-15), (x+10, y-15)], fill=real.WOOD, width=2)
        # rails and ore cart
        for o in (-3, 3): dd().line([(x+o, y), (x+o+20, y+12)], fill=hx('#5a5a5e'))
        for k in range(5): dd().line([(x-4+k*4, y+k*2.4), (x+4+k*4, y+k*2.4)], fill=real.DWOOD)
        cx, cy = x+14, y+7
        dd().polygon([(cx-6, cy-8), (cx+6, cy-8), (cx+5, cy), (cx-5, cy)], fill=hx('#5a4a3a'))
        for k in range(6): ell(cx-4+k*1.6, cy-9, 1.5, 1.2, random.choice((ORE, hx('#a8582e'), hx('#4a3e38'))))
        ell(cx-3, cy+1, 1.5, 1.5, hx('#2a2a2a')); ell(cx+3, cy+1, 1.5, 1.5, hx('#2a2a2a'))
        # spoil heap
        x, y = R(P(i+1.6, j+1.6))
        for k in range(6): ell(x, y-k, 9-k*1.3, 4-k*.5, mix(hx('#8a7a64'), hx('#6a5a4c'), k/6))
    return draw

def wharf(i, j):
    real.shadow_box(i+.2, j+.15, .5, .4, 14)
    boat = boat_unit(i+1.55, j+1.55)
    def draw():
        # water on the front/right half, sand bank behind
        shade_poly([P(i+.03, j+.03), P(i+1.97, j+.03), P(i+1.97, j+1.97), P(i+.03, j+1.97)], hx('#cdb88c'), 1.03, .95, noise=.08)
        shade_poly([P(i+1.0, j+.03), P(i+1.97, j+.03), P(i+1.97, j+1.97), P(i+.03, j+1.97), P(i+.03, j+1.0), P(i+1.0, j+1.0)], WATERC, 1.12, .9, noise=.04)
        for _ in range(16):
            p = P(i+1.1+random.random()*.85, j+1.1+random.random()*.85); x, y = R(p); dd().line([(x, y), (x+random.randint(2, 5), y)], fill=hx('#9cc4dc'))
        # timber deck on posts
        for (a, b) in ((1.0, .2), (1.0, .95), (.25, 1.0), (.95, 1.0)):
            x, y = R(P(i+a+.4, j+b+.4)); dd().line([(x, y+2), (x, y-4)], fill=real.DWOOD, width=2)
        q = [P(i+.9, j+.15, 3), P(i+1.75, j+.15, 3), P(i+1.75, j+1.75, 3), P(i+.15, j+1.75, 3)]
        deck = [P(i+.15, j+.9, 3), P(i+.9, j+.9, 3), P(i+.9, j+.15, 3), P(i+1.75, j+.15, 3), P(i+1.75, j+1.75, 3), P(i+.15, j+1.75, 3)]
        shade_poly(deck, hx('#8a6040'), 1.06, .92, noise=.07)
        for k in range(1, 16): line(P(i+.15+k*.1, j+.9 if k < 8 else j+.15, 3), P(i+.15+k*.1, j+1.75, 3), hx('#6a4628'))
        # drying frame with fish
        x0, y0 = R(P(i+.35, j+1.2, 3)); x1, y1 = R(P(i+.95, j+1.2, 3))
        for (xx, yy) in ((x0, y0), (x1, y1)): dd().line([(xx, yy), (xx, yy-14)], fill=real.DWOOD)
        dd().line([(x0, y0-13), (x1, y1-13)], fill=real.WOOD)
        for k in range(1, 7):
            p = lerp((x0, y0-13), (x1, y1-13), k/7); dd().line([R(p), R((p[0], p[1]+5))], fill=hx('#a8b4bc')); dd().point(R((p[0], p[1]+5)), fill=hx('#6a7a84'))
        # two white sheds
        for (a, b) in ((.2, .2), (.55, .2)):
            L, Rt = B(i+a, j+b, .3, .55, 0, 8, hx('#ece6d8'))
            gable(i+a-.03, j+b-.03, .36, .61, 8, 4, real.TERRA, hx('#ece6d8'))
        # nets and baskets
        x, y = R(P(i+1.5, j+.5, 3)); ell(x, y-2, 6, 2.5, hx('#8a8a6a'))
        for k in range(8): dd().line([(x-5+k*1.4, y-4), (x-5+k*1.4, y)], fill=hx('#6a6a4e'))
        boat()
    return draw

def boat_unit(i, j):
    x, y = R(P(i, j))
    def draw():
        hull = [(x-20, y-6), (x+18, y-7), (x+14, y+1), (x-15, y+2)]
        shade_poly(hull, hx('#6a4628'), 1.15, .7)
        for k in range(3): dd().line([(x-18+k, y-4+k*2), (x+16-k, y-5+k*2)], fill=hx('#4e321c'))
        dd().line([(x-20, y-6), (x+18, y-7)], fill=hx('#a87a4e'))
        dd().polygon([(x+16, y-7), (x+22, y-12), (x+20, y-6)], fill=hx('#6a4628'))
        dd().line([(x, y-6), (x, y-34)], fill=real.DWOOD, width=2)
        sail = [(x+1, y-33), (x+15, y-28), (x+14, y-11), (x+1, y-12)]
        shade_poly(sail, hx('#ece4cc'), 1.05, .85)
        dd().line([(x+7, y-31), (x+7, y-11)], fill=hx('#9a3a2c'), width=2); dd().line([(x+1, y-22), (x+14, y-20)], fill=hx('#9a3a2c'), width=2)
        for k in range(6): dd().line([(x-24+k*8, y+4), (x-20+k*8, y+4)], fill=hx('#9cc4dc'))
    return draw

def smithery(i, j):
    real.shadow_box(i+.15, j+.15, 1.4, .9, 18)
    def draw():
        shade_poly([P(i+.03, j+.03), P(i+1.97, j+.03), P(i+1.97, j+1.97), P(i+.03, j+1.97)], hx('#8a8070'), 1.03, .95, noise=.1)
        L, Rt = B(i+.15, j+.15, 1.4, .9, 0, 12, real.STONE)
        # open forge front with glow
        poly([P(i+.4, j+1.05, 0), P(i+.95, j+1.05, 0), P(i+.95, j+1.05, 8), P(i+.4, j+1.05, 8)], hx('#2a1e18'))
        x, y = R(P(i+.67, j+1.05, 2));
        for r, col in ((7, hx('#7a3418')), (5, hx('#c8501e')), (3, hx('#f0a030')), (1.5, hx('#ffe08a'))): ell(x, y, r, r*.6, col)
        real.darken_band(L, 4, .72); real.darken_band(Rt, 4, .75)
        gable(i+.08, j+.08, 1.54, 1.04, 12, 8, real.TERRA, real.STONE)
        # chimney + smoke
        B(i+1.2, j+.3, .18, .18, 14, 26, BRICK_(), top=hx('#2a2420'))
        x, y = R(P(i+1.29, j+.39, 26))
        for k in range(5):
            r = 2.5 + k*1.2; ell(x+k*2, y-4-k*5, r, r*.8, mix(hx('#8a8680'), hx('#d8d4cc'), k/5))
        # anvil, quench barrel, iron bars, tool rack
        x, y = R(P(i+1.2, j+1.45))
        dd().rectangle([x-2, y-6, x+2, y], fill=hx('#3a3a3e')); dd().polygon([(x-7, y-9), (x+6, y-9), (x+4, y-6), (x-5, y-6)], fill=hx('#5a5e64'))
        dd().line([(x-7, y-9), (x+6, y-9)], fill=hx('#9aa2a8'))
        x, y = R(P(i+1.6, j+1.2)); dd().rectangle([x-3, y-8, x+3, y], fill=hx('#6a4a2e')); ell(x, y-8, 3, 1.2, hx('#3a4a54'))
        for k in range(4):
            a = P(i+.3, j+1.3+k*.05, k); b = P(i+.85, j+1.3+k*.05, k)
            dd().line([R(a), R(b)], fill=hx('#5a5e64'), width=2); line((a[0], a[1]-1), (b[0], b[1]-1), hx('#a8aeb4'))
    return draw

def BRICK_(): return hx('#9a5238')

def barracks(i, j):
    real.shadow_box(i+.15, j+.15, 2.7, .85, 29); real.shadow_box(i+.15, j+1.0, .95, 1.8, 21); real.shadow_box(i+2.45, j+2.45, .42, .42, 16)
    def draw():
        shade_poly([P(i+.02, j+.02), P(i+2.98, j+.02), P(i+2.98, j+2.98), P(i+.02, j+2.98)], hx('#c4aa76'), 1.03, .95, noise=.1)
        shade_poly([P(i+1.15, j+1.05), P(i+2.85, j+1.05), P(i+2.85, j+2.85), P(i+1.15, j+2.85)], hx('#b09468'), 1.02, .96, noise=.1)
        CR = hx('#ece0c0')
        L, Rt = B(i+.15, j+.15, 2.7, .85, 0, 20, CR)
        band(i+.15, j+.15, 2.7, .85, 0, 3, hx('#9a5238'))
        for k in range(4):
            a0 = i+1.25+k*.4
            for (z0, z1, w) in ((4, 11, .28), (12, 18, .2)):
                o = (.28-w)/2
                poly([P(a0+o, j+1.0, z0), P(a0+o+w, j+1.0, z0), P(a0+o+w, j+1.0, z1-2)] + [P(a0+o+w/2 + w/2*math.cos(t), j+1.0, z1-2+2*math.sin(t)) for t in [s*math.pi/6 for s in range(7)]] + [P(a0+o, j+1.0, z1-2)], hx('#2a221c'))
        for k in range(3): poly([P(i+.3+k*.25, j+1.0, 12), P(i+.4+k*.25, j+1.0, 12), P(i+.4+k*.25, j+1.0, 16), P(i+.3+k*.25, j+1.0, 16)], hx('#2a221c'))
        real.darken_band(L, 4, .72); real.darken_band(Rt, 4, .75)
        gable(i+.1, j+.1, 2.8, .95, 20, 9, real.TERRA, CR)
        x, y = R(P(i+1.85, j+1.0, 16)); dd().rectangle([x-4, y, x+4, y+10], fill=hx('#8e3528')); dd().rectangle([x+1, y, x+4, y+10], fill=hx('#6e2a20')); dd().point((x, y+4), fill=GOLD)
        # yard: dummy + rack + barrels
        x, y = R(P(i+1.7, j+1.7))
        dd().line([(x, y), (x, y-16)], fill=real.DWOOD); dd().line([(x-5, y-12), (x+5, y-12)], fill=real.DWOOD)
        ell(x, y-11, 4, 5, hx('#d8b45a')); ell(x, y-18, 2.5, 2.5, hx('#d8b45a'))
        a, b = P(i+2.35, j+1.2), P(i+2.35, j+1.9)
        dd().line([R((a[0], a[1]-10)), R((b[0], b[1]-10))], fill=real.DWOOD, width=2)
        for k in range(5): q = lerp(a, b, k/4); dd().line([R((q[0], q[1]+1)), R((q[0]+1, q[1]-18))], fill=hx('#b8c0c6'))
        for (a_, b_) in ((1.35, 1.25), (1.5, 1.2)):
            x, y = R(P(i+a_, j+b_)); dd().rectangle([x-3, y-8, x+3, y], fill=hx('#7a5032')); dd().line([(x-3, y-5), (x+3, y-5)], fill=hx('#3a2418'))
        # half-timbered wing with arched gate
        L, Rt = B(i+.15, j+1.0, .95, 1.8, 0, 14, CR)
        band(i+.15, j+1.0, .95, 1.8, 0, 3, hx('#9a5238'))
        a_, b_, c_, e_ = Rt
        for k in range(4):
            u0, u1 = k/4, (k+1)/4
            line(lerp(a_, b_, u0), lerp(e_, c_, u0), hx('#4e3826')); line(lerp(a_, b_, u0), lerp(e_, c_, u1), hx('#4e3826'))
        line(lerp(a_, e_, .55), lerp(b_, c_, .55), hx('#4e3826'))
        poly([P(i+.42, j+2.8, 0), P(i+.85, j+2.8, 0), P(i+.85, j+2.8, 8)] + [P(i+.635+.215*math.cos(t), j+2.8, 8+3*math.sin(t)) for t in [s*math.pi/8 for s in range(9)]] + [P(i+.42, j+2.8, 8)], hx('#2a221c'))
        poly([P(i+.47, j+2.8, 0), P(i+.8, j+2.8, 0), P(i+.8, j+2.8, 8), P(i+.47, j+2.8, 8)], mul(real.WOOD, .8))
        real.darken_band(L, 3, .74); real.darken_band(Rt, 3, .76)
        gable_front(i+.1, j+.95, 1.05, 1.9, 14, 7, real.TERRA, CR)
        # low yard walls + corner tower
        B(i+2.7, j+1.05, .15, 1.45, 0, 8, real.STONE, top=mul(real.STONE, 1.06))
        B(i+1.15, j+2.7, 1.35, .15, 0, 8, real.STONE, top=mul(real.STONE, 1.06))
        poly([P(i+1.55, j+2.85, 0), P(i+1.9, j+2.85, 0), P(i+1.9, j+2.85, 6), P(i+1.55, j+2.85, 6)], hx('#2a221c'))
        B(i+2.45, j+2.45, .42, .42, 0, 15, real.STONE, top=mul(real.STONE, 1.06))
        for k in range(0, 4, 2):
            B(i+2.45+k*.105, j+2.77, .105, .1, 15, 18, real.STONE, top=mul(real.STONE, 1.08), edge=False)
            B(i+2.77, j+2.45+k*.105, .1, .105, 15, 18, real.STONE, top=mul(real.STONE, 1.08), edge=False)
    return draw

def wall_gate(i, j):
    """Wall along i, 2 tiles each side of a tunnel gate (V3 ashlar)."""
    Z, TZ = 18, 27
    for k in (0, 1, 3, 4): real.shadow_box(i+k, j+.25, 1, .5, 16)
    real.shadow_box(i+2, j+.2, 1, .6, TZ)
    def ashlar(face, col):
        a, b, c, e = face
        H = abs(e[1]-a[1]); n = max(1, int(H // 5)); Lw = abs(b[0]-a[0])
        for k in range(1, n):
            t = k/n; line(lerp(a, e, t), lerp(b, c, t), mul(col, .74))
        for k in range(n):
            t0, t1 = k/n, (k+1)/n; m = max(1, int(Lw // 9)); off = .5/m if k % 2 else 0
            for s in range(m):
                u = s/m + off
                if 0 < u < 1: line(lerp(lerp(a, b, u), lerp(e, c, u), t0), lerp(lerp(a, b, u), lerp(e, c, u), t1), mul(col, .76))
    def seg(a0, w, z, b0=j+.25, d_=.5):
        L, Rt = B(a0, b0, w, d_, 0, z, real.STONE, top=hx('#e6d8b4'))
        ashlar(L, real.STONE); ashlar(Rt, mul(real.STONE, .72))
        n = max(2, int(round(w/.17)))
        for k in range(0, n, 2): B(a0+k*w/n, b0, w/n, .09, z, z+4, real.STONE, top=mul(real.STONE, 1.08), edge=False)
        return L
    def draw():
        shade_poly([P(i+2.3, j-.8), P(i+2.7, j-.8), P(i+2.7, j+1.8), P(i+2.3, j+1.8)], hx('#b8a078'), 1.02, .96, noise=.1)
        seg(i, 2, 16)
        # gate block with towers and a tunnel
        for t in (i+2, i+2.8):
            Lt = seg(t, .2, TZ, j+.2, .6)
        L = seg(i+2.2, .6, Z, j+.2, .6)
        a0, a1, hs, rz = i+2.25, i+2.75, 8, 7
        def arch(jj): return [P(a0, jj, 0), P(a1, jj, 0)] + [P((a0+a1)/2 + (a1-a0)/2*math.cos(t), jj, hs + rz*math.sin(t)) for t in [k*math.pi/12 for k in range(13)]]
        before = real.img.copy()
        poly(arch(j+.8), hx('#2a221e'))
        poly(arch(j+.2), hx('#f0e6c8')); poly([P(a0+.05, j+.2, 0), P(a1-.05, j+.2, 0), P(a1-.05, j+.2, 3), P(a0+.05, j+.2, 3)], hx('#8a9a62'))
        shade_poly([P(a0, j+.8, 0), P(a0, j+.2, 0), P(a0, j+.2, hs+rz), P(a0, j+.8, hs+rz)], hx('#6a5c4a'), 1.0, .8)
        shade_poly([P(a0, j+.8, 0), P(a1, j+.8, 0), P(a1, j+.2, 0), P(a0, j+.2, 0)], hx('#8a7450'), 1.0, .9)
        m = Image.new('L', real.img.size, 0); ImageDraw.Draw(m).polygon([R(p) for p in arch(j+.8)], fill=255)
        real.img.paste(Image.composite(real.img.copy(), before, m)); real.d = ImageDraw.Draw(real.img)
        pts = arch(j+.8)[2:]
        for s in range(len(pts)-1):
            c = P((a0+a1)/2, j+.8, hs)
            line(lerp(c, pts[s], 1.15), lerp(c, pts[s+1], 1.15), hx('#f4e9c8')); line(pts[s], pts[s+1], hx('#1a1410'))
        for t in (i+2, i+2.8):
            x, y = R(P(t+.1, j+.8, TZ-4)); dd().rectangle([x-3, y, x+3, y+9], fill=hx('#8e3528')); dd().point((x, y+3), fill=GOLD)
        seg(i+3, 2, 16)
    return draw

# ================================================================ units
def person(x, y, tunic, skin=real.SKIN, hair='#3a2a20', extra=None):
    d = dd()
    for lx in (-3, 1):
        d.rectangle([x+lx, y-13, x+lx+2, y-2], fill=mul(skin, .92)); d.line([(x+lx+2, y-13), (x+lx+2, y-2)], fill=mul(skin, .75))
        d.rectangle([x+lx-1, y-2, x+lx+3, y], fill=hx('#5a3e28'))
    body = [(x-5, y-28), (x+5, y-28), (x+6, y-12), (x-6, y-12)]
    shade_poly(body, tunic, 1.1, .85); d.polygon([(x+2, y-28), (x+5, y-28), (x+6, y-12), (x+2, y-12)], fill=mul(tunic, .72))
    for k in (-3, 0, 3): d.line([(x+k, y-24), (x+k*1.2, y-13)], fill=mul(tunic, .82))
    d.line([(x-5, y-20), (x+5, y-20)], fill=hx('#5a3e28'))
    d.line([(x-5, y-27), (x-7, y-17)], fill=skin, width=2); d.line([(x+5, y-27), (x+7, y-17)], fill=mul(skin, .82), width=2)
    d.rectangle([x-1, y-30, x+1, y-28], fill=mul(skin, .85))
    d.ellipse([x-3, y-37, x+3, y-29], fill=skin); d.ellipse([x+.5, y-37, x+3, y-29], fill=mul(skin, .82))
    d.ellipse([x-3, y-38, x+3, y-34], fill=hx(hair))
    d.point((x-1, y-33), fill=hx('#2a1a12')); d.point((x+1, y-33), fill=hx('#2a1a12'))
    if extra: extra(d, x, y)

def townsperson(i, j):
    x, y = R(P(i, j)); ImageDraw.Draw(real.SH).ellipse([x-5, y-2, x+12, y+2], fill=255)
    def draw():
        person(x, y, hx('#8a6a4a'), extra=lambda d, x, y: (d.ellipse([x+5, y-24, x+11, y-17], fill=hx('#9a7a4a')), d.arc([x+5, y-27, x+11, y-19], 180, 360, fill=hx('#5a3e28'))))
    return draw

def prefect(i, j):
    x, y = R(P(i, j)); ImageDraw.Draw(real.SH).ellipse([x-5, y-2, x+12, y+2], fill=255)
    def draw():
        def kit(d, x, y):
            d.rectangle([x-3, y-41, x+3, y-38], fill=hx('#a8823f')); d.line([(x-3, y-41), (x+1, y-41)], fill=hx('#d0aa60'))
            bucket((x+8, y-14)); d.line([(x+7, y-18), (x+7, y-22)], fill=hx('#4e3826'))
        person(x, y, hx('#9a3226'), extra=kit)
    return draw

def rider(i, j):
    x, y = R(P(i, j)); x -= 18
    ImageDraw.Draw(real.SH).polygon([(x, y+1), (x+40, y+3), (x+44, y-2), (x+4, y-3)], fill=255)
    def draw():
        d = dd(); HC = hx('#5a3a24')
        for lx in (10, 26): d.line([(x+lx+1, y-12), (x+lx+2, y)], fill=mul(HC, .6), width=2)
        body = [(x+6, y-24), (x+30, y-25), (x+33, y-17), (x+29, y-11), (x+9, y-11), (x+4, y-17)]
        shade_poly(body, HC, 1.15, .72)
        d.polygon([(x+26, y-25), (x+31, y-37), (x+35, y-39), (x+34, y-31), (x+32, y-22)], fill=HC)
        shade_poly([(x+31, y-39), (x+36, y-42), (x+42, y-35), (x+40, y-32), (x+34, y-33)], HC, 1.1, .8)
        d.point((x+36, y-38), fill=hx('#1a1210'))
        for k in range(7): d.point((x+27+k*.6, y-28-k*1.4), fill=hx('#1a1210'))
        d.line([(x+5, y-22), (x+1, y-12)], fill=hx('#1a1210'), width=2)
        for lx in (8, 27): d.line([(x+lx, y-12), (x+lx, y-1)], fill=HC, width=2); d.rectangle([x+lx-1, y-1, x+lx+2, y+1], fill=hx('#1a1210'))
        # saddle cloth + rider
        d.polygon([(x+12, y-25), (x+22, y-25), (x+21, y-17), (x+13, y-17)], fill=hx('#8e3528'))
        person(x+17, y-14, hx('#8e3528'), extra=lambda d, x, y: (d.rectangle([x-3, y-41, x+3, y-38], fill=hx('#a8823f')), d.rectangle([x-3, y-44, x+3, y-42], fill=hx('#a8352a')), d.line([(x+7, y-17), (x+12, y-48)], fill=hx('#8a6a44')), d.line([(x+12, y-48), (x+13, y-53)], fill=hx('#c8ced2')), d.ellipse([x-10, y-28, x-3, y-16], fill=hx('#3d5f86')), d.ellipse([x-8, y-24, x-5, y-20], fill=GOLD)))
    return draw

def carthaginian(i, j):
    x, y = R(P(i, j)); ImageDraw.Draw(real.SH).ellipse([x-6, y-2, x+12, y+2], fill=255)
    def draw():
        def kit(d, x, y):
            d.polygon([(x-4, y-38), (x+4, y-38), (x+2, y-44), (x-2, y-44)], fill=hx('#b8b090'))      # conical helmet
            d.line([(x-4, y-38), (x+4, y-38)], fill=hx('#6a6450'))
            d.ellipse([x-13, y-30, x-2, y-12], fill=hx('#e6dcc4')); d.ellipse([x-11, y-27, x-4, y-15], fill=hx('#5a3a6a'))
            d.ellipse([x-9, y-23, x-6, y-19], fill=GOLD)
            d.line([(x+7, y+1), (x+9, y-54)], fill=hx('#7a5a3a')); d.polygon([(x+8, y-54), (x+10, y-54), (x+9, y-60)], fill=hx('#c8ced2'))
        person(x, y, hx('#5a3a6a'), skin=hx('#b07a54'), hair='#1a1210', extra=kit)
    return draw

def elephant(i, j):
    x, y = R(P(i, j)); x -= 26
    ImageDraw.Draw(real.SH).ellipse([x-2, y-4, x+62, y+5], fill=255)
    def draw():
        d = dd(); G_ = hx('#8a8680')
        for lx in (14, 40): d.rectangle([x+lx, y-16, x+lx+6, y], fill=mul(G_, .62))
        body = [(x+6, y-40), (x+40, y-44), (x+52, y-34), (x+52, y-18), (x+8, y-16), (x+2, y-26)]
        shade_poly(body, G_, 1.15, .72, noise=.06)
        for k in range(6): d.line([(x+10+k*6, y-38), (x+12+k*6, y-22)], fill=mul(G_, .82))        # skin folds
        head = [(x+44, y-46), (x+56, y-46), (x+62, y-36), (x+60, y-24), (x+50, y-26)]
        shade_poly(head, G_, 1.1, .8)
        d.polygon([(x+44, y-44), (x+52, y-40), (x+50, y-26), (x+42, y-30)], fill=mul(G_, .78))            # ear
        trunk = [(x+59, y-30), (x+63, y-30), (x+64, y-14), (x+67, y-6), (x+64, y-5), (x+60, y-13)]
        shade_poly(trunk, G_, 1.05, .8)
        d.line([(x+58, y-26), (x+68, y-22)], fill=hx('#f2ecdc'), width=2)    # tusk
        d.point((x+55, y-40), fill=hx('#1a1210'))
        for lx in (8, 46): d.rectangle([x+lx, y-18, x+lx+7, y], fill=mul(G_, .9)); d.line([(x+lx, y-1), (x+lx+7, y-1)], fill=hx('#d8d0c0'))
        # blanket + tower with a spearman
        d.polygon([(x+14, y-44), (x+40, y-46), (x+42, y-28), (x+16, y-27)], fill=hx('#5a3a6a'))
        d.line([(x+16, y-28), (x+42, y-29)], fill=GOLD, width=2)
        B_ = [(x+18, y-58), (x+36, y-60), (x+36, y-44), (x+18, y-43)]
        shade_poly(B_, hx('#8a6a44'), 1.1, .8)
        for k in range(4): d.line([(x+19+k*5, y-58), (x+19+k*5, y-44)], fill=hx('#5a4028'))
        person(x+27, y-46, hx('#5a3a6a'), skin=hx('#b07a54'), hair='#1a1210', extra=lambda d, x, y: d.line([(x+6, y-18), (x+12, y-46)], fill=hx('#8a6a44')))
        d.rectangle([x+18, y-46, x+36, y-43], fill=hx('#8a6a44'))
    return draw
