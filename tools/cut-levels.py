# Вырезает фигуры уровней из сетки 4×2 на белом фоне → img/avatar/lvl1..8.webp (прозрачный фон).
# Запуск: python tools/cut-levels.py <сетка.png>
import sys, os
import numpy as np
from PIL import Image
from collections import deque

PAD = 40  # белые поля, чтобы верхний ряд не упирался в край
src = np.pad(np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32), ((PAD, PAD), (PAD, PAD), (0, 0)), constant_values=252)
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(root, 'img', 'avatar'); os.makedirs(out, exist_ok=True)
COLS = [(169, 341), (508, 687), (847, 1028), (1184, 1373)]
ROWS = [(10, 452), (505, 966)]
W, H = 260, 470

def cut(x0, x1, y1):
    cx = (x0 + x1) // 2 + PAD; y1 += PAD
    box = src[y1 - H + 4:y1 + 4, cx - W // 2:cx + W // 2]
    mn, mx = box.min(axis=2), box.max(axis=2)
    bgish = (mn > 226) & (mx - mn < 14)
    # фон = всё светлое, что связано с краем кадра (белые шнурки внутри штанов не трогаем)
    bg = np.zeros_like(bgish); q = deque()
    h, w = bgish.shape
    for x in range(w):
        for y in (0, h - 1):
            if bgish[y, x]: bg[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if bgish[y, x] and not bg[y, x]: bg[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and bgish[ny, nx] and not bg[ny, nx]: bg[ny, nx] = True; q.append((ny, nx))
    alpha = np.where(bg, 0.0, 1.0)
    # мягкий край: пиксели рядом с фоном — прозрачность по «белизне», цвет очищаем от белого
    near = np.zeros_like(bg)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            near |= np.roll(np.roll(bg, dy, 0), dx, 1)
    edge = near & ~bg
    a_edge = np.clip((252 - mn) / 70, 0, 1)
    alpha = np.where(edge, np.minimum(alpha, a_edge), alpha)
    # оставляем только саму фигуру — самый большой связный кусок (корона касается головы)
    solid = alpha > 0.5; lab = np.zeros(solid.shape, np.int32); sizes = [0]; k = 0
    for y0 in range(h):
        for x0 in range(w):
            if solid[y0, x0] and not lab[y0, x0]:
                k += 1; n = 0; q = deque([(y0, x0)]); lab[y0, x0] = k
                while q:
                    y, x = q.popleft(); n += 1
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            ny, nx = y + dy, x + dx
                            if 0 <= ny < h and 0 <= nx < w and solid[ny, nx] and not lab[ny, nx]: lab[ny, nx] = k; q.append((ny, nx))
                sizes.append(n)
    main = int(np.argmax(sizes))
    keep = lab == main
    grow = keep.copy()
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            grow |= np.roll(np.roll(keep, dy, 0), dx, 1)
    alpha = np.where(grow, alpha, 0.0)
    a3 = np.clip(alpha, 1e-3, 1)[..., None]
    rgb = np.clip((box - (1 - a3) * 252) / a3, 0, 255)
    img = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    return Image.fromarray(img, 'RGBA')

n = 0
for (y0, y1) in ROWS:
    for (x0, x1) in COLS:
        n += 1
        cut(x0, x1, y1).save(os.path.join(out, f'lvl{n}.webp'), quality=92, method=6)
print('ok', n)
