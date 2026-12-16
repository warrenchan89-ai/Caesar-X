"""Imagined map screenshot: the same small town drawn in the current look and in V3 with realistic terrain."""
import sys, math, random
sys.path.insert(0, '/mnt/project-files/art/v3-src')
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import real, real2, bld5, bld6
src = open('/mnt/project-files/art/v3-src/ms_new.py').read(); cut = src.index('SPRITES = {}')
G = {'__name__': 'ms'}; exec(src[:cut], G)

NI, NJ = 16, 11
TT, TK = 56, .62
TC, TS = math.cos(math.radians(20)), math.sin(math.radians(20))
W, H = 1180, 760
OX, OY = 220, 120
def S(i, j, z=0): return (OX + (i*TC - j*TS)*TT, OY + (i*TS + j*TC)*TT*TK - z*2.1)

RIVER = lambda i, j: j < 1.3 + .35*math.sin(i*.45)
ROAD_MAIN = lambda i, j: 5 <= j < 6
ROAD_DIRT = lambda i, j: 7 <= i < 8 and j >= 1.6 and not ROAD_MAIN(i, j)

# (kind, i, j, w)
BUILD = [('farm', 0, 2, 3), ('warehouse', 3.6, 1.9, 3), ('house', 8.2, 2.2, 1), ('house', 9.3, 2.1, 1), ('house', 8.3, 3.3, 1),
         ('house', 10.6, 2.4, 1), ('house', 9.5, 3.4, 1), ('fountain', 11.9, 3.2, 1), ('house', 12.9, 2.3, 1), ('house', 13.2, 3.5, 1),
         ('market', 4, 6.4, 2), ('fountain', 6.2, 6.5, 1), ('house', 1.1, 6.5, 1), ('house', 2.3, 6.4, 1), ('house', 1.2, 7.7, 1),
         ('house', 2.4, 7.7, 1), ('senate', 8.6, 6.4, 3), ('prefecture', 12.3, 6.5, 1), ('house', 13.5, 6.4, 1), ('house', 12.4, 7.8, 1),
         ('house', 5.2, 8.9, 1), ('house', 4.0, 9.0, 1)]
TREES = [(.4, 5.4), (14.6, 1.8), (15.2, 4.3), (14.8, 8.8), (0.6, 9.6), (3.2, 5.3), (11.5, 9.6), (15.4, 6.6), (6.6, 9.4), (9.8, 1.8), (2.9, 9.8)]
UNITS = [('legion', 6.2, 5.5), ('legion', 6.7, 5.55), ('cart', 2.6, 5.5), ('person', 10.0, 5.45), ('person', 7.45, 8.0)]

# ---------------------------------------------------------------- sprite sources
def old_sprite(kind, w):
    m = {'farm': G['farm'], 'warehouse': G['warehouse3'], 'house': G['house'], 'market': G['market'], 'fountain': G['fountain'],
         'senate': G['senate2'], 'prefecture': G['prefecture1']}[kind]
    return G['render'](m, w)

def old_unit(kind):
    if kind == 'legion': return G['render'](lambda i, j: G['jav2'](i+.5, j+.5, 0), 1)
    if kind == 'cart': return G['render'](lambda i, j: G['cart'](i+.5, j+.5, True, 0), 1)
    return G['render'](lambda i, j: G['person_v'](i+.5, j+.5, '#8a6a4a', None, 0, 'd') if 'person_v' in G else G['person'](i+.5, j+.5, G['hx']('#8a6a4a')), 1)

def old_tree(seed):
    random.seed(seed)
    return G['render'](lambda: G['tree'](random.choice(('pine', 'olive', 'cypress')))(), 1, seed, flat=True) if False else G['render'](lambda i, j: G['olive'](i+.5, j+.5) if seed % 2 else G['pine'](i+.5, j+.5), 1, seed)

