# Paints what updo.mjs shapes: Echo's brown strands, and her face.
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
F = np.float32; S = 1024
lum = lambda a: a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11
pic = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
blur = lambda a, r: np.asarray(pic(a).filter(ImageFilter.GaussianBlur(r)), dtype=F) / 255
mix = lambda a, b, m: a + (b - a) * (m[..., None] if m.ndim == 2 else m)
def brown(L): # from a brightness (0..1) to warm brown
    L = np.clip(L, 0, 1)[..., None]; dark, mid, light = (np.array(c, dtype=F) for c in ((34, 23, 18), (90, 63, 49), (156, 116, 91)))
    return np.where(L < .5, dark + (mid - dark) * L * 2, mid + (light - mid) * (L * 2 - 1))
def strands(w, h, tips, n, wide, seed, cover=1., tail=.93, bend=1., loose=.25): # hair that gathers into points; w and h in pixels
    rng = np.random.default_rng(seed); L, A = Image.new('L', (w, h), 110), Image.new('L', (w, h), 0); dl, da = ImageDraw.Draw(L), ImageDraw.Draw(A); at = np.linspace(.5, tips - .5, tips) / tips * w + rng.uniform(-loose, loose, tips) * w / tips; ends = rng.uniform(tail, .995, tips); T = np.linspace(0, 1, 20)
    for x in rng.permutation(np.linspace(0, w, n)):
        j = int(np.abs(at - x).argmin()); gap = abs(x - at[j]) / (w / tips)
        if rng.uniform() > cover + (1 - cover) * (1 - gap * 2): continue
        end = min(.995, ends[j] - gap * (.32 if tail > .8 else .5) * rng.uniform(.6, 1.2)); to = x + (at[j] - x) * .82; light = np.clip(rng.normal(.47, .1) + .07 * np.sin(j * 2.3 + 1), .12, .95); a, b = rng.uniform(0, 6), rng.uniform(1.5, 4)
        P = [(x + (to - x) * t ** 2 + bend * w * .008 * np.sin(t * b + a), end * t * h) for t in T]; z0 = rng.uniform(.6, 1.3) * wide
        for p, q, t in zip(P, P[1:], T): z = max(1, int(round(z0 * (1 - .65 * t ** 3)))); dl.line([p, q], fill=int(255 * np.clip(light * (.72 + .28 * min(1, t * 5)) * (1 + .16 * np.sin(t * 6 + j)), 0, 1)), width=z); da.line([p, q], fill=255, width=z)
    return np.asarray(L, dtype=F) / 255, np.asarray(A, dtype=F) / 255
def hair(loose): # the whole picture; loose is the old one, for the lashes
    n = 2048; L, A = np.full((n, n), .42, F), np.zeros((n, n), F)
    def put(u0, u1, d1, got): x = int(u0 * n); l, a = got; L[:l.shape[0], x:x + l.shape[1]] = l; A[:l.shape[0], x:x + l.shape[1]] = a
    size = lambda u0, u1, d1: (int((u1 - u0) * n), int(d1 * n))
    put(0, .46, 1, strands(*size(0, .46, 1), 26, 1300, 5, 3)); put(.48, .70, 1, strands(*size(.48, .70, 1), 4, 560, 6, 5, tail=.95, loose=0, bend=.6)); put(.72, 1, .815, strands(*size(.72, 1, .815), 4, 340, 6, 8, cover=.7, tail=.9, loose=.04, bend=1.))
    c = brown(L); o = np.dstack([c, A * 255]); q = np.asarray(Image.fromarray(np.clip(loose, 0, 255).astype(np.uint8), 'RGBA').resize((n, n), Image.LANCZOS), dtype=F); y, x = int(.835 * n), int(.72 * n); o[y:, x:] = q[y:, x:]; o[y:, x:, :3] = np.minimum(o[y:, x:, :3], np.array([46, 34, 30], dtype=F))
    return Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), 'RGBA')
def scalp(head): # where her own hair is painted on the head
    yy, xx = np.mgrid[0:S, 0:S].astype(F) / S; side = np.abs(xx - .5); face = (side / .215) ** 2 + ((yy - .36) / .245) ** 2 < 1; ear = (side > .2) & (side < .295) & (yy > .285) & (yy < .425); m = (lum(head) < 78) & (yy < .5) & ~face & ~ear
    return np.asarray(pic(m.astype(F)).filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.MaxFilter(5)), dtype=F) / 255
def smooth(N): # rounder light on her skin, and none of the folds below the eyes
    yy, xx = np.mgrid[0:S, 0:S].astype(F) / S; side = np.abs(xx - .5); flat = np.ones_like(N) * np.array([128, 128, 255], dtype=F); eyes = blur(((side > .025) & (side < .125) & (yy > .26) & (yy < .335)).astype(F), 6); return mix(N, flat, np.maximum(.45 * (yy < .6), eyes * .95))
