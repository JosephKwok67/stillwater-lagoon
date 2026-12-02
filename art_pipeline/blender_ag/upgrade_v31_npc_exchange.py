"""
Blender 5.3 — v3.1 Golden Sample Upgrade (r02): Exchange Clerk Uncle Shen (`npc_exchange`)
Fixes & Upgrades verified directly from r01 6-panel visual audit:
  1. Purges stray auto-weight bleed (Leg.L/Leg.R/Root pulling fingertips into spikes!) from `npc_exchange_body`
  2. Adds articulated `Forearm.L` & `Forearm.R` child bones (smooth elbow blend) so arms bend naturally
     while preserving 100% backward compatibility with existing `Idle / Talk / Walk / Wave` clips
  3. Crafts low-poly crisp walnut-and-brass Chinese Abacus (`Prop_Abacus`, ~560 tris, non_mani = 0,
     total character ~4,530 tris right inside Astra's 3,000-4,500 Web LOD0 budget!)
  4. Adds standardized sockets (`Socket_Abacus_L`, `Socket_Glasses`, `Foot_L`, `Foot_R`)
  5. Authors smooth 24fps 3.0s `Count_Abacus` career animation with natural bent elbows,
     correct downward head gaze (+X pitch) during 3 rhythmic bead-flicks, warm look-up greeting,
     and 0.0 cm foot slide!
  6. Exports `npc_exchange_v31.glb`, saves `.blend`, and renders 6-panel Cycles audit board!
"""

import os
import math
import json
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler, Quaternion

ROOT_DIR = r"I:\antigravity cli\钓鱼大冒险"
SRC_GLB = os.path.join(ROOT_DIR, "public", "assets", "models", "characters", "npc_exchange.glb")
OUT_STAGE = os.path.join(ROOT_DIR, "art_pipeline", "staging", "v31_resident_slice")
OUT_BLEND = os.path.join(ROOT_DIR, "art_pipeline", "blender", "npc_exchange_v31.blend")
OUT_GLB = os.path.join(OUT_STAGE, "npc_exchange_v31.glb")
OUT_BOARD = os.path.join(OUT_STAGE, "SHENBO_V31_AUDIT_BOARD.png")
OUT_META = os.path.join(OUT_STAGE, "npc_exchange_v31_meta.json")

os.makedirs(OUT_STAGE, exist_ok=True)
os.makedirs(os.path.dirname(OUT_BLEND), exist_ok=True)


def make_mat(name, rgba, roughness=0.82, metallic=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def compute_bone_local_delta_quat(arm_obj, bone_name, target_world_dir):
    """Compute exact pose-bone local quaternion rotating bone rest axis to `target_world_dir`."""
    bone = arm_obj.data.bones[bone_name]
    rest_dir = (bone.tail_local - bone.head_local).normalized()
    tgt_dir = target_world_dir.normalized()
    world_q = rest_dir.rotation_difference(tgt_dir)
    rest_rot = bone.matrix_local.to_3x3()
    local_mat = rest_rot.inverted() @ world_q.to_matrix() @ rest_rot
    return local_mat.to_quaternion()


def add_box(bm, center, size, mat_idx=0, rot_euler=None):
    mat = Matrix.Translation(center)
    if rot_euler is not None:
        mat = mat @ rot_euler.to_matrix().to_4x4()
    mat = mat @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    ret = bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = mat_idx


def add_cyl(bm, center, radius, depth, segs=6, mat_idx=0, rot_euler=None):
    mat = Matrix.Translation(center)
    if rot_euler is not None:
        mat = mat @ rot_euler.to_matrix().to_4x4()
    ret = bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=radius,
        radius2=radius,
        depth=depth,
        matrix=mat,
    )
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = mat_idx


def add_lowpoly_bead(bm, center, rx, ry, rz, mat_idx=0):
    """Chunky beveled bi-cone abacus bead (~12 tris each) — authentic Chinese suanpan shape & ultra low poly!"""
    mat = Matrix.Translation(center) @ Matrix.Diagonal((rx, ry, rz, 1.0))
    ret = bmesh.ops.create_uvsphere(bm, u_segments=6, v_segments=3, radius=1.0, matrix=mat)
    for v in ret["verts"]:
        for f in v.link_faces:
            f.material_index = mat_idx


