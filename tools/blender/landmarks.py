# Qarshi tarixiy binolari (soddalashtirilgan, lekin tanib bo'ladigan modellar).
# Ishlatish: blender -b -P tools/blender/landmarks.py -- <teksturalar> <chiqish papkasi> [nomlar...] [--render]
# Har bir model: old tomoni (bosh peshtoq) +Y (o'yinda -Z), markaz — (0,0), pastki sath z=0.
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import kit
from kit import box, dome, tower, portal, wall_with_niches, lathe, dome_profile, mat, M, niches_on, buttress, cut, prism, arch_poly
from mathutils import Matrix

a = sys.argv[sys.argv.index('--') + 1:]
render = '--render' in a
a = [x for x in a if x != '--render']
kit.set_tex(a[0]); OUT = a[1]; names = a[2:]
os.makedirs(OUT, exist_ok=True)

def place(objs, x=0, y=0, rot=0):
    for o in objs:
        o.matrix_world = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(rot, 4, 'Z') @ o.matrix_world
    return objs

# ---------------- Sardoba ----------------
# Suv ombori (XVI asr): aylana tarhli, 2,5 m silindr asos + g'isht kamar, ustida yassi g'isht gumbaz (~5,5 m),
# tepasida kichik fonus (shamollatish). Bir tomonda 4x4 m kirish bloki, uchli ravoqli yog'och eshik. Koshin yo'q.
def sardoba():
    m = M()
    bd = mat('gisht_gumbaz', 'gisht')
    R = 8.2
    parts = [lathe('asos', [(R, 0), (R, 2.5), (R + 0.25, 2.5), (R + 0.25, 2.9), (R - 0.1, 2.9)], 64, m['brick'])]
    parts.append(lathe('gumbaz', dome_profile(R - 0.1, 5.6, point=0.08, n=18, z0=2.9), 64, bd))
    parts.append(lathe('fonus', [(1.05, 0), (1.05, 2.4), (1.25, 2.4), (1.25, 2.7), (0, 2.7)], 20, m['brick2'], (0, 0, 8.2)))
    parts.append(lathe('fonus_qalpoq', dome_profile(1.2, 0.9, point=0.3), 20, m['brick2'], (0, 0, 10.9)))
    # fonus atrofidagi to'rtta panjarali tuynuk (qorong'i plastinkalar)
    for k in range(4):
        a_ = k * math.pi / 2
        o = box(f'tuynuk{k}', (math.cos(a_) * 1.07, math.sin(a_) * 1.07, 9.4), (0.05, 0.7, 1.2), m['dark'])
        o.rotation_euler.z = a_
        parts.append(o)
    # kirish bloki
    kb = box('kirish', (0, R + 1.2, 2.25), (4.2, 4.0, 4.5), m['brick'])
    parts.append(kb)
    parts += niches_on(kb, [0], R + 3.2, 1, 2.0, 3.4, 0, 0.6, m['door'])
    parts.append(box('kirish_tepa', (0, R + 1.2, 4.6), (4.5, 4.3, 0.3), m['brick2']))
    # orqa tomondagi ochiq ravoq
    kb2 = box('kirish2', (0, -(R + 0.4), 1.6), (3.0, 2.0, 3.2), m['brick'])
    parts.append(kb2)
    parts += niches_on(kb2, [0], -(R + 1.4), -1, 1.8, 2.6, 0, 0.8, m['dark'])
    return parts