def new_render(maker, w, seed, units=False):
    """V3 render that also returns the anchor (where tile corner P(0,0) lands)."""
    real2.install(); random.seed(seed); np.random.seed(seed)
    Wd, Ht = 80*w + 240, 52*w + 300
    real.OX, real.OY = Wd//2, 220
    real.img = Image.new('RGBA', (Wd, Ht), (0, 0, 0, 0)); real.d = ImageDraw.Draw(real.img)
    real.SH = Image.new('L', (Wd, Ht), 0)
    fn = maker(0, 0)
    sm = real.SH.filter(ImageFilter.GaussianBlur(2.6))
    sh = Image.new('RGBA', (Wd, Ht), (40, 34, 48, 0)); sh.putalpha(sm.point(lambda v: int(v*.5)))
    real.img = Image.alpha_composite(real.img, sh); real.d = ImageDraw.Draw(real.img)
    fn()
    im = real.img
    if units:
        im = real2.light_pass(im)
        a = im.split()[3].point(lambda v: 255 if v > 200 else 0)
        rim = a.filter(ImageFilter.MaxFilter(3))
        u = Image.new('RGBA', im.size, (34, 26, 22, 0)); u.putalpha(rim.point(lambda v: int(v*.8)))
        im = Image.alpha_composite(u, im)
    bb = im.getbbox()
    return im.crop(bb), real.OX - bb[0], real.OY - bb[1]

def new_sprite(kind, w, seed):
    m = {'farm': bld6.farm, 'warehouse': bld6.warehouse, 'house': real.house, 'market': real.market, 'fountain': bld6.fountain,
         'senate': real.senate, 'prefecture': bld5.prefecture}[kind]
    return new_render(m, w, seed)

def new_unit(kind, seed):
    if kind == 'legion': return new_render(lambda i, j: real.legionary(i+.5, j+.5), 1, seed, True)
    if kind == 'cart': return new_render(lambda i, j: real.horse_cart(i+.5, j+.5), 1, seed, True)
    return new_render(lambda i, j: bld6.townsperson(i+.5, j+.5), 1, seed, True)

def new_tree(seed):
    def mk(i, j):
        x, y = real.R(real.P(i+.5, j+.5))
        ImageDraw.Draw(real.SH).ellipse([x-4, y-6, x+30, y+6], fill=255)
        def draw():
            rnd = random.Random(seed); d = real.d
            d.line([(x, y), (x, y-16)], fill=real.hx('#5a4028'), width=3); d.line([(x+1, y), (x+1, y-16)], fill=real.hx('#3a2a1a'))
            base = real.hx('#4f6e36') if seed % 2 else real.hx('#5d7a3e')
            for k in range(9):
                cx, cy, r = x + rnd.randint(-10, 10), y - 22 - rnd.randint(-6, 10), rnd.randint(7, 11)
                for rr in range(r, 0, -1):
                    t = rr/r
                    col = real.mul(base, .7 + .5*(1-t))
                    d.ellipse([cx-rr-(1-t)*2, cy-rr*.85-(1-t)*2, cx+rr-(1-t)*2, cy+rr*.85-(1-t)*2], fill=col)
            for k in range(40):
                d.point((x + rnd.randint(-16, 16), y - 12 - rnd.randint(0, 30)), fill=real.mul(base, rnd.choice((.6, 1.25))))
        return draw
    return new_render(mk, 1, seed)

# ---------------------------------------------------------------- ground
def tile_poly(i, j, s=1.0): return [S(i, j), S(i+s, j), S(i+s, j+s), S(i, j+s)]

