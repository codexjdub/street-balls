# Paints Breeze's Chinese silk dress (its shape is in qipao.mjs): blue satin with flowers that run on over the bodice, the collar and the skirt, white edges and knot buttons, and gold high heels. The flowers are qipao.png, drawn by qipao.cjs.
import os
import numpy as np
from PIL import Image, ImageFilter
F = np.float32; S = 1024; TILE = .36; WHITE = np.array([236, 234, 228], dtype=F); BLUE = np.array([17, 40, 116], dtype=F)
def place(tris, size=S, spread=12): # x, y, z of the body at each point of the picture, spread a little past the edges
    X = np.full((size, size, 3), np.nan, F)
    for t in tris:
        q = np.array(t, dtype=F).reshape(3, 5); p = q[:, :2] * size; x0, y0 = np.floor(p.min(0) - 2).astype(int).clip(0, size - 1); x1, y1 = np.ceil(p.max(0) + 2).astype(int).clip(0, size - 1); gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); d = (p[1, 0] - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (p[1, 1] - p[0, 1])
        if abs(d) < 1e-6: continue
        b = ((gx - p[0, 0]) * (p[2, 1] - p[0, 1]) - (p[2, 0] - p[0, 0]) * (gy - p[0, 1])) / d; c = ((p[1, 0] - p[0, 0]) * (gy - p[0, 1]) - (gx - p[0, 0]) * (p[1, 1] - p[0, 1])) / d; e = 1.5 / max(1, np.ptp(p, 0).max()); ok = (b > -e) & (c > -e) & (b + c < 1 + e); X[gy[ok], gx[ok]] = (q[0, 2:] + b[..., None] * (q[1, 2:] - q[0, 2:]) + c[..., None] * (q[2, 2:] - q[0, 2:]))[ok]
    for _ in range(spread):
        for by in ((0, 1), (0, -1), (1, 0), (-1, 0)): Y = np.roll(X, by, (0, 1)); gap = np.isnan(X[..., 0]) & ~np.isnan(Y[..., 0]); X[gap] = Y[gap]
    return X
def steps(X, axis): # how far along the cloth from one point of the picture to the next
    d = np.linalg.norm(np.diff(X, axis=axis), axis=2); d = np.where(np.isnan(d) | (d > .02), 0, d); return np.concatenate([np.zeros_like(np.take(d, [0], axis)), d], axis)
def across(X, inside, mid): # distance along the cloth from the middle, left and right; past the neck hole it goes on from the hole's edge
    c = np.cumsum(steps(X, 1), 1); out = np.zeros_like(c); row = np.arange(len(c)); x = np.nan_to_num(X[..., 0])
    f = mid + np.argmax(inside[:, mid:], 1); out[:, mid:] = (x[row, f][:, None] + c - c[row, f][:, None])[:, mid:]; f = mid - 1 - np.argmax(inside[:, :mid][:, ::-1], 1); out[:, :mid] = (x[row, f][:, None] + c - c[row, f][:, None])[:, :mid]; return out
def flowers(s, t):
    a = np.asarray(Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'qipao.png')).convert('RGBA'), dtype=F); n = a.shape[0]; a = np.concatenate([a[..., :3] * a[..., 3:] / 255, a[..., 3:]], 2); u = (s / TILE % 1) * n; v = (-t / TILE % 1) * n; i, j = np.floor(v).astype(int) % n, np.floor(u).astype(int) % n; fy, fx = (v % 1)[..., None], (u % 1)[..., None]; g = lambda di, dj: a[(i + di) % n, (j + dj) % n]
    o = (g(0, 0) * (1 - fx) + g(0, 1) * fx) * (1 - fy) + (g(1, 0) * (1 - fx) + g(1, 1) * fx) * fy; return o[..., :3], o[..., 3] / 255
def cloth(s, t): c, a = flowers(np.nan_to_num(s), np.nan_to_num(t)); return BLUE * (1 - a[..., None]) + c
def edge(pic, d, half, colour=WHITE, px=.0009): # a band where the distance d is under half
    m = np.clip((half - d) / px + .5, 0, 1)[..., None]; return pic * (1 - m) + colour * m
