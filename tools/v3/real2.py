"""'More realistic' pass on top of the grounded style: 1 textures, 2 weathering, 3 lighting.
Same geometry and detail as real.py; overrides its drawing helpers."""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import real as R0
from real import P, R, hx, mul, mix, lerp, faces

WARM, COOL = (255, 232, 190), (110, 124, 160)
DIRT = (92, 74, 54)
SC, TD, CD = 1, 4, 5     # V4 overrides: render scale, tile column / course spacing
_shade_poly = R0.shade_poly

def tint(c, t, amt): return mix(c[:3], t, amt)

def mask_of(pts):
    m = Image.new('L', R0.img.size, 0); ImageDraw.Draw(m).polygon([R(p) for p in pts], fill=255); return m

def apply(m, fn):
    """Run fn on the pixels of img under mask m (numpy float RGB)."""
    arr = np.array(R0.img).astype(float); mk = np.array(m).astype(float)/255.
    out = fn(arr[:, :, :3].copy(), mk)
    arr[:, :, :3] = arr[:, :, :3]*(1-mk[:, :, None]) + out*mk[:, :, None]
    R0.img.paste(Image.fromarray(arr.clip(0, 255).astype(np.uint8), 'RGBA')); R0.d = ImageDraw.Draw(R0.img)

def grime(face, z_span):
    """Weathering: dirt rising from the ground with uneven streaks, darker at the very bottom."""
    a, b, c, e = face
    m = mask_of(face)
    H = max(abs(e[1]-a[1]), 1)
    def fn(rgb, mk):
        h, w = rgb.shape[:2]
        ys = (np.arange(h)[:, None]+.5)/SC-.5; xs = (np.arange(w)[None, :]+.5)/SC-.5
        # height above the face's bottom edge at each x
        def bottom_y(x):
            t = np.clip((x - a[0]) / ((b[0]-a[0]) or 1), 0, 1); return a[1] + (b[1]-a[1])*t
        by = bottom_y(xs)
        up = np.clip(by - ys, 0, None)
        streak = 1 + .6*np.sin(xs*1.7 + 3*np.sin(xs*.31)) + np.random.uniform(-.2, .2, (1, w))
        reach = 8 + 6*streak
        k = np.clip(1 - up/reach, 0, 1)**1.3 * .75
        k[up > 40] = 0
        dirt = np.array(DIRT, float)[None, None, :]
        return rgb*(1-k[:, :, None]) + (rgb*.55 + dirt*.45)*k[:, :, None]
    apply(m, fn)

def cracks(face, n, col):
    a, b, c, e = face
    for _ in range(n):
        p = lerp(lerp(a, b, random.uniform(.1, .9)), lerp(e, c, random.uniform(.1, .9)), random.uniform(.3, .9))
        x, y = p
        for s in range(random.randint(3, 6)):
            nx, ny = x + random.choice((-1, 0, 1)), y + random.choice((1, 1, 2))
            R0.d.line([(int(x), int(y)), (int(nx), int(ny))], fill=col); x, y = nx, ny

def flaked_brick(face, col):
    """A patch where plaster has fallen off, showing brick courses underneath."""
    a, b, c, e = face
    u, v = random.uniform(.55, .8), random.uniform(.15, .3)
    p = lerp(lerp(a, b, u), lerp(e, c, u), v)
    x, y = int(p[0]), int(p[1])
    pts = [(x-5, y), (x-2, y-4), (x+4, y-5), (x+6, y-1), (x+3, y+3), (x-3, y+3)]
    R0.d.polygon(pts, fill=hx('#9a5a40'))
    for yy in range(y-4, y+3, 2): R0.d.line([(x-4, yy), (x+5, yy)], fill=hx('#7a4430'))
    for k, yy in enumerate(range(y-4, y+3, 2)):
        for xx in range(x-4 + (k % 2)*2, x+5, 4): R0.d.point((xx, yy+1), fill=hx('#7a4430'))
    R0.d.line(pts[:3], fill=mul(col, .7))