def old_ground():
    """Current look: flat pixel tiles at native res, 2x nearest."""
    im = Image.new('RGB', (W//2, H//2), (40, 40, 40)); d = ImageDraw.Draw(im)
    h = lambda p: (p[0]/2, p[1]/2)
    for i in range(-2, NI+2):
        for j in range(-2, NJ+2):
            for a in range(2):
                for b in range(2):
                    ii, jj = i+a*.5, j+b*.5
                    if RIVER(ii+.25, jj+.25): col = (61, 154, 214) if (a+b) % 2 else (58, 148, 206)
                    elif ROAD_MAIN(ii, jj): col = (176, 168, 150)
                    elif ROAD_DIRT(ii, jj): col = (196, 160, 104)
                    else: col = random.choice(((147, 166, 90), (134, 153, 79), (163, 181, 106)))
                    d.polygon([h(p) for p in tile_poly(ii, jj, .5)], fill=col)
    for _ in range(4000):
        x, y = random.randint(0, W//2-1), random.randint(0, H//2-1)
        c = im.getpixel((x, y)); im.putpixel((x, y), tuple(max(0, min(255, v + random.choice((-12, 10)))) for v in c))
    return im.resize((W, H), Image.NEAREST).convert('RGBA')

def noise2(h, w, cell, seed):
    rnd = np.random.RandomState(seed)
    g = rnd.uniform(-1, 1, (h//cell + 3, w//cell + 3))
    return np.array(Image.fromarray(((g+1)*127.5).astype(np.uint8)).resize((w + 3*cell, h + 3*cell), Image.BICUBIC))[:h, :w].astype(float)/127.5 - 1

def new_ground():
    """V3 terrain: mottled grass with dry and lush patches, flowers and tufts; worn dirt road with ruts;
    paved main road with stone setts and a kerb; river with depth, sandy pebbly banks, glints."""
    h, w = H, W
    ys, xs = np.mgrid[0:h, 0:w].astype(float)
    # inverse projection to tile coords
    X, Y = xs - OX, (ys - OY)/(TT*TK)
    i_ = (X/TT*TC + Y*TS)
    j_ = (-X/TT*TS + Y*TC)
    n1, n2, n3 = noise2(h, w, 60, 1), noise2(h, w, 14, 2), np.random.RandomState(3).uniform(-1, 1, (h, w))
    grass = np.array([118, 140, 72], float)
    dry = np.array([164, 158, 96], float); lush = np.array([82, 112, 54], float)
    img = grass[None, None, :] * (1 + .06*n2[:, :, None] + .05*n3[:, :, None])
    img = np.where((n1 > .35)[:, :, None], img*(1-.5*np.clip((n1-.35)*3, 0, 1))[:, :, None] + dry*(.5*np.clip((n1-.35)*3, 0, 1))[:, :, None], img)
    img = np.where((n1 < -.3)[:, :, None], img*(1-.5*np.clip((-n1-.3)*3, 0, 1))[:, :, None] + lush*(.5*np.clip((-n1-.3)*3, 0, 1))[:, :, None], img)
    # river: distance from the bank line
    bank = 1.3 + .35*np.sin(i_*.45)
    dist = bank - j_
    wet = dist > 0
    sand = (dist > -.35) & (dist <= 0.05)
    sandcol = np.array([196, 180, 140], float)
    img = np.where(sand[:, :, None], sandcol*(1 + .08*n3[:, :, None]) * (1 - .15*np.clip((dist[:, :, None]+.35)/.4, 0, 1)), img)
    deep = np.clip(dist/2.5, 0, 1)
    water = np.array([112, 164, 172], float)*(1-deep[:, :, None]) + np.array([58, 112, 140], float)*deep[:, :, None]
    water = water*(1 + .05*n2[:, :, None])
    img = np.where(wet[:, :, None], water, img)
    # main road: stone setts
    main = (j_ >= 5) & (j_ < 6)
    setts = (np.mod(i_*6, 1) < .1) | (np.mod(j_*6 + np.floor(i_*6)*.5, 1) < .1)
    road = np.array([168, 160, 140], float)*(1 + .07*n3[:, :, None])
    road = np.where(setts[:, :, None], road*.78, road)
    kerb = main & ((j_ - 5 < .07) | (6 - j_ < .07))
    img = np.where(main[:, :, None], road, img)
    img = np.where(kerb[:, :, None], np.array([200, 192, 172], float)[None, None, :], img)
    # dirt road with soft worn edges and two ruts
    dx = np.abs(i_ - 7.5)
    dirt_m = (j_ >= 1.55) & ~main & (dx < .62)
    edge = np.clip((.62 - dx)/.2, 0, 1) * np.clip(.9 + .3*n2, .65, 1)
    dirtcol = np.array([170, 140, 100], float)*(1 + .08*n3[:, :, None])
    rut = (np.abs(dx - .2) < .035)
    dirtcol = np.where(rut[:, :, None], dirtcol*.8, dirtcol)
    a = np.where(dirt_m, edge, 0)[:, :, None]
    img = img*(1-a) + dirtcol*a
    out = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), 'RGB').convert('RGBA')
    d = ImageDraw.Draw(out); rnd = random.Random(5)
    # glints and ripples on the water, pebbles on the bank, tufts and flowers on grass
    for _ in range(260):
        x, y = rnd.randint(0, W-1), rnd.randint(0, H-1)
        if wet[y, x] and dist[y, x] > .15: d.line([(x, y), (x + rnd.randint(3, 9), y)], fill=(176, 206, 216, 255))
    for _ in range(500):
        x, y = rnd.randint(0, W-1), rnd.randint(0, H-1)
        if sand[y, x]: d.ellipse([x-1, y-1, x+1, y], fill=rnd.choice(((150, 140, 120, 255), (220, 210, 186, 255), (120, 112, 98, 255))))
    for _ in range(1600):
        x, y = rnd.randint(0, W-1), rnd.randint(0, H-1)
        if not wet[y, x] and not sand[y, x] and not main[y, x] and not dirt_m[y, x]:
            c = rnd.choice(((70, 100, 46), (96, 128, 60), (140, 160, 80)))
            for k in range(3): d.line([(x+k-1, y), (x+k-1 + rnd.choice((-1, 0, 1)), y-rnd.randint(2, 4))], fill=c + (255,))
            if rnd.random() < .06: d.point((x, y-4), fill=rnd.choice(((236, 220, 120, 255), (240, 240, 230, 255), (200, 120, 160, 255))))
    return out

def worn_patch(out, i, j, w):
    """Packed earth round a building's footprint, feathered into the grass."""
    m = Image.new('L', out.size, 0); dr = ImageDraw.Draw(m)
    dr.polygon(tile_poly(i-.15, j-.15, w+.3), fill=160)
    m = m.filter(ImageFilter.GaussianBlur(5))
    lay = Image.new('RGBA', out.size, (150, 128, 92, 0)); lay.putalpha(m)
    return Image.alpha_composite(out, lay)

# ---------------------------------------------------------------- compose
def compose(new):
    random.seed(1)
    bg = new_ground() if new else old_ground()
    items = []
    for k, (kind, i, j, w) in enumerate(BUILD):
        if new: bg = worn_patch(bg, i, j, w)
        im, ax, ay = new_sprite(kind, w, 40+k) if new else old_sprite(kind, w)
        items.append(((i+w)*TS + (j+w)*TC, im, ax, ay, i, j))
    for k, (i, j) in enumerate(TREES):
        im, ax, ay = new_tree(k) if new else old_tree(k)
        items.append(((i+.6)*TS + (j+.6)*TC, im, ax, ay, i, j))
    for k, (kind, i, j) in enumerate(UNITS):
        im, ax, ay = new_unit(kind, 60+k) if new else old_unit(kind)
        items.append((i*TS + j*TC + .5, im, ax, ay, i-.5, j-.5))
    for _, im, ax, ay, i, j in sorted(items, key=lambda t: t[0]):
        x, y = S(i, j)
        bg.alpha_composite(im, (int(round(x - ax)), int(round(y - ay))))
    return bg.convert('RGB')

if __name__ == '__main__':
    old = compose(False); new = compose(True)
    fb = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 28)
    crop = (40, 40, W-20, H-40)
    old, new = old.crop(crop), new.crop(crop)
    out = Image.new('RGB', (old.width, old.height*2 + 120), (236, 232, 222)); d = ImageDraw.Draw(out)
    d.text((20, 12), 'CURRENT', fill=(70, 60, 50), font=fb); out.paste(old, (0, 55))
    d.text((20, old.height + 67), 'V3 + realistic terrain (imagined sample)', fill=(70, 60, 50), font=fb); out.paste(new, (0, old.height + 110))
    out.save('/mnt/project-files/art/map-sample-old-vs-v3.png'); print(out.size)
    new.save('/mnt/project-files/art/map-sample-v3.png'); old.save('/mnt/project-files/art/map-sample-current.png')
