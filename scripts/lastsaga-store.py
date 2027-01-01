# Puts Last Saga Games on the App Store page: "A Last Saga Games title." on top of every description,
# and a logo strip under the first iPhone and the first iPad screenshot of every language.
# Run from the project root after store-text.py / store-shots.py: python3 scripts/lastsaga-store.py   (safe to run again)
# The logo is read from the game's own lastsaga.js. Needs Pillow.
import base64, glob, io, os, re
from PIL import Image
LINE = {'en': 'A Last Saga Games title.', 'tr': 'Bir Last Saga Games oyunu.', 'ar': 'لعبة من Last Saga Games.', 'de': 'Ein Spiel von Last Saga Games.',
        'es': 'Un juego de Last Saga Games.', 'fr': 'Un jeu de Last Saga Games.', 'hi': 'Last Saga Games का एक गेम।', 'id': 'Game dari Last Saga Games.',
        'ja': 'Last Saga Gamesのゲームです。', 'ko': 'Last Saga Games의 게임입니다.', 'pt': 'Um jogo da Last Saga Games.', 'ru': 'Игра от Last Saga Games.', 'zh': 'Last Saga Games 出品。'}
INK, MARK = (28, 15, 52), b'last-saga-games'
n = 0
for f in sorted(glob.glob('fastlane/metadata/*/description.txt')):
    s = open(f, encoding='utf8').read()
    if 'Last Saga Games' in s: continue
    s = LINE[f.split(os.sep)[-2].split('-')[0]] + '\n\n' + s
    if len(s.strip()) > 4000: raise SystemExit(f + ': over 4000 characters')
    open(f, 'w', encoding='utf8').write(s); n += 1
print(n, 'descriptions')
js = next(p for p in ('src/lastsaga.js', 'assets/lastsaga.js', 'www/lastsaga.js') if os.path.exists(p))
logo = Image.open(io.BytesIO(base64.b64decode(re.search(r'base64,([^\']+)', open(js, encoding='utf8').read())[1]))).convert('RGB').crop((30, 22, 1270, 590))
n = 0
for d in sorted(glob.glob('fastlane/screenshots/*')):
    for kind in ('iphone69', 'ipad13'):
        for f in sorted(glob.glob(f'{d}/{kind}-01-*.jpg')):
            im = Image.open(f)
            if im.info.get('comment') == MARK: continue
            im = im.convert('RGB'); w, h = im.size; land = w > h
            band = round(h * (.12 if land else .07)); top = h - band; out = Image.new('RGB', (w, h), INK)
            left, right = im.crop((0, 0, 1, h)), im.crop((w - 1, 0, w, h))
            flat = all(max(abs(a - b) for a, b in zip(left.getpixel((0, y)), im.getpixel((w // 60, y)))) < 14 for y in range(0, h, h // 40))
            if flat:                                              # plain margins: the whole picture moves up, a little smaller
                nw = round(w * top / h); x = (w - nw) // 2
                out.paste(left.resize((x + 1, top)), (0, 0)); out.paste(right.resize((w - x - nw + 1, top)), (x + nw - 1, 0))
                out.paste(im.resize((nw, top), Image.LANCZOS), (x, 0))
            else: out.paste(im.crop((0, 0, w, top)), (0, 0))       # picture runs to the edges: the strip covers its foot
            lh = round(band * .84); lg = logo.resize((round(lh * logo.width / logo.height), lh), Image.LANCZOS)
            out.paste(lg, ((w - lg.width) // 2, top + (band - lh) // 2)); out.save(f, 'JPEG', quality=90, comment=MARK); n += 1
print(n, 'screenshots')