# ---------------- Ko'k Gumbaz jome masjidi (1590–91) ----------------
# Uzun past bino ~55 x 14 m, devorlar 7 m. O'rtada 8x8 m gumbazli zal, ustida baland baraban va firuza koshin gumbaz (~25 m).
# Hovli tomoni (+Y): baland (~18 m) koshinli peshtoq. Tashqi tomon (-Y): ~10 m peshtoq, har yonida 4 ta ravoqli tokcha.
# Har qanotda 2 qator x 2 ta kichik gumbazli xona. Minorasi yo'q. Hovli devori — OSM konturi bo'yicha.
def kokgumbaz(court=None):
    m = M()
    L, D, H = 55.0, 14.0, 7.0
    parts = []
    body = box('bino', (0, 0, H / 2), (L, D, H), m['brick'])
    parts.append(body)
    side = [-24, -19, -14, -9, 9, 14, 19, 24]
    parts += niches_on(body, side, -D / 2, -1, 3.4, 4.6, 0.9, 0.5, m['brick2'], panel=m['tile'], panel_h=0.7)
    parts += niches_on(body, side, D / 2, 1, 3.4, 4.6, 0.9, 0.6, m['dark'])
    # marmar poydevor
    parts.append(box('poydevor', (0, 0, 0.3), (L + 0.3, D + 0.3, 0.6), m['stone']))
    parts.append(box('parapet', (0, 0, H + 0.3), (L + 0.2, D + 0.2, 0.6), m['brick2']))
    # tashqi peshtoq (~13 x 10 m)
    parts += portal('peshtoq_tash', (0, -D / 2 - 1.0, 0), 13, 10.5, 2.2, m, arch_w=6.0, arch_h=8.0, rot=math.pi, frame='tile')
    # hovli tomonidagi baland peshtoq (~18 m)
    parts += portal('peshtoq_hovli', (0, D / 2 + 1.5, 0), 16, 18, 3.2, m, arch_w=8.0, arch_h=14.0, frame='tile2')
    # gumbaz: kvadrat asos, baland baraban (koshin bandli), silliq firuza gumbaz
    parts.append(box('gumbaz_asos', (0, -0.5, 8.5), (12.5, 12.5, 3.0), m['brick']))
    parts.append(box('gumbaz_asos2', (0, -0.5, 10.3), (11.4, 11.4, 0.6), m['brick2']))
    parts += dome('asosiy', (0, -0.5, 10.6), 5.1, 7.2, 6.0, m, drum_mat=m['tile'], band_h=1.6, point=0.18)
    # qanotlardagi kichik gumbazlar (g'isht, yassi)
    for x in (-21, -14, 14, 21):
        for y in (-3.3, 3.3):
            parts.append(lathe(f'kg{x}{y}', dome_profile(2.6, 1.5, point=0.1, n=8), 24, m['brick2'], (x, y, H)))
    # hovli devorlari (court — mahalliy koordinatadagi ko'pburchak, masjid chizig'idan tashqari)
    if court:
        for i in range(len(court) - 1):
            (x0, y0), (x1, y1) = court[i], court[i + 1]
            l = math.hypot(x1 - x0, y1 - y0)
            if l < 1: continue
            w = box(f'devor{i}', ((x0 + x1) / 2, (y0 + y1) / 2, 2.0), (l + 1.0, 1.0, 4.0), m['brick'])
            w.rotation_euler.z = math.atan2(y1 - y0, x1 - x0)
            parts.append(w)
            cp = box(f'devor_tepa{i}', ((x0 + x1) / 2, (y0 + y1) / 2, 4.15), (l + 1.2, 1.2, 0.3), m['brick2'])
            cp.rotation_euler.z = w.rotation_euler.z
            parts.append(cp)
    return parts

