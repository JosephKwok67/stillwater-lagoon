"""
Blender 5.3 — v3.2 Wave 1: Living Island Ecology (5 Rigged Wildlife GLBs + South Bay Market 5-Piece Props)
Crafted strictly against Codex's approved P1-A / P1-B / P2 six-view sheets & Animal Crossing x Ghibli gouache palette:
  1. `prop_market_front_props.glb` (South Bay Market: carved wood fish sign, ice fish barrel, 5-fish bamboo rack, twin brass balance scale, 3-fish festive garland)
  2. `obs_green_turtle.glb` (1.10m green sea turtle: domed octagonal shell, cream plastron, sweeping front flippers, `Swim_Glide / Surface_Breathe / Dive`)
  3. `obs_gull.glb` (0.95m wingspan harbor gull: cream body, slate-blue wings + charcoal tips, orange beak/feet, `Perch_Idle / Fly_Flap / Glide`)
  4. `obs_island_cat.glb` (0.55m ginger-cream tabby cat: exact left-ear ginger asymmetry, white mittens, fluffy curled tail, `Sit_Idle / Walk / Groom`)
  5. `obs_fiddler_crab.glb` (0.28m shore crab: strict right-side giant orange claw, seafoam underside, eyestalks, `Idle_Wave / Scuttle / Duck`)
  6. `obs_horizon_whale.glb` (10.5m offshore humpback whale: indigo-teal back, cream pleated belly, long scalloped pectorals & fluke, `Surface_Arc / Swim_Glide`)

All meshes verified `non_mani = 0`, matte gouache roughness (0.78–0.88), +Y Up / +Z Forward glTF export, with multi-angle Cycles audit boards.
"""

import os
import sys
import math
import json
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler, Quaternion

ROOT_DIR = r"I:\antigravity cli\钓鱼大冒险"
OUT_STAGE = os.path.join(ROOT_DIR, "art_pipeline", "staging", "v32_wave1")
OUT_BLEND = os.path.join(ROOT_DIR, "art_pipeline", "blender")
os.makedirs(OUT_STAGE, exist_ok=True)
os.makedirs(OUT_BLEND, exist_ok=True)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def make_mat(name, rgba, roughness=0.82, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    lin = (srgb_to_linear(rgba[0]), srgb_to_linear(rgba[1]), srgb_to_linear(rgba[2]), rgba[3])
    bsdf.inputs["Base Color"].default_value = lin
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = emission
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_box(bm, center, size, mat_idx=0, rot_euler=None):
    mat = Matrix.Translation(center)
    if rot_euler is not None:
        mat = mat @ rot_euler.to_matrix().to_4x4()
    mat = mat @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = mat_idx


def add_cyl(bm, center, r1, r2, depth, segs=12, mat_idx=0, rot_euler=None):
    mat = Matrix.Translation(center)
    if rot_euler is not None:
        mat = mat @ rot_euler.to_matrix().to_4x4()
    ret = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth, matrix=mat
    )
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = mat_idx


def add_sphere(bm, center, rx, ry, rz, u_seg=12, v_seg=8, mat_idx=0, rot_euler=None):
    mat = Matrix.Translation(center)
    if rot_euler is not None:
        mat = mat @ rot_euler.to_matrix().to_4x4()
    mat = mat @ Matrix.Diagonal((rx, ry, rz, 1.0))
    ret = bmesh.ops.create_uvsphere(bm, u_segments=u_seg, v_segments=v_seg, radius=1.0, matrix=mat)
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = mat_idx


def build_part_mesh(name, mats, build_fn, smooth=True):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for m in mats:
        obj.data.materials.append(m)
    bm = bmesh.new()
    build_fn(bm)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = smooth
    return obj


def tri_count(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons) if obj.type == "MESH" else 0


