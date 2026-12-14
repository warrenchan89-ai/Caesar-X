"""V3 'realistic' art for the game (Warren chose it 2026-12-14).

The drawings live in tools/v3/ (real.py, real2.py, bld5.py, bld6.py from the art review). They draw at
2x the old pixel density (TT 56, ZS 2.1), which is already the game's on-screen size, so the pictures
are saved 1:1 (no upscale). make_sprites.py calls apply(SPRITES) at the end: every name listed here
replaces the old pixel-art picture with the same name. The anchor (ax, ay) is where the top corner of
the footprint, P(0, 0), lands in the picture, exactly as before.
"""
import os, sys, io, base64, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'v3'))
import real, real2, bld5, bld6, game_v3 as G3, units_v3 as U3
from real import P, R, hx, mul

SHADOW_A, SHADOW_BLUR = .5, 2.6


def render(maker, w=1, seed=1, units=False, flat=False, pad=0):
    """Draw one V3 picture. Returns (image, ax, ay)."""
    real2.install(); random.seed(seed); np.random.seed(seed)
    Wd, Ht = 80*w + 240 + pad, 52*w + 300 + pad
    real.OX, real.OY = Wd//2, 220 + pad//2
    real.img = Image.new('RGBA', (Wd, Ht), (0, 0, 0, 0)); real.d = ImageDraw.Draw(real.img)
    real.SH = Image.new('L', (Wd, Ht), 0)
    fn = maker() if flat else maker(0, 0)
    sm = real.SH.filter(ImageFilter.GaussianBlur(SHADOW_BLUR))
    sh = Image.new('RGBA', (Wd, Ht), (40, 34, 48, 0)); sh.putalpha(sm.point(lambda v: int(v*SHADOW_A)))
    real.img = Image.alpha_composite(real.img, sh); real.d = ImageDraw.Draw(real.img)
    fn()
    im = real.img
    if units: im = unit_pass(im)
    bb = im.getbbox()
    return im.crop(bb), real.OX - bb[0], real.OY - bb[1]


def unit_pass(im):
    """Units: warm/cool edge light and a thin dark rim so they read on any ground."""
    im = real2.light_pass(im)
    a = im.split()[3].point(lambda v: 255 if v > 200 else 0)
    rim = a.filter(ImageFilter.MaxFilter(3))
    u = Image.new('RGBA', im.size, (34, 26, 22, 0)); u.putalpha(rim.point(lambda v: int(v*.8)))
    return Image.alpha_composite(u, im)


def burnt(maker, n, flames=None):
    """Burning version: the building charred almost black, glowing embers, flames over the roof."""
    def mk(i, j):
        inner = maker(i, j)
        def draw():
            before = np.array(real.img).copy()
            inner()
            now = np.array(real.img)
            changed = (np.abs(now.astype(int) - before.astype(int)).sum(axis=2) > 0) & (now[:, :, 3] > 200)
            arr = now.astype(float)
            arr[changed, :3] = arr[changed, :3]*.16 + np.array([14, 10, 9], float)*.84
            rnd = random.Random(n*7 + 3)
            ys, xs = np.nonzero(changed)
            for k in range(0, len(xs), 37):     # embers
                if rnd.random() < .5:
                    arr[ys[k], xs[k], :3] = rnd.choice(((160, 60, 20), (220, 110, 30), (70, 46, 36)))
            real.img = Image.fromarray(arr.clip(0, 255).astype(np.uint8), 'RGBA'); real.d = ImageDraw.Draw(real.img)
            for k in range(flames if flames is not None else int(n*n*5) + 3):
                a, b = i + rnd.uniform(.12, n-.12), j + rnd.uniform(.12, n-.12)
                x, y = R(P(a, b, rnd.randint(6, 16)))
                h = rnd.randint(10, 20)
                real.d.polygon([(x-4, y), (x-1, y-h*.6), (x, y-h), (x+2, y-h*.5), (x+4, y)], fill=hx('#e8501c'))
                real.d.polygon([(x-2, y), (x, y-h*.55), (x+2, y)], fill=hx('#ffb43a'))
                real.d.line([(x, y-1), (x, y-h*.3)], fill=hx('#fff0a0'))
        return draw
    return mk