# ---------------- Odina masjidi ----------------
# ~48,6 x 40,3 m to'rtburchak, o'rtada ~20 x 19,5 m hovli. Devorlar 7,5–8 m, tekis parapet; burchak va oraliqlarda
# dumaloq tayanch minoralar (d~3 m). Old (sharqiy) tomonda ~12 m peshtoq, har yonida 4 tokcha, ustida koshin panellar
# va tepada koshin friz. G'arbiy zal ustida 9–10 m firuza gumbaz, ~3 m girih koshinli baraban, pog'onali kvadrat asos (~22 m).
def odina():
    m = M()
    W, D, H = 40.3, 48.6, 7.6
    cw, cd = 20.0, 19.5
    parts = []
    front = box('old_qanot', (0, (D / 2 + cd / 2) / 2, H / 2), (W, D / 2 - cd / 2, H), m['brick'])
    back = box('orqa_qanot', (0, -(D / 2 + cd / 2) / 2, H / 2), (W, D / 2 - cd / 2, H), m['brick'])
    sl = box('chap_qanot', (-(W / 2 + cw / 2) / 2, 0, H / 2), (W / 2 - cw / 2, cd, H), m['brick'])
    sr = box('ong_qanot', ((W / 2 + cw / 2) / 2, 0, H / 2), (W / 2 - cw / 2, cd, H), m['brick'])
    parts += [front, back, sl, sr]
    # old fasad tokchalari + koshin panellar
    xs = [-17.0, -13.2, -9.4, 9.4, 13.2, 17.0]
    parts += niches_on(front, xs, D / 2, 1, 2.6, 4.4, 0.8, 0.5, m['dark'], panel=m['tile'], panel_h=1.0)
    parts.append(box('friz', (0, D / 2 + 0.05, H - 0.45), (W - 1, 0.08, 0.7), m['band']))
    parts += portal('peshtoq', (0, D / 2 + 1.0, 0), 11, 12.5, 2.2, m, arch_w=5.6, arch_h=9.4, frame='tile')
    # yon va orqa devorlarda kichik derazalar
    parts += niches_on(back, [-14, -7, 7, 14], -D / 2, -1, 1.2, 2.0, 3.0, 0.4, m['dark'])
    parts += niches_on(sl, [-6, 6], -W / 2, -1, 1.2, 2.0, 3.0, 0.4, m['dark'], axis='x')
    parts += niches_on(sr, [-6, 6], W / 2, 1, 1.2, 2.0, 3.0, 0.4, m['dark'], axis='x')
    # hovli ichidagi ravoqlar (koshin timpanli)
    parts += niches_on(front, [-6.5, 0, 6.5], cd / 2, -1, 4.2, 5.4, 0.3, 1.2, m['dark'], panel=m['tile2'], panel_h=0.8)
    parts += niches_on(back, [-6.5, 6.5], -cd / 2, 1, 4.2, 5.4, 0.3, 1.2, m['dark'], panel=m['tile2'], panel_h=0.8)
    parts += niches_on(sl, [-5, 0, 5], -cw / 2, 1, 3.6, 5.0, 0.3, 1.0, m['dark'], axis='x')
    parts += niches_on(sr, [-5, 0, 5], cw / 2, -1, 3.6, 5.0, 0.3, 1.0, m['dark'], axis='x')
    # hovli ichki peshtoq (orqa qanotda, hovliga qaragan)
    parts += portal('ichki_peshtoq', (0, -cd / 2 + 0.9, 0), 8, 10.5, 1.8, m, arch_w=4.6, arch_h=8.0, frame='tile2')
    # parapet
    for o, (cx, cy, sx, sy) in (('pf', (0, (D / 2 + cd / 2) / 2, W, D / 2 - cd / 2)), ('pb', (0, -(D / 2 + cd / 2) / 2, W, D / 2 - cd / 2)),
                                  ('pl', (-(W / 2 + cw / 2) / 2, 0, W / 2 - cw / 2, cd)), ('pr', ((W / 2 + cw / 2) / 2, 0, W / 2 - cw / 2, cd))):
        parts.append(box(o, (cx, cy, H + 0.25), (sx + 0.15, sy + 0.15, 0.5), m['brick2']))
    # dumaloq tayanch minoralar
    for x in (-W / 2, -W / 6, W / 6, W / 2):
        for y in (-D / 2, D / 2):
            if y > 0 and abs(x) < W / 4: continue  # old fasad o'rtasida peshtoq bor
            parts += buttress(f'b{x:.0f}{y:.0f}', (x, y, 0), 1.5, H + 0.8, m)
    for y in (-D / 4, D / 4 - 4):
        for x in (-W / 2, W / 2):
            parts += buttress(f'bs{x:.0f}{y:.0f}', (x, y, 0), 1.5, H + 0.8, m)
    # g'arbiy zal gumbazi
    gy = -(D / 2 + cd / 2) / 2
    parts.append(box('g_asos1', (0, gy, H + 1.0), (13.0, 13.0, 2.0), m['brick']))
    parts.append(box('g_asos2', (0, gy, H + 2.4), (11.2, 11.2, 0.8), m['brick2']))
    parts += dome('gumbaz', (0, gy, H + 2.8), 4.8, 6.6, 3.0, m, drum_mat=m['tile2'], band_h=0.0, point=0.22)
    return parts

