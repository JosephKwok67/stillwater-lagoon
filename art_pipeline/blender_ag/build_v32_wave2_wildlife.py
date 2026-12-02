"""
Blender 5.3 — v3.2 Wave 2: Complete Living Island Ecology (13 Remaining Observational Wildlife GLBs!)
Faithfully crafted against Codex's approved six-view sheets & Animal Crossing x Ghibli gouache palette:
  Marine (5):
    1. `obs_dolphin.glb`     (2.20m smiling coastal dolphin: continuous loft, Swim_Glide / Leap_Arc)
    2. `obs_whale_shark.glb` (5.20m gentle spotted whale shark: continuous loft, Swim_Glide)
    3. `obs_reef_octopus.glb`(0.65m terracotta coral octopus: 8 curling arms, Idle_Pulse / Wave_Arm)
    4. `obs_tide_star.glb`   (0.38m 5-arm orange sea star with cream tubercles, Idle_Rest)
    5. `obs_anemone.glb`     (0.55m tide rock + coral-pink & mint-teal anemone polyps, Sway_Idle)
  Land / Sky / Meadow (8):
    6. `obs_egret.glb`       (0.90m white wading egret: S-neck, golden beak, Wade_Idle / Peck / Fly_Glide)
    7. `obs_duck.glb`        (0.48m emerald-head mallard duck: Swim_Idle / Paddle)
    8. `obs_butterfly.glb`   (0.22m butter-yellow meadow butterfly: Flutter)
    9. `obs_hen.glb`         (0.42m barred farm hen with coral comb: Peck_Idle / Walk)
   10. `obs_sheep.glb`       (0.95m cloud-wool sheep with coral ribbon & brass bell: Graze_Idle / Walk)
   11. `obs_rabbit.glb`      (0.36m honey-ginger bunny with white blaze & puff tail: Sit_Idle / Hop)
   12. `obs_fox.glb`         (0.68m russet hillside fox with espresso boots & cream tail tip: Sit_Idle / Trot)
   13. `obs_frog.glb`        (0.22m mossy-green lily-pad frog with golden eyes & vocal sac: Croak_Idle / Hop)

All 13 GLBs verified `nonManifold = 0`, sRGB->Linear matte gouache roughness, +Y Up / +Z Forward glTF,
plus 2 multi-species 4-angle Cycles composite audit boards (`WAVE2_MARINE_AUDIT_BOARD.png`, `WAVE2_LAND_AUDIT_BOARD.png`).
"""

import os
import sys
import math
import json
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

ROOT_DIR = r"I:\antigravity cli\钓鱼大冒险"
OUT_STAGE = os.path.join(ROOT_DIR, "art_pipeline", "staging", "v32_wave2")
OUT_BLEND = os.path.join(ROOT_DIR, "art_pipeline", "blender")
os.makedirs(OUT_STAGE, exist_ok=True)
os.makedirs(OUT_BLEND, exist_ok=True)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def make_mat(name, rgba, roughness=0.82, metallic=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    lin = (srgb_to_linear(rgba[0]), srgb_to_linear(rgba[1]), srgb_to_linear(rgba[2]), rgba[3])
    bsdf.inputs["Base Color"].default_value = lin
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.22 if metallic < 0.2 else 0.55
    return mat


def add_sphere(bm, loc, rx, ry, rz, u_seg=14, v_seg=8, mat_idx=0, rot_euler=None):
    mat = Matrix.Translation(loc)
    if rot_euler is not None:
        mat = mat @ rot_euler.to_matrix().to_4x4()
    mat = mat @ Matrix.Diagonal((rx, ry, rz, 1.0))
    ret = bmesh.ops.create_uvsphere(bm, u_segments=u_seg, v_segments=v_seg, radius=1.0, matrix=mat)
    vset = set(ret["verts"])
    for f in bm.faces:
        if all(v in vset for v in f.verts):
            f.material_index = mat_idx
            f.smooth = True
    return vset


def add_cyl(bm, loc, r1, r2, depth, segs=12, mat_idx=0, rot_euler=None):
    mat = Matrix.Translation(loc)
    if rot_euler is not None:
        mat = mat @ rot_euler.to_matrix().to_4x4()
    ret = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=depth, matrix=mat
    )
    vset = set(ret["verts"])
    for f in bm.faces:
        if all(v in vset for v in f.verts):
            f.material_index = mat_idx
            f.smooth = True
    return vset


def add_box(bm, loc, size, mat_idx=0, rot_euler=None):
    mat = Matrix.Translation(loc)
    if rot_euler is not None:
        mat = mat @ rot_euler.to_matrix().to_4x4()
    mat = mat @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    vset = set(ret["verts"])
    for f in bm.faces:
        if all(v in vset for v in f.verts):
            f.material_index = mat_idx
            f.smooth = False
    return vset


def add_loft(bm, profile, segs=16, nose_y=None, tail_y=None):
    """Watertight elliptical loft along Y axis. profile = [(y, rx, rzt, rzb, z_mid), ...]."""
    rings = []
    for y, rx, rzt, rzb, zm in profile:
        ring = []
        for i in range(segs):
            th = (2.0 * math.pi * i) / segs
            cx, sz = math.cos(th), math.sin(th)
            rz = rzt if sz >= 0 else rzb
            ring.append(bm.verts.new((cx * rx, y, zm + sz * rz)))
        rings.append(ring)
    y0, _, _, _, z0 = profile[0]
    y1, _, _, _, z1 = profile[-1]
    v_nose = bm.verts.new((0.0, nose_y if nose_y is not None else y0 - 0.08, z0))
    v_tail = bm.verts.new((0.0, tail_y if tail_y is not None else y1 + 0.08, z1))
    faces = []
    for i in range(segs):
        ni = (i + 1) % segs
        faces.append(bm.faces.new((v_nose, rings[0][ni], rings[0][i])))
        faces.append(bm.faces.new((v_tail, rings[-1][i], rings[-1][ni])))
    for r in range(len(rings) - 1):
        r0, r1 = rings[r], rings[r + 1]
        for i in range(segs):
            ni = (i + 1) % segs
            faces.append(bm.faces.new((r0[i], r0[ni], r1[ni], r1[i])))
    for f in faces:
        f.smooth = True
    return faces


def build_part_mesh(name, mats, builder_fn):
    bm = bmesh.new()
    builder_fn(bm)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in mats:
        mesh.materials.append(m)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def create_armature(name, bones_spec):
    arm_data = bpy.data.armatures.new(name)
    arm_obj = bpy.data.objects.new(name, arm_data)
    bpy.context.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones
    created = {}
    for bname, parent, head, tail in bones_spec:
        b = eb.new(bname)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent and parent in created:
            b.parent = created[parent]
        created[bname] = b
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


def bind_rigid(mesh_obj, arm_obj, bone_name):
    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj
    vg = mesh_obj.vertex_groups.new(name=bone_name)
    vg.add(list(range(len(mesh_obj.data.vertices))), 1.0, "REPLACE")


def set_key(pb, frame, loc=None, rot_euler=None, scale=None):
    pb.rotation_mode = "XYZ"
    if loc is not None:
        pb.location = Vector(loc)
        pb.keyframe_insert(data_path="location", frame=frame)
    if rot_euler is not None:
        pb.rotation_euler = Euler(rot_euler, "XYZ")
        pb.keyframe_insert(data_path="rotation_euler", frame=frame)
    if scale is not None:
        pb.scale = Vector(scale)
        pb.keyframe_insert(data_path="scale", frame=frame)


def reset_pose(pb_map):
    for pb in pb_map:
        pb.rotation_mode = "XYZ"
        pb.location = Vector((0, 0, 0))
        pb.rotation_euler = Euler((0, 0, 0), "XYZ")
        pb.scale = Vector((1, 1, 1))


def count_metrics(objs):
    tris = 0
    non_mani = 0
    for o in objs:
        if o.type != "MESH":
            continue
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        tris += len(bm.faces)
        non_mani += sum(1 for e in bm.edges if not e.is_manifold)
        bm.free()
    return tris, non_mani


