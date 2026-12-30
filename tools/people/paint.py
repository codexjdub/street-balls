# Surface pictures for one person: change the colours piece by piece, match borrowed skin to the face, shrink. Called by bake.mjs.
import json, os, sys, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
LIB, TMP, ID, BODY, HEAD, LEGS, HAIR = sys.argv[1:8]; S = 1024; F = np.float32

def find(who, kind): return next(iter(glob.glob(os.path.join(LIB, 'Assets/Avatars', who, 'Textures', '*_' + kind + '*.tga'))), None)
def load(who, kind, size=S): return np.asarray(Image.open(find(who, kind)).convert('RGB').resize((size, size), Image.LANCZOS), dtype=F)
def img(m): return Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8))
def mask(polys):
    m = Image.new('L', (S, S), 0); d = ImageDraw.Draw(m)
    for q in polys: d.polygon([(q[i] * S, q[i + 1] * S) for i in range(0, 6, 2)], fill=255)
    return np.asarray(m.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(1)), dtype=F) / 255
def soft(m): return np.asarray(img(m).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1)), dtype=F) / 255
def lum(a): return a @ np.array([.3, .59, .11], dtype=F)
def sat(a): mx = a.max(2); return (mx - a.min(2)) / (mx + 1)
def mix(a, b, m): return a * (1 - m[..., None]) + b * m[..., None]
def dye(a, m, tone, power=1.0, ref=None): # keep the folds, change the cloth's colour
    L = lum(a); r = ref or np.median(L[m > .6]); return mix(a, np.clip(np.array(tone, dtype=F) * ((L / r)[..., None] ** power), 0, 255), m)
def skin(a, m, tone):
    med = np.median(a[m > .8], 0); return mix(a, np.clip(tone * (a / med) ** 1.05, 0, 255), m)
def cheeks(h): return np.median(np.concatenate([h[360:410, x:x + 45].reshape(-1, 3) for x in (425, 555)]), 0)
def warm(a): return ((a[..., 0] > a[..., 2] * 1.22) & (lum(a) > 60)).astype(F)
def blue(a, m): return mix(a, a[..., ::-1], np.clip((sat(a) - .3) * 5, 0, 1) * m) # red marks turn blue
def noise(n, size, seed): return np.asarray(Image.fromarray((np.random.RandomState(seed).rand(size, size) * 255).astype(np.uint8)).resize((n, n), Image.BICUBIC), dtype=F) / 255
def curl(n, s1, s2): return ((np.abs(noise(n, 150, s1) - .5) * 2) * (np.abs(noise(n, 90, s2) - .5) * 2)) ** .6
CURL = np.array([34, 25, 20], dtype=F)

def save(a, name, full, lite):
    for kind, (size, q) in (('full', full), ('lite', lite)): Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize(size if isinstance(size, tuple) else (size, size), Image.LANCZOS).save(f'{TMP}/{ID}-{name}.{kind}.jpeg', quality=q, optimize=True, subsampling=0 if 'normal' in name else 2)