# ---------------- Bekmir madrasasi (1904–1911, Buxoro uslubi) ----------------
# 24 x 20,5 m, hovli ~12 x 12 m. Gumbazi yo'q, tekis tom. Old (peshtoq) qanoti 2 qavatli (~9 m), qolgani 1 qavat (~5,5 m).
# O'rtadagi bo'lim ~11 m, ravoq, yuqorida yog'och ayvoncha. Old burchaklarda 2 ta guldasta (d~2,5 m, ~13 m), ochiq fonus,
# qovurg'ali qalpoq. Koshin yo'q — sariq pishiq g'isht.
def madrasa(W, D, H1, H2, cx, cy, tw_r, tw_h, mid_w, mid_h, nside, nw):
    m = M()
    parts = []
    fd = (D / 2 - cy / 2) * 0.55  # old qanot chuqurligi
    front = box('old_qanot', (0, D / 2 - fd / 2, H2 / 2), (W, fd, H2), m['brick'])
    rest_d = D - fd
    rest = box('qanotlar', (0, -D / 2 + rest_d / 2, H1 / 2), (W, rest_d, H1), m['brick'])
    court = box('_hovli', (0, -D / 2 + rest_d / 2 + 0.4, H1 / 2 + 0.5), (cx, cy, H1 + 3), m['brick'])
    cut(rest, court)
    parts += [front, rest]
    # old fasad: har tomonda nside ta tokcha, ikki qavat
    step = (W / 2 - mid_w / 2 - tw_r * 1.2) / nside
    xs = []
    for k in range(nside):
        xx = mid_w / 2 + step * (k + 0.5)
        xs += [xx, -xx]
    parts += niches_on(front, xs, D / 2, 1, nw, H2 * 0.38, 0.5, 0.55, m['door'])
    parts += niches_on(front, xs, D / 2, 1, nw, H2 * 0.36, H2 * 0.52, 0.55, m['dark'])
    # o'rta bo'lim
    mid = box('orta', (0, D / 2 + 0.3, mid_h / 2), (mid_w, 0.8, mid_h), m['brick'])
    parts.append(mid)
    parts += niches_on(mid, [0], D / 2 + 0.7, 1, mid_w * 0.62, mid_h * 0.82, 0, 1.0, m['dark'])
    parts += niches_on(front, [0], D / 2, 1, mid_w * 0.62, mid_h * 0.82, 0, 1.4, m['dark'])
    parts.append(box('eshik', (0, D / 2 - 0.1, 1.5), (mid_w * 0.4, 0.1, 3.0), m['door']))
    parts.append(box('ayvoncha', (0, D / 2 + 0.2, H2 * 0.55), (mid_w * 0.6, 1.0, 0.25), m['door']))
    parts.append(box('ayvon_panjara', (0, D / 2 + 0.68, H2 * 0.55 + 0.5), (mid_w * 0.6, 0.06, 0.8), m['door']))
    for sx in (-1, 1):
        parts += tower(f'shpil{sx}', (sx * (mid_w / 2 + 0.15), D / 2 + 0.45, 0), 0.28, mid_h + 0.8, m, taper=0.8, tiled_band=False, cap_mat=m['brick2'])
    # burchak guldastalari
    for sx in (-1, 1):
        parts += tower(f'guldasta{sx}', (sx * (W / 2 - tw_r * 0.6), D / 2 - tw_r * 0.6, 0), tw_r, tw_h, m, taper=0.82, tiled_band=False, cap_mat=m['brick2'], ribbed=True)
    # parapetlar
    parts.append(box('par1', (0, D / 2 - fd / 2, H2 + 0.25), (W + 0.1, fd + 0.1, 0.5), m['brick2']))
    # hovli ichidagi tokchalar (hujra eshiklari)
    hy = -D / 2 + rest_d / 2 + 0.4
    parts += niches_on(rest, [-cx / 4, cx / 4], hy - cy / 2, 1, 2.2, H1 * 0.7, 0.2, 0.5, m['door'])
    parts += niches_on(rest, [-cy / 4, cy / 4], -cx / 2, 1, 2.2, H1 * 0.7, 0.2, 0.5, m['door'], axis='x')
    parts += niches_on(rest, [-cy / 4, cy / 4], cx / 2, -1, 2.2, H1 * 0.7, 0.2, 0.5, m['door'], axis='x')
    # tashqi yon va orqa devorlarda kichik derazalar
    parts += niches_on(rest, [-W / 3, 0, W / 3], -D / 2, -1, 0.9, 1.4, 2.6, 0.3, m['dark'])
    return parts