def cord(pic, d, r, shine=1.0): # a raised silk cord, with a shadow beside it
    dark = np.clip(1 - (d - r) / .004, 0, 1)[..., None] * (d > r)[..., None]; pic = pic * (1 - .38 * dark); round_ = np.sqrt(np.clip(1 - (d / r) ** 2, 0, 1))[..., None]; return pic * (d >= r)[..., None] + WHITE * (.68 + .34 * round_) * shine * (d < r)[..., None]
def frog(pic, x, y, cx, cy, ax, ay): # a knot button: a bar across the edge, a loop at each end, a knot in the middle
    a, b = (x - cx) * ax + (y - cy) * ay, -(x - cx) * ay + (y - cy) * ax; bar = np.hypot(np.maximum(np.abs(a) - .015, 0), b); loops = np.minimum(np.abs(np.hypot(a - .0195, b) - .0052), np.abs(np.hypot(a + .0195, b) - .0052)); return cord(cord(pic, np.minimum(bar, loops), .0021), np.hypot(a, b), .0056, 1.03)
def bodice(at):
    X = place(at); inside = ~np.isnan(place(at, spread=0)[..., 0]); y = X[..., 1]; vv, uu = np.mgrid[0:S, 0:S].astype(F) / S; mid = S // 2; back = vv < .4; s = across(X, inside, mid); down = steps(X, 0); c = np.cumsum(down, 0)
    cut, r0, r1 = int(.4 * S), int(.07 * S), int(.69 * S); fill = lambda row: np.where(np.isnan(row), 1.08, row); t = np.where(back, fill(y[r0]) + c - c[r0], fill(y[r1]) + c[r1] - c); t = np.where((vv < .07) | (vv > .69), np.nan_to_num(y, nan=1.08), t)
    pic = cloth(np.where(back, s + .11, s), t); x = np.nan_to_num(X[..., 0], nan=9); y = np.nan_to_num(y, nan=9)
    # The yoke and the collar: u goes round the neck, starting in front.
    girth = .36; ring = np.where(uu < .5, uu, uu - 1) * girth
    for a, b, h, y0 in ((.80, .892, .05, 1.57), (.892, 1.01, .043, 1.6)):
        m = ((vv >= a) & (vv < b))[..., None]; f = (vv - (a + .02 if a < .85 else .90)) / (.06 if a < .85 else .08); part = cloth(ring + .03, y0 + f * h) if a < .85 else cloth(ring / .62 + .17, (f * h) / .62 + .245)
        if a > .85: fromTop = (1 - f) * h; gap = np.abs(ring); part = edge(edge(part, fromTop, .003), gap, .0042); part = edge(part, gap, .0009, BLUE * .35); part = frog(part, ring, (f - .34) * h, 0, 0, 1, 0)
        pic = np.where(m, part, pic)
    # The closing runs from the middle of the collar to under her right arm, and down that side.
    p = np.clip(-x / .165, 0, 1.2); line = 1.584 - .1 * p - .125 * p ** 3; slope = np.gradient(line, axis=1) / np.maximum(np.abs(np.gradient(x, axis=1)), 1e-5); d = np.abs(y - line) / np.sqrt(1 + np.clip(slope, -4, 4) ** 2); z = np.nan_to_num(X[..., 2]); yoke = (vv > .815) & (vv < .888); front = np.where(yoke, z > .03, ~back & (vv < .8)) & (x < .004) & (x > -.172)
    shadow = np.where(front & (y < line), np.clip(1 - (line - y) / .012, 0, 1), 0) * .3; pic = pic * (1 - shadow[..., None]); pic = np.where(front[..., None], edge(pic, d, .0028), pic)
    for q, (ax, ay) in ((.42, (.62, .78)), (.9, (.88, .48))): cx = -.165 * q; pic = np.where((~back & (vv < .8))[..., None], frog(pic, x, y, cx, 1.584 - .1 * q - .125 * q ** 3, ax, ay), pic)
    along = (np.abs(X[..., 0]) - .201) * .806 - (X[..., 1] - 1.564) * .588 - (X[..., 2] - .013) * .07 # down the arm
    for half in (uu < .5, uu >= .5): # white round the end of each sleeve
        p = np.where(half & (vv > .2) & (vv < .56) & (np.abs(X[..., 0]) > .2) & inside, along, np.nan); far = np.nanmax(np.where(np.isnan(p).all(1, keepdims=True), 0, p), 1, keepdims=True); d = np.where(half & (far > .02) & np.isfinite(along), far - along, 9); pic = edge(pic, np.maximum(d, 0), .0055)
    return pic