def where(tris): # where on the body each point of a picture is, and a little past the edge, so no other colour leaks in there
    X = np.full((S, S, 3), np.nan, F)
    for t in tris:
        q = np.array(t, dtype=F).reshape(3, 5); p = q[:, :2] * S; x0, y0 = np.floor(p.min(0) - 2).astype(int).clip(0, S - 1); x1, y1 = np.ceil(p.max(0) + 2).astype(int).clip(0, S - 1); gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); d = (p[1, 0] - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (p[1, 1] - p[0, 1])
        if abs(d) < 1e-6: continue
        b = ((gx - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (gy - p[0, 1])) / d; c = ((p[1, 0] - p[0, 0]) * (gy - p[0, 1]) - (gx - p[0, 0]) * (p[1, 1] - p[0, 1])) / d; e = 2.5 / max(1, np.ptp(p, 0).max()); ok = (b > -e) & (c > -e) & (b + c < 1 + e); X[gy[ok], gx[ok]] = (q[0, 2:] + b[..., None] * (q[1, 2:] - q[0, 2:]) + c[..., None] * (q[2, 2:] - q[0, 2:]))[ok]
    for _ in range(32):
        gap = np.isnan(X[..., 0])
        for by in ((0, 1), (0, -1), (1, 0), (-1, 0)): Y = np.roll(X, by, (0, 1)); ok = gap & np.isnan(X[..., 0]) & (np.nan_to_num(Y[..., 1]) > 1.25); X[ok] = Y[ok]
    return np.abs(np.nan_to_num(X[..., 0], nan=9)), np.nan_to_num(X[..., 1]), np.nan_to_num(X[..., 2]), np.isnan(X[..., 0])

uv = json.load(open(f'{TMP}/{ID}.json')); GOWN = 'gownAt' in uv
if GOWN: import qipao
M = {k: mask(v) for k, v in uv['body'].items()}; Z = np.zeros((S, S), F); top = np.clip(M.get('top', Z) + M.get('hand', Z), 0, 1); body = load(BODY, 'body_color'); head = load(HEAD, 'head_color'); legs = load(LEGS, 'body_color') if 'legs' in uv else None; tone = cheeks(head) * 1.02
W = {k: mask(v) for k, v in uv['legs'].items()} if 'legs' in uv else {}; flat = None

if GOWN: # her arms come from the shirt's owner, with a black watch; the shorts under the skirt are black too
    vy, vx = np.mgrid[0:S, 0:S].astype(F) / S; body = np.where(((vx > .5) & (vy > .24))[..., None], body[:, ::-1], body); top = ((vx < .338) | (vx > .662)).astype(F) * (vy < .56); shows = 1 - ((vx > .33) & (vx < .67) & (vy < .775) | (vy > .54) & ((vx < .34) | (vx > .66))).astype(F); body = mix(np.ones_like(body) * np.array([24, 26, 34], dtype=F), np.where(((vy > .775) & (np.abs(vx - .5) < .2))[..., None], 14 + lum(body)[..., None] * np.array([.13, .13, .14], dtype=F), body), shows); legs = np.ones_like(body) * tone
if ID == 'tempo': # brown-black locks bright enough to show their twists; the scalp is lit as hair
    xx, yy = np.meshgrid(np.linspace(0, 1, S), np.linspace(0, 1, S)); face = (((xx - .5) / .185) ** 2 + ((yy - .27) / .2) ** 2 < 1); area = ((yy < .36) & ~face) | ((yy > .6) & (xx > .37)) | ((yy > .6) & (xx > .125) & (yy < .85) & ~((xx < .22) & (yy > .8)))
    H = soft((lum(head) < 58).astype(F) * area); json.dump((np.asarray(img(H).filter(ImageFilter.MaxFilter(3)).resize((256, 256), Image.BOX)) > 120).astype(int).ravel().tolist(), open(f'{TMP}/{ID}-scalp.json', 'w'))
    locks = lambda a: np.clip(np.array([47, 34, 26], dtype=F) * ((np.minimum(lum(a), 40)[..., None] + 3) / 17) ** .95, 0, 150); raw = head.copy(); head = mix(head, locks(head), H)
    cloth = soft(top * (lum(body) < 78)); body = dye(skin(body, soft(top * (lum(body) > 92) * (body[..., 0] > body[..., 2] * 1.15)), tone), cloth, (76, 40, 108), 1.1); body = dye(body, M['pants'], (34, 33, 36), 0.6)
if len(sys.argv) > 8 and sys.argv[8]: # her own face under a chosen haircut: nose and mouth from FACE, plain skin, lids and brows from a second woman
    FACE = sys.argv[8]; yy, xx = np.mgrid[0:S, 0:S].astype(F) / S; side = np.abs(xx - .5); near = lambda a, r: np.asarray(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), dtype=F); ramp = lambda a, w: np.clip(a / w, 0, 1); blur = lambda a, r: np.asarray(img(a).filter(ImageFilter.GaussianBlur(r)), dtype=F) / 255; oval = lambda cx, cy, rx, ry, w: ramp(1.0 + w - np.hypot((xx - cx) / rx, (yy - cy) / ry), w)
    new = np.clip(load(FACE, 'head_color') * np.array([1.09, 1.12, 1.17], dtype=F), 0, 255); t1 = cheeks(new); second = load('Adults/Female_Adult_11', 'head_color'); second = np.clip(second * (t1 / cheeks(second)), 0, 255)
    pin = np.asarray(img(((yy < .100 - .30 * side) & (side < .16)).astype(F)).filter(ImageFilter.GaussianBlur(4)), dtype=F) / 255; pin = np.maximum(pin, blur(((side < .012 + .35 * (.128 - yy)) & (yy > .09) & (yy < .128)).astype(F), 3) * .8); second = mix(second, np.where((xx < .5)[..., None], np.roll(second, (int(.02 * S), int(.17 * S)), (0, 1)), np.roll(second, (int(.02 * S), -int(.17 * S)), (0, 1))), pin) # without her hairpin
    eyes = oval(.265, .93, .07, .07, .06); inner = np.maximum(eyes, ((yy > .62) & (xx < .145)).astype(F)); new = mix(new, np.where((xx > .5)[..., None], new[:, ::-1], new), blur(((yy > .365) & (yy < .47) & (side < .1)).astype(F), 5)); plain = mix(second, new, oval(.5, .40, .095, .085, .35)) # an even mouth
    tied = not HEAD.endswith(('_03', '_05')); mine = np.clip(head * (t1 / cheeks(head)), 0, 255); holes = np.maximum((np.hypot((side - .067) / .05, (yy - .283) / .032) < 1).astype(F), ((side < .11) & (yy > .29) & (yy < .47)).astype(F))
    if tied: # combed back: the hairline of the second woman, the tied-up part of her own dyed black
        black = lambda a: np.clip(np.array([33, 28, 27], dtype=F) * ((lum(a)[..., None] + 6) / 118) ** 1.25, 0, 120); own = ramp(yy - .5, .04) * (1 - ((yy > .62) & (xx > .46)) * 1.0); mine = np.where((yy > .5)[..., None] & ((yy > .62) & (xx > .46) & ((sat(head) > .3) | (lum(head) < 40)) & ~((warm(head) > 0) & (yy < .86) & (np.abs(xx - .5) < .04 + (.86 - yy) * .9) & (xx < .74)))[..., None], black(head), mine); head = mix(second, mine, ramp(yy - .49, .04)); hair = np.zeros((S, S), F)
    else: hair = ramp(100 - near(lum(mine), 1), 34) * (1 - holes) * (yy < .6); hair = np.maximum(hair, ramp(100 - near(lum(mine), 1), 34) * ((yy >= .6) & (xx >= .145)) * (1 - eyes)); head = np.where(hair[..., None] > .5, load(HEAD, 'head_color') * np.array([.74, .75, .79], dtype=F), mine)
    face = oval(.5, .315, .165, .165, .3); face = face * face * (3 - 2 * face) * (1 - hair); head = mix(head, plain, face)
    if tied: # the clip at the back is covered with hair, and the middle of the hairline is made from the hair beside it
        head = mix(head, np.roll(head, -int(.105 * S), 0), blur(((yy < .098) & (side > .345)).astype(F), 2)); to = .1 - side; sy = np.clip((yy + .47 * (to - side)) * S, 0, S - 1).astype(int); sx = np.clip((.5 + np.where(xx < .5, -to, to)) * S, 0, S - 1).astype(int); head = mix(head, head[sy, sx], blur(((side < .042) & (yy > .068) & (yy < .15)).astype(F), 5))
    rr = np.hypot(xx - .265, yy - .93); k = 1 - .17 * np.clip(1 - (rr / .046) ** 2, 0, 1); X = np.clip(((.265 + (xx - .265) * k) * S).astype(int), 0, S - 1); Y = np.clip(((.93 + (yy - .93) * k) * S).astype(int), 0, S - 1); head = mix(head, load(FACE, 'head_color')[Y, X], ramp(.075 - rr, .006) if not HEAD.endswith('_03') else ramp(.062 - rr, .004)); tone = t1 * 1.02 # brown eyes with larger irises
    body = dye(body, soft(top * (lum(body) < 82) * (sat(body) < .35)), (54, 54, 58), .8); body = skin(body, soft(M['hand'] * warm(body)), tone * .97); legskin = soft(warm(body) * (1 - top) * (lum(body) > 95) * (sat(body) > .25) * (yy > .3)); body = skin(body, legskin, tone * .97)
    if ID == 'echo': # black shorts under the dress, down to just above its hem
        body = mix(body, np.array([25, 23, 25], dtype=F) * (.8 + .5 * ramp(np.abs(yy - .72), .004))[..., None], soft(M['shoe'] * (yy < .728) * (yy > .5)))
    q = np.asarray(Image.open(find(HEAD, 'opacity_color')).convert('RGBA').resize((S, S), Image.LANCZOS), dtype=F); lash = ((xx < .075) & (yy < .23) | (xx > .94) & (yy > .6) & (yy < .87) if HEAD.endswith('_03') else (xx > .35) & (xx < .63) & (yy > .07) & (yy < .2) | (xx > .78) & (xx < .91) & (yy > .2) & (yy < .31)); dark = q[..., :3] * np.array([.92, .94, 1.0], dtype=F); loose = np.dstack([np.where(lash[..., None], dark, dark * 1.25 * np.array([1.06, 1.0, .93], dtype=F) + 5), q[..., 3] * np.where(lash, .62, 1)])
    if tied: q = np.asarray(Image.open(find(HEAD, 'opacity_color')).convert('RGBA').resize((S, S), Image.LANCZOS), dtype=F); loose = np.dstack([np.where((lum(q) if q.shape[2] == 3 else lum(q[..., :3]))[..., None] > 45, black(q[..., :3]) * 1.15, q[..., :3]), q[..., 3] * np.where((xx > .74) & (yy > .85) if HEAD.endswith('_01') else (xx < .35) & (yy > .7) & (yy < .84), .7, 1)])
if ID == 'echo':
    sys.dont_write_bytecode = True; import updo; H = updo.scalp(head); json.dump((np.asarray(img(H).resize((256, 256), Image.BOX)) > 128).astype(int).ravel().tolist(), open(f'{TMP}/{ID}-scalp.json', 'w')); head = updo.face(head, updo.blur(H, 1.5)); tone = cheeks(head); yy, xx = np.mgrid[0:S, 0:S].astype(F) / S; chest = soft(((np.abs(xx - .5) < .05) & (yy > .49) & (yy < .62)) * (lum(body) > 80)); bare = np.maximum(soft(M['hand'] * warm(body)), legskin); body = mix(body, body * tone / np.median(body[legskin > .8], 0), bare); body = mix(body, tone * (lum(body) / np.median(lum(body)[chest > .8]))[..., None] ** .6, chest)
if ID == 'sky':
    body = dye(body, soft(top * (sat(body) < .38) * (lum(body) < 100)), (36, 34, 37)); trim = soft(M['top'] * np.clip(1 - M['hand'], 0, 1) * (sat(body) < .3) * (lum(body) > 112)); body = dye(body, trim, (204, 146, 38), 0.9); body = dye(body, M['pants'], (122, 104, 76), 0.55); body = dye(body, soft(M['top'] * (body[..., 2] > body[..., 0] * 1.25) * (lum(body) > 30)), (205, 203, 198), 0.8) # jacket, shorts, T-shirt
    m = soft((lum(head) < 62).astype(F) * (np.linspace(0, 1, S)[:, None] < .52)); xx, yy = np.meshgrid(np.linspace(-1, 1, S), np.linspace(0, 1, S)); m = m * (1 - soft((((xx / .36) ** 2 + ((yy - .33) / .24) ** 2) < 1).astype(F)))
    json.dump((np.asarray(img(m).resize((128, 128), Image.BOX)) > 150).astype(int).ravel().tolist(), open(f'{TMP}/{ID}-scalp.json', 'w')); head = mix(head, CURL * (.45 + 1.5 * curl(S, 1, 2))[..., None], m)
if ID == 'dime': # the maker's name on the hoodie is covered with the same stripe from the other side of the zip
    x0, x1, y0, y1 = 531, 577, 506, 532; f = body.copy(); c = 1011.5 / 2; f[y0:y1, x0:x1] = body[y0:y1, int(2 * c - x1):int(2 * c - x1) + x1 - x0][:, ::-1]; m = Z.copy(); m[y0 + 3:y1 - 3, x0 + 3:x1 - 3] = 1; body = mix(body, f, np.asarray(img(m).filter(ImageFilter.GaussianBlur(1)), dtype=F) / 255); body = dye(body, M['pants'], (52, 54, 62), 0.7)
if ID == 'ghost':
    xx, yy = np.meshgrid(np.linspace(0, 1, S), np.linspace(0, 1, S)); face = ((xx - .5) / .165) ** 2 + ((yy - .31) / .19) ** 2 < 1
    H = soft((lum(head) < 72).astype(F) * ((yy < .47) & ~face)); small = img(H).resize((256, 256), Image.BOX); json.dump(np.asarray(small.filter(ImageFilter.GaussianBlur(9))).astype(int).ravel().tolist(), open(f'{TMP}/{ID}-puff.json', 'w'))
    json.dump((np.asarray(img(H).filter(ImageFilter.MaxFilter(3)).resize((256, 256), Image.BOX)) > 120).astype(int).ravel().tolist(), open(f'{TMP}/{ID}-scalp.json', 'w'))
    top95 = np.percentile(lum(head)[H > .8], 95); locks = lambda a: np.array([8, 6, 5], dtype=F) + np.array([58, 49, 44], dtype=F) * np.clip(lum(a)[..., None] / top95, 0, 1.15) ** 1.1; raw = head.copy()
    # The hat's shadow leaves the forehead, and the eyebrows get darker.
    blur = lambda a, r: np.asarray(img(a).filter(ImageFilter.GaussianBlur(r)), dtype=F) / 255; seen = ((lum(head) > 74) & (yy > .108)).astype(F); w = blur(seen, 16) + .02; low = np.dstack([blur(head[..., i] / 255 * seen, 16) / w * 255 for i in range(3)])
    g = Image.new('L', (S, S), 0); ImageDraw.Draw(g).polygon([(330, 262), (345, 105), (680, 105), (694, 262), (650, 256), (605, 243), (560, 236), (464, 236), (419, 243), (374, 256)], fill=255); shade = np.asarray(g.filter(ImageFilter.GaussianBlur(9)), dtype=F) / 255
    head = np.clip(head * (1 + shade[..., None] * (np.clip(cheeks(head) * .97 / np.maximum(low, 40), .9, 1.75) - 1)), 0, 255)
    g = Image.new('L', (S, S), 0); d = ImageDraw.Draw(g); brow = [(400, 264), (416, 251), (440, 244), (462, 246), (482, 254), (487, 263), (470, 261), (450, 258), (428, 259), (406, 268)]; d.polygon(brow, fill=255); d.polygon([(1024 - x, y) for x, y in brow], fill=255)
    hairs = np.asarray(Image.fromarray((np.random.RandomState(5).rand(256, 512) * 255).astype(np.uint8)).resize((S, S), Image.BICUBIC), dtype=F) / 255; head = mix(head, np.array([44, 34, 30], dtype=F) * np.ones_like(head), np.clip(np.asarray(g.filter(ImageFilter.GaussianBlur(3.2)), dtype=F) / 255 * (.5 + .4 * hairs), 0, .8))
    # A little darker and with more contrast, against the sun; the eyes and the mouth keep theirs, the whites are calmer.
    t0 = cheeks(head); inner = ((yy > .6) & (xx < .37) & (yy > .615 + .42 * np.clip(xx - .1, 0, 1))).astype(F); eye = lambda r: soft(((xx - .265) ** 2 + (yy - .93) ** 2 < r * r).astype(F))
    head = mix(np.clip(t0 * np.array([.84, .82, .84], dtype=F) * (np.clip(head, 1, 255) / t0) ** 1.22, 0, 255), head, inner); head = mix(head, head * .6, eye(.066)); head = mix(head, head * .55, eye(.027)); tone = cheeks(head) * 1.02; head = mix(head, locks(raw) * .5, H)
    # Denim jacket without its sleeves, white T-shirt, black shorts.
    body = mix(body, np.clip(body * np.array([.95, 1.12, 1.42], dtype=F), 0, 255), soft(M['top'] * (lum(body) < 170) * (sat(body) > .08))); body = dye(body, M['pants'], (38, 38, 42), 0.7)
if ID == 'rain': # bare chest: the neck and the collarbones come from that person's own head picture, and all of it gets the skin of his face
    x0, x1, y0, y1 = int(.005 * S), int(.3 * S), int(.15 * S), int(.46 * S); own = load(BODY, 'head_color', 2048)[int(.38 * 2048):int(.95 * 2048)]; body[y0:y1, x0:x1] = np.asarray(Image.fromarray(own.astype(np.uint8)).resize((x1 - x0, y1 - y0), Image.LANCZOS), dtype=F)
    body[int(.036 * S):int(.145 * S)] = np.where(np.abs(np.linspace(0, 1, S) - .5)[None, :, None] > .2, body[int(.03 * S)][None], body[int(.036 * S):int(.145 * S)]) # no swimming trunks
    yy = np.linspace(0, 1, S)[:, None] * np.ones((1, S)); xx = yy.T; sewn = (np.abs(xx - .5) < .17) & (yy > .815) & (yy < .87); near = lambda a, r: np.asarray(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), dtype=F)
    tan = tone * np.array([.72, .70, .72], dtype=F); rows = lambda d: np.median(body[int(d * S), int(.03 * S):int(.27 * S)], 0); body[:int(.145 * S)] = np.where(np.abs(xx[0] - .5)[None, :, None] > .2, np.median(body[int(.77 * S):int(.795 * S), int(.36 * S):int(.64 * S)].reshape(-1, 3), 0)[None, None], body[:int(.145 * S)]) # the waist is as light as the belly above it
    med = np.median(body[np.maximum(M['top'], M['hand']) > .8], 0); body = np.clip(tan * (np.clip(body, 1, 255) / med) ** 1.15, 0, 255); body = mix(body, tan * np.ones_like(body), sewn.astype(F))
    hx, hy, hz, off = where(uv['headAt']); edge = hy + .41 * (hz - .02); head = mix(head, np.clip(tan * (lum(head) / np.maximum(near(lum(head), 12), 20))[..., None], 0, 255), np.clip((1.725 - edge) / .05, 0, 1) * (hy > 1.3)); head = mix(head, tan * np.ones_like(head), (off & (np.hypot(xx - .5, yy - .5) < 9) & (yy > .62) & (yy < .9) & (xx > .4)).astype(F)) # the neck takes the colour of the shoulders