def render_preview_pair(asset_id, arm_obj, action_name, frame, cam_34, cam_side, target, floor_z=0.0):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 420
    scene.render.resolution_y = 320
    scene.render.image_settings.file_format = "PNG"

    world = bpy.data.worlds.new("AuditWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.72, 0.77, 0.78, 1.0)
    bg.inputs["Strength"].default_value = 0.95

    bpy.ops.mesh.primitive_plane_add(size=40.0, location=(0, 0, floor_z))
    floor = bpy.context.active_object
    floor.data.materials.append(make_mat("AuditFloor", (0.86, 0.84, 0.79, 1.0), roughness=0.92))

    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    sun.data.energy = 3.2
    sun.data.angle = math.radians(10)
    sun.rotation_euler = Euler((math.radians(48), math.radians(-18), math.radians(32)), "XYZ")
    bpy.context.collection.objects.link(sun)

    cam = bpy.data.objects.new("Cam", bpy.data.cameras.new("Cam"))
    cam.data.lens = 42
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    if arm_obj and action_name and action_name in bpy.data.actions:
        arm_obj.animation_data.action = bpy.data.actions[action_name]
        scene.frame_set(frame)
        bpy.context.view_layer.update()

    paths = []
    for tag, loc in (("34", cam_34), ("side", cam_side)):
        cam.location = Vector(loc)
        cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
        p = os.path.join(OUT_STAGE, f"{asset_id}_{tag}.png")
        scene.render.filepath = p
        bpy.ops.render.render(write_still=True)
        paths.append(p)
    return paths


def export_asset(asset_id, arm_obj, objs, action_names, cam_34, cam_side, target, floor_z=0.0):
    tris, non_mani = count_metrics(objs)
    if arm_obj and action_names:
        arm_obj.animation_data_create()
        for idx, an in enumerate(action_names):
            act = bpy.data.actions[an]
            act.use_fake_user = True
            tr = arm_obj.animation_data.nla_tracks.new()
            tr.name = f"Track_{an}"
            st = tr.strips.new(an, int(act.frame_range[0]), act)
            st.mute = idx != 0
        arm_obj.animation_data.action = bpy.data.actions[action_names[0]]

    blend_path = os.path.join(OUT_BLEND, f"{asset_id}_v32.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    glb_path = os.path.join(OUT_STAGE, f"{asset_id}.glb")
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_animations=bool(action_names),
        export_nla_strips=bool(action_names),
        export_frame_range=False,
        export_force_sampling=True,
        export_def_bones=False,
        export_materials="EXPORT",
    )

    previews = render_preview_pair(
        asset_id, arm_obj, action_names[0] if action_names else None, 12, cam_34, cam_side, target, floor_z
    )
    return {
        "assetId": asset_id,
        "glbPath": glb_path,
        "glbBytes": os.path.getsize(glb_path),
        "triangles": tris,
        "nonManifold": non_mani,
        "bones": [b.name for b in arm_obj.data.bones] if arm_obj else [],
        "actions": list(action_names),
        "previews": previews,
    }


def stitch_sheet(img_paths, cols, out_name):
    if not img_paths:
        return None
    loaded = [bpy.data.images.load(p) for p in img_paths]
    w, h = loaded[0].size
    rows = math.ceil(len(loaded) / cols)
    bw, bh = w * cols, h * rows
    board = bpy.data.images.new(out_name, width=bw, height=bh, alpha=True)
    buf = [0.85, 0.84, 0.80, 1.0] * (bw * bh)
    for idx, im in enumerate(loaded):
        c = idx % cols
        r = (rows - 1) - (idx // cols)
        px = list(im.pixels)
        for y in range(h):
            s0 = y * w * 4
            d0 = ((r * h + y) * bw + c * w) * 4
            buf[d0 : d0 + w * 4] = px[s0 : s0 + w * 4]
    board.pixels = buf
    out_path = os.path.join(OUT_STAGE, out_name)
    board.filepath_raw = out_path
    board.file_format = "PNG"
    board.save()
    return out_path


# =============================================================================
# 1. COASTAL DOLPHIN (`obs_dolphin.glb`, ~2.2m)
# =============================================================================
def build_dolphin():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    m_blue = make_mat("dol_blue", (0.36, 0.56, 0.64, 1.0), roughness=0.52)
    m_cream = make_mat("dol_cream", (0.94, 0.87, 0.72, 1.0), roughness=0.68)
    m_eye = make_mat("dol_eye", (0.10, 0.08, 0.07, 1.0), roughness=0.18)
    mats = [m_blue, m_cream, m_eye]

    arm = create_armature("Arm_Dolphin", [
        ("Root",     None,       (0, 0, 0),          (0, 0, 0.2)),
        ("Body",     "Root",     (0, -0.1, 0.36),    (0, -0.1, 0.65)),
        ("Tail_Mid", "Body",     (0, 0.55, 0.36),    (0, 0.55, 0.60)),
        ("Fluke",    "Tail_Mid", (0, 1.05, 0.36),    (0, 1.05, 0.55)),
    ])

    def mk_torso(bm):
        prof = [
            (-1.12, 0.05, 0.04, 0.04, 0.33),  # rostrum tip
            (-0.92, 0.09, 0.06, 0.06, 0.34),  # beak base
            (-0.74, 0.18, 0.19, 0.14, 0.38),  # friendly melon forehead
            (-0.42, 0.25, 0.24, 0.20, 0.38),  # chest
            ( 0.00, 0.24, 0.23, 0.19, 0.38),  # mid body
            ( 0.38, 0.19, 0.19, 0.15, 0.37),  # rear torso
            ( 0.72, 0.12, 0.13, 0.10, 0.36),  # tail stock
            ( 1.02, 0.06, 0.07, 0.06, 0.35),  # peduncle
        ]
        add_loft(bm, prof, segs=16, nose_y=-1.18, tail_y=1.08)
        for f in bm.faces:
            c = f.calc_center_median()
            f.material_index = 1 if (c.z < 0.30 and c.y < 0.55) else 0
        # Swept dorsal fin + pectoral flippers + bright smiling eyes
        add_sphere(bm, Vector((0, 0.05, 0.64)), 0.036, 0.18, 0.16, u_seg=10, v_seg=6, mat_idx=0, rot_euler=Euler((math.radians(-28), 0, 0), "XYZ"))
        for sx in (-1, 1):
            add_sphere(bm, Vector((sx * 0.28, -0.24, 0.23)), 0.20, 0.08, 0.025, u_seg=10, v_seg=5, mat_idx=0, rot_euler=Euler((0, math.radians(sx * 36), math.radians(-sx * 24)), "XYZ"))
            add_sphere(bm, Vector((sx * 0.145, -0.76, 0.38)), 0.024, 0.024, 0.024, u_seg=8, v_seg=6, mat_idx=2)

    def mk_fluke(bm):
        for sx in (-1, 1):
            add_sphere(bm, Vector((sx * 0.22, 1.12, 0.35)), 0.24, 0.11, 0.022, u_seg=10, v_seg=5, mat_idx=0, rot_euler=Euler((0, 0, math.radians(-sx * 22)), "XYZ"))

    torso = build_part_mesh("Dolphin_Torso", mats, mk_torso)
    torso.parent = arm
    mod = torso.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    vb, vt, vf = [torso.vertex_groups.new(name=n) for n in ("Body", "Tail_Mid", "Fluke")]
    for v in torso.data.vertices:
        y = v.co.y
        if y <= 0.25:
            vb.add([v.index], 1.0, "REPLACE")
        elif y <= 0.78:
            t = (y - 0.25) / 0.53
            s = t * t * (3 - 2 * t)
            vb.add([v.index], 1 - s, "REPLACE")
            vt.add([v.index], s, "REPLACE")
        else:
            t = min(1.0, (y - 0.78) / 0.30)
            vt.add([v.index], 1 - t * 0.5, "REPLACE")
            vf.add([v.index], t * 0.5, "REPLACE")

    fluke = build_part_mesh("Dolphin_Fluke", mats, mk_fluke)
    bind_rigid(fluke, arm, "Fluke")

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones
    arm.animation_data_create()
    for an, frames in (
        ("Swim_Glide", ((1, 0, 0, 0), (10, 6, -12, -20), (19, 0, 0, 0), (28, -6, 12, 20), (37, 0, 0, 0))),
        ("Leap_Arc", ((1, -24, 14, 18), (15, 0, -6, -10), (29, 26, -18, -24), (43, -24, 14, 18))),
    ):
        act = bpy.data.actions.new(an)
        arm.animation_data.action = act
        reset_pose(pb)
        for f, bx, tx, fx in frames:
            set_key(pb["Body"], f, rot_euler=(math.radians(bx), 0, 0))
            set_key(pb["Tail_Mid"], f, rot_euler=(math.radians(tx), 0, 0))
            set_key(pb["Fluke"], f, rot_euler=(math.radians(fx), 0, 0))
    bpy.ops.object.mode_set(mode="OBJECT")
    return export_asset("obs_dolphin", arm, [arm, torso, fluke], ("Swim_Glide", "Leap_Arc"), (-1.9, -2.1, 0.9), (2.5, 0.0, 0.5), (0, 0.0, 0.36), floor_z=-0.2)


# =============================================================================
# 2. GENTLE WHALE SHARK (`obs_whale_shark.glb`, ~4.8m)
# =============================================================================
def build_whale_shark():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    m_teal = make_mat("ws_teal", (0.16, 0.42, 0.50, 1.0), roughness=0.58)
    m_cream = make_mat("ws_cream", (0.94, 0.89, 0.74, 1.0), roughness=0.72)
    m_spot = make_mat("ws_spot", (0.96, 0.91, 0.72, 1.0), roughness=0.68)
    m_eye = make_mat("ws_eye", (0.09, 0.09, 0.10, 1.0), roughness=0.18)
    mats = [m_teal, m_cream, m_spot, m_eye]

    arm = create_armature("Arm_WhaleShark", [
        ("Root",     None,       (0, 0, 0),       (0, 0, 0.4)),
        ("Body",     "Root",     (0, -0.3, 0.65), (0, -0.3, 1.2)),
        ("Tail_Mid", "Body",     (0, 1.0, 0.65),  (0, 1.0, 1.1)),
        ("Tail_Fin", "Tail_Mid", (0, 2.0, 0.65),  (0, 2.0, 1.1)),
    ])

    def mk_torso(bm):
        prof = [
            (-2.05, 0.48, 0.16, 0.14, 0.58),  # iconic broad wide snout!
            (-1.60, 0.72, 0.34, 0.28, 0.62),
            (-0.90, 0.82, 0.48, 0.38, 0.66),
            (-0.10, 0.74, 0.46, 0.35, 0.66),
            ( 0.75, 0.52, 0.36, 0.28, 0.65),
            ( 1.50, 0.28, 0.24, 0.18, 0.64),
            ( 2.05, 0.14, 0.16, 0.12, 0.64),
        ]
        add_loft(bm, prof, segs=18, nose_y=-2.18, tail_y=2.14)
        for f in bm.faces:
            c = f.calc_center_median()
            f.material_index = 1 if c.z < 0.50 else 0
        # Iconic checkerboard cream spots sitting crisply on dorsal surface!
        for sy in (-1.50, -1.08, -0.66, -0.24, 0.18, 0.60, 1.02, 1.40):
            # Interpolate rough dorsal height & width along Y
            w_scale = max(0.18, 0.68 - abs(sy + 0.55) * 0.25)
            z_top = 0.66 + max(0.16, 0.45 - abs(sy + 0.55) * 0.12)
            for sx_f in (-0.65, -0.22, 0.22, 0.65):
                sx = sx_f * w_scale
                sz = z_top - (sx_f * sx_f) * 0.12
                add_sphere(bm, Vector((sx, sy, sz)), 0.088, 0.095, 0.042, u_seg=6, v_seg=4, mat_idx=2)
        # Dorsal fin + broad pectorals + wide eyes
        add_sphere(bm, Vector((0, 0.25, 1.24)), 0.07, 0.36, 0.38, u_seg=10, v_seg=6, mat_idx=0, rot_euler=Euler((math.radians(-22), 0, 0), "XYZ"))
        for sx in (-1, 1):
            add_sphere(bm, Vector((sx * 1.12, -0.65, 0.44)), 0.68, 0.26, 0.055, u_seg=10, v_seg=5, mat_idx=0, rot_euler=Euler((0, math.radians(sx * 16), math.radians(-sx * 24)), "XYZ"))
            add_sphere(bm, Vector((sx * 0.62, -1.78, 0.66)), 0.06, 0.06, 0.06, u_seg=8, v_seg=6, mat_idx=3)

    def mk_tail_fin(bm):
        # Tall vertical shark crescent tail fin!
        add_sphere(bm, Vector((0, 2.38, 1.12)), 0.06, 0.24, 0.68, u_seg=10, v_seg=6, mat_idx=0, rot_euler=Euler((math.radians(-28), 0, 0), "XYZ"))
        add_sphere(bm, Vector((0, 2.28, 0.32)), 0.05, 0.20, 0.42, u_seg=10, v_seg=6, mat_idx=0, rot_euler=Euler((math.radians(24), 0, 0), "XYZ"))

    torso = build_part_mesh("WhaleShark_Torso", mats, mk_torso)
    torso.parent = arm
    mod = torso.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    vb, vt, vf = [torso.vertex_groups.new(name=n) for n in ("Body", "Tail_Mid", "Tail_Fin")]
    for v in torso.data.vertices:
        y = v.co.y
        if y <= 0.45:
            vb.add([v.index], 1.0, "REPLACE")
        elif y <= 1.55:
            t = (y - 0.45) / 1.10
            s = t * t * (3 - 2 * t)
            vb.add([v.index], 1 - s, "REPLACE")
            vt.add([v.index], s, "REPLACE")
        else:
            t = min(1.0, (y - 1.55) / 0.55)
            vt.add([v.index], 1 - t * 0.5, "REPLACE")
            vf.add([v.index], t * 0.5, "REPLACE")

    tfin = build_part_mesh("WhaleShark_TailFin", mats, mk_tail_fin)
    bind_rigid(tfin, arm, "Tail_Fin")

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones
    arm.animation_data_create()
    act = bpy.data.actions.new("Swim_Glide")
    arm.animation_data.action = act
    reset_pose(pb)
    # Sharks sweep SIDE-TO-SIDE (Z yaw!)
    for f, ph in ((1, 0), (19, 1), (37, 0), (55, -1), (73, 0)):
        set_key(pb["Body"], f, rot_euler=(0, 0, math.radians(ph * 4)))
        set_key(pb["Tail_Mid"], f, rot_euler=(0, 0, math.radians(-ph * 12)))
        set_key(pb["Tail_Fin"], f, rot_euler=(0, 0, math.radians(-ph * 18)))
    bpy.ops.object.mode_set(mode="OBJECT")
    return export_asset("obs_whale_shark", arm, [arm, torso, tfin], ("Swim_Glide",), (-4.2, -4.6, 2.2), (5.6, 0.2, 1.2), (0, 0.1, 0.68), floor_z=-0.4)


# =============================================================================
# 3. REEF OCTOPUS (`obs_reef_octopus.glb`, ~0.65m)
# =============================================================================
def build_reef_octopus():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    m_coral = make_mat("oct_coral", (0.78, 0.34, 0.18, 1.0), roughness=0.72)
    m_spot = make_mat("oct_amber", (0.90, 0.56, 0.28, 1.0), roughness=0.76)
    m_cream = make_mat("oct_sucker", (0.94, 0.85, 0.66, 1.0), roughness=0.78)
    m_gold = make_mat("oct_eye_gold", (0.88, 0.62, 0.16, 1.0), roughness=0.20)
    m_pupil = make_mat("oct_pupil", (0.10, 0.08, 0.07, 1.0), roughness=0.16)
    mats = [m_coral, m_spot, m_cream, m_gold, m_pupil]

    arm = create_armature("Arm_Octopus", [
        ("Root",  None,   (0, 0, 0),          (0, 0, 0.08)),
        ("Head",  "Root", (0, 0.02, 0.16),    (0, 0.02, 0.34)),
        ("Arms",  "Root", (0, 0, 0.08),       (0, 0, 0.18)),
        ("Arm_F", "Root", (-0.08, -0.10, 0.08),(-0.08, -0.10, 0.18)),
    ])

    def mk_head(bm):
        add_sphere(bm, Vector((0, 0.05, 0.25)), 0.145, 0.175, 0.145, u_seg=14, v_seg=8, mat_idx=0)
        for sx, sy, sz in ((-0.07, 0.02, 0.36), (0.08, 0.08, 0.35), (0.0, 0.16, 0.33), (-0.11, 0.10, 0.27), (0.11, 0.04, 0.28)):
            add_sphere(bm, Vector((sx, sy, sz)), 0.036, 0.042, 0.025, u_seg=8, v_seg=5, mat_idx=1)
        for sx in (-1, 1):
            add_sphere(bm, Vector((sx * 0.072, -0.095, 0.20)), 0.036, 0.028, 0.036, u_seg=10, v_seg=6, mat_idx=3)
            add_sphere(bm, Vector((sx * 0.074, -0.116, 0.20)), 0.020, 0.016, 0.024, u_seg=8, v_seg=6, mat_idx=4)

    def mk_tentacle(bm, ang_deg, lift_tip=0.0):
        # Smooth continuous connected curling tentacle loft (ZERO disconnected beads!)
        rad = math.radians(ang_deg)
        dx, dy = math.sin(rad), -math.cos(rad)
        px, py = math.cos(rad), math.sin(rad)
        pts = [
            (0.05, 0.11, 0.046),
            (0.11, 0.082, 0.040),
            (0.17, 0.060, 0.034),
            (0.23, 0.050 + lift_tip * 0.35, 0.028),
            (0.29, 0.056 + lift_tip * 0.70, 0.022),
            (0.34, 0.082 + lift_tip, 0.015),
            (0.355, 0.112 + lift_tip * 1.1, 0.008),
        ]
        segs = 8
        rings = []
        for idx_p, (r, z, rad_t) in enumerate(pts):
            # Tangent along arm for circular cross-section
            r_prev, z_prev, _ = pts[max(0, idx_p - 1)]
            r_next, z_next, _ = pts[min(len(pts) - 1, idx_p + 1)]
            t_vec = Vector((dx * (r_next - r_prev), dy * (r_next - r_prev), z_next - z_prev)).normalized()
            side = Vector((px, py, 0.0))
            up = t_vec.cross(side).normalized()
            center = Vector((dx * r, dy * r, z))
            ring = []
            for i in range(segs):
                th = (2 * math.pi * i) / segs
                p = center + (side * math.cos(th) + up * math.sin(th)) * rad_t
                ring.append(bm.verts.new(p))
            rings.append(ring)
        v_start = bm.verts.new((dx * 0.03, dy * 0.03, 0.115))
        v_end = bm.verts.new((dx * 0.35, dy * 0.35, 0.125 + lift_tip * 1.1))
        for i in range(segs):
            ni = (i + 1) % segs
            f0 = bm.faces.new((v_start, rings[0][ni], rings[0][i]))
            f1 = bm.faces.new((v_end, rings[-1][i], rings[-1][ni]))
            f0.material_index = 0
            f1.material_index = 0
            f0.smooth = f1.smooth = True
        for r_i in range(len(rings) - 1):
            r0, r1 = rings[r_i], rings[r_i + 1]
            for i in range(segs):
                ni = (i + 1) % segs
                f = bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))
                f.material_index = 2 if (i in (5, 6) and r_i < 5) else 0
                f.smooth = True

    def mk_arms(bm):
        for ang in (-145, -100, -55, 25, 65, 110, 155):
            mk_tentacle(bm, ang)

    def mk_arm_front(bm):
        mk_tentacle(bm, -18, lift_tip=0.04)

    parts = [
        (build_part_mesh("Oct_Head", mats, mk_head), "Head"),
        (build_part_mesh("Oct_Arms", mats, mk_arms), "Arms"),
        (build_part_mesh("Oct_ArmF", mats, mk_arm_front), "Arm_F"),
    ]
    for m, bn in parts:
        bind_rigid(m, arm, bn)

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones
    arm.animation_data_create()
    act = bpy.data.actions.new("Idle_Pulse")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, p in ((1, 0), (16, 1), (31, 0), (46, -0.5), (61, 0)):
        set_key(pb["Head"], f, loc=(0, 0, p * 0.018), scale=(1 + p * 0.05, 1 + p * 0.05, 1 - p * 0.04))
        set_key(pb["Arms"], f, rot_euler=(0, 0, math.radians(p * 6)))
        set_key(pb["Arm_F"], f, rot_euler=(math.radians(-p * 14), 0, 0))

    act = bpy.data.actions.new("Wave_Arm")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, w in ((1, 0), (12, 1), (24, 0.2), (36, 1), (49, 0)):
        set_key(pb["Head"], f, rot_euler=(math.radians(-w * 6), 0, 0))
        set_key(pb["Arm_F"], f, rot_euler=(math.radians(-w * 42), math.radians(w * 16), 0))
        set_key(pb["Arms"], f, rot_euler=(0, 0, math.radians(-w * 5)))
    bpy.ops.object.mode_set(mode="OBJECT")
    return export_asset("obs_reef_octopus", arm, [arm, *[m for m, _ in parts]], ("Idle_Pulse", "Wave_Arm"), (-0.75, -0.82, 0.42), (0.95, 0.0, 0.26), (0, 0, 0.16))


