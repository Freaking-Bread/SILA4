# Пересобирает список файлов для офлайн-кэша в sw.js и поднимает версию кэша.
# Запуск из папки SILA4: python tools/build-sw.py
import os, re, json
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
files = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'fonts/KULAG-Regular.otf', 'icons/favicon-64.png', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'img/program.jpg']
files += ['js/' + f for f in sorted(os.listdir(os.path.join(root, 'js')))]
files += ['img/ex/' + f for f in sorted(os.listdir(os.path.join(root, 'img', 'ex')))]
files += ['img/dish/' + f for f in sorted(os.listdir(os.path.join(root, 'img', 'dish')))]
files += ['img/ui/' + f for f in sorted(os.listdir(os.path.join(root, 'img', 'ui')))]
p = os.path.join(root, 'sw.js')
s = open(p, encoding='utf8').read()
v = int(re.search(r"sila4-v(\d+)", s).group(1)) + 1
s = re.sub(r"sila4-v\d+", f"sila4-v{v}", s)
s = re.sub(r"const SHELL = \[.*?\];", "const SHELL = " + json.dumps(files, indent=1, ensure_ascii=False) + ";", s, flags=re.S)
open(p, 'w', encoding='utf8').write(s)
print('sw.js: v%d, %d файлов' % (v, len(files)))