def mottle(face, amp):
    """Low-frequency blotches: uneven plaster, stains, sun-faded patches."""
    m = mask_of(face)
    def fn(rgb, mk):
        h, w = rgb.shape[:2]
        g = np.random.uniform(-1, 1, (h//(6*SC) + 2, w//(6*SC) + 2))
        big = np.array(Image.fromarray(((g+1)*127).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(float)/127 - 1
        return rgb * (1 + amp*big[:, :, None])
    apply(m, fn)

def block(i0, j0, w, dd, z0, z1, col, top=None, lit=1.0, shd=.72, edge=True, noise=.035):
    L, Rt = faces(i0, j0, w, dd, z0, z1)
    _shade_poly(L, tint(mul(col, lit*1.03), WARM, .16), 1.1, .78, noise=noise*1.9)
    mottle(L, .16)
    _shade_poly(Rt, tint(mul(col, shd*.95), COOL, .22), 1.0, .76, noise=noise*1.9)
    mottle(Rt, .16)
    if top is not None:
        _shade_poly([P(i0, j0, z1), P(i0+w, j0, z1), P(i0+w, j0+dd, z1), P(i0, j0+dd, z1)], tint(top, WARM, .08), 1.04, .94, noise=noise*1.6)
    if edge:
        R0.line(L[3], L[2], tint(mul(col, 1.18), WARM, .2)); R0.line(L[2], L[1], mul(col, .82))
    if z1 - z0 >= 4:
        grime(L, z1-z0); grime(Rt, z1-z0)
    if z1 - z0 >= 8 and col in (R0.PLASTER,):
        cracks(L, 3, mul(col, .7)); cracks(Rt, 2, mul(col, .55)); flaked_brick(L, col)
    if col == R0.MARBLE or col == mul(R0.MARBLE, .72):
        # veining and soft stains on marble
        for _ in range(int(abs(L[1][0]-L[0][0]) // 6)):
            p = lerp(lerp(L[0], L[1], random.random()), lerp(L[3], L[2], random.random()), random.random())
            R0.d.line([R(p), R((p[0]+random.randint(2, 5), p[1]+random.randint(-1, 1)))], fill=mul(col, .9))
    return L, Rt

def tiles(q, base, light=1.0, ridge_dir=None):
    """Worn roof: varied tiles (some sun-bleached, some dark and replaced), lichen and moss near the eaves."""
    a, b, c, e = q
    _shade_poly(q, tint(mul(base, light), WARM if light >= 1 else COOL, .08), 1.1, .86, noise=.07)
    L = math.hypot(b[0]-a[0], b[1]-a[1]); n = max(2, int(L // TD))
    H = math.hypot(e[0]-a[0], e[1]-a[1]); m = max(2, int(H // CD))
    for k in range(n):
        for t in range(m):
            r = random.random()
            if r < .2 or r > .88:
                f = .8 if r < .12 else 1.15
                u0, u1, v0, v1 = k/n, (k+1)/n, t/m, (t+1)/m
                cell = [lerp(lerp(a, b, u0), lerp(e, c, u0), v0), lerp(lerp(a, b, u1), lerp(e, c, u1), v0),
                        lerp(lerp(a, b, u1), lerp(e, c, u1), v1), lerp(lerp(a, b, u0), lerp(e, c, u0), v1)]
                R0.poly(cell, mul(base, light*f))
    for k in range(n+1):
        u = k/n
        R0.line(lerp(a, b, u), lerp(e, c, u), mul(base, light*.66))
        u2 = min(1, u + .35/n)
        R0.line(lerp(a, b, u2), lerp(e, c, u2), tint(mul(base, light*1.2), WARM, .15))
    for k in range(1, m):
        t = k/m; R0.line(lerp(a, e, t), lerp(b, c, t), mul(base, light*.82))
    # moss + lichen, mostly near the eave
    for _ in range(int(L*1.2)):
        u, v = random.random(), random.random()**2.2*.5
        p = lerp(lerp(a, b, u), lerp(e, c, u), v)
        R0.d.point(R(p), fill=random.choice((hx('#6f7a4a'), hx('#8a8f5a'), hx('#c9c08a'))))
    R0.line(a, b, mul(base, light*.5))

def darken_band(face, depth, amount=.7):
    """Ambient shade under the eaves: a soft gradient, darkest right under the roof."""
    a, b, c, e = face
    m = mask_of(face)
    top = min(e[1], c[1])
    def fn(rgb, mk):
        h, w = rgb.shape[:2]
        ys = (np.arange(h)[:, None]+.5)/SC-.5; xs = (np.arange(w)[None, :]+.5)/SC-.5
        t = np.clip((xs - e[0]) / ((c[0]-e[0]) or 1), 0, 1); ty = e[1] + (c[1]-e[1])*t
        k = np.clip(1 - (ys - ty)/(depth*2.6), 0, 1) * (1-amount*.75)
        k = np.where(ys >= ty, k, 0)
        return rgb*(1 - k[:, :, None]*.9) + np.array(COOL, float)[None, None, :]*k[:, :, None]*.0
    apply(m, fn)

def install():
    R0.block = block; R0.tiles = tiles; R0.darken_band = darken_band

# ---- units: more surface detail through a lighting pass over the finished sprite
def light_pass(im):
    """Warm key light from the upper left, cool fill on the shaded side, and contact shadow on the ground."""
    arr = np.array(im).astype(float)
    a = arr[:, :, 3] > 200
    h, w = a.shape
    # left-edge highlight: pixels whose left neighbour is transparent
    left = np.zeros_like(a); left[:, 1:] = a[:, 1:] & ~a[:, :-1]
    top = np.zeros_like(a); top[1:, :] = a[1:, :] & ~a[:-1, :]
    right = np.zeros_like(a); right[:, :-1] = a[:, :-1] & ~a[:, 1:]
    for mk, col, amt in ((left, WARM, .35), (top, WARM, .3), (right, COOL, .3)):
        arr[mk, :3] = arr[mk, :3]*(1-amt) + np.array(col, float)*amt
    return Image.fromarray(arr.clip(0, 255).astype(np.uint8), 'RGBA')

def render(maker, w=1, seed=1, units=False):
    install()
    random.seed(seed); np.random.seed(seed)
    # stronger, softer cast shadows
    real_render = R0.render
    im = real_render(maker, w, seed, units=False)
    if units:
        im = light_pass(im)
        a = im.split()[3].point(lambda v: 255 if v > 200 else 0)
        rim = a.filter(ImageFilter.MaxFilter(3))
        under = Image.new('RGBA', im.size, (34, 26, 22, 0)); under.putalpha(rim.point(lambda v: int(v*.8)))
        im = Image.alpha_composite(under, im)
    return im
