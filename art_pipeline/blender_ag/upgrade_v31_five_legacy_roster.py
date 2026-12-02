"""
Blender 5.3 — v3.1 Complete Remaining 5 Island Characters Upgrade:
  1. Ah Lian (`npc_market`): Reversible LOD1 (~77K -> ~7.5K tris, 6-limb rigid Armature) + `Socket_Basket_L` + wicker fish basket & brass scale (`Prop_WeighBasket`) + `Idle/Walk/Talk/Wave/Weigh_Catch`
  2. Old Zhou (`npc_artisan`): Reversible LOD1 (~67K -> ~7.5K tris, 6-limb rigid Armature) + `Socket_Rod_R` + maple craft fishing rod & brass reel (`Prop_CraftRod`) + `Idle/Walk/Talk/Wave/Inspect_Rod`
  3. Uncle Hai (`npc_lighthouse`): Reversible LOD1 (~76K -> ~8.0K tris, preserving glowing brass/glass storm lantern) + `Socket_Lantern_R` + `Idle/Walk/Talk/Wave/Lift_Lantern`
  4. Strawhat Player (`player`): Reversible LOD1 (~72K -> ~7.8K tris, ~60 -> 6 draw calls, preserving exact `Rig_*` Empties for `src/player.js` 12-action procedural rig) + `Socket_Rod_R / Socket_Seat / Foot_L / Foot_R`
  5. Companion Dog (`dog`): Remove stray `Icosphere` + LOD1 (11.5K -> ~4.8K tris) + `Socket_Collar / Paw_FL / Paw_FR / Paw_BL / Paw_BR` + `Idle/Walk/Run/Swim/Happy`

Outputs `.blend`, staging `.glb`, metadata `.json`, and Cycles audit boards under `art_pipeline/staging/v31_legacy_roster/`.
"""

import os
import math
import json
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler, Quaternion

ROOT_DIR = r"I:\antigravity cli\钓鱼大冒险"
CHAR_DIR = os.path.join(ROOT_DIR, "public", "assets", "models", "characters")
OUT_STAGE = os.path.join(ROOT_DIR, "art_pipeline", "staging", "v31_legacy_roster")
OUT_BLEND_DIR = os.path.join(ROOT_DIR, "art_pipeline", "blender")
os.makedirs(OUT_STAGE, exist_ok=True)
os.makedirs(OUT_BLEND_DIR, exist_ok=True)

LIMB_GROUPS = ("Rig_Torso", "Rig_Head", "Rig_ArmL", "Rig_ArmR", "Rig_LegL", "Rig_LegR")


