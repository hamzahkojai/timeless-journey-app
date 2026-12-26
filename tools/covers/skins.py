"""Makes the materials of the book covers in src/assets/skins: leather, linen, board, carbon and marbled paper.
Nothing comes from a photo. The grey ones are laid over a cover's own colour, so 50% grey changes nothing.
Run: pip install numpy scipy pillow && python3 tools/covers/skins.py"""
import os
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'assets', 'skins')
rng = np.random.default_rng(7)


def cloud(h, w, size, seed):
    """Smooth noise around 0 that meets itself at the edges."""
    n = np.random.default_rng(seed).standard_normal((h, w))
    n = gaussian_filter(n, size, mode='wrap')
    return n / n.std()


def warp(a, dx, dy):
    y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]].astype(float)
    return map_coordinates(a, [y + dy, x + dx], order=1, mode='wrap')


def lit(z, deep):
    """Light from the top left on a surface."""
    gy, gx = np.gradient(z)
    return -(gx + gy * 1.2) * deep


def save(name, a, q=60):
    a = np.clip(a, 0, 1) * 255
    Image.fromarray(a.astype('uint8')).save(os.path.join(OUT, name + '.webp'), quality=q, method=6)


def cells(h, w, n, seed):
    p = np.random.default_rng(seed).random((n, 2)) * [h, w]
    every = np.concatenate([p + [a * h, b * w] for a in (-1, 0, 1) for b in (-1, 0, 1)])
    y, x = np.mgrid[0:h, 0:w]
    x = x + cloud(h, w, 5, seed + 1) * 1.6
    d, _ = cKDTree(every).query(np.stack([y.ravel(), x.ravel()], 1), k=2)
    return (d[:, 1] - d[:, 0]).reshape(h, w)


def leather():
    h, w = 1100, 800
    pebble = np.minimum(cells(h, w, 22000, 1), 3.2) / 3.2
    pebble = gaussian_filter(pebble, 0.7, mode='wrap')
    z = pebble * (0.55 + 0.3 * np.clip(cloud(h, w, 60, 3), -1, 1))
    # Fine creases that run along with each other, as where a hide has been folded.
    crease = np.zeros((h, w))
    for i, (size, much) in enumerate([(9, 0.8), (6, 0.7), (4, 0.5)]):
        a = warp(cloud(h, w, size, 10 + i), cloud(h, w, 40, 20 + i) * 16, cloud(h, w, 40, 30 + i) * 16)
        crease += much * np.exp(-np.abs(a) * 9) * np.clip(cloud(h, w, 48, 40 + i) * 0.7 - 0.15, 0, 1)
    z -= gaussian_filter(crease, 0.7, mode='wrap') * 0.8
    tone = cloud(h, w, 90, 50) * 0.036 + cloud(h, w, 34, 51) * 0.02 + cloud(h, w, 1.2, 52) * 0.012
    save('leather', 0.5 + tone + lit(z, 0.27) + crease * 0.05, 52)


def grain():
    """A small, even piece, for covers with a fine grain."""
    n = 400
    z = gaussian_filter(np.minimum(cells(n, n, 5600, 5), 3.2) / 3.2, 0.7, mode='wrap')
    save('grain', 0.5 + lit(z, 0.24) + cloud(n, n, 1.2, 6) * 0.012, 50)


def linen():
    n = 600
    y, x = np.mgrid[0:n, 0:n].astype(float)
    pitch = 5.0
    x2, y2 = x + cloud(n, n, 9, 1) * 0.6, y + cloud(n, n, 9, 2) * 0.6
    across, down = np.abs(np.sin(np.pi * x2 / pitch)), np.abs(np.sin(np.pi * y2 / pitch))
    over = (np.floor(x2 / pitch) + np.floor(y2 / pitch)) % 2
    z = np.where(over > 0, across * (0.7 + 0.3 * down), down * (0.7 + 0.3 * across))
    # Some threads are thicker or lighter than others, along part of their length.
    rows = gaussian_filter(rng.standard_normal((n, n)), [1.4, 60], mode='wrap')
    cols = gaussian_filter(rng.standard_normal((n, n)), [60, 1.4], mode='wrap')
    thread = rows / rows.std() + cols / cols.std()
    save('linen', 0.5 + (z - z.mean()) * 0.2 + thread * 0.026 + cloud(n, n, 0.8, 5) * 0.012, 50)