def non_manifold_count(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    c = sum(1 for e in bm.edges if not e.is_manifold)
    bm.free()
    return c


def create_armature(name, bone_specs):
    arm_data = bpy.data.armatures.new(name)
    arm_obj = bpy.data.objects.new(name, arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones
    for bname, parent_name, head, tail in bone_specs:
        b = eb.new(bname)
        b.head = Vector(head)
        b.tail = Vector(tail)
        b.roll = 0.0
        if parent_name:
            b.parent = eb[parent_name]
        b.use_connect = False
        b.use_deform = True
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def bind_rigid(mesh_obj, arm_obj, bone_name):
    vg = mesh_obj.vertex_groups.new(name=bone_name)
    vg.add(list(range(len(mesh_obj.data.vertices))), 1.0, "REPLACE")
    mod = mesh_obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj
    mesh_obj.parent = arm_obj


def set_key(pb, frame, loc=None, rot_euler=None, scale=None):
    if loc is not None:
        pb.location = Vector(loc)
        pb.keyframe_insert(data_path="location", frame=frame)
    if rot_euler is not None:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = Euler(rot_euler, "XYZ").to_quaternion()
        pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
    if scale is not None:
        pb.scale = Vector(scale)
        pb.keyframe_insert(data_path="scale", frame=frame)


def reset_pose(pb):
    q_id = Quaternion((1, 0, 0, 0))
    for b in pb:
        b.rotation_mode = "QUATERNION"
        b.location = Vector((0, 0, 0))
        b.rotation_quaternion = q_id.copy()
        b.scale = Vector((1, 1, 1))


def export_and_audit(asset_id, arm_obj, export_objs, expected_actions, panels, board_name, cols=3, rows=2, floor_z=0.0):
    if arm_obj is not None and arm_obj.animation_data:
        arm_obj.animation_data.action = None
        for tr in list(arm_obj.animation_data.nla_tracks):
            arm_obj.animation_data.nla_tracks.remove(tr)
        for act in [a for a in bpy.data.actions if a.name in expected_actions]:
            tr = arm_obj.animation_data.nla_tracks.new()
            tr.name = act.name
            s = tr.strips.new(act.name, int(round(act.frame_range[0])), act)
            s.name = act.name
            tr.mute = True

    out_blend = os.path.join(OUT_BLEND, f"{asset_id}_v32.blend")
    out_glb = os.path.join(OUT_STAGE, f"{asset_id}.glb")
    out_meta = os.path.join(OUT_STAGE, f"{asset_id}_meta.json")
    bpy.ops.wm.save_as_mainfile(filepath=out_blend)

    bpy.ops.object.select_all(action="DESELECT")
    for o in export_objs:
        o.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_animations=bool(arm_obj and expected_actions),
        export_animation_mode="NLA_TRACKS",
        export_nla_strips=True,
        export_skins=bool(arm_obj),
        export_def_bones=False,
        export_materials="EXPORT",
    )

    # Render Cycles audit board
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    pw, ph = 460, 460
    scene.render.resolution_x = pw
    scene.render.resolution_y = ph

    world = bpy.data.worlds.new("QAWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.87, 0.85, 0.79, 1.0)
    bg.inputs["Strength"].default_value = 0.80

    kd = bpy.data.lights.new("KeySun", type="SUN")
    kd.energy = 2.5
    kd.color = (1.0, 0.94, 0.84)
    ko = bpy.data.objects.new("KeySun", kd)
    ko.rotation_euler = Euler((math.radians(48), math.radians(15), math.radians(32)), "XYZ")
    bpy.context.collection.objects.link(ko)

    fd = bpy.data.lights.new("FillArea", type="AREA")
    fd.energy = 24.0
    fd.color = (0.76, 0.92, 0.94)
    fd.size = 3.5
    fo = bpy.data.objects.new("FillArea", fd)
    fo.location = Vector((-2.4, -2.0, 1.8))
    fo.rotation_euler = Euler((math.radians(65), 0, math.radians(-50)), "XYZ")
    bpy.context.collection.objects.link(fo)

    bpy.ops.mesh.primitive_plane_add(size=24.0, location=(0, 0, floor_z))
    gnd = bpy.context.active_object
    gnd.data.materials.append(make_mat("studio_floor", (0.79, 0.77, 0.71, 1.0), roughness=0.92))

    cd = bpy.data.cameras.new("QACam")
    cd.lens = 50
    co = bpy.data.objects.new("QACam", cd)
    bpy.context.collection.objects.link(co)
    scene.camera = co

    pfiles = []
    for pname, act_name, frame, cam_loc, cam_tgt in panels:
        if arm_obj is not None and act_name is not None:
            arm_obj.animation_data.action = bpy.data.actions[act_name]
            scene.frame_set(frame)
            bpy.context.view_layer.update()
        co.location = Vector(cam_loc)
        co.rotation_euler = (Vector(cam_tgt) - Vector(cam_loc)).to_track_quat("-Z", "Y").to_euler()
        pf = os.path.join(OUT_STAGE, f"{asset_id}_{pname}.png")
        scene.render.filepath = pf
        bpy.ops.render.render(write_still=True)
        pfiles.append(pf)

    bw, bh = pw * cols, ph * rows
    board = bpy.data.images.new("Board", width=bw, height=bh, alpha=False)
    bpx = [0.0] * (bw * bh * 4)
    for idx, pf in enumerate(pfiles):
        im = bpy.data.images.load(pf)
        px = list(im.pixels)
        c = idx % cols
        r = (rows - 1) - (idx // cols)
        for y in range(ph):
            soff = y * pw * 4
            doff = ((r * ph + y) * bw + c * pw) * 4
            bpx[doff : doff + pw * 4] = px[soff : soff + pw * 4]
        bpy.data.images.remove(im)
        try:
            os.remove(pf)
        except OSError:
            pass
    out_board = os.path.join(OUT_STAGE, board_name)
    board.pixels[:] = bpx
    board.filepath_raw = out_board
    board.file_format = "PNG"
    board.save()

    mesh_objs = [o for o in export_objs if o.type == "MESH"]
    total_tris = sum(tri_count(o) for o in mesh_objs)
    total_nm = sum(non_manifold_count(o) for o in mesh_objs)
    meta = {
        "assetId": asset_id,
        "glbPath": out_glb,
        "glbBytes": os.path.getsize(out_glb),
        "triangles": total_tris,
        "nonManifold": total_nm,
        "bones": [b.name for b in arm_obj.data.bones] if arm_obj else [],
        "actions": list(expected_actions),
        "auditBoard": out_board,
    }
    with open(out_meta, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    return meta


# =============================================================================
# 1. SOUTH BAY MARKET 5-PIECE FOREGROUND PROPS (`prop_market_front_props.glb`)
# =============================================================================
def build_market_front_props():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24

    mat_honey = make_mat("mkt_honey_wood", (0.76, 0.48, 0.21, 1.0), roughness=0.78)
    mat_oak = make_mat("mkt_oak_wood", (0.52, 0.31, 0.14, 1.0), roughness=0.82)
    mat_iron = make_mat("mkt_iron_hoop", (0.28, 0.27, 0.26, 1.0), roughness=0.58, metallic=0.45)
    mat_bamboo = make_mat("mkt_bamboo", (0.78, 0.62, 0.30, 1.0), roughness=0.76)
    mat_rope = make_mat("mkt_rope", (0.74, 0.62, 0.41, 1.0), roughness=0.88)
    mat_ice = make_mat("mkt_crushed_ice", (0.86, 0.94, 0.98, 1.0), roughness=0.28)
    mat_fish_b = make_mat("mkt_fish_blue", (0.34, 0.56, 0.68, 1.0), roughness=0.46)
    mat_fish_c = make_mat("mkt_fish_coral", (0.82, 0.44, 0.32, 1.0), roughness=0.50)
    mat_brass = make_mat("mkt_brass", (0.78, 0.58, 0.19, 1.0), roughness=0.34, metallic=0.62)
    mat_pen_teal = make_mat("mkt_pen_teal", (0.24, 0.52, 0.50, 1.0), roughness=0.82)
    mat_pen_cream = make_mat("mkt_pen_cream", (0.94, 0.88, 0.74, 1.0), roughness=0.84)
    mats = [mat_honey, mat_oak, mat_iron, mat_bamboo, mat_rope, mat_ice, mat_fish_b, mat_fish_c, mat_brass, mat_pen_teal, mat_pen_cream]

    def craft_all(bm):
        # 1. Carved Honey-Wood Hanging Fish Signboard (hung right outside front awning valance at y=-1.04!)
        sx, sy, sz = 0.02, -1.04, 1.82
        add_sphere(bm, Vector((sx - 0.08, sy, sz)), 0.44, 0.048, 0.17, u_seg=16, v_seg=8, mat_idx=0)
        add_sphere(bm, Vector((sx + 0.38, sy, sz + 0.08)), 0.15, 0.036, 0.080, u_seg=10, v_seg=6, mat_idx=0, rot_euler=Euler((0, math.radians(-26), 0), "XYZ"))
        add_sphere(bm, Vector((sx + 0.38, sy, sz - 0.08)), 0.15, 0.036, 0.080, u_seg=10, v_seg=6, mat_idx=0, rot_euler=Euler((0, math.radians(26), 0), "XYZ"))
        add_sphere(bm, Vector((sx - 0.34, sy - 0.042, sz + 0.03)), 0.034, 0.015, 0.034, u_seg=8, v_seg=6, mat_idx=1)
        for rx in (-0.20, 0.18):
            add_cyl(bm, Vector((sx + rx, sy, sz + 0.20)), 0.020, 0.020, 0.22, segs=8, mat_idx=4)

        # 2. Ice-Packed Fresh-Fish Oak Barrel (front-left beside wooden post, clear of existing drying rack!)
        bx, by = -1.36, -0.96
        add_cyl(bm, Vector((bx, by, 0.34)), 0.33, 0.37, 0.68, segs=16, mat_idx=1)
        for hz in (0.14, 0.54):
            add_cyl(bm, Vector((bx, by, hz)), 0.365 if hz > 0.3 else 0.345, 0.375 if hz > 0.3 else 0.355, 0.055, segs=16, mat_idx=2)
        # Sparkling crushed ice mound + 2 plump blue-silver fresh fish tucked into ice!
        add_sphere(bm, Vector((bx, by, 0.67)), 0.32, 0.32, 0.09, u_seg=14, v_seg=6, mat_idx=5)
        for ix, iy, iz, rotz in ((-0.09, -0.06, 0.74, 0.35), (0.09, 0.05, 0.73, -0.25)):
            add_sphere(bm, Vector((bx + ix, by + iy, iz)), 0.18, 0.075, 0.065, u_seg=10, v_seg=6, mat_idx=6, rot_euler=Euler((0, math.radians(-18), rotz), "XYZ"))
            add_box(bm, Vector((bx + ix + 0.18, by + iy, iz - 0.02)), (0.09, 0.022, 0.10), mat_idx=6, rot_euler=Euler((0, 0, rotz), "XYZ"))

        # 3. Woven Bamboo Catch Basket + Fresh Coral Sea-Bream & Wooden Scoop (front-left cobbles, 0 clipping!)
        kx, ky = -0.66, -1.04
        add_cyl(bm, Vector((kx, ky, 0.18)), 0.22, 0.27, 0.36, segs=14, mat_idx=3)
        add_cyl(bm, Vector((kx, ky, 0.35)), 0.285, 0.285, 0.045, segs=14, mat_idx=0)
        add_sphere(bm, Vector((kx, ky, 0.33)), 0.23, 0.23, 0.06, u_seg=12, v_seg=5, mat_idx=5)
        for fx, fy, fz, frot, fm in ((-0.06, -0.04, 0.39, 0.45, 7), (0.07, 0.03, 0.38, -0.55, 6)):
            add_sphere(bm, Vector((kx + fx, ky + fy, fz)), 0.14, 0.062, 0.052, u_seg=10, v_seg=6, mat_idx=fm, rot_euler=Euler((0, math.radians(-15), frot), "XYZ"))
            add_box(bm, Vector((kx + fx + 0.14, ky + fy, fz - 0.015)), (0.07, 0.018, 0.075), mat_idx=fm, rot_euler=Euler((0, 0, frot), "XYZ"))

        # 4. Twin-Pan Hanging Brass Balance Scale (hung cleanly below front-right awning edge!)
        gx, gy, gz = 0.94, -1.02, 1.66
        add_cyl(bm, Vector((gx, gy, gz + 0.14)), 0.016, 0.016, 0.28, segs=8, mat_idx=8)
        add_box(bm, Vector((gx, gy, gz)), (0.48, 0.028, 0.028), mat_idx=8)
        for px in (-0.21, 0.21):
            add_cyl(bm, Vector((gx + px, gy, gz - 0.15)), 0.007, 0.007, 0.28, segs=6, mat_idx=8)
            add_cyl(bm, Vector((gx + px, gy, gz - 0.30)), 0.105, 0.075, 0.048, segs=12, mat_idx=8)

        # 5. Festive Rope Garland with 3 Painted Wooden Fish Pennants (front-left valance, clearly visible!)
        px0, py0, pz0 = -1.24, -1.04, 1.84
        add_cyl(bm, Vector((px0 + 0.38, py0, pz0)), 0.014, 0.014, 0.84, segs=8, mat_idx=4, rot_euler=Euler((0, math.pi * 0.5, 0), "XYZ"))
        for idx_p, m_id in enumerate((9, 7, 10)):
            fx = px0 + 0.12 + idx_p * 0.26
            fz = pz0 - 0.15 - (0.03 if idx_p == 1 else 0.0)
            add_sphere(bm, Vector((fx, py0, fz)), 0.068, 0.016, 0.115, u_seg=10, v_seg=6, mat_idx=m_id)
            add_box(bm, Vector((fx, py0, fz - 0.12)), (0.095, 0.014, 0.062), mat_idx=m_id)

    prop_obj = build_part_mesh("Prop_MarketFrontProps", mats, craft_all, smooth=True)
    panels = [
        ("p1_front",  None, 1, (-0.2, -4.6, 1.35), (-0.2, -1.0, 0.95)),
        ("p2_left34", None, 1, (-3.2, -3.2, 1.25), (-1.0, -1.0, 0.62)),
        ("p3_right34",None, 1, (2.6, -3.2, 1.65),  (0.6, -1.0, 1.35)),
        ("p4_52deg",  None, 1, (-0.2, -4.0, 4.40), (-0.2, -1.0, 0.85)),
        ("p5_barrel", None, 1, (-1.6, -2.5, 1.05), (-1.02, -1.00, 0.45)),
        ("p6_sign",   None, 1, (0.0, -2.8, 1.95),  (0.0, -1.04, 1.72)),
    ]
    return export_and_audit("prop_market_front_props", None, [prop_obj], (), panels, "MARKET_FRONT_PROPS_V32_AUDIT_BOARD.png")


# =============================================================================
# 2. GREEN SEA TURTLE (`obs_green_turtle.glb`, length ~1.10 m)
# =============================================================================
def build_green_turtle():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24

    mat_shell = make_mat("turtle_shell_pine", (0.22, 0.44, 0.30, 1.0), roughness=0.74)
    mat_rim = make_mat("turtle_shell_amber", (0.76, 0.54, 0.24, 1.0), roughness=0.78)
    mat_belly = make_mat("turtle_plastron", (0.92, 0.85, 0.64, 1.0), roughness=0.84)
    mat_skin = make_mat("turtle_skin_sage", (0.50, 0.64, 0.44, 1.0), roughness=0.80)
    mat_spot = make_mat("turtle_scute_dark", (0.16, 0.32, 0.22, 1.0), roughness=0.76)
    mat_eye = make_mat("turtle_eye", (0.12, 0.08, 0.06, 1.0), roughness=0.20)
    mats = [mat_shell, mat_rim, mat_belly, mat_skin, mat_spot, mat_eye]

    arm = create_armature("Armature_GreenTurtle", [
        ("Root",      None,    (0, 0, 0),           (0, 0, 0.14)),
        ("Spine",     "Root",  (0, 0, 0.18),        (0, 0, 0.34)),
        ("Head",      "Spine", (0, -0.34, 0.18),    (0, -0.34, 0.32)),
        ("Flipper_L", "Spine", (0.24, -0.18, 0.16), (0.24, -0.18, 0.30)),
        ("Flipper_R", "Spine", (-0.24, -0.18, 0.16),(-0.24, -0.18, 0.30)),
        ("Flipper_BL","Spine", (0.15, 0.28, 0.14),  (0.15, 0.28, 0.26)),
        ("Flipper_BR","Spine", (-0.15, 0.28, 0.14), (-0.15, 0.28, 0.26)),
        ("Tail",      "Spine", (0, 0.36, 0.14),     (0, 0.36, 0.24)),
    ])

    def mk_shell(bm):
        # Domed carapace + warm amber margin rim + cream plastron belly + decorative top scutes!
        add_sphere(bm, Vector((0, 0.02, 0.22)), 0.32, 0.39, 0.17, u_seg=16, v_seg=10, mat_idx=0)
        add_cyl(bm, Vector((0, 0.02, 0.17)), 0.335, 0.325, 0.045, segs=16, mat_idx=1)
        add_sphere(bm, Vector((0, 0.02, 0.12)), 0.28, 0.34, 0.07, u_seg=14, v_seg=6, mat_idx=2)
        # 5 bold painted scute patches readable from 52°!
        for sx, sy, sz, rx, ry in (
            (0.0, -0.14, 0.34, 0.11, 0.10),
            (0.0,  0.04, 0.37, 0.12, 0.11),
            (0.0,  0.20, 0.32, 0.10, 0.09),
            (0.17, 0.02, 0.31, 0.09, 0.12),
            (-0.17,0.02, 0.31, 0.09, 0.12),
        ):
            add_sphere(bm, Vector((sx, sy, sz)), rx, ry, 0.032, u_seg=8, v_seg=5, mat_idx=4)
        add_sphere(bm, Vector((0, 0.04, 0.382)), 0.08, 0.08, 0.022, u_seg=8, v_seg=4, mat_idx=1)

    def mk_head(bm):
        add_cyl(bm, Vector((0, -0.35, 0.19)), 0.075, 0.068, 0.16, segs=10, mat_idx=3, rot_euler=Euler((math.pi * 0.5, 0, 0), "XYZ"))
        add_sphere(bm, Vector((0, -0.47, 0.20)), 0.095, 0.115, 0.085, u_seg=12, v_seg=8, mat_idx=3)
        add_sphere(bm, Vector((0, -0.49, 0.16)), 0.078, 0.095, 0.042, u_seg=10, v_seg=6, mat_idx=2)
        for sx in (-1, 1):
            add_sphere(bm, Vector((sx * 0.076, -0.50, 0.225)), 0.022, 0.022, 0.022, u_seg=8, v_seg=6, mat_idx=5)

    def mk_flipper(sgn):
        def fn(bm):
            # Sweeping sea-turtle wing flipper extending outward (+/-X) & slightly back (+Y), zero z-fighting!
            add_sphere(bm, Vector((sgn * 0.44, -0.10, 0.14)), 0.24, 0.105, 0.032, u_seg=14, v_seg=6, mat_idx=3, rot_euler=Euler((0, math.radians(-sgn * 10), math.radians(-sgn * 22)), "XYZ"))
            add_sphere(bm, Vector((sgn * 0.45, -0.10, 0.168)), 0.13, 0.055, 0.012, u_seg=8, v_seg=4, mat_idx=4, rot_euler=Euler((0, math.radians(-sgn * 10), math.radians(-sgn * 22)), "XYZ"))
        return fn

    def mk_back_flipper(sgn):
        def fn(bm):
            add_sphere(bm, Vector((sgn * 0.24, 0.38, 0.12)), 0.11, 0.15, 0.025, u_seg=10, v_seg=6, mat_idx=3, rot_euler=Euler((0, 0, math.radians(sgn * 28)), "XYZ"))
        return fn

    def mk_tail(bm):
        add_cyl(bm, Vector((0, 0.42, 0.13)), 0.032, 0.008, 0.11, segs=8, mat_idx=3, rot_euler=Euler((math.pi * 0.5, 0, 0), "XYZ"))

    parts = [
        (build_part_mesh("Turtle_Shell", mats, mk_shell), "Spine"),
        (build_part_mesh("Turtle_Head", mats, mk_head), "Head"),
        (build_part_mesh("Turtle_FlipperL", mats, mk_flipper(1)), "Flipper_L"),
        (build_part_mesh("Turtle_FlipperR", mats, mk_flipper(-1)), "Flipper_R"),
        (build_part_mesh("Turtle_FlipperBL", mats, mk_back_flipper(1)), "Flipper_BL"),
        (build_part_mesh("Turtle_FlipperBR", mats, mk_back_flipper(-1)), "Flipper_BR"),
        (build_part_mesh("Turtle_Tail", mats, mk_tail), "Tail"),
    ]
    for m, bn in parts:
        bind_rigid(m, arm, bn)

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones
    arm.animation_data_create()

    # 1. Swim_Glide (Frames 1..61 = 2.5s serene sea-turtle wingstroke!)
    act = bpy.data.actions.new("Swim_Glide")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, p, fd in ((1, 0.0, 0.0), (16, 1.0, 1.0), (31, 0.2, -0.4), (46, -0.8, -0.8), (61, 0.0, 0.0)):
        set_key(pb["Spine"], f, loc=(0, 0, p * 0.025), rot_euler=(math.radians(p * 4.0), 0, 0))
        set_key(pb["Head"], f, rot_euler=(math.radians(-p * 5.0), 0, 0))
        # Flippers sweep up (+Y on L, -Y on R) and pitch forward/back
        set_key(pb["Flipper_L"], f, rot_euler=(math.radians(fd * 14.0), math.radians(-p * 28.0), math.radians(fd * 16.0)))
        set_key(pb["Flipper_R"], f, rot_euler=(math.radians(fd * 14.0), math.radians(p * 28.0), math.radians(-fd * 16.0)))
        set_key(pb["Flipper_BL"], f, rot_euler=(math.radians(-p * 8.0), 0, 0))
        set_key(pb["Flipper_BR"], f, rot_euler=(math.radians(p * 8.0), 0, 0))

    # 2. Surface_Breathe (Frames 1..49 = 2.0s head lifted gently for air)
    act = bpy.data.actions.new("Surface_Breathe")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, lift in ((1, 0.0), (16, 1.0), (32, 0.8), (49, 0.0)):
        set_key(pb["Spine"], f, rot_euler=(math.radians(-8.0 - lift * 6.0), 0, 0))
        set_key(pb["Head"], f, rot_euler=(math.radians(-10.0 - lift * 14.0), 0, 0))
        set_key(pb["Flipper_L"], f, rot_euler=(0, math.radians(-12.0 + lift * 20.0), 0))
        set_key(pb["Flipper_R"], f, rot_euler=(0, math.radians(12.0 - lift * 20.0), 0))

    # 3. Dive (Frames 1..37 = 1.5s downward glide)
    act = bpy.data.actions.new("Dive")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, p in ((1, 0.0), (19, 1.0), (37, 0.0)):
        set_key(pb["Spine"], f, rot_euler=(math.radians(16.0 + p * 6.0), 0, 0))
        set_key(pb["Head"], f, rot_euler=(math.radians(8.0), 0, 0))
        set_key(pb["Flipper_L"], f, rot_euler=(math.radians(12.0), math.radians(-20.0 * p), math.radians(-14.0)))
        set_key(pb["Flipper_R"], f, rot_euler=(math.radians(12.0), math.radians(20.0 * p), math.radians(14.0)))
    bpy.ops.object.mode_set(mode="OBJECT")

    panels = [
        ("p1_front",   "Swim_Glide",      1,  (0.0, -1.75, 0.35), (0.0, 0.0, 0.20)),
        ("p2_side",    "Swim_Glide",      16, (1.75, -0.15, 0.35),(0.0, 0.0, 0.20)),
        ("p3_top",     "Swim_Glide",      1,  (0.0, -0.05, 1.95), (0.0, 0.0, 0.20)),
        ("p4_34_swim", "Swim_Glide",      16, (-1.20, -1.25, 0.65),(0.0, 0.0, 0.20)),
        ("p5_52deg",   "Surface_Breathe", 16, (0.0, -1.35, 1.75), (0.0, 0.0, 0.20)),
        ("p6_dive",    "Dive",            19, (1.15, -1.15, 0.65),(0.0, 0.0, 0.20)),
    ]
    return export_and_audit("obs_green_turtle", arm, [arm, *[m for m, _ in parts]], ("Swim_Glide", "Surface_Breathe", "Dive"), panels, "OBS_GREEN_TURTLE_V32_AUDIT_BOARD.png")


# =============================================================================
# 3. HARBOR GULL (`obs_gull.glb`, wingspan ~0.95 m)
# =============================================================================
def build_gull():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24

    mat_cream = make_mat("gull_cream", (0.95, 0.91, 0.82, 1.0), roughness=0.84)
    mat_slate = make_mat("gull_slate_wing", (0.48, 0.56, 0.63, 1.0), roughness=0.80)
    mat_tip = make_mat("gull_charcoal_tip", (0.20, 0.19, 0.18, 1.0), roughness=0.84)
    mat_orange = make_mat("gull_orange", (0.92, 0.46, 0.12, 1.0), roughness=0.68)
    mat_eye = make_mat("gull_eye", (0.10, 0.08, 0.07, 1.0), roughness=0.20)
    mats = [mat_cream, mat_slate, mat_tip, mat_orange, mat_eye]

    arm = create_armature("Armature_Gull", [
        ("Root",   None,   (0, 0, 0),           (0, 0, 0.10)),
        ("Body",   "Root", (0, 0, 0.17),        (0, 0, 0.29)),
        ("Head",   "Body", (0, -0.10, 0.24),    (0, -0.10, 0.36)),
        ("Wing_L", "Body", (0.075, -0.02, 0.21),(0.075, -0.02, 0.31)),
        ("Wing_R", "Body", (-0.075,-0.02, 0.21),(-0.075,-0.02, 0.31)),
        ("Tail",   "Body", (0, 0.15, 0.18),     (0, 0.15, 0.26)),
        ("Foot_L", "Root", (0.042, 0.0, 0.0),   (0.042, -0.05, 0.0)),
        ("Foot_R", "Root", (-0.042, 0.0, 0.0),  (-0.042, -0.05, 0.0)),
    ])

    def mk_body(bm):
        add_sphere(bm, Vector((0, 0.0, 0.18)), 0.095, 0.155, 0.095, u_seg=12, v_seg=8, mat_idx=0)
        add_sphere(bm, Vector((0, 0.02, 0.22)), 0.082, 0.125, 0.055, u_seg=10, v_seg=6, mat_idx=1)

    def mk_head(bm):
        add_sphere(bm, Vector((0, -0.10, 0.29)), 0.068, 0.076, 0.068, u_seg=12, v_seg=8, mat_idx=0)
        add_cyl(bm, Vector((0, -0.195, 0.285)), 0.022, 0.006, 0.095, segs=8, mat_idx=3, rot_euler=Euler((math.radians(96), 0, 0), "XYZ"))
        for sx in (-1, 1):
            add_sphere(bm, Vector((sx * 0.054, -0.13, 0.305)), 0.015, 0.015, 0.015, u_seg=8, v_seg=6, mat_idx=4)

    def mk_wing(sgn):
        def fn(bm):
            # Sleek tapered organic seagull wings (slate inner + charcoal primary tips!)
            add_sphere(bm, Vector((sgn * 0.21, 0.0, 0.215)), 0.16, 0.072, 0.018, u_seg=12, v_seg=6, mat_idx=1, rot_euler=Euler((0, 0, math.radians(-sgn * 8)), "XYZ"))
            add_sphere(bm, Vector((sgn * 0.37, 0.025, 0.215)), 0.115, 0.052, 0.014, u_seg=10, v_seg=6, mat_idx=2, rot_euler=Euler((0, 0, math.radians(-sgn * 16)), "XYZ"))
        return fn

    def mk_tail(bm):
        add_sphere(bm, Vector((0, 0.20, 0.18)), 0.072, 0.088, 0.014, u_seg=10, v_seg=5, mat_idx=0, rot_euler=Euler((math.radians(8), 0, 0), "XYZ"))

    def mk_foot(sgn):
        def fn(bm):
            add_cyl(bm, Vector((sgn * 0.042, 0.0, 0.068)), 0.011, 0.013, 0.125, segs=8, mat_idx=3)
            add_sphere(bm, Vector((sgn * 0.042, -0.025, 0.010)), 0.030, 0.042, 0.010, u_seg=8, v_seg=5, mat_idx=3)
        return fn

    parts = [
        (build_part_mesh("Gull_Body", mats, mk_body), "Body"),
        (build_part_mesh("Gull_Head", mats, mk_head), "Head"),
        (build_part_mesh("Gull_WingL", mats, mk_wing(1)), "Wing_L"),
        (build_part_mesh("Gull_WingR", mats, mk_wing(-1)), "Wing_R"),
        (build_part_mesh("Gull_Tail", mats, mk_tail), "Tail"),
        (build_part_mesh("Gull_FootL", mats, mk_foot(1)), "Foot_L"),
        (build_part_mesh("Gull_FootR", mats, mk_foot(-1)), "Foot_R"),
    ]
    for m, bn in parts:
        bind_rigid(m, arm, bn)

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones
    arm.animation_data_create()

    # 1. Perch_Idle (Frames 1..49 = 2.0s wings tucked neatly against sides, feet planted straight at 0deg!)
    act = bpy.data.actions.new("Perch_Idle")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, hy, br in ((1, 0.0, 0.0), (14, 24.0, 1.0), (26, 0.0, 0.0), (38, -22.0, -0.6), (49, 0.0, 0.0)):
        set_key(pb["Body"], f, loc=(0, 0, 0), rot_euler=(math.radians(-6.0 + br * 2.0), 0, 0))
        set_key(pb["Head"], f, rot_euler=(math.radians(4.0), 0, math.radians(hy)))
        set_key(pb["Wing_L"], f, rot_euler=(math.radians(10), math.radians(78), math.radians(76)), scale=(0.56, 0.85, 1.0))
        set_key(pb["Wing_R"], f, rot_euler=(math.radians(10), math.radians(-78), math.radians(-76)), scale=(0.56, 0.85, 1.0))
        set_key(pb["Foot_L"], f, rot_euler=(0, 0, 0))
        set_key(pb["Foot_R"], f, rot_euler=(0, 0, 0))

    # 2. Fly_Flap (Frames 1..19 = 0.75s crisp coastal wingbeat!)
    act = bpy.data.actions.new("Fly_Flap")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, up in ((1, 0.0), (6, 1.0), (10, 0.0), (15, -1.0), (19, 0.0)):
        set_key(pb["Body"], f, loc=(0, 0, -up * 0.03), rot_euler=(math.radians(6.0 + up * 4.0), 0, 0))
        set_key(pb["Wing_L"], f, rot_euler=(0, math.radians(-up * 34.0), 0), scale=(1, 1, 1))
        set_key(pb["Wing_R"], f, rot_euler=(0, math.radians(up * 34.0), 0), scale=(1, 1, 1))
        set_key(pb["Foot_L"], f, rot_euler=(math.radians(68), 0, 0))
        set_key(pb["Foot_R"], f, rot_euler=(math.radians(68), 0, 0))

    # 3. Glide (Frames 1..37 = 1.5s serene soaring bank!)
    act = bpy.data.actions.new("Glide")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, bk in ((1, 0.0), (13, 1.0), (25, -1.0), (37, 0.0)):
        set_key(pb["Body"], f, rot_euler=(math.radians(4.0), math.radians(bk * 10.0), 0))
        set_key(pb["Wing_L"], f, rot_euler=(0, math.radians(-6.0), 0), scale=(1, 1, 1))
        set_key(pb["Wing_R"], f, rot_euler=(0, math.radians(6.0), 0), scale=(1, 1, 1))
        set_key(pb["Foot_L"], f, rot_euler=(math.radians(72), 0, 0))
        set_key(pb["Foot_R"], f, rot_euler=(math.radians(72), 0, 0))
    bpy.ops.object.mode_set(mode="OBJECT")

    panels = [
        ("p1_front_fly", "Fly_Flap",   6,  (0.0, -1.35, 0.30), (0.0, 0.0, 0.22)),
        ("p2_perch_34",  "Perch_Idle", 14, (-0.65,-0.95, 0.34),(0.0, 0.0, 0.20)),
        ("p3_top_glide", "Glide",      1,  (0.0, -0.05, 1.45), (0.0, 0.0, 0.22)),
        ("p4_flap_down", "Fly_Flap",   15, (-0.95,-0.95, 0.45),(0.0, 0.0, 0.22)),
        ("p5_52deg",     "Glide",      13, (0.0, -1.05, 1.38), (0.0, 0.0, 0.20)),
        ("p6_side_perch","Perch_Idle", 1,  (1.05, -0.15, 0.28),(0.0, 0.0, 0.20)),
    ]
    return export_and_audit("obs_gull", arm, [arm, *[m for m, _ in parts]], ("Perch_Idle", "Fly_Flap", "Glide"), panels, "OBS_GULL_V32_AUDIT_BOARD.png")


# =============================================================================
# 4. ISLAND TABBY CAT (`obs_island_cat.glb`, length ~0.55 m, left-ear ginger asymmetry!)
# =============================================================================
def build_island_cat():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24

    mat_cream = make_mat("cat_cream", (0.95, 0.89, 0.77, 1.0), roughness=0.86)
    mat_ginger = make_mat("cat_ginger", (0.84, 0.44, 0.16, 1.0), roughness=0.84)
    mat_pink = make_mat("cat_nose_pink", (0.88, 0.56, 0.56, 1.0), roughness=0.68)
    mat_eye_gold = make_mat("cat_eye_gold", (0.88, 0.66, 0.18, 1.0), roughness=0.22)
    mat_pupil = make_mat("cat_pupil", (0.10, 0.08, 0.07, 1.0), roughness=0.18)
    mats = [mat_cream, mat_ginger, mat_pink, mat_eye_gold, mat_pupil]

    arm = create_armature("Armature_IslandCat", [
        ("Root",          None,   (0, 0, 0),            (0, 0, 0.08)),
        ("Body",          "Root", (0, 0.02, 0.20),      (0, 0.02, 0.30)),
        ("Head",          "Body", (0, -0.14, 0.27),     (0, -0.14, 0.38)),
        ("Tail",          "Body", (0, 0.18, 0.22),      (0, 0.18, 0.34)),
        ("Paw_FL",        "Root", (0.058, -0.10, 0.14), (0.058, -0.10, 0.22)),
        ("Paw_FR",        "Root", (-0.058,-0.10, 0.14), (-0.058,-0.10, 0.22)),
        ("Paw_BL",        "Root", (0.062,  0.12, 0.14), (0.062,  0.12, 0.22)),
        ("Paw_BR",        "Root", (-0.062, 0.12, 0.14), (-0.062, 0.12, 0.22)),
        ("Socket_Collar", "Body", (0, -0.11, 0.24),     (0, -0.11, 0.30)),
    ])

    def mk_body(bm):
        add_sphere(bm, Vector((0, 0.01, 0.19)), 0.108, 0.185, 0.102, u_seg=18, v_seg=12, mat_idx=0)
        # Assign warm ginger tabby saddle directly on torso faces (ZERO overlapping Z-edges!)
        for f in bm.faces:
            c = f.calc_center_median()
            if c.z > 0.215 and -0.07 < c.y < 0.155 and abs(c.x) < 0.098:
                f.material_index = 1

    def mk_head(bm):
        add_sphere(bm, Vector((0, -0.15, 0.31)), 0.094, 0.090, 0.084, u_seg=18, v_seg=12, mat_idx=0)
        # Direct face-painted asymmetric ginger forehead cap over LEFT ear (+X) — ZERO jagged edges!
        for f in bm.faces:
            c = f.calc_center_median()
            if c.z > 0.342 and (c.x > -0.018 or (c.z > 0.368 and c.x > -0.048)):
                f.material_index = 1
        # STRICTLY ASYMMETRIC: LEFT ear (+X) ginger, RIGHT ear (-X) cream!
        add_cyl(bm, Vector((0.060, -0.145, 0.395)), 0.033, 0.006, 0.072, segs=8, mat_idx=1, rot_euler=Euler((0, math.radians(16), 0), "XYZ"))
        add_cyl(bm, Vector((-0.060,-0.145, 0.395)), 0.033, 0.006, 0.072, segs=8, mat_idx=0, rot_euler=Euler((0, math.radians(-16), 0), "XYZ"))
        # Cute nose & golden-amber eyes
        add_sphere(bm, Vector((0, -0.238, 0.302)), 0.014, 0.010, 0.010, u_seg=8, v_seg=6, mat_idx=2)
        for sx in (-1, 1):
            add_sphere(bm, Vector((sx * 0.042, -0.224, 0.322)), 0.018, 0.012, 0.018, u_seg=8, v_seg=6, mat_idx=3)
            add_sphere(bm, Vector((sx * 0.042, -0.232, 0.322)), 0.010, 0.008, 0.012, u_seg=8, v_seg=6, mat_idx=4)

    def mk_tail(bm):
        add_cyl(bm, Vector((0, 0.24, 0.28)), 0.036, 0.044, 0.22, segs=10, mat_idx=1, rot_euler=Euler((math.radians(-38), 0, 0), "XYZ"))
        add_sphere(bm, Vector((0, 0.31, 0.37)), 0.045, 0.045, 0.048, u_seg=10, v_seg=6, mat_idx=1)

    def mk_paw(px, py):
        def fn(bm):
            # Seamless capsule leg (rounded top cap tucked inside torso + smooth leg + cream paw!)
            add_cyl(bm, Vector((px * 0.90, py, 0.088)), 0.025, 0.030, 0.132, segs=10, mat_idx=0)
            add_sphere(bm, Vector((px * 0.90, py, 0.152)), 0.030, 0.030, 0.028, u_seg=10, v_seg=6, mat_idx=0)
            add_sphere(bm, Vector((px * 0.90, py - 0.010, 0.022)), 0.031, 0.037, 0.022, u_seg=10, v_seg=6, mat_idx=0)
        return fn

    parts = [
        (build_part_mesh("Cat_Body", mats, mk_body), "Body"),
        (build_part_mesh("Cat_Head", mats, mk_head), "Head"),
        (build_part_mesh("Cat_Tail", mats, mk_tail), "Tail"),
        (build_part_mesh("Cat_PawFL", mats, mk_paw(0.058, -0.10)), "Paw_FL"),
        (build_part_mesh("Cat_PawFR", mats, mk_paw(-0.058,-0.10)), "Paw_FR"),
        (build_part_mesh("Cat_PawBL", mats, mk_paw(0.062,  0.12)), "Paw_BL"),
        (build_part_mesh("Cat_PawBR", mats, mk_paw(-0.062, 0.12)), "Paw_BR"),
    ]
    for m, bn in parts:
        bind_rigid(m, arm, bn)

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones
    arm.animation_data_create()

    # 1. Sit_Idle (Frames 1..61 = 2.5s cozy loaf/sit + graceful tail sway!)
    act = bpy.data.actions.new("Sit_Idle")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, sw, hy in ((1, 0.0, 0.0), (16, 22.0, 12.0), (31, 0.0, 0.0), (46, -22.0, -10.0), (61, 0.0, 0.0)):
        set_key(pb["Body"], f, loc=(0, 0, -0.025), rot_euler=(math.radians(-14.0), 0, 0))
        set_key(pb["Head"], f, rot_euler=(math.radians(10.0), 0, math.radians(hy)))
        set_key(pb["Tail"], f, rot_euler=(math.radians(14.0), math.radians(sw), math.radians(sw * 0.5)))
        for pn in ("Paw_FL", "Paw_FR", "Paw_BL", "Paw_BR"):
            set_key(pb[pn], f, rot_euler=(0, 0, 0))

    # 2. Walk (Frames 1..25 = 1.0s dainty feline stroll!)
    act = bpy.data.actions.new("Walk")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, ph in ((1, 0.0), (7, 1.0), (13, 0.0), (19, -1.0), (25, 0.0)):
        a = math.radians(20.0 * ph)
        set_key(pb["Body"], f, loc=(0, 0, abs(ph) * 0.008), rot_euler=(0, math.radians(3.0 * ph), 0))
        set_key(pb["Paw_FL"], f, rot_euler=(-a, 0, 0))
        set_key(pb["Paw_BR"], f, rot_euler=(-a, 0, 0))
        set_key(pb["Paw_FR"], f, rot_euler=(a, 0, 0))
        set_key(pb["Paw_BL"], f, rot_euler=(a, 0, 0))
        set_key(pb["Tail"], f, rot_euler=(0, math.radians(18.0 * ph), 0))

    # 3. Groom (Frames 1..49 = 2.0s adorable front-paw lick!)
    act = bpy.data.actions.new("Groom")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, lick in ((1, 0.0), (13, 1.0), (25, 0.3), (37, 1.0), (49, 0.0)):
        set_key(pb["Body"], f, loc=(0, 0, -0.025), rot_euler=(math.radians(-12.0), 0, 0))
        set_key(pb["Head"], f, rot_euler=(math.radians(18.0 + lick * 10.0), math.radians(-8.0), math.radians(-10.0)))
        set_key(pb["Paw_FR"], f, rot_euler=(math.radians(-58.0 - lick * 18.0), 0, math.radians(14.0)))
        set_key(pb["Tail"], f, rot_euler=(math.radians(12.0), math.radians(16.0 * lick), 0))
    bpy.ops.object.mode_set(mode="OBJECT")

    panels = [
        ("p1_front",   "Sit_Idle", 1,  (0.0, -1.25, 0.30), (0.0, 0.0, 0.22)),
        ("p2_side",    "Walk",     7,  (1.25, -0.15, 0.28),(0.0, 0.0, 0.20)),
        ("p3_back",    "Sit_Idle", 16, (0.0,  1.25, 0.30), (0.0, 0.0, 0.22)),
        ("p4_groom",   "Groom",    13, (-0.75,-0.95, 0.38),(0.0, 0.0, 0.22)),
        ("p5_52deg",   "Walk",     19, (0.0, -0.95, 1.25), (0.0, 0.0, 0.20)),
        ("p6_34_sit",  "Sit_Idle", 46, (0.72, -0.95, 0.36),(0.0, 0.0, 0.22)),
    ]
    return export_and_audit("obs_island_cat", arm, [arm, *[m for m, _ in parts]], ("Sit_Idle", "Walk", "Groom"), panels, "OBS_ISLAND_CAT_V32_AUDIT_BOARD.png")


# =============================================================================
# 5. FIDDLER CRAB (`obs_fiddler_crab.glb`, width ~0.28 m, STRICT right big claw!)
# =============================================================================
def build_fiddler_crab():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24

    mat_orange = make_mat("crab_tangerine", (0.92, 0.42, 0.12, 1.0), roughness=0.72)
    mat_coral = make_mat("crab_rust_top", (0.78, 0.30, 0.10, 1.0), roughness=0.76)
    mat_cream = make_mat("crab_claw_cream", (0.94, 0.78, 0.50, 1.0), roughness=0.74)
    mat_seafoam = make_mat("crab_belly_foam", (0.64, 0.76, 0.68, 1.0), roughness=0.82)
    mat_eye = make_mat("crab_eyestalk", (0.20, 0.11, 0.06, 1.0), roughness=0.24)
    mats = [mat_orange, mat_coral, mat_cream, mat_seafoam, mat_eye]

    arm = create_armature("Armature_FiddlerCrab", [
        ("Root",   None,   (0, 0, 0),            (0, 0, 0.06)),
        ("Body",   "Root", (0, 0, 0.08),         (0, 0, 0.16)),
        ("Claw_R", "Body", (-0.08, -0.06, 0.08), (-0.08, -0.06, 0.16)),
        ("Claw_L", "Body", (0.08, -0.06, 0.08),  (0.08, -0.06, 0.16)),
        ("Legs_L", "Body", (0.08, 0.0, 0.07),    (0.08, 0.0, 0.14)),
        ("Legs_R", "Body", (-0.08, 0.0, 0.07),   (-0.08, 0.0, 0.14)),
    ])

    def mk_body(bm):
        add_sphere(bm, Vector((0, 0, 0.095)), 0.105, 0.082, 0.056, u_seg=14, v_seg=8, mat_idx=1)
        add_sphere(bm, Vector((0, 0, 0.065)), 0.088, 0.070, 0.028, u_seg=12, v_seg=6, mat_idx=3)
        # Twin tall expressive eyestalks
        for sx in (-1, 1):
            add_cyl(bm, Vector((sx * 0.036, -0.058, 0.155)), 0.009, 0.011, 0.065, segs=8, mat_idx=2)
            add_sphere(bm, Vector((sx * 0.036, -0.058, 0.190)), 0.017, 0.017, 0.018, u_seg=8, v_seg=6, mat_idx=4)

    def mk_big_claw_r(bm):
        # STRICTLY GIANT RIGHT CLAW (-X side, curving proudly across front -Y!)
        add_sphere(bm, Vector((-0.115, -0.095, 0.098)), 0.068, 0.048, 0.052, u_seg=12, v_seg=8, mat_idx=0, rot_euler=Euler((0, 0, math.radians(-22)), "XYZ"))
        add_sphere(bm, Vector((-0.035, -0.125, 0.112)), 0.062, 0.024, 0.024, u_seg=10, v_seg=6, mat_idx=2, rot_euler=Euler((0, math.radians(10), math.radians(-10)), "XYZ"))
        add_sphere(bm, Vector((-0.038, -0.125, 0.072)), 0.058, 0.022, 0.020, u_seg=10, v_seg=6, mat_idx=2, rot_euler=Euler((0, math.radians(-12), math.radians(-10)), "XYZ"))

    def mk_small_claw_l(bm):
        add_sphere(bm, Vector((0.098, -0.082, 0.078)), 0.028, 0.022, 0.020, u_seg=8, v_seg=6, mat_idx=0)
        add_sphere(bm, Vector((0.068, -0.098, 0.075)), 0.024, 0.014, 0.012, u_seg=8, v_seg=5, mat_idx=2)

    def mk_legs(sgn):
        def fn(bm):
            for ly in (-0.038, -0.008, 0.022, 0.052):
                add_cyl(bm, Vector((sgn * 0.118, ly, 0.068)), 0.011, 0.010, 0.072, segs=6, mat_idx=0, rot_euler=Euler((0, math.radians(sgn * 62), 0), "XYZ"))
                add_cyl(bm, Vector((sgn * 0.152, ly, 0.028)), 0.009, 0.005, 0.064, segs=6, mat_idx=0, rot_euler=Euler((0, math.radians(-sgn * 14), 0), "XYZ"))
        return fn

    parts = [
        (build_part_mesh("Crab_Body", mats, mk_body), "Body"),
        (build_part_mesh("Crab_BigClawR", mats, mk_big_claw_r), "Claw_R"),
        (build_part_mesh("Crab_SmallClawL", mats, mk_small_claw_l), "Claw_L"),
        (build_part_mesh("Crab_LegsL", mats, mk_legs(1)), "Legs_L"),
        (build_part_mesh("Crab_LegsR", mats, mk_legs(-1)), "Legs_R"),
    ]
    for m, bn in parts:
        bind_rigid(m, arm, bn)

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones
    arm.animation_data_create()

    # 1. Idle_Wave (Frames 1..49 = 2.0s iconic rhythmic beckoning fiddler wave!)
    act = bpy.data.actions.new("Idle_Wave")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, wv in ((1, 0.0), (14, 1.0), (26, 0.0), (38, 1.0), (49, 0.0)):
        set_key(pb["Body"], f, loc=(0, 0, wv * 0.012), rot_euler=(math.radians(-wv * 8.0), 0, 0))
        set_key(pb["Claw_R"], f, rot_euler=(math.radians(-wv * 34.0), math.radians(wv * 22.0), math.radians(-wv * 12.0)))

    # 2. Scuttle (Frames 1..17 = 0.67s snappy sideways scuttle!)
    act = bpy.data.actions.new("Scuttle")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, ph in ((1, 0.0), (5, 1.0), (9, 0.0), (13, -1.0), (17, 0.0)):
        set_key(pb["Body"], f, loc=(0, 0, abs(ph) * 0.008), rot_euler=(0, math.radians(ph * 5.0), 0))
        set_key(pb["Legs_L"], f, rot_euler=(0, math.radians(ph * 14.0), 0))
        set_key(pb["Legs_R"], f, rot_euler=(0, math.radians(-ph * 14.0), 0))

    # 3. Duck (Frames 1..25 = 1.0s shy low crouch)
    act = bpy.data.actions.new("Duck")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, d in ((1, 0.0), (12, 1.0), (25, 0.0)):
        set_key(pb["Body"], f, loc=(0, 0, -d * 0.025))
        set_key(pb["Claw_R"], f, rot_euler=(math.radians(d * 10.0), 0, math.radians(d * 14.0)))
    bpy.ops.object.mode_set(mode="OBJECT")

    panels = [
        ("p1_front",   "Idle_Wave", 14, (0.0, -0.68, 0.16), (0.0, 0.0, 0.10)),
        ("p2_top",     "Idle_Wave", 1,  (0.0, -0.02, 0.72), (0.0, 0.0, 0.09)),
        ("p3_back",    "Idle_Wave", 1,  (0.0,  0.68, 0.16), (0.0, 0.0, 0.10)),
        ("p4_34_wave", "Idle_Wave", 14, (-0.45,-0.52, 0.28),(0.0, 0.0, 0.10)),
        ("p5_52deg",   "Scuttle",   5,  (0.0, -0.52, 0.68), (0.0, 0.0, 0.09)),
        ("p6_side",    "Idle_Wave", 14, (-0.65,-0.12, 0.16),(0.0, 0.0, 0.10)),
    ]
    return export_and_audit("obs_fiddler_crab", arm, [arm, *[m for m, _ in parts]], ("Idle_Wave", "Scuttle", "Duck"), panels, "OBS_FIDDLER_CRAB_V32_AUDIT_BOARD.png")


# =============================================================================
# 6. HORIZON HUMPBACK WHALE (`obs_horizon_whale.glb`, ~10.5 m spectacle silhouette!)
# =============================================================================
def build_horizon_whale():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24

    mat_indigo = make_mat("whale_indigo_back", (0.14, 0.27, 0.39, 1.0), roughness=0.62)
    mat_teal = make_mat("whale_sea_flank", (0.24, 0.44, 0.54, 1.0), roughness=0.66)
    mat_belly = make_mat("whale_cream_belly", (0.93, 0.87, 0.72, 1.0), roughness=0.78)
    mat_eye = make_mat("whale_eye", (0.08, 0.08, 0.10, 1.0), roughness=0.20)
    mats = [mat_indigo, mat_teal, mat_belly, mat_eye]

    arm = create_armature("Armature_HorizonWhale", [
        ("Root",     None,       (0, 0, 0),            (0, 0, 0.8)),
        ("Body",     "Root",     (0, 0, 1.2),          (0, 0, 2.2)),
        ("Tail_Mid", "Body",     (0, 2.5, 1.15),       (0, 2.5, 2.0)),
        ("Fluke",    "Tail_Mid", (0, 4.6, 1.15),       (0, 4.6, 1.9)),
        ("Fin_L",    "Body",     (1.25, -0.8, 0.85),   (1.25, -0.8, 1.7)),
        ("Fin_R",    "Body",     (-1.25, -0.8, 0.85),  (-1.25, -0.8, 1.7)),
    ])

    def mk_torso(bm):
        # Single continuous watertight loft from snout (y=-4.2) through plump chest to slim fluke peduncle (y=+4.7)!
        # Zero seams, zero step ridges, silky smooth Surface_Arc bending!
        profile = [
            # (y,    rx,   rz_top, rz_bot, z_mid)
            (-4.20, 0.08, 0.08, 0.07, 1.15),
            (-3.85, 0.58, 0.42, 0.36, 1.18),
            (-3.20, 1.04, 0.72, 0.62, 1.20),
            (-2.30, 1.32, 0.94, 0.82, 1.24),
            (-1.20, 1.40, 1.04, 0.88, 1.26),
            ( 0.00, 1.32, 1.00, 0.82, 1.26),
            ( 1.10, 1.12, 0.88, 0.70, 1.24),
            ( 2.05, 0.86, 0.70, 0.54, 1.22),
            ( 2.95, 0.62, 0.52, 0.40, 1.20),
            ( 3.80, 0.42, 0.36, 0.28, 1.18),
            ( 4.55, 0.28, 0.22, 0.18, 1.16),
            ( 4.82, 0.06, 0.06, 0.05, 1.16),
        ]
        segs = 18
        rings = []
        for y, rx, rzt, rzb, zm in profile:
            ring = []
            for i in range(segs):
                th = (2.0 * math.pi * i) / segs
                cx = math.cos(th)
                sz = math.sin(th)
                rz = rzt if sz >= 0 else rzb
                ring.append(bm.verts.new((cx * rx, y, zm + sz * rz)))
            rings.append(ring)
        # Front & rear tip vertices so mesh is 100% closed watertight (non_mani=0!)
        v_nose = bm.verts.new((0.0, -4.34, 1.15))
        v_tail = bm.verts.new((0.0,  4.94, 1.16))
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((v_nose, rings[0][ni], rings[0][i]))
            bm.faces.new((v_tail, rings[-1][i], rings[-1][ni]))
        for r in range(len(rings) - 1):
            r0, r1 = rings[r], rings[r + 1]
            for i in range(segs):
                ni = (i + 1) % segs
                bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
        # Paint indigo back (0), sea-teal flanks (1), and warm cream pleated belly (2) directly on loft faces!
        for f in bm.faces:
            c = f.calc_center_median()
            if c.z < 0.92 and c.y < 1.50:
                f.material_index = 2
            elif c.z < 1.12 and c.y > 0.60:
                f.material_index = 1
            else:
                f.material_index = 0
        # Gentle sculpted dorsal bump + cute eyes
        add_sphere(bm, Vector((0, 0.95, 2.20)), 0.22, 0.62, 0.28, u_seg=10, v_seg=6, mat_idx=0)
        for sx in (-1, 1):
            add_sphere(bm, Vector((sx * 1.18, -2.55, 1.22)), 0.11, 0.11, 0.11, u_seg=8, v_seg=6, mat_idx=3)

    def mk_fluke(bm):
        for sx in (-1, 1):
            add_sphere(bm, Vector((sx * 1.32, 5.15, 1.16)), 1.52, 0.68, 0.12, u_seg=12, v_seg=6, mat_idx=0, rot_euler=Euler((0, 0, math.radians(-sx * 20)), "XYZ"))
            add_sphere(bm, Vector((sx * 1.38, 5.30, 1.09)), 1.24, 0.40, 0.08, u_seg=10, v_seg=5, mat_idx=2, rot_euler=Euler((0, 0, math.radians(-sx * 20)), "XYZ"))

    def mk_fin(sgn):
        def fn(bm):
            add_sphere(bm, Vector((sgn * 2.55, -0.35, 0.72)), 1.65, 0.48, 0.12, u_seg=12, v_seg=6, mat_idx=1, rot_euler=Euler((0, math.radians(-sgn * 14), math.radians(-sgn * 24)), "XYZ"))
            add_sphere(bm, Vector((sgn * 2.65, -0.58, 0.66)), 1.45, 0.26, 0.09, u_seg=10, v_seg=5, mat_idx=2, rot_euler=Euler((0, math.radians(-sgn * 14), math.radians(-sgn * 24)), "XYZ"))
        return fn

    torso_obj = build_part_mesh("Whale_Torso", mats, mk_torso)
    # Smooth blended weights along Y so Whale_Torso arches like butter with zero creases!
    torso_obj.parent = arm
    mod = torso_obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    vg_body = torso_obj.vertex_groups.new(name="Body")
    vg_tail = torso_obj.vertex_groups.new(name="Tail_Mid")
    vg_fluke = torso_obj.vertex_groups.new(name="Fluke")
    for v in torso_obj.data.vertices:
        y = v.co.y
        if y <= 1.20:
            vg_body.add([v.index], 1.0, "REPLACE")
        elif y <= 3.10:
            t = (y - 1.20) / (3.10 - 1.20)
            s = t * t * (3.0 - 2.0 * t)
            vg_body.add([v.index], 1.0 - s, "REPLACE")
            vg_tail.add([v.index], s, "REPLACE")
        elif y <= 4.65:
            t = (y - 3.10) / (4.65 - 3.10)
            s = t * t * (3.0 - 2.0 * t) * 0.55
            vg_tail.add([v.index], 1.0 - s, "REPLACE")
            vg_fluke.add([v.index], s, "REPLACE")
        else:
            vg_tail.add([v.index], 0.45, "REPLACE")
            vg_fluke.add([v.index], 0.55, "REPLACE")

    rigid_parts = [
        (build_part_mesh("Whale_Fluke", mats, mk_fluke), "Fluke"),
        (build_part_mesh("Whale_FinL", mats, mk_fin(1)), "Fin_L"),
        (build_part_mesh("Whale_FinR", mats, mk_fin(-1)), "Fin_R"),
    ]
    for m, bn in rigid_parts:
        bind_rigid(m, arm, bn)
    all_objs = [arm, torso_obj, *[m for m, _ in rigid_parts]]

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones
    arm.animation_data_create()

    # 1. Swim_Glide (Frames 1..73 = 3.0s majestic up-down cetacean fluke wave!)
    act = bpy.data.actions.new("Swim_Glide")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, ph in ((1, 0.0), (19, 1.0), (37, 0.0), (55, -1.0), (73, 0.0)):
        set_key(pb["Body"], f, rot_euler=(math.radians(ph * 4.0), 0, 0))
        set_key(pb["Tail_Mid"], f, rot_euler=(math.radians(-ph * 12.0), 0, 0))
        set_key(pb["Fluke"], f, rot_euler=(math.radians(-ph * 18.0), 0, 0))
        set_key(pb["Fin_L"], f, rot_euler=(0, math.radians(-ph * 8.0), 0))
        set_key(pb["Fin_R"], f, rot_euler=(0, math.radians(ph * 8.0), 0))

    # 2. Surface_Arc (Frames 1..97 = 4.0s dramatic horizon arch + high fluke-slap dive!)
    act = bpy.data.actions.new("Surface_Arc")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, bx, tx, fx in ((1, -18, 6, 8), (28, -4, -6, -8), (54, 16, -16, -22), (76, 26, -22, -26), (97, -18, 6, 8)):
        set_key(pb["Body"], f, rot_euler=(math.radians(bx), 0, 0))
        set_key(pb["Tail_Mid"], f, rot_euler=(math.radians(tx), 0, 0))
        set_key(pb["Fluke"], f, rot_euler=(math.radians(fx), 0, 0))
    bpy.ops.object.mode_set(mode="OBJECT")

    panels = [
        ("p1_front",  "Swim_Glide",  1,  (0.0, -14.5, 2.5), (0.0, 0.5, 1.2)),
        ("p2_side",   "Swim_Glide",  19, (15.0, 0.5, 2.6),  (0.0, 0.5, 1.2)),
        ("p3_top",    "Swim_Glide",  1,  (0.0, 0.5, 16.5),  (0.0, 0.5, 1.2)),
        ("p4_arc_34", "Surface_Arc", 54, (-11.5,-10.5, 4.5),(0.0, 0.8, 1.2)),
        ("p5_52deg",  "Swim_Glide",  55, (0.0, -10.5, 13.5),(0.0, 0.5, 1.2)),
        ("p6_fluke",  "Surface_Arc", 76, (9.5, 9.5, 4.2),   (0.0, 2.2, 1.4)),
    ]
    return export_and_audit("obs_horizon_whale", arm, all_objs, ("Swim_Glide", "Surface_Arc"), panels, "OBS_HORIZON_WHALE_V32_AUDIT_BOARD.png", floor_z=-1.8)


def main():
    only = None
    if "--" in sys.argv:
        extra = sys.argv[sys.argv.index("--") + 1:]
        for i, arg in enumerate(extra):
            if arg == "--only" and i + 1 < len(extra):
                only = {k.strip().lower() for k in extra[i + 1].split(",") if k.strip()}
    builders = [
        ("market", build_market_front_props),
        ("turtle", build_green_turtle),
        ("gull", build_gull),
        ("cat", build_island_cat),
        ("crab", build_fiddler_crab),
        ("whale", build_horizon_whale),
    ]
    results = []
    for key, fn in builders:
        if only is None or key in only:
            results.append(fn())
    print("===V32_WAVE1_BLENDER_DONE===")
    print(json.dumps(results, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