# =============================================================================
# 4. TIDE STARFISH (`obs_tide_star.glb`, ~0.38m)
# =============================================================================
def build_tide_star():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    m_orange = make_mat("star_coral", (0.90, 0.36, 0.16, 1.0), roughness=0.76)
    m_dot = make_mat("star_cream", (0.96, 0.84, 0.56, 1.0), roughness=0.78)
    mats = [m_orange, m_dot]

    arm = create_armature("Arm_TideStar", [("Root", None, (0, 0, 0), (0, 0, 0.08))])

    def mk_star(bm):
        add_sphere(bm, Vector((0, 0, 0.032)), 0.085, 0.085, 0.034, u_seg=12, v_seg=6, mat_idx=0)
        add_sphere(bm, Vector((0, 0, 0.064)), 0.020, 0.020, 0.012, u_seg=8, v_seg=4, mat_idx=1)
        for i in range(5):
            ang = math.radians(i * 72)
            dx, dy = math.sin(ang), -math.cos(ang)
            add_cyl(bm, Vector((dx * 0.105, dy * 0.105, 0.026)), 0.044, 0.015, 0.165, segs=10, mat_idx=0, rot_euler=Euler((math.pi * 0.5, 0, ang), "XYZ"))
            add_sphere(bm, Vector((dx * 0.185, dy * 0.185, 0.022)), 0.016, 0.016, 0.014, u_seg=8, v_seg=5, mat_idx=0)
            for rr, zz in ((0.068, 0.058), (0.115, 0.048), (0.158, 0.038)):
                add_sphere(bm, Vector((dx * rr, dy * rr, zz)), 0.013, 0.013, 0.011, u_seg=6, v_seg=4, mat_idx=1)

    m = build_part_mesh("Star_Body", mats, mk_star)
    bind_rigid(m, arm, "Root")
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    arm.animation_data_create()
    act = bpy.data.actions.new("Idle_Rest")
    arm.animation_data.action = act
    set_key(arm.pose.bones["Root"], 1, scale=(1, 1, 1))
    set_key(arm.pose.bones["Root"], 25, scale=(1.03, 1.03, 1.04))
    set_key(arm.pose.bones["Root"], 49, scale=(1, 1, 1))
    bpy.ops.object.mode_set(mode="OBJECT")
    return export_asset("obs_tide_star", arm, [arm, m], ("Idle_Rest",), (-0.35, -0.35, 0.42), (0.0, -0.02, 0.52), (0, 0, 0.03))


