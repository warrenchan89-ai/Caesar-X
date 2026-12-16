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
            for zc, rr in ((5.6, .11), (6.6, .1)):                       # two shields lying flat on the cart bed
                ring = [Q(-.14 + rr*math.cos(t), rr*math.sin(t), zc) for t in [k*math.pi/12 for k in range(24)]]
                MS.d.polygon([R(p) for p in ring], fill=hx('#b8322a'), outline=hx('#5a1410'))
            MS.d.line([R(Q(-.14 - .07, 0, 6.6)), R(Q(-.14 + .07, 0, 6.6))], fill=hx('#e8b923'))
            MS.d.line([R(Q(-.14, -.07, 6.6)), R(Q(-.14, .07, 6.6))], fill=hx('#e8b923'))
            MS.d.point(R(Q(-.14, 0, 6.6)), fill=hx('#f4d56a'))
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


# ======== batch 2 (Warren 2026-12-16): rounded war elephant, pyramid roofs with all 4 slopes, mine heap + ore cart on the grid
import inspect
SRC = r'''
def elephant3d_draw(ci, cj, u, f=0, fight=False):
    import numpy as np, math
    ux, uy = u; vx, vy = -uy, ux
    KA, KZ = 1.15, 1.1
    ZT = KZ * ZS / TT                     # z units -> tiles
    def Q(a, b, z=0): return P(ci + (ux*a + vx*b) * KA, cj + (uy*a + vy*b) * KA, z * KZ)
    def dep(a, b): return Q(a, b)[1]
    SK = math.sqrt(1 - TK * TK)
    def depth(a, b, z): return (Q(a, b)[1] - Q(0, 0)[1]) / (TT * TK) * SK + z * ZT * TK
    rear = 3 if fight and f >= 2 else 0
    st = f % 2
    GREY = [hx('#a39e97'), hx('#8a857f'), hx('#706b65'), hx('#56524d')]
    PUR = [hx('#8a44ad'), hx('#6a2c8a'), hx('#55206f'), hx('#43195a')]
    GOLD = hx('#d8a842'); OUT = hx('#3c3834')
    W, H = img.size
    zb = np.full((H, W), -1e9); col = np.zeros((H, W, 3), np.uint8); hit = np.zeros((H, W), bool)
    L = np.array([-.55, -.45, .7]); L = L / np.linalg.norm(L)       # light from upper left (screen), above
    def splat(cx, cy, cz, r, pal, rz=None, trim=None, flat=None, rb=None):
        # sphere / ellipsoid centred at (a=cx, b=cy, z=cz z-units), radius r tiles (rz tiles vertical)
        rz = r if rz is None else rz
        n = max(12, int(r * KA * TT * 7))
        th = np.linspace(0, math.pi, n)[:, None]; ph = np.linspace(0, 2 * math.pi, 2 * n)[None, :]
        nx, ny, nz = np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th) * np.ones_like(ph)
        if flat is not None:   # thin disc: flat[0] = axis ('b'), flat[1] = thickness factor
            ny = ny * flat
        a = cx + nx * r; b = cy + ny * (rb if rb is not None else r); z = cz + nz * rz / ZT
        # world normal -> screen light: grid direction (a,b) to world i,j
        wi = ux * nx + vx * ny; wj = uy * nx + vy * ny
        sxn = wi * TC - wj * TS; syn = (wi * TS + wj * TC)     # screen-x part, depth-ish part
        lam = np.clip(sxn * L[0] + (-nz) * L[1] * 0 + nz * L[2] + syn * .25 - (nz < 0) * .3, -1, 1)
        lam = sxn * L[0] + nz * .75 + syn * .15
        tone = np.digitize(-lam, [-.55, -.05, .4])
        I = ci + (ux * a + vx * b) * KA; J = cj + (uy * a + vy * b) * KA
        X = OX + (I * TC - J * TS) * TT; Y = OY + (I * TS + J * TC) * TT * TK - z * KZ * ZS
        Dp = ((I * TS + J * TC) * TT * TK - (ci * TS + cj * TC) * TT * TK) / (TT * TK) * SK + z * ZT * TK
        Xi = np.round(X).astype(int).ravel(); Yi = np.round(Y).astype(int).ravel(); Dv = Dp.ravel(); Tv = tone.ravel()
        A = a.ravel(); Z = z.ravel()
        ok = (Xi >= 0) & (Xi < W) & (Yi >= 0) & (Yi < H)
        for x_, y_, dv, t, aa, zz in zip(Xi[ok], Yi[ok], Dv[ok], Tv[ok], A[ok], Z[ok]):
            if dv > zb[y_, x_]:
                zb[y_, x_] = dv; hit[y_, x_] = True
                p = pal
                if trim is not None:
                    k = trim(aa, zz)
                    if k == 1: p = PUR
                    elif k == 2: col[y_, x_] = GOLD; continue
                col[y_, x_] = p[t]
    def capsule(p0, p1, r0, r1, pal, steps=None):
        steps = steps or max(3, int(math.dist(p0[:2], p1[:2]) * 40 + abs(p1[2] - p0[2]) * ZT * 40))
        for s in range(steps + 1):
            t = s / steps
            splat(p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, p0[2] + (p1[2] - p0[2]) * t, r0 + (r1 - r0) * t, pal)
    br = rear / 2
    # body: long rounded barrel, blanket over the middle with gold hems
    BZ = 16 + br
    def blanket(aa, zz):
        if abs(aa + .02) < .21 and zz > BZ - 3.5 - (abs(aa) * 6):
            return 2 if abs(abs(aa + .02) - .21) < .025 or abs(zz - (BZ - 3.5 - abs(aa) * 6)) < .9 else 1
        return 0
    legs = [(-.24, -.115, st), (-.24, .115, 1 - st), (.2, -.115, 1 - st), (.2, .115, st)]
    for a, b, l in legs:
        r = rear if a > 0 else 0
        capsule((a, b, l * 2 + r + 2.2), (a, b, 12 + r), .075, .085, GREY)
        splat(a, b, l * 2 + r + 1.6, .08, GREY, rz=.05)   # round foot
    splat(-.03, 0, BZ, .4, GREY, rz=.24, trim=blanket, rb=.325)
    # head, slightly below the back, with a domed brow
    HZ = 19 + rear
    splat(.36, 0, HZ, .16, GREY, rz=.17, rb=.145)
    splat(.43, 0, HZ - 3, .11, GREY)
    # trunk: tapering swept spheres curling down (raised when charging)
    if fight and f >= 2: path = [(.48, HZ - 2), (.58, HZ + 2), (.64, HZ + 7), (.66, HZ + 11)]
    else: path = [(.48, HZ - 3), (.56, HZ - 7), (.6, 8 + st), (.61, 3.5 + st), (.64, 2 + st)]
    rr = [.075, .062, .05, .04, .034]
    for k in range(len(path) - 1):
        capsule((path[k][0], 0, path[k][1]), (path[k + 1][0], 0, path[k + 1][1]), rr[k], rr[k + 1], GREY)
    # ears: thin rounded flaps on both sides of the head
    for b in (-.16, .16):
        splat(.3, b, HZ - 1.5, .15, [GREY[1], GREY[2], GREY[3], GREY[3]], rz=.16, flat=.16)
    # tail
    capsule((-.42, 0, BZ + 1), (-.47, 0, BZ - 6), .02, .015, GREY)
    # to the image, with a 1px dark outline
    m = hit.copy()
    edge = m & ~(np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1))
    ys, xs = np.nonzero(m)
    for y_, x_ in zip(ys, xs):
        d.point((int(x_), int(y_)), fill=OUT if edge[y_, x_] else tuple(int(c) for c in col[y_, x_]))
    # tusks (ivory, curving forward from under the head) and eye
    for b in (-.07, .07):
        pts = [R(Q(.47, b, HZ - 6)), R(Q(.57, b, HZ - 8)), R(Q(.63, b, HZ - 6))]
        d.line(pts, fill=hx('#f1ead8')); d.point(pts[-1], fill=hx('#ffffff'))
    e = R(Q(.45, .1 if dep(.45, .1) > dep(.45, -.1) else -.1, HZ + 1)); d.point(e, fill=hx('#1a1410'))
    # tower with the spearman, as before
    z = BZ + 7.2 / 1
    def poly(pts, fill, out): d.polygon([R(p) for p in pts], fill=fill, outline=out)
    def shd(c, k): return tuple(int(v * k) for v in c[:3])
    def box(a0, a1, b0, b1, z0, z1, c, out):
        faces = []; ctr = Q((a0+a1)/2, (b0+b1)/2)
        for (pa, pb, qa, qb, k) in ((a0, b0, a1, b0, .78), (a1, b0, a1, b1, .9), (a1, b1, a0, b1, .78), (a0, b1, a0, b0, .9)):
            mid = Q((pa+qa)/2, (pb+qb)/2)
            if mid[1] >= ctr[1] - .01: faces.append((mid[1], [Q(pa, pb, z0), Q(qa, qb, z0), Q(qa, qb, z1), Q(pa, pb, z1)], k))
        for _, pts, k in sorted(faces): poly(pts, shd(c, k), out)
        poly([Q(a0, b0, z1), Q(a1, b0, z1), Q(a1, b1, z1), Q(a0, b1, z1)], c, out)
    box(-.16, .14, -.15, .15, z - 1, z + 6, hx('#9a6a3e'), hx('#4a2e1c'))
    x, y = R(Q(0, 0, z + 6))
    if FIG:
        tw, aw = dep(1, 0) > dep(0, 0) + .5, dep(1, 0) < dep(0, 0) - .5
        FIG('crew', x, y + 4, 'back' if aw else 'front' if tw else 'side', Q(1, 0)[0] < Q(0, 0)[0], 'upper')
    else:
        d.rectangle([x - 1, y - 4, x + 1, y], fill=hx('#6a2c8a'))
        d.rectangle([x - 1, y - 7, x + 1, y - 5], fill=hx('#c48a5c'))
        d.line([(x - 2, y - 8), (x + 2, y - 8)], fill=hx('#c9973a')); d.point((x, y - 9), fill=hx('#f4f1ea'))
    a_, b_ = Q(-.05, 0, z + 9), Q(.4 + (.2 if fight and f >= 2 else 0), 0, z + (15 if not (fight and f >= 2) else 10))
    d.line([R(a_), R(b_)], fill=hx('#6b4528')); d.point(R(b_), fill=hx('#dfe6ea'))
'''
exec(SRC, MS.__dict__)