def skirt(at, slit, to):
    X = place(at); vv, uu = np.mgrid[0:S, 0:S].astype(F) / S; y = np.nan_to_num(X[..., 1], nan=1); d = steps(X, 1); c = np.cumsum(d, 1); q = [0, S // 4, S // 2, S * 3 // 4, S - 1]; s = np.where(uu < .25, c, np.where(uu < .75, -(c - c[:, q[2]:q[2] + 1]) + .11, c - c[:, -1:])); pic = cloth(s, y); side = np.minimum(np.abs(uu - .25), np.abs(uu - .75)) * 1.02
    seam = np.clip(1 - side / .002, 0, 1)[..., None] * .35; pic = pic * (1 - seam); open_ = np.where(y < slit + .004, side, 9); pic = edge(edge(pic, open_, .0046), np.hypot(side, np.maximum(y - slit - .004, 0)), .0046); return edge(pic, y - to, .0075)
def ankle(at): return np.exp(-(((np.nan_to_num(place(at)[..., 1], nan=9) - .216) / .022) ** 2))[..., None] # how close to where the two legs meet
def pumps(legs, own, tone, at): # gold high heels, and the bare feet in them
    X = place(at); y = np.nan_to_num(X[..., 1], nan=0); dark = np.clip((95 - own.max(2)) / 30, 0, 1); vv, uu = np.mgrid[0:S, 0:S].astype(F) / S; dark[(vv > .138) & (vv < .168) & (np.abs(np.abs(uu - .5) - .285) < .02)] = 1 # closed at the toes
    dark = np.asarray(Image.fromarray((dark * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1)), dtype=F) / 255; L = own @ np.array([.3, .59, .11], dtype=F); shin = np.median(own[int(.9 * S):int(.97 * S), int(.78 * S):int(.88 * S)].reshape(-1, 3), 0); skin = np.clip(tone * np.array([.97, .95, .95], dtype=F) * (np.clip(own, 1, 255) / shin) ** .9, 0, 255)
    for y0, y1, to in ((0, .28, .45), (.85, 1, .8)):
        r0, r1, t0 = int(y0 * S), int(y1 * S), int(to * S); t1 = t0 + r1 - r0; h = np.clip((y[t0:t1] - .004) / .075, 0, 1)[..., None]; gold = (np.array([116, 70, 16], dtype=F) * (1 - h) + np.array([216, 154, 40], dtype=F) * h) * np.clip(.86 + (L[r0:r1] - 22) / 90, .8, 1.25)[..., None]; d = dark[r0:r1, :, None] if y0 == 0 else 0; legs[t0:t1] = skin[r0:r1] * (1 - d) + gold * d
    # Just above the ankle the skin of one leg turns into the skin of the other.
    a = np.median(legs[(vv < .4) & (y > .212) & (y < .25)], 0); low = (vv > .44) & (y > .1); b = np.median(legs[low & (y > .185) & (y < .222)], 0); k = np.clip((y - .1) / .09, 0, 1); k = (k * k * (3 - 2 * k) * low)[..., None]; legs = np.clip(legs * (1 + (a / b - 1) * k), 0, 255); k = ankle(at) * .9; return legs * (1 - k) + a * k
def folds(pic, normal, power=1.0): # soft shine and creases, from the shirt's own relief
    n = normal / 127.5 - 1; k = 1 - .35 * power * n[..., 1:2] - .1 * power * n[..., 0:1]; return np.clip(pic * np.clip(k, .7, 1.3), 0, 255)