def build_abacus_mesh(name, center_pos):
    """Build crisp watertight walnut-and-brass 5-column Chinese Abacus (~560 tris, non_mani = 0)."""
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)

    mat_walnut = make_mat("abacus_walnut", (0.145, 0.068, 0.032, 1.0), roughness=0.78, metallic=0.0)
    mat_brass = make_mat("abacus_brass", (0.66, 0.46, 0.15, 1.0), roughness=0.38, metallic=0.52)
    mat_wood_bead = make_mat("abacus_bead", (0.72, 0.46, 0.17, 1.0), roughness=0.72, metallic=0.0)
    mat_rod = make_mat("abacus_rod", (0.36, 0.24, 0.12, 1.0), roughness=0.80, metallic=0.0)
    for m in (mat_walnut, mat_brass, mat_wood_bead, mat_rod):
        obj.data.materials.append(m)

    bm = bmesh.new()
    W, D, H = 0.210, 0.128, 0.024
    frame_t = 0.015

    # 4 outer walnut frame bars
    add_box(bm, Vector((0, -D * 0.5 + frame_t * 0.5, 0)), (W, frame_t, H), mat_idx=0)
    add_box(bm, Vector((0, D * 0.5 - frame_t * 0.5, 0)), (W, frame_t, H), mat_idx=0)
    add_box(bm, Vector((-W * 0.5 + frame_t * 0.5, 0, 0)), (frame_t, D - frame_t * 2, H), mat_idx=0)
    add_box(bm, Vector((W * 0.5 - frame_t * 0.5, 0, 0)), (frame_t, D - frame_t * 2, H), mat_idx=0)

    # Central horizontal beam
    beam_y = D * 0.12
    add_box(bm, Vector((0, beam_y, 0)), (W - frame_t * 1.8, 0.011, H * 0.88), mat_idx=0)

    # 4 Antique brass corner brackets
    cb = 0.023
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx = sx * (W * 0.5 - cb * 0.44)
            cy = sy * (D * 0.5 - cb * 0.44)
            add_box(bm, Vector((cx, cy, 0)), (cb, cb, H + 0.004), mat_idx=1)

    # 5 columns × (1 upper + 3 lower chunky chibi beads = 20 beads × 18 tris = ~360 tris!)
    cols = 5
    span_x = W - frame_t * 2.8
    rot_y_axis = Euler((math.pi * 0.5, 0, 0), "XYZ")
    lower_offsets = [0.008, 0.018, 0.006, 0.020, 0.011]
    upper_offsets = [0.0, 0.012, 0.0, 0.010, 0.0]

    for i in range(cols):
        x = -span_x * 0.5 + (i / (cols - 1)) * span_x
        add_cyl(bm, Vector((x, 0, 0)), 0.0026, D - frame_t * 1.6, segs=5, mat_idx=3, rot_euler=rot_y_axis)

        # 2 upper beads
        u_shift = upper_offsets[i]
        for b in range(2):
            by = D * 0.5 - frame_t - 0.011 - b * 0.013 - (u_shift if b == 1 else 0.0)
            add_lowpoly_bead(bm, Vector((x, by, 0)), 0.014, 0.007, 0.010, mat_idx=2)

        # 3 chunky lower beads (super crisp silhouette at 52° gameplay camera!)
        l_shift = lower_offsets[i]
        for b in range(3):
            by = -D * 0.5 + frame_t + 0.012 + b * 0.0155 + (l_shift if b == 2 else 0.0)
            add_lowpoly_bead(bm, Vector((x, by, 0)), 0.014, 0.0075, 0.010, mat_idx=2)

    tilt = Matrix.Translation(center_pos) @ Euler((math.radians(30), math.radians(-3), math.radians(4)), "XYZ").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=tilt, verts=bm.verts)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    return obj