def encode(im):
    buf = io.BytesIO(); im.save(buf, 'PNG', optimize=True)
    return 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()


# name: (maker, footprint, seed, options)
G_MS = None    # make_sprites' globals, given by apply(): its grid-built carts and mounts are redrawn at V3 density

def ms_grid(fn_name, *args):
    """Maker that runs one of make_sprites' grid-built models (carts, horses, elephants, scorpions) at 2x density."""
    def mk(i, j):
        G = G_MS
        G['TT'], G['ZS'], G['OX'], G['OY'] = real.TT, real.ZS, real.OX, real.OY
        G['sd'] = ImageDraw.Draw(real.SH); G['d'] = real.d; G['img'] = real.img; G['FIG'] = U3.paste_figure; G['ANIMAL'] = U3.paste_animal
        inner = G[fn_name](i+.5, j+.5, *args)
        def draw():
            G['d'] = real.d; G['img'] = real.img
            inner()
        return draw
    return mk


def table():
    T = {}
    def put(name, maker, w=1, seed=1, **kw): T[name] = (maker, w, seed, kw)
    put('house', real.house); put('market', real.market, 2); put('senate', real.senate, 3)
    put('prefecture', bld5.prefecture)
    put('farm', bld6.farm, 3); put('warehouse', bld6.warehouse, 3)
    put('fountain', bld6.fountain); put('fountain_lux', G3.fountain_lux)
    put('tent', G3.tent); put('hovel', bld6.hovel); put('villa', bld6.villa); put('well', bld6.well)
    put('tradepost', bld6.trading_post, 2); put('quarry', bld6.quarry, 2); put('mine', G3.mine, 2)
    put('wharf', bld6.wharf, 2); put('smithery', bld6.smithery, 2); put('barracks', bld6.barracks, 3)
    put('farm_tools', G3.farm_tools, 3)
    for k in range(3): put('rock%d' % k, lambda i, j, k=k: G3.rock(i, j, k), 1, 95+k)
    for k, kind in enumerate(('olive', 'pine', 'cypress', 'olive')): put('tree%d' % k, lambda i, j, kind=kind, k=k: G3.tree(i, j, kind, k), 1, 50+k)
    for m in range(16):
        bits = tuple(bool(m & (1 << k)) for k in range(4))
        put('road%d' % m, lambda bits=bits: G3.dirt_road(bits), 1, 30+m, flat=True)
        put('pave%d' % m, lambda bits=bits: G3.paved(tuple(not b for b in bits)), 1, 130+m, flat=True)
    # people and foot soldiers: name%d = e, name_w%d / _s%d / _n%d (4 walk or action frames)
    WALK = {'prefect': ('prefect', None), 'settler': ('settler', None), 'firefighter': ('firefighter', None), 'bandit': ('bandit', None),
            'roman': ('roman', None), 'romanhit': ('roman', 'fight'), 'legion': ('jav', None), 'legionthrow': ('jav', 'throw'),
            'raider': ('raider', None), 'raiderhit': ('raider', 'fight'), 'carth': ('carth', None), 'carthhit': ('carth', 'fight')}
    for name, (kit, act) in WALK.items():
        for fc in ('e', 'w', 's', 'n'):
            for f in range(4):
                put('%s%s%d' % (name, '' if fc == 'e' else '_' + fc, f), lambda i, j, kit=kit, fc=fc, f=f, act=act: U3.walker(i+.5, j+.5, kit, fc, f, act), 1, 1, units=True)
    if G_MS is not None:
        for fc in ('e', 'w', 's', 'n'):
            sfx = '' if fc == 'e' else '_' + fc
            for f in range(4):
                put('rider%s%d' % (sfx, f), ms_grid('rider_grid', fc, f), 1, 1, units=True)
                put('riderhit%s%d' % (sfx, f), ms_grid('rider_grid', fc, f, True), 1, 1, units=True)
                put('elephant%s%d' % (sfx, f), ms_grid('elephant_grid', fc, f), 2, 1, units=True)
                put('elephanthit%s%d' % (sfx, f), ms_grid('elephant_grid', fc, f, True), 2, 1, units=True)
                put('scorpion%s%d' % (sfx, f), ms_grid('scorpion_grid', fc, f), 2, 1, units=True)
                put('scorpionhit%s%d' % (sfx, f), ms_grid('scorpion_grid', fc, f, True), 2, 1, units=True)
                for name, load, animal in (('cart', 'grain', 'ox'), ('stonecart', 'stone', 'ox'), ('ironcart', 'iron', 'ox'), ('fishcart', 'fish', 'ox'),
                                           ('toolscart', 'tools', 'ox'), ('weaponscart', 'weapons', 'ox'), ('baggage', 'baggage', 'horse'), ('caravan', 'caravan', 'horse')):
                    put('%s%s%d' % (name, sfx, f), ms_grid('cart_grid', fc, f, load, animal), 1, 1, units=True)
    # standing still in one place (side view, mirrored by the game): fight, cheer, dance
    for name, (kit, act) in {'fighter': ('fighter', 'fight'), 'cheer': ('prefect', 'cheer'), 'dance': ('prefect', 'cheer'), 'legioncheer': ('jav', 'cheer')}.items():
        for f in range(4): put('%s%d' % (name, f), lambda i, j, kit=kit, f=f, act=act: U3.walker(i+.5, j+.5, kit, 'e', f, act), 1, 1, units=True)
    for kind in ('jav', 'cav', 'sco'): put('fort_' + kind, lambda i, j, kind=kind: G3.fort(i, j, kind), 3, 5)
    for m in range(16): put('wall%d' % m, lambda i, j, m=m: G3.wall(i, j, tuple(bool(m & (1 << k)) for k in range(4))), 1, 300+m)
    put('gate_x', lambda i, j: G3.gate(i, j, True)); put('gate_y', lambda i, j: G3.gate(i, j, False))
    put('port', G3.port, 3); put('port_ship', lambda i, j: G3.port(i, j, True), 3)
    for n in (1, 2, 3): put('rubble%d' % n, lambda i, j, n=n: G3.rubble(i, j, n), n, 60+n)
    put('plot', G3.plot)
    for name in ('farm_tools', 'port', 'tent', 'hovel', 'house', 'farm', 'market', 'well', 'prefecture', 'tradepost', 'quarry', 'mine',
                 'warehouse', 'wharf', 'smithery', 'villa', 'barracks'):
        mk, w, _, kw = T[name]
        for f in range(2): put('%s_fire%d' % (name, f), burnt(mk, w, 3 if w == 1 else None), w, 70+f, **kw)
    return T


OBSOLETE = ('prefectu', 'prefectd', 'settleru', 'settlerd', 'firefighteru', 'firefighterd')

def apply(SPRITES, only=None, ms_globals=None):
    global G_MS
    G_MS = ms_globals
    saved = {k: ms_globals[k] for k in ('TT', 'ZS', 'OX', 'OY', 'd', 'sd', 'img', 'FIG', 'ANIMAL')} if ms_globals else None
    for name in list(SPRITES):
        if name.rstrip('0123456789') in OBSOLETE: del SPRITES[name]
    for name, (mk, w, seed, kw) in table().items():
        if only and name not in only: continue
        im, ax, ay = render(mk, w, seed, **kw)
        extra = {k: v for k, v in SPRITES.get(name, {}).items() if k not in ('src', 'ax', 'ay')}
        SPRITES[name] = dict({'src': encode(im), 'ax': ax, 'ay': ay}, **extra)
    if saved: ms_globals.update(saved)
