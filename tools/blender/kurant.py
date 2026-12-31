# Qarshi kuranti (soat minorasi, ~30 m): aylana granit supa, kvadrat asos (4 tomonida ravoqli eshik),
# oq ustun (har tomonida ko'k vertikal tasma), tepada 4 tomonlama soat, karniz, bayroq ustuni va O'zbekiston bayrog'i.
# Ishlatish: blender -b -P tools/blender/kurant.py -- <teksturalar> <chiqish papkasi> [--render]
import bpy, bmesh, sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import kit
from kit import box, lathe, mat, prism, arch_poly, cut, obj_from_bm

a = sys.argv[sys.argv.index('--') + 1:]
render = '--render' in a
a = [x for x in a if x != '--render']
kit.set_tex(a[0]); OUT = a[1]
os.makedirs(OUT, exist_ok=True)
kit.reset()

oq = mat('kurant_oq', color=(0.93, 0.93, 0.9), rough=0.55)
kul = mat('kurant_kul', color=(0.55, 0.56, 0.58), rough=0.6)
granit = mat('kurant_granit', color=(0.42, 0.42, 0.44), rough=0.7)
kok = mat('kurant_kok', color=(0.08, 0.28, 0.5), rough=0.35, metal=0.3)
oyna = mat('kurant_oyna', color=(0.12, 0.2, 0.26), rough=0.15, metal=0.5)
metal = mat('kurant_metall', color=(0.75, 0.76, 0.78), rough=0.3, metal=0.9)
soat = mat('soat', tex='soat', rough=0.4)
bayroq = mat('bayroq', tex='bayroq', rough=0.8)
for m in (soat, bayroq):  # ikki tomonlama ko'rinsin
    m.use_backface_culling = False

objs = []
# --- aylana supa (3 pog'ona)
objs.append(lathe('supa', [(7.0, 0), (7.0, 0.25), (5.6, 0.25), (5.6, 0.5), (4.3, 0.5), (4.3, 0.75), (0, 0.75)], 48, granit))

# --- asos: 4.2 x 4.2, 0.75..6.0 m, burchaklarda ustunchalar, har tomonda ravoqli eshik
B0, B1, BW = 0.75, 6.2, 4.2
base = box('asos', (0, 0, (B0 + B1) / 2), (BW, BW, B1 - B0), oq)
for rot in range(4):
    ang = rot * math.pi / 2
    c = prism('eshik_o', arch_poly(1.9, 3.6, rise=0.95), 1.2, oyna, loc=(0, 0, 0), rot=0, y0=BW / 2 - 0.35)
    c.location = (0, 0, B0 + 0.05); c.rotation_euler.z = ang
    cut(base, c)
objs.append(base)
# eshik atrofidagi kulrang ramka va eshik ichidagi oyna (chuqurda)
for rot in range(4):
    ang = rot * math.pi / 2
    fr = prism('ramka', arch_poly(2.5, 4.05, rise=1.25), 0.12, kul, y0=BW / 2 - 0.02)
    hole = prism('ramka_c', arch_poly(1.9, 3.6, rise=0.95), 0.5, kul, y0=BW / 2 - 0.2)
    for o in (fr, hole): o.location = (0, 0, B0 + 0.05); o.rotation_euler.z = ang
    cut(fr, hole)
    objs.append(fr)
    gl = prism('oyna', arch_poly(1.9, 3.6, rise=0.95), 0.05, oyna, y0=BW / 2 - 0.36)
    gl.location = (0, 0, B0 + 0.05); gl.rotation_euler.z = ang
    objs.append(gl)
# burchak ustunchalari
for sx in (-1, 1):
    for sy in (-1, 1):
        objs.append(box('burchak', (sx * (BW / 2 - 0.05), sy * (BW / 2 - 0.05), (B0 + B1) / 2), (0.5, 0.5, B1 - B0), oq))
# asos karnizi
objs.append(box('karniz1', (0, 0, B1 + 0.15), (BW + 0.5, BW + 0.5, 0.3), kul))
objs.append(box('karniz1b', (0, 0, B1 + 0.4), (BW + 0.2, BW + 0.2, 0.2), oq))

