"""V3 people and foot soldiers in 4 grid facings with a 4-frame walk.

Each figure is about 7 heads tall (like real.legionary), drawn at the V3 density on its own little canvas
with the feet at (0, 0), then pasted into the sprite (mirrored for the left-facing side view). Facing:
e = side view walking right (down the screen), w = side view walking left (up the screen),
s = front view (toward us), n = back view (away from us).
"""
import math, random
from PIL import Image, ImageDraw
import real
from real import P, R, hx, mul, mix

SKIN = real.SKIN; STEEL = real.STEEL; BRONZE = real.BRONZE; GOLD = hx('#c9a04a')
LEATHER = hx('#6a4a2e'); SANDAL = hx('#4e3826')

KITS = {
    'prefect':  dict(tunic=hx('#a83a2c'), helm='galea', belt=LEATHER, weapon='gladius'),
    'firefighter': dict(tunic=hx('#a83a2c'), helm='galea', belt=LEATHER, carry='bucket'),
    'fighter':  dict(tunic=hx('#a83a2c'), helm='galea', belt=LEATHER, weapon='sword', shield=('round', hx('#8e3528'), GOLD)),
    'settler':  dict(tunic=hx('#8a6a4a'), hair='#3a2a20', carry='bundle'),
    'bandit':   dict(tunic=hx('#2e2a30'), helm='hood', hood=hx('#3a3438'), weapon='dagger', legs=hx('#3a3034'), mask=True),
    'roman':    dict(tunic=hx('#9a3428'), armour='lorica', helm='transverse', weapon='pilum', shield=('scutum', hx('#9a3428'), GOLD)),
    'jav':      dict(tunic=hx('#a83a2c'), armour='leather', helm='crest', cape=hx('#8e2a22'), weapon='javelins', shield=('round_small', hx('#a8352a'), GOLD)),
    'raider':   dict(tunic=hx('#6a5034'), hair='#c8a060', helm=None, beard=hx('#a8804a'), weapon='pike', shield=('round', hx('#5a4028'), hx('#8a6a44')), legs=hx('#5a4a34')),
    'cav':      dict(tunic=hx('#a83a2c'), helm='crest', cape=hx('#8e2a22'), armour='leather'),
    'pusher':   dict(tunic=hx('#a83a2c'), helm='crest', armour='leather'),
    'crew':     dict(tunic=hx('#5a3a72'), helm='wrap', skin=hx('#b07a54'), beard=hx('#2a1a12')),
    'carth':    dict(tunic=hx('#5a3a72'), helm='wrap', skin=hx('#b07a54'), beard=hx('#2a1a12'), weapon='spear', shield=('round', hx('#b8944a'), hx('#e8d8a0'))),
}


