"""Mockup: Caesar X art in a 'grounded' style (A+B+C): truer proportions, 3-4 tone shading with
light from the upper left, soft ground shadows, muted real colours. Drawn at 2x the pixel density of the
current sprites so it shows at the same on-screen size. Same 20-degree turned grid."""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

TT, ANG, TK, ZS = 56, 20, 0.62, 2.1          # 2x density; z stays in the game's old height units
TC, TS = math.cos(math.radians(ANG)), math.sin(math.radians(ANG))
OX = OY = 0
img = d = None
SH = None   # shadow mask (L)
SHADOW_A, SHADOW_BLUR = .42, 1.6

def P(i, j, z=0): return (OX + (i*TC - j*TS)*TT, OY + (i*TS + j*TC)*TT*TK - z*ZS)
def R(p): return (int(round(p[0])), int(round(p[1])))
def hx(h): h = h.lstrip('#'); return tuple(int(h[k:k+2], 16) for k in (0, 2, 4))
def mul(c, f): return tuple(max(0, min(255, int(round(v*f)))) for v in c[:3])
def mix(a, b, t): return tuple(int(round(a[k]*(1-t)+b[k]*t)) for k in range(3))
def lerp(a, b, t): return (a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t)

# ---------------------------------------------------------------- shading primitives
def shade_poly(pts, base, top=1.06, bot=.84, noise=.035, axis='y', grad=None):
    """Fill a polygon with a soft gradient (lighter top, darker toward the ground) and a little grain."""
    m = Image.new('L', img.size, 0); ImageDraw.Draw(m).polygon([R(p) for p in pts], fill=255)
    bb = m.getbbox()
    if not bb: return
    x0, y0, x1, y1 = bb
    h, w = y1-y0, x1-x0
    if grad is None:
        t = np.linspace(0, 1, max(h, 1))[:, None] if axis == 'y' else np.linspace(0, 1, max(w, 1))[None, :]
        f = top + (bot-top)*t
    else:
        f = grad(w, h)
    f = np.broadcast_to(f, (h, w)).copy()
    f *= 1 + np.random.uniform(-noise, noise, (h, w))
    col = np.clip(np.array(base[:3], float)[None, None, :] * f[:, :, None], 0, 255).astype(np.uint8)
    tile = Image.fromarray(np.dstack([col, np.full((h, w), 255, np.uint8)]), 'RGBA')
    img.paste(tile, (x0, y0), m.crop(bb))

def line(a, b, col, w=1): d.line([R(a), R(b)], fill=col, width=w)
def poly(pts, col): d.polygon([R(p) for p in pts], fill=col)
def dot(p, col): d.point(R(p), fill=col)

def shadow_poly(pts):
    ImageDraw.Draw(SH).polygon([R(p) for p in pts], fill=255)
LX, LY = 1.25, .32            # shadow direction per unit of height (to the lower right)
def sp(p, z): return (p[0] + z*2.3, p[1] + z*.56)
def shadow_box(i0, j0, w, dd, z):
    pts = []
    for (a, b) in ((i0, j0), (i0+w, j0), (i0+w, j0+dd), (i0, j0+dd)):
        g = P(a, b); pts.append(g); pts.append(sp(g, z))
    # convex hull of base + raised corners
    pts = hull(pts); shadow_poly(pts)
def hull(ps):
    ps = sorted(set((round(x, 2), round(y, 2)) for x, y in ps))
    def cr(o, a, b): return (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0])
    lo, up = [], []
    for p in ps:
        while len(lo) >= 2 and cr(lo[-2], lo[-1], p) <= 0: lo.pop()
        lo.append(p)
    for p in reversed(ps):
        while len(up) >= 2 and cr(up[-2], up[-1], p) <= 0: up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]

def faces(i0, j0, w, dd, z0, z1):
    i1, j1 = i0+w, j0+dd
    L = [P(i0, j1, z0), P(i1, j1, z0), P(i1, j1, z1), P(i0, j1, z1)]       # front face, lit
    Rt = [P(i1, j1, z0), P(i1, j0, z0), P(i1, j0, z1), P(i1, j1, z1)]      # right face, in shade
    return L, Rt

