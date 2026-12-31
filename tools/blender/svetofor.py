# Svetofor: ustun (3,4 m), 3 seksiyali korpus (qizil/sariq/yashil), har chiroq ustida soyabon (козырёк), orqa qora panel.
# Chiroqlarning o'zi o'yinda (JS) qo'shiladi — rangi holatga qarab o'zgaradi. Korpus old tomoni +Y (o'yinda -Z).
# Chiroq markazlari (o'yin koordinatasida): x=0, y = 3.0 + [0.34, 0, -0.34], z = -0.17
# Ishlatish: blender -b -P tools/blender/svetofor.py -- <chiqish papkasi> [--render]
import bpy, bmesh, sys, os, math
sys.path.insert(0, os.path.dirname(__file__))
import kit
from kit import box, lathe, mat

a = sys.argv[sys.argv.index('--') + 1:]
render = '--render' in a
OUT = [x for x in a if x != '--render'][0]
os.makedirs(OUT, exist_ok=True)
kit.reset()
kul = mat('sv_ustun', color=(0.42, 0.44, 0.46), rough=0.45, metal=0.7)
qora = mat('sv_korpus', color=(0.04, 0.045, 0.05), rough=0.5, metal=0.2)
sariq = mat('sv_hoshiya', color=(0.9, 0.75, 0.1), rough=0.6)
objs = []
# ustun va poydevor
objs.append(lathe('ustun', [(0.16, 0), (0.16, 0.25), (0.075, 0.3), (0.06, 3.55), (0.07, 3.6), (0, 3.62)], 12, kul))
# korpus (markaz y=3.0 o'yinda → Blender z=3.0), qalinligi 0.26, old yuzasi y=+0.16
objs.append(box('korpus', (0, 0.03, 3.0), (0.32, 0.26, 1.08), qora))
# orqa panel (kontrast hoshiya — sariq chiziqli qora)
objs.append(box('panel', (0, -0.12, 3.0), (0.56, 0.03, 1.3), sariq))
objs.append(box('panel2', (0, -0.105, 3.0), (0.5, 0.03, 1.24), qora))
# soyabonlar: yarim silindr, chiroq ustida oldinga chiqib turadi
for dz in (0.34, 0, -0.34):
    bm = bmesh.new()
    r0, r1, L, n = 0.15, 0.13, 0.2, 10
    outer = [bm.verts.new((r0 * math.cos(math.pi * i / n), 0, r0 * math.sin(math.pi * i / n))) for i in range(n + 1)]
    outerF = [bm.verts.new((v.co.x, L, v.co.z)) for v in outer]
    inner = [bm.verts.new((r1 * math.cos(math.pi * i / n), 0, r1 * math.sin(math.pi * i / n))) for i in range(n + 1)]
    innerF = [bm.verts.new((v.co.x, L, v.co.z)) for v in inner]
    for i in range(n):
        bm.faces.new([outer[i], outer[i + 1], outerF[i + 1], outerF[i]])
        bm.faces.new([inner[i + 1], inner[i], innerF[i], innerF[i + 1]])
        bm.faces.new([outerF[i], outerF[i + 1], innerF[i + 1], innerF[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = kit.obj_from_bm(bm, 'soyabon', qora)
    o.location = (0, 0.16, 3.0 + dz)
    objs.append(o)
# chiroq o'rnidagi qora ichki halqalar (chiroq o'chganda ham ko'rinsin)
for dz in (0.34, 0, -0.34):
    c = lathe('halqa', [(0.125, 0), (0.125, 0.02), (0, 0.02)], 16, qora)
    c.rotation_euler.x = -math.pi / 2
    c.location = (0, 0.16, 3.0 + dz)
    objs.append(c)
kit.finish(os.path.join(OUT, 'svetofor.glb'), objs)
