# Surface pictures for one person: change the colours piece by piece, match borrowed skin to the face, shrink. Called by bake.mjs.
import json, os, sys, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
LIB, TMP, ID, BODY, HEAD, LEGS = sys.argv[1:7]; S = 1024; F = np.float32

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
    for kind, (size, q) in (('full', full), ('lite', lite)): Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((size, size), Image.LANCZOS).save(f'{TMP}/{ID}-{name}.{kind}.jpeg', quality=q, optimize=True, subsampling=0 if 'normal' in name else 2)

uv = json.load(open(f'{TMP}/{ID}.json')); M = {k: mask(v) for k, v in uv['body'].items()}; Z = np.zeros((S, S), F); top = np.clip(M.get('top', Z) + M.get('hand', Z), 0, 1); body = load(BODY, 'body_color'); head = load(HEAD, 'head_color'); legs = load(LEGS, 'body_color') if 'legs' in uv else None; tone = cheeks(head) * 1.02
W = {k: mask(v) for k, v in uv['legs'].items()} if 'legs' in uv else {}

if ID == 'tempo': # brown-black locks bright enough to show their twists; the scalp is lit as hair
    xx, yy = np.meshgrid(np.linspace(0, 1, S), np.linspace(0, 1, S)); face = (((xx - .5) / .185) ** 2 + ((yy - .27) / .2) ** 2 < 1); area = ((yy < .36) & ~face) | ((yy > .6) & (xx > .37)) | ((yy > .6) & (xx > .125) & (yy < .85) & ~((xx < .22) & (yy > .8)))
    H = soft((lum(head) < 58).astype(F) * area); json.dump((np.asarray(img(H).filter(ImageFilter.MaxFilter(3)).resize((256, 256), Image.BOX)) > 120).astype(int).ravel().tolist(), open(f'{TMP}/{ID}-scalp.json', 'w'))
    locks = lambda a: np.clip(np.array([47, 34, 26], dtype=F) * ((np.minimum(lum(a), 40)[..., None] + 3) / 17) ** .95, 0, 150); raw = head.copy(); head = mix(head, locks(head), H)
    cloth = soft(top * (lum(body) < 78)); body = dye(skin(body, soft(top * (lum(body) > 92) * (body[..., 0] > body[..., 2] * 1.15)), tone), cloth, (142, 18, 27), 1.1); body = dye(body, M['pants'], (34, 33, 36), 0.6)
if ID == 'sky':
    body = dye(body, soft(top * (sat(body) < .38) * (lum(body) < 100)), (128, 17, 24)); body = dye(body, M['pants'], (122, 104, 76), 0.55); body = dye(body, soft(M['top'] * (body[..., 2] > body[..., 0] * 1.25) * (lum(body) > 30)), (205, 203, 198), 0.8) # jacket, shorts, T-shirt
    m = soft((lum(head) < 62).astype(F) * (np.linspace(0, 1, S)[:, None] < .52)); xx, yy = np.meshgrid(np.linspace(-1, 1, S), np.linspace(0, 1, S)); m = m * (1 - soft((((xx / .36) ** 2 + ((yy - .33) / .24) ** 2) < 1).astype(F)))
    json.dump((np.asarray(img(m).resize((128, 128), Image.BOX)) > 150).astype(int).ravel().tolist(), open(f'{TMP}/{ID}-scalp.json', 'w')); head = mix(head, CURL * (.45 + 1.5 * curl(S, 1, 2))[..., None], m)
if ID == 'dime': # the maker's name on the hoodie is covered with the same stripe from the other side of the zip
    x0, x1, y0, y1 = 531, 577, 506, 532; f = body.copy(); c = 1011.5 / 2; f[y0:y1, x0:x1] = body[y0:y1, int(2 * c - x1):int(2 * c - x1) + x1 - x0][:, ::-1]; m = Z.copy(); m[y0 + 3:y1 - 3, x0 + 3:x1 - 3] = 1; body = mix(body, f, np.asarray(img(m).filter(ImageFilter.GaussianBlur(1)), dtype=F) / 255); body = dye(body, M['pants'], (52, 54, 62), 0.7)
if ID == 'rain':
    y = np.linspace(0, 1, S)[:, None]; m = soft(warm(body) * np.clip(1 - M['shoe'], 0, 1)); body = skin(body, m * (y < .46), tone); body = skin(body, m * (y >= .46), tone); body = blue(body, M['shoe'])
if ID == 'moose': # smudges on the face: the larger blotches are evened out, pores and beard stay
    big = load(HEAD, 'head_color', 2048); P = lambda x, y: (512 + x * 1.28, 300 + y * 1.28); g = Image.new('L', (2048, 2048), 0); d = ImageDraw.Draw(g)
    d.polygon([P(*q) for q in [(400, 62), (620, 140), (660, 200), (664, 262), (600, 320), (530, 350), (470, 335), (400, 250), (330, 335), (270, 350), (200, 320), (136, 262), (140, 200), (180, 140)]], fill=255)
    for box in ((225, 180, 352, 252), (448, 180, 575, 252)): d.ellipse([*P(*box[:2]), *P(*box[2:])], fill=0)
    for box in ((205, 142, 378, 184), (432, 142, 596, 190)): d.rectangle([*P(*box[:2]), *P(*box[2:])], fill=0)
    m = np.asarray(g.filter(ImageFilter.GaussianBlur(9)), dtype=F) / 255; yy, xx = np.mgrid[0:2048, 0:2048].astype(F); nose = np.clip(1 - abs(xx - 1024) / 70, 0, 1) * np.clip(1 - abs(yy - 660) / 110, 0, 1); t = np.dstack([188 + 6 * nose, 140 - 14 * nose, 116 - 8 * nose])
    for r, k, cap in ((26, 0.8, 1.5), (9, 0.62, 1.35)): low = np.asarray(Image.fromarray(big.astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), dtype=F); big = np.clip(big * (1 + (m * k * (1 - .55 * nose))[..., None] * (np.minimum(cap, t / np.maximum(40, low)) - 1)), 0, 255)
    head = np.asarray(Image.fromarray(big.astype(np.uint8)).resize((S, S), Image.LANCZOS), dtype=F); tone = cheeks(head) * 1.02