# --- ustun: 3.0 x 3.0, B1..21 m
S0, S1, SW = B1 + 0.5, 21.0, 3.0
objs.append(box('ustun', (0, 0, (S0 + S1) / 2), (SW, SW, S1 - S0), oq))
# har tomonda ko'k vertikal tasma (biroz botiq ko'rinishi uchun kulrang hoshiya bilan)
for rot in range(4):
    ang = rot * math.pi / 2
    ca, sa = math.cos(ang), math.sin(ang)
    for (w, d, m, z0, z1) in [(0.95, 0.04, kul, S0 + 1.2, S1 - 1.0), (0.7, 0.07, kok, S0 + 1.3, S1 - 1.1)]:
        o = box('tasma', (0, 0, 0), (w, d, z1 - z0), m)
        r = SW / 2 + d / 2
        o.location = (-sa * r, ca * r, (z0 + z1) / 2); o.rotation_euler.z = ang
        objs.append(o)
# kulrang halqalar
for z in (S0 + 0.6, S1 - 0.4):
    objs.append(box('halqa', (0, 0, z), (SW + 0.16, SW + 0.16, 0.35), kul))

# --- soat qismi: 3.6 x 3.6, 21..25.2 m
C0, C1, CW = S1, 25.2, 3.6
objs.append(box('karniz2', (0, 0, C0 + 0.12), (CW + 0.4, CW + 0.4, 0.25), kul))
objs.append(box('soatqut', (0, 0, (C0 + C1) / 2 + 0.1), (CW, CW, C1 - C0 - 0.2), oq))
objs.append(box('karniz3', (0, 0, C1), (CW + 0.5, CW + 0.5, 0.35), kul))
# siferblatlar: alohida tekislik, UV 0..1
FS = 2.9
for rot in range(4):
    ang = rot * math.pi / 2
    bm = bmesh.new()
    h = FS / 2
    vs = [bm.verts.new(p) for p in [(-h, 0, -h), (h, 0, -h), (h, 0, h), (-h, 0, h)]]
    f = bm.faces.new(vs)
    uv = bm.loops.layers.uv.verify()
    for l, t in zip(f.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]): l[uv].uv = t
    o = obj_from_bm(bm, 'siferblat', soat)
    o['keep_uv'] = 1
    # old tomon +Y: normal +Y bo'lishi uchun 180° aylantiramiz (create: normal -Y)
    o.rotation_euler.z = ang + math.pi
    r = CW / 2 + 0.03
    o.location = (-math.sin(ang) * r, math.cos(ang) * r, (C0 + C1) / 2 + 0.1)
    objs.append(o)

# --- tepa: kichik pog'onali qopqoq va bayroq ustuni
objs.append(box('tepa1', (0, 0, C1 + 0.6), (CW - 0.4, CW - 0.4, 0.9), oq))
objs.append(box('tepa2', (0, 0, C1 + 1.2), (CW - 0.1, CW - 0.1, 0.25), kul))
objs.append(box('tepa3', (0, 0, C1 + 1.6), (2.2, 2.2, 0.6), oq))
objs.append(lathe('dastak', [(0.09, C1 + 1.9), (0.06, C1 + 13.0), (0.12, C1 + 13.05), (0.12, C1 + 13.25), (0, C1 + 13.3)], 10, metal))
# bayroq (biroz to'lqinli tekislik, ustunning +X tomonida)
bm = bmesh.new(); uv = bm.loops.layers.uv.verify()
FW, FH, NX = 4.4, 2.2, 10
top = C1 + 12.8
grid = []
for i in range(NX + 1):
    u = i / NX; x = 0.08 + u * FW; y = math.sin(u * 5.0) * 0.25 * u
    grid.append((bm.verts.new((x, y, top - FH)), bm.verts.new((x, y, top))))
for i in range(NX):
    a0, a1 = grid[i]; b0, b1 = grid[i + 1]
    f = bm.faces.new([a0, b0, b1, a1])
    for l, t in zip(f.loops, [(i / NX, 0), ((i + 1) / NX, 0), ((i + 1) / NX, 1), (i / NX, 1)]): l[uv].uv = t
o = obj_from_bm(bm, 'bayroq', bayroq); o['keep_uv'] = 1
objs.append(o)

kit.finish(os.path.join(OUT, 'kurant.glb'), objs)
if render:
    sys.argv = sys.argv  # landmarks.do_render'ni ishlatmaymiz — oddiy kamera
    sc = bpy.context.scene
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); bpy.context.collection.objects.link(cam)
    cam.location = (22, 30, 14)
    from mathutils import Vector
    cam.rotation_euler = (Vector((0, 0, 15)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = 35; sc.camera = cam
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); bpy.context.collection.objects.link(sun)
    sun.data.energy = 4; sun.rotation_euler = (0.8, 0.2, 2.4)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.7, 0.9, 1)
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
    sc.render.resolution_x, sc.render.resolution_y = 600, 800
    sc.render.filepath = os.path.join(OUT, 'kurant.png')
    bpy.ops.render.render(write_still=True)