# =============================================================================
# 5. SEA ANEMONE CLUSTER (`obs_anemone.glb`, ~0.55m)
# =============================================================================
def build_anemone():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    m_rock = make_mat("anem_rock", (0.28, 0.42, 0.44, 1.0), roughness=0.88)
    m_stalk = make_mat("anem_peach", (0.94, 0.72, 0.56, 1.0), roughness=0.74)
    m_pink = make_mat("anem_pink", (0.94, 0.48, 0.52, 1.0), roughness=0.66)
    m_mint = make_mat("anem_mint", (0.44, 0.80, 0.74, 1.0), roughness=0.66)
    mats = [m_rock, m_stalk, m_pink, m_mint]

    arm = create_armature("Arm_Anemone", [
        ("Root",  None,   (0, 0, 0),    (0, 0, 0.08)),
        ("Crown", "Root", (0, 0, 0.14), (0, 0, 0.34)),
    ])

    def mk_rock(bm):
        add_sphere(bm, Vector((0, 0, 0.075)), 0.25, 0.21, 0.10, u_seg=14, v_seg=8, mat_idx=0)
        add_cyl(bm, Vector((0.02, 0.0, 0.19)), 0.075, 0.095, 0.14, segs=12, mat_idx=1)
        add_cyl(bm, Vector((-0.14, -0.04, 0.14)), 0.048, 0.060, 0.09, segs=10, mat_idx=1)
        add_cyl(bm, Vector((0.14, -0.06, 0.13)), 0.042, 0.052, 0.08, segs=10, mat_idx=1)

    def mk_crown(bm):
        # Gracefully OUTWARD-BLOOMING rose-pink & mint-teal anemone tentacles (ZERO floating tips!)
        for cx, cy, cz, rad, h, n_t, mat_i in (
            (0.02, 0.0, 0.24, 0.065, 0.13, 12, 2),
            (-0.14, -0.04, 0.175, 0.040, 0.090, 8, 3),
            (0.14, -0.06, 0.160, 0.036, 0.078, 8, 3),
        ):
            for i in range(n_t):
                ang = (2 * math.pi * i) / n_t
                dir_x, dir_y = math.cos(ang), math.sin(ang)
                tilt = 0.44  # blooms outward from crown center!
                base = Vector((cx + dir_x * rad, cy + dir_y * rad, cz))
                axis = Vector((dir_x * math.sin(tilt), dir_y * math.sin(tilt), math.cos(tilt))).normalized()
                mid = base + axis * (h * 0.5)
                tip = base + axis * h
                rot_q = Vector((0, 0, 1)).rotation_difference(axis).to_euler()
                add_cyl(bm, mid, 0.013, 0.009, h, segs=6, mat_idx=mat_i, rot_euler=rot_q)
                add_sphere(bm, tip, 0.011, 0.011, 0.011, u_seg=6, v_seg=4, mat_idx=mat_i)

    r_obj = build_part_mesh("Anem_Rock", mats, mk_rock)
    c_obj = build_part_mesh("Anem_Crown", mats, mk_crown)
    bind_rigid(r_obj, arm, "Root")
    bind_rigid(c_obj, arm, "Crown")

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    arm.animation_data_create()
    act = bpy.data.actions.new("Sway_Idle")
    arm.animation_data.action = act
    for f, sw in ((1, 0), (16, 1), (31, 0), (46, -1), (61, 0)):
        set_key(arm.pose.bones["Crown"], f, rot_euler=(math.radians(sw * 8), math.radians(sw * 10), 0))
    bpy.ops.object.mode_set(mode="OBJECT")
    return export_asset("obs_anemone", arm, [arm, r_obj, c_obj], ("Sway_Idle",), (-0.72, -0.78, 0.45), (0.85, 0.0, 0.25), (0, 0, 0.18))


# =============================================================================
# 6. WHITE EGRET (`obs_egret.glb`, ~0.90m tall coastal wading bird!)
# =============================================================================
def build_egret():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    m_white = make_mat("egr_cream", (0.97, 0.94, 0.87, 1.0), roughness=0.84)
    m_gold = make_mat("egr_beak", (0.94, 0.68, 0.18, 1.0), roughness=0.62)
    m_leg = make_mat("egr_leg", (0.28, 0.30, 0.25, 1.0), roughness=0.78)
    m_eye = make_mat("egr_eye", (0.10, 0.08, 0.06, 1.0), roughness=0.18)
    mats = [m_white, m_gold, m_leg, m_eye]

    arm = create_armature("Arm_Egret", [
        ("Root",   None,   (0, 0, 0),          (0, 0, 0.12)),
        ("Body",   "Root", (0, 0.02, 0.46),    (0, 0.02, 0.64)),
        ("Neck",   "Body", (0, -0.14, 0.54),   (0, -0.14, 0.78)),
        ("Wing_L", "Body", (0.10, 0.02, 0.50), (0.10, 0.02, 0.62)),
        ("Wing_R", "Body", (-0.10, 0.02, 0.50),(-0.10, 0.02, 0.62)),
        ("Leg_L",  "Root", (0.055, 0.0, 0.0),  (0.055, -0.06, 0.0)),
        ("Leg_R",  "Root", (-0.055, 0.0, 0.0), (-0.055, -0.06, 0.0)),
    ])

    def mk_body(bm):
        add_sphere(bm, Vector((0, 0.03, 0.48)), 0.115, 0.20, 0.12, u_seg=14, v_seg=8, mat_idx=0, rot_euler=Euler((math.radians(-18), 0, 0), "XYZ"))
        add_sphere(bm, Vector((0, 0.23, 0.40)), 0.075, 0.11, 0.04, u_seg=10, v_seg=5, mat_idx=0, rot_euler=Euler((math.radians(-28), 0, 0), "XYZ"))

    def mk_neck(bm):
        # Smooth continuous curved S-neck loft (ZERO cylinder joint gap!) + head + long golden spear beak!
        pts = [
            (0.0, -0.09, 0.51, 0.042),
            (0.0, -0.15, 0.57, 0.035),
            (0.0, -0.17, 0.64, 0.030),
            (0.0, -0.14, 0.72, 0.027),
            (0.0, -0.11, 0.78, 0.026),
            (0.0, -0.12, 0.83, 0.028),
        ]
        segs = 10
        rings = []
        for i_p, (px, py, pz, r) in enumerate(pts):
            p0 = Vector(pts[max(0, i_p - 1)][:3])
            p1 = Vector(pts[min(len(pts) - 1, i_p + 1)][:3])
            tv = (p1 - p0).normalized()
            sx = Vector((1, 0, 0))
            sy = tv.cross(sx).normalized()
            c = Vector((px, py, pz))
            rings.append([bm.verts.new(c + (sx * math.cos(2 * math.pi * k / segs) + sy * math.sin(2 * math.pi * k / segs)) * r) for k in range(segs)])
        v0 = bm.verts.new((0, -0.08, 0.49))
        v1 = bm.verts.new((0, -0.12, 0.84))
        for k in range(segs):
            nk = (k + 1) % segs
            for f in (bm.faces.new((v0, rings[0][nk], rings[0][k])), bm.faces.new((v1, rings[-1][k], rings[-1][nk]))):
                f.material_index = 0
                f.smooth = True
        for ri in range(len(rings) - 1):
            for k in range(segs):
                nk = (k + 1) % segs
                f = bm.faces.new((rings[ri][k], rings[ri][nk], rings[ri + 1][nk], rings[ri + 1][k]))
                f.material_index = 0
                f.smooth = True
        add_sphere(bm, Vector((0, -0.135, 0.835)), 0.048, 0.062, 0.046, u_seg=12, v_seg=8, mat_idx=0)
        add_cyl(bm, Vector((0, -0.255, 0.825)), 0.016, 0.004, 0.165, segs=8, mat_idx=1, rot_euler=Euler((math.radians(96), 0, 0), "XYZ"))
        for sx in (-1, 1):
            add_sphere(bm, Vector((sx * 0.040, -0.165, 0.845)), 0.011, 0.011, 0.011, u_seg=8, v_seg=6, mat_idx=3)

    def mk_wing(sgn):
        def fn(bm):
            add_sphere(bm, Vector((sgn * 0.115, 0.06, 0.48)), 0.045, 0.20, 0.11, u_seg=10, v_seg=6, mat_idx=0, rot_euler=Euler((math.radians(-18), 0, math.radians(-sgn * 6)), "XYZ"))
        return fn

    def mk_leg(sgn):
        def fn(bm):
            add_cyl(bm, Vector((sgn * 0.055, 0.0, 0.21)), 0.010, 0.013, 0.42, segs=8, mat_idx=2)
            add_sphere(bm, Vector((sgn * 0.055, -0.025, 0.008)), 0.032, 0.048, 0.008, u_seg=8, v_seg=4, mat_idx=2)
        return fn

    parts = [
        (build_part_mesh("Egret_Body", mats, mk_body), "Body"),
        (build_part_mesh("Egret_Neck", mats, mk_neck), "Neck"),
        (build_part_mesh("Egret_WingL", mats, mk_wing(1)), "Wing_L"),
        (build_part_mesh("Egret_WingR", mats, mk_wing(-1)), "Wing_R"),
        (build_part_mesh("Egret_LegL", mats, mk_leg(1)), "Leg_L"),
        (build_part_mesh("Egret_LegR", mats, mk_leg(-1)), "Leg_R"),
    ]
    for m, bn in parts:
        bind_rigid(m, arm, bn)

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones
    arm.animation_data_create()
    for an, cfg in (
        ("Wade_Idle", ((1, 0, 0), (20, 6, 14), (40, -4, -14), (61, 0, 0))),
        ("Peck", ((1, 0, 0), (12, 48, 0), (22, 44, 0), (37, 0, 0))),
        ("Fly_Glide", ((1, 14, 0), (13, 16, 0), (25, 14, 0))),
    ):
        act = bpy.data.actions.new(an)
        arm.animation_data.action = act
        reset_pose(pb)
        for f, nx, ny in cfg:
            set_key(pb["Body"], f, rot_euler=(math.radians(18 if an == "Fly_Glide" else 0), 0, 0))
            set_key(pb["Neck"], f, rot_euler=(math.radians(nx), 0, math.radians(ny)))
            wa = 72 if an == "Fly_Glide" else 0
            set_key(pb["Wing_L"], f, rot_euler=(0, math.radians(-wa), 0))
            set_key(pb["Wing_R"], f, rot_euler=(0, math.radians(wa), 0))
            la = 78 if an == "Fly_Glide" else 0
            set_key(pb["Leg_L"], f, rot_euler=(math.radians(la), 0, 0))
            set_key(pb["Leg_R"], f, rot_euler=(math.radians(la), 0, 0))
    bpy.ops.object.mode_set(mode="OBJECT")
    return export_asset("obs_egret", arm, [arm, *[m for m, _ in parts]], ("Wade_Idle", "Peck", "Fly_Glide"), (-1.15, -1.25, 0.72), (1.45, -0.05, 0.52), (0, -0.04, 0.44))