if ID == 'moose': # smudges on the face: the larger blotches are evened out, pores and beard stay
    big = load(HEAD, 'head_color', 2048); P = lambda x, y: (512 + x * 1.28, 300 + y * 1.28); g = Image.new('L', (2048, 2048), 0); d = ImageDraw.Draw(g)
    d.polygon([P(*q) for q in [(400, 62), (620, 140), (660, 200), (664, 262), (600, 320), (530, 350), (470, 335), (400, 250), (330, 335), (270, 350), (200, 320), (136, 262), (140, 200), (180, 140)]], fill=255)
    for box in ((225, 180, 352, 252), (448, 180, 575, 252)): d.ellipse([*P(*box[:2]), *P(*box[2:])], fill=0)
    for box in ((205, 142, 378, 184), (432, 142, 596, 190)): d.rectangle([*P(*box[:2]), *P(*box[2:])], fill=0)
    m = np.asarray(g.filter(ImageFilter.GaussianBlur(9)), dtype=F) / 255; yy, xx = np.mgrid[0:2048, 0:2048].astype(F); nose = np.clip(1 - abs(xx - 1024) / 70, 0, 1) * np.clip(1 - abs(yy - 660) / 110, 0, 1); t = np.dstack([188 + 6 * nose, 140 - 14 * nose, 116 - 8 * nose])
    for r, k, cap in ((26, 0.8, 1.5), (9, 0.62, 1.35)): low = np.asarray(Image.fromarray(big.astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), dtype=F); big = np.clip(big * (1 + (m * k * (1 - .55 * nose))[..., None] * (np.minimum(cap, t / np.maximum(40, low)) - 1)), 0, 255)
    head = np.asarray(Image.fromarray(big.astype(np.uint8)).resize((S, S), Image.LANCZOS), dtype=F); tone = cheeks(head) * 1.02
