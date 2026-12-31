# O'rta Osiyo tarixiy binolari uchun Blender "qurilish to'plami":
# g'isht devor, ravoqli o'yiq (tokcha), peshtoq, gumbaz (baraban bilan), guldasta minora, hujralar qatori.
# Koordinatalar Blender'da: X — o'ng, Y — oldinga (bino old tomoni +Y ga qaraydi), Z — tepaga. Birlik — metr.
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

TEX = None  # teksturalar papkasi (set_tex bilan beriladi)
_mats = {}

def set_tex(path):
    global TEX
    TEX = path

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()

# ---------- Materiallar ----------
def mat(name, tex=None, color=(1, 1, 1), rough=0.85, metal=0.0, emis=None):
    """tex — teksturalar papkasidagi PNG nomi (kengaytmasiz). UV — metrda (box_uv), tekstura o'lchami uv_size."""
    if name in _mats: return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Base Color'].default_value = (*color, 1)
    if tex:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(os.path.join(TEX, tex + '.png'), check_existing=True)
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    if emis:
        b.inputs['Emission Color'].default_value = (*emis, 1)
        b.inputs['Emission Strength'].default_value = 1.0
    _mats[name] = m
    return m

def M():
    """Standart materiallar to'plami"""
    return dict(
        brick=mat('gisht', 'gisht'),
        brick2=mat('gisht_toq', 'gisht_toq'),
        dome=mat('koshin_gumbaz', 'koshin_gumbaz', rough=0.35),
        tile=mat('koshin_naqsh', 'koshin_naqsh', rough=0.4),
        tile2=mat('koshin_naqsh2', 'koshin_naqsh2', rough=0.4),
        band=mat('koshin_band', 'koshin_band', rough=0.4),
        dark=mat('ichki_qorongi', color=(0.06, 0.05, 0.045), rough=1),
        door=mat('eshik', 'eshik', rough=0.8),
        stone=mat('tosh', color=(0.62, 0.58, 0.52), rough=0.9),
        roof=mat('tom', color=(0.55, 0.47, 0.37), rough=1),
        gold=mat('oltin', color=(0.85, 0.7, 0.3), rough=0.35, metal=0.8),
    )

# ---------- Yordamchilar ----------
def obj_from_bm(bm, name, material):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    if material: me.materials.append(material)
    return o

def box_uv(o, size=1.0, sizes=None):
    """Har bir yuzaga normaliga qarab dunyo koordinatasidan UV (metr / size).
    sizes — material nomi → uv o'lchami (masalan koshin 1.5 m)"""
    me = o.data
    bm = bmesh.new(); bm.from_mesh(me)
    uv = bm.loops.layers.uv.verify()
    mw = o.matrix_world
    for f in bm.faces:
        n = (mw.to_3x3() @ f.normal)
        ax = max(range(3), key=lambda i: abs(n[i]))
        s = size
        if sizes and f.material_index < len(me.materials) and me.materials[f.material_index]:
            s = sizes.get(me.materials[f.material_index].name, size)
        for l in f.loops:
            p = mw @ l.vert.co
            if ax == 2: u, v = p.x, p.y
            elif ax == 0: u, v = p.y * (1 if n.x > 0 else -1), p.z
            else: u, v = p.x * (-1 if n.y > 0 else 1), p.z
            l[uv].uv = (u / s, v / s)
    bm.to_mesh(me); bm.free()

UV_SIZES = {'gisht': 1.0, 'gisht_toq': 1.0, 'koshin_gumbaz': 1.2, 'koshin_naqsh': 1.6, 'koshin_naqsh2': 1.6, 'koshin_band': 2.0, 'eshik': 2.5}