def board():
    n = 800
    a = 0.5 + cloud(n, n, 0.8, 1) * 0.02 + cloud(n, n, 3, 2) * 0.007 + cloud(n, n, 60, 3) * 0.006
    k = 3
    im = Image.new('L', (n * k, n * k), 128)
    d = ImageDraw.Draw(im)
    r = np.random.default_rng(4)
    for i in range(1500):
        x, y, t, l = r.random() * n, r.random() * n, r.random() * 6.3, 3 + r.random() ** 3 * 26
        bend = r.normal() * 0.05
        dark = r.random() < 0.55
        c = int(128 - 20 - r.random() ** 2 * 70) if dark else int(128 + 14 + r.random() * 40)
        pts = []
        for s in range(9):
            pts.append((x * k, y * k))
            x, y, t = x + np.cos(t) * l / 8, y + np.sin(t) * l / 8, t + bend * l / 8
        for ox in (-n * k, 0, n * k):
            for oy in (-n * k, 0, n * k):
                d.line([(px + ox, py + oy) for px, py in pts], fill=c, width=2 if l > 12 else 3)
    a += np.asarray(im.resize((n, n), Image.LANCZOS)) / 255 - 128 / 255
    save('board', a, 55)


def carbon():
    n, cell = 256, 16
    y, x = np.mgrid[0:n, 0:n]
    cx, cy = x // cell, y // cell
    up = ((cx + cy) % 4) < 2
    u, v = (x % cell + 0.5) / cell, (y % cell + 0.5) / cell
    along = np.where(up, ((y + (cx + 0) * 0) % (cell * 2)) / (cell * 2), (x % (cell * 2)) / (cell * 2))
    side = np.where(up, np.sin(np.pi * u), np.sin(np.pi * v))
    hair = np.where(up, np.sin(x * 2.4), np.sin(y * 2.4)) * 0.018
    a = np.where(up, 0.60, 0.40) + (side - 0.6) * 0.16 + hair + np.sin(along * np.pi) * 0.03
    save('carbon', a, 70)


def marble():
    h, w = 1100, 800
    y, x = np.mgrid[0:h, 0:w].astype(float)
    x += cloud(h, w, 70, 1) * 34 + cloud(h, w, 26, 2) * 9
    y += cloud(h, w, 80, 3) * 40 + cloud(h, w, 22, 4) * 8
    # Drops of ink, pulled with a comb: the classic feathered paper.
    comb = np.abs(((x / 80) % 1) - 0.5) * 2
    pull = np.where((np.floor(x / 80) % 2) > 0, 1, -1)
    q = y + 95 * np.sin(comb * np.pi / 2) ** 1.4 + 14 * np.sin(x * np.pi / 40)
    f = (q * 6 / h + cloud(h, w, 60, 5) * 0.13) % 1
    rgba = np.zeros((h, w, 4))
    inks = [(0.00, 0.10, (246, 234, 208)), (0.10, 0.125, (30, 30, 40)), (0.27, 0.33, (222, 178, 94)), (0.33, 0.345, (30, 30, 40)), (0.45, 0.60, (248, 240, 222)), (0.60, 0.64, (196, 88, 62)), (0.76, 0.785, (246, 234, 208)), (0.88, 0.92, (28, 32, 48))]
    for a, b, c in inks:
        m = np.clip((f - a) * 60 + 0.5, 0, 1) * np.clip((b - f) * 60 + 0.5, 0, 1)
        if a == 0:
            m = np.maximum(m, np.clip((f - 1) * 60 + 0.5, 0, 1))
        rgba[..., :3] = rgba[..., :3] * (1 - m[..., None]) + np.array(c) * m[..., None]
        rgba[..., 3] = np.maximum(rgba[..., 3], m)
    rgba[..., 3] *= 255 * 0.94
    im = Image.fromarray(rgba.clip(0, 255).astype('uint8'), 'RGBA').resize((560, 770), Image.LANCZOS)
    im.save(os.path.join(OUT, 'marble.webp'), quality=34, alpha_quality=20, method=6)


if __name__ == '__main__':
    for f in (leather, grain, linen, board, carbon, marble):
        f()