def figure(kind, view, f=0, act=None):
    """Draw one figure on a 64x84 canvas, feet at (32, 76). view: 'side' (facing right), 'front', 'back'."""
    K = KITS[kind]
    im = Image.new('RGBA', (64, 84), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    X, Y = 32, 76
    skin = K.get('skin', SKIN); tunic = K['tunic']
    phase = [1, 0, -1, 0][f % 4] if act in (None, 'walk') else 0
    bob = 0 if phase else -1
    if act == 'cheer': bob = -2 if f % 2 else 0
    y0 = Y + bob
    lit, shd = (lambda c: mul(c, 1.12)), (lambda c: mul(c, .72))
    legc = K.get('legs')

    def leg(x_hip, x_foot, y_foot, near=True):
        c = legc or skin
        c = c if near else mul(c, .8)
        d.line([(x_hip, y0-15), (x_foot, y_foot-2)], fill=c, width=3)
        d.line([(x_hip+1, y0-15), (x_foot+1, y_foot-2)], fill=mul(c, .78))
        d.rectangle([x_foot-1, y_foot-2, x_foot+3, y_foot], fill=SANDAL if near else mul(SANDAL, .8))

    def arm(sx, sy, hx_, hy, near=True, col=None):
        c = col or skin
        d.line([(sx, sy), (hx_, hy)], fill=c if near else mul(c, .78), width=3)
        d.point((hx_, hy), fill=mul(skin, .9))

    def torso(w, side):
        # tunic skirt
        d.polygon([(X-w, y0-22), (X+w, y0-22), (X+w+1, y0-13), (X-w-1, y0-13)], fill=tunic)
        d.polygon([(X+w//3, y0-22), (X+w, y0-22), (X+w+1, y0-13), (X+w//3, y0-13)], fill=shd(tunic))
        d.line([(X-w-1, y0-13), (X+w+1, y0-13)], fill=mul(tunic, .6))
        top = y0-33
        a = K.get('armour')
        if a == 'lorica':
            for b in range(5):
                yy = y0-22-b*2
                d.line([(X-w, yy), (X+w, yy)], fill=mul(STEEL, 1.15-.07*b)); d.line([(X-w, yy-1), (X+w, yy-1)], fill=mul(STEEL, .9))
                d.line([(X+w//3, yy), (X+w, yy)], fill=mul(STEEL, .68)); d.line([(X+w//3, yy-1), (X+w, yy-1)], fill=mul(STEEL, .6))
            d.rectangle([X-w-1, top, X-w+2, top+2], fill=mul(STEEL, 1.2)); d.rectangle([X+w-2, top, X+w+1, top+2], fill=mul(STEEL, .8))
        else:
            body = tunic if a is None else hx('#8a6a44')
            d.polygon([(X-w, top+1), (X+w, top+1), (X+w, y0-21), (X-w, y0-21)], fill=body)
            d.polygon([(X+w//3, top+1), (X+w, top+1), (X+w, y0-21), (X+w//3, y0-21)], fill=shd(body))
            d.line([(X-w, top+1), (X-w//2, top+1)], fill=lit(body))
            if a == 'leather':
                for k in range(-w+1, w, 3): d.line([(X+k, y0-20), (X+k, y0-14)], fill=hx('#6a5034'))
        d.line([(X-w, y0-21), (X+w, y0-21)], fill=K.get('belt', LEATHER))
        d.point((X-1, y0-21), fill=GOLD)

    def head(view):
        hy = y0-41
        d.rectangle([X-1, y0-35, X+1, y0-33], fill=mul(skin, .85))
        d.ellipse([X-3, hy, X+3, hy+7], fill=skin); d.ellipse([X+1, hy, X+3, hy+7], fill=mul(skin, .8))
        hair = hx(K.get('hair', '#3a2a20'))
        if view == 'front':
            d.point((X-1, hy+3), fill=hx('#2a1a12')); d.point((X+1, hy+3), fill=hx('#2a1a12'))
        elif view == 'side':
            d.point((X+2, hy+3), fill=hx('#2a1a12')); d.point((X+3, hy+4), fill=mul(skin, .75))
        if K.get('beard') and view != 'back':
            d.polygon([(X-3, hy+5), (X+3, hy+5), (X+2, hy+8), (X-2, hy+8)] if view == 'front' else [(X, hy+5), (X+3, hy+5), (X+2, hy+8), (X, hy+8)], fill=K['beard'])
        h = K.get('helm')
        if h is None:
            d.ellipse([X-3, hy-1, X+3, hy+3], fill=hair)
            if view == 'back': d.ellipse([X-3, hy-1, X+3, hy+6], fill=hair)
            if view == 'side': d.rectangle([X-3, hy+1, X-1, hy+6], fill=hair)
        elif h in ('bronze', 'crest', 'transverse'):
            d.chord([X-4, hy-2, X+4, hy+6], 180, 360, fill=BRONZE); d.line([(X-3, hy-1), (X+1, hy-1)], fill=mul(BRONZE, 1.3))
            d.line([(X-4, hy+2), (X+4, hy+2)], fill=mul(BRONZE, .75))
            if view == 'back': d.rectangle([X-4, hy+2, X+4, hy+5], fill=mul(BRONZE, .85))
            elif view == 'side': d.rectangle([X-4, hy+2, X-2, hy+6], fill=mul(BRONZE, .8))
            if h == 'crest':       # front-to-back red crest: a ridge seen side on, a narrow plume from the front
                cr = hx('#c0392b')
                if view == 'side': d.chord([X-5, hy-6, X+3, hy+1], 180, 360, fill=cr); d.line([(X-4, hy-4), (X+1, hy-5)], fill=mul(cr, 1.25))
                else: d.rectangle([X-1, hy-6, X+1, hy-1], fill=cr); d.point((X-1, hy-6), fill=mul(cr, 1.3))
            elif h == 'transverse':   # side-to-side crest of the legionary
                cr = hx('#a8352a')
                if view == 'side': d.rectangle([X-1, hy-5, X+1, hy-1], fill=cr)
                else: d.rectangle([X-5, hy-5, X+5, hy-2], fill=cr); d.line([(X-5, hy-5), (X+1, hy-5)], fill=mul(cr, 1.25))
        elif h == 'galea':      # legionary helmet (Warren 2026-12-15): steel bowl, brow ridge, wide neck guard, cheek guards
            S_ = STEEL
            d.chord([X-5, hy-4, X+5, hy+7], 180, 360, fill=S_); d.line([(X-3, hy-3), (X, hy-3)], fill=mul(S_, 1.35)); d.line([(X+2, hy-2), (X+4, hy)], fill=mul(S_, .7))
            d.line([(X-4, hy+1), (X+4, hy+1)], fill=BRONZE)
            d.rectangle([X-1, hy-7, X+1, hy-4], fill=BRONZE)
            if view == 'side':
                d.polygon([(X-4, hy+1), (X-7, hy+5), (X-6, hy+6), (X-2, hy+3)], fill=mul(S_, .8))      # neck guard
                d.rectangle([X+1, hy+2, X+2, hy+6], fill=mul(BRONZE, .9))                             # cheek guard
            elif view == 'front':
                d.rectangle([X-4, hy+2, X-3, hy+6], fill=mul(BRONZE, .9)); d.rectangle([X+3, hy+2, X+4, hy+6], fill=mul(BRONZE, .75))
            else:
                d.polygon([(X-5, hy+2), (X+5, hy+2), (X+6, hy+5), (X-6, hy+5)], fill=mul(S_, .8)); d.rectangle([X-4, hy, X+4, hy+2], fill=mul(S_, .85))
        elif h == 'wrap':
            w_ = hx('#e8dcc4'); d.chord([X-4, hy-3, X+4, hy+6], 180, 360, fill=w_); d.line([(X-4, hy+2), (X+4, hy+2)], fill=mul(w_, .8))
            if view == 'side': d.polygon([(X-4, hy+1), (X-7, hy+6), (X-3, hy+5)], fill=mul(w_, .85))
            if view == 'back': d.ellipse([X-4, hy-2, X+4, hy+6], fill=mul(w_, .9))
        elif h == 'hood':
            c = K['hood']
            d.chord([X-5, hy-3, X+5, hy+9], 180, 360, fill=c); d.rectangle([X-5, hy+3, X-3 if view != 'back' else X+5, hy+8], fill=c)
            if view == 'back': d.ellipse([X-5, hy-3, X+5, hy+9], fill=c)
            elif view == 'side': d.polygon([(X-5, hy+2), (X+1, hy+1), (X+1, hy+8), (X-5, hy+9)], fill=c)
            else: d.rectangle([X+3, hy+3, X+5, hy+8], fill=c)
            if K.get('mask') and view != 'back': d.rectangle([X-2 if view == 'front' else X, hy+5, X+3, hy+7], fill=hx('#1a1618'))

    def shield(view, near):
        sh = K.get('shield')
        if not sh: return
        kind_, col, rim = sh
        if kind_ == 'scutum':
            if view == 'side':
                x0, x1, sy0, sy1 = X+3, X+8, y0-35, y0-10
            elif view == 'front':
                x0, x1, sy0, sy1 = X+3, X+13, y0-34, y0-9
            else:
                x0, x1, sy0, sy1 = X-13, X-3, y0-34, y0-9
            for k in range(x0, x1+1):
                t = (k-x0)/max(1, x1-x0); fct = 1.15 if t < .25 else (1.0 if t < .6 else .78)
                if view == 'back': fct *= .7
                d.line([(k, sy0 + int(2*abs(t-.5))), (k, sy1 - int(2*abs(t-.5)))], fill=mul(col, fct))
            d.line([(x0, sy0+1), (x0, sy1-1)], fill=rim); d.line([(x0+1, sy0), (x1-1, sy0)], fill=rim); d.line([(x0+1, sy1), (x1-1, sy1)], fill=mul(rim, .7))
            if view != 'back':
                cx, cy = (x0+x1)//2, (sy0+sy1)//2
                d.ellipse([cx-2, cy-2, cx+2, cy+2], fill=hx('#b8944a')); d.line([(cx, sy0+3), (cx, cy-3)], fill=rim); d.line([(cx, cy+3), (cx, sy1-3)], fill=rim)
        else:
            r = 7 if kind_ == 'round' else 5
            cx, cy = (X+5, y0-24) if view == 'side' else ((X+7, y0-23) if view == 'front' else (X-7, y0-23))
            if view == 'side': box = [cx-2, cy-r, cx+3, cy+r]
            else: box = [cx-r, cy-r, cx+r, cy+r]
            d.ellipse(box, fill=mul(col, .75 if view == 'back' else 1.0), outline=rim)
            if view != 'back':
                d.chord(box, 100, 260, fill=mul(col, 1.15)); d.ellipse(box, outline=rim)
                d.point(((box[0]+box[2])//2, cy), fill=mul(rim, 1.2))

    def weapon(hx_, hy, view):
        w = K.get('weapon')
        thrust = act == 'fight' and f % 2 == 0
        if w in ('pilum', 'spear', 'pike', 'javelins'):
            L = {'pilum': 44, 'spear': 46, 'pike': 58, 'javelins': 40}[w]
            wood = hx('#7a5a3a')
            if act == 'throw':
                ang = [-2.4, -1.9, -.6, -.2][f % 4]          # angle of the javelin from horizontal (radians, up = negative)
                if f % 4 == 3: return                        # thrown
                tx, ty = hx_ + math.cos(ang)*L*.55, hy + math.sin(ang)*L*.55
                bx, by = hx_ - math.cos(ang)*L*.45, hy - math.sin(ang)*L*.45
            elif view == 'side' and thrust:
                tx, ty, bx, by = hx_ + L*.62, hy - 3, hx_ - L*.38, hy + 2
            elif view == 'side':
                tx, ty, bx, by = hx_ + 2, hy - L*.75, hx_ - 1, hy + L*.25
            else:
                tx, ty, bx, by = hx_, hy - L*.75 - (6 if thrust else 0), hx_, hy + L*.25 - (6 if thrust else 0)
            dx, dy = tx-bx, ty-by; n = math.hypot(dx, dy) or 1
            tip = (tx + dx/n*6, ty + dy/n*6)
            if w == 'javelins' and act != 'throw':      # a second javelin carried behind the first
                d.line([(bx-2, by+1), (tx-2, ty+1)], fill=mul(wood, .7)); d.line([(tx-2, ty+1), (tip[0]-2, tip[1]+1)], fill=hx('#9aa2a8'))
            d.line([(bx, by), (tx, ty)], fill=wood, width=1); d.line([(bx+1, by), (tx+1, ty)], fill=mul(wood, .7))
            d.line([(tx, ty), tip], fill=hx('#c8ced2'), width=2 if w == 'pilum' else 1)
        elif w == 'sword':
            if view == 'side':
                ex = 20 if thrust else 13
                d.line([(hx_, hy), (hx_+ex, hy-(2 if thrust else 13))], fill=hx('#d8dde0'), width=2); d.line([(hx_-1, hy-2), (hx_+1, hy+2)], fill=GOLD)
            else:
                d.line([(hx_, hy), (hx_, hy-19 - (4 if thrust else 0))], fill=hx('#d8dde0'), width=2); d.line([(hx_-2, hy), (hx_+2, hy)], fill=GOLD)
        elif w == 'gladius':      # walking prefect: sword in its scabbard on the hip
            sx0 = X+3 if view == 'side' else (X-6 if view == 'front' else X+6)
            d.line([(sx0, y0-22), (sx0-5 if view == 'side' else sx0, y0-9)], fill=hx('#4e3826'), width=2)
            d.point((sx0, y0-23), fill=GOLD)
        elif w == 'dagger':
            if view == 'side': d.line([(hx_, hy), (hx_+(8 if thrust else 5), hy-(1 if thrust else 4))], fill=hx('#c8ced2'), width=1)
            else: d.line([(hx_, hy), (hx_, hy-6)], fill=hx('#c8ced2'))

    def carry(view, hand):
        c = K.get('carry')
        if c == 'bucket':
            x, y = hand
            d.rectangle([x-2, y+2, x+3, y+8], fill=hx('#7a5a3c')); d.line([(x-2, y+5), (x+3, y+5)], fill=hx('#4e3826'))
            d.line([(x-2, y+2), (x+3, y+2)], fill=hx('#6aa8d0')); d.arc([x-2, y-1, x+3, y+5], 180, 360, fill=hx('#4e3826'))
        elif c == 'bundle':
            bx = X-7 if view == 'side' else X
            if view == 'front': return
            by = y0-30
            d.ellipse([bx-6, by-6, bx+6, by+6], fill=hx('#d8ccaa')); d.ellipse([bx-2, by-6, bx+6, by+6], fill=hx('#b8aa88'))
            d.line([(bx-5, by-2), (bx+5, by+2)], fill=hx('#8a6a44'))

    cape = K.get('cape')
    if view == 'side':
        # far arm and far leg first
        s1 = phase*4
        leg(X-1, X-1-s1, Y, near=False)
        if cape: d.polygon([(X-4, y0-33), (X-1, y0-33), (X-2, y0-14), (X-8 - (1 if phase else 0), y0-15)], fill=cape)
        carry('side', None) if K.get('carry') == 'bundle' else None
        arm(X-1, y0-31, X+2 - phase*3, y0-20, near=False, col=tunic if K.get('armour') else skin)
        torso(5, True)
        leg(X+1, X+1+s1, Y, near=True)
        shield('side', True)
        head('side')
        # near (weapon) arm
        if act == 'throw':
            hand = [(X-5, y0-40), (X-1, y0-44), (X+7, y0-38), (X+8, y0-27)][f % 4]
        elif act == 'fight':
            hand = (X+9, y0-27) if f % 2 == 0 else (X+5, y0-30)
        elif act == 'cheer':
            hand = (X+3, y0-46 - (2 if f % 2 else 0))
        elif K.get('weapon') in ('pilum', 'spear', 'pike', 'javelins'):
            hand = (X+5, y0-25)
        else:
            hand = (X-2 + phase*3, y0-19)
        arm(X+1, y0-31, hand[0], hand[1])
        weapon(hand[0], hand[1], 'side')
        if K.get('carry') == 'bucket': carry('side', hand)
    else:
        front = view == 'front'
        la, lb = (2, 0) if phase > 0 else ((0, 2) if phase < 0 else (0, 0))
        if not front:
            shield('back', False)
            if cape: pass
        for (lx, lift) in ((-3, la), (2, lb)):
            leg(X+lx+1, X+lx, Y-lift)
        if cape and not front:
            d.polygon([(X-6, y0-33), (X+6, y0-33), (X+7, y0-14), (X-7, y0-14)], fill=cape); d.polygon([(X+1, y0-33), (X+6, y0-33), (X+7, y0-14), (X+1, y0-14)], fill=mul(cape, .78))
        torso(6, False)
        if cape and front:
            d.line([(X-6, y0-33), (X-7, y0-16)], fill=cape, width=2); d.line([(X+6, y0-33), (X+7, y0-16)], fill=mul(cape, .78), width=2)
        if K.get('carry') == 'bundle' and not front: carry('back', None)
        head(view)
        # arms: weapon hand on the figure's right (our left from the front, our right from the back)
        wx = -1 if front else 1
        if act == 'cheer':
            hw = (X + wx*7, y0-46 - (2 if f % 2 else 0)); ho = (X - wx*7, y0-44 + (2 if f % 2 else 0))
        elif act == 'throw':
            hw = (X + wx*7, [y0-40, y0-45, y0-38, y0-26][f % 4]); ho = (X - wx*7, y0-22)
        elif act == 'fight':
            hw = (X + wx*7, y0-30 if f % 2 == 0 else y0-26); ho = (X - wx*7, y0-22)
        else:
            sw = phase*2
            hw = (X + wx*7, y0-22 + sw); ho = (X - wx*7, y0-22 - sw)
        armc = tunic if K.get('armour') == 'lorica' else skin
        arm(X - wx*5, y0-31, ho[0], ho[1], col=armc)
        if front: shield('front', True)
        arm(X + wx*5, y0-31, hw[0], hw[1], col=armc)
        weapon(hw[0], hw[1], view)
        if K.get('carry') == 'bucket': carry(view, hw)
    return im


PK = .4     # people are drawn in detail then shrunk to about a house door's height (Warren 2026-12-15)

def shrink(im, k=None):
    k = k or PK
    w, h = im.size
    out = im.resize((max(1, round(w*k)), max(1, round(h*k))), Image.LANCZOS)
    a = out.split()[3].point(lambda v: 255 if v > 70 else 0); out.putalpha(a)
    return out


def walker(i, j, kind, facing='e', f=0, act=None):
    """Maker for one sprite: the figure standing on tile (i, j)'s centre."""
    x, y = R(P(i, j))
    real.SH and None
    from PIL import ImageDraw as _D
    _D.Draw(real.SH).ellipse([x-3, y-1, x+6, y+2], fill=255)
    def draw():
        view = 'side' if facing in ('e', 'w') else ('front' if facing == 's' else 'back')
        im = shrink(figure(kind, view, f, act))
        if facing == 'w': im = im.transpose(Image.FLIP_LEFT_RIGHT)
        real.img.alpha_composite(im, (x - im.width//2, y - im.height + 8 if False else y - int(76*PK)))
        real.d = ImageDraw.Draw(real.img)
    return draw


def paste_figure(kind, x, y, view, flip=False, part='full'):
    """Hook for make_sprites' carts and mounts: feet at (x, y), or for part 'upper' the hips at (x, y). Same scale as walkers."""
    im = figure(kind, view, 0, None)
    if part == 'upper': im = im.crop((0, 0, 64, 76 - 15)); oy = 61
    else: oy = 76
    im = shrink(im)
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
    real.img.alpha_composite(im, (int(x) - im.width//2, int(y) - round(oy*PK)))
    real.d = ImageDraw.Draw(real.img)


# ================================================================ animals (rounded, painted, at the people's scale)
SS = 3     # animals are painted 3x larger then shrunk, for smooth rounded shapes

class _Scaled:
    """ImageDraw stand-in that scales every coordinate and width by k."""
    def __init__(self, d, k): self.d, self.k = d, k
    def _xy(self, xy):
        k = self.k
        if len(xy) == 4 and not isinstance(xy[0], (tuple, list)): return [v*k for v in xy]
        return [(p[0]*k, p[1]*k) for p in xy]
    def line(self, xy, fill=None, width=1): self.d.line(self._xy(xy), fill=fill, width=max(1, int(width*self.k)), joint='curve')
    def ellipse(self, xy, fill=None, outline=None): self.d.ellipse(self._xy(xy), fill=fill, outline=outline)
    def polygon(self, xy, fill=None, outline=None): self.d.polygon(self._xy(xy), fill=fill, outline=outline)
    def rectangle(self, xy, fill=None, outline=None):
        x0, y0, x1, y1 = xy; k = self.k; self.d.rectangle([x0*k, y0*k, (x1+1)*k-1, (y1+1)*k-1], fill=fill, outline=outline)
    def rounded(self, xy, r, fill=None):
        x0, y0, x1, y1 = xy; k = self.k; self.d.rounded_rectangle([x0*k, y0*k, (x1+1)*k-1, (y1+1)*k-1], radius=r*k, fill=fill)
    def point(self, xy, fill=None):
        x, y = xy; k = self.k; self.d.rectangle([x*k, y*k, x*k+k-1, y*k+k-1], fill=fill)
    def arc(self, xy, a0, a1, fill=None): self.d.arc(self._xy(xy), a0, a1, fill=fill, width=self.k)
    def chord(self, xy, a0, a1, fill=None): self.d.chord(self._xy(xy), a0, a1, fill=fill)


def blob(d, cx, cy, rx, ry, col, light=1.18, dark=.74):
    """Rounded body part: a soft ellipse lit from the upper left."""
    n = max(2, int(max(rx, ry)))
    for k in range(n, 0, -1):
        t = k/n
        f = dark + (light - dark)*(1 - t)**.8
        ox, oy = -(1-t)*rx*.35, -(1-t)*ry*.4
        d.ellipse([cx+ox-rx*t, cy+oy-ry*t, cx+ox+rx*t, cy+oy+ry*t], fill=mul(col, f))


def leg(d, x0, y0, x1, y1, col, w=2, hoof=None):
    d.line([(x0, y0), (x1, y1)], fill=col, width=w)
    if hoof: d.line([(x1-1, y1), (x1+1, y1)], fill=hoof)


def animal(kind, view, f=0, act=None, rider=None):
    """kind horse / ox / elephant. Canvas 96x96, feet centre at (48, 88). Facing right for 'side'.
    Returns (image, saddle point) - the saddle is where a rider's hips sit."""
    big = Image.new('RGBA', (96*SS, 96*SS), (0, 0, 0, 0)); d = _Scaled(ImageDraw.Draw(big), SS)
    X, Y = 48, 88
    sw = [2, 0, -2, 0][f % 4]
    bob = 0 if sw else -1
    saddle = (X, Y-15)
    if kind == 'horse':
        C, D, M = hx('#7a4a2a'), hx('#3a2214'), hx('#24160e')
        gal = act == 'gallop'
        if view == 'side':
            s2 = sw * (1.6 if gal else 1)
            for (lx, s, far) in ((-5, -s2, True), (6, s2, True)):
                leg(d, X+lx, Y-8+bob, X+lx+s, Y, mul(D, .8), 2, hx('#1a1210'))
            d.line([(X-10, Y-13+bob), (X-13, Y-6+bob + (1 if f % 2 else 0))], fill=M, width=2)     # tail
            blob(d, X-5, Y-12+bob, 5, 4.5, C); blob(d, X+5, Y-12+bob, 5, 4.6, C); blob(d, X, Y-12+bob, 8, 4, C)
            d.polygon([(X+6, Y-15+bob), (X+10, Y-14+bob), (X+13, Y-21+bob), (X+9, Y-22+bob)], fill=mul(C, 1.05))     # neck
            d.line([(X+6, Y-16+bob), (X+9, Y-22+bob)], fill=M, width=2)                                           # mane
            blob(d, X+13, Y-20+bob, 3.6, 2.2, C)
            d.ellipse([X+14, Y-20+bob, X+18, Y-17+bob], fill=mul(C, .9))                                          # muzzle
            d.point((X+13, Y-21+bob), fill=hx('#120c08')); d.line([(X+10, Y-24+bob), (X+11, Y-22+bob)], fill=D)  # eye, ear
            for (lx, s) in ((-3, s2*.8), (8, -s2*.8)):
                leg(d, X+lx, Y-9+bob, X+lx+s, Y, C, 2, hx('#1a1210'))
            saddle = (X-1, Y-15+bob)
        elif view == 'front':
            for lx, s in ((-3, sw*.5), (3, -sw*.5)): leg(d, X+lx, Y-8+bob, X+lx, Y - (abs(s) > 0)*1, mul(C, .85), 2, hx('#1a1210'))
            blob(d, X, Y-12+bob, 5, 5, C)
            d.polygon([(X-2, Y-15+bob), (X+2, Y-15+bob), (X+2, Y-18+bob), (X-2, Y-18+bob)], fill=C)
            blob(d, X, Y-19+bob, 2.8, 3.8, C); d.line([(X, Y-23+bob), (X, Y-18+bob)], fill=M)
            d.point((X-2, Y-23+bob), fill=D); d.point((X+2, Y-23+bob), fill=D); d.point((X-1, Y-19+bob), fill=hx('#120c08')); d.point((X+1, Y-19+bob), fill=hx('#120c08'))
            saddle = (X, Y-15+bob)
        else:
            blob(d, X, Y-20+bob, 2.2, 2.4, mul(C, .9)); d.point((X-2, Y-23+bob), fill=D); d.point((X+2, Y-23+bob), fill=D)
            for lx, s in ((-3, sw*.5), (3, -sw*.5)): leg(d, X+lx, Y-8+bob, X+lx, Y - (abs(s) > 0)*1, mul(C, .85), 2, hx('#1a1210'))
            blob(d, X, Y-12+bob, 5.5, 5, C)
            d.line([(X, Y-14+bob), (X + (1 if f % 2 else -1), Y-5+bob)], fill=M, width=2)
            saddle = (X, Y-15+bob)
    elif kind == 'ox':
        C, D = hx('#8b5a3a'), hx('#4a2e1c'); HORN = hx('#efe6d2')
        if view == 'side':
            for (lx, s) in ((-6, -sw), (5, sw)): leg(d, X+lx, Y-5, X+lx+s*.6, Y, mul(D, .9), 2, hx('#1a1210'))
            d.line([(X-11, Y-9), (X-12, Y-3)], fill=D)
            blob(d, X-5, Y-8+bob, 5, 4.5, C); blob(d, X+4, Y-8+bob, 6, 5, C); blob(d, X, Y-8+bob, 9, 4, C)
            blob(d, X+6, Y-12+bob, 3, 2, mul(C, 1.05))                       # hump
            blob(d, X+11, Y-8+bob, 3.2, 2.6, mul(C, .92)); d.ellipse([X+12, Y-8+bob, X+15, Y-5+bob], fill=mul(C, .78))
            d.line([(X+10, Y-10+bob), (X+9, Y-13+bob)], fill=HORN); d.line([(X+12, Y-10+bob), (X+13, Y-13+bob)], fill=HORN)
            d.point((X+11, Y-9+bob), fill=hx('#120c08'))
            for (lx, s) in ((-4, sw), (7, -sw)): leg(d, X+lx, Y-6, X+lx+s*.6, Y, C, 2, hx('#1a1210'))
        elif view == 'front':
            for lx in (-3, 3): leg(d, X+lx, Y-5, X+lx, Y, mul(C, .85), 2, hx('#1a1210'))
            blob(d, X, Y-8+bob, 6, 5, C)
            blob(d, X, Y-8+bob, 3, 3.4, mul(C, .9)); d.ellipse([X-2, Y-6+bob, X+2, Y-4+bob], fill=mul(C, .75))
            d.arc([X-7, Y-15+bob, X-1, Y-9+bob], 180, 300, fill=HORN); d.arc([X+1, Y-15+bob, X+7, Y-9+bob], 240, 360, fill=HORN)
            d.point((X-1, Y-9+bob), fill=hx('#120c08')); d.point((X+1, Y-9+bob), fill=hx('#120c08'))
        else:
            d.arc([X-6, Y-15+bob, X-1, Y-10+bob], 180, 300, fill=HORN); d.arc([X+1, Y-15+bob, X+6, Y-10+bob], 240, 360, fill=HORN)
            for lx in (-3, 3): leg(d, X+lx, Y-5, X+lx, Y, mul(C, .85), 2, hx('#1a1210'))
            blob(d, X, Y-8+bob, 6, 5, C); d.line([(X, Y-9+bob), (X, Y-3+bob)], fill=D)
    else:   # elephant with a tower and its spearman
        C, D = hx('#8a8680'), hx('#5a5650'); TUSK = hx('#f2ecdc'); BL = hx('#5a3a72')
        up = act == 'charge' and f % 2 == 0
        if view == 'side':
            for (lx, s) in ((-9, -sw), (8, sw)): d.rounded([X+lx-2+s*.4, Y-11, X+lx+2+s*.4, Y], 1.5, fill=mul(D, .9))
            d.line([(X-16, Y-18), (X-17, Y-9)], fill=D)
            blob(d, X-7, Y-19+bob, 9, 9, C); blob(d, X+5, Y-19+bob, 9, 9.5, C); blob(d, X-1, Y-18+bob, 14, 8, C)
            for k in range(5): d.line([(X-10+k*4, Y-25+bob), (X-11+k*4, Y-12+bob)], fill=mul(C, .86))
            d.polygon([(X-9, Y-27+bob), (X+7, Y-28+bob), (X+8, Y-18+bob), (X-9, Y-17+bob)], fill=BL); d.line([(X-9, Y-18+bob), (X+8, Y-19+bob)], fill=GOLD)
            blob(d, X+15, Y-21+bob, 6, 6.5, C)
            blob(d, X+11, Y-19+bob, 4, 6, mul(C, .82), 1.05, .7)                                # ear
            if up: d.line([(X+20, Y-20+bob), (X+24, Y-26+bob), (X+26, Y-31+bob)], fill=C, width=3)
            else: d.line([(X+20, Y-18+bob), (X+22, Y-10+bob), (X+21, Y-3+bob)], fill=C, width=3)
            d.line([(X+18, Y-16+bob), (X+24, Y-14+bob)], fill=TUSK, width=2); d.point((X+17, Y-23+bob), fill=hx('#1a1410'))
            for (lx, s) in ((-6, sw), (11, -sw)): d.rounded([X+lx-2+s*.4, Y-12, X+lx+2+s*.4, Y], 1.5, fill=C); d.line([(X+lx-2+s*.4, Y), (X+lx+2+s*.4, Y)], fill=TUSK)
            tower = (X-1, Y-28+bob)
        elif view == 'front':
            for lx in (-5, 5): d.rounded([X+lx-2, Y-11, X+lx+2, Y], 1.5, fill=mul(C, .9))
            blob(d, X, Y-19+bob, 11, 9, C)
            for sx_ in (-1, 1): blob(d, X+sx_*9, Y-21+bob, 5, 7, mul(C, .82), 1.05, .7)
            blob(d, X, Y-22+bob, 6.5, 7, C)
            if up: d.line([(X, Y-20+bob), (X+1, Y-30+bob), (X+3, Y-34+bob)], fill=C, width=3)
            else: d.line([(X, Y-18+bob), (X, Y-6+bob), (X+2, Y-3+bob)], fill=C, width=3)
            d.line([(X-3, Y-17+bob), (X-5, Y-12+bob)], fill=TUSK, width=2); d.line([(X+3, Y-17+bob), (X+5, Y-12+bob)], fill=TUSK, width=2)
            d.point((X-3, Y-24+bob), fill=hx('#1a1410')); d.point((X+3, Y-24+bob), fill=hx('#1a1410'))
            tower = (X, Y-29+bob)
        else:
            for lx in (-5, 5): d.rounded([X+lx-2, Y-11, X+lx+2, Y], 1.5, fill=mul(C, .9))
            for sx_ in (-1, 1): blob(d, X+sx_*9, Y-22+bob, 4, 6, mul(C, .8), 1.0, .7)
            blob(d, X, Y-18+bob, 11, 10, C); d.line([(X, Y-14+bob), (X+1, Y-6+bob)], fill=D)
            d.polygon([(X-9, Y-27+bob), (X+9, Y-27+bob), (X+10, Y-18+bob), (X-10, Y-18+bob)], fill=BL)
            tower = (X, Y-29+bob)
        tx, ty = tower
        d.rectangle([tx-6, ty-7, tx+6, ty], fill=hx('#8a6a44')); d.rectangle([tx+2, ty-7, tx+6, ty], fill=hx('#6a4e30'))
        d.line([(tx-6, ty-7), (tx+6, ty-7)], fill=hx('#b08a5a'))
        saddle = tower
    k = {'elephant': .85}.get(kind, 1.0)     # elephants a touch smaller so units stay close to the people's scale
    n = round(96*k)
    sm = big.resize((n, n), Image.LANCZOS)
    im = Image.new('RGBA', (96, 96), (0, 0, 0, 0)); im.alpha_composite(sm, (48 - round(48*k), 88 - round(88*k)))
    saddle = (48 + (saddle[0]-48)*k, 88 + (saddle[1]-88)*k)
    a = im.split()[3].point(lambda v: 255 if v > 90 else 0); im.putalpha(a)
    if kind == 'elephant' and rider: rider(im, saddle[0], saddle[1] - 5)
    return im, saddle


def paste_animal(kind, x, y, view, flip=False, f=0, act=None, crew=None):
    """Hook for make_sprites: the animal's feet centre at (x, y). crew = (kit, view, flip) for a rider in the saddle /
    tower. Returns the saddle point on the sprite (for the rider's spear and shield)."""
    def rider(canvas, sx, sy):
        kit, rv, rflip = crew
        fig = figure(kit, rv, 0, None).crop((0, 0, 64, 76 - 15))
        fig = shrink(fig)
        if rflip != flip: fig = fig.transpose(Image.FLIP_LEFT_RIGHT)
        canvas.alpha_composite(fig, (int(sx - fig.width/2), int(sy - fig.height)))
    im, saddle = animal(kind, view, f, act, rider if crew and kind == 'elephant' else None)
    if crew and kind != 'elephant': rider(im, saddle[0], saddle[1] + 2)
    if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT); saddle = (96 - saddle[0], saddle[1])
    real.img.alpha_composite(im, (int(x) - 48, int(y) - 88))
    real.d = ImageDraw.Draw(real.img)
    return (int(x) - 48 + saddle[0], int(y) - 88 + saddle[1])