if ID == 'wonder':
    xx, yy = np.meshgrid(np.linspace(0, 1, S), np.linspace(0, 1, S)); side = np.abs(xx - .5); blur = lambda a, r: np.asarray(img(a).filter(ImageFilter.GaussianBlur(r)), dtype=F) / 255; near = lambda a, r: np.asarray(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), dtype=F)
    def edge(x, y, z): # the tank top is cut by shape: a round neck, wide straps, open armholes. How far inside its edge each point lies, in metres
        front = np.clip((z + .03) / .06, 0, 1); neck = (1.535 - .037 * front + 9.6 * x ** 2 - y) / np.sqrt(1 + (19.2 * x) ** 2); w, h = .055, .058; dx = np.minimum(x - .145 - w, 0) / w; dy = np.minimum(y - 1.54, 0) / h; f = np.hypot(dx, dy) + 1e-6
        return np.where((x < 8) & (y > .5), np.minimum(neck, (f - 1) * f / (np.hypot(dx / w, dy / h) + 1e-6)), -1)
    inside = lambda d: np.clip(d / .003 + .5, 0, 1); trim = lambda d: (1 - .25 * np.clip((.0075 - d) / .0015, 0, 1) + .12 * np.exp(-((d - .0075) / .0012) ** 2))[..., None]
    TEAL = np.array([12, 104, 106], dtype=F)
    hx, hy, hz, off = where(uv['headAt']); head = mix(head, cheeks(head) * np.ones_like(head), soft(((hy > 1.3) & (hy < 1.66) & ((sat(head) < .28) | (lum(head) < 60))).astype(F))) # no collar at the bottom of the neck
    # Her hair: bleached on top, dark at the roots. H is where it grows; the bun has its own corner of the picture. The roots come up to the same brightness, then all of it turns red.
    spot = ((xx - .5) / .2) ** 2 + ((yy - .34) / .215) ** 2 > 1; spot = spot & (yy < .47) | (yy > .62) & (xx > .64); H = np.clip((head[..., 1] / np.maximum(head[..., 0], 1) - .765) / .06, 0, 1) * (lum(head) > 25) * spot
    round_ = blur(H, 12); H = np.maximum(H, np.clip((135 - lum(head)) / 40, 0, 1) * spot * (round_ > .3)); H = np.maximum(H, np.asarray(img((H > .5).astype(F)).filter(ImageFilter.MaxFilter(25)).filter(ImageFilter.MinFilter(25)), dtype=F) / 255 * (round_ > .42)); H = np.maximum(H * spot, (((xx - .5) / .33) ** 2 + ((yy - .36) / .27) ** 2 > 1) * np.clip((.40 - yy) / .07, 0, 1)) * ((yy < .405) | (yy > .6))
    bun = Image.new('L', (S, S), 0); ImageDraw.Draw(bun).polygon([(x * S / 750, y * S / 750) for x, y in [(500, 750), (498, 640), (530, 614), (562, 592), (570, 556), (602, 520), (642, 500), (700, 487), (750, 487), (750, 750)]], fill=255); H = blur(np.where(yy > .6, np.asarray(bun, dtype=F) / 255, H), 1.6)
    ginger = lambda L: np.clip(np.array([52, 21, 13], dtype=F) + np.array([92, 52, 33], dtype=F) * np.clip(L / 215, 0, 1.12)[..., None] ** 1.5, 0, 255); L = np.clip(lum(head), 12, 255); even = L * (175 / np.clip(blur(L / 255 * H, 10) * 255 / (blur(H, 10) * 255 + .5) * 255, 45, 230)) ** .95
    # Her skin: a little darker and with more contrast, against the sun; the eyes and the mouth keep theirs.
    t0 = cheeks(head); inner = ((yy > .6) & (xx < .37) & (yy > .615 + .42 * np.clip(xx - .1, 0, 1)) & ~((hy > 1.3) & (hy < 1.7))).astype(F); head = mix(head, np.clip(t0 * np.array([.80, .77, .78], dtype=F) * (np.clip(head, 1, 255) / t0) ** 1.12, 0, 255), (1 - inner) * blur((((xx - .5) / .3) ** 2 + ((yy - .5) / .36) ** 2 < 1).astype(F), 30)); head = mix(head, head * .68, soft(((xx - .265) ** 2 + (yy - .93) ** 2 < .066 ** 2).astype(F))); tone = np.median(head[620:740, 470:555].reshape(-1, 3), 0) * 1.04
    head = mix(head, np.clip(tone * (lum(head) / np.maximum(near(lum(head), 12), 30))[..., None], 0, 255), np.clip((1.64 - hy) / .06, 0, 1) * (hy > 1.3)); head = mix(head, tone * np.ones_like(head), (off & (yy > .62) & (yy < .9) & (xx > .12) & (xx < .66)).astype(F)) # the same skin as the shoulders where they meet, and past the edge
    head = mix(head, np.clip(lum(head)[..., None] * np.array([1.42, .86, .62], dtype=F), 0, 255), soft(((side > .03) & (side < .125) & (yy > .232) & (yy < .262)).astype(F)) * np.clip((150 - lum(head)) / 60, 0, 1)); head = mix(head, ginger(175 * np.clip(even / 175, .3, 1.3) ** .62), H) # auburn eyebrows
    root = np.clip(blur((H > .3).astype(F), 16) * 6, 0, 1) * (1 - H) * (((yy < .25) & (side < .36)) | ((side > .3) & (yy < .5))) * (1 - np.clip((.055 - np.hypot(side - .25, (yy - .33) * .7)) / .01, 0, 1)); head = mix(head, np.array([176, 108, 74], dtype=F) * np.clip(lum(head) / 120, .82, 1.15)[..., None], root * np.clip((165 - lum(head)) / 55, 0, 1)) # the hair starts red, right from the skin
    r = np.hypot(xx - .2625, yy - .9315); head = mix(head, np.clip(np.array([44, 88, 140], dtype=F) * np.clip(lum(head) / 95, .25, 2.2)[..., None] ** .8, 0, 255), np.clip((.0205 - r) / .002, 0, 1) * np.clip((r - .0065) / .002, 0, 1) * .92) # blue eyes
    head = mix(head, np.asarray(Image.fromarray(head.clip(0, 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(31)), dtype=F), ((yy > .55) & (yy < .745) & ((side < .3) | (yy < .64))).astype(F)); head = head * (1 - .1 * (np.clip((.262 - yy) / .05, 0, 1) * np.clip((.24 - side) / .06, 0, 1) * (1 - H)))[..., None] # no necklace, and a soft shadow under the fringe
    cut = edge(hx, hy, hz); head = mix(head, TEAL * trim(cut), inside(cut) * (hy < 1.7)) # the shirt also covers the bottom of the neck
    # The grey shirt goes, the tank top is painted on the skin.
    hole = np.asarray(img(((((xx - .5) / .115) ** 2 + ((yy - .425) / .135) ** 2 < 1) & (sat(body) < .16)).astype(F)).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(3)), dtype=F) / 255 * (side < .105) * (yy > .3); folds = lum(body); body = mix(body, np.array([205, 150, 118], dtype=F) * np.ones_like(body), hole)
    bx, by, bz, _ = where(uv['at']); cut = edge(bx, by, bz); shirt = inside(np.where(by > 1.34, np.minimum(cut, .204 - bx), cut)) * (side < .165) # not on the arms
    sewn = (side < .165) & (yy > .815) & (yy < .87)
    was = soft(((sat(body) < .16) & (lum(body) > 40) & (side < .19)).astype(F)); body = skin(body, soft(warm(body) * (lum(body) > 88)), tone); wide = np.asarray(img(was).filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.GaussianBlur(2)), dtype=F) / 255; body = mix(body, tone * np.ones_like(body), np.maximum(wide * (1 - shirt) * (bx < 8), sewn))
    cloth = np.where(was > .5, folds, 165); cloth = near(np.where(cloth < 120, 150, cloth), 1); cloth = TEAL * (cloth / 160)[..., None] ** 1.1; body = mix(body, cloth * trim(cut), shirt)
    body = mix(body, TEAL * np.ones_like(body), blur(((sat(body) < .2) & (lum(body) > 60) & (bx > 8) & (side < .17) & ((yy < .1) | (yy > .55) & (yy < .79))).astype(F), .8)) # none of the old shirt along its side seams
    grey = soft(((sat(body) < .22) & (lum(body) > 45) & (by > 1.2) & (bx < 8) & (shirt < .02)).astype(F)); body = mix(body, tone * np.clip(lum(body) / lum(tone), .85, 1.05)[..., None], grey) # what is left of the old shirt at the armpits
    pants = np.asarray(img(M['pants']).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(2)), dtype=F) / 255; body = mix(body, np.array([31, 30, 34], dtype=F) + noise(S, 512, 7)[..., None] * 3, pants); flat = np.maximum(pants, sewn) # yoga pants: smooth black cloth, no pockets
    if 'seam' in uv: sx, sy, sz, so = where(uv['seam']); line = (np.abs(sz + .005) < .02) & (sx > 1.02) & (sx < 5) & ~so & (yy > .5) & (sy < 1.06); body = mix(body, TEAL * 1.05 * np.ones_like(body), blur(line.astype(F), 1.2) * pants) # a stripe down the side