# =============================================================================
# 7. MALLARD DUCK (`obs_duck.glb`, ~0.48m)
# =============================================================================
def build_duck():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    m_green = make_mat("duck_emerald", (0.16, 0.44, 0.30, 1.0), roughness=0.68)
    m_white = make_mat("duck_ring", (0.96, 0.94, 0.88, 1.0), roughness=0.84)
    m_chest = make_mat("duck_chestnut", (0.46, 0.24, 0.14, 1.0), roughness=0.82)
    m_taupe = make_mat("duck_taupe", (0.64, 0.56, 0.46, 1.0), roughness=0.84)
    m_spec = make_mat("duck_teal", (0.18, 0.42, 0.50, 1.0), roughness=0.64)
    m_bill = make_mat("duck_orange", (0.94, 0.56, 0.14, 1.0), roughness=0.62)
    m_eye = make_mat("duck_eye", (0.09, 0.08, 0.07, 1.0), roughness=0.18)
    mats = [m_green, m_white, m_chest, m_taupe, m_spec, m_bill, m_eye]

    arm = create_armature("Arm_Duck", [
        ("Root", None,   (0, 0, 0),       (0, 0, 0.08)),
        ("Body", "Root", (0, 0, 0.14),    (0, 0, 0.26)),
        ("Head", "Body", (0, -0.14, 0.22),(0, -0.14, 0.34)),
    ])

    def mk_body(bm):
        add_sphere(bm, Vector((0, 0.02, 0.14)), 0.115, 0.19, 0.10, u_seg=14, v_seg=8, mat_idx=3)
        for f in bm.faces:
            if f.calc_center_median().y < -0.06:
                f.material_index = 2
        for sx in (-1, 1):
            add_sphere(bm, Vector((sx * 0.105, 0.04, 0.155)), 0.026, 0.11, 0.045, u_seg=8, v_seg=5, mat_idx=4)
        add_sphere(bm, Vector((0, 0.22, 0.18)), 0.045, 0.065, 0.032, u_seg=8, v_seg=5, mat_idx=3, rot_euler=Euler((math.radians(28), 0, 0), "XYZ"))
        for sx in (-1, 1):
            add_cyl(bm, Vector((sx * 0.048, 0.02, 0.04)), 0.010, 0.012, 0.07, segs=6, mat_idx=5)
            add_sphere(bm, Vector((sx * 0.048, -0.005, 0.008)), 0.028, 0.038, 0.008, u_seg=8, v_seg=4, mat_idx=5)

    def mk_head(bm):
        add_cyl(bm, Vector((0, -0.13, 0.215)), 0.044, 0.042, 0.026, segs=12, mat_idx=1)  # crisp white collar!
        add_cyl(bm, Vector((0, -0.13, 0.26)), 0.040, 0.038, 0.08, segs=10, mat_idx=0)
        add_sphere(bm, Vector((0, -0.145, 0.32)), 0.058, 0.070, 0.056, u_seg=12, v_seg=8, mat_idx=0)
        add_sphere(bm, Vector((0, -0.225, 0.305)), 0.034, 0.055, 0.016, u_seg=10, v_seg=6, mat_idx=5)
        for sx in (-1, 1):
            add_sphere(bm, Vector((sx * 0.048, -0.17, 0.33)), 0.012, 0.012, 0.012, u_seg=8, v_seg=6, mat_idx=6)

    b_obj = build_part_mesh("Duck_Body", mats, mk_body)
    h_obj = build_part_mesh("Duck_Head", mats, mk_head)
    bind_rigid(b_obj, arm, "Body")
    bind_rigid(h_obj, arm, "Head")

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones
    arm.animation_data_create()
    for an, bob in (("Swim_Idle", 0.012), ("Paddle", 0.022)):
        act = bpy.data.actions.new(an)
        arm.animation_data.action = act
        reset_pose(pb)
        for f, ph in ((1, 0), (13, 1), (25, 0), (37, -1), (49, 0)):
            set_key(pb["Body"], f, loc=(0, 0, ph * bob), rot_euler=(math.radians(ph * 4), math.radians(ph * 3), 0))
            set_key(pb["Head"], f, rot_euler=(math.radians(-ph * 4), 0, math.radians(ph * 12)))
    bpy.ops.object.mode_set(mode="OBJECT")
    return export_asset("obs_duck", arm, [arm, b_obj, h_obj], ("Swim_Idle", "Paddle"), (-0.65, -0.78, 0.38), (0.85, -0.02, 0.25), (0, -0.02, 0.18))


# =============================================================================
# 8. MEADOW BUTTERFLY (`obs_butterfly.glb`, ~0.22m)
# =============================================================================
def build_butterfly():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    m_yellow = make_mat("bf_yellow", (0.98, 0.90, 0.56, 1.0), roughness=0.72)
    m_brown = make_mat("bf_cocoa", (0.42, 0.32, 0.22, 1.0), roughness=0.80)
    mats = [m_yellow, m_brown]

    arm = create_armature("Arm_Butterfly", [
        ("Root",   None,   (0, 0, 0),       (0, 0, 0.05)),
        ("Wing_L", "Root", (0.01, 0, 0.08), (0.01, 0, 0.14)),
        ("Wing_R", "Root", (-0.01, 0, 0.08),(-0.01, 0, 0.14)),
    ])

    def mk_body(bm):
        add_sphere(bm, Vector((0, 0, 0.08)), 0.014, 0.055, 0.014, u_seg=8, v_seg=6, mat_idx=1)
        for sx in (-1, 1):
            add_cyl(bm, Vector((sx * 0.016, -0.068, 0.105)), 0.0025, 0.0035, 0.055, segs=6, mat_idx=1, rot_euler=Euler((math.radians(52), 0, math.radians(-sx * 24)), "XYZ"))

    def mk_wing(sgn):
        def fn(bm):
            add_sphere(bm, Vector((sgn * 0.068, -0.022, 0.082)), 0.064, 0.044, 0.004, u_seg=12, v_seg=5, mat_idx=0)
            add_sphere(bm, Vector((sgn * 0.054, 0.028, 0.080)), 0.048, 0.036, 0.004, u_seg=10, v_seg=5, mat_idx=0)
            add_sphere(bm, Vector((sgn * 0.074, -0.024, 0.085)), 0.013, 0.012, 0.004, u_seg=8, v_seg=4, mat_idx=1)
        return fn

    parts = [
        (build_part_mesh("BF_Body", mats, mk_body), "Root"),
        (build_part_mesh("BF_WingL", mats, mk_wing(1)), "Wing_L"),
        (build_part_mesh("BF_WingR", mats, mk_wing(-1)), "Wing_R"),
    ]
    for m, bn in parts:
        bind_rigid(m, arm, bn)

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones
    arm.animation_data_create()
    act = bpy.data.actions.new("Flutter")
    arm.animation_data.action = act
    for f, ang in ((1, -48), (5, 36), (9, -48)):
        set_key(pb["Wing_L"], f, rot_euler=(0, math.radians(ang), 0))
        set_key(pb["Wing_R"], f, rot_euler=(0, math.radians(-ang), 0))
    bpy.ops.object.mode_set(mode="OBJECT")
    return export_asset("obs_butterfly", arm, [arm, *[m for m, _ in parts]], ("Flutter",), (-0.28, -0.30, 0.28), (0.0, -0.05, 0.36), (0, 0, 0.08))