def fair(a): return np.clip(lum(a)[..., None] * np.array([1.13, .98, .88], dtype=F) * .5 + a * np.array([1.0, 1.02, 1.05], dtype=F) * .5, 0, 255) * .99 # fair, less orange
def face(head, H):
    yy, xx = np.mgrid[0:S, 0:S].astype(F) / S; side = np.abs(xx - .5); near = lambda r: np.dstack([np.asarray(Image.fromarray(np.clip(head[..., i], 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), dtype=F) for i in range(3)]); spot = lambda x, y, rx, ry: np.clip(1 - np.hypot((side - x) / rx, (yy - y) / ry), 0, 1); sm = lambda a: a * a * (3 - 2 * a)
    skin = (yy < np.interp(xx, [0, .13, .23, .39, .5, .55, .64, .74, 1], [.63, .635, .66, .80, .85, .835, .735, .625, .62]).astype(F)) & (lum(head) > 45); soft = blur((skin & (H < .5)).astype(F), 2)
    # The old brows go: skin from just above them.
    gone = blur(((side > .018) & (side < .118) & (yy > .226) & (yy < .263 - .05 * np.clip(side - .06, 0, 1))).astype(F), 4); head = mix(head, np.roll(head, int(.034 * S), 0), gone)
    calm = near(7); keep = np.clip(sm(np.clip(spot(.069, .283, .06, .034) * 2.2, 0, 1)) + sm(np.clip(spot(0, .405, .075, .035) * 2.2, 0, 1)) + sm(np.clip(spot(.0, .352, .035, .02) * 2.2, 0, 1)), 0, 1) # smooth, but the eyes, the nose and the mouth stay sharp
    head = mix(head, calm + (head - calm) * .35, soft * (1 - keep)); head = mix(head, fair(head), soft)
    head = mix(head, head * np.array([1.04, .9, .9], dtype=F), sm(spot(.125, .345, .085, .05)) * .55) # a little colour on the cheeks
    below = blur(((side > .03) & (side < .118) & (yy > .2985 - 4 * (side - .072) ** 2) & (yy < .325)).astype(F), 4); head = mix(head, np.maximum(head, near(16) * np.array([1.05, 1.03, 1.02], dtype=F)), below * .85) # no shadows below the eyes
    m = Image.new('L', (S * 2, S * 2), 0); ImageDraw.Draw(m).polygon([(2 * S * x, 2 * S * y) for x, y in ((.449, .4065), (.462, .397), (.478, .3885), (.489, .3855), (.5, .388), (.511, .3855), (.522, .3885), (.538, .397), (.551, .4065), (.536, .419), (.518, .4265), (.5, .4285), (.482, .4265), (.464, .419))], fill=255); lips = np.asarray(m.resize((S, S), Image.LANCZOS).filter(ImageFilter.GaussianBlur(2.6)), dtype=F) / 255
    corner = blur((spot(.0555, .4075, .016, .012) > .12).astype(F), 3); head = mix(head, np.maximum(head, near(14) * .9), corner * .85) # the corners of the mouth do not turn up in a dark line
    L = lum(head)[..., None]; head = mix(head, np.array([194, 116, 109], dtype=F) * np.clip(L / 128, .3, 1.35) ** .75, lips * (.78 - .4 * np.clip(side / .055, 0, 1) ** 2))
    # Straight, soft brows.
    g = Image.new('L', (S * 2, S * 2), 0); d = ImageDraw.Draw(g); rng = np.random.default_rng(2)
    for x in np.linspace(0, 1, 150):
        bx, by = .034 + .076 * x, .2495 - .0035 * np.sin(x * 2.4) + .0045 * x ** 3; tall = .0088 * (1 - .75 * x ** 2.2) * min(1, .45 + x * 3)
        for s in (-1, 1): y = by + rng.uniform(-.6, .9) * tall; a = 2 * S * (.5 + s * bx); d.line([(a, 2 * S * (y + tall * .55)), (a + s * 2 * S * (.007 + .004 * x), 2 * S * (y - tall * .5 + .003 * x))], fill=int(rng.uniform(150, 255)), width=3)
    head = mix(head, np.ones_like(head) * np.array([84, 60, 49], dtype=F), np.asarray(g.resize((S, S), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.1)), dtype=F) / 255 * .8)
    # A fine brown line along the upper lids.
    head = mix(head, head * np.array([.62, .52, .5], dtype=F), blur((np.abs(yy - (.2715 + .9 * (side - .071) ** 2 * 3.2)) < .0022).astype(F) * (side > .052) * (side < .108), 1.3)); inner = blur((spot(.036, .288, .012, .022) > .15).astype(F), 5); head = mix(head, near(12) * 1.0, inner * .8) # and nothing dark beside the nose
    shade = np.clip((125 - lum(head)) / 60, 0, 1) * np.clip(spot(.069, .28, .06, .03) * 3, 0, 1); head = mix(head, lum(head)[..., None] * np.array([1.12, .97, .92], dtype=F), shade * .75) # brown, not red, around them
    # Her eyes: large grey-brown irises with a dark rim.
    rr = np.hypot(xx - .265, yy - .93); a = np.arctan2(yy - .93, xx - .265); rays = .5 + .5 * np.sin(a * 41 + 3 * np.sin(a * 7)); R1 = .0215; iris = np.array([88, 66, 57], dtype=F) * (.72 + .3 * (rr / R1) + .22 * rays)[..., None]; iris = mix(iris, np.ones_like(iris) * np.array([34, 27, 25], dtype=F), np.clip((rr - R1 * .7) / (R1 * .3), 0, 1) * .9); iris = mix(iris, np.ones_like(iris) * np.array([14, 11, 11], dtype=F), np.clip((R1 * .4 - rr) / .002, 0, 1)); iris = mix(iris, np.ones_like(iris) * 250, np.clip((.0044 - np.hypot(xx - .2595, yy - .9262)) / .0012, 0, 1)); head = mix(head, iris, np.clip((R1 - rr) / .0016, 0, 1))
    # Brown roots under the new hair.
    return mix(head, brown(.12 + lum(head) / 255 * 1.1), np.maximum(H, blur(((lum(head) < 70) & (side > .24) & (yy > .27) & (yy < .33)).astype(F), 2)))