def block(i0, j0, w, dd, z0, z1, col, top=None, lit=1.0, shd=.72, edge=True, noise=.035):
    L, Rt = faces(i0, j0, w, dd, z0, z1)
    shade_poly(L, mul(col, lit), noise=noise); shade_poly(Rt, mul(col, shd), noise=noise)
    if top is not None:
        shade_poly([P(i0, j0, z1), P(i0+w, j0, z1), P(i0+w, j0+dd, z1), P(i0, j0+dd, z1)], top, 1.04, .96, noise=noise)
    if edge:
        line(L[3], L[2], mul(col, 1.12)); line(L[2], L[1], mul(col, .9))
    return L, Rt

# ---------------------------------------------------------------- palette (muted, real)
PLASTER = hx('#d8c39c'); STONE = hx('#cdbf9f'); MARBLE = hx('#ebe6da'); TERRA = hx('#ad5a3d')
WOOD = hx('#7a5a3c'); DWOOD = hx('#4e3826'); LINEN = hx('#e4d9c0'); TEAL = hx('#3f7f7a')
RED = hx('#953a2c'); BRONZE = hx('#a8823f'); STEEL = hx('#9aa2a8'); SKIN = hx('#cf9c76'); PAVE = hx('#cfc4ac')
SOIL = hx('#9b8a68')