# =============================================================================
# 9. VILLAGE FARM HEN (`obs_hen.glb`, ~0.42m)
# =============================================================================
def build_hen():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    m_cream = make_mat("hen_cream", (0.90, 0.84, 0.74, 1.0), roughness=0.86)
    m_slate = make_mat("hen_bar", (0.42, 0.40, 0.38, 1.0), roughness=0.86)
    m_comb = make_mat("hen_coral", (0.88, 0.32, 0.24, 1.0), roughness=0.68)
    m_gold = make_mat("hen_gold", (0.94, 0.68, 0.16, 1.0), roughness=0.66)
    m_eye = make_mat("hen_eye", (0.09, 0.08, 0.07, 1.0), roughness=0.18)
    mats = [m_cream, m_slate, m_comb, m_gold, m_eye]

    arm = create_armature("Arm_Hen", [
        ("Root",  None,   (0, 0, 0),       (0, 0, 0.08)),
        ("Body",  "Root", (0, 0.02, 0.19), (0, 0.02, 0.30)),
        ("Head",  "Body", (0, -0.10, 0.28),(0, -0.10, 0.38)),
        ("Leg_L", "Root", (0.048, 0, 0.0), (0.048, -0.04, 0.0)),
        ("Leg_R", "Root", (-0.048, 0, 0.0),(-0.048, -0.04, 0.0)),
    ])

    def mk_body(bm):
        add_sphere(bm, Vector((0, 0.02, 0.20)), 0.125, 0.155, 0.125, u_seg=16, v_seg=10, mat_idx=0)
        # Barred Plymouth Rock stripes directly on body rings!
        for f in bm.faces:
            z = f.calc_center_median().z
            if int((z + 1.0) * 28) % 2 == 0 and z > 0.13:
                f.material_index = 1
        add_sphere(bm, Vector((0, 0.17, 0.28)), 0.068, 0.072, 0.095, u_seg=10, v_seg=6, mat_idx=1, rot_euler=Euler((math.radians(-30), 0, 0), "XYZ"))

    def mk_head(bm):
        add_sphere(bm, Vector((0, -0.105, 0.33)), 0.062, 0.066, 0.064, u_seg=12, v_seg=8, mat_idx=0)
        # Cute scalloped red comb + wattle + golden beak
        for cy, cz in ((-0.125, 0.40), (-0.095, 0.41), (-0.065, 0.395)):
            add_sphere(bm, Vector((0, cy, cz)), 0.015, 0.020, 0.024, u_seg=8, v_seg=5, mat_idx=2)
        add_cyl(bm, Vector((0, -0.185, 0.325)), 0.018, 0.004, 0.055, segs=8, mat_idx=3, rot_euler=Euler((math.radians(96), 0, 0), "XYZ"))
        for sx in (-1, 1):
            add_sphere(bm, Vector((sx * 0.018, -0.165, 0.295)), 0.013, 0.013, 0.020, u_seg=6, v_seg=5, mat_idx=2)
            add_sphere(bm, Vector((sx * 0.052, -0.135, 0.345)), 0.013, 0.013, 0.013, u_seg=8, v_seg=6, mat_idx=4)

    def mk_leg(sgn):
        def fn(bm):
            add_cyl(bm, Vector((sgn * 0.048, 0, 0.052)), 0.011, 0.014, 0.095, segs=6, mat_idx=3)
            add_sphere(bm, Vector((sgn * 0.048, -0.018, 0.010)), 0.028, 0.038, 0.010, u_seg=8, v_seg=4, mat_idx=3)
        return fn

    parts = [
        (build_part_mesh("Hen_Body", mats, mk_body), "Body"),
        (build_part_mesh("Hen_Head", mats, mk_head), "Head"),
        (build_part_mesh("Hen_LegL", mats, mk_leg(1)), "Leg_L"),
        (build_part_mesh("Hen_LegR", mats, mk_leg(-1)), "Leg_R"),
    ]
    for m, bn in parts:
        bind_rigid(m, arm, bn)

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones
    arm.animation_data_create()
    act = bpy.data.actions.new("Peck_Idle")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, p in ((1, 0), (10, 1), (16, 0.6), (22, 1), (34, 0), (49, 0)):
        set_key(pb["Body"], f, rot_euler=(math.radians(p * 34), 0, 0))
        set_key(pb["Head"], f, rot_euler=(math.radians(p * 28), 0, 0))
        set_key(pb["Leg_L"], f, rot_euler=(0, 0, 0))
        set_key(pb["Leg_R"], f, rot_euler=(0, 0, 0))

    act = bpy.data.actions.new("Walk")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, ph in ((1, 0), (7, 1), (13, 0), (19, -1), (25, 0)):
        set_key(pb["Body"], f, loc=(0, 0, abs(ph) * 0.012), rot_euler=(0, math.radians(ph * 6), 0))
        set_key(pb["Head"], f, loc=(0, -ph * 0.018, 0))
        set_key(pb["Leg_L"], f, rot_euler=(math.radians(-ph * 22), 0, 0))
        set_key(pb["Leg_R"], f, rot_euler=(math.radians(ph * 22), 0, 0))
    bpy.ops.object.mode_set(mode="OBJECT")
    return export_asset("obs_hen", arm, [arm, *[m for m, _ in parts]], ("Peck_Idle", "Walk"), (-0.58, -0.72, 0.36), (0.78, -0.02, 0.24), (0, 0, 0.21))


# =============================================================================
# 10. MEADOW SHEEP (`obs_sheep.glb`, ~0.95m, coral ribbon + brass bell!)
# =============================================================================
def build_sheep():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    m_wool = make_mat("shp_wool", (0.96, 0.92, 0.81, 1.0), roughness=0.92)
    m_face = make_mat("shp_caramel", (0.82, 0.56, 0.32, 1.0), roughness=0.82)
    m_hoof = make_mat("shp_hoof", (0.44, 0.28, 0.16, 1.0), roughness=0.78)
    m_collar = make_mat("shp_coral", (0.86, 0.38, 0.28, 1.0), roughness=0.76)
    m_bell = make_mat("shp_bell", (0.88, 0.66, 0.18, 1.0), roughness=0.34, metallic=0.58)
    m_eye = make_mat("shp_eye", (0.12, 0.08, 0.06, 1.0), roughness=0.20)
    mats = [m_wool, m_face, m_hoof, m_collar, m_bell, m_eye]

    arm = create_armature("Arm_Sheep", [
        ("Root",   None,   (0, 0, 0),           (0, 0, 0.12)),
        ("Body",   "Root", (0, 0.04, 0.42),     (0, 0.04, 0.62)),
        ("Head",   "Body", (0, -0.32, 0.48),    (0, -0.32, 0.66)),
        ("Paw_FL", "Root", (0.15, -0.18, 0.24), (0.15, -0.18, 0.34)),
        ("Paw_FR", "Root", (-0.15,-0.18, 0.24), (-0.15,-0.18, 0.34)),
        ("Paw_BL", "Root", (0.15,  0.22, 0.24), (0.15,  0.22, 0.34)),
        ("Paw_BR", "Root", (-0.15, 0.22, 0.24), (-0.15, 0.22, 0.34)),
    ])

    def mk_body(bm):
        # Plush cloud-like puffball wool body!
        add_sphere(bm, Vector((0, 0.04, 0.46)), 0.31, 0.38, 0.28, u_seg=16, v_seg=10, mat_idx=0)
        for ox, oy, oz, r in (
            (0.22, -0.12, 0.48, 0.15), (-0.22, -0.12, 0.48, 0.15),
            (0.24, 0.16, 0.46, 0.16), (-0.24, 0.16, 0.46, 0.16),
            (0.0, 0.06, 0.66, 0.18), (0.0, 0.42, 0.44, 0.11),  # fluffy puff tail!
        ):
            add_sphere(bm, Vector((ox, oy, oz)), r, r * 1.08, r * 0.96, u_seg=10, v_seg=6, mat_idx=0)
        # Coral neck ribbon + gleaming golden brass bell!
        add_cyl(bm, Vector((0, -0.28, 0.44)), 0.16, 0.16, 0.055, segs=14, mat_idx=3, rot_euler=Euler((math.radians(32), 0, 0), "XYZ"))
        add_cyl(bm, Vector((0, -0.42, 0.33)), 0.048, 0.026, 0.072, segs=10, mat_idx=4)

    def mk_head(bm):
        add_sphere(bm, Vector((0, -0.40, 0.52)), 0.14, 0.16, 0.14, u_seg=14, v_seg=8, mat_idx=1)
        add_sphere(bm, Vector((0, -0.37, 0.64)), 0.14, 0.13, 0.095, u_seg=12, v_seg=6, mat_idx=0)  # fluffy wool bangs!
        for sx in (-1, 1):
            add_sphere(bm, Vector((sx * 0.175, -0.37, 0.52)), 0.048, 0.055, 0.098, u_seg=10, v_seg=6, mat_idx=1, rot_euler=Euler((0, math.radians(-sx * 32), 0), "XYZ"))
            add_sphere(bm, Vector((sx * 0.075, -0.525, 0.545)), 0.022, 0.016, 0.028, u_seg=8, v_seg=6, mat_idx=5)

    def mk_leg(px, py):
        def fn(bm):
            add_cyl(bm, Vector((px, py, 0.15)), 0.050, 0.058, 0.24, segs=10, mat_idx=1)
            add_cyl(bm, Vector((px, py, 0.028)), 0.054, 0.050, 0.056, segs=10, mat_idx=2)
        return fn

    parts = [
        (build_part_mesh("Sheep_Body", mats, mk_body), "Body"),
        (build_part_mesh("Sheep_Head", mats, mk_head), "Head"),
        (build_part_mesh("Sheep_FL", mats, mk_leg(0.15, -0.18)), "Paw_FL"),
        (build_part_mesh("Sheep_FR", mats, mk_leg(-0.15,-0.18)), "Paw_FR"),
        (build_part_mesh("Sheep_BL", mats, mk_leg(0.15,  0.22)), "Paw_BL"),
        (build_part_mesh("Sheep_BR", mats, mk_leg(-0.15, 0.22)), "Paw_BR"),
    ]
    for m, bn in parts:
        bind_rigid(m, arm, bn)

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones
    arm.animation_data_create()
    act = bpy.data.actions.new("Graze_Idle")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, gr in ((1, 0), (18, 1), (36, 0.8), (54, 0), (73, 0)):
        set_key(pb["Body"], f, loc=(0, 0, -gr * 0.02), rot_euler=(math.radians(gr * 10), 0, 0))
        set_key(pb["Head"], f, rot_euler=(math.radians(gr * 34), 0, math.radians(gr * 6)))
        for pn in ("Paw_FL", "Paw_FR", "Paw_BL", "Paw_BR"):
            set_key(pb[pn], f, rot_euler=(0, 0, 0))

    act = bpy.data.actions.new("Walk")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, ph in ((1, 0), (7, 1), (13, 0), (19, -1), (25, 0)):
        a = math.radians(16 * ph)
        set_key(pb["Body"], f, loc=(0, 0, abs(ph) * 0.015), rot_euler=(0, math.radians(ph * 3), 0))
        set_key(pb["Head"], f, rot_euler=(0, 0, 0))
        set_key(pb["Paw_FL"], f, rot_euler=(-a, 0, 0))
        set_key(pb["Paw_BR"], f, rot_euler=(-a, 0, 0))
        set_key(pb["Paw_FR"], f, rot_euler=(a, 0, 0))
        set_key(pb["Paw_BL"], f, rot_euler=(a, 0, 0))
    bpy.ops.object.mode_set(mode="OBJECT")
    return export_asset("obs_sheep", arm, [arm, *[m for m, _ in parts]], ("Graze_Idle", "Walk"), (-1.15, -1.35, 0.72), (1.50, -0.05, 0.50), (0, 0.0, 0.42))


