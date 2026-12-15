"""Previous pixel-art fixes approved by Warren 2026-12-15 (art thread, art/old-style-src/): grid-plane banners
(gate, forts, Senate, warehouse sign, prefecture flag), new trees, carts drawn on the map grid in 4 facings,
port and wharf blended into the shore with a quarry-style port crane, and a small roofed well.
Imported by make_sprites.py while it runs: MS is make_sprites' own namespace, patched in place."""
import sys
MS = sys.modules['__main__']
# ======== from art/old-style-src/banners_old.py
"""Previous-style art (main branch make_sprites.py): banners drawn ON the map grid (Warren 2026-12-15).
Gate tower banners lie flat on the tower's front face; fort emblem panels lie flat on the front wall;
the fort standard hangs from a crossbar that runs along the grid, so its cloth faces the same way as the walls."""
import sys, math
from PIL import Image, ImageDraw
P, R, hx, ln, poly = MS.P, MS.R, MS.hx, MS.ln, MS.poly
K = MS.TS*MS.TK/MS.TC          # screen slope of a line running along i (down to the right)

def sheared(fn, w, h, x0, y0):
    """Draw fn(dd, cx, cy) on a small upright canvas, then lay it on an i-running face: each column drops by K per px."""
    t = Image.new('RGBA', (w, h), (0, 0, 0, 0)); keep = MS.d; MS.d = ImageDraw.Draw(t)
    try: fn(MS.d, w//2, h//2)
    finally: MS.d = keep
    px = t.load()
    for x in range(w):
        for y in range(h):
            c = px[x, y]
            if c[3] > 0: MS.d.point((x0 + x, y0 + y + round(K*(x - w/2))), fill=c[:3])

def face_banner(i0, i1, jp, z1, z0, emb=None, col=None, tail=True):
    """Cloth flat in the plane j = jp, from i0 to i1, hanging from z1 down to z0 (swallowtail at the bottom)."""
    RED, EMB, DRK = col or MS.RED, MS.EMB, MS.DRK
    im_ = (i0 + i1)/2; zn = z0 + (z1 - z0)*.22 if tail else z0
    pts = [P(i0, jp, z1), P(i1, jp, z1), P(i1, jp, z0), P(im_, jp, zn), P(i0, jp, z0)]
    poly(pts, RED)
    ln(P(i0, jp, z1), P(i1, jp, z1), EMB)                                   # gold top hem
    ln(P(i1, jp, z1), P(i1, jp, z0), DRK)                                   # shaded edge
    ln(P(i0 - .03, jp, z1 + .6), P(i1 + .03, jp, z1 + .6), hx('#4a3020'))     # crossbar along the grid
    if emb is not None:
        c = R(P(im_, jp, (z1 + z0)/2 + 1))
        sheared(lambda dd, x, y: MS.emblem(x, y, emb), 11, 11, c[0] - 5, c[1] - 5)
    else:
        MS.px(P(im_, jp, (z1 + z0)/2 + 1), EMB)

# ---- gate: replace the screen-aligned tower banners
gsrc = MS.inspect.getsource(MS.gate_tunnel) if hasattr(MS, 'inspect') else None
import inspect
gsrc = inspect.getsource(MS.gate_tunnel)
old = """        for uu in (0, .8):
            x, y = R(Q(uu+.1, .8, TZ-3))
            d.rectangle([x-2, y, x+2, y+6], fill=hx('#b8322a'), outline=hx('#6a1a14')); d.point((x, y+3), fill=hx('#e8b923'))"""
new = """        for uu in (0, .8):
            if sw: face_banner(i+.36, i+.64, j+uu+.2, TZ-3, TZ-12)          # wide front face of the tower
            else: face_banner(i+uu+.03, i+uu+.17, j+.8, TZ-3, TZ-12)         # narrow front face of the tower"""
assert old in gsrc; gsrc = gsrc.replace(old, new)
ns = MS.__dict__; ns['face_banner'] = face_banner; exec(gsrc, ns)

# ---- fort: emblem panel flat on the front wall, standard on a crossbar along the grid
fsrc = inspect.getsource(MS.stone_fort)
old = """        c = P(i+.85, j+2.92, 7); x, y = R(c)
        d.rectangle([x-4, y-5, x+4, y+5], fill=RED, outline=EMB); emblem(x, y, cav)"""
new = """        face_banner(i+.66, i+1.04, j+2.92, 12, 2, emb=cav, tail=False)"""
assert old in fsrc; fsrc = fsrc.replace(old, new); exec(fsrc, ns)
def banner_pole(i, j, cav, h=44):
    p = P(i, j); ln(p, (p[0], p[1]-h), hx('#4a3020')); ln((p[0]+1, p[1]), (p[0]+1, p[1]-h), hx('#8a6a3a'))
    x, y = R((p[0], p[1]-h))
    MS.d.polygon([(x-5, y-2), (x, y+1), (x+5, y-2), (x+2, y-5), (x-2, y-5)], fill=MS.EMB, outline=hx('#8a6a10'))   # gold eagle
    zt = (h - 4)/MS.ZS
    face_banner(i - .26, i + .26, j, zt, zt - 14, emb=cav)
ns['banner_pole'] = banner_pole

# ---- Senate: the three banners on poles hang flat on the grid (cloth in the plane j = b, crossbar along i)
def senate_banner(a, b, col, dark):
    MS.mbox(a-.06, b-.06, .12, .12, 0, 4)
    p = P(a, b, 4); zt = 4 + 30/MS.ZS
    ln(p, P(a, b, zt + 1), hx('#4a3020')); MS.px(P(a, b, zt + 2), MS.EMB)
    face_banner(a - .14, a + .14, b, zt - .5, zt - 10.5, col=hx(col), tail=False)
    ln(P(a - .09, b, zt - 5), P(a + .09, b, zt - 5), hx('#f4e08a'))
ns['senate_banner'] = senate_banner

# ---- warehouse: the blue sign board lies flat in the plane j = const, like the walls of the yard
wsrc = inspect.getsource(MS.warehouse3)
old = """        bx, by = R((b0[0], b0[1]-14)); d.rectangle([bx-5, by-3, bx+5, by+1], fill=hx('#2f5fa8'), outline=hx('#1a3560'))"""
new = """        zt = 14/ZS
        poly([P(i+2.71, j+2.9, zt+3), P(i+3.09, j+2.9, zt+3), P(i+3.09, j+2.9, zt-1), P(i+2.71, j+2.9, zt-1)], hx('#2f5fa8'), hx('#1a3560'))
        ln(P(i+2.78, j+2.9, zt+1), P(i+3.02, j+2.9, zt+1), hx('#9cc0ee'))"""
assert old in wsrc; wsrc = wsrc.replace(old, new); exec(wsrc, ns)

# ---- prefecture: the red flag on the tower and the small blue sign lie on the grid
psrc = inspect.getsource(MS.prefecture1)
old = "d.rectangle([t[0]+1, t[1]-7, t[0]+4, t[1]-4], fill=hx('#c0392b'))"
new = "poly([P(i+.51, j+.5, 35+7/ZS), P(i+.66, j+.5, 35+7/ZS), P(i+.66, j+.5, 35+4/ZS), P(i+.51, j+.5, 35+4/ZS)], hx('#c0392b'))"
assert old in psrc; psrc = psrc.replace(old, new)
old = "p = R(P(i+.95, j+.45)); d.rectangle([p[0]-1, p[1]-4, p[0]+2, p[1]], fill=hx('#3b7fc4'), outline=hx('#22507e'))"
new = "poly([P(i+.95, j+.38, 0), P(i+.95, j+.52, 0), P(i+.95, j+.52, 4.5), P(i+.95, j+.38, 4.5)], hx('#3b7fc4'), hx('#22507e'))"
assert old in psrc; psrc = psrc.replace(old, new); exec(psrc, ns)


# ======== from art/old-style-src/trees_old.py
"""New trees in the PREVIOUS pixel style (Warren 2026-12-15, refs: clustered leafy isometric trees, tiered firs).
Same recipe as the Senate/villa cypress: dark outline, light left side, darker right side, leaf speckles."""
import sys, random, math
P, R, hx, ln, poly, px = MS.P, MS.R, MS.hx, MS.ln, MS.poly, MS.px
OUT, DK, MID, LT, HI = hx('#1f4428'), hx('#2f6b3a'), hx('#3f8a4a'), hx('#56a35a'), hx('#7cc070')

def blob(x, y, r, pal=None, ry=None):
    """One leafy cluster: outlined ball, light upper left, shade lower right, leaf speckles."""
    o, dk, md, lt, hi = pal or (OUT, DK, MID, LT, HI); ry = ry or r*.9
    MS.d.ellipse([x-r, y-ry, x+r, y+ry], fill=md, outline=o)
    MS.d.ellipse([x-r*.2, y-ry*.1, x+r*.9, y+ry*.85], fill=dk)
    MS.d.ellipse([x-r*.8, y-ry*.85, x+r*.25, y+ry*.2], fill=lt)
    MS.d.ellipse([x-r*.6, y-ry*.7, x-r*.15, y-ry*.25], fill=hi)
    for _ in range(int(r*r*.35)):                       # leaves: little dark ticks with a light pixel above
        a = random.random()*2*math.pi; rr = math.sqrt(random.random())*(r-1.2)
        qx, qy = x + math.cos(a)*rr, y + math.sin(a)*rr*ry/r
        MS.d.point((round(qx), round(qy)), fill=o if random.random() < .35 else dk)
        if random.random() < .5: MS.d.point((round(qx)-1, round(qy)-1), fill=lt)
    MS.d.arc([x-r, y-ry, x+r, y+ry], 0, 360, fill=o)

def trunk(x, y, h, w=2):
    for k in range(w): ln((x+k, y), (x+k, y-h), hx('#5a3a22') if k else hx('#7a5230'))
    ln((x+w, y), (x+w, y-h), hx('#3a2418'))

def broadleaf(i, j, s=1.0, seed=0):
    """Oak-like tree: thick trunk with two branches, crown of 6 clusters."""
    x, y = R(P(i, j)); H = 13*s
    MS.shadow_ell((x+2, y-3), 9*s, 3.5*s, 14*s)
    def draw():
        random.seed(seed)
        trunk(x-1, y, H+4, 3)
        ln((x, y-H+2), (x-5*s, y-H-4*s), hx('#5a3a22')); ln((x+1, y-H+1), (x+5*s, y-H-3*s), hx('#5a3a22'))
        cy = y - H - 9*s
        for (dx, dy, r) in ((-6, 2, 6), (6, 2, 6), (0, 4, 6.5), (-4, -5, 6.5), (5, -4, 6), (0, -9, 6)):
            blob(x + dx*s + random.uniform(-.6, .6), cy + dy*s, r*s)
    return draw

def roundtree(i, j, s=1.0, seed=0):
    """Lime-like tree: straight trunk, one big round crown with two side clusters."""
    x, y = R(P(i, j)); H = 12*s
    MS.shadow_ell((x+2, y-3), 8*s, 3*s, 12*s)
    def draw():
        random.seed(seed)
        trunk(x-1, y, H+3, 2)
        cy = y - H - 8*s
        blob(x-6*s, cy+4*s, 5*s); blob(x+6*s, cy+3*s, 5*s); blob(x, cy, 9*s)
    return draw

def fir(i, j, s=1.0, seed=0):
    """Tiered fir: four stacked cones, lit left half, shaded right half, snow-free tips."""
    x, y = R(P(i, j)); H = 34*s
    MS.shadow_ell((x+2, y-3), 6*s, 2.5*s, 16*s)
    def draw():
        random.seed(seed)
        trunk(x-1, y, 6*s, 2)
        tiers = 4
        for k in range(tiers):
            yb = y - 4*s - k*7*s; yt = yb - 13*s + k*1*s; w = (9 - k*1.8)*s
            pts = [(x, yt), (x+w, yb), (x+w*.5, yb+1.5), (x, yb), (x-w*.5, yb+1.5), (x-w, yb)]
            poly(pts, DK, OUT)
            poly([(x, yt), (x-w, yb), (x-w*.5, yb+1.5), (x, yb)], MID)
            poly([(x, yt+1), (x-w*.55, yb-1), (x-w*.3, yb-1)], LT)
            for _ in range(int(w*2)):
                qx = x + random.uniform(-w*.8, w*.8); qy = yb - random.uniform(0, (yb-yt)*.7)*(1 - abs(qx-x)/w)
                px((qx, qy), OUT if qx > x else DK)
            poly(pts, None, OUT)
    return draw

def bush(i, j, s=1.0, seed=0, flowers=False):
    x, y = R(P(i, j))
    MS.shadow_ell((x+1, y-1), 6*s, 2.2*s, 4*s)
    def draw():
        random.seed(seed)
        blob(x-3*s, y-4*s, 4*s); blob(x+3*s, y-4*s, 4*s); blob(x, y-6*s, 4.5*s)
        if flowers:
            for _ in range(7): MS.d.point((round(x + random.uniform(-6, 6)*s), round(y - random.uniform(3, 9)*s)), fill=random.choice((hx('#f4f1ea'), hx('#f0d860'))))
    return draw

NEW = [('broadleaf', lambda i, j: broadleaf(i+.5, j+.5, 1, 1)), ('fir', lambda i, j: fir(i+.5, j+.5, 1, 2)),
       ('cypress', lambda i, j: MS.cypress(i+.5, j+.5, 30)), ('round tree', lambda i, j: roundtree(i+.5, j+.5, 1, 3)),
       ('bush', lambda i, j: bush(i+.5, j+.5, 1, 4)), ('flower bush', lambda i, j: bush(i+.5, j+.5, 1, 5, True))]


# ======== from art/old-style-src/carts_old.py
"""Carts redrawn ON the map grid in the previous pixel style (Warren 2026-12-15): box, wheels, shafts and the
ox or horse are all built from grid points, so a cart going along a road lines up with the road in 4 facings."""
import sys, math, random
P, R, hx, ln, poly, px, sh = MS.P, MS.R, MS.hx, MS.ln, MS.poly, MS.px, MS.sh
FACE = {'e': (1, 0), 'w': (-1, 0), 's': (0, 1), 'n': (0, -1)}
WOOD, WOODD, OUTL = hx('#9a6a3e'), hx('#6e4a2a'), hx('#4a2e1c')
ZPT = MS.TT / MS.ZS               # z units per tile

def grid_cart(i, j, facing='e', f=0, horse=False, load='grain'):
    ux, uy = FACE[facing]; vx, vy = -uy, ux
    Q = lambda a, b, z=0: P(i + ux*a + vx*b, j + uy*a + vy*b, z)
    depth = lambda a, b: (ux*a + vx*b)*MS.TS + (uy*a + vy*b)*MS.TC        # bigger = nearer the viewer
    def box(a0, a1, b0, b1, z0, z1, col, ol=OUTL):
        faces = [((a1, b0), (a1, b1), (1, 0)), ((a0, b1), (a0, b0), (-1, 0)), ((a0, b1), (a1, b1), (0, 1)), ((a1, b0), (a0, b0), (0, -1))]
        for (p0, p1, n) in faces:
            if depth(*n) <= 0: continue
            lit = .92 if (ux*n[0] + vx*n[1]) > 0 else .78     # +i faces get the light, like the buildings
            poly([Q(*p0, z0), Q(*p1, z0), Q(*p1, z1), Q(*p0, z1)], sh(col, lit), ol)
        poly([Q(a0, b0, z1), Q(a1, b0, z1), Q(a1, b1, z1), Q(a0, b1, z1)], sh(col, 1.08), ol)
    def wheel(a, b, r=.085):
        rz = r*ZPT; zc = rz
        pts = [Q(a + r*math.cos(t), b, zc + rz*math.sin(t)) for t in [k*math.pi/8 for k in range(16)]]
        poly(pts, hx('#5a3a22'), hx('#2a1810'))
        ang = f*math.pi/4
        for s in (0, math.pi/2):
            ln(Q(a + r*.8*math.cos(ang+s), b, zc + rz*.8*math.sin(ang+s)), Q(a - r*.8*math.cos(ang+s), b, zc - rz*.8*math.sin(ang+s)), hx('#c9a26b'))
        px(Q(a, b, zc), hx('#2a1810'))
    # ---- shadow on the ground
    MS.sd.polygon([R(Q(-.32, -.14)), R(Q(.5, -.1)), R(Q(.5, .1)), R(Q(-.32, .14))], fill=255)
    W = .11                                           # half width of the cart
    def cart():
        near = 1 if depth(0, 1) > 0 else -1           # which side's wheel is nearer us
        wheel(-.14, -near*(W+.02))
        box(-.3, .02, -W, W, 2.5, 5, WOOD)               # cart bed
        # load
        if load == 'grain':
            pts = [Q(a, b, 5 + 4*(1 - (a+.14)**2/.03 - b*b/.012)) for a, b in ((-.28, 0), (-.14, -.09), (0, 0), (-.14, .09))]
            poly([Q(-.28, 0, 5), Q(-.14, -.09, 5), Q(0, 0, 5), Q(-.14, .09, 5)], hx('#e9bd45'), hx('#a07d22'))
            poly([Q(-.26, 0, 5), Q(-.14, -.07, 5), Q(-.14, 0, 8.5), Q(-.14, .07, 5)], hx('#f2cf5c'))
            poly([Q(-.02, 0, 5), Q(-.14, -.07, 5), Q(-.14, 0, 8.5), Q(-.14, .07, 5)], hx('#d4a530'))
        elif load == 'stone':
            for (a, b) in ((-.22, -.05), (-.08, -.05), (-.22, .05), (-.08, .05)): box(a-.06, a+.06, b-.045, b+.045, 6, 8.5, hx('#e4ddd0'), hx('#8a8478'))
            box(-.18, -.06, -.045, .045, 8.5, 11, hx('#e4ddd0'), hx('#8a8478'))
        elif load == 'iron':
            for k, (a, b) in enumerate(((-.22, -.04), (-.08, .04), (-.15, 0), (-.06, -.05))):
                c = R(Q(a, b, 7.5 + (k == 2)*2)); MS.d.ellipse([c[0]-2, c[1]-2, c[0]+2, c[1]+1], fill=hx('#7a4434') if k % 2 else hx('#5a3a33'), outline=hx('#2a1a18')); MS.d.point((c[0]-1, c[1]-1), fill=hx('#c0603a'))
        elif load == 'fish':
            box(-.26, -.02, -.08, .08, 6, 9, hx('#b8874f'), hx('#6b4528'))
            for (a, b) in ((-.2, -.03), (-.12, .03), (-.07, -.02)): ln(Q(a, b, 9.2), Q(a+.05, b, 9.6), hx('#c9d6dc'))
        elif load == 'tools':
            box(-.26, -.04, -.08, .08, 6, 9, hx('#9a6a3e'), hx('#4a2e1c'))
            for (a, b) in ((-.2, -.04), (-.14, .03), (-.08, -.01)): ln(Q(a, b, 9), Q(a, b, 14), hx('#c9a26b')); px(Q(a, b, 14.5), hx('#8a8f96'))
        elif load == 'weapons':
            for k, b in enumerate((-.05, 0, .05)): ln(Q(-.26, b, 7), Q(.02, b, 13), hx('#6b4528')); px(Q(.03, b, 13.5), hx('#c9ced4'))
            c = R(Q(-.12, W, 9)); MS.d.ellipse([c[0]-3, c[1]-3, c[0]+3, c[1]+3], fill=hx('#b8322a'), outline=hx('#5a1410')); MS.d.point(c, fill=hx('#e8b923'))
        elif load == 'baggage':
            box(-.27, -.12, -.08, .08, 6, 9.5, hx('#8a5a30'))
            ln(Q(-.27, -.08, 8), Q(-.12, -.08, 8), hx('#e0b040')) if depth(0, -1) > 0 else ln(Q(-.27, .08, 8), Q(-.12, .08, 8), hx('#e0b040'))
            box(-.1, -.02, -.08, .08, 6, 9, hx('#b8322a'), hx('#5a1410'))      # rolled blanket
            c = R(Q(-.06, 0, 11)); MS.d.ellipse([c[0]-2, c[1]-2, c[0]+2, c[1]+2], fill=hx('#c8703a'), outline=hx('#6b3418'))   # pot
        elif load == 'caravan':
            for (a, b) in ((-.24, -.05), (-.24, .05), (-.15, 0)):
                c = R(Q(a, b, 6)); MS.d.ellipse([c[0]-2, c[1]-6, c[0]+2, c[1]], fill=hx('#c8673a'), outline=hx('#7a3b20'))
            box(-.1, -.01, -.07, .07, 6, 9, hx('#b8874f'), hx('#6b4528'))
        wheel(-.14, near*(W+.02))
    def animal():
        bob = f % 2
        col, dark = (hx('#9a5a30'), OUTL) if horse else (hx('#8b5a3a'), hx('#4a2e1c'))
        a0, a1 = .08, .34; b = .045; z0, z1 = 3.5 + bob*.5, 7.5 + bob*.5
        # shafts from the cart to the animal's sides
        for s in (-1, 1): ln(Q(.02, s*.07, 4), Q(a0 + .1, s*b, 5.5), hx('#5a3a22'))
        legs = [(a0+.04, -b*.7), (a0+.04, b*.7), (a1-.04, -b*.7), (a1-.04, b*.7)]
        legs.sort(key=lambda t: depth(*t))
        def leg(a, b_, k):
            lift = 1.5 if (k % 2) == (f % 2) else 0
            ln(Q(a, b_, z0), Q(a + (.02 if lift else 0), b_, lift), dark)
        far = [l for l in legs if depth(*l) <= depth((a0+a1)/2, 0)]; nearl = [l for l in legs if l not in far]
        for k, l in enumerate(far): leg(*l, k)
        box(a0, a1, -b, b, z0, z1, col, dark)                              # body
        if horse:
            box(a1 - .05, a1 + .02, -.025, .025, z1 - 1, z1 + 4, col, dark)  # neck
            box(a1 - .02, a1 + .09, -.025, .025, z1 + 2, z1 + 4.5, col, dark)  # head
            ln(Q(a1 - .05, 0, z1 + 4.5), Q(a1 - .1, 0, z1 + 1), hx('#2a1810'))   # mane
            px(Q(a1 + .05, 0, z1 + 4), hx('#1a1010'))
        else:
            box(a1 - .02, a1 + .08, -.035, .035, z1 - 3, z1 - .5, hx('#7a4b2e'), dark)   # ox head, low
            for s in (-1, 1): px(Q(a1 + .01, s*.05, z1), hx('#efe6d2'))
            box(a1 - .08, a1 - .04, -b*1.1, b*1.1, z1, z1 + 1, hx('#5a3a22'))   # yoke
        ln(Q(a0, 0, z1 - 1), Q(a0 - .04, 0, z0 - 1), hx('#2a1810'))            # tail
        for k, l in enumerate(nearl): leg(*l, k + 2)
    def draw():
        if depth(1, 0) > 0: cart(); animal()          # animal nearer us: draw it last
        else: animal(); cart()
    return draw

KINDS = [('cart (grain)', 'cart', False, 'grain'), ('stonecart', 'stonecart', False, 'stone'), ('ironcart', 'ironcart', False, 'iron'),
         ('fishcart', 'fishcart', False, 'fish'), ('toolscart', 'toolscart', False, 'tools'), ('weaponscart', 'weaponscart', False, 'weapons'),
         ('baggage (settlers)', 'baggage', True, 'baggage'), ('caravan (trader)', 'caravan', True, 'caravan')]


# ======== from art/old-style-src/port_old.py
"""Port in the previous style without its own water square (Warren 2026-12-15): the quay front meets a strip of
wet sand, then the map's own river shows through, so it blends with the shoreline."""
import sys, inspect
src = inspect.getsource(MS.port)
old = """        poly([P(i, j+1.5), P(i+3, j+1.5), P(i+3, j+3), P(i, j+3)], hx('#3f86bd'))     # deep water
        for k in range(14):
            x, y = R(P(i+random.uniform(.1, 2.9), j+random.uniform(1.8, 2.95))); d.line([(x, y), (x+3, y)], fill=hx('#7cbbe3'))
        poly([P(i, j), P(i+3, j), P(i+3, j+1.5), P(i, j+1.5)], hx('#c9b48a'), hx('#8f7a50'))   # shore"""
new = """        # sand under and in front of the quay, fading to wet sand; the river itself comes from the map
        for k, col in enumerate(('#c9b48a', '#c2ac82', '#b8a27a', '#a8946e')):
            j0_ = j + 1.85 + k*.05
            poly([P(i, j0_), P(i+3, j0_), P(i+3, j0_+.06), P(i, j0_+.06)], hx(col))
        for _ in range(40):
            x, y = R(P(i+random.uniform(.05, 2.95), j+random.uniform(1.86, 2.05))); d.point((x, y), fill=random.choice((hx('#8f7a50'), hx('#d8c8a0'), hx('#9a9484'))))"""
assert old in src; src = src.replace(old, new)
# crane: quarry-style A-frame with legs on the grid, jib out over the water, big treadwheel on posts beside it
a = src.index("        # treadwheel crane (right)")
b = src.index("        # amphorae and bales on the quay")
crane = """        # crane like the quarry's, turned to run NNE-SSW (Warren 2026-12-15): the big treadwheel stands in the
        # plane i = const so its rim runs along the map's j axis; the A-frame legs spread along j too; the jib
        # reaches out along +j over the river and lifts a wooden crate (a real box on the grid)
        WI, WJ, WZ, WR = i+2.72, j+.62, Z+14, .38
        rz = WR*TT/ZS; DEP = .16
        ring = lambda rr, o: [P(WI + o, WJ + rr*math.cos(t), WZ + rr/WR*rz*math.sin(t)) for t in [k*math.pi/32 for k in range(64)]]
        for o in (-DEP-.1, .1):                                    # posts either side, feet on the grid
            ln(P(WI+o, WJ-.08, Z), P(WI+o, WJ, WZ), hx('#5a3a22')); ln(P(WI+o, WJ+.08, Z), P(WI+o, WJ, WZ), hx('#5a3a22'))
        d.line([R(q) for q in ring(WR, -DEP)] + [R(ring(WR, -DEP)[0])], fill=hx('#3a2418'), width=2)
        for k in range(64):
            t = k*math.pi/32
            ln(P(WI-DEP, WJ + WR*math.cos(t), WZ + rz*math.sin(t)), P(WI, WJ + WR*math.cos(t), WZ + rz*math.sin(t)), hx('#a8743f') if k % 4 else hx('#5a3a22'))
        ln(P(WI-DEP-.08, WJ, WZ), P(WI+.08, WJ, WZ), hx('#2b1f18'))
        for k in range(8):
            t = k*math.pi/4
            d.line([R(P(WI, WJ, WZ)), R(P(WI, WJ + WR*.88*math.cos(t), WZ + rz*.88*math.sin(t)))], fill=hx('#7c5230'), width=2)
        d.line([R(q) for q in ring(WR, 0)] + [R(ring(WR, 0)[0])], fill=hx('#3a2418'), width=2)
        d.line([R(q) for q in ring(WR*.92, 0)] + [R(ring(WR*.92, 0)[0])], fill=hx('#b07a44'))
        CI = i+2.25
        fa, fb = P(CI, j+.75, Z), P(CI, j+1.35, Z); top = P(CI, j+1.05, Z+34)
        ln(fa, top, hx('#6b4528')); ln(fb, top, hx('#6b4528'))
        ln((fb[0]+1, fb[1]), (top[0]+1, top[1]), hx('#9a6a3e'))
        ln(lerp(fa, top, .45), lerp(fb, top, .45), hx('#6b4528'))
        jib = P(CI, j+2.45, Z+36)
        ln(top, jib, hx('#5a3a22')); ln((top[0], top[1]+1), (jib[0], jib[1]+1), hx('#8b5a3a'))
        c = R(jib); d.ellipse([c[0]-2, c[1]-2, c[0]+2, c[1]+2], outline=hx('#3a2418'))
        ln(P(WI, WJ, WZ), top, hx('#3a2418'))
        ln(jib, P(CI, j+2.45, 12), hx('#3a2418'))
        for (a0, b0) in ((-.07, -.07), (.07, -.07), (-.07, .07), (.07, .07)): ln(P(CI, j+2.45, 12), P(CI+a0, j+2.45+b0, 9.5), hx('#3a2418'))
        wall_box(CI-.08, j+2.37, .16, .16, 4, 9.5, 'wood', top='#b8874f', band=False)   # the crate
        cc = R(P(CI, j+2.53, 6.7)); d.line([(cc[0]-2, cc[1]), (cc[0]+2, cc[1]+1)], fill=hx('#5a3a22'))
"""
src = src[:a] + crane + src[b:]
MS.__dict__['lerp'] = MS.lerp; import math as _m; MS.__dict__.setdefault('math', _m)
exec(src, MS.__dict__)


# ======== from art/old-style-src/wharf_old.py
"""Wharf in the previous style without its own water square (Warren 2026-12-15): sand under the back of the deck
fading to wet sand, then the map's own river under the piles and the jetty."""
import sys, inspect
src = inspect.getsource(MS.wharf)
old = """        poly([P(i, j+.9), P(i+2, j+.9), P(i+2, j+2), P(i, j+2)], hx('#4a8fc4'))     # water
        for k in range(8):
            x, y = R(P(i+random.uniform(.1, 1.9), j+random.uniform(1.2, 1.95))); d.line([(x, y), (x+3, y)], fill=hx('#7cbbe3'))
        poly([P(i, j), P(i+2, j), P(i+2, j+.9), P(i, j+.9)], hx('#c9b48a'), hx('#8f7a50'))   # shore"""
new = """        poly([P(i, j), P(i+2, j), P(i+2, j+.8), P(i, j+.8)], hx('#c9b48a'))                 # sand under the deck
        for k, col in enumerate(('#c2ac82', '#b8a27a', '#a8946e')):                              # fading to wet sand
            j0_ = j + .8 + k*.07
            poly([P(i, j0_), P(i+2, j0_), P(i+2, j0_+.08), P(i, j0_+.08)], hx(col))
        for _ in range(30):
            x, y = R(P(i+random.uniform(.05, 1.95), j+random.uniform(.6, 1.0))); d.point((x, y), fill=random.choice((hx('#8f7a50'), hx('#d8c8a0'), hx('#9a9484'))))"""
assert old in src; src = src.replace(old, new); exec(src, MS.__dict__)


# ======== from art/old-style-src/well_old.py
"""Well in the previous style with a small house-like roof (Warren 2026-12-15): two posts on the grid,
a low gabled tile roof like a tiny house (ridge along the grid), a windlass beam and a bucket on its rope."""
import sys, inspect
src = inspect.getsource(MS.well)
old = """        for k in (-7, 7): d.line([(x+k, y-5), (x+k, y-16)], fill=hx('#6b4a2e'))
        poly([(x-9, y-16), (x+9, y-16), (x, y-21)], hx('#c9673d'), hx('#7a3b20'))
        d.line([(x, y-16), (x, y-11)], fill=hx('#3a2418')); d.rectangle([x-1, y-11, x+1, y-9], fill=hx('#7c5230'))"""
new = """        # posts on the grid at either side of the well, windlass beam between them, then a small gabled roof
        for a in (.26, .74):
            ln(P(i+a, j+.5, 4), P(i+a, j+.5, 15), hx('#4a2e1c')); ln(P(i+a+.03, j+.5, 4), P(i+a+.03, j+.5, 15), hx('#8a6040'))
        ln(P(i+.26, j+.5, 11), P(i+.74, j+.5, 11), hx('#5a3a22'))
        ln(P(i+.5, j+.5, 11), P(i+.5, j+.5, 6), hx('#3a2418'))
        b = R(P(i+.5, j+.5, 6)); d.rectangle([b[0]-1, b[1], b[0]+1, b[1]+2], fill=hx('#7c5230'))
        gable_i(i+.2, j+.3, .6, .4, 15, 3, col=hx('#c9673d'), wall=WD)"""
assert old in src; src = src.replace(old, new); exec(src, MS.__dict__)