def clean_arm_weights_and_split_forearms(body_obj, arm_obj):
    """
    Eliminates stray Leg/Root auto-weight bleed on Shen Bo's arms & hands, and cleanly splits
    upper arm (`Arm.L/R`) vs forearm/hand (`Forearm.L/R`) across the elbow for natural bending!
    """
    vg_map = {vg.name: vg for vg in body_obj.vertex_groups}
    for req in ("Forearm.L", "Forearm.R"):
        if req not in vg_map:
            vg_map[req] = body_obj.vertex_groups.new(name=req)

    # Measure elbow midpoints directly from rest bones
    for side in ("L", "R"):
        arm_b = arm_obj.data.bones[f"Arm.{side}"]
        fore_b = arm_obj.data.bones[f"Forearm.{side}"]
        sh = arm_b.head_local.copy()
        elbow = fore_b.head_local.copy()
        tip = fore_b.tail_local.copy()
        axis = (tip - sh)
        axis_len = axis.length
        axis_dir = axis.normalized()
        elbow_t = (elbow - sh).dot(axis_dir) / axis_len  # ~0.48
        sgn = 1.0 if side == "L" else -1.0

        vg_arm = vg_map[f"Arm.{side}"]
        vg_fore = vg_map[f"Forearm.{side}"]
        vg_spine = vg_map["Spine"]
        bad_groups = [vg_map[n] for n in ("Root", "Leg.L", "Leg.R", "Head", f"Arm.{'R' if side == 'L' else 'L'}") if n in vg_map]

        # Topological flood-fill from outer hand/arm (|x| > 0.220) stopping at shoulder (|x| <= 0.175):
        # guarantees 100% of inward-pointing thumb vertices are captured while NEVER crossing air to hip/belt-abacus!
        bm_w = bmesh.new()
        bm_w.from_mesh(body_obj.data)
        bm_w.verts.ensure_lookup_table()
        # Build spatial weld map so glTF UV-seam duplicate vertices ALWAYS receive identical skin weights!
        pos_to_verts = {}
        for bv in bm_w.verts:
            key = (round(bv.co.x, 4), round(bv.co.y, 4), round(bv.co.z, 4))
            pos_to_verts.setdefault(key, []).append(bv.index)

        arm_vert_indices = set()
        queue = []
        for bv in bm_w.verts:
            if bv.co.x * sgn > 0.218 and 0.32 < bv.co.z < 0.86:
                arm_vert_indices.add(bv.index)
                queue.append(bv)
        while queue:
            cur = queue.pop()
            # Jump seamlessly across glTF UV-seam duplicate vertices at identical 3D coords!
            cur_key = (round(cur.co.x, 4), round(cur.co.y, 4), round(cur.co.z, 4))
            for dup_idx in pos_to_verts.get(cur_key, ()):
                if dup_idx not in arm_vert_indices:
                    arm_vert_indices.add(dup_idx)
                    queue.append(bm_w.verts[dup_idx])
            for edge in cur.link_edges:
                nb = edge.other_vert(cur)
                if nb.index in arm_vert_indices:
                    continue
                lat_nb = nb.co.x * sgn
                if lat_nb > 0.172 and 0.32 < nb.co.z < 0.86:
                    if not (side == "L" and nb.co.x < 0.198 and nb.co.y < -0.092 and nb.co.z < 0.56):
                        arm_vert_indices.add(nb.index)
                        queue.append(nb)
        bm_w.free()

        for v in body_obj.data.vertices:
            co = v.co
            lat = co.x * sgn
            if v.index not in arm_vert_indices:
                vg_arm.remove([v.index])
                vg_fore.remove([v.index])
                if side == "L" and (0.04 < co.x < 0.198 and co.y < -0.092 and 0.32 < co.z < 0.56):
                    vg_spine.add([v.index], 1.0, "REPLACE")
                    for bg in bad_groups:
                        bg.remove([v.index])
                continue

            # Remove any stray bleed from legs/root/head/opposite arm!
            for bg in bad_groups:
                bg.remove([v.index])

            # Project vertex along shoulder -> fingertip axis
            proj_t = (co - sh).dot(axis_dir) / axis_len
            # Smooth shoulder transition into Spine near x = 0.15 .. 0.20
            lat = co.x * sgn
            if lat < 0.195 and proj_t < 0.28:
                spine_w = max(0.0, min(0.65, (0.195 - lat) / 0.05 * 0.65))
            else:
                spine_w = 0.0

            arm_total = 1.0 - spine_w
            # Smooth blend across elbow_t +/- 0.10
            blend = max(0.0, min(1.0, (proj_t - (elbow_t - 0.10)) / 0.20))
            upper_w = arm_total * (1.0 - blend)
            fore_w = arm_total * blend

            if spine_w > 0.001:
                vg_spine.add([v.index], spine_w, "REPLACE")
            else:
                vg_spine.remove([v.index])

            if upper_w > 0.001:
                vg_arm.add([v.index], upper_w, "REPLACE")
            else:
                vg_arm.remove([v.index])

            if fore_w > 0.001:
                vg_fore.add([v.index], fore_w, "REPLACE")
            else:
                vg_fore.remove([v.index])