SRC = r'''
def pyramid(i0, j0, w, z, r, col=ROOF):
    i1, j1 = i0+w, j0+w; ap = P(i0+w/2, j0+w/2, z+r)
    tile_slope([P(i0, j0, z), P(i1, j0, z), ap, ap], sh(col, .7))     # back (north) slope
    tile_slope([P(i0, j1, z), P(i0, j0, z), ap, ap], sh(col, .9))     # left (west) slope
    tile_slope([P(i0, j1, z), P(i1, j1, z), ap, ap], sh(col, .98))
    tile_slope([P(i1, j1, z), P(i1, j0, z), ap, ap], sh(col, .78))
'''
exec(SRC, MS.__dict__)

HELP = r'''
def grid_heap(i0, j0, w, dd, h, base, dark, lit, glints, n=40, z0=0):
    """A heap of ore on the grid: 4 slopes up to a short ridge, back slopes first, speckled."""
    i1, j1 = i0 + w, j0 + dd; im, jm = i0 + w/2, j0 + dd/2
    ra, rb = P(im - w*.12, jm, z0 + h), P(im + w*.12, jm, z0 + h)
    poly([P(i0, j0, z0), P(i1, j0, z0), rb, ra], sh(base, .7), dark)            # back
    poly([P(i0, j1, z0), P(i0, j0, z0), ra], sh(base, .9), dark)                 # left
    poly([P(i0, j1, z0), P(i1, j1, z0), rb, ra], base, dark)                     # front
    poly([P(i1, j1, z0), P(i1, j0, z0), rb], sh(base, .78), dark)                # right
    for _ in range(n):
        u, v = random.random(), random.random()
        t = random.random() * .85
        a = i0 + w * (u * (1 - t) + .5 * t); b = j0 + dd * (v * (1 - t) + .5 * t)
        px(P(a, b, z0 + h * t), random.choice(glints))
    ln(ra, rb, lit)

def ore_cart(i0, j0):
    """Small ore tub on the rails (rails run along j), wheels on the visible side, ore heaped on top."""
    wall_box(i0, j0, .24, .36, 2.5, 7, 'wood', top='#3a2a22')
    import math
    rr = .06; rz = rr * TT / ZS
    for b in (j0 + .08, j0 + .28):        # wheels stand in the cart's side plane (i = const), axle along i
        ring = [P(i0 + .245, b + rr*math.cos(t), rz + rz*math.sin(t)) for t in [k*math.pi/8 for k in range(16)]]
        poly(ring, hx('#3a2e28'), hx('#1a1410')); px(P(i0 + .245, b, rz), hx('#8a8480'))
    grid_heap(i0 + .03, j0 + .04, .18, .28, 3.5, hx('#7a4434'), hx('#3a1e18'), hx('#b0603e'), (hx('#c0603a'), hx('#3e2a26'), hx('#a0502e')), 6, 7)
'''
exec(HELP, MS.__dict__)
src = inspect.getsource(MS.mine)
a = src.index("        c = R(P(i+1.4, j+1.45))"); b = src.index("    return draw")
new = '''        ln(P(i+.6, j+1.0), P(i+.6, j+1.9), hx('#4a4440')); ln(P(i+.8, j+1.0), P(i+.8, j+1.9), hx('#4a4440'))
        for k in range(6): ln(P(i+.57, j+1.05+k*.16), P(i+.83, j+1.05+k*.16), hx('#5a4230'))   # sleepers
        ore_cart(i+.58, j+1.3)
        grid_heap(i+1.05, j+1.12, .75, .7, 13, hx('#5a3a33'), hx('#2a1a18'), hx('#7a4a3e'), (hx('#a0502e'), hx('#c0603a'), hx('#3e2a26')), 60)
'''
src = src[:a] + new + src[b:]
exec(src, MS.__dict__)
