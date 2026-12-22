# Вырезает фигуры уровней из сетки 4×2 на белом фоне → img/avatar/lvl1..8.webp (прозрачный фон).
# Запуск: python tools/cut-levels.py <сетка.png>
# Мягкий край: у кромки фигуры прозрачность считается по «белизне» пикселя в полосе ~3 px,
# цвет очищается от белого (без светлой каймы), светлые тени пола под стопами убираются.
import sys, os
import numpy as np
import cv2
from PIL import Image

PAD = 40  # белые поля, чтобы верхний ряд не упирался в край
S = 2     # работаем в 2× — края глаже на телефонах с плотным экраном
src = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32)
src = np.dstack([np.pad(src[..., c], PAD, constant_values=v) for c, v in enumerate((253, 250, 250))])
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(root, 'img', 'avatar'); os.makedirs(out, exist_ok=True)
COLS = [(169, 341), (508, 687), (847, 1028), (1184, 1373)]
ROWS = [(10, 452), (505, 966)]
W, H = 260, 470
K3 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))

def cut(x0, x1, y1):
    cx = (x0 + x1) // 2 + PAD; y1 += PAD
    box = src[y1 - H + 4:y1 + 4, cx - W // 2:cx + W // 2]
    box = cv2.resize(box, (W * S, H * S), interpolation=cv2.INTER_CUBIC)
    h, w = box.shape[:2]
    bgc = np.median(np.concatenate([box[:6].reshape(-1, 3), box[:, :6].reshape(-1, 3), box[:, -6:].reshape(-1, 3)]), axis=0)
    diff = np.abs(box - bgc).max(axis=2)              # насколько пиксель отличается от фона
    mn, mx = box.min(axis=2), box.max(axis=2)
    neutral = (mx - mn) < 16
    bgish = diff < 22
    # тень пола под стопами: серо-розовые нейтральные пиксели в нижней полосе
    low = np.zeros_like(bgish); low[int(h * 0.93):] = True
    bgish |= low & neutral & (mn > 150)
    # фон = светлое, связанное с краем кадра (белые узоры внутри штанов не трогаем)
    m = bgish.astype(np.uint8)
    n, lab = cv2.connectedComponents(m, connectivity=4)
    edge_labels = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(edge_labels)) & bgish
    # фигура — самый большой связный кусок не-фона (отсекает мусор вокруг)
    fg = (~bg).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
    big = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    fg = (lab == big)
    # полоса у кромки: внутри неё alpha по отличию от фона, глубже — непрозрачно
    core = cv2.erode(fg.astype(np.uint8), K3, iterations=3 * S).astype(bool)
    soft = np.clip((diff - 14) / 70.0, 0, 1)
    soft = soft * soft * (3 - 2 * soft)               # smoothstep
    alpha = np.where(core, 1.0, np.where(fg, np.maximum(soft, 0), 0.0))
    alpha = cv2.GaussianBlur(alpha.astype(np.float32), (0, 0), 0.7 * S)
    alpha = np.where(core, 1.0, alpha)
    alpha[alpha < 0.04] = 0
    # очистка цвета от фона: C = (P - (1-a)·B) / a
    a3 = np.clip(alpha, 0.05, 1)[..., None]
    rgb = np.clip((box - (1 - a3) * bgc) / a3, 0, 255)
    img = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    return Image.fromarray(img, 'RGBA')

n = 0
for (y0, y1) in ROWS:
    for (x0, x1) in COLS:
        n += 1
        cut(x0, x1, y1).save(os.path.join(out, f'lvl{n}.webp'), quality=90, method=6)
print('ok', n)