if legs is not None:
    legs = skin(legs, soft((legs[..., 0] > legs[..., 2] * 1.22) * W['skin']), tone); marks = np.clip((sat(legs) - .3) * 5, 0, 1)
    if ID == 'tempo': legs = dye(legs, W['shoe'] * (1 - marks), (44, 42, 46), 0.9, 190) # black with red marks
    if ID == 'dime': legs = blue(legs, W['shoe']); legs = dye(legs, W['shoe'] * (1 - marks) * (lum(legs) > 60), (70, 104, 176), 1.0, 190)
    if ID == 'moose': legs = dye(legs, W['shoe'] * (1 - marks) * (lum(legs) > 60), (168, 126, 80), 0.9, 190); legs = dye(legs, W['shoe'] * marks, (232, 226, 214), 0.6) # tan suede
if ID == 'fan1': body = dye(body, soft(top * (body[..., 2] > body[..., 0] * .93) * (lum(body) > 40)), (158, 98, 62)) # a rust-brown shirt
if ID == 'fan3': body = skin(body, soft(warm(body) * top), np.median(head[590:640, 400:620].reshape(-1, 3), 0) * 1.05) # as dark as the neck she borrowed
if ID == 'fan4': body = dye(body, soft(top * (body[..., 0] > body[..., 1] * 1.8)), (196, 186, 164), 0.8) # a cream track top
if ID == 'fan5': cloth = soft(top * (lum(body) < 78)); body = dye(skin(body, soft(top * (lum(body) > 92) * (body[..., 0] > body[..., 2] * 1.15)), tone), cloth, (186, 138, 46), 0.9); cap = soft((sat(head) < .26) * (lum(head) > 45)); head = dye(head, cap, (30, 30, 34), 0.3) # mustard hoodie, black cap

if ID.startswith('fan'): # one picture for the whole fan
    for kind, n, q in (('full', 768, 84), ('lite', 512, 80)):
        o = Image.new('RGBA', (n * 3 // 2, n), (0, 0, 0, 255)); fit = lambda a, k: Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((k, k), Image.LANCZOS); o.paste(fit(body, n), (0, 0)); o.paste(fit(head, n // 2), (n, 0)); h = find(HEAD, 'opacity_color')
        if h: o.paste(Image.open(h).convert('RGBA').resize((n // 2, n // 2), Image.LANCZOS), (n, n // 2))
        o.save(f'{TMP}/{ID}-all_color.{kind}.webp', quality=q, method=6)
else:
    save(body, 'body_color', (1024, 84), (1024, 78)); save(load(BODY, 'body_normal'), 'body_normal', (1024, 80), (512, 80)); save(head, 'face_color', (1024, 84), (768, 80)); save(load(HEAD, 'head_normal'), 'face_normal', (512, 80), (256, 80))
    if legs is not None: save(legs, 'legs_color', (768, 84), (512, 80)); save(load(LEGS, 'body_normal'), 'legs_normal', (512, 80), (256, 80))
    if ID == 'tempo': # loose locks above, the scalp below
        n = 768; q = np.asarray(Image.open(find(HEAD, 'opacity_color')).convert('RGBA').resize((n, n), Image.LANCZOS), dtype=F); o = np.zeros((n * 2, n, 4), F); o[:n, :, :3] = locks(q[..., :3]); o[:n, :, 3] = q[..., 3]; o[n:, :, :3] = np.asarray(img(locks(raw) / 255).resize((n, n), Image.LANCZOS), dtype=F) * (np.asarray(img(H).filter(ImageFilter.MaxFilter(15)).resize((n, n)), dtype=F) > 30)[..., None]; o[n:, :, 3] = 255
        for kind, w in (('full', 768), ('lite', 512)): Image.fromarray(np.clip(o, 0, 255).astype(np.uint8), 'RGBA').resize((w, w * 2), Image.LANCZOS).save(f'{TMP}/{ID}-hair_color.{kind}.webp', quality=82, method=6, exact=True)
    if ID == 'sky': # tight curls, and one solid patch of them (at 103, 342) for the scalp
        a = np.asarray(Image.open(find(HEAD, 'opacity_color')).convert('RGBA').resize((640, 640), Image.LANCZOS).split()[3], dtype=F); k = curl(640, 3, 4); a = np.where(a > 8, np.clip(a * (.8 + .5 * k), 0, 255), 0); a[342:447, 103:208] = 255; h = Image.fromarray(np.dstack([CURL * (.45 + 1.5 * k)[..., None], a]).clip(0, 255).astype(np.uint8), 'RGBA')
        for kind in ('full', 'lite'): h.save(f'{TMP}/{ID}-hair_color.{kind}.webp', quality=82, method=6, exact=True)
