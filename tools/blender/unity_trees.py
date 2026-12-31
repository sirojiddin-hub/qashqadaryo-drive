# Unity daraxtlari (FBX + PNG) → GLB. Har bir daraxtdan 2 ta fayl: LOD0 (yaqin) va LOD1 (-far).
# Foydalanish: blender -b -P unity_trees.py -- <Daraxtlar papkasi> <chiqish papkasi> ChinorA ChinorB ...
import bpy, sys, os
a = sys.argv[sys.argv.index('--') + 1:]
src, out, names = a[0], a[1], a[2:]

import re
def material(mname):
    m = bpy.data.materials.get(mname)
    name = re.sub(r'\.\d+$', '', mname)
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled'); o = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(bsdf.outputs[0], o.inputs[0])
    bsdf.inputs['Roughness'].default_value = 0.9
    tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(os.path.join(src, name + '.png'))
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    if name.endswith('_barg'):
        nt.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
    n = os.path.join(src, name + '_n.png')
    if os.path.exists(n):
        nt2 = nt.nodes.new('ShaderNodeTexImage'); nt2.image = bpy.data.images.load(n); nt2.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(nt2.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs[0], bsdf.inputs['Normal'])

for name in names:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=os.path.join(src, name + '.fbx'))
    used = {s.material.name for o in bpy.data.objects if o.type == 'MESH' for s in o.material_slots if s.material}
    for m in used: material(m)
    for lod, suffix in (('LOD0', ''), ('LOD1', '-far')):
        bpy.ops.object.select_all(action='DESELECT')
        objs = [o for o in bpy.data.objects if o.type == 'MESH' and o.name.endswith(lod)]
        for o in objs: o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=os.path.join(out, name + suffix + '.glb'), use_selection=True,
                                  export_format='GLB', export_image_format='AUTO', export_apply=True)
        print('OK', name + suffix, [o.name for o in objs])