if ID == 'wonder' and 'bare' in W: # bare legs from the one the tights were fitted to
    own = load('Professions/Sports_Female_01', 'body_color', 2048)[int(.66 * 2048):].copy(); other = np.asarray(img(((own[..., 2] > own[..., 1] * 1.02) | (own.max(-1) < 30)).astype(F)).filter(ImageFilter.MaxFilter(9)), dtype=F) / 255; own = mix(own, np.ones_like(own) * np.median(own[other < .1], 0), other); h = int(.4 * S); own = np.asarray(Image.fromarray(own.astype(np.uint8)).resize((S, h), Image.LANCZOS), dtype=F); m = np.asarray(img(W['bare']).filter(ImageFilter.MaxFilter(15)), dtype=F) / 255; legs[:h] = mix(legs[:h], own, m[:h]); med = np.median(legs[W['bare'] > .8], 0); legs = mix(legs, np.clip(tone * np.array([.97, .95, .95], dtype=F) * (np.clip(legs, 1, 255) / med) ** 1.1, 0, 255), m)
    rib = .93 + .07 * np.cos(np.linspace(0, 1, S)[None, :] * 2 * np.pi * 120) * np.ones((S, 1)); legs = mix(legs, np.array([222, 219, 212], dtype=F) * rib[..., None], ((yy > .41) & (yy < .5) & (xx < .31)).astype(F)) # crew socks
