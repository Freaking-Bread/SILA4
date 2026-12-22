# Пиксельный персонаж для главного экрана: рисуется по правилам, а не руками.
# Запуск из папки SILA4: python tools/avatar.py  →  img/avatar/stage1.png и stage1-blink.png
# Стадии развития (stage2…) потом добавляются параметрами: шире плечи, больше рельефа.
import os
from PIL import Image

W, H = 40, 67
PAL = {
    'K': (26, 18, 16), 'S': (237, 187, 151), 'L': (247, 211, 181), 's': (211, 149, 115), 't': (185, 118, 96), 'm': (227, 171, 136),
    'n': (201, 138, 120), 'H': (90, 56, 38), 'h': (122, 78, 53), 'd': (59, 36, 24), 'E': (35, 24, 20), 'M': (176, 98, 88),
    'P': (58, 63, 74), 'p': (42, 46, 55), 'q': (74, 80, 93), 'B': (80, 87, 103), 'w': (217, 220, 227),
    'F': (242, 242, 245), 'f': (185, 189, 199), 'G': (107, 112, 124), 'A': (215, 255, 58),
}


def build(stage=1, blink=False):
    g = [[None] * W for _ in range(H)]

    def put(y, x, c):
        if 0 <= y < H and 0 <= x < W:
            g[y][x] = c

    def sym(y, a, b, c, side='both'):
        # смещения от центра a..b-1; левая половина — колонки 19-o, правая — 20+o
        for o in range(a, b):
            if side in ('both', 'L'): put(y, 19 - o, c)
            if side in ('both', 'R'): put(y, 20 + o, c)

    def at(y, o, side):
        return g[y][19 - o] if side == 'L' else g[y][20 + o]

    sh = 1 if stage >= 2 else 0  # на будущее: шире плечи

    # --- голова ---
    face = {5: 4, 6: 5, 7: 6, 8: 6, 9: 6, 10: 6, 11: 6, 12: 6, 13: 6, 14: 5, 15: 4, 16: 3}
    for y, hw in face.items(): sym(y, 0, hw, 'S')
    for y in (10, 11, 12): sym(y, 6, 7, 'S')  # уши
    sym(11, 6, 7, 's', 'R')
    # --- шея и трапеции ---
    for y in (17, 18): sym(y, 0, 3, 'S')
    sym(18, 3, 6, 'S'); sym(19, 0, 9 + sh, 'S')
    # --- дельты, грудь, талия (V-силуэт) ---
    sym(20, 0, 11 + sh, 'S')
    for y in range(21, 25): sym(y, 0, 12 + sh, 'S')
    for y in range(25, 29): sym(y, 0, 10 + sh, 'S')
    for y in range(29, 33): sym(y, 0, 9, 'S')
    for y in range(33, 36): sym(y, 0, 8, 'S')
    for y in range(36, 39): sym(y, 0, 7, 'S')
    # --- руки: бицепс, локоть, предплечье, кисть (чуть в стороны) ---
    for y in range(25, 30): sym(y, 11 + sh, 14 + sh, 'S')
    sym(30, 11 + sh, 14 + sh, 'S'); sym(31, 12 + sh, 14 + sh, 'S')
    for y in range(32, 38): sym(y, 11 + sh, 14 + sh, 'S')
    for y in (38, 39): sym(y, 11 + sh, 14 + sh, 'S')
    for y in range(40, 44): sym(y, 11 + sh, 15 + sh, 'S')
    # --- штаны (джоггеры) ---
    for y in (38, 39): sym(y, 0, 8, 'B')
    for y in range(40, 45): sym(y, 0, 9, 'P')
    for y in range(45, 59):
        k = (y - 45) / 13
        sym(y, 1, round(9 - 2.2 * k), 'P')
    for y in (59, 60): sym(y, 2, 7, 'B')
    # --- кроссовки ---
    for y in (61, 62, 63): sym(y, 1, 8, 'F')
    sym(64, 1, 8, 'G')

    # --- светотень: свет слева сверху ---
    def edge(y, o, side):
        return o + 1 >= 17 or at(y, o + 1, side) is None
    for y in range(H):
        for o in range(0, 17):
            for side in ('L', 'R'):
                c = at(y, o, side)
                if c == 'S' and side == 'R' and edge(y, o, side) and y > 16: put(y, 20 + o, 's')
                if c == 'P' and side == 'R' and edge(y, o, side): put(y, 20 + o, 'p')
                if c == 'P' and side == 'L' and edge(y, o, side): put(y, 19 - o, 'q')
    # торс справа — объёмная тень, слева — блики
    for y in range(25, 38): sym(y, 7, 8, 'm', 'R')
    for y in range(21, 24): sym(y, 2, 6, 'L', 'L'); sym(y, 9, 12 + sh, 'L', 'L')
    for y in range(25, 37): sym(y, 13 + sh, 14 + sh, 'L', 'L')
    for y in range(32, 40): sym(y, 13 + sh, 14 + sh, 'L', 'L')
    # грудь: нижняя линия, соски, грудина
    sym(25, 4, 10 + sh, 'm'); sym(26, 1, 5, 'm')
    sym(24, 6, 7, 'n')
    for y in range(22, 35): put(y, 20, 'm')
    # дельта отделена от руки, локоть, кисть
    sym(24, 10 + sh, 12 + sh, 's'); sym(25, 10 + sh, 11 + sh, 's')
    sym(31, 12 + sh, 14 + sh, 's'); sym(30, 11 + sh, 12 + sh, 's', 'R')
    for y in range(40, 44): sym(y, 13 + sh, 15 + sh, 's', 'R')
    sym(43, 11 + sh, 15 + sh, 's'); sym(44, 12 + sh, 14 + sh, 'S'); sym(44, 13 + sh, 14 + sh, 's', 'R')
    # пресс: кубики, пупок, «косые» к паху
    # рельеф пока мягкий: намёк на кубики и лёгкие «косые»; сильнее — на следующих стадиях
    for y in (29, 32): sym(y, 1, 3, 'm')
    put(36, 19, 't')
    for i, y in enumerate(range(35, 39)): sym(y, 5 - i, 6 - i, 'm')
    # ключицы и шея
    sym(20, 1, 5, 's'); sym(17, 0, 3, 's'); put(18, 20, 's')

    # --- лицо ---
    sym(9, 2, 4, 'H'); put(9, 19 - 4, 'H')            # брови
    if blink: sym(11, 2, 4, 'E')
    else:
        sym(10, 2, 4, 'E'); sym(11, 2, 4, 'E'); put(10, 16, 'w'); put(10, 22, 'w')
    put(12, 20, 's'); put(13, 20, 's'); put(13, 19, 's')  # нос
    sym(15, 0, 2, 'M')                    # рот
    sym(14, 5, 6, 's', 'R'); sym(15, 4, 5, 's', 'R'); sym(16, 2, 3, 's', 'R')  # линия челюсти
    # --- волосы: средняя длина, объём, волна, чёлка на лоб ---
    hair = {1: 3, 2: 6, 3: 7, 4: 8, 5: 8, 6: 8, 7: 8}
    for y, hw in hair.items(): sym(y, 0, hw, 'H')
    for y in range(8, 15): sym(y, 6, 8, 'H')
    sym(8, 6, 9, 'H'); sym(9, 8, 9, 'H'); sym(10, 8, 9, 'H'); sym(11, 8, 9, 'H')
    sym(15, 7, 9, 'H'); sym(14, 8, 9, 'H')
    # чёлка: пряди разной длины, пробор чуть правее центра
    for o, ln in ((0, 8), (1, 9), (2, 8), (3, 7), (4, 8), (5, 9)): put(ln, 19 - o, 'H')
    for o, ln in ((0, 7), (1, 8), (2, 9), (3, 8), (4, 7), (5, 8)): put(ln, 20 + o, 'H')
    put(9, 20 + 2, 'd'); put(9, 19 - 1, 'd'); put(9, 19 - 5, 'H')
    # блики и тени волос
    for (y, o) in ((2, 2), (2, 3), (3, 3), (3, 4), (4, 5), (5, 6), (6, 7), (1, 1)): put(y, 19 - o, 'h')
    for (y, o) in ((2, 1), (3, 2), (4, 1)): put(y, 20 + o, 'h')
    for y in range(6, 15): put(y, 20 + 7, 'd')
    for (y, o) in ((4, 7), (5, 7), (3, 6), (15, 8)): put(y, 20 + o, 'd')
    put(6, 20, 'd'); put(7, 21, 'd'); put(5, 19, 'd')
    for y in (9, 10, 13): put(y, 19 - 7, 'h')
    # --- штаны: завязки, складки, лаймовая полоска на кроссовках ---
    put(40, 18, 'w'); put(41, 18, 'w'); put(40, 21, 'w'); put(41, 22, 'w')
    for y in range(46, 58, 4): sym(y, 3, 4, 'p', 'R'); sym(y + 2, 4, 5, 'p', 'L')
    for y in range(43, 59): put(y, 20 + 1, 'p')
    sym(62, 3, 6, 'A'); sym(63, 1, 8, 'f', 'R')
    sym(61, 6, 8, 'f')

    # --- контур ---
    out = [row[:] for row in g]
    for y in range(H):
        for x in range(W):
            if g[y][x] is None and any(0 <= y + dy < H and 0 <= x + dx < W and g[y + dy][x + dx] is not None for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                out[y][x] = 'K'
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for y in range(H):
        for x in range(W):
            c = out[y][x]
            if c: img.putpixel((x, y), PAL[c] + (255,))
    return img


if __name__ == '__main__':
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    d = os.path.join(root, 'img', 'avatar'); os.makedirs(d, exist_ok=True)
    build(1).save(os.path.join(d, 'stage1.png'))
    build(1, blink=True).save(os.path.join(d, 'stage1-blink.png'))
    import sys
    if len(sys.argv) > 1:  # превью ×8
        a = build(1); a.resize((W * 8, H * 8), Image.NEAREST).save(sys.argv[1])
    print('ok')