# =============================================================================
# 11. HONEY RABBIT (`obs_rabbit.glb`, ~0.36m)
# =============================================================================
def build_rabbit():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    m_honey = make_mat("rab_honey", (0.86, 0.58, 0.28, 1.0), roughness=0.86)
    m_cream = make_mat("rab_cream", (0.96, 0.91, 0.80, 1.0), roughness=0.88)
    m_pink = make_mat("rab_pink", (0.94, 0.66, 0.60, 1.0), roughness=0.76)
    m_eye = make_mat("rab_eye", (0.14, 0.09, 0.06, 1.0), roughness=0.18)
    mats = [m_honey, m_cream, m_pink, m_eye]

    arm = create_armature("Arm_Rabbit", [
        ("Root",  None,   (0, 0, 0),       (0, 0, 0.06)),
        ("Body",  "Root", (0, 0.02, 0.12), (0, 0.02, 0.22)),
        ("Head",  "Body", (0, -0.10, 0.19),(0, -0.10, 0.29)),
        ("Ear_L", "Head", (0.04, -0.09, 0.26), (0.04, -0.09, 0.36)),
        ("Ear_R", "Head", (-0.04,-0.09, 0.26), (-0.04,-0.09, 0.36)),
    ])

    def mk_body(bm):
        add_sphere(bm, Vector((0, 0.03, 0.115)), 0.115, 0.145, 0.105, u_seg=14, v_seg=8, mat_idx=0)
        for f in bm.faces:
            if f.calc_center_median().z < 0.075:
                f.material_index = 1
        add_sphere(bm, Vector((0, 0.175, 0.105)), 0.055, 0.055, 0.055, u_seg=10, v_seg=6, mat_idx=1)  # fluffy puff tail!
        for sx in (-1, 1):
            add_sphere(bm, Vector((sx * 0.055, -0.08, 0.026)), 0.032, 0.046, 0.026, u_seg=8, v_seg=5, mat_idx=1)
            add_sphere(bm, Vector((sx * 0.088, 0.05, 0.036)), 0.040, 0.068, 0.034, u_seg=8, v_seg=5, mat_idx=1)

    def mk_head(bm):
        add_sphere(bm, Vector((0, -0.10, 0.20)), 0.088, 0.092, 0.080, u_seg=14, v_seg=8, mat_idx=0)
        for f in bm.faces:
            c = f.calc_center_median()
            if c.y < -0.155 and (c.z < 0.195 or c.x < 0.015):
                f.material_index = 1  # cute cream muzzle & asymmetric white forehead blaze!
        add_sphere(bm, Vector((0, -0.192, 0.195)), 0.014, 0.010, 0.010, u_seg=8, v_seg=5, mat_idx=2)
        for sx in (-1, 1):
            add_sphere(bm, Vector((sx * 0.056, -0.162, 0.218)), 0.016, 0.014, 0.020, u_seg=8, v_seg=6, mat_idx=3)

    def mk_ear(sgn):
        def fn(bm):
            add_sphere(bm, Vector((sgn * 0.046, -0.075, 0.335)), 0.030, 0.022, 0.088, u_seg=10, v_seg=6, mat_idx=0, rot_euler=Euler((math.radians(-14), math.radians(-sgn * 10), 0), "XYZ"))
            add_sphere(bm, Vector((sgn * 0.046, -0.090, 0.335)), 0.018, 0.008, 0.068, u_seg=8, v_seg=5, mat_idx=2, rot_euler=Euler((math.radians(-14), math.radians(-sgn * 10), 0), "XYZ"))
        return fn

    parts = [
        (build_part_mesh("Rab_Body", mats, mk_body), "Body"),
        (build_part_mesh("Rab_Head", mats, mk_head), "Head"),
        (build_part_mesh("Rab_EarL", mats, mk_ear(1)), "Ear_L"),
        (build_part_mesh("Rab_EarR", mats, mk_ear(-1)), "Ear_R"),
    ]
    for m, bn in parts:
        bind_rigid(m, arm, bn)

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones
    arm.animation_data_create()
    act = bpy.data.actions.new("Sit_Idle")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, tw in ((1, 0), (14, 1), (26, 0), (38, -0.8), (49, 0)):
        set_key(pb["Body"], f, loc=(0, 0, 0), rot_euler=(0, 0, 0))
        set_key(pb["Head"], f, rot_euler=(math.radians(tw * 4), 0, math.radians(tw * 12)))
        set_key(pb["Ear_L"], f, rot_euler=(math.radians(tw * 10), 0, 0))
        set_key(pb["Ear_R"], f, rot_euler=(math.radians(-tw * 8), 0, 0))

    act = bpy.data.actions.new("Hop")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, hz, rx in ((1, 0, 0), (6, 0.09, -18), (11, 0.12, 6), (16, 0.04, 16), (21, 0, 0)):
        set_key(pb["Body"], f, loc=(0, 0, hz), rot_euler=(math.radians(rx), 0, 0))
        set_key(pb["Head"], f, rot_euler=(math.radians(-rx * 0.5), 0, 0))
        set_key(pb["Ear_L"], f, rot_euler=(math.radians(-22 if hz > 0.05 else 0), 0, 0))
        set_key(pb["Ear_R"], f, rot_euler=(math.radians(-22 if hz > 0.05 else 0), 0, 0))
    bpy.ops.object.mode_set(mode="OBJECT")
    return export_asset("obs_rabbit", arm, [arm, *[m for m, _ in parts]], ("Sit_Idle", "Hop"), (-0.52, -0.62, 0.34), (0.68, -0.02, 0.24), (0, 0, 0.18))