if ID == 'breeze': # light brown hair
    yy, xx = np.mgrid[0:S, 0:S].astype(F) / S; near = lambda a, r: np.asarray(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), dtype=F)
    LONG = 'Adults/Female_Adult_08'; brown = lambda L: np.clip(np.array([104, 71, 46], dtype=F) * np.clip(L, .35, 1.8)[..., None] ** .8, 0, 235)
    def level(L, m, r): w = near(m * 255, r) / 255; return L / np.maximum(near(L * m, r) / np.maximum(w, .03), 4) # the same brightness everywhere, only the strands are left
    tone = np.median(head[int(.70 * S):int(.76 * S), int(.46 * S):int(.54 * S)].reshape(-1, 3), 0); arms = soft(warm(body) * top * (sat(body) > .2)); body = skin(body, arms, tone); flat = 1 - shows
    inner = (yy > .6) & (xx < .36); eyes = ((np.abs(xx - .5) < .14) & (yy > .22) & (yy < .47)); black = head.max(2) < 9; masks = {'tail': np.where(black, 2, ((near(lum(head), 1) < 74) & ~inner).astype(int))[2::4, 2::4]}; H = soft(((near(lum(head), 1) < 74) & ~inner & ~eyes).astype(F)); masks['own'] = np.asarray(img(H * (yy < .6)).filter(ImageFilter.MinFilter(21)).filter(ImageFilter.GaussianBlur(14)).resize((256, 256), Image.BOX)).astype(int); head = mix(head, brown(level(np.minimum(lum(head), 44) + 6, H * ~black, 14)) * .96, H)
    brow = soft(((np.abs(np.abs(xx - .5) - .08) < .055) & (yy > .23) & (yy < .272) & (lum(head) < 105)).astype(F)); head = mix(head, np.clip(lum(head)[..., None] * np.array([1.35, .95, .68], dtype=F) + 8, 0, 255), brow)
    big = load(LONG, 'head_color'); inner = (yy > .6) & (xx < .325); face = (np.abs(xx - .5) < .15) & (yy > .2) & (yy < .47); void = big.max(2) < 10; HL = soft(((near(lum(big), 2) < 84) & ~inner & ~face).astype(F)); masks['long'] = np.where(np.asarray(img(void.astype(F)).filter(ImageFilter.MinFilter(5))) > 128, 2, (HL > .5).astype(int))[2::4, 2::4]; json.dump({k: m.ravel().tolist() for k, m in masks.items()}, open(f'{TMP}/{ID}-hair.json', 'w')); edge = np.asarray(img((near(lum(big), 1.5) < 60).astype(F)).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.MinFilter(13)).filter(ImageFilter.GaussianBlur(3)), dtype=F) / 255; tint = brown(level(np.minimum(lum(big), 58), HL * ~void, 26)); tint = np.where(void[..., None], np.array([92, 62, 40], dtype=F), tint)
if ID == 'breeze' and 'bare' in W: # bare legs from the one the shorts were fitted to, then somebody else's ankles in gold high heels
    own = load('Professions/Sports_Female_01', 'body_color', 2048)[int(.66 * 2048):].copy(); other = np.asarray(img(((own[..., 2] > own[..., 1] * 1.02) | (own.max(-1) < 30)).astype(F)).filter(ImageFilter.MaxFilter(9)), dtype=F) / 255; own = mix(own, np.ones_like(own) * np.median(own[other < .1], 0), other); h = int(.4 * S); own = np.asarray(Image.fromarray(own.astype(np.uint8)).resize((S, h), Image.LANCZOS), dtype=F); m = np.asarray(img(W['bare']).filter(ImageFilter.MaxFilter(15)), dtype=F) / 255; legs[:h] = mix(legs[:h], own, m[:h]); med = np.median(legs[W['bare'] > .8], 0); legs = mix(legs, np.clip(tone * np.array([.97, .95, .95], dtype=F) * (np.clip(legs, 1, 255) / med) ** 1.1, 0, 255), m)
    legs = qipao.pumps(legs, load('Adults/Female_Adult_02', 'body_color'), tone, uv['legsAt'])
