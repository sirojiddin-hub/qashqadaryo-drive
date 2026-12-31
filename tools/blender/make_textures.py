# Tarixiy binolar uchun teksturalar (PIL): pishiq g'isht, moviy koshin, naqshli koshin, gumbaz koshini.
# Ishlatish: python3 make_textures.py <chiqish papkasi>
import sys, os, random, math
from PIL import Image, ImageDraw, ImageFilter

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
R = random.Random(5)
S = 512

def jitter(c, k):
    # faqat yorug'lik o'zgaradi (rang tusi saqlanadi), ozgina tus farqi
    f = R.uniform(-k, k)
    return tuple(max(0, min(255, int(v + f + R.uniform(-2, 2)))) for v in c)

# 1) Pishiq g'isht: O'rta Osiyo g'ishti ~25x25x5 sm (kvadrat), choki keng va och rangli.
#    Tekstura 1 m x 1 m: 4 ta g'isht eni, 16 qator (har biri ~6,25 sm).
def brick(name, base, mortar):
    im = Image.new('RGB', (S, S), mortar)
    d = ImageDraw.Draw(im)
    rows, cols = 16, 4
    rh, cw = S / rows, S / cols
    for r in range(rows):
        off = (cw / 2) if r % 2 else 0
        for c in range(-1, cols + 1):
            x0 = c * cw + off + 3; x1 = x0 + cw - 6
            y0 = r * rh + 3; y1 = y0 + rh - 6
            col = jitter(base, 18)
            d.rectangle([x0, y0, x1, y1], fill=col)
    # mayda dog'lar — eskirgan g'isht
    px = im.load()
    for _ in range(S * S // 6):
        x, y = R.randrange(S), R.randrange(S)
        px[x, y] = jitter(px[x, y], 22)
    im = im.filter(ImageFilter.GaussianBlur(0.6))
    im.save(os.path.join(out, name + '.png'))

brick('gisht', (196, 160, 112), (214, 196, 160))
brick('gisht_toq', (170, 128, 86), (200, 178, 140))

# 2) Moviy koshin (gumbaz): firuza rang, qator-qator plitkalar
def dome_tile():
    im = Image.new('RGB', (S, S), (40, 120, 140))
    d = ImageDraw.Draw(im)
    n = 16
    for r in range(n):
        for c in range(n):
            x0, y0 = c * S / n, r * S / n
            col = jitter((38, 150, 175), 14)
            d.rectangle([x0 + 1, y0 + 1, x0 + S / n - 2, y0 + S / n - 2], fill=col)
    im = im.filter(ImageFilter.GaussianBlur(0.5))
    im.save(os.path.join(out, 'koshin_gumbaz.png'))
dome_tile()

# 3) Naqshli koshin (peshtoq ramkasi, girih uslubida): to'q ko'k fon, firuza va oq yulduzlar
def girih(name, bg, a, b):
    im = Image.new('RGB', (S, S), bg)
    d = ImageDraw.Draw(im)
    n = 4; cs = S / n
    for i in range(n + 1):
        for j in range(n + 1):
            cx, cy = i * cs, j * cs
            # 8 qirrali yulduz
            pts = []
            for k in range(16):
                rr = cs * (0.42 if k % 2 == 0 else 0.22)
                ang = k * math.pi / 8
                pts.append((cx + rr * math.cos(ang), cy + rr * math.sin(ang)))
            d.polygon(pts, fill=a, outline=b)
            d.ellipse([cx - cs * 0.09, cy - cs * 0.09, cx + cs * 0.09, cy + cs * 0.09], fill=b)
            # yulduzlar orasidagi romb
            mx, my = cx + cs / 2, cy + cs / 2
            d.polygon([(mx, my - cs * 0.16), (mx + cs * 0.16, my), (mx, my + cs * 0.16), (mx - cs * 0.16, my)], fill=b)
    im = im.filter(ImageFilter.GaussianBlur(0.7))
    im.save(os.path.join(out, name + '.png'))

girih('koshin_naqsh', (22, 50, 120), (45, 160, 185), (235, 235, 225))
girih('koshin_naqsh2', (40, 140, 165), (24, 60, 130), (240, 225, 170))

# 4) Yozuv bandi (kufiy uslubga o'xshash oq naqsh to'q ko'k fonda) — gumbaz bo'g'zi va portal tepasi uchun
def band():
    im = Image.new('RGB', (S, S // 4), (22, 50, 120))
    d = ImageDraw.Draw(im)
    h = S // 4
    x = 6
    while x < S:
        w = R.choice([6, 10, 14])
        hh = R.choice([0.35, 0.55, 0.75]) * h
        d.rectangle([x, h - 12 - hh, x + w, h - 12], fill=(240, 240, 230))
        if R.random() < 0.4:
            d.rectangle([x, h - 12 - hh, x + w + 10, h - 12 - hh + 6], fill=(240, 240, 230))
        x += w + R.choice([6, 9, 12])
    d.rectangle([0, 0, S, 5], fill=(45, 160, 185)); d.rectangle([0, h - 6, S, h], fill=(45, 160, 185))
    im.save(os.path.join(out, 'koshin_band.png'))
band()

# 5) Eshik (yog'och, o'yma naqsh) va panjara (ravoqlar ichi uchun qorong'i)
im = Image.new('RGB', (256, 512), (92, 60, 34)); d = ImageDraw.Draw(im)
for y in range(16, 512, 64):
    for x in (16, 136):
        d.rectangle([x, y, x + 104, y + 52], outline=(60, 38, 20), width=6)
im.save(os.path.join(out, 'eshik.png'))
print('ok')