def make_mat(name, rgba, roughness=0.80, metallic=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def tri_count(obj):
    if obj.type != "MESH":
        return 0
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def count_non_manifold(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    cnt = sum(1 for e in bm.edges if not e.is_manifold)
    bm.free()
    return cnt


def add_box(bm, center, size, mat_idx=0, rot_euler=None):
    mat = Matrix.Translation(center)
    if rot_euler is not None:
        mat = mat @ rot_euler.to_matrix().to_4x4()
    mat = mat @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = mat_idx


def add_cyl(bm, center, r1, r2, depth, segs=10, mat_idx=0, rot_euler=None):
    mat = Matrix.Translation(center)
    if rot_euler is not None:
        mat = mat @ rot_euler.to_matrix().to_4x4()
    ret = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth, matrix=mat
    )
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = mat_idx


def add_sphere(bm, center, rx, ry, rz, u_seg=10, v_seg=6, mat_idx=0):
    mat = Matrix.Translation(center) @ Matrix.Diagonal((rx, ry, rz, 1.0))
    ret = bmesh.ops.create_uvsphere(bm, u_segments=u_seg, v_segments=v_seg, radius=1.0, matrix=mat)
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = mat_idx


def set_bone_key(pb, frame, loc=None, rot_euler=None, rot_q=None, scale=None):
    if loc is not None:
        pb.location = loc
        pb.keyframe_insert(data_path="location", frame=frame)
    if rot_euler is not None:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = Euler(rot_euler, "XYZ").to_quaternion()
        pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
    elif rot_q is not None:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = rot_q
        pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
    if scale is not None:
        pb.scale = scale
        pb.keyframe_insert(data_path="scale", frame=frame)


def downsample_packed_textures(max_dim=1024):
    """Downsample oversized 2048px baked basecolor textures to crisp 1024px for Web budget."""
    for im in bpy.data.images:
        if im.size[0] > max_dim or im.size[1] > max_dim:
            im.scale(min(im.size[0], max_dim), min(im.size[1], max_dim))
            im.pack()


def decimate_part_smart(mesh_obj):
    """Silhouette- & UV-preserving smart collapse decimation for oversubdivided legacy parts."""
    n = mesh_obj.name
    tc = tri_count(mesh_obj)
    if tc <= 220:
        return
    # Preserve eyes, brows, mouth, buttons, small rivets, lantern glass/flame with gentler ratio
    low_n = n.lower()
    if any(k in low_n for k in ("eye_", "brow_", "mouth_", "catch", "btn", "rivet", "stud", "flame", "glass")):
        target = max(120, int(tc * 0.45))
    elif any(k in low_n for k in ("head_sculpt", "strawhat", "captaincap", "flatcap", "headscarf", "beard", "hair_crown", "hair_silver", "lantern_")):
        target = max(340, min(900, int(tc * 0.16)))
    else:
        target = max(140, min(480, int(tc * 0.11)))

    ratio = max(0.06, min(0.85, target / float(tc)))
    if ratio >= 0.85:
        return

    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
    mod = mesh_obj.modifiers.new(name="LOD1_Decimate", type="DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = ratio
    mod.delimit = {"UV", "MATERIAL"}
    mod.use_collapse_triangulate = False
    try:
        bpy.ops.object.modifier_apply(modifier=mod.name)
    except RuntimeError:
        mesh_obj.modifiers.remove(mod)


def find_limb_ancestor(obj):
    cur = obj.parent
    while cur is not None:
        if cur.name in LIMB_GROUPS:
            return cur.name
        cur = cur.parent
    return "Rig_Torso"


def decimate_and_group_modular_character(cid, separate_prefixes=()):
    """
    Imports legacy Rig_* GLB, smart-decimates every part (~73K -> ~12K tris),
    downsamples 2048px basecolor -> crisp 1024px, and merges child meshes into 6 clean limb meshes
    (optionally keeping meshes matching `separate_prefixes` merged into a dedicated prop mesh!).
    Returns (pivot_world_locs_dict, limb_mesh_objs_dict, extra_prop_mesh_or_None).
    """
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    bpy.ops.import_scene.gltf(filepath=os.path.join(CHAR_DIR, f"{cid}.glb"))

    for o in list(bpy.data.objects):
        if o.name.startswith("Icosphere"):
            bpy.data.objects.remove(o, do_unlink=True)

    downsample_packed_textures(1024)

    pivots = {}
    for pname in LIMB_GROUPS:
        po = bpy.data.objects.get(pname)
        pivots[pname] = po.matrix_world.translation.copy() if po else Vector((0, 0, 0.5))

    buckets = {k: [] for k in LIMB_GROUPS}
    extra_objs = []
    mesh_objs = [o for o in list(bpy.data.objects) if o.type == "MESH"]
    for m in mesh_objs:
        decimate_part_smart(m)
        if separate_prefixes and any(m.name.startswith(pref) for pref in separate_prefixes):
            extra_objs.append(m)
        else:
            grp = find_limb_ancestor(m)
            buckets[grp].append(m)

    def join_bucket(objs, out_name):
        if not objs:
            return None
        for m in objs:
            mw = m.matrix_world.copy()
            m.parent = None
            m.matrix_world = Matrix.Identity(4)
            m.data.transform(mw)
            m.data.update()
        bpy.ops.object.select_all(action="DESELECT")
        for m in objs:
            m.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        merged = bpy.context.active_object
        merged.name = out_name
        for poly in merged.data.polygons:
            poly.use_smooth = True
        return merged

    limb_meshes = {}
    for grp, objs in buckets.items():
        merged = join_bucket(objs, f"Mesh_{grp}")
        if merged is not None:
            limb_meshes[grp] = merged

    extra_mesh = join_bucket(extra_objs, f"Prop_{cid}_Special")

    for o in list(bpy.data.objects):
        if o.type == "EMPTY":
            bpy.data.objects.remove(o, do_unlink=True)

    return pivots, limb_meshes, extra_mesh


def build_rigid_limb_armature(cid, pivots, extra_sockets):
    """Creates a clean +Z-aligned Armature whose bone names match Rig_* + Foot_L/R + Socket_*."""
    arm_data = bpy.data.armatures.new(f"Armature_{cid}")
    arm_obj = bpy.data.objects.new(f"Armature_{cid}", arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones

    def add_b(name, head, tail, parent=None):
        b = eb.new(name)
        b.head = head
        b.tail = tail
        b.roll = 0.0
        if parent is not None:
            b.parent = eb[parent]
        b.use_connect = False
        b.use_deform = True
        return b

    add_b("Root", Vector((0, 0, 0)), Vector((0, 0, 0.16)), None)
    add_b("Rig_Torso", pivots["Rig_Torso"], pivots["Rig_Torso"] + Vector((0, 0, 0.18)), "Root")
    add_b("Rig_Head", pivots["Rig_Head"], pivots["Rig_Head"] + Vector((0, 0, 0.18)), "Rig_Torso")
    add_b("Rig_ArmL", pivots["Rig_ArmL"], pivots["Rig_ArmL"] + Vector((0, 0, 0.14)), "Rig_Torso")
    add_b("Rig_ArmR", pivots["Rig_ArmR"], pivots["Rig_ArmR"] + Vector((0, 0, 0.14)), "Rig_Torso")
    add_b("Rig_LegL", pivots["Rig_LegL"], pivots["Rig_LegL"] + Vector((0, 0, 0.14)), "Root")
    add_b("Rig_LegR", pivots["Rig_LegR"], pivots["Rig_LegR"] + Vector((0, 0, 0.14)), "Root")

    # Exact sole-level contact anchors at z = 0
    fl = Vector((pivots["Rig_LegL"].x, pivots["Rig_LegL"].y, 0.0))
    fr = Vector((pivots["Rig_LegR"].x, pivots["Rig_LegR"].y, 0.0))
    add_b("Foot_L", fl, fl + Vector((0, -0.08, 0)), "Rig_LegL")
    add_b("Foot_R", fr, fr + Vector((0, -0.08, 0)), "Rig_LegR")

    for sname, sparent, shead, stail in extra_sockets:
        add_b(sname, shead, stail, sparent)

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def bind_rigid(mesh_obj, arm_obj, bone_name):
    vg = mesh_obj.vertex_groups.new(name=bone_name)
    vg.add(list(range(len(mesh_obj.data.vertices))), 1.0, "REPLACE")
    mod = mesh_obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj
    mesh_obj.parent = arm_obj


def reset_pose(pb):
    q_id = Quaternion((1, 0, 0, 0))
    for pbone in pb:
        pbone.rotation_mode = "QUATERNION"
        pbone.location = Vector((0, 0, 0))
        pbone.rotation_quaternion = q_id.copy()
        pbone.scale = Vector((1, 1, 1))


def author_standard_four_npc_clips(arm_obj, hidden_socket_names=(), hold_lantern_right=False):
    """
    Authors crisp 24fps seamless Idle, Walk, Talk, Wave actions on the 6-limb rigid Armature!
    Note right-hand rule on +Z-aligned bones (front = -Y, left = +X):
      - Arm X < 0 swings arm FORWARD (-Y) & UP (+Z)!
      - ArmL Y < 0 lifts ArmL OUTWARD (+X); ArmR Y > 0 lifts ArmR OUTWARD (-X).
      - Head X > 0 nods chin DOWN; Head X < 0 lifts chin UP; Head Z > 0 turns LEFT.
      - Leg X < 0 swings leg FORWARD (-Y); Leg X > 0 swings leg BACKWARD (+Y).
    """
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm_obj.pose.bones
    q_id = Quaternion((1, 0, 0, 0))
    h_sc = Vector((0.0005, 0.0005, 0.0005))
    h_loc = Vector((0, 0.25, -0.05))
    r_arm_base_x = math.radians(-22) if hold_lantern_right else 0.0

    def hide_props(f_list):
        for sn in hidden_socket_names:
            for f in f_list:
                set_bone_key(pb[sn], f, loc=h_loc, rot_q=q_id, scale=h_sc)

    def lock_feet(f_list):
        for bn in ("Root", "Rig_LegL", "Rig_LegR", "Foot_L", "Foot_R"):
            for f in f_list:
                set_bone_key(pb[bn], f, loc=Vector((0, 0, 0)), rot_q=q_id, scale=Vector((1, 1, 1)))

    def counter_lantern(f, arm_rx_rad, sway_deg=0.0):
        if hold_lantern_right and "Socket_Lantern_R" in pb:
            set_bone_key(pb["Socket_Lantern_R"], f, rot_euler=(-arm_rx_rad + math.radians(sway_deg), 0, 0))

    # 1. Idle (Frames 1..49 = 2.0s gentle breathing + warm gaze)
    act = bpy.data.actions.new("Idle")
    arm_obj.animation_data_create()
    arm_obj.animation_data.action = act
    reset_pose(pb)
    lock_feet((1, 25, 49))
    hide_props((1, 49))
    for f, br, hy in ((1, 0.0, 0.0), (13, 1.0, 6.0), (25, 0.0, 0.0), (37, -0.5, -6.0), (49, 0.0, 0.0)):
        rx = r_arm_base_x + math.radians(br * 2.5)
        set_bone_key(pb["Rig_Torso"], f, rot_euler=(math.radians(br * 1.8), 0, 0))
        set_bone_key(pb["Rig_Head"], f, rot_euler=(math.radians(br * 1.5), 0, math.radians(hy)))
        set_bone_key(pb["Rig_ArmL"], f, rot_euler=(math.radians(-br * 2.5), math.radians(-3.0), 0))
        set_bone_key(pb["Rig_ArmR"], f, rot_euler=(rx, math.radians(3.0), 0))
        counter_lantern(f, rx, br * 2.0)

    # 2. Walk (Frames 1..25 = 1.0s balanced stroll)
    act = bpy.data.actions.new("Walk")
    arm_obj.animation_data.action = act
    reset_pose(pb)
    hide_props((1, 25))
    for f, ph in ((1, 0.0), (7, 1.0), (13, 0.0), (19, -1.0), (25, 0.0)):
        leg_a = math.radians(17.0 * ph)
        arm_a = math.radians(15.0 * ph)
        bob = abs(ph) * 0.012
        rx = r_arm_base_x - arm_a * (0.35 if hold_lantern_right else 1.0)
        set_bone_key(pb["Root"], f, loc=Vector((0, 0, bob)), rot_q=q_id)
        set_bone_key(pb["Rig_LegL"], f, rot_euler=(-leg_a, 0, 0))
        set_bone_key(pb["Rig_LegR"], f, rot_euler=(leg_a, 0, 0))
        set_bone_key(pb["Rig_Torso"], f, rot_euler=(math.radians(3.0), 0, math.radians(-3.5 * ph)))
        set_bone_key(pb["Rig_Head"], f, rot_euler=(math.radians(-1.5), 0, math.radians(3.0 * ph)))
        set_bone_key(pb["Rig_ArmL"], f, rot_euler=(arm_a, math.radians(-4.0), 0))
        set_bone_key(pb["Rig_ArmR"], f, rot_euler=(rx, math.radians(4.0), 0))
        counter_lantern(f, rx, -ph * 5.0)

    # 3. Talk (Frames 1..37 = 1.5s friendly conversational gesture & nod)
    act = bpy.data.actions.new("Talk")
    arm_obj.animation_data.action = act
    reset_pose(pb)
    lock_feet((1, 19, 37))
    hide_props((1, 37))
    for f, p in ((1, 0.0), (10, 1.0), (19, 0.3), (28, -0.6), (37, 0.0)):
        set_bone_key(pb["Rig_Torso"], f, rot_euler=(math.radians(2.5 + p * 2.0), 0, math.radians(p * 3.0)))
        set_bone_key(pb["Rig_Head"], f, rot_euler=(math.radians(p * 7.0), 0, math.radians(p * 5.0)))
        set_bone_key(pb["Rig_ArmL"], f, rot_euler=(math.radians(-28.0 - p * 18.0), math.radians(-10.0), 0))
        if hold_lantern_right:
            rx = math.radians(-26.0 - p * 4.0)
            set_bone_key(pb["Rig_ArmR"], f, rot_euler=(rx, math.radians(6.0), 0))
            counter_lantern(f, rx, p * 3.0)
        else:
            set_bone_key(pb["Rig_ArmR"], f, rot_euler=(math.radians(-34.0 + p * 16.0), math.radians(10.0), 0))

    # 4. Wave (Frames 1..37 = 1.5s warm welcoming wave; HaiBo waves with LEFT hand so lantern stays rock-steady!)
    act = bpy.data.actions.new("Wave")
    arm_obj.animation_data.action = act
    reset_pose(pb)
    lock_feet((1, 19, 37))
    hide_props((1, 37))
    wave_bone = "Rig_ArmL" if hold_lantern_right else "Rig_ArmR"
    other_bone = "Rig_ArmR" if hold_lantern_right else "Rig_ArmL"
    sgn_w = -1.0 if wave_bone == "Rig_ArmL" else 1.0
    for f, sw in ((1, 0.0), (9, 1.0), (15, -0.7), (22, 1.0), (29, -0.5), (37, 0.0)):
        raise_x = math.radians(-108.0 if f not in (1, 37) else -88.0)
        out_y = math.radians(sgn_w * (24.0 + sw * 14.0))
        set_bone_key(pb["Rig_Torso"], f, rot_euler=(math.radians(-2.0), 0, math.radians(-sgn_w * 4.0)))
        set_bone_key(pb["Rig_Head"], f, rot_euler=(math.radians(-4.0), math.radians(-sgn_w * 5.0), 0))
        set_bone_key(pb[wave_bone], f, rot_euler=(raise_x, out_y, 0))
        other_rx = r_arm_base_x if other_bone == "Rig_ArmR" else math.radians(-4.0)
        set_bone_key(pb[other_bone], f, rot_euler=(other_rx, math.radians(-sgn_w * 4.0), 0))
        if hold_lantern_right:
            counter_lantern(f, other_rx, sw * 2.5)

    bpy.ops.object.mode_set(mode="OBJECT")


def setup_studio_lighting_and_cam(scene):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 460
    scene.render.resolution_y = 460

    world = bpy.data.worlds.new("QAWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.86, 0.84, 0.78, 1.0)
    bg.inputs["Strength"].default_value = 0.78

    key_data = bpy.data.lights.new("KeySun", type="SUN")
    key_data.energy = 2.4
    key_data.color = (1.0, 0.94, 0.84)
    key_obj = bpy.data.objects.new("KeySun", key_data)
    key_obj.rotation_euler = Euler((math.radians(48), math.radians(15), math.radians(32)), "XYZ")
    bpy.context.collection.objects.link(key_obj)

    fill_data = bpy.data.lights.new("FillArea", type="AREA")
    fill_data.energy = 24.0
    fill_data.color = (0.76, 0.92, 0.94)
    fill_data.size = 3.0
    fill_obj = bpy.data.objects.new("FillArea", fill_data)
    fill_obj.location = Vector((-2.2, -1.8, 1.6))
    fill_obj.rotation_euler = Euler((math.radians(65), 0, math.radians(-50)), "XYZ")
    bpy.context.collection.objects.link(fill_obj)

    bpy.ops.mesh.primitive_plane_add(size=8.0, location=(0, 0, 0))
    ground = bpy.context.active_object
    ground.data.materials.append(make_mat("studio_floor", (0.78, 0.76, 0.70, 1.0), roughness=0.92))

    cam_data = bpy.data.cameras.new("QACam")
    cam_data.lens = 52
    cam_obj = bpy.data.objects.new("QACam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return cam_obj


def render_audit_board(cid, arm_obj, panels, board_name, cols=3, rows=2):
    scene = bpy.context.scene
    cam_obj = setup_studio_lighting_and_cam(scene)
    panel_paths = []
    for pname, act_name, frame, cam_loc, cam_tgt in panels:
        if arm_obj is not None and act_name is not None:
            arm_obj.animation_data.action = bpy.data.actions[act_name]
            scene.frame_set(frame)
            bpy.context.view_layer.update()
        cam_obj.location = Vector(cam_loc)
        cam_obj.rotation_euler = (Vector(cam_tgt) - Vector(cam_loc)).to_track_quat("-Z", "Y").to_euler()
        pfile = os.path.join(OUT_STAGE, f"{cid}_{pname}.png")
        scene.render.filepath = pfile
        bpy.ops.render.render(write_still=True)
        panel_paths.append(pfile)

    pw, ph = 460, 460
    bw, bh = pw * cols, ph * rows
    board_img = bpy.data.images.new("AuditBoard", width=bw, height=bh, alpha=False)
    board_px = [0.0] * (bw * bh * 4)
    for idx, pfile in enumerate(panel_paths):
        im = bpy.data.images.load(pfile)
        px = list(im.pixels)
        col = idx % cols
        row = (rows - 1) - (idx // cols)
        for y in range(ph):
            src_off = y * pw * 4
            dst_off = ((row * ph + y) * bw + col * pw) * 4
            board_px[dst_off : dst_off + pw * 4] = px[src_off : src_off + pw * 4]
        bpy.data.images.remove(im)
        try:
            os.remove(pfile)
        except OSError:
            pass
    out_board = os.path.join(OUT_STAGE, board_name)
    board_img.pixels[:] = board_px
    board_img.filepath_raw = out_board
    board_img.file_format = "PNG"
    board_img.save()
    return out_board


def push_nla_and_export(cid, arm_obj, export_objs, expected_actions, panels, board_name, prop_objs=()):
    arm_obj.animation_data.action = None
    for tr in list(arm_obj.animation_data.nla_tracks):
        arm_obj.animation_data.nla_tracks.remove(tr)

    all_actions = [a for a in bpy.data.actions if a.name in expected_actions]
    for act in all_actions:
        tr = arm_obj.animation_data.nla_tracks.new()
        tr.name = act.name
        f_start = int(round(act.frame_range[0]))
        strip = tr.strips.new(act.name, f_start, act)
        strip.name = act.name
        tr.mute = True

    out_blend = os.path.join(OUT_BLEND_DIR, f"{cid}_v31.blend")
    out_glb = os.path.join(OUT_STAGE, f"{cid}_v31.glb")
    out_meta = os.path.join(OUT_STAGE, f"{cid}_v31_meta.json")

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
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_nla_strips=True,
        export_skins=True,
        export_def_bones=False,
        export_materials="EXPORT",
    )

    out_board = render_audit_board(cid, arm_obj, panels, board_name, cols=3, rows=2)
    body_tris = sum(tri_count(o) for o in export_objs if o.type == "MESH" and o not in prop_objs)
    prop_tris = {p.name: tri_count(p) for p in prop_objs}
    meta = {
        "assetId": cid,
        "revision": "v3.1-lod1-r02",
        "glbPath": out_glb,
        "glbBytes": os.path.getsize(out_glb),
        "triangles": {"body": body_tris, "props": prop_tris, "total": body_tris + sum(prop_tris.values())},
        "nonManifold": {p.name: count_non_manifold(p) for p in prop_objs},
        "bones": [b.name for b in arm_obj.data.bones],
        "actions": [a.name for a in all_actions],
        "auditBoard": out_board,
    }
    with open(out_meta, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    return meta


# =============================================================================
# 1. AH LIAN (`npc_market`) — Wicker Fish Basket & Brass Scale + `Weigh_Catch`
# =============================================================================
def build_npc_market():
    pivots, limb_meshes, _ = decimate_and_group_modular_character("npc_market")
    basket_anchor = Vector((0.0, -0.325, 0.565))
    arm_obj = build_rigid_limb_armature(
        "npc_market",
        pivots,
        [("Socket_Basket_L", "Rig_Torso", basket_anchor, basket_anchor + Vector((0, 0, 0.12)))],
    )
    for grp, m in limb_meshes.items():
        bind_rigid(m, arm_obj, grp)

    # Hand-crafted honey-wicker oval fish basket + sea kelp + 2 fresh fish + brass balance scale (`non_mani = 0`)
    pm = bpy.data.meshes.new("Prop_WeighBasket")
    prop_obj = bpy.data.objects.new("Prop_WeighBasket", pm)
    bpy.context.collection.objects.link(prop_obj)
    mat_wicker = make_mat("basket_wicker", (0.74, 0.52, 0.24, 1.0), roughness=0.84)
    mat_rim = make_mat("basket_rim", (0.56, 0.36, 0.14, 1.0), roughness=0.82)
    mat_kelp = make_mat("basket_kelp", (0.20, 0.50, 0.30, 1.0), roughness=0.78)
    mat_fish_a = make_mat("fish_coral_bream", (0.86, 0.34, 0.28, 1.0), roughness=0.52)
    mat_fish_b = make_mat("fish_silver_blue", (0.32, 0.58, 0.72, 1.0), roughness=0.48)
    mat_brass = make_mat("scale_brass", (0.76, 0.56, 0.18, 1.0), roughness=0.34, metallic=0.60)
    for m in (mat_wicker, mat_rim, mat_kelp, mat_fish_a, mat_fish_b, mat_brass):
        prop_obj.data.materials.append(m)

    bm = bmesh.new()
    # Oval woven basket body + thick braided rim
    add_cyl(bm, Vector((0, 0, -0.02)), 0.088, 0.112, 0.092, segs=14, mat_idx=0)
    add_cyl(bm, Vector((0, 0, 0.032)), 0.114, 0.118, 0.018, segs=14, mat_idx=1)
    # Sea kelp bed inside rim
    add_cyl(bm, Vector((0, 0, 0.042)), 0.098, 0.098, 0.008, segs=12, mat_idx=2)
    # Two plump stylized fresh fish nestled on kelp (readable even from 52°!)
    add_sphere(bm, Vector((-0.022, -0.015, 0.064)), 0.052, 0.024, 0.022, u_seg=10, v_seg=6, mat_idx=3)
    add_box(bm, Vector((0.036, -0.015, 0.066)), (0.024, 0.010, 0.028), mat_idx=3, rot_euler=Euler((0, 0, math.radians(12)), "XYZ"))
    add_sphere(bm, Vector((0.018, 0.024, 0.062)), 0.048, 0.022, 0.020, u_seg=10, v_seg=6, mat_idx=4)
    add_box(bm, Vector((-0.036, 0.024, 0.064)), (0.022, 0.010, 0.026), mat_idx=4, rot_euler=Euler((0, 0, math.radians(-10)), "XYZ"))
    # Arched wicker handle + brass weighing scale beam & hook floating cleanly above
    add_cyl(bm, Vector((-0.112, 0, 0.075)), 0.009, 0.009, 0.095, segs=8, mat_idx=1)
    add_cyl(bm, Vector((0.112, 0, 0.075)), 0.009, 0.009, 0.095, segs=8, mat_idx=1)
    add_box(bm, Vector((0, 0, 0.125)), (0.232, 0.016, 0.014), mat_idx=1)
    # Brass hand-scale rod & weight perched cleanly at right handle side (-X)
    add_cyl(bm, Vector((-0.075, -0.01, 0.165)), 0.008, 0.008, 0.085, segs=8, mat_idx=5)
    add_cyl(bm, Vector((-0.075, -0.01, 0.205)), 0.018, 0.018, 0.010, segs=10, mat_idx=5, rot_euler=Euler((math.pi * 0.5, 0, 0), "XYZ"))
    add_box(bm, Vector((-0.095, -0.01, 0.185)), (0.078, 0.008, 0.008), mat_idx=5)
    add_sphere(bm, Vector((-0.130, -0.01, 0.158)), 0.015, 0.015, 0.019, u_seg=8, v_seg=5, mat_idx=5)

    bmesh.ops.transform(bm, matrix=Matrix.Translation(basket_anchor), verts=bm.verts)
    bm.normal_update()
    bm.to_mesh(pm)
    bm.free()
    for poly in pm.polygons:
        poly.use_smooth = True
    bind_rigid(prop_obj, arm_obj, "Socket_Basket_L")

    author_standard_four_npc_clips(arm_obj, hidden_socket_names=("Socket_Basket_L",), hold_lantern_right=False)

    # Author `Weigh_Catch` (Frames 1..73 = 3.0s basket weigh & warm smile!)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm_obj.pose.bones
    q_id = Quaternion((1, 0, 0, 0))
    act = bpy.data.actions.new("Weigh_Catch")
    arm_obj.animation_data.action = act
    reset_pose(pb)
    for bn in ("Root", "Rig_LegL", "Rig_LegR", "Foot_L", "Foot_R"):
        for f in (1, 37, 73):
            set_bone_key(pb[bn], f, loc=Vector((0, 0, 0)), rot_q=q_id, scale=Vector((1, 1, 1)))

    # Left arm cradles basket front-left; right arm lifts & gently weighs the brass scale twice, then smiles up!
    steps = [
        (1,  2.5,  14.0,  -4.0, -54.0, -68.0, Vector((0, 0, 0.000))),
        (14, 3.5,  16.0,  -2.0, -58.0, -78.0, Vector((0, 0, 0.024))),
        (26, 2.5,  14.0,   0.0, -52.0, -64.0, Vector((0, 0, -0.008))),
        (38, 3.5,  15.0,  -3.0, -57.0, -76.0, Vector((0, 0, 0.020))),
        (52, 1.0,  -4.0,   4.0, -55.0, -72.0, Vector((0, -0.012, 0.012))),
        (62, 1.5,   5.0,   0.0, -55.0, -70.0, Vector((0, -0.006, 0.006))),
        (73, 2.5,  14.0,  -4.0, -54.0, -68.0, Vector((0, 0, 0.000))),
    ]
    for f, spX, hdX, hdZ, armLX, armRX, bLoc in steps:
        set_bone_key(pb["Rig_Torso"], f, rot_euler=(math.radians(spX), 0, 0))
        set_bone_key(pb["Rig_Head"], f, rot_euler=(math.radians(hdX), 0, math.radians(hdZ)))
        # Angle both raised arms slightly INWARD around Z so left hand holds basket rim & right hand lifts brass scale!
        set_bone_key(pb["Rig_ArmL"], f, rot_euler=(math.radians(armLX), math.radians(-4.0), math.radians(-22.0)))
        set_bone_key(pb["Rig_ArmR"], f, rot_euler=(math.radians(armRX), math.radians(4.0), math.radians(24.0)))
        set_bone_key(pb["Socket_Basket_L"], f, loc=bLoc, rot_q=q_id, scale=Vector((1, 1, 1)))
    bpy.ops.object.mode_set(mode="OBJECT")

    panels = [
        ("p1_front_idle",   "Idle",        1,  (0.0, -2.55, 0.72),  (0.0, 0.0, 0.64)),
        ("p2_wave_clean",   "Wave",        15, (0.0, -2.55, 0.72),  (0.0, 0.0, 0.64)),
        ("p3_back_idle",    "Idle",        1,  (0.0,  2.55, 0.72),  (0.0, 0.0, 0.64)),
        ("p4_weigh_34",     "Weigh_Catch", 14, (-0.75, -1.78, 0.86),(0.0, -0.15, 0.64)),
        ("p5_weigh_52deg",  "Weigh_Catch", 52, (0.0, -1.85, 2.38),  (0.0, -0.06, 0.60)),
        ("p6_weigh_side",   "Weigh_Catch", 14, (1.68, -0.58, 0.76), (0.0, -0.18, 0.64)),
    ]
    return push_nla_and_export(
        "npc_market", arm_obj, [arm_obj, *limb_meshes.values(), prop_obj],
        ("Idle", "Walk", "Talk", "Wave", "Weigh_Catch"),
        panels, "AHLIAN_V31_AUDIT_BOARD.png", prop_objs=(prop_obj,),
    )


# =============================================================================
# 2. OLD ZHOU (`npc_artisan`) — Hand-Carved Maple Rod & Brass Reel + `Inspect_Rod`
# =============================================================================
def build_npc_artisan():
    pivots, limb_meshes, _ = decimate_and_group_modular_character("npc_artisan")
    rod_anchor = Vector((0.0, -0.355, 0.675))
    arm_obj = build_rigid_limb_armature(
        "npc_artisan",
        pivots,
        [("Socket_Rod_R", "Rig_Torso", rod_anchor, rod_anchor + Vector((0.20, 0, 0.08)))],
    )
    for grp, m in limb_meshes.items():
        bind_rigid(m, arm_obj, grp)

    # Hand-crafted maple fishing rod with cork grip, brass spinning reel & 4 brass guides (`non_mani = 0`)
    rm = bpy.data.meshes.new("Prop_CraftRod")
    prop_obj = bpy.data.objects.new("Prop_CraftRod", rm)
    bpy.context.collection.objects.link(prop_obj)
    mat_maple = make_mat("rod_maple_wood", (0.72, 0.38, 0.16, 1.0), roughness=0.68)
    mat_cork = make_mat("rod_cork_grip", (0.82, 0.64, 0.40, 1.0), roughness=0.86)
    mat_brass = make_mat("rod_brass_reel", (0.78, 0.58, 0.18, 1.0), roughness=0.32, metallic=0.65)
    mat_wrap = make_mat("rod_teal_wrap", (0.16, 0.48, 0.50, 1.0), roughness=0.74)
    for m in (mat_maple, mat_cork, mat_brass, mat_wrap):
        prop_obj.data.materials.append(m)

    bm = bmesh.new()
    # Rod laid horizontally-diagonally across front (butt at right hand -X, tapered tip extending +X & +Z!)
    rot_x = Euler((0, math.radians(78), 0), "XYZ")
    add_cyl(bm, Vector((-0.18, 0, -0.04)), 0.015, 0.014, 0.16, segs=10, mat_idx=1, rot_euler=rot_x)  # cork handle
    add_cyl(bm, Vector((-0.26, 0, -0.056)), 0.017, 0.016, 0.022, segs=10, mat_idx=2, rot_euler=rot_x)  # brass butt cap
    add_cyl(bm, Vector((0.08, 0, 0.015)), 0.012, 0.008, 0.38, segs=10, mat_idx=0, rot_euler=rot_x)  # maple mid blank
    add_cyl(bm, Vector((0.36, 0, 0.075)), 0.008, 0.004, 0.26, segs=8, mat_idx=0, rot_euler=Euler((0, math.radians(72), 0), "XYZ"))  # tip
    # Brass spinning reel slung cleanly beneath cork grip
    add_cyl(bm, Vector((-0.12, -0.01, -0.075)), 0.026, 0.026, 0.024, segs=12, mat_idx=2, rot_euler=Euler((math.pi * 0.5, 0, 0), "XYZ"))
    add_box(bm, Vector((-0.12, -0.01, -0.048)), (0.016, 0.012, 0.036), mat_idx=2)
    # 4 decorative teal thread wraps & brass line guides along blank
    for gx, gz in ((-0.02, -0.006), (0.12, 0.024), (0.26, 0.054), (0.40, 0.088)):
        add_cyl(bm, Vector((gx, 0, gz)), 0.013, 0.013, 0.014, segs=8, mat_idx=3, rot_euler=rot_x)
        add_cyl(bm, Vector((gx, 0, gz - 0.016)), 0.011, 0.011, 0.006, segs=8, mat_idx=2, rot_euler=Euler((0, math.pi * 0.5, 0), "XYZ"))

    bmesh.ops.transform(bm, matrix=Matrix.Translation(rod_anchor), verts=bm.verts)
    bm.normal_update()
    bm.to_mesh(rm)
    bm.free()
    for poly in rm.polygons:
        poly.use_smooth = True
    bind_rigid(prop_obj, arm_obj, "Socket_Rod_R")

    author_standard_four_npc_clips(arm_obj, hidden_socket_names=("Socket_Rod_R",), hold_lantern_right=False)

    # Author `Inspect_Rod` (Frames 1..73 = 3.0s artisan inspection along maple rod guides!)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm_obj.pose.bones
    q_id = Quaternion((1, 0, 0, 0))
    act = bpy.data.actions.new("Inspect_Rod")
    arm_obj.animation_data.action = act
    reset_pose(pb)
    for bn in ("Root", "Rig_LegL", "Rig_LegR", "Foot_L", "Foot_R"):
        for f in (1, 37, 73):
            set_bone_key(pb[bn], f, loc=Vector((0, 0, 0)), rot_q=q_id, scale=Vector((1, 1, 1)))

    steps = [
        (1,  2.0,  10.0,  -8.0, -64.0, -68.0, Vector((0, 0, 0.00)),   (0, 0, 0)),
        (16, 3.0,   8.0,  10.0, -72.0, -70.0, Vector((0, 0, 0.015)), (0, math.radians(-5), 0)),
        (32, 2.0,   6.0,  16.0, -78.0, -66.0, Vector((0, -0.01, 0.025)), (0, math.radians(-8), 0)),
        (48, 2.5,  12.0,  -4.0, -66.0, -72.0, Vector((0, 0, 0.010)), (0, math.radians(3), 0)),
        (60, 1.0,  -3.0,   0.0, -64.0, -68.0, Vector((0, 0, 0.005)), (0, 0, 0)),
        (73, 2.0,  10.0,  -8.0, -64.0, -68.0, Vector((0, 0, 0.00)),   (0, 0, 0)),
    ]
    for f, spX, hdX, hdZ, armLX, armRX, rLoc, rRot in steps:
        set_bone_key(pb["Rig_Torso"], f, rot_euler=(math.radians(spX), 0, 0))
        set_bone_key(pb["Rig_Head"], f, rot_euler=(math.radians(hdX), 0, math.radians(hdZ)))
        set_bone_key(pb["Rig_ArmL"], f, rot_euler=(math.radians(armLX), math.radians(-4.0), math.radians(-18.0)))
        set_bone_key(pb["Rig_ArmR"], f, rot_euler=(math.radians(armRX), math.radians(4.0), math.radians(20.0)))
        set_bone_key(pb["Socket_Rod_R"], f, loc=rLoc, rot_euler=rRot, scale=Vector((1, 1, 1)))
    bpy.ops.object.mode_set(mode="OBJECT")

    panels = [
        ("p1_front_idle",    "Idle",        1,  (0.0, -2.55, 0.74),  (0.0, 0.0, 0.66)),
        ("p2_wave_clean",    "Wave",        15, (0.0, -2.55, 0.74),  (0.0, 0.0, 0.66)),
        ("p3_back_idle",     "Idle",        1,  (0.0,  2.55, 0.74),  (0.0, 0.0, 0.66)),
        ("p4_inspect_34",    "Inspect_Rod", 24, (-0.82, -1.85, 0.90),(0.05, -0.15, 0.68)),
        ("p5_inspect_52deg", "Inspect_Rod", 32, (0.0, -1.90, 2.42),  (0.05, -0.08, 0.64)),
        ("p6_inspect_side",  "Inspect_Rod", 24, (1.72, -0.60, 0.80), (0.0, -0.18, 0.68)),
    ]
    return push_nla_and_export(
        "npc_artisan", arm_obj, [arm_obj, *limb_meshes.values(), prop_obj],
        ("Idle", "Walk", "Talk", "Wave", "Inspect_Rod"),
        panels, "LAOZHOU_V31_AUDIT_BOARD.png", prop_objs=(prop_obj,),
    )


# =============================================================================
# 3. UNCLE HAI (`npc_lighthouse`) — Glowing Brass Storm Lantern + `Lift_Lantern`
# =============================================================================
def build_npc_lighthouse():
    # Keep all 7 glowing brass/glass storm lantern meshes on `Socket_Lantern_R` so lantern hangs vertically by gravity!
    pivots, limb_meshes, lantern_mesh = decimate_and_group_modular_character("npc_lighthouse", separate_prefixes=("Lantern_",))
    lantern_anchor = Vector((-0.345, -0.075, 0.555))
    arm_obj = build_rigid_limb_armature(
        "npc_lighthouse",
        pivots,
        [("Socket_Lantern_R", "Rig_ArmR", lantern_anchor, lantern_anchor + Vector((0, 0, 0.14)))],
    )
    for grp, m in limb_meshes.items():
        bind_rigid(m, arm_obj, grp)
    if lantern_mesh is not None:
        lantern_mesh.name = "Prop_StormLantern"
        bind_rigid(lantern_mesh, arm_obj, "Socket_Lantern_R")

    author_standard_four_npc_clips(arm_obj, hidden_socket_names=(), hold_lantern_right=True)

    # Author `Lift_Lantern` (Frames 1..77 = 3.2s beacon-keeper lantern lift with gravity-vertical counter-pendulum!)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm_obj.pose.bones
    q_id = Quaternion((1, 0, 0, 0))
    act = bpy.data.actions.new("Lift_Lantern")
    arm_obj.animation_data.action = act
    reset_pose(pb)
    for bn in ("Root", "Rig_LegL", "Rig_LegR", "Foot_L", "Foot_R"):
        for f in (1, 39, 77):
            set_bone_key(pb[bn], f, loc=Vector((0, 0, 0)), rot_q=q_id, scale=Vector((1, 1, 1)))

    steps = [
        (1,  -1.0,  0.0,   0.0,  -12.0,  -4.0, -32.0,  6.0,  0.0),
        (16, -2.5, -5.0,  14.0,  -56.0, -14.0, -64.0, 12.0, -5.0),
        (36, -2.5, -4.0, -14.0,  -48.0, -10.0, -68.0, 12.0,  4.0),
        (56, -2.0, -6.0,   4.0,  -22.0,  -6.0, -60.0, 10.0, -3.0),
        (68,  0.5,  5.0,   0.0,  -14.0,  -4.0, -40.0,  8.0,  2.0),
        (77, -1.0,  0.0,   0.0,  -12.0,  -4.0, -32.0,  6.0,  0.0),
    ]
    for f, spX, hdX, hdZ, armLX, armLY, armRX, armRY, sway in steps:
        set_bone_key(pb["Rig_Torso"], f, rot_euler=(math.radians(spX), 0, math.radians(hdZ * 0.25)))
        set_bone_key(pb["Rig_Head"], f, rot_euler=(math.radians(hdX), 0, math.radians(hdZ)))
        set_bone_key(pb["Rig_ArmL"], f, rot_euler=(math.radians(armLX), math.radians(armLY), 0))
        set_bone_key(pb["Rig_ArmR"], f, rot_euler=(math.radians(armRX), math.radians(armRY), 0))
        # Counter-rotate lantern bail by -armRX so brass storm lantern hangs straight down by gravity!
        set_bone_key(pb["Socket_Lantern_R"], f, rot_euler=(math.radians(-armRX + sway), math.radians(-armRY * 0.6), 0))
    bpy.ops.object.mode_set(mode="OBJECT")

    panels = [
        ("p1_front_idle",    "Idle",         1,  (0.0, -2.65, 0.76),  (0.0, 0.0, 0.68)),
        ("p2_wave_clean",    "Wave",         15, (0.0, -2.65, 0.76),  (0.0, 0.0, 0.68)),
        ("p3_back_idle",     "Idle",         1,  (0.0,  2.65, 0.76),  (0.0, 0.0, 0.68)),
        ("p4_lantern_34",    "Lift_Lantern", 16, (-0.82, -1.90, 0.94),(0.0, -0.15, 0.72)),
        ("p5_lantern_52deg", "Lift_Lantern", 36, (0.0, -1.95, 2.48),  (0.0, -0.06, 0.66)),
        ("p6_lantern_side",  "Lift_Lantern", 16, (-1.72, -0.60, 0.86),(0.0, -0.18, 0.72)),
    ]
    exp_objs = [arm_obj, *limb_meshes.values()] + ([lantern_mesh] if lantern_mesh else [])
    return push_nla_and_export(
        "npc_lighthouse", arm_obj, exp_objs,
        ("Idle", "Walk", "Talk", "Wave", "Lift_Lantern"),
        panels, "HAIBO_V31_AUDIT_BOARD.png", prop_objs=([lantern_mesh] if lantern_mesh else ()),
    )


# =============================================================================
# 4. STRAWHAT PLAYER (`player`) — Reversible LOD1 (~72K -> ~7.8K, 6 Draw Calls) + Sockets
# =============================================================================
def build_player_lod1():
    pivots, limb_meshes, _ = decimate_and_group_modular_character("player")

    # Recreate exact clean `Rig_*` Empty hierarchy so `src/player.js` drives all 12 procedural actions identically!
    root = bpy.data.objects.new("Player_Protagonist_v31", None)
    bpy.context.collection.objects.link(root)

    empties = {}
    def add_empty(name, world_pos, parent_obj):
        e = bpy.data.objects.new(name, None)
        bpy.context.collection.objects.link(e)
        e.parent = parent_obj
        e.location = world_pos - parent_obj.matrix_world.translation
        bpy.context.view_layer.update()
        empties[name] = e
        return e

    e_torso = add_empty("Rig_Torso", pivots["Rig_Torso"], root)
    e_head = add_empty("Rig_Head", pivots["Rig_Head"], e_torso)
    e_armL = add_empty("Rig_ArmL", pivots["Rig_ArmL"], e_torso)
    e_armR = add_empty("Rig_ArmR", pivots["Rig_ArmR"], e_torso)
    e_legL = add_empty("Rig_LegL", pivots["Rig_LegL"], root)
    e_legR = add_empty("Rig_LegR", pivots["Rig_LegR"], root)

    # Required v3.1 Sockets & Foot Anchors (`Socket_Rod_R`, `Socket_Seat`, `Foot_L`, `Foot_R`)
    add_empty("Socket_Rod_R", Vector((-0.24, -0.05, 0.42)), e_armR)
    add_empty("Socket_Seat", Vector((0.0, 0.0, 0.38)), e_torso)
    add_empty("Foot_L", Vector((pivots["Rig_LegL"].x, pivots["Rig_LegL"].y, 0.0)), e_legL)
    add_empty("Foot_R", Vector((pivots["Rig_LegR"].x, pivots["Rig_LegR"].y, 0.0)), e_legR)

    # Re-parent each merged limb mesh to its exact Rig_* Empty in local coordinates
    for grp, m in limb_meshes.items():
        p_obj = empties[grp]
        inv_p = p_obj.matrix_world.inverted()
        m.data.transform(inv_p)
        m.data.update()
        m.parent = p_obj
        m.location = Vector((0, 0, 0))

    out_blend = os.path.join(OUT_BLEND_DIR, "player_v31.blend")
    out_glb = os.path.join(OUT_STAGE, "player_v31.glb")
    out_meta = os.path.join(OUT_STAGE, "player_v31_meta.json")
    bpy.ops.wm.save_as_mainfile(filepath=out_blend)

    bpy.ops.object.select_all(action="DESELECT")
    export_objs = [root, *empties.values(), *limb_meshes.values()]
    for o in export_objs:
        o.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_animations=False,
        export_materials="EXPORT",
    )

    panels = [
        ("p1_front",   None, 1, (0.0, -2.55, 0.72),  (0.0, 0.0, 0.62)),
        ("p2_side_r",  None, 1, (-2.30, -0.40, 0.72),(0.0, 0.0, 0.62)),
        ("p3_back",    None, 1, (0.0,  2.55, 0.72),  (0.0, 0.0, 0.62)),
        ("p4_34_front",None, 1, (-1.15, -1.95, 0.84),(0.0, 0.0, 0.62)),
        ("p5_52deg",   None, 1, (0.0, -1.85, 2.35),  (0.0, 0.0, 0.56)),
        ("p6_closeup", None, 1, (-0.42, -1.35, 0.96),(0.0, 0.0, 0.82)),
    ]
    out_board = render_audit_board("player", None, panels, "PLAYER_V31_LOD1_AUDIT_BOARD.png", cols=3, rows=2)

    total_tris = sum(tri_count(m) for m in limb_meshes.values())
    meta = {
        "assetId": "player",
        "revision": "v3.1-lod1-r02",
        "glbPath": out_glb,
        "glbBytes": os.path.getsize(out_glb),
        "triangles": {"body": total_tris, "props": {}, "total": total_tris},
        "drawCalls": len(limb_meshes),
        "sockets": ["Socket_Rod_R", "Socket_Seat", "Foot_L", "Foot_R"],
        "actions": [],
        "auditBoard": out_board,
    }
    with open(out_meta, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    return meta


# =============================================================================
# 5. COMPANION DOG (`dog`) — Clean LOD1 + `Socket_Collar` + 4 Paws + 5 Embedded Clips
# =============================================================================
def build_dog():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    bpy.ops.import_scene.gltf(filepath=os.path.join(CHAR_DIR, "dog.glb"))

    for o in list(bpy.data.objects):
        if o.name.startswith("Icosphere"):
            bpy.data.objects.remove(o, do_unlink=True)

    arm_obj = [o for o in bpy.data.objects if o.type == "ARMATURE"][0]
    body_obj = [o for o in bpy.data.objects if o.type == "MESH"][0]

    # Gentle UV-safe LOD1 decimate (11,500 -> ~4,800 tris, keeping vertex weights & face super smooth!)
    bpy.ops.object.select_all(action="DESELECT")
    body_obj.select_set(True)
    bpy.context.view_layer.objects.active = body_obj
    mod = body_obj.modifiers.new(name="LOD1_Dog", type="DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = 0.42
    mod.delimit = {"UV"}
    bpy.ops.object.modifier_apply(modifier=mod.name)
    for poly in body_obj.data.polygons:
        poly.use_smooth = True

    # Add `Socket_Collar` + 4 sole-level paw contact anchors (`Paw_FL / Paw_FR / Paw_BL / Paw_BR`)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_obj.data.edit_bones

    def add_b(name, head, tail, parent):
        b = eb.new(name)
        b.head = head
        b.tail = tail
        b.roll = 0.0
        b.parent = eb[parent]
        b.use_connect = False
        b.use_deform = True

    add_b("Socket_Collar", Vector((0.0, -0.070, 0.320)), Vector((0.0, -0.070, 0.400)), "Rig_Body")
    for pname, rname in (("Paw_FL", "Rig_PawFL"), ("Paw_FR", "Rig_PawFR"), ("Paw_BL", "Rig_PawBL"), ("Paw_BR", "Rig_PawBR")):
        p = eb[rname].head.copy()
        add_b(pname, Vector((p.x, p.y, 0.0)), Vector((p.x, p.y - 0.05, 0.0)), rname)
    bpy.ops.object.mode_set(mode="OBJECT")

    # Author all 5 real 24fps quadruped clips (`Idle`, `Walk`, `Run`, `Swim`, `Happy`)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm_obj.pose.bones
    q_id = Quaternion((1, 0, 0, 0))
    arm_obj.animation_data_create()

    def lock_paws(f_list):
        for bn in ("Rig_PawFL", "Rig_PawFR", "Rig_PawBL", "Rig_PawBR", "Paw_FL", "Paw_FR", "Paw_BL", "Paw_BR"):
            for f in f_list:
                set_bone_key(pb[bn], f, loc=Vector((0, 0, 0)), rot_q=q_id)

    # 1. Idle (Frames 1..49 = 2.0s gentle breathing + happy slow tail wag)
    act = bpy.data.actions.new("Idle")
    arm_obj.animation_data.action = act
    reset_pose(pb)
    lock_paws((1, 25, 49))
    for f, wag, br in ((1, 0.0, 0.0), (13, 18.0, 1.0), (25, 0.0, 0.0), (37, -18.0, -0.6), (49, 0.0, 0.0)):
        set_bone_key(pb["Rig_Body"], f, rot_euler=(math.radians(br * 1.5), 0, 0))
        set_bone_key(pb["Rig_Head"], f, rot_euler=(math.radians(-2.0 + br * 2.5), 0, math.radians(wag * 0.25)))
        set_bone_key(pb["Rig_Tail"], f, rot_euler=(0, math.radians(wag), math.radians(wag * 0.5)))

    # 2. Walk (Frames 1..25 = 1.0s smooth diagonal stroll)
    act = bpy.data.actions.new("Walk")
    arm_obj.animation_data.action = act
    reset_pose(pb)
    for f, ph in ((1, 0.0), (7, 1.0), (13, 0.0), (19, -1.0), (25, 0.0)):
        a = math.radians(18.0 * ph)
        set_bone_key(pb["Rig_Body"], f, loc=Vector((0, 0, abs(ph) * 0.010)), rot_euler=(math.radians(2.0 * ph), 0, 0))
        set_bone_key(pb["Rig_Head"], f, rot_euler=(math.radians(-2.0), 0, math.radians(-4.0 * ph)))
        set_bone_key(pb["Rig_PawFL"], f, rot_euler=(-a, 0, 0))
        set_bone_key(pb["Rig_PawBR"], f, rot_euler=(-a, 0, 0))
        set_bone_key(pb["Rig_PawFR"], f, rot_euler=(a, 0, 0))
        set_bone_key(pb["Rig_PawBL"], f, rot_euler=(a, 0, 0))
        set_bone_key(pb["Rig_Tail"], f, rot_euler=(0, math.radians(22.0 * ph), 0))

    # 3. Run (Frames 1..17 = 0.67s cheerful bouncy trot!)
    act = bpy.data.actions.new("Run")
    arm_obj.animation_data.action = act
    reset_pose(pb)
    for f, ph in ((1, 0.0), (5, 1.0), (9, 0.0), (13, -1.0), (17, 0.0)):
        a = math.radians(28.0 * ph)
        set_bone_key(pb["Rig_Body"], f, loc=Vector((0, 0, abs(ph) * 0.018)), rot_euler=(math.radians(5.0 * ph), 0, 0))
        set_bone_key(pb["Rig_Head"], f, rot_euler=(math.radians(-5.0 - 2.0 * ph), 0, 0))
        set_bone_key(pb["Rig_PawFL"], f, rot_euler=(-a, 0, 0))
        set_bone_key(pb["Rig_PawBR"], f, rot_euler=(-a, 0, 0))
        set_bone_key(pb["Rig_PawFR"], f, rot_euler=(a, 0, 0))
        set_bone_key(pb["Rig_PawBL"], f, rot_euler=(a, 0, 0))
        set_bone_key(pb["Rig_Tail"], f, rot_euler=(0, math.radians(32.0 * ph), 0))

    # 4. Swim (Frames 1..25 = 1.0s energetic dog-paddle stroke!)
    act = bpy.data.actions.new("Swim")
    arm_obj.animation_data.action = act
    reset_pose(pb)
    for f, ph in ((1, 0.0), (7, 1.0), (13, 0.0), (19, -1.0), (25, 0.0)):
        a = math.radians(34.0 * ph)
        set_bone_key(pb["Rig_Body"], f, rot_euler=(math.radians(-6.0), math.radians(3.0 * ph), 0))
        set_bone_key(pb["Rig_Head"], f, rot_euler=(math.radians(-12.0), 0, math.radians(5.0 * ph)))
        set_bone_key(pb["Rig_PawFL"], f, rot_euler=(math.radians(-22.0) - a, 0, 0))
        set_bone_key(pb["Rig_PawFR"], f, rot_euler=(math.radians(-22.0) + a, 0, 0))
        set_bone_key(pb["Rig_PawBL"], f, rot_euler=(math.radians(18.0) + a * 0.8, 0, 0))
        set_bone_key(pb["Rig_PawBR"], f, rot_euler=(math.radians(18.0) - a * 0.8, 0, 0))
        set_bone_key(pb["Rig_Tail"], f, rot_euler=(math.radians(-10.0), math.radians(24.0 * ph), 0))

    # 5. Happy (Frames 1..37 = 1.5s joyful tail wag + friendly head tilt!)
    act = bpy.data.actions.new("Happy")
    arm_obj.animation_data.action = act
    reset_pose(pb)
    lock_paws((1, 19, 37))
    for f, ph, tilt in ((1, 0.0, 0.0), (7, 1.0, 8.0), (13, -1.0, 10.0), (19, 1.0, -6.0), (25, -1.0, -8.0), (31, 0.8, 4.0), (37, 0.0, 0.0)):
        set_bone_key(pb["Rig_Body"], f, rot_euler=(math.radians(4.0 * abs(ph)), math.radians(3.0 * ph), 0))
        set_bone_key(pb["Rig_Head"], f, rot_euler=(math.radians(-9.0), math.radians(tilt), math.radians(6.0 * ph)))
        set_bone_key(pb["Rig_Tail"], f, rot_euler=(math.radians(-8.0), math.radians(42.0 * ph), math.radians(14.0 * ph)))
    bpy.ops.object.mode_set(mode="OBJECT")

    panels = [
        ("p1_front_idle", "Idle",  1,  (0.0, -1.45, 0.42),  (0.0, 0.0, 0.30)),
        ("p2_side_run",   "Run",   5,  (1.45, -0.25, 0.42), (0.0, 0.0, 0.30)),
        ("p3_back_idle",  "Idle",  13, (0.0,  1.45, 0.42),  (0.0, 0.0, 0.30)),
        ("p4_swim_34",    "Swim",  7,  (-0.95, -1.05, 0.52),(0.0, 0.0, 0.30)),
        ("p5_52deg",      "Happy", 13, (0.0, -1.15, 1.48),  (0.0, 0.0, 0.28)),
        ("p6_happy_34",   "Happy", 7,  (0.75, -1.15, 0.48), (0.0, 0.0, 0.32)),
    ]
    return push_nla_and_export(
        "dog", arm_obj, [arm_obj, body_obj],
        ("Idle", "Walk", "Run", "Swim", "Happy"),
        panels, "DOG_V31_AUDIT_BOARD.png", prop_objs=(),
    )


def main():
    results = [
        build_npc_market(),
        build_npc_artisan(),
        build_npc_lighthouse(),
        build_player_lod1(),
        build_dog(),
    ]
    print("===FIVE_LEGACY_ROSTER_V31_DONE===")
    print(json.dumps(results, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