def bekmir():
    return madrasa(24.0, 20.5, 5.5, 9.0, 12.0, 11.0, 1.25, 13.0, 6.0, 11.0, 2, 2.4)

def qilichboy():
    return madrasa(16.5, 16.5, 5.0, 9.0, 6.5, 6.5, 0.75, 10.5, 4.6, 10.5, 1, 2.6)

# O'yin koordinatalari (x — sharq, z — janub) → model lokal koordinatasi (Blender X, Y)
def to_local(pts, c, f):
    th = math.atan2(-f[0], -f[1])
    out = []
    for (px, pz) in pts:
        dx, dz = px - c[0], pz - c[1]
        x = dx * math.cos(th) - dz * math.sin(th)
        z = dx * math.sin(th) + dz * math.cos(th)
        out.append((x, -z))
    return out

def kokgumbaz_full():
    # hovli konturi (OSM ichki ko'pburchagi), masjid chizig'idan tashqari 3 tomon
    court = to_local([(177.3, -366.0), (223.8, -379.1), (239.6, -323.7), (193.1, -310.7)], (178.5, -336.4), (0.962, -0.275))
    parts = kokgumbaz(court)
    m = M()
    # sharqiy devor o'rtasida darvoza peshtoqi (tashqariga qaragan)
    (x0, y0), (x1, y1) = court[1], court[2]
    mx, my = (x0 + x1) / 2, (y0 + y1) / 2
    l = math.hypot(x1 - x0, y1 - y0); nx, ny = (y1 - y0) / l, -(x1 - x0) / l
    if nx * mx + ny * my < 0: nx, ny = -nx, -ny
    parts += portal('darvoza', (mx + nx * 0.6, my + ny * 0.6, 0), 7, 7.5, 1.6, m, arch_w=3.6, arch_h=5.6, rot=math.atan2(-nx, ny), frame='tile')
    return parts

BUILD = {'sardoba': sardoba, 'kokgumbaz': kokgumbaz_full, 'odina': odina, 'bekmir': bekmir, 'qilichboy': qilichboy}

def do_render(path):
    sc = bpy.context.scene
    objs = [o for o in bpy.data.objects if o.type == 'MESH']
    import mathutils
    pts = [o.matrix_world @ mathutils.Vector(c) for o in objs for c in o.bound_box]
    lo = mathutils.Vector([min(p[i] for p in pts) for i in range(3)]); hi = mathutils.Vector([max(p[i] for p in pts) for i in range(3)])
    ctr = (lo + hi) / 2; rad = (hi - lo).length / 2
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(cam)
    cam.data.lens = 35
    d = rad * 2.4
    cam.location = (ctr.x + d * 0.55, ctr.y + d * 0.8, ctr.z + d * 0.35)
    direction = ctr - cam.location
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); bpy.context.collection.objects.link(sun)
    sun.data.energy = 4; sun.rotation_euler = (0.8, 0.2, 2.4)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.7, 0.9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    gr = box('yer', (ctr.x, ctr.y, -0.05), (rad * 6, rad * 6, 0.1), mat('yer', color=(0.45, 0.42, 0.36)))
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
    sc.render.resolution_x, sc.render.resolution_y = 900, 600
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(gr)

for n in names:
    kit.reset()
    objs = BUILD[n]()
    kit.finish(os.path.join(OUT, n + '.glb'), objs)
    if render: do_render(os.path.join(OUT, n + '.png'))
