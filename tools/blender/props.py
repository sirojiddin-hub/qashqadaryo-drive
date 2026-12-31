# Ko'cha jihozlari: skameyka (yog'och reykalar, cho'yan oyoqlar), axlat qutisi (urna), chiroq ustuniga bayroqcha.
# Har birining old tomoni +Y (o'yinda -Z), pastki sath z=0.
# Ishlatish: blender -b -P tools/blender/props.py -- <teksturalar> <chiqish papkasi>
import bpy, bmesh, sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import kit
from kit import box, lathe, mat, obj_from_bm

a = sys.argv[sys.argv.index('--') + 1:]
kit.set_tex(a[0]); OUT = a[1]
os.makedirs(OUT, exist_ok=True)

def skameyka():
    kit.reset()
    yog = mat('sk_yogoch', color=(0.55, 0.33, 0.16), rough=0.7)
    temir = mat('sk_temir', color=(0.08, 0.09, 0.1), rough=0.5, metal=0.6)
    o = []
    L = 1.8
    # o'tirgich: 5 ta reyka, balandligi 0.45 m, chuqurligi 0.45 m (old tomoni +Y)
    for i in range(5):
        y = 0.2 - i * 0.095
        o.append(box('reyka', (0, y, 0.44), (L, 0.075, 0.035), yog))
    # suyanchiq: 3 ta reyka, orqaga biroz qiya
    for i in range(3):
        z = 0.6 + i * 0.12
        b = box('suyanchiq', (0, -0.25 - (z - 0.6) * 0.2, z), (L, 0.035, 0.085), yog)
        b.rotation_euler.x = -0.2
        o.append(b)
    # yon cho'yan ramalar (ikkita)
    for x in (-L / 2 + 0.15, L / 2 - 0.15):
        o.append(box('oyoq_old', (x, 0.17, 0.21), (0.05, 0.05, 0.42), temir))
        o.append(box('oyoq_orqa', (x, -0.22, 0.21), (0.05, 0.05, 0.42), temir))
        o.append(box('ram', (x, -0.02, 0.41), (0.05, 0.5, 0.04), temir))
        s = box('suyanchiq_ram', (x, -0.3, 0.68), (0.05, 0.04, 0.55), temir)
        s.rotation_euler.x = -0.2
        o.append(s)
        o.append(box('tirsak', (x, -0.02, 0.62), (0.06, 0.42, 0.04), temir))
    kit.finish(os.path.join(OUT, 'skameyka.glb'), o)

def urna():
    kit.reset()
    yashil = mat('ur_yashil', color=(0.1, 0.32, 0.2), rough=0.45, metal=0.4)
    qora = mat('ur_qora', color=(0.05, 0.05, 0.05), rough=0.6)
    o = [lathe('urna', [(0.0, 0.0), (0.16, 0.0), (0.16, 0.05), (0.2, 0.1), (0.22, 0.72), (0.235, 0.74), (0.235, 0.78), (0.2, 0.78), (0.2, 0.74), (0, 0.74)], 20, yashil)]
    o.append(lathe('tag', [(0.17, 0.0), (0.17, 0.04), (0, 0.04)], 16, qora))
    kit.finish(os.path.join(OUT, 'urna.glb'), o)

def bayroqcha():
    # chiroq ustuniga qiya o'rnatiladigan kichik bayroq: ustunga yopishish nuqtasi (0,0,0), dastak +Y tomonga 45° ko'tariladi
    kit.reset()
    metal = mat('by_metall', color=(0.7, 0.7, 0.72), rough=0.35, metal=0.9)
    bayroq = mat('bayroq', tex='bayroq', rough=0.8)
    bayroq.use_backface_culling = False
    o = []
    ang = math.radians(35)  # gorizontaldan yuqoriga
    Lp = 2.0
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.025, radius2=0.02, depth=Lp)
    p = obj_from_bm(bm, 'dastak', metal)
    p.rotation_euler.x = -(math.pi / 2 - ang)
    p.location = (0, math.cos(ang) * Lp / 2, math.sin(ang) * Lp / 2)
    o.append(p)
    # bayroq matosi: dastak bayroqning "ustuni" — oy-yulduzli (hoist) cheti dastak bo'ylab, yuqori (ko'k) tomoni dastak uchida.
    # Mato dastakka tik ravishda tashqariga-pastga osilib turadi, biroz to'lqinlanadi.
    bm = bmesh.new(); uv = bm.loops.layers.uv.verify()
    u_dir = (0, math.cos(ang), math.sin(ang))        # dastak bo'ylab
    w_dir = (0, math.sin(ang), -math.cos(ang))       # dastakka tik, tashqariga-pastga
    S0, S1, FW, N = 0.85, 1.95, 1.5, 8               # hoist: dastakning 0.85..1.95 m qismi (1.1 m), uzunligi 1.5 m
    grid = []
    for i in range(N + 1):
        t = i / N
        x = math.sin(t * 5) * 0.07 * t
        row = []
        for sv, v in ((S0, 0.0), (S1, 1.0)):
            row.append(bm.verts.new((x, u_dir[1] * sv + w_dir[1] * FW * t, u_dir[2] * sv + w_dir[2] * FW * t)))
        grid.append(row)
    for i in range(N):
        a0, a1 = grid[i]; b0, b1 = grid[i + 1]
        f = bm.faces.new([a0, b0, b1, a1])
        for l, t in zip(f.loops, [(i / N, 0), ((i + 1) / N, 0), ((i + 1) / N, 1), (i / N, 1)]): l[uv].uv = t
    m = obj_from_bm(bm, 'mato', bayroq); m['keep_uv'] = 1
    o.append(m)
    kit.finish(os.path.join(OUT, 'bayroqcha.glb'), o)

skameyka(); urna(); bayroqcha()