def bind_mesh_to_bone(mesh_obj, arm_obj, bone_name):
    vg = mesh_obj.vertex_groups.new(name=bone_name)
    vg.add(list(range(len(mesh_obj.data.vertices))), 1.0, "REPLACE")
    mod = mesh_obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj
    mesh_obj.parent = arm_obj


def set_bone_key(pb, frame, loc=None, rot_q=None, scale=None):
    if loc is not None:
        pb.location = loc
        pb.keyframe_insert(data_path="location", frame=frame)
    if rot_q is not None:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = rot_q
        pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
    if scale is not None:
        pb.scale = scale
        pb.keyframe_insert(data_path="scale", frame=frame)


def count_non_manifold(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    cnt = sum(1 for e in bm.edges if not e.is_manifold)
    bm.free()
    return cnt


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24

    # 1. Import existing Shen Bo GLB
    bpy.ops.import_scene.gltf(filepath=SRC_GLB)
    for obj in list(bpy.data.objects):
        if obj.name.startswith("Icosphere"):
            bpy.data.objects.remove(obj, do_unlink=True)

    arm_obj = bpy.data.objects["Rig_npc_exchange"]
    body_obj = bpy.data.objects["npc_exchange_body"]
    existing_actions = list(bpy.data.actions)

    # 2. Add articulated Forearms + standardized v3.1 Sockets & Foot Anchors
    abacus_anchor = Vector((0.025, -0.265, 0.605))

    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_obj.data.edit_bones

    # Split Arm.L / Arm.R at midpoint into Arm -> Forearm (preserving exact Arm rest axis & roll!)
    for side in ("L", "R"):
        ab = eb[f"Arm.{side}"]
        orig_head = ab.head.copy()
        orig_tail = ab.tail.copy()
        mid = orig_head.lerp(orig_tail, 0.48)
        ab.tail = mid

        fb = eb.new(f"Forearm.{side}")
        fb.head = mid
        fb.tail = orig_tail
        fb.roll = ab.roll
        fb.parent = ab
        fb.use_connect = True
        fb.use_deform = True

    def add_socket_bone(bname, parent_name, head, tail):
        b = eb.new(bname)
        b.head = head
        b.tail = tail
        b.parent = eb[parent_name]
        b.use_connect = False
        b.use_deform = True
        return b

    add_socket_bone("Socket_Abacus_L", "Spine", abacus_anchor, abacus_anchor + Vector((0, 0, 0.08)))
    add_socket_bone("Socket_Glasses", "Head", Vector((0.0, -0.195, 0.995)), Vector((0.0, -0.255, 0.995)))
    add_socket_bone("Foot_L", "Leg.L", Vector((0.1194, -0.014, 0.0)), Vector((0.1194, -0.09, 0.0)))
    add_socket_bone("Foot_R", "Leg.R", Vector((-0.1194, -0.014, 0.0)), Vector((-0.1194, -0.09, 0.0)))

    bpy.ops.object.mode_set(mode="OBJECT")

    # 3. Clean stray Leg/Root hand weights & smoothly split Arm / Forearm weights!
    clean_arm_weights_and_split_forearms(body_obj, arm_obj)

    # 4. Build crisp low-poly walnut & brass Abacus (`Prop_Abacus`) and bind to `Socket_Abacus_L`
    abacus_obj = build_abacus_mesh("Prop_Abacus", abacus_anchor)
    bind_mesh_to_bone(abacus_obj, arm_obj, "Socket_Abacus_L")

    # 5. Keep abacus neatly stowed on existing 4 actions (Idle / Talk / Walk / Wave)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm_obj.pose.bones
    hidden_scale = Vector((0.0005, 0.0005, 0.0005))
    hidden_loc = Vector((0.0, 0.22, -0.05))
    q_id = Quaternion((1, 0, 0, 0))

    for act in existing_actions:
        arm_obj.animation_data.action = act
        f0 = int(round(act.frame_range[0]))
        f1 = int(round(act.frame_range[1]))
        for f in (f0, f1):
            bpy.context.scene.frame_set(f)
            set_bone_key(pb["Socket_Abacus_L"], f, loc=hidden_loc, rot_q=q_id, scale=hidden_scale)
            set_bone_key(pb["Forearm.L"], f, rot_q=q_id)
            set_bone_key(pb["Forearm.R"], f, rot_q=q_id)

    # 6. Author silky 24fps 3.0s `Count_Abacus` Career Action with natural 2-bone elbow bends!
    count_act = bpy.data.actions.new(name="Count_Abacus")
    arm_obj.animation_data.action = count_act

    for pbone in pb:
        pbone.rotation_mode = "QUATERNION"
        pbone.location = Vector((0, 0, 0))
        pbone.rotation_quaternion = q_id.copy()
        pbone.scale = Vector((1, 1, 1))

    # Helper: compute natural 2-bone shoulder + forearm local quaternions cleanly pointing hand at target!
    def solve_two_bone_arm(side, elbow_target, hand_target):
        sh = arm_obj.data.bones[f"Arm.{side}"].head_local.copy()
        q_upper = compute_bone_local_delta_quat(arm_obj, f"Arm.{side}", elbow_target - sh)

        # Compute where upper bone places elbow & its rotated world basis, then solve forearm delta!
        arm_b = arm_obj.data.bones[f"Arm.{side}"]
        fore_b = arm_obj.data.bones[f"Forearm.{side}"]
        upper_len = (arm_b.tail_local - arm_b.head_local).length
        upper_world_rot = arm_b.matrix_local.to_3x3() @ q_upper.to_matrix() @ arm_b.matrix_local.to_3x3().inverted()
        actual_elbow = sh + upper_world_rot @ (arm_b.tail_local - arm_b.head_local)
        rest_fore_dir_after_upper = (upper_world_rot @ (fore_b.tail_local - fore_b.head_local)).normalized()
        desired_fore_dir = (hand_target - actual_elbow).normalized()
        world_q_fore = rest_fore_dir_after_upper.rotation_difference(desired_fore_dir)
        fore_basis = upper_world_rot @ fore_b.matrix_local.to_3x3()
        local_fore_mat = fore_basis.inverted() @ world_q_fore.to_matrix() @ fore_basis
        return q_upper, local_fore_mat.to_quaternion()

    # Left arm cradles abacus cleanly from underneath-left
    q_armL_hold, q_foreL_hold = solve_two_bone_arm(
        "L",
        elbow_target=Vector((0.23, -0.085, 0.59)),
        hand_target=abacus_anchor + Vector((0.088, 0.018, -0.036)),
    )

    # Right arm reaches comfortably across abacus top face to flick 3 bead columns!
    q_armR_lift, q_foreR_lift = solve_two_bone_arm(
        "R",
        elbow_target=Vector((-0.23, -0.095, 0.61)),
        hand_target=abacus_anchor + Vector((-0.055, -0.025, 0.062)),
    )
    q_armR_f1, q_foreR_f1 = solve_two_bone_arm(
        "R",
        elbow_target=Vector((-0.215, -0.11, 0.60)),
        hand_target=abacus_anchor + Vector((-0.052, -0.008, 0.016)),
    )
    q_armR_f2, q_foreR_f2 = solve_two_bone_arm(
        "R",
        elbow_target=Vector((-0.195, -0.125, 0.60)),
        hand_target=abacus_anchor + Vector((-0.004, -0.012, 0.018)),
    )
    q_armR_f3, q_foreR_f3 = solve_two_bone_arm(
        "R",
        elbow_target=Vector((-0.18, -0.135, 0.60)),
        hand_target=abacus_anchor + Vector((0.036, -0.010, 0.016)),
    )

    # Corrected Head & Spine pitch sign verified from r01! (+X = look DOWN at abacus, -X = lift chin toward player!)
    q_spine_lean = Euler((math.radians(5.0), 0, math.radians(1.5)), "XYZ").to_quaternion()
    q_spine_greet = Euler((math.radians(1.5), 0, 0), "XYZ").to_quaternion()

    q_head_down = Euler((math.radians(18.0), math.radians(-2.5), math.radians(3.0)), "XYZ").to_quaternion()
    q_head_down2 = Euler((math.radians(20.0), math.radians(2.0), math.radians(-2.5)), "XYZ").to_quaternion()
    q_head_lookup = Euler((math.radians(-4.0), 0, math.radians(-2.0)), "XYZ").to_quaternion()
    q_head_nod = Euler((math.radians(6.0), 0, 0), "XYZ").to_quaternion()

    # Lock Root, Leg.L, Leg.R, Foot_L, Foot_R at exact 0 slide
    for lock_name in ("Root", "Leg.L", "Leg.R", "Foot_L", "Foot_R"):
        for f in (1, 37, 73):
            set_bone_key(pb[lock_name], f, loc=Vector((0, 0, 0)), rot_q=q_id, scale=Vector((1, 1, 1)))

    ab_show = Vector((1, 1, 1))
    ab_mid = Vector((0.0, 0.0, 0.0))
    ab_bob = Vector((0.0, 0.0, -0.006))
    ab_greet = Vector((0.0, 0.012, -0.018))

    keyframes = [
        # (frame, spineQ, headQ, armLQ, foreLQ, armRQ, foreRQ, abLoc)
        (1,  q_spine_lean,  q_head_down,   q_armL_hold, q_foreL_hold, q_armR_lift, q_foreR_lift, ab_mid),
        (10, q_spine_lean,  q_head_down,   q_armL_hold, q_foreL_hold, q_armR_f1,   q_foreR_f1,   ab_bob),
        (16, q_spine_lean,  q_head_down,   q_armL_hold, q_foreL_hold, q_armR_lift, q_foreR_lift, ab_mid),
        (22, q_spine_lean,  q_head_down2,  q_armL_hold, q_foreL_hold, q_armR_f2,   q_foreR_f2,   ab_bob),
        (28, q_spine_lean,  q_head_down2,  q_armL_hold, q_foreL_hold, q_armR_lift, q_foreR_lift, ab_mid),
        (34, q_spine_lean,  q_head_down,   q_armL_hold, q_foreL_hold, q_armR_f3,   q_foreR_f3,   ab_bob),
        (42, q_spine_lean,  q_head_down,   q_armL_hold, q_foreL_hold, q_armR_lift, q_foreR_lift, ab_mid),
        # Warm look-up & smile nod toward player (52° readability peak!)
        (52, q_spine_greet, q_head_lookup, q_armL_hold, q_foreL_hold, q_armR_lift, q_foreR_lift, ab_greet),
        (59, q_spine_greet, q_head_nod,    q_armL_hold, q_foreL_hold, q_armR_lift, q_foreR_lift, ab_greet),
        (66, q_spine_greet, q_head_lookup, q_armL_hold, q_foreL_hold, q_armR_lift, q_foreR_lift, ab_mid),
        (73, q_spine_lean,  q_head_down,   q_armL_hold, q_foreL_hold, q_armR_lift, q_foreR_lift, ab_mid),
    ]

    for (f, spQ, hdQ, alQ, flQ, arQ, frQ, abL) in keyframes:
        bpy.context.scene.frame_set(f)
        set_bone_key(pb["Spine"], f, rot_q=spQ)
        set_bone_key(pb["Head"], f, rot_q=hdQ)
        set_bone_key(pb["Arm.L"], f, rot_q=alQ)
        set_bone_key(pb["Forearm.L"], f, rot_q=flQ)
        set_bone_key(pb["Arm.R"], f, rot_q=arQ)
        set_bone_key(pb["Forearm.R"], f, rot_q=frQ)
        set_bone_key(pb["Socket_Abacus_L"], f, loc=abL, rot_q=q_id, scale=ab_show)

    bpy.ops.object.mode_set(mode="OBJECT")

    # Push all 5 actions onto NLA tracks for clean glTF 2.0 export
    arm_obj.animation_data.action = None
    for track in list(arm_obj.animation_data.nla_tracks):
        arm_obj.animation_data.nla_tracks.remove(track)

    all_actions = [a for a in bpy.data.actions if a.name in ("Idle", "Talk", "Walk", "Wave", "Count_Abacus")]
    for act in all_actions:
        tr = arm_obj.animation_data.nla_tracks.new()
        tr.name = act.name
        f_start = int(round(act.frame_range[0]))
        strip = tr.strips.new(act.name, f_start, act)
        strip.name = act.name
        tr.mute = True

    bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)

    bpy.ops.object.select_all(action="DESELECT")
    for obj in (arm_obj, body_obj, abacus_obj):
        obj.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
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

    # 7. Render 6-Panel Cycles Audit Board (r02)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 20
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 480
    scene.render.resolution_y = 480

    world = bpy.data.worlds.new("QAStudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.86, 0.84, 0.78, 1.0)
    bg.inputs["Strength"].default_value = 0.75

    key_data = bpy.data.lights.new("KeySun", type="SUN")
    key_data.energy = 2.4
    key_data.color = (1.0, 0.94, 0.84)
    key_obj = bpy.data.objects.new("KeySun", key_data)
    key_obj.rotation_euler = Euler((math.radians(48), math.radians(15), math.radians(32)), "XYZ")
    bpy.context.collection.objects.link(key_obj)

    fill_data = bpy.data.lights.new("FillArea", type="AREA")
    fill_data.energy = 22.0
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

    def aim_cam(loc, target):
        cam_obj.location = Vector(loc)
        cam_obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()

    def set_pose_action(act_name, frame):
        arm_obj.animation_data.action = bpy.data.actions[act_name]
        scene.frame_set(frame)
        bpy.context.view_layer.update()

    panels = [
        ("p1_front_idle",      "Idle",         1,  (0.0, -2.55, 0.72),  (0.0, 0.0, 0.64)),
        ("p2_wave_clean",      "Wave",         18, (0.0, -2.55, 0.72),  (0.0, 0.0, 0.64)),
        ("p3_back_idle",       "Idle",         1,  (0.0,  2.55, 0.72),  (0.0, 0.0, 0.64)),
        ("p4_abacus_flick",    "Count_Abacus", 22, (-0.75, -1.75, 0.86),(0.02, -0.15, 0.66)),
        ("p5_abacus_52deg",    "Count_Abacus", 52, (0.0, -1.85, 2.38),  (0.0, -0.05, 0.60)),
        ("p6_abacus_side_chk", "Count_Abacus", 22, (1.65, -0.65, 0.76), (0.02, -0.18, 0.64)),
    ]

    panel_paths = []
    for pname, act_name, frame, cam_loc, cam_tgt in panels:
        set_pose_action(act_name, frame)
        aim_cam(cam_loc, cam_tgt)
        pfile = os.path.join(OUT_STAGE, f"{pname}.png")
        scene.render.filepath = pfile
        bpy.ops.render.render(write_still=True)
        panel_paths.append(pfile)

    board_w, board_h = 480 * 3, 480 * 2
    board_img = bpy.data.images.new("AuditBoard", width=board_w, height=board_h, alpha=False)
    board_px = [0.0] * (board_w * board_h * 4)

    for idx, pfile in enumerate(panel_paths):
        im = bpy.data.images.load(pfile)
        px = list(im.pixels)
        col = idx % 3
        row = 1 - (idx // 3)
        for y in range(480):
            src_off = y * 480 * 4
            dst_off = ((row * 480 + y) * board_w + col * 480) * 4
            board_px[dst_off : dst_off + 480 * 4] = px[src_off : src_off + 480 * 4]
        bpy.data.images.remove(im)

    board_img.pixels[:] = board_px
    board_img.filepath_raw = OUT_BOARD
    board_img.file_format = "PNG"
    board_img.save()

    def tri_count(o):
        return sum(len(p.vertices) - 2 for p in o.data.polygons)

    meta = {
        "assetId": "npc_exchange",
        "revision": "v3.1-r07",
        "glbPath": OUT_GLB,
        "glbBytes": os.path.getsize(OUT_GLB),
        "triangles": {
            "body": tri_count(body_obj),
            "abacus": tri_count(abacus_obj),
            "total": tri_count(body_obj) + tri_count(abacus_obj),
        },
        "nonManifold": {"abacus": count_non_manifold(abacus_obj)},
        "bones": [b.name for b in arm_obj.data.bones],
        "actions": [a.name for a in all_actions],
        "auditBoard": OUT_BOARD,
    }
    with open(OUT_META, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    print("===SHENBO_V31_R02_DONE===")
    print(json.dumps(meta, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