def tiles(q, base, light=1.0, ridge_dir=None):
    """Roman roof tiles on a slope quad (a,b = eave; c,e = ridge side): rows of rounded imbrex
    ridges running eave to ridge, each with a light left edge and a dark right edge, plus course lines."""
    a, b, c, e = q
    shade_poly(q, mul(base, light), 1.08, .92, noise=.05)
    L = math.hypot(b[0]-a[0], b[1]-a[1]); n = max(2, int(L // 4))
    for k in range(n+1):
        u = k/n
        p0, p1 = lerp(a, b, u), lerp(e, c, u)
        line(p0, p1, mul(base, light*.72))
        u2 = min(1, u + .35/n)
        line(lerp(a, b, u2), lerp(e, c, u2), mul(base, light*1.18))
    H = math.hypot(e[0]-a[0], e[1]-a[1]); m = max(2, int(H // 5))
    for k in range(1, m):
        t = k/m
        line(lerp(a, e, t), lerp(b, c, t), mul(base, light*.86))
    line(a, b, mul(base, light*.55))

def eave_shadow(face, depth=4):
    a, b, c, e = face
    poly([e, c, (c[0], c[1]+depth), (e[0], e[1]+depth)], (0, 0, 0, 0))   # placeholder (replaced below)

def darken_band(face, z_from_top, amount=.7):
    """Shadow the eave casts on a wall: darken a band under the top edge."""
    a, b, c, e = face
    m = Image.new('L', img.size, 0)
    ImageDraw.Draw(m).polygon([R(e), R(c), R((c[0], c[1]+z_from_top)), R((e[0], e[1]+z_from_top))], fill=255)
    arr = np.array(img).astype(float); mk = np.array(m) > 0
    arr[mk, :3] *= amount
    img.paste(Image.fromarray(arr.clip(0, 255).astype(np.uint8), 'RGBA'))

def cylinder(x, y0, y1, r, base, cap=None):
    """Upright column/cylinder: 4-tone shading across its width, light from the left."""
    tones = [1.12, 1.0, .82, .64]
    for k in range(-r, r+1):
        t = (k + r) / (2*r)
        f = tones[min(3, int(t*4))]
        d.line([(x+k, y1), (x+k, y0)], fill=mul(base, f))

# ---------------------------------------------------------------- buildings
def house(i, j):
    i0, j0, w = i+.12, j+.12, .76
    shadow_box(i0, j0, w, w, 17)
    def draw():
        L, Rt = block(i0, j0, w, w, 0, 10, PLASTER)
        # plaster patches + weathering at the foot
        for _ in range(14):
            p = lerp(lerp(L[0], L[1], random.random()), lerp(L[3], L[2], random.random()), random.random())
            d.point(R(p), fill=mul(PLASTER, .9))
        line(L[0], L[1], mul(PLASTER, .55)); line(Rt[0], Rt[1], mul(PLASTER, .45))
        # door with stone lintel and wooden leaves, window with shutters on the side
        da, db = i0+.28, i0+.46
        poly([P(da, j0+w, 0), P(db, j0+w, 0), P(db, j0+w, 6.5), P(da, j0+w, 6.5)], hx('#3a2a20'))
        poly([P(da+.02, j0+w, 0), P(db-.02, j0+w, 0), P(db-.02, j0+w, 6), P(da+.02, j0+w, 6)], mul(WOOD, .9))
        line(P((da+db)/2, j0+w, 0), P((da+db)/2, j0+w, 6), DWOOD)
        poly([P(da-.03, j0+w, 6.5), P(db+.03, j0+w, 6.5), P(db+.03, j0+w, 7.6), P(da-.03, j0+w, 7.6)], hx('#e8e0cc'))
        wa, wb = j0+.3, j0+.46
        poly([P(i0+w, wb, 4.5), P(i0+w, wa, 4.5), P(i0+w, wa, 7.5), P(i0+w, wb, 7.5)], hx('#2a201a'))
        poly([P(i0+w, wb+.07, 4.5), P(i0+w, wb, 4.5), P(i0+w, wb, 7.5), P(i0+w, wb+.07, 7.5)], mul(hx('#5d7a52'), .8))
        poly([P(i0+w, wa, 4.5), P(i0+w, wa-.07, 4.5), P(i0+w, wa-.07, 7.5), P(i0+w, wa, 7.5)], mul(hx('#5d7a52'), .8))
        line(P(i0+w, wb+.07, 4.3), P(i0+w, wa-.07, 4.3), hx('#e8e0cc'))
        darken_band(L, 4, .78); darken_band(Rt, 4, .8)
        # hipped-gable roof, ridge along i, overhanging eaves
        a0, b0, ww, dd, z, r = i0-.07, j0-.07, w+.14, w+.14, 10, 7
        jm = b0+dd/2
        back = [P(a0, b0, z), P(a0+ww, b0, z), P(a0+ww, jm, z+r), P(a0, jm, z+r)]
        front = [P(a0, b0+dd, z), P(a0+ww, b0+dd, z), P(a0+ww, jm, z+r), P(a0, jm, z+r)]
        tiles(back, TERRA, 1.05); tiles(front, TERRA, .9)
        gab = [P(a0+ww, b0, z), P(a0+ww, b0+dd, z), P(a0+ww, jm, z+r)]
        shade_poly(gab, mul(PLASTER, .72), 1.0, .9)
        line(P(a0, jm, z+r), P(a0+ww, jm, z+r), mul(TERRA, .6)); line(P(a0, jm, z+r+.5), P(a0+ww, jm, z+r+.5), mul(TERRA, 1.25))
        line(front[0], front[1], mul(TERRA, .5))
        # small potted shrub by the door
        x, y = R(P(i0+.62, j0+w+.06))
        d.rectangle([x-2, y-4, x+2, y], fill=hx('#9a5a3a')); d.line([(x-2, y-4), (x+2, y-4)], fill=hx('#b8744e'))
        for k in range(9): d.point((x+random.randint(-3, 3), y-5-random.randint(0, 4)), fill=random.choice((hx('#4e6e3a'), hx('#6a8a48'), hx('#3d5a2e'))))
    return draw

def market(i, j):
    shadow_box(i+.1, j+.1, 1.8, 1.8, 4)
    stalls = [(i+.15, j+.15), (i+1.05, j+.15), (i+.15, j+1.05), (i+1.05, j+1.05)]
    for a, b in stalls: shadow_box(a+.05, b+.05, .72, .72, 12)
    goods = [hx('#c9782e'), hx('#7a9440'), hx('#a83a2c'), hx('#d8b048')]
    def draw():
        # stone flags
        shade_poly([P(i+.04, j+.04), P(i+1.96, j+.04), P(i+1.96, j+1.96), P(i+.04, j+1.96)], PAVE, 1.02, .96, noise=.05)
        for k in range(1, 8):
            line(P(i+.04+k*.24, j+.04), P(i+.04+k*.24, j+1.96), mul(PAVE, .86))
        for k in range(1, 8):
            off = .12 if k % 2 else 0
            line(P(i+.04, j+.04+k*.24), P(i+1.96, j+.04+k*.24), mul(PAVE, .86))
        for _ in range(40):
            p = P(i+.1+random.random()*1.8, j+.1+random.random()*1.8); dot(p, mul(PAVE, random.choice((.9, 1.06))))
        for idx, (a, b) in enumerate(stalls):
            # counter with planks
            block(a+.1, b+.5, .6, .26, 0, 4.5, WOOD, top=mul(WOOD, 1.25))
            # goods: baskets of produce and amphorae on the counter top
            for q in range(3):
                c = P(a+.22+q*.17, b+.63, 4.5); x, y = R(c)
                d.ellipse([x-4, y-3, x+4, y+1], fill=hx('#8a6a40')); d.arc([x-4, y-3, x+4, y+1], 0, 180, fill=hx('#5e4428'))
                gc = goods[(idx+q) % 4]
                for s in range(7):
                    px, py = x-3+random.randint(0, 6), y-4+random.randint(0, 2)
                    d.ellipse([px-1, py-1, px+1, py+1], fill=gc); d.point((px-1, py-1), fill=mul(gc, 1.3))
            for q in range(2):
                x, y = R(P(a+.8, b+.25+q*.2))
                d.ellipse([x-2, y-9, x+2, y-1], fill=hx('#b06a44')); d.line([(x-1, y-8), (x-1, y-3)], fill=hx('#cc8a60'))
                d.rectangle([x-1, y-11, x+1, y-9], fill=hx('#9a5a38'))
            # posts
            for pa, pb, h in ((a+.08, b+.08, 14), (a+.72, b+.08, 14), (a+.08, b+.5, 11), (a+.72, b+.5, 11)):
                p0, p1 = P(pa, pb, 0), P(pa, pb, h)
                line(p0, p1, DWOOD, 2); line((p0[0]-1, p0[1]), (p1[0]-1, p1[1]), mul(WOOD, 1.2))
            # cloth awning with folds: alternate stripes, each with a light and shadow side, sagging front edge
            N = 6
            for s in range(N):
                u0, u1 = a+.04+.72*s/N, a+.04+.72*(s+1)/N
                col = TEAL if s % 2 == 0 else LINEN
                q = [P(u0, b+.04, 14.5), P(u1, b+.04, 14.5), P(u1, b+.52, 11), P(u0, b+.52, 11)]
                shade_poly(q, col, 1.06, .86, noise=.03)
                line(q[0], q[3], mul(col, 1.15)); line(q[1], q[2], mul(col, .7))
            for s in range(N):
                u = a+.04+.72*(s+.5)/N; p = P(u, b+.52, 11)
                col = TEAL if s % 2 == 0 else LINEN
                d.polygon([R((p[0]-3, p[1])), R((p[0]+3, p[1])), R((p[0], p[1]+3))], fill=mul(col, .85))
    return draw

def senate(i, j):
    shadow_box(i+.15, j+.15, 2.7, 2.2, 44)
    def draw():
        shade_poly([P(i+.02, j+.02), P(i+2.98, j+.02), P(i+2.98, j+2.98), P(i+.02, j+2.98)], hx('#e2dccd'), 1.02, .95, noise=.03)
        for k in range(1, 10):
            line(P(i+.02+k*.3, j+.02), P(i+.02+k*.3, j+2.98), hx('#d2cbb9')); line(P(i+.02, j+.02+k*.3), P(i+2.98, j+.02+k*.3), hx('#d2cbb9'))
        for a in (i+.55, i+1.2, i+1.8, i+2.45):
            b = j+2.86
            poly([P(a, b-.09), P(a+.2, b), P(a, b+.09), P(a-.2, b)], hx('#8a3a2c')); poly([P(a, b-.045), P(a+.1, b), P(a, b+.045), P(a-.1, b)], hx('#3d5f86'))
        # podium tiers
        block(i+.15, j+.15, 2.7, 2.15, 0, 4, MARBLE, top=mul(MARBLE, .98))
        block(i+.3, j+.25, 2.4, 1.95, 4, 9, MARBLE, top=mul(MARBLE, 1.0))
        # cella, deep in shade behind the colonnade
        L, Rt = block(i+.62, j+.5, 1.76, 1.3, 9, 31, mul(MARBLE, .72), shd=.62)
        poly([P(i+1.3, j+1.8, 9), P(i+1.7, j+1.8, 9), P(i+1.7, j+1.8, 21), P(i+1.3, j+1.8, 21)], hx('#2e241e'))
        poly([P(i+1.34, j+1.8, 9), P(i+1.66, j+1.8, 9), P(i+1.66, j+1.8, 19), P(i+1.34, j+1.8, 19)], hx('#5a4430'))
        # columns: 4-tone cylinders with base and capital
        def column(a, b):
            p0, p1 = R(P(a, b, 9)), R(P(a, b, 31))
            cylinder(p0[0], p0[1]-2, p1[1]+3, 3, hx('#f2eee4'))
            for yy in range(p1[1]+5, p0[1]-3, 5): d.point((p0[0]-2, yy), fill=hx('#d8d2c4'))   # fluting hint
            d.rectangle([p0[0]-4, p0[1]-2, p0[0]+4, p0[1]], fill=hx('#e4dfd2')); d.line([(p0[0]+1, p0[1]-2), (p0[0]+4, p0[1]-2)], fill=hx('#bdb6a6'))
            d.rectangle([p1[0]-4, p1[1], p1[0]+4, p1[1]+2], fill=hx('#f6f3ea')); d.line([(p1[0]+1, p1[1]+2), (p1[0]+4, p1[1]+2)], fill=hx('#c4bdad'))
        for k in range(5): column(i+2.58, j+.42+k*.4)
        for k in range(7): column(i+.42+k*.36, j+2.1)
        # entablature with a red frieze
        L, Rt = block(i+.32, j+.32, 2.38, 1.9, 31, 35, MARBLE)
        Lf, Rf = faces(i+.32, j+.32, 2.38, 1.9, 32, 34)
        shade_poly(Lf, hx('#8e3528'), 1.05, .9); shade_poly(Rf, hx('#6e2a20'), 1.0, .9)
        line(Lf[3], Lf[2], hx('#c9a04a')); line(Rf[3], Rf[2], hx('#a08038'))
        # roof, pediment at the front
        i0r, j0r, wr, dr, zr, rr = i+.27, j+.27, 2.48, 2.0, 35, 10
        imr = i0r + wr/2
        left = [P(i0r, j0r, zr), P(i0r, j0r+dr, zr), P(imr, j0r+dr, zr+rr), P(imr, j0r, zr+rr)]
        right = [P(i0r+wr, j0r, zr), P(i0r+wr, j0r+dr, zr), P(imr, j0r+dr, zr+rr), P(imr, j0r, zr+rr)]
        tiles([left[1], left[0], left[3], left[2]], TERRA, 1.05); tiles([right[0], right[1], right[2], right[3]], TERRA, .82)
        ped = [P(i0r, j0r+dr, zr), P(i0r+wr, j0r+dr, zr), P(imr, j0r+dr, zr+rr)]
        shade_poly(ped, MARBLE, 1.04, .94)
        a, b, c = P(i+.45, j+2.27, 36), P(i+2.57, j+2.27, 36), P(i+1.51, j+2.27, 44)
        shade_poly([a, b, c], hx('#8e3528'), 1.0, .85)
        line(a, c, hx('#f6f2e8'), 2); line(c, b, hx('#f6f2e8'), 2); line(a, b, hx('#f6f2e8'), 2)
        for t, h in ((.32, 3), (.42, 5), (.5, 7), (.58, 5), (.68, 3)):
            q = lerp(a, b, t)
            d.rectangle([int(q[0])-1, int(q[1])-2-h, int(q[0])+1, int(q[1])-2], fill=hx('#c9a04a'))
        e = R(P(i+1.51, j+2.27, 46))
        d.polygon([(e[0]-7, e[1]-1), (e[0], e[1]+3), (e[0]+7, e[1]-1), (e[0]+3, e[1]-6), (e[0]-3, e[1]-6)], fill=hx('#c9a04a'))
        d.line([(e[0]-6, e[1]-1), (e[0]-1, e[1]-5)], fill=hx('#e8c870'))
        # steps: each tread lit, each riser shaded
        for st in range(4):
            jj = j+2.2+st*.13
            block(i+.85, jj, 1.3, .13, 0, 9-st*2.2, MARBLE, top=mul(MARBLE, 1.04), edge=False)
            Lx, _ = faces(i+.85, jj, 1.3, .13, 0, 9-st*2.2)
            line(Lx[3], Lx[2], hx('#fbf9f4'))
        # banners
        def banner(a, b, col):
            x, y = R(P(a, b))
            d.rectangle([x-2, y-6, x+2, y], fill=hx('#e4dfd2'))
            d.line([(x, y-6), (x, y-64)], fill=hx('#4a3424'), width=2)
            d.rectangle([x-8, y-62, x+8, y-38], fill=col); d.rectangle([x+3, y-62, x+8, y-38], fill=mul(col, .78))
            d.line([(x-8, y-62), (x+8, y-62)], fill=hx('#c9a04a'))
            for k in range(-7, 9, 3): d.point((x+k, y-37), fill=hx('#c9a04a'))
        banner(i+.4, j+2.62, hx('#9a3a2c')); banner(i+.68, j+2.66, hx('#3d5f86')); banner(i+2.32, j+2.62, hx('#c8a040'))
        # cypress
        x, y = R(P(i+2.75, j+2.72)); h = 62
        for k in range(h):
            t = k/h; wdt = int(7*math.sin(min(1, t*1.25)*math.pi*.9)) + 1
            for xx in range(-wdt, wdt+1):
                f = .78 + .5*(xx < 0) * (1 - abs(xx)/max(wdt, 1)) - .25*(xx > wdt/2)
                d.point((x+xx, y-k), fill=mul(hx('#3f6a3a'), f + random.uniform(-.08, .08)))
    return draw

# ---------------------------------------------------------------- units
def legionary(i, j):
    """Legionary, 3/4 view: about 7 heads tall, segmented steel armour over a red tunic, bronze helmet
    with transverse crest, big curved red scutum, pilum."""
    x, y = R(P(i, j))
    ImageDraw.Draw(SH).ellipse([x-6, y-2, x+14, y+3], fill=255)
    def draw():
        # legs (caligae sandals, bare shins)
        for lx in (-3, 2):
            d.rectangle([x+lx, y-15, x+lx+2, y-3], fill=SKIN); d.line([(x+lx+2, y-15), (x+lx+2, y-3)], fill=mul(SKIN, .78))
            d.rectangle([x+lx-1, y-3, x+lx+3, y], fill=hx('#5a3e28')); d.line([(x+lx, y-6), (x+lx+2, y-5)], fill=hx('#5a3e28'))
        # tunic skirt with leather strips
        poly([(x-5, y-21), (x+5, y-21), (x+6, y-14), (x-6, y-14)], RED)
        poly([(x+2, y-21), (x+5, y-21), (x+6, y-14), (x+2, y-14)], mul(RED, .75))
        for k in range(-5, 6, 2): d.line([(x+k, y-19), (x+k, y-14)], fill=hx('#8a6a44') if k < 2 else hx('#6a5034'))
        # torso: lorica segmentata bands
        for b in range(5):
            yy = y-22-b*2
            d.line([(x-5, yy), (x+5, yy)], fill=mul(STEEL, 1.15 - .08*b)); d.line([(x-5, yy-1), (x+5, yy-1)], fill=mul(STEEL, .92))
            d.line([(x+2, yy), (x+5, yy)], fill=mul(STEEL, .7)); d.line([(x+2, yy-1), (x+5, yy-1)], fill=mul(STEEL, .62))
        d.rectangle([x-6, y-33, x-3, y-31], fill=mul(STEEL, 1.2)); d.rectangle([x+3, y-33, x+6, y-31], fill=mul(STEEL, .8))   # shoulder plates
        d.line([(x-5, y-21), (x+5, y-21)], fill=hx('#6a4a2e'))   # belt
        d.point((x-1, y-21), fill=hx('#c9a04a')); d.point((x+1, y-21), fill=hx('#c9a04a'))
        # neck, head, helmet
        d.rectangle([x-1, y-35, x+1, y-34], fill=mul(SKIN, .85))
        d.rectangle([x-2, y-40, x+2, y-35], fill=SKIN); d.line([(x+2, y-40), (x+2, y-35)], fill=mul(SKIN, .8))
        d.point((x, y-38), fill=hx('#3a2a20')); d.point((x+2, y-38), fill=hx('#3a2a20'))
        d.rectangle([x-3, y-43, x+3, y-40], fill=BRONZE); d.line([(x-3, y-43), (x+1, y-43)], fill=mul(BRONZE, 1.3))
        d.line([(x+2, y-42), (x+3, y-40)], fill=mul(BRONZE, .7))
        d.line([(x-3, y-40), (x-3, y-37)], fill=mul(BRONZE, .85)); d.line([(x+3, y-40), (x+3, y-37)], fill=mul(BRONZE, .7))  # cheek guards
        d.line([(x-4, y-40), (x+4, y-40)], fill=mul(BRONZE, .8))   # brow / neck guard rim
        d.rectangle([x-4, y-46, x+4, y-44], fill=hx('#a8352a')); d.line([(x-4, y-46), (x+1, y-46)], fill=hx('#c85040'))
        # pilum in the right hand
        d.line([(x+8, y+1), (x+9, y-52)], fill=hx('#7a5a3a')); d.line([(x+9, y+1), (x+10, y-52)], fill=hx('#5a4028'))
        d.line([(x+9, y-52), (x+9, y-62)], fill=hx('#8a9094')); d.polygon([(x+8, y-62), (x+10, y-62), (x+9, y-66)], fill=hx('#c8ced2'))
        d.rectangle([x+6, y-28, x+9, y-24], fill=SKIN); d.line([(x+5, y-31), (x+7, y-27)], fill=mul(SKIN, .85))
        # scutum: curved, shaded across, gold edge, boss
        sx0, sx1, sy0, sy1 = x-12, x-2, y-34, y-9
        for k in range(sx0, sx1+1):
            t = (k-sx0)/(sx1-sx0)
            f = 1.15 if t < .25 else (1.0 if t < .6 else .78)
            d.line([(k, sy0 + int(2*abs(t-.5))), (k, sy1 - int(2*abs(t-.5)))], fill=mul(hx('#9a3428'), f))
        d.line([(sx0, sy0+1), (sx0, sy1-1)], fill=hx('#c9a04a')); d.line([(sx1, sy0+1), (sx1, sy1-1)], fill=hx('#8a7030'))
        d.line([(sx0+1, sy0), (sx1-1, sy0)], fill=hx('#c9a04a')); d.line([(sx0+1, sy1), (sx1-1, sy1)], fill=hx('#8a7030'))
        cx, cy = (sx0+sx1)//2, (sy0+sy1)//2
        d.ellipse([cx-2, cy-2, cx+2, cy+2], fill=hx('#b8944a')); d.point((cx-1, cy-1), fill=hx('#f0d890'))
        d.line([(cx, sy0+3), (cx, cy-3)], fill=hx('#c9a04a')); d.line([(cx, cy+3), (cx, sy1-3)], fill=hx('#c9a04a'))
        for k in (-1, 1): d.line([(cx-3, cy+k*6), (cx+3, cy+k*6)], fill=hx('#c9a04a'))
    return draw

def horse_cart(i, j):
    """Horse and two-wheeled cart, side-on to the right, loaded with grain sacks and an amphora."""
    x, y = R(P(i, j)); x -= 22
    ImageDraw.Draw(SH).polygon([(x-2, y+1), (x+60, y+3), (x+64, y-2), (x+4, y-4)], fill=255)
    def draw():
        HC = hx('#7a4a2c')
        # far legs (darker)
        for lx in (40, 52):
            d.line([(x+lx+1, y-14), (x+lx+2, y)], fill=mul(HC, .6), width=2)
        # cart wheel (far side hidden), cart bed
        # load
        block_pts = [(x+2, y-20), (x+30, y-20), (x+30, y-11), (x+2, y-11)]
        shade_poly(block_pts, WOOD, 1.05, .85)
        for k in range(4): d.line([(x+2, y-18+k*2), (x+30, y-18+k*2)], fill=mul(WOOD, .78))
        d.line([(x+2, y-20), (x+30, y-20)], fill=mul(WOOD, 1.3))
        # sacks
        for k, (sx, sy) in enumerate(((x+6, y-24), (x+14, y-25), (x+22, y-24), (x+10, y-30), (x+19, y-30))):
            d.ellipse([sx-5, sy-5, sx+5, sy+4], fill=LINEN)
            d.ellipse([sx+1, sy-3, sx+5, sy+4], fill=mul(LINEN, .8))
            d.point((sx-2, sy-3), fill=mul(LINEN, 1.1)); d.line([(sx-1, sy-5), (sx+1, sy-5)], fill=mul(LINEN, .6))
        d.ellipse([x+25, y-36, x+31, y-22], fill=hx('#b06a44')); d.line([(x+26, y-33), (x+26, y-25)], fill=hx('#cc8a60'))
        d.rectangle([x+27, y-38, x+29, y-36], fill=hx('#9a5a38'))
        # wheel: spoked, a little elliptical
        wx, wy = x+16, y-8
        d.ellipse([wx-8, wy-8, wx+8, wy+8], outline=DWOOD, width=2)
        d.ellipse([wx-7, wy-7, wx+7, wy+7], outline=mul(WOOD, 1.2))
        for k in range(6):
            a = k*math.pi/3
            d.line([(wx, wy), (wx+math.cos(a)*7, wy+math.sin(a)*7)], fill=WOOD)
        d.ellipse([wx-2, wy-2, wx+2, wy+2], fill=DWOOD)
        # shafts
        d.line([(x+30, y-14), (x+44, y-18)], fill=DWOOD, width=2)
        # horse body
        body = [(x+38, y-26), (x+56, y-27), (x+59, y-20), (x+56, y-14), (x+40, y-14), (x+36, y-19)]
        shade_poly(body, HC, 1.15, .72)
        d.line([(x+40, y-26), (x+55, y-27)], fill=mul(HC, 1.3))
        # neck + head
        neck = [(x+52, y-27), (x+57, y-38), (x+61, y-40), (x+60, y-33), (x+58, y-24)]
        shade_poly(neck, HC, 1.12, .85)
        head = [(x+57, y-40), (x+62, y-43), (x+68, y-36), (x+66, y-33), (x+60, y-34)]
        shade_poly(head, HC, 1.1, .8)
        d.point((x+62, y-39), fill=hx('#1a1210')); d.line([(x+66, y-34), (x+67, y-34)], fill=hx('#2a1a12'))
        d.line([(x+58, y-42), (x+59, y-44)], fill=mul(HC, .8)); d.point((x+60, y-44), fill=mul(HC, .8))     # ears
        for k in range(8): d.point((x+52+k*.6, y-30-k*1.3), fill=hx('#2a1a12')); d.point((x+53+k*.6, y-29-k*1.3), fill=hx('#2a1a12'))  # mane
        # tail
        d.line([(x+37, y-24), (x+33, y-14)], fill=hx('#2a1a12'), width=2)
        # near legs with hooves
        for lx in (39, 51):
            d.line([(x+lx, y-15), (x+lx, y-2)], fill=mul(HC, .95), width=2)
            d.line([(x+lx+1, y-15), (x+lx+1, y-2)], fill=mul(HC, .75))
            d.rectangle([x+lx-1, y-2, x+lx+2, y], fill=hx('#2a1a12'))
        # harness
        d.line([(x+44, y-26), (x+44, y-14)], fill=hx('#5a3a22')); d.line([(x+52, y-27), (x+58, y-24)], fill=hx('#5a3a22'))
    return draw

# ---------------------------------------------------------------- render
def render(maker, w=1, seed=1, units=False):
    global img, d, SH, OX, OY
    random.seed(seed); np.random.seed(seed)
    Wd, Ht = 80*w + 240, 52*w + 300
    OX, OY = Wd//2, 220
    img = Image.new('RGBA', (Wd, Ht), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    SH = Image.new('L', (Wd, Ht), 0)
    fn = maker(0, 0)
    # soft ground shadow: blurred, multiplied in
    sm = SH.filter(ImageFilter.GaussianBlur(SHADOW_BLUR))
    shadow = Image.new('RGBA', (Wd, Ht), (46, 38, 52, 0)); shadow.putalpha(sm.point(lambda v: int(v*SHADOW_A)))
    img = Image.alpha_composite(img, shadow); d = ImageDraw.Draw(img)
    fn()
    if units:   # dark rim round the silhouette keeps units readable at any zoom
        a = img.split()[3].point(lambda v: 255 if v > 200 else 0)
        rim = a.filter(ImageFilter.MaxFilter(3))
        under = Image.new('RGBA', img.size, (34, 26, 22, 0)); under.putalpha(rim.point(lambda v: int(v*.85)))
        img = Image.alpha_composite(under, img)
    return img.crop(img.getbbox())
