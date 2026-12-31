# Teskari (ichkariga qaragan) yuzalarni to'g'rilash.
# Ishlatish: blender -b -P tools/blender/flip_normals.py -- kirish.glb chiqish.glb Object_200 [Object_...]
import bpy, sys, bmesh
args = sys.argv[sys.argv.index('--') + 1:]
src, dst, names = args[0], args[1], set(args[2:])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
done = []
for o in bpy.context.scene.objects:
    if o.type == 'MESH' and o.name in names:
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:], flip_multires=True)
        bm.to_mesh(o.data); bm.free()
        # Maxsus (custom split) normallar ham teskari bo'lishi kerak
        if o.data.has_custom_normals:
            ns = [(-l.normal[0], -l.normal[1], -l.normal[2]) for l in o.data.loops]
            o.data.normals_split_custom_set(ns)
        done.append(o.name)
print('FLIPPED', done)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='AUTO', export_apply=False)