if legs is not None:
    if 'skin' in W: legs = skin(legs, soft((legs[..., 0] > legs[..., 2] * 1.22) * W['skin']), tan if ID == 'rain' else tone)
    marks = np.clip((sat(legs) - .3) * 5, 0, 1)
    if ID == 'rain':
        cloth, band = (26, 52, 116), (206, 203, 196); raw = lum(legs); area = np.asarray(img(W['cloth']).filter(ImageFilter.MaxFilter(21)), dtype=F) / 255 * (np.linspace(0, 1, S)[:, None] < .2); L = near(np.where(raw < 60, np.median(raw[W['cloth'] > .6]), raw), 1); r = np.median(L[W['cloth'] > .6]); legs = mix(legs, np.clip(np.array(cloth, dtype=F) * np.clip(L / r, .8, 1.15)[..., None], 0, 255), np.maximum(W['cloth'], area)); yy = np.linspace(0, 1, S)[:, None]; legs = dye(legs, W['cloth'] * np.clip((.040 - yy) / .003, 0, 1) * (np.abs(xx - .5) > .19), band, 1); legs = blue(legs, W['shoe'])
    if ID == 'tempo': legs = dye(legs, W['shoe'] * (1 - marks), (44, 42, 46), 0.9, 190); legs = dye(legs, W['shoe'] * marks, (120, 70, 176), 0.6) # black with purple marks
    if ID == 'sky': legs = dye(legs, W['shoe'] * marks, (204, 146, 38), 0.6)
    if ID == 'dime': legs = blue(legs, W['shoe']); legs = dye(legs, W['shoe'] * (1 - marks) * (lum(legs) > 60), (70, 104, 176), 1.0, 190)
    if ID == 'ghost': # bare arms as tanned as his face, and no trace of the strap on the shoulders
        legs = blue(legs, W['shoe']); y = np.linspace(0, 1, S)[:, None]; x = np.abs(np.linspace(0, 1, S)[None, :] - .5); tan = tone * np.array([.87, .84, .83], dtype=F)
        legs = skin(legs, soft(warm(legs) * W['skin']), tan); legs = skin(legs, soft(warm(legs) * W['other'] * (1 - W['shoe']) * (y > .25)), tan)
        legs = mix(legs, tan * np.ones_like(legs), soft(((x < .2) & (y > .27) & (y < .63)) * np.asarray(img(1 - warm(legs)).filter(ImageFilter.MaxFilter(11)), dtype=F) / 255))
    if ID == 'moose': legs = dye(legs, W['shoe'] * (1 - marks) * (lum(legs) > 60), (168, 126, 80), 0.9, 190); legs = dye(legs, W['shoe'] * marks, (232, 226, 214), 0.6) # tan suede
if ID == 'fan1': body = dye(body, soft(top * (body[..., 2] > body[..., 0] * .93) * (lum(body) > 40)), (158, 98, 62)) # a rust-brown shirt
if ID == 'fan3': body = skin(body, soft(warm(body) * top), np.median(head[590:640, 400:620].reshape(-1, 3), 0) * 1.05) # as dark as the neck she borrowed
if ID == 'fan4': body = dye(body, soft(top * (body[..., 0] > body[..., 1] * 1.8)), (196, 186, 164), 0.8) # a cream track top
if ID == 'fan5': cloth = soft(top * (lum(body) < 78)); body = dye(skin(body, soft(top * (lum(body) > 92) * (body[..., 0] > body[..., 2] * 1.15)), tone), cloth, (186, 138, 46), 0.9); cap = soft((sat(head) < .26) * (lum(head) > 45)); head = dye(head, cap, (30, 30, 34), 0.3) # mustard hoodie, black cap

