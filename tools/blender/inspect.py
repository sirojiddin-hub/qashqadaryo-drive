# Ishlatish: blender -b -P tools/blender/inspect.py -- model.glb
# Har bir mesh: nomi, markazi, o'lchami, uchburchaklar soni, materiallar
import bpy, sys
from mathutils import Vector
path = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=path)
dg = bpy.context.evaluated_depsgraph_get()
for o in bpy.context.scene.objects:
    if o.type != 'MESH': continue
    pts = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector([min(p[i] for p in pts) for i in range(3)]); mx = Vector([max(p[i] for p in pts) for i in range(3)])
    c = (mn + mx) / 2; s = mx - mn
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    mats = ','.join(m.name for m in o.data.materials if m)
    print(f"OBJ|{o.name}|c={c.x:.2f},{c.y:.2f},{c.z:.2f}|s={s.x:.2f},{s.y:.2f},{s.z:.2f}|t={tris}|{mats}")
