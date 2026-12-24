# Иконки приложения из логотипа (персонаж на чёрном фоне).
# Запуск: python tools/make-icons.py <logo.png>
# → icons/icon-180|192|512.png, icon-maskable-512.png, favicon-64.png, mark.png (прозрачный, для шапки)
import sys, os
import numpy as np
from PIL import Image

BG = (5, 5, 5)
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = os.path.join(root, 'icons')
src = Image.open(sys.argv[1]).convert('RGB')
a = np.asarray(src).astype(np.int16)
ys, xs = np.where(a.max(axis=2) > 40)
art = src.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))  # только персонаж

def square(size, frac, bg=BG):
    """персонаж по центру квадрата, занимает frac стороны по большему измерению"""
    k = size * frac / max(art.size)
    big = art.resize((round(art.width * k * 4), round(art.height * k * 4)), Image.LANCZOS)
    canvas = Image.new('RGB', (size * 4, size * 4), bg)
    canvas.paste(big, ((size * 4 - big.width) // 2, (size * 4 - big.height) // 2))
    return canvas.resize((size, size), Image.LANCZOS)

square(180, .78).save(os.path.join(out, 'icon-180.png'), optimize=True)
square(192, .78).save(os.path.join(out, 'icon-192.png'), optimize=True)
square(512, .78).save(os.path.join(out, 'icon-512.png'), optimize=True)
square(512, .60).save(os.path.join(out, 'icon-maskable-512.png'), optimize=True)
square(64, .90).save(os.path.join(out, 'favicon-64.png'), optimize=True)

# прозрачный знак: чёрный фон → прозрачность (чёрные линии лица тоже становятся «окнами» в тёмный фон)
m = art.resize((art.width * 160 // max(art.size), art.height * 160 // max(art.size)), Image.LANCZOS)
rgb = np.asarray(m).astype(np.float32)
alpha = np.clip((rgb.max(axis=2) - 12) / 70, 0, 1)
a3 = np.clip(alpha, 1e-3, 1)[..., None]
col = np.clip((rgb - (1 - a3) * np.array(BG)) / a3, 0, 255)
Image.fromarray(np.dstack([col, alpha * 255]).astype(np.uint8), 'RGBA').save(os.path.join(out, 'mark.png'), optimize=True)
print('ok')