if ID == 'fan7': body = skin(body, soft(warm(body) * top), tone * 1.02) # as light as the face she borrowed
if ID.startswith('fan'): # one picture for the whole fan
    for kind, n, q in (('full', 768, 84), ('lite', 512, 80)):
        o = Image.new('RGBA', (n * 3 // 2, n), (0, 0, 0, 255)); fit = lambda a, k: Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((k, k), Image.LANCZOS); o.paste(fit(body, n), (0, 0)); o.paste(fit(head, n // 2), (n, 0)); h = find(HEAD, 'opacity_color')
        if h: o.paste(Image.open(h).convert('RGBA').resize((n // 2, n // 2), Image.LANCZOS), (n, n // 2))
        o.save(f'{TMP}/{ID}-all_color.{kind}.webp', quality=q, method=6)
else:
    save(body, 'body_color', (1024, 84), (1024, 78)); N = load(BODY, 'body_normal')
    if ID == 'rain': N[y0:y1, x0:x1] = np.asarray(Image.fromarray(load(BODY, 'head_normal', 2048)[int(.38 * 2048):int(.95 * 2048)].astype(np.uint8)).resize((x1 - x0, y1 - y0), Image.LANCZOS), dtype=F); N[int(.036 * S):int(.145 * S)] = np.where(np.abs(xx[0] - .5)[None, :, None] > .2, np.array([128, 128, 255], dtype=F), N[int(.036 * S):int(.145 * S)]); N = mix(N, np.array([128, 128, 255], dtype=F) * np.ones_like(N), sewn.astype(F))
    save(N if flat is None else mix(N, np.array([128, 128, 255], dtype=F) * np.ones_like(N), flat), 'body_normal', (1024, 80), (512, 80)); save(head, 'face_color', (1024, 84), (768, 80)); NH = load(HEAD, 'head_normal'); NH = mix(NH, load('Adults/Female_Adult_11', 'head_normal'), np.maximum(face, 1 - ramp(yy - .49, .04)) if tied else face) if len(sys.argv) > 8 and sys.argv[8] else NH; NH = updo.smooth(NH) if ID == 'echo' else NH; save(NH, 'face_normal', (512, 80), (256, 80))
    if legs is not None: save(legs, 'legs_color', (768, 84), (512, 80)); NL = load(LEGS, 'body_normal')
    if legs is not None and 'bare' in W: NL[:int(.4 * S)] = np.asarray(Image.fromarray(load('Professions/Sports_Female_01', 'body_normal', 2048)[int(.66 * 2048):].astype(np.uint8)).resize((S, int(.4 * S)), Image.LANCZOS), dtype=F)
    if GOWN: n2 = load('Adults/Female_Adult_02', 'body_normal'); NL[int(.4 * S):] = 128, 128, 255; NL[int(.45 * S):int(.45 * S) + int(.28 * S)] = n2[:int(.28 * S)]; NL[int(.8 * S):int(.8 * S) + S - int(.85 * S)] = n2[int(.85 * S):]; NL = mix(NL, np.ones_like(NL) * np.array([128, 128, 255], dtype=F), qipao.ankle(uv['legsAt'])[..., 0])
    if legs is not None: save(NL, 'legs_normal', (512, 80), (256, 80))
    if len(sys.argv) > 8 and sys.argv[8]:
        for kind, w in (('full', 1024 if ID == 'echo' else 768), ('lite', 640 if ID == 'echo' else 512)): (updo.hair(loose) if ID == 'echo' else Image.fromarray(np.clip(loose, 0, 255).astype(np.uint8), 'RGBA')).resize((w, w), Image.LANCZOS).save(f'{TMP}/{ID}-hair_color.{kind}.webp', quality=82, method=6, exact=True)
    if ID in ('tempo', 'ghost'): # loose hair above, the scalp below
        n = 768; q = np.asarray(Image.open(find(HAIR, 'opacity_color')).convert('RGBA').resize((n, n), Image.LANCZOS), dtype=F); o = np.zeros((n * 2, n, 4), F); o[:n, :, :3] = locks(q[..., :3]); o[:n, :, 3] = q[..., 3]; o[n:, :, :3] = np.asarray(img(locks(raw) / 255).resize((n, n), Image.LANCZOS), dtype=F) * (np.asarray(img(H).filter(ImageFilter.MaxFilter(15)).resize((n, n)), dtype=F) > 30)[..., None]; o[n:, :, 3] = 255
        for kind, w in (('full', 768), ('lite', 512)): Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), 'RGBA').resize((w, w * 2), Image.LANCZOS).save(f'{TMP}/{ID}-hair_color.{kind}.webp', quality=82, method=6, exact=True)
    if ID == 'breeze': # loose hair above, the hair on the head below
        n = 1024; q = np.asarray(Image.open(find(LONG, 'opacity_color')).convert('RGBA').resize((n, n), Image.LANCZOS), dtype=F); o = np.zeros((n * 2, n, 4), F); lash = ((np.mgrid[0:n, 0:n][1] / n > .66) & (np.mgrid[0:n, 0:n][0] / n > .6) & (np.mgrid[0:n, 0:n][1] / n < .855))[..., None]; o[:n, :, :3] = np.where(lash, q[..., :3], brown(level(lum(q[..., :3]) + 2, (q[..., 3] > 90).astype(F), 20))); o[:n, :, 3] = q[..., 3]; o[n:, :, :3] = tint; o[n:, :, 3] = np.clip((np.maximum(HL * np.where((yy < .3) & (np.abs(xx - .5) < .3), edge, 1), np.asarray(img(void.astype(F)).filter(ImageFilter.MaxFilter(7)), dtype=F) / 255 * ((yy < .5) | (yy > .62))) - .35) / .3, 0, 1) * 255
        for kind, w in (('full', 1024), ('lite', 640)): Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), 'RGBA').resize((w, w * 2), Image.LANCZOS).save(f'{TMP}/{ID}-hair_color.{kind}.webp', quality=84, method=6, exact=True)
    if ID == 'sky': # tight curls, and one solid patch of them (at 103, 342) for the scalp
        a = np.asarray(Image.open(find(HEAD, 'opacity_color')).convert('RGBA').resize((640, 640), Image.LANCZOS).split()[3], dtype=F); k = curl(640, 3, 4); a = np.where(a > 8, np.clip(a * (.8 + .5 * k), 0, 255), 0); a[342:447, 103:208] = 255; h = Image.fromarray(np.dstack([CURL * (.45 + 1.5 * k)[..., None], a]).clip(0, 255).astype(np.uint8), 'RGBA')
        for kind in ('full', 'lite'): h.save(f'{TMP}/{ID}-hair_color.{kind}.webp', quality=82, method=6, exact=True)
    if ID == 'wonder': # from the top: loose hair, the hair painted on the scalp, and combed strands that gather into points, for the fringe
        json.dump((np.asarray(img(H).resize((256, 256), Image.BOX), dtype=F) > 150).astype(int).ravel().tolist(), open(f'{TMP}/{ID}-scalp.json', 'w')); pic = lambda c, a: Image.fromarray(np.dstack([c, a]).clip(0, 255).astype(np.uint8), 'RGBA')
        q = np.asarray(Image.open(find(HEAD, 'opacity_color')).convert('RGBA'), dtype=F); loose = pic(mix(q[..., :3], ginger(185 * (np.clip(lum(q[..., :3]), 8, 255) / 185) ** .7), np.clip((sat(q[..., :3]) - .15) / .1, 0, 1)), q[..., 3])
        scalp = pic(ginger(np.clip(175 * np.clip(even / 175, .2, 1.4) ** 1.25, 0, 235)), np.where(np.asarray(img((H > .85).astype(F)).filter(ImageFilter.MinFilter(9)), dtype=F) > 128, 255, H * 200))
        w, h = 2048, 1024; rng = np.random.default_rng(5); L, A = Image.new('L', (w, h), 120), Image.new('L', (w, h), 0); dl, da = ImageDraw.Draw(L), ImageDraw.Draw(A); tips = np.sort(rng.uniform(-20, w + 20, 74)); ends = rng.uniform(.93, 1, 74); u = np.linspace(-1, 1, 2100); T = np.linspace(0, 1, 16)
        for x in rng.permutation(w * (.5 + .5 * np.sign(u) * np.abs(u) ** .82)):
            j = int(np.abs(tips - x).argmin()); end = min(.99, ends[j] - abs(x - tips[j]) / 420 + rng.uniform(-.05, .02)); to = x + (tips[j] - x) * .6 + 14 * np.sin(j * 1.7); start = rng.uniform(0, .1); light = int(np.clip(rng.normal(150, 38) + 12 * np.sin(j * 2.3), 60, 235)); P = [(x + (to - x) * t ** 2.2 + 5 * np.sin(t * 3 + j), (start + (end - start) * t) * h) for t in T]; wide = rng.uniform(5, 9)
            for a, b, t in zip(P, P[1:], T): z = max(1, int(round(wide * (1 - t ** 4 * .62)))); dl.line([a, b], fill=int(np.clip(light * (1 + .12 * np.sin(t * 5 + j)), 0, 255)), width=z); da.line([a, b], fill=255, width=z)
        c = Image.fromarray(ginger(np.asarray(L, dtype=F)).clip(0, 255).astype(np.uint8))
        for kind, n in (('full', 768), ('lite', 512)): o = Image.new('RGBA', (n, n * 5 // 2)); strands = c.resize((n, n // 2), Image.LANCZOS); strands.putalpha(A.resize((n, n // 2), Image.LANCZOS)); o.paste(loose.resize((n, n), Image.LANCZOS), (0, 0)); o.paste(scalp.resize((n, n), Image.LANCZOS), (0, n)); o.paste(strands, (0, n * 2)); o.save(f'{TMP}/{ID}-hair_color.{kind}.webp', quality=84, method=6, exact=True)
    if GOWN:
        NB = load(BODY, 'body_normal'); a, b = int(.335 * S), int(.665 * S); NG = np.asarray(Image.fromarray(NB[:, a:b].astype(np.uint8)).resize((S, S), Image.LANCZOS), dtype=F); flatN = np.ones_like(NG) * np.array([128, 128, 255], dtype=F); vy = np.mgrid[0:S, 0:S][0][..., None] / S; NG = np.where(vy > .8, flatN, flatN + (NG - flatN) * .6)
        save(qipao.folds(qipao.bodice(uv['gownAt']), NG), 'gown_color', (1024, 82), (896, 76)); save(NG, 'gown_normal', (512, 80), (256, 80)); save(qipao.skirt(uv['skirtAt'], .758, .655), 'skirt_color', ((1024, 640), 82), ((896, 560), 76)); save(flatN, 'skirt_normal', (64, 80), (64, 80))
