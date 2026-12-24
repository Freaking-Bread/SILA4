# Пересобирает список видео (js/videos.js) и файлов для офлайн-кэша в sw.js, поднимает версию кэша.
# Запуск из папки SILA4: python tools/build-sw.py
import os, re, json
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Медиа домашних тренировок: media/<раздел>/<видео или картинка> → js/videos.js.
# В кэш оболочки они не попадают: приложение само скачивает их в отдельный кэш «sila4-video».
vids = []
vroot = os.path.join(root, 'media')
for sec in (sorted(os.listdir(vroot)) if os.path.isdir(vroot) else []):
    d = os.path.join(vroot, sec)
    if not os.path.isdir(d): continue
    for f in sorted(os.listdir(d)):
        kind = 'video' if re.search(r'\.(mp4|m4v|mov|webm)$', f, re.I) else 'image' if re.search(r'\.(png|jpe?g|webp|gif)$', f, re.I) else None
        if not kind: continue
        title = re.sub(r'^\d+[_.]\s*', '', os.path.splitext(f)[0]).replace('_', ' ').strip() or f
        vids.append({'id': sec + '/' + f, 'sec': sec, 'title': title[:1].upper() + title[1:], 'kind': kind, 'src': 'media/' + sec + '/' + f,
                     'size': os.path.getsize(os.path.join(d, f)), 'v': int(os.path.getmtime(os.path.join(d, f)))})
with open(os.path.join(root, 'js', 'videos.js'), 'w', encoding='utf8') as fh:
    fh.write('// Создаётся автоматически командой python tools/build-sw.py из папки media/<раздел>/. Руками не править.\n')
    fh.write('export const VIDEOS = ' + json.dumps(vids, ensure_ascii=False, indent=1) + ';\n')

files = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'fonts/KULAG-Regular.otf', 'icons/favicon-64.png', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/mark.png', 'img/program.jpg']
files += ['js/' + f for f in sorted(os.listdir(os.path.join(root, 'js')))]
for sub in ('ex', 'dish', 'ui', 'avatar'):
    files += ['img/%s/' % sub + f for f in sorted(os.listdir(os.path.join(root, 'img', sub)))]

p = os.path.join(root, 'sw.js')
s = open(p, encoding='utf8').read()
v = int(re.search(r"sila4-v(\d+)", s).group(1)) + 1
s = re.sub(r"sila4-v\d+", f"sila4-v{v}", s)
s = re.sub(r"const SHELL = \[.*?\];", "const SHELL = " + json.dumps(files, indent=1, ensure_ascii=False) + ";", s, flags=re.S)
open(p, 'w', encoding='utf8').write(s)
mb = sum(x['size'] for x in vids) / 1048576
print('sw.js: v%d, %d файлов; видео: %d (%.1f МБ)' % (v, len(files), len(vids), mb))
big = [x['src'] for x in vids if x['size'] > 95 * 1048576]
if big: print('ВНИМАНИЕ: GitHub не примет файлы больше 100 МБ:', big)