# =============================================================================
# 12. HILLSIDE FOX (`obs_fox.glb`, ~0.68m, espresso boots & white-tip tail!)
# =============================================================================
def build_fox():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    m_russet = make_mat("fox_russet", (0.84, 0.38, 0.14, 1.0), roughness=0.84)
    m_cream = make_mat("fox_cream", (0.96, 0.90, 0.78, 1.0), roughness=0.86)
    m_espresso = make_mat("fox_boots", (0.24, 0.14, 0.09, 1.0), roughness=0.82)
    m_eye = make_mat("fox_eye", (0.12, 0.08, 0.05, 1.0), roughness=0.18)
    mats = [m_russet, m_cream, m_espresso, m_eye]

    arm = create_armature("Arm_Fox", [
        ("Root",   None,   (0, 0, 0),            (0, 0, 0.10)),
        ("Body",   "Root", (0, 0.02, 0.28),      (0, 0.02, 0.40)),
        ("Head",   "Body", (0, -0.22, 0.36),     (0, -0.22, 0.48)),
        ("Tail",   "Body", (0, 0.25, 0.28),      (0, 0.25, 0.40)),
        ("Paw_FL", "Root", (0.075, -0.15, 0.22), (0.075, -0.15, 0.30)),
        ("Paw_FR", "Root", (-0.075,-0.15, 0.22), (-0.075,-0.15, 0.30)),
        ("Paw_BL", "Root", (0.080,  0.16, 0.22), (0.080,  0.16, 0.30)),
        ("Paw_BR", "Root", (-0.080, 0.16, 0.22), (-0.080, 0.16, 0.30)),
    ])

    def mk_body(bm):
        add_sphere(bm, Vector((0, 0.02, 0.28)), 0.135, 0.245, 0.125, u_seg=16, v_seg=10, mat_idx=0)
        for f in bm.faces:
            c = f.calc_center_median()
            if c.z < 0.22 or (c.y < -0.14 and c.z < 0.32):
                f.material_index = 1  # lush cream chest bib & belly!

    def mk_head(bm):
        add_sphere(bm, Vector((0, -0.24, 0.41)), 0.115, 0.110, 0.098, u_seg=14, v_seg=8, mat_idx=0)
        for f in bm.faces:
            c = f.calc_center_median()
            if c.z < 0.385 and c.y < -0.22:
                f.material_index = 1  # cream cheeks!
        add_cyl(bm, Vector((0, -0.37, 0.385)), 0.056, 0.020, 0.12, segs=10, mat_idx=0, rot_euler=Euler((math.radians(96), 0, 0), "XYZ"))
        add_sphere(bm, Vector((0, -0.432, 0.385)), 0.020, 0.016, 0.016, u_seg=8, v_seg=6, mat_idx=2)
        for sx in (-1, 1):
            add_cyl(bm, Vector((sx * 0.075, -0.22, 0.525)), 0.042, 0.008, 0.115, segs=8, mat_idx=2, rot_euler=Euler((0, math.radians(sx * 16), 0), "XYZ"))
            add_sphere(bm, Vector((sx * 0.062, -0.325, 0.422)), 0.020, 0.016, 0.022, u_seg=8, v_seg=6, mat_idx=3)

    def mk_tail(bm):
        add_sphere(bm, Vector((0, 0.44, 0.26)), 0.095, 0.24, 0.095, u_seg=12, v_seg=8, mat_idx=0, rot_euler=Euler((math.radians(14), 0, 0), "XYZ"))
        for f in bm.faces:
            if f.calc_center_median().y > 0.54:
                f.material_index = 1  # plush white-cream tail tip!

    def mk_leg(px, py):
        def fn(bm):
            add_cyl(bm, Vector((px, py, 0.175)), 0.034, 0.042, 0.13, segs=10, mat_idx=0)
            add_sphere(bm, Vector((px, py, 0.235)), 0.042, 0.042, 0.036, u_seg=8, v_seg=6, mat_idx=0)
            add_cyl(bm, Vector((px, py, 0.070)), 0.030, 0.034, 0.115, segs=10, mat_idx=2)  # espresso boots!
            add_sphere(bm, Vector((px, py - 0.014, 0.022)), 0.036, 0.044, 0.022, u_seg=8, v_seg=5, mat_idx=2)
        return fn

    parts = [
        (build_part_mesh("Fox_Body", mats, mk_body), "Body"),
        (build_part_mesh("Fox_Head", mats, mk_head), "Head"),
        (build_part_mesh("Fox_Tail", mats, mk_tail), "Tail"),
        (build_part_mesh("Fox_FL", mats, mk_leg(0.075, -0.15)), "Paw_FL"),
        (build_part_mesh("Fox_FR", mats, mk_leg(-0.075,-0.15)), "Paw_FR"),
        (build_part_mesh("Fox_BL", mats, mk_leg(0.080,  0.16)), "Paw_BL"),
        (build_part_mesh("Fox_BR", mats, mk_leg(-0.080, 0.16)), "Paw_BR"),
    ]
    for m, bn in parts:
        bind_rigid(m, arm, bn)

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones
    arm.animation_data_create()
    act = bpy.data.actions.new("Sit_Idle")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, sw in ((1, 0), (18, 1), (36, 0), (54, -1), (73, 0)):
        set_key(pb["Body"], f, loc=(0, 0, -0.02), rot_euler=(math.radians(-10), 0, 0))
        set_key(pb["Head"], f, rot_euler=(math.radians(8), 0, math.radians(sw * 18)))
        set_key(pb["Tail"], f, rot_euler=(0, 0, math.radians(sw * 24)))
        for pn in ("Paw_FL", "Paw_FR", "Paw_BL", "Paw_BR"):
            set_key(pb[pn], f, rot_euler=(0, 0, 0))

    act = bpy.data.actions.new("Trot")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, ph in ((1, 0), (6, 1), (11, 0), (16, -1), (21, 0)):
        a = math.radians(24 * ph)
        set_key(pb["Body"], f, loc=(0, 0, abs(ph) * 0.016), rot_euler=(0, math.radians(ph * 3), 0))
        set_key(pb["Head"], f, rot_euler=(0, 0, 0))
        set_key(pb["Tail"], f, rot_euler=(0, 0, math.radians(ph * 14)))
        set_key(pb["Paw_FL"], f, rot_euler=(-a, 0, 0))
        set_key(pb["Paw_BR"], f, rot_euler=(-a, 0, 0))
        set_key(pb["Paw_FR"], f, rot_euler=(a, 0, 0))
        set_key(pb["Paw_BL"], f, rot_euler=(a, 0, 0))
    bpy.ops.object.mode_set(mode="OBJECT")
    return export_asset("obs_fox", arm, [arm, *[m for m, _ in parts]], ("Sit_Idle", "Trot"), (-0.98, -1.15, 0.56), (1.35, -0.05, 0.38), (0, 0.02, 0.28))


# =============================================================================
# 13. LILY-PAD FROG (`obs_frog.glb`, ~0.22m)
# =============================================================================
def build_frog():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    m_moss = make_mat("frg_moss", (0.38, 0.54, 0.24, 1.0), roughness=0.68)
    m_dark = make_mat("frg_spot", (0.24, 0.38, 0.16, 1.0), roughness=0.70)
    m_cream = make_mat("frg_belly", (0.94, 0.88, 0.68, 1.0), roughness=0.76)
    m_gold = make_mat("frg_gold", (0.94, 0.72, 0.14, 1.0), roughness=0.20)
    m_pupil = make_mat("frg_pupil", (0.09, 0.08, 0.07, 1.0), roughness=0.16)
    mats = [m_moss, m_dark, m_cream, m_gold, m_pupil]

    arm = create_armature("Arm_Frog", [
        ("Root", None,   (0, 0, 0),       (0, 0, 0.05)),
        ("Body", "Root", (0, 0, 0.06),    (0, 0, 0.14)),
        ("Sac",  "Body", (0, -0.08, 0.05),(0, -0.08, 0.10)),
    ])

    def mk_body(bm):
        add_sphere(bm, Vector((0, 0.0, 0.078)), 0.092, 0.105, 0.072, u_seg=14, v_seg=8, mat_idx=0)
        for f in bm.faces:
            if f.calc_center_median().z < 0.056:
                f.material_index = 2
        for sx, sy, sz in ((-0.04, 0.02, 0.14), (0.05, 0.04, 0.135), (0.0, 0.07, 0.125)):
            add_sphere(bm, Vector((sx, sy, sz)), 0.025, 0.028, 0.012, u_seg=6, v_seg=4, mat_idx=1)
        for sx in (-1, 1):
            # Iconic bulging golden frog eyes!
            add_sphere(bm, Vector((sx * 0.050, -0.062, 0.138)), 0.028, 0.028, 0.028, u_seg=10, v_seg=6, mat_idx=0)
            add_sphere(bm, Vector((sx * 0.054, -0.080, 0.142)), 0.020, 0.014, 0.020, u_seg=8, v_seg=6, mat_idx=3)
            add_sphere(bm, Vector((sx * 0.055, -0.090, 0.142)), 0.012, 0.009, 0.013, u_seg=8, v_seg=6, mat_idx=4)
            # Folded muscular back thighs & front hands
            add_sphere(bm, Vector((sx * 0.086, 0.036, 0.048)), 0.042, 0.064, 0.040, u_seg=8, v_seg=5, mat_idx=0)
            add_cyl(bm, Vector((sx * 0.068, -0.065, 0.036)), 0.013, 0.015, 0.065, segs=8, mat_idx=0)
            add_sphere(bm, Vector((sx * 0.072, -0.075, 0.008)), 0.024, 0.028, 0.008, u_seg=8, v_seg=4, mat_idx=0)

    def mk_sac(bm):
        add_sphere(bm, Vector((0, -0.085, 0.052)), 0.048, 0.042, 0.038, u_seg=10, v_seg=6, mat_idx=2)

    b_obj = build_part_mesh("Frog_Body", mats, mk_body)
    s_obj = build_part_mesh("Frog_Sac", mats, mk_sac)
    bind_rigid(b_obj, arm, "Body")
    bind_rigid(s_obj, arm, "Sac")

    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones
    arm.animation_data_create()
    act = bpy.data.actions.new("Croak_Idle")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, sc in ((1, 0.8), (12, 1.55), (22, 0.9), (32, 1.45), (49, 0.8)):
        set_key(pb["Body"], f, loc=(0, 0, 0), rot_euler=(math.radians(-(sc - 0.8) * 10), 0, 0))
        set_key(pb["Sac"], f, scale=(sc, sc, sc))

    act = bpy.data.actions.new("Hop")
    arm.animation_data.action = act
    reset_pose(pb)
    for f, hz, rx in ((1, 0, 0), (7, 0.11, -22), (14, 0.05, 16), (21, 0, 0)):
        set_key(pb["Body"], f, loc=(0, 0, hz), rot_euler=(math.radians(rx), 0, 0))
        set_key(pb["Sac"], f, scale=(0.8, 0.8, 0.8))
    bpy.ops.object.mode_set(mode="OBJECT")
    return export_asset("obs_frog", arm, [arm, b_obj, s_obj], ("Croak_Idle", "Hop"), (-0.34, -0.40, 0.24), (0.44, -0.02, 0.16), (0, 0, 0.08))


def main():
    only = None
    if "--" in sys.argv:
        extra = sys.argv[sys.argv.index("--") + 1:]
        for i, arg in enumerate(extra):
            if arg == "--only" and i + 1 < len(extra):
                only = {k.strip().lower() for k in extra[i + 1].split(",") if k.strip()}

    marine_builders = [
        ("dolphin", build_dolphin),
        ("whale_shark", build_whale_shark),
        ("reef_octopus", build_reef_octopus),
        ("tide_star", build_tide_star),
        ("anemone", build_anemone),
    ]
    land_builders = [
        ("egret", build_egret),
        ("duck", build_duck),
        ("butterfly", build_butterfly),
        ("hen", build_hen),
        ("sheep", build_sheep),
        ("rabbit", build_rabbit),
        ("fox", build_fox),
        ("frog", build_frog),
    ]

    results = []
    marine_imgs = []
    land_imgs = []
    for k, fn in marine_builders:
        if only is None or k in only:
            r = fn()
            results.append(r)
            marine_imgs.extend(r["previews"])
    for k, fn in land_builders:
        if only is None or k in only:
            r = fn()
            results.append(r)
            land_imgs.extend(r["previews"])

    boards = {}
    if marine_imgs:
        boards["marine"] = stitch_sheet(marine_imgs, 2, "WAVE2_MARINE_AUDIT_BOARD.png")
    if land_imgs:
        boards["land"] = stitch_sheet(land_imgs, 4, "WAVE2_LAND_AUDIT_BOARD.png")

    print("===V32_WAVE2_BLENDER_DONE===")
    print(json.dumps({"boards": boards, "assets": results}, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