def box(name, c, s, material, rot=0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    o = obj_from_bm(bm, name, material)
    o.location = c; o.rotation_euler.z = rot
    return o

def arch_poly(w, h, pts_per_arc=8, rise=None):
    """Uchli (O'rta Osiyo) ravoq shakli, XZ tekisligida: pastki markaz (0,0), kengligi w, umumiy balandligi h.
    Yon devorlar to'g'ri, tepasi ikki yoydan iborat uchli ravoq."""
    r = w / 2
    rise = rise if rise is not None else r * 1.15   # ravoq qismi balandligi
    spring = max(0.01, h - rise)                    # ravoq boshlanish balandligi
    pts = [(-r, 0), (r, 0), (r, spring)]
    # o'ng yoy: (r, spring) dan (0, h) gacha — markazi chapda bo'lgan aylana yoyi
    # aylana: markazi (cx, spring), radiusi R; (r,spring) va (0,h) undan o'tadi
    cx = (r * r - (h - spring) ** 2) / (2 * r) if r else 0
    cx = r - ((r - 0) ** 2 + (h - spring) ** 2) / (2 * r)
    R = r - cx
    a0 = 0.0
    a1 = math.atan2(h - spring, 0 - cx)
    for i in range(1, pts_per_arc):
        a = a0 + (a1 - a0) * i / pts_per_arc
        pts.append((cx + R * math.cos(a), spring + R * math.sin(a)))
    pts.append((0, h))
    left = [(-x, z) for (x, z) in reversed(pts[3:-1])]
    pts += left
    pts.append((-r, spring))
    return pts

def prism(name, poly, depth, material, loc=(0, 0, 0), rot=0, y0=0.0):
    """XZ tekisligidagi ko'pburchakni Y bo'yicha depth qalinlikda (y0 dan y0+depth gacha) prizma qiladi"""
    bm = bmesh.new()
    a = [bm.verts.new((x, y0, z)) for x, z in poly]
    b = [bm.verts.new((x, y0 + depth, z)) for x, z in poly]
    n = len(poly)
    bm.faces.new(list(reversed(a)))
    bm.faces.new(b)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new([a[i], a[j], b[j], b[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = obj_from_bm(bm, name, material)
    o.location = loc; o.rotation_euler.z = rot
    return o

def cut(target, cutter, keep_cutter=False):
    """Boolean ayirish: cutter materiali o'yiq ichiga o'tadi"""
    m = target.modifiers.new('cut', 'BOOLEAN')
    m.operation = 'DIFFERENCE'; m.solver = 'EXACT'; m.object = cutter
    if hasattr(m, 'material_mode'): m.material_mode = 'TRANSFER'  # o'yiq ichiga cutter materiali o'tsin
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.modifier_apply(modifier=m.name)
    if not keep_cutter: bpy.data.objects.remove(cutter, do_unlink=True)

def niche(wall, x, z0, w, h, depth, face_y, material, rot=0, center=(0, 0)):
    """wall ga ravoqli o'yiq (tokcha). face_y — devor old yuzasining Y koordinatasi (lokal), o'yiq -Y tomonga ichkariga.
    rot/center — devor aylanishi bo'lsa (Z atrofida) cutter ham shunday aylantiriladi."""
    poly = [(px + x, pz + z0) for px, pz in arch_poly(w, h)]
    c = prism('_cut', poly, depth + 0.5, material, y0=face_y - depth)
    if rot:
        c.matrix_world = Matrix.Translation((center[0], center[1], 0)) @ Matrix.Rotation(rot, 4, 'Z') @ c.matrix_world
    cut(wall, c)

def lathe(name, profile, seg, material, loc=(0, 0, 0)):
    """profile — [(radius, z), ...] pastdan tepaga. Z atrofida aylantirib jism hosil qiladi (tepasi yopiq)."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r < 1e-4:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    for k in range(len(rings) - 1):
        A, B = rings[k], rings[k + 1]
        if len(B) == 1:
            for i in range(seg): bm.faces.new([A[i], A[(i + 1) % seg], B[0]])
        elif len(A) == 1:
            for i in range(seg): bm.faces.new([A[0], B[(i + 1) % seg], B[i]])
        else:
            for i in range(seg): bm.faces.new([A[i], A[(i + 1) % seg], B[(i + 1) % seg], B[i]])
    if len(rings[0]) > 1: bm.faces.new(list(reversed(rings[0])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # Aylanma UV: u — aylana bo'ylab (metr), v — profil bo'ylab (metr). Tekstura cho'zilmaydi.
    uvl = bm.loops.layers.uv.verify()
    cum = [0.0]
    for k in range(1, len(profile)):
        cum.append(cum[-1] + math.hypot(profile[k][0] - profile[k - 1][0], profile[k][1] - profile[k - 1][1]))
    rmax = max(r for r, _ in profile) or 1
    tsize = UV_SIZES.get(material.name if material else '', 1.0)
    vk = {}
    for k, ring in enumerate(rings):
        for i, v in enumerate(ring): vk[v] = (k, i)
    # u ni har bir halqa uchun o'z radiusiga qarab emas, eng katta radius bo'yicha olamiz (gumbaz tepasida toraygan g'isht qatorlari)
    for f in bm.faces:
        ids = [vk[l.vert] for l in f.loops]
        imax = max(i for _, i in ids)
        for l, (k, i) in zip(f.loops, ids):
            if len(rings[k]) == 1:
                i = sum(j for kk, j in ids if len(rings[kk]) > 1) / max(1, sum(1 for kk, _ in ids if len(rings[kk]) > 1))
            if imax == seg - 1 and i == 0 and len(rings[k]) > 1: i = seg
            r = max(profile[k][0], rmax * 0.25)
            l[uvl].uv = (i / seg * 2 * math.pi * r / tsize, cum[k] / tsize)
    o = obj_from_bm(bm, name, material)
    o.location = loc
    o['keep_uv'] = 1
    for p in o.data.polygons: p.use_smooth = True
    return o

def dome_profile(r, h, point=0.12, n=14, z0=0.0, onion=0.0):
    """Gumbaz profili: radius r, balandligi h; point — uchli tepa; onion — piyozsimon bo'rtish"""
    pts = []
    for i in range(n + 1):
        t = i / n
        a = t * math.pi / 2
        rr = r * math.cos(a) * (1 + onion * math.sin(a * 2) * 0.5)
        zz = h * math.sin(a)
        rr *= (1 - point * t ** 3)
        pts.append((max(rr, 0) if i < n else 0, z0 + zz + (point * h * t ** 4)))
    return pts

def dome(name, c, r, h, drum_h, mats, drum_mat=None, ribs=0, point=0.12, band_h=0.0):
    """Baraban (silindr) + gumbaz. ribs>0 bo'lsa qovurg'ali gumbaz (Temuriylar uslubi)."""
    parts = []
    z = c[2]
    if drum_h > 0:
        dr = lathe(name + '_baraban', [(r * 1.04, 0), (r * 1.04, drum_h)], 48, drum_mat or mats['brick'], (c[0], c[1], z))
        parts.append(dr)
        if band_h > 0:
            bd = lathe(name + '_band', [(r * 1.06, 0), (r * 1.06, band_h)], 48, mats['band'], (c[0], c[1], z + drum_h - band_h - 0.3))
            parts.append(bd)
        z += drum_h
    prof = dome_profile(r, h, point=point)
    seg = 48
    d = lathe(name + '_gumbaz', prof, seg, mats['dome'], (c[0], c[1], z))
    if ribs:
        # qovurg'alar: radiusni har segmentda tebratamiz
        for v in d.data.vertices:
            ang = math.atan2(v.co.y, v.co.x)
            rr = math.hypot(v.co.x, v.co.y)
            if rr > 1e-3:
                k = 1 + 0.035 * abs(math.cos(ang * ribs / 2))
                v.co.x *= k; v.co.y *= k
    parts.append(d)
    # tepadagi kichik shpil
    parts.append(lathe(name + '_shpil', [(0.12, 0), (0.12, 0.6), (0.25, 0.8), (0, 1.1)], 12, mats['gold'], (c[0], c[1], z + h * 1.0 + h * 0.1)))
    return parts

def tower(name, c, r, h, mats, cap=True, taper=0.85, tiled_band=True, cap_mat=None, ribbed=False):
    """Guldasta / minora: konussimon g'isht ustun, tepasida fonus va kichik gumbaz"""
    parts = [lathe(name, [(r, 0), (r * taper, h)], 24, mats['brick'], c)]
    if tiled_band:
        parts.append(lathe(name + '_band', [(r * taper * 1.04, 0), (r * taper * 1.04, 0.8)], 24, mats['tile'], (c[0], c[1], c[2] + h - 1.4)))
    if cap:
        rt = r * taper
        parts.append(lathe(name + '_fonus', [(rt * 1.15, 0), (rt * 1.15, 0.35), (rt * 0.95, 0.35), (rt * 0.95, 1.2), (rt * 1.15, 1.2), (rt * 1.15, 1.45)], 24, mats['brick2'], (c[0], c[1], c[2] + h)))
        g = lathe(name + '_gumbaz', dome_profile(rt * 1.05, rt * 1.3, point=0.3, onion=0.25 if ribbed else 0), 24, cap_mat or mats['dome'], (c[0], c[1], c[2] + h + 1.45))
        if ribbed:
            for v in g.data.vertices:
                rr = math.hypot(v.co.x, v.co.y)
                if rr > 1e-3:
                    k = 1 + 0.08 * abs(math.cos(math.atan2(v.co.y, v.co.x) * 6))
                    v.co.x *= k; v.co.y *= k
        parts.append(g)
    return parts

def portal(name, c, w, h, d, mats, arch_w=None, arch_h=None, rot=0, frame='tile', door=True):
    """Peshtoq: baland to'rtburchak devor, o'rtasida chuqur uchli ravoq, atrofida koshin ramka.
    c — pastki markaz, old yuzasi +Y tomonda (lokal), rot — Z atrofida burish."""
    aw = arch_w or w * 0.55
    ah = arch_h or h * 0.78
    p = box(name, (0, 0, h / 2), (w, d, h), mats['brick'])
    # koshin ramka (old yuzada yupqa plastinka, ichi ravoq bilan o'yilgan)
    fr = box(name + '_ramka', (0, d / 2 + 0.03, h * 0.47), (aw + 2.0, 0.1, ah + 1.4), mats[frame])
    # ravoq o'yig'i: ramkani ham, peshtoqni ham kesadi
    poly = arch_poly(aw, ah)
    c1 = prism('_c', poly, d * 0.7 + 1, mats['tile2'], y0=d / 2 - d * 0.7)
    c2 = prism('_c2', poly, 1, mats['tile2'], y0=d / 2 - 0.2)
    cut(p, c1); cut(fr, c2)
    # tepadagi yozuv bandi
    bd = box(name + '_band', (0, d / 2 + 0.04, h - 0.9), (w - 0.6, 0.1, 0.9), mats['band'])
    parts = [p, fr, bd]
    # ichkaridagi eshik (ravoq tubida)
    if door:
        dw = min(3.4, aw * 0.6)
        parts.append(box(name + '_eshik', (0, d / 2 - d * 0.7 + 0.06, 1.75), (dw, 0.1, 3.5), mats['door']))
        # eshik tepasidagi panjara-deraza (qorong'i)
        poly2 = [(px, pz + 3.8) for px, pz in arch_poly(dw, ah * 0.5)]
        parts.append(prism(name + '_panjara', poly2, 0.08, mats['dark'], y0=d / 2 - d * 0.7 + 0.05))
    # yon kichik ustunchalar (guldasta) peshtoq burchaklarida
    for sx in (-1, 1):
        parts += tower(name + f'_gd{sx}', (sx * (w / 2 - 0.35), d / 2 - 0.35, 0), 0.45, h - 0.3, mats, taper=0.9, tiled_band=False)
    for o in parts:
        o.matrix_world = Matrix.Translation(c) @ Matrix.Rotation(rot, 4, 'Z') @ o.matrix_world
    return parts

def wall_with_niches(name, c, length, height, thick, mats, n, niche_w, niche_h, z0=0.6, rot=0, two_storey=False, face=1, depth=0.7, fill='dark'):
    """Hujralar qatori: uzun devor, face (+1 / -1) tomondagi yuzasida n ta ravoqli o'yiq (eshik/tokcha)."""
    wl = box(name, (0, 0, height / 2), (length, thick, height), mats['brick'])
    step = length / n
    rows = [(z0, niche_h)]
    if two_storey: rows = [(z0, niche_h * 0.48), (z0 + height / 2, niche_h * 0.48)]
    y0 = thick / 2 - depth if face > 0 else -thick / 2 - 0.5
    for k in range(n):
        x = -length / 2 + step * (k + 0.5)
        for (zz, hh) in rows:
            poly = [(px + x, pz + zz) for px, pz in arch_poly(niche_w, hh)]
            cut(wl, prism('_c', poly, depth + 0.5, mats[fill], y0=y0))
    wl.matrix_world = Matrix.Translation(c) @ Matrix.Rotation(rot, 4, 'Z') @ wl.matrix_world
    return [wl]

def parapet(name, c, length, thick, mats, rot=0, h=0.6):
    """Tom chetidagi tishli parapet"""
    parts = [box(name, (0, 0, h / 2), (length, thick, h), mats['brick2'])]
    for o in parts: o.matrix_world = Matrix.Translation(c) @ Matrix.Rotation(rot, 4, 'Z') @ o.matrix_world
    return parts

def finish(path, objs=None):
    """Hamma ob'ektlarga UV, birlashtirish va GLB eksport"""
    objs = objs or [o for o in bpy.data.objects if o.type == 'MESH']
    for o in objs:
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        o.select_set(False)
    for o in objs:
        if not o.get('keep_uv'): box_uv(o, sizes=UV_SIZES)
    # bitta ob'ektga birlashtiramiz (har material — alohida primitiv)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    # dunyo koordinatasini qo'llaymiz
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True)
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    print('EXPORT', os.path.basename(path), 'tris', tris)


def niches_on(obj, alongs, face, sign, w, h, z0, depth, material, axis='y', panel=None, panel_h=1.2):
    """Mavjud devorga ravoqli o'yiqlar. axis='y' — yuza normali ±Y (face — yuzaning Y koordinatasi, alongs — X lar);
    axis='x' — normal ±X (face — X koordinatasi, alongs — Y lar). panel — o'yiq tepasidagi koshin panel materiali."""
    extra = []
    for a in alongs:
        poly = [(px + (a if axis == 'y' else -a), pz + z0) for px, pz in arch_poly(w, h)]
        y0 = face - depth if sign > 0 else face - 0.5
        if axis == 'y':
            c = prism('_c', poly, depth + 0.5, material, y0=y0)
        else:
            # X yuzaga: Y yuzadagi kabi yasab, Z atrofida burib qo'yamiz. (x,y) -> (y,-x) uchun -90°
            y0 = face - depth if sign > 0 else face - 0.5
            c = prism('_c', poly, depth + 0.5, material, y0=y0)
            c.matrix_world = Matrix.Rotation(-math.pi / 2, 4, 'Z') @ c.matrix_world
        cut(obj, c)
        if panel:
            pc = (a, face + sign * 0.04, z0 + h + 0.35 + panel_h / 2) if axis == 'y' else (face + sign * 0.04, a, z0 + h + 0.35 + panel_h / 2)
            ps = (w + 0.4, 0.06, panel_h) if axis == 'y' else (0.06, w + 0.4, panel_h)
            extra.append(box('_panel', pc, ps, panel))
    return extra

def buttress(name, c, r, h, mats):
    """Dumaloq tayanch minora (tepasi tekis, devordan biroz baland)"""
    return [lathe(name, [(r, 0), (r * 0.93, h), (r * 0.98, h), (r * 0.98, h + 0.35), (0, h + 0.35)], 20, mats['brick'], c)]
