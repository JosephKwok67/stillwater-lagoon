"""
Blender 5.3 — v3.1 Remaining 3 Town Residents Upgrade:
  1. Aunt Mei (`npc_mayor`): Cream Parchment Charter Scroll + coral anchor wax seal (`Prop_CharterScroll`) + `Unroll_Charter`
  2. Captain Lei (`npc_harbormaster`): Collapsible Brass Spyglass (`Prop_Spyglass`) + `Scan_Horizon` (visor-clear!)
  3. Chef Xiao Man (`npc_chef`): Terracotta Fish-Embossed Chowder Pot (`Prop_SoupPot`) + Honey-Wood Ladle (`Prop_Ladle`) + `Stir_Soup` & `Serve_Soup`

Uses our battle-tested UV-seam-welded topological arm flood-fill + articulated `Forearm.L / Forearm.R`
so all 3 characters have ZERO finger/sleeve/skirt/coat spiking across Idle, Walk, Talk, Wave AND career clips!
Outputs `.blend`, staging `.glb`, metadata `.json`, and 6-panel Cycles audit boards for each character.
"""

import os
import math
import json
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler, Quaternion

ROOT_DIR = r"I:\antigravity cli\钓鱼大冒险"
CHAR_DIR = os.path.join(ROOT_DIR, "public", "assets", "models", "characters")
OUT_STAGE = os.path.join(ROOT_DIR, "art_pipeline", "staging", "v31_resident_slice")
OUT_BLEND_DIR = os.path.join(ROOT_DIR, "art_pipeline", "blender")
os.makedirs(OUT_STAGE, exist_ok=True)
os.makedirs(OUT_BLEND_DIR, exist_ok=True)


def make_mat(name, rgba, roughness=0.82, metallic=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def compute_bone_local_delta_quat(arm_obj, bone_name, target_world_dir):
    bone = arm_obj.data.bones[bone_name]
    rest_dir = (bone.tail_local - bone.head_local).normalized()
    tgt_dir = target_world_dir.normalized()
    world_q = rest_dir.rotation_difference(tgt_dir)
    rest_rot = bone.matrix_local.to_3x3()
    local_mat = rest_rot.inverted() @ world_q.to_matrix() @ rest_rot
    return local_mat.to_quaternion()


def solve_two_bone_arm(arm_obj, side, elbow_target, hand_target):
    sh = arm_obj.data.bones[f"Arm.{side}"].head_local.copy()
    q_upper = compute_bone_local_delta_quat(arm_obj, f"Arm.{side}", elbow_target - sh)
    arm_b = arm_obj.data.bones[f"Arm.{side}"]
    fore_b = arm_obj.data.bones[f"Forearm.{side}"]
    upper_world_rot = arm_b.matrix_local.to_3x3() @ q_upper.to_matrix() @ arm_b.matrix_local.to_3x3().inverted()
    actual_elbow = sh + upper_world_rot @ (arm_b.tail_local - arm_b.head_local)
    rest_fore_dir_after_upper = (upper_world_rot @ (fore_b.tail_local - fore_b.head_local)).normalized()
    desired_fore_dir = (hand_target - actual_elbow).normalized()
    world_q_fore = rest_fore_dir_after_upper.rotation_difference(desired_fore_dir)
    fore_basis = upper_world_rot @ fore_b.matrix_local.to_3x3()
    local_fore_mat = fore_basis.inverted() @ world_q_fore.to_matrix() @ fore_basis
    return q_upper, local_fore_mat.to_quaternion()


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


def tri_count(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def clean_arm_weights_and_split_forearms(body_obj, arm_obj, cid=""):
    """UV-seam-welded topological arm/hand flood-fill + smooth Arm/Forearm split."""
    vg_map = {vg.name: vg for vg in body_obj.vertex_groups}
    for req in ("Forearm.L", "Forearm.R"):
        if req not in vg_map:
            vg_map[req] = body_obj.vertex_groups.new(name=req)

    for side in ("L", "R"):
        arm_b = arm_obj.data.bones[f"Arm.{side}"]
        fore_b = arm_obj.data.bones[f"Forearm.{side}"]
        sh = arm_b.head_local.copy()
        elbow = fore_b.head_local.copy()
        tip = fore_b.tail_local.copy()
        axis = tip - sh
        axis_len = axis.length
        axis_dir = axis.normalized()
        elbow_t = (elbow - sh).dot(axis_dir) / axis_len
        sgn = 1.0 if side == "L" else -1.0
        sh_lat = abs(sh.x)

        vg_arm = vg_map[f"Arm.{side}"]
        vg_fore = vg_map[f"Forearm.{side}"]
        vg_spine = vg_map["Spine"]
        bad_groups = [
            vg_map[n]
            for n in ("Root", "Leg.L", "Leg.R", "Head", f"Arm.{'R' if side == 'L' else 'L'}")
            if n in vg_map
        ]

        def is_protected_torso_prop(co):
            # Captain Lei: peacoat hem (<0.54) has clean air gap at |x|=0.222..0.242 (L) & 0.215..0.250 (R);
            # left-hip leather spyglass holster hangs front-left (y<-0.055, z<0.57, x<0.242);
            # upper peacoat torso strictly |x|<0.205 (orig Arm weight < 0.10).
            if cid == "npc_harbormaster":
                if co.z < 0.54 and abs(co.x) < 0.225:
                    return True
                if side == "L" and co.x < 0.242 and co.y < -0.055 and co.z < 0.57:
                    return True
                if co.z < 0.65 and abs(co.x) < 0.205:
                    return True
            # Xiao Man: green A-line apron flares to |x|=0.206 below z=0.45 (hands are |x|>=0.216, z>=0.40);
            # apron waist (z<0.52) is |x|<=0.188; above z=0.52, vertices at |x|=0.164..0.185 are her inner forearm skin!
            if cid == "npc_chef":
                if co.z < 0.46 and abs(co.x) < 0.212:
                    return True
                if co.z < 0.52 and abs(co.x) < 0.188:
                    return True
                if co.z < 0.60 and abs(co.x) < 0.158:
                    return True
            return False

        bm_w = bmesh.new()
        bm_w.from_mesh(body_obj.data)
        bm_w.verts.ensure_lookup_table()
        pos_to_verts = {}
        for bv in bm_w.verts:
            key = (round(bv.co.x, 4), round(bv.co.y, 4), round(bv.co.z, 4))
            pos_to_verts.setdefault(key, []).append(bv.index)

        seed_lat = sh_lat + (0.072 if cid == "npc_harbormaster" else 0.058)
        stop_lat = sh_lat + (0.008 if cid == "npc_harbormaster" else 0.005)
        min_arm_z = (0.392 if cid == "npc_chef" else min(tip.z - 0.08, 0.36))
        max_arm_z = sh.z + 0.07

        arm_vert_indices = set()
        queue = []
        for bv in bm_w.verts:
            if bv.co.x * sgn > seed_lat and min_arm_z < bv.co.z < max_arm_z and not is_protected_torso_prop(bv.co):
                arm_vert_indices.add(bv.index)
                queue.append(bv)

        while queue:
            cur = queue.pop()
            cur_key = (round(cur.co.x, 4), round(cur.co.y, 4), round(cur.co.z, 4))
            for dup_idx in pos_to_verts.get(cur_key, ()):
                if dup_idx not in arm_vert_indices:
                    arm_vert_indices.add(dup_idx)
                    queue.append(bm_w.verts[dup_idx])
            for edge in cur.link_edges:
                nb = edge.other_vert(cur)
                if nb.index in arm_vert_indices:
                    continue
                if nb.co.x * sgn > stop_lat and min_arm_z < nb.co.z < max_arm_z and not is_protected_torso_prop(nb.co):
                    arm_vert_indices.add(nb.index)
                    queue.append(nb)
        bm_w.free()

        for v in body_obj.data.vertices:
            co = v.co
            lat = co.x * sgn
            if v.index not in arm_vert_indices:
                vg_arm.remove([v.index])
                vg_fore.remove([v.index])
                if is_protected_torso_prop(co):
                    vg_spine.add([v.index], 1.0, "REPLACE")
                    for bg in bad_groups:
                        bg.remove([v.index])
                continue

            for bg in bad_groups:
                bg.remove([v.index])

            proj_t = (co - sh).dot(axis_dir) / axis_len
            if lat < sh_lat + 0.032 and proj_t < 0.28:
                spine_w = max(0.0, min(0.65, ((sh_lat + 0.032) - lat) / 0.045 * 0.65))
            elif cid == "npc_harbormaster" and 0.54 <= co.z < 0.68 and lat < 0.242:
                # Smooth thick-wool peacoat underarm crease blend so inner sleeve folds naturally!
                spine_w = max(0.0, min(0.85, (0.242 - lat) / 0.038 * 0.85))
            else:
                spine_w = 0.0

            arm_total = 1.0 - spine_w
            if cid == "npc_harbormaster":
                # Start Forearm strictly below fused peacoat-elbow crease (z < 0.58) so Forearm bend NEVER pulls back-of-coat!
                blend = max(0.0, min(1.0, (proj_t - 0.56) / 0.22))
                if co.z >= 0.575 and lat < 0.265:
                    blend = 0.0
            else:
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

        # UV-seam-LOCKED Laplacian weight-smoothing for fused coat/blouse armpits (Lei & Xiao Man):
        # operates on unique welded 3D positions so UV-seam duplicates ALWAYS get IDENTICAL weights (0 seam cracks!).
        if cid in ("npc_harbormaster", "npc_chef"):
            bm_s = bmesh.new()
            bm_s.from_mesh(body_obj.data)
            bm_s.verts.ensure_lookup_table()
            pmap = {}
            v_to_key = {}
            for bv in bm_s.verts:
                k = (round(bv.co.x, 4), round(bv.co.y, 4), round(bv.co.z, 4))
                pmap.setdefault(k, []).append(bv.index)
                v_to_key[bv.index] = k

            key_nbrs = {k: set() for k in pmap}
            for bv in bm_s.verts:
                ka = v_to_key[bv.index]
                for e in bv.link_edges:
                    kb = v_to_key[e.other_vert(bv).index]
                    if kb != ka:
                        key_nbrs[ka].add(kb)
                        key_nbrs[kb].add(ka)
            bm_s.free()

            def get_w(vg, vi):
                try:
                    return vg.weight(vi)
                except RuntimeError:
                    return 0.0

            z_lo = 0.555 if cid == "npc_harbormaster" else 0.535
            z_hi = sh.z + 0.04
            lat_lo = sh_lat - 0.025
            lat_hi = sh_lat + (0.105 if cid == "npc_harbormaster" else 0.075)

            # Initialize per-position weights by averaging any UV-seam duplicates first
            kw = {}
            for k, idxs in pmap.items():
                sp = sum(get_w(vg_spine, i) for i in idxs) / len(idxs)
                ar = sum(get_w(vg_arm, i) for i in idxs) / len(idxs)
                fo = sum(get_w(vg_fore, i) for i in idxs) / len(idxs)
                kw[k] = [sp, ar, fo]

            for _ in range(4):
                nkw = {k: v[:] for k, v in kw.items()}
                for k, (sp, ar, fo) in kw.items():
                    lat = k[0] * sgn
                    if not (z_lo <= k[2] <= z_hi and lat_lo <= lat <= lat_hi):
                        continue
                    if sp + ar + fo < 0.85 or not key_nbrs[k]:
                        continue
                    acc_sp, acc_ar, acc_fo, cnt = sp * 2.0, ar * 2.0, fo * 2.0, 2.0
                    for nk in key_nbrs[k]:
                        nsp, nar, nfo = kw[nk]
                        if nsp + nar + nfo > 0.85:
                            acc_sp += nsp
                            acc_ar += nar
                            acc_fo += nfo
                            cnt += 1.0
                    s_val, a_val, f_val = acc_sp / cnt, acc_ar / cnt, acc_fo / cnt
                    norm = s_val + a_val + f_val
                    if norm > 0.001:
                        nkw[k] = [s_val / norm, a_val / norm, f_val / norm]
                kw = nkw

            # Write IDENTICAL weights to EVERY UV-seam duplicate at each welded position!
            for k, idxs in pmap.items():
                lat = k[0] * sgn
                if not (z_lo <= k[2] <= z_hi and lat_lo <= lat <= lat_hi):
                    continue
                sp, ar, fo = kw[k]
                if sp + ar + fo < 0.85:
                    continue
                for i in idxs:
                    if sp > 0.005:
                        vg_spine.add([i], sp, "REPLACE")
                    else:
                        vg_spine.remove([i])
                    if ar > 0.005:
                        vg_arm.add([i], ar, "REPLACE")
                    else:
                        vg_arm.remove([i])
                    if fo > 0.005:
                        vg_fore.add([i], fo, "REPLACE")
                    else:
                        vg_fore.remove([i])


def setup_base_resident(cid):
    """Import resident GLB, remove stray Icosphere, add Forearm.L/R + Foot_L/R."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 24
    bpy.ops.import_scene.gltf(filepath=os.path.join(CHAR_DIR, f"{cid}.glb"))

    for obj in list(bpy.data.objects):
        if obj.name.startswith("Icosphere"):
            bpy.data.objects.remove(obj, do_unlink=True)

    arm_obj = [o for o in bpy.data.objects if o.type == "ARMATURE"][0]
    body_obj = [o for o in bpy.data.objects if o.type == "MESH"][0]
    existing_actions = list(bpy.data.actions)

    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_obj.data.edit_bones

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

        leg_b = eb[f"Leg.{side}"]
        foot = eb.new(f"Foot_{side}")
        foot.head = Vector((leg_b.tail.x, leg_b.tail.y, 0.0))
        foot.tail = Vector((leg_b.tail.x, leg_b.tail.y - 0.08, 0.0))
        foot.parent = leg_b
        foot.use_connect = False
        foot.use_deform = True

    bpy.ops.object.mode_set(mode="OBJECT")
    clean_arm_weights_and_split_forearms(body_obj, arm_obj, cid=cid)
    return arm_obj, body_obj, existing_actions


def add_socket_bones(arm_obj, socket_specs):
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_obj.data.edit_bones
    for bname, parent_name, head, tail in socket_specs:
        b = eb.new(bname)
        b.head = head
        b.tail = tail
        b.parent = eb[parent_name]
        b.use_connect = False
        b.use_deform = True
    bpy.ops.object.mode_set(mode="OBJECT")


def finalize_export_and_render(cid, arm_obj, body_obj, prop_objs, expected_actions, panels, board_name):
    # Push all expected actions onto NLA tracks
    arm_obj.animation_data.action = None
    for track in list(arm_obj.animation_data.nla_tracks):
        arm_obj.animation_data.nla_tracks.remove(track)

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
    out_board = os.path.join(OUT_STAGE, board_name)
    out_meta = os.path.join(OUT_STAGE, f"{cid}_v31_meta.json")

    bpy.ops.wm.save_as_mainfile(filepath=out_blend)

    bpy.ops.object.select_all(action="DESELECT")
    for o in [arm_obj, body_obj, *prop_objs]:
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

    # Render 6-panel Cycles audit board
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 18
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 480
    scene.render.resolution_y = 480

    world = bpy.data.worlds.new("QAWorld")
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

    panel_paths = []
    for pname, act_name, frame, cam_loc, cam_tgt in panels:
        arm_obj.animation_data.action = bpy.data.actions[act_name]
        scene.frame_set(frame)
        bpy.context.view_layer.update()
        cam_obj.location = Vector(cam_loc)
        cam_obj.rotation_euler = (Vector(cam_tgt) - Vector(cam_loc)).to_track_quat("-Z", "Y").to_euler()
        pfile = os.path.join(OUT_STAGE, f"{cid}_{pname}.png")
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
        try:
            os.remove(pfile)
        except OSError:
            pass
    board_img.pixels[:] = board_px
    board_img.filepath_raw = out_board
    board_img.file_format = "PNG"
    board_img.save()

    meta = {
        "assetId": cid,
        "revision": "v3.1-r06",
        "glbPath": out_glb,
        "glbBytes": os.path.getsize(out_glb),
        "triangles": {
            "body": tri_count(body_obj),
            "props": {p.name: tri_count(p) for p in prop_objs},
            "total": tri_count(body_obj) + sum(tri_count(p) for p in prop_objs),
        },
        "nonManifold": {p.name: count_non_manifold(p) for p in prop_objs},
        "bones": [b.name for b in arm_obj.data.bones],
        "actions": [a.name for a in all_actions],
        "auditBoard": out_board,
    }
    with open(out_meta, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)
    return meta


# =============================================================================
# 1. AUNT MEI (`npc_mayor`) — Parchment Charter Scroll + `Unroll_Charter`
# =============================================================================
def build_mayor():
    arm_obj, body_obj, existing_actions = setup_base_resident("npc_mayor")
    scroll_anchor = Vector((0.0, -0.275, 0.615))

    add_socket_bones(
        arm_obj,
        [
            ("Socket_Charter_L", "Spine", scroll_anchor, scroll_anchor + Vector((0, 0, 0.08))),
            ("Socket_Charter_R", "Spine", scroll_anchor + Vector((-0.11, 0, 0)), scroll_anchor + Vector((-0.11, 0, 0.08))),
        ],
    )

    # Craft cream parchment charter scroll with twin honey-wood dowels & coral wax seal ribbon
    mesh = bpy.data.meshes.new("Prop_CharterScroll")
    scroll_obj = bpy.data.objects.new("Prop_CharterScroll", mesh)
    bpy.context.collection.objects.link(scroll_obj)
    mat_paper = make_mat("charter_parchment", (0.94, 0.86, 0.69, 1.0), roughness=0.88)
    mat_wood = make_mat("charter_dowel", (0.48, 0.27, 0.11, 1.0), roughness=0.76)
    mat_seal = make_mat("charter_wax_seal", (0.76, 0.21, 0.14, 1.0), roughness=0.48)
    mat_ink = make_mat("charter_ink", (0.28, 0.18, 0.11, 1.0), roughness=0.86)
    for m in (mat_paper, mat_wood, mat_seal, mat_ink):
        scroll_obj.data.materials.append(m)

    bm = bmesh.new()
    W, H, T = 0.215, 0.145, 0.008
    # Parchment sheet
    add_box(bm, Vector((0, 0, 0)), (W, T, H), mat_idx=0)
    # 3 crisp ink calligraphy bands on front (-Y) face so it reads even from 52°!
    for idx_l, lz in enumerate((0.036, 0.012, -0.012)):
        lw = W * (0.62 if idx_l < 2 else 0.44)
        add_box(bm, Vector((0, -T * 0.52, lz)), (lw, 0.0025, 0.006), mat_idx=3)
    # Left & Right wooden dowels + rounded end knobs
    for sx in (-1, 1):
        dx = sx * (W * 0.5 + 0.012)
        add_cyl(bm, Vector((dx, 0.004, 0)), 0.015, 0.015, H + 0.022, segs=10, mat_idx=1)
        add_sphere(bm, Vector((dx, 0.004, H * 0.5 + 0.018)), 0.018, 0.018, 0.014, u_seg=8, v_seg=5, mat_idx=1)
        add_sphere(bm, Vector((dx, 0.004, -H * 0.5 - 0.018)), 0.018, 0.018, 0.014, u_seg=8, v_seg=5, mat_idx=1)
    # Coral-red wax seal & dual ribbon tails at bottom center
    add_cyl(bm, Vector((0, -T * 0.7, -H * 0.38)), 0.022, 0.020, 0.009, segs=10, mat_idx=2, rot_euler=Euler((math.pi * 0.5, 0, 0), "XYZ"))
    add_box(bm, Vector((-0.010, -T * 0.55, -H * 0.58)), (0.014, 0.004, 0.044), mat_idx=2, rot_euler=Euler((0, math.radians(-12), 0), "XYZ"))
    add_box(bm, Vector((0.010, -T * 0.55, -H * 0.58)), (0.014, 0.004, 0.044), mat_idx=2, rot_euler=Euler((0, math.radians(12), 0), "XYZ"))

    tilt = Matrix.Translation(scroll_anchor) @ Euler((math.radians(-26), 0, 0), "XYZ").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=tilt, verts=bm.verts)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    bind_mesh_to_bone(scroll_obj, arm_obj, "Socket_Charter_L")

    # Hide scroll on existing 4 clips
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm_obj.pose.bones
    q_id = Quaternion((1, 0, 0, 0))
    hidden_scale = Vector((0.0005, 0.0005, 0.0005))
    hidden_loc = Vector((0.0, 0.22, -0.04))

    for act in existing_actions:
        arm_obj.animation_data.action = act
        for f in (int(round(act.frame_range[0])), int(round(act.frame_range[1]))):
            bpy.context.scene.frame_set(f)
            set_bone_key(pb["Socket_Charter_L"], f, loc=hidden_loc, rot_q=q_id, scale=hidden_scale)
            set_bone_key(pb["Forearm.L"], f, rot_q=q_id)
            set_bone_key(pb["Forearm.R"], f, rot_q=q_id)

    # Author `Unroll_Charter` (Frames 1..73 = 3.0s loop)
    act = bpy.data.actions.new(name="Unroll_Charter")
    arm_obj.animation_data.action = act
    for pbone in pb:
        pbone.rotation_mode = "QUATERNION"
        pbone.location = Vector((0, 0, 0))
        pbone.rotation_quaternion = q_id.copy()
        pbone.scale = Vector((1, 1, 1))

    for lock_name in ("Root", "Leg.L", "Leg.R", "Foot_L", "Foot_R"):
        for f in (1, 37, 73):
            set_bone_key(pb[lock_name], f, loc=Vector((0, 0, 0)), rot_q=q_id, scale=Vector((1, 1, 1)))

    # Closed (narrow) hands vs Open (unrolled) hands gripping left/right wooden dowels
    q_al_c, q_fl_c = solve_two_bone_arm(arm_obj, "L", Vector((0.23, -0.09, 0.61)), scroll_anchor + Vector((0.075, 0.01, -0.015)))
    q_ar_c, q_fr_c = solve_two_bone_arm(arm_obj, "R", Vector((-0.23, -0.09, 0.61)), scroll_anchor + Vector((-0.075, 0.01, -0.015)))

    q_al_o, q_fl_o = solve_two_bone_arm(arm_obj, "L", Vector((0.25, -0.09, 0.62)), scroll_anchor + Vector((0.125, 0.005, -0.012)))
    q_ar_o, q_fr_o = solve_two_bone_arm(arm_obj, "R", Vector((-0.25, -0.09, 0.62)), scroll_anchor + Vector((-0.125, 0.005, -0.012)))

    q_sp_read = Euler((math.radians(3.5), 0, 0), "XYZ").to_quaternion()
    q_sp_greet = Euler((math.radians(1.0), 0, 0), "XYZ").to_quaternion()
    q_hd_l = Euler((math.radians(15.0), 0, math.radians(7.0)), "XYZ").to_quaternion()
    q_hd_r = Euler((math.radians(16.0), 0, math.radians(-7.0)), "XYZ").to_quaternion()
    q_hd_up = Euler((math.radians(-4.0), 0, 0), "XYZ").to_quaternion()
    q_hd_nod = Euler((math.radians(6.0), 0, 0), "XYZ").to_quaternion()

    sc_closed = Vector((0.42, 1.0, 1.0))
    sc_open = Vector((1.0, 1.0, 1.0))
    loc_hold = Vector((0, 0, 0))
    loc_lift = Vector((0, -0.012, 0.012))

    frames = [
        (1,  q_sp_read,  q_hd_l,   q_al_c, q_fl_c, q_ar_c, q_fr_c, loc_hold, sc_closed),
        (12, q_sp_read,  q_hd_l,   q_al_o, q_fl_o, q_ar_o, q_fr_o, loc_lift, sc_open),
        (26, q_sp_read,  q_hd_r,   q_al_o, q_fl_o, q_ar_o, q_fr_o, loc_lift, sc_open),
        (38, q_sp_read,  q_hd_l,   q_al_o, q_fl_o, q_ar_o, q_fr_o, loc_lift, sc_open),
        (50, q_sp_greet, q_hd_up,  q_al_o, q_fl_o, q_ar_o, q_fr_o, loc_hold, sc_open),
        (58, q_sp_greet, q_hd_nod, q_al_o, q_fl_o, q_ar_o, q_fr_o, loc_hold, sc_open),
        (66, q_sp_read,  q_hd_l,   q_al_c, q_fl_c, q_ar_c, q_fr_c, loc_hold, sc_closed),
        (73, q_sp_read,  q_hd_l,   q_al_c, q_fl_c, q_ar_c, q_fr_c, loc_hold, sc_closed),
    ]
    for (f, spQ, hdQ, alQ, flQ, arQ, frQ, sLoc, sSc) in frames:
        bpy.context.scene.frame_set(f)
        set_bone_key(pb["Spine"], f, rot_q=spQ)
        set_bone_key(pb["Head"], f, rot_q=hdQ)
        set_bone_key(pb["Arm.L"], f, rot_q=alQ)
        set_bone_key(pb["Forearm.L"], f, rot_q=flQ)
        set_bone_key(pb["Arm.R"], f, rot_q=arQ)
        set_bone_key(pb["Forearm.R"], f, rot_q=frQ)
        set_bone_key(pb["Socket_Charter_L"], f, loc=sLoc, rot_q=q_id, scale=sSc)

    bpy.ops.object.mode_set(mode="OBJECT")

    panels = [
        ("p1_front_idle",    "Idle",           1,  (0.0, -2.55, 0.72),  (0.0, 0.0, 0.64)),
        ("p2_wave_clean",    "Wave",           18, (0.0, -2.55, 0.72),  (0.0, 0.0, 0.64)),
        ("p3_back_idle",     "Idle",           1,  (0.0,  2.55, 0.72),  (0.0, 0.0, 0.64)),
        ("p4_charter_open",  "Unroll_Charter", 24, (-0.75, -1.78, 0.85),(0.0, -0.15, 0.66)),
        ("p5_charter_52deg", "Unroll_Charter", 50, (0.0, -1.85, 2.38),  (0.0, -0.05, 0.60)),
        ("p6_charter_side",  "Unroll_Charter", 24, (1.68, -0.60, 0.76), (0.0, -0.18, 0.64)),
    ]
    return finalize_export_and_render(
        "npc_mayor", arm_obj, body_obj, [scroll_obj],
        ("Idle", "Talk", "Walk", "Wave", "Unroll_Charter"),
        panels, "MEIYI_V31_AUDIT_BOARD.png",
    )


# =============================================================================
# 2. CAPTAIN LEI (`npc_harbormaster`) — Brass Spyglass + `Scan_Horizon`
# =============================================================================
def build_harbormaster():
    arm_obj, body_obj, existing_actions = setup_base_resident("npc_harbormaster")
    # Positioned right at Captain Lei's right eye (-X) cleanly BELOW his peaked sailor cap visor (visor ~ z=1.15)!
    spy_anchor = Vector((-0.056, -0.210, 1.072))

    add_socket_bones(
        arm_obj,
        [
            ("Socket_Spyglass_R", "Head", spy_anchor, spy_anchor + Vector((0, -0.22, 0))),
        ],
    )

    mesh = bpy.data.meshes.new("Prop_Spyglass")
    spy_obj = bpy.data.objects.new("Prop_Spyglass", mesh)
    bpy.context.collection.objects.link(spy_obj)
    mat_brass = make_mat("spyglass_brass", (0.72, 0.51, 0.16, 1.0), roughness=0.34, metallic=0.62)
    mat_leather = make_mat("spyglass_leather", (0.38, 0.18, 0.08, 1.0), roughness=0.80, metallic=0.0)
    mat_lens = make_mat("spyglass_lens", (0.14, 0.52, 0.66, 1.0), roughness=0.16, metallic=0.12)
    for m in (mat_brass, mat_leather, mat_lens):
        spy_obj.data.materials.append(m)

    bm = bmesh.new()
    rot_y = Euler((math.pi * 0.5, 0, 0), "XYZ")
    # Telescoping 3-tier barrel extending along -Y (forward from right eye!)
    add_cyl(bm, Vector((0, -0.025, 0)), 0.017, 0.019, 0.052, segs=12, mat_idx=0, rot_euler=rot_y)  # eyepiece
    add_cyl(bm, Vector((0, -0.095, 0)), 0.022, 0.025, 0.095, segs=12, mat_idx=1, rot_euler=rot_y)  # leather grip
    add_cyl(bm, Vector((0, -0.155, 0)), 0.026, 0.028, 0.032, segs=12, mat_idx=0, rot_euler=rot_y)  # brass collar
    add_cyl(bm, Vector((0, -0.205, 0)), 0.029, 0.035, 0.075, segs=12, mat_idx=0, rot_euler=rot_y)  # objective bell
    add_cyl(bm, Vector((0, -0.240, 0)), 0.028, 0.028, 0.008, segs=12, mat_idx=2, rot_euler=rot_y)  # teal glass lens

    bmesh.ops.transform(bm, matrix=Matrix.Translation(spy_anchor), verts=bm.verts)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    bind_mesh_to_bone(spy_obj, arm_obj, "Socket_Spyglass_R")

    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm_obj.pose.bones
    q_id = Quaternion((1, 0, 0, 0))
    hidden_scale = Vector((0.0005, 0.0005, 0.0005))
    hidden_loc = Vector((0.05, 0.22, -0.15))

    for act in existing_actions:
        arm_obj.animation_data.action = act
        for f in (int(round(act.frame_range[0])), int(round(act.frame_range[1]))):
            bpy.context.scene.frame_set(f)
            set_bone_key(pb["Socket_Spyglass_R"], f, loc=hidden_loc, rot_q=q_id, scale=hidden_scale)
            set_bone_key(pb["Forearm.L"], f, rot_q=q_id)
            set_bone_key(pb["Forearm.R"], f, rot_q=q_id)

    # Author `Scan_Horizon` (Frames 1..77 = 3.2s seamless loop)
    act = bpy.data.actions.new(name="Scan_Horizon")
    arm_obj.animation_data.action = act
    for pbone in pb:
        pbone.rotation_mode = "QUATERNION"
        pbone.location = Vector((0, 0, 0))
        pbone.rotation_quaternion = q_id.copy()
        pbone.scale = Vector((1, 1, 1))

    for lock_name in ("Root", "Leg.L", "Leg.R", "Foot_L", "Foot_R"):
        for f in (1, 39, 77):
            set_bone_key(pb[lock_name], f, loc=Vector((0, 0, 0)), rot_q=q_id, scale=Vector((1, 1, 1)))

    # Left hand rests cleanly at waist/side; Right hand lifts high to wrap cleanly around leather barrel of spyglass!
    q_al_hip, q_fl_hip = solve_two_bone_arm(arm_obj, "L", Vector((0.30, 0.0, 0.67)), Vector((0.26, -0.05, 0.50)))
    q_ar_c, q_fr_c = solve_two_bone_arm(arm_obj, "R", Vector((-0.24, -0.19, 0.92)), spy_anchor + Vector((-0.005, -0.105, 0.008)))
    q_ar_l, q_fr_l = solve_two_bone_arm(arm_obj, "R", Vector((-0.21, -0.22, 0.92)), spy_anchor + Vector((0.055, -0.112, 0.008)))
    q_ar_r, q_fr_r = solve_two_bone_arm(arm_obj, "R", Vector((-0.28, -0.15, 0.92)), spy_anchor + Vector((-0.075, -0.095, 0.008)))

    # Gentle steady horizon sweep (-20° -> +20°) respecting neck angle limits!
    q_sp_l = Euler((0, 0, math.radians(6.0)), "XYZ").to_quaternion()
    q_sp_r = Euler((0, 0, math.radians(-6.0)), "XYZ").to_quaternion()
    q_sp_c = Euler((0, 0, 0), "XYZ").to_quaternion()

    q_hd_c = Euler((math.radians(-3.0), 0, 0), "XYZ").to_quaternion()
    q_hd_l = Euler((math.radians(-4.0), 0, math.radians(18.0)), "XYZ").to_quaternion()
    q_hd_r = Euler((math.radians(-3.5), 0, math.radians(-18.0)), "XYZ").to_quaternion()
    q_hd_nod = Euler((math.radians(5.0), 0, 0), "XYZ").to_quaternion()

    s_show = Vector((1, 1, 1))
    s_loc = Vector((0, 0, 0))

    frames = [
        (1,  q_sp_c, q_hd_c,   q_ar_c, q_fr_c),
        (18, q_sp_l, q_hd_l,   q_ar_l, q_fr_l),
        (36, q_sp_c, q_hd_c,   q_ar_c, q_fr_c),
        (54, q_sp_r, q_hd_r,   q_ar_r, q_fr_r),
        (67, q_sp_c, q_hd_nod, q_ar_c, q_fr_c),
        (77, q_sp_c, q_hd_c,   q_ar_c, q_fr_c),
    ]
    for (f, spQ, hdQ, arQ, frQ) in frames:
        bpy.context.scene.frame_set(f)
        set_bone_key(pb["Spine"], f, rot_q=spQ)
        set_bone_key(pb["Head"], f, rot_q=hdQ)
        set_bone_key(pb["Arm.L"], f, rot_q=q_al_hip)
        set_bone_key(pb["Forearm.L"], f, rot_q=q_fl_hip)
        set_bone_key(pb["Arm.R"], f, rot_q=arQ)
        set_bone_key(pb["Forearm.R"], f, rot_q=frQ)
        set_bone_key(pb["Socket_Spyglass_R"], f, loc=s_loc, rot_q=q_id, scale=s_show)

    bpy.ops.object.mode_set(mode="OBJECT")

    panels = [
        ("p1_front_idle",    "Idle",         1,  (0.0, -2.65, 0.74),  (0.0, 0.0, 0.66)),
        ("p2_wave_clean",    "Wave",         18, (0.0, -2.65, 0.74),  (0.0, 0.0, 0.66)),
        ("p3_back_idle",     "Idle",         1,  (0.0,  2.65, 0.74),  (0.0, 0.0, 0.66)),
        ("p4_spyglass_34",   "Scan_Horizon", 18, (-0.82, -1.80, 0.98),(0.0, -0.18, 0.82)),
        ("p5_spyglass_52deg","Scan_Horizon", 36, (0.0, -1.90, 2.45),  (0.0, -0.08, 0.64)),
        ("p6_spyglass_side", "Scan_Horizon", 36, (-1.65, -0.58, 0.98),(0.0, -0.22, 0.84)),
    ]
    return finalize_export_and_render(
        "npc_harbormaster", arm_obj, body_obj, [spy_obj],
        ("Idle", "Talk", "Walk", "Wave", "Scan_Horizon"),
        panels, "CAPTAIN_LEI_V31_AUDIT_BOARD.png",
    )


# =============================================================================
# 3. CHEF XIAO MAN (`npc_chef`) — Chowder Pot + Ladle + `Stir_Soup` & `Serve_Soup`
# =============================================================================
def build_chef():
    arm_obj, body_obj, existing_actions = setup_base_resident("npc_chef")
    pot_anchor = Vector((0.0, -0.268, 0.642))
    ladle_anchor = Vector((0.0, -0.268, 0.712))

    add_socket_bones(
        arm_obj,
        [
            ("Socket_Pot_Carry", "Spine", pot_anchor, pot_anchor + Vector((0, 0, 0.08))),
            ("Socket_Ladle_R", "Spine", ladle_anchor, ladle_anchor + Vector((0, 0, 0.08))),
        ],
    )

    # Craft terracotta fish-embossed chowder pot (`Prop_SoupPot`)
    pot_mesh = bpy.data.meshes.new("Prop_SoupPot")
    pot_obj = bpy.data.objects.new("Prop_SoupPot", pot_mesh)
    bpy.context.collection.objects.link(pot_obj)
    mat_terra = make_mat("pot_terracotta", (0.58, 0.24, 0.11, 1.0), roughness=0.76)
    mat_rim = make_mat("pot_terra_dark", (0.42, 0.16, 0.07, 1.0), roughness=0.80)
    mat_soup = make_mat("chowder_cream", (0.92, 0.78, 0.46, 1.0), roughness=0.32)
    mat_herb = make_mat("chowder_herb", (0.24, 0.56, 0.26, 1.0), roughness=0.75)
    mat_fish_emb = make_mat("pot_fish_relief", (0.76, 0.44, 0.24, 1.0), roughness=0.78)
    for m in (mat_terra, mat_rim, mat_soup, mat_herb, mat_fish_emb):
        pot_obj.data.materials.append(m)

    bm = bmesh.new()
    # Chunky rounded belly + lip rim + visible creamy golden chowder surface sitting cleanly ON TOP of rim interior!
    add_cyl(bm, Vector((0, 0, -0.02)), 0.082, 0.105, 0.065, segs=14, mat_idx=0)
    add_cyl(bm, Vector((0, 0, 0.032)), 0.105, 0.094, 0.044, segs=14, mat_idx=0)
    add_cyl(bm, Vector((0, 0, 0.056)), 0.104, 0.106, 0.015, segs=14, mat_idx=1)
    # Creamy fish chowder surface sitting 2mm proud of cylinder cap inside terracotta lip border!
    add_cyl(bm, Vector((0, 0, 0.064)), 0.090, 0.090, 0.005, segs=14, mat_idx=2)
    for hx, hy in ((-0.030, 0.016), (0.026, -0.018), (0.004, 0.030), (-0.014, -0.028)):
        add_sphere(bm, Vector((hx, hy, 0.068)), 0.012, 0.010, 0.004, u_seg=6, v_seg=4, mat_idx=3)
    # Two curved ear handles (+X left, -X right)
    for sx in (-1, 1):
        add_box(bm, Vector((sx * 0.114, 0, 0.028)), (0.024, 0.022, 0.016), mat_idx=1)
        add_box(bm, Vector((sx * 0.122, 0, 0.012)), (0.014, 0.020, 0.034), mat_idx=1)
        add_box(bm, Vector((sx * 0.110, 0, -0.004)), (0.024, 0.020, 0.014), mat_idx=1)
    # Front carved fish relief emblem (-Y face)
    add_sphere(bm, Vector((0, -0.104, 0.012)), 0.024, 0.006, 0.012, u_seg=8, v_seg=5, mat_idx=4)
    add_box(bm, Vector((0.026, -0.103, 0.012)), (0.014, 0.005, 0.018), mat_idx=4)

    bmesh.ops.transform(bm, matrix=Matrix.Translation(pot_anchor), verts=bm.verts)
    bm.normal_update()
    bm.to_mesh(pot_mesh)
    bm.free()
    for poly in pot_mesh.polygons:
        poly.use_smooth = True
    bind_mesh_to_bone(pot_obj, arm_obj, "Socket_Pot_Carry")

    # Craft honey-wood soup ladle (`Prop_Ladle`)
    ladle_mesh = bpy.data.meshes.new("Prop_Ladle")
    ladle_obj = bpy.data.objects.new("Prop_Ladle", ladle_mesh)
    bpy.context.collection.objects.link(ladle_obj)
    mat_ladle = make_mat("ladle_honeywood", (0.76, 0.50, 0.21, 1.0), roughness=0.72)
    ladle_obj.data.materials.append(mat_ladle)

    bm_l = bmesh.new()
    # Ladle bowl dipped into chowder + angled wooden stem rising toward right hand (-X, +Z)
    add_sphere(bm_l, Vector((0, 0, -0.022)), 0.025, 0.025, 0.014, u_seg=8, v_seg=5, mat_idx=0)
    add_cyl(bm_l, Vector((-0.035, -0.008, 0.055)), 0.008, 0.011, 0.175, segs=8, mat_idx=0, rot_euler=Euler((math.radians(8), math.radians(-22), 0), "XYZ"))
    bmesh.ops.transform(bm_l, matrix=Matrix.Translation(ladle_anchor), verts=bm_l.verts)
    bm_l.normal_update()
    bm_l.to_mesh(ladle_mesh)
    bm_l.free()
    for poly in ladle_mesh.polygons:
        poly.use_smooth = True
    bind_mesh_to_bone(ladle_obj, arm_obj, "Socket_Ladle_R")

    # Hide both props on existing 4 clips
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm_obj.pose.bones
    q_id = Quaternion((1, 0, 0, 0))
    hidden_scale = Vector((0.0005, 0.0005, 0.0005))
    hidden_loc = Vector((0.0, 0.22, -0.04))

    for act in existing_actions:
        arm_obj.animation_data.action = act
        for f in (int(round(act.frame_range[0])), int(round(act.frame_range[1]))):
            bpy.context.scene.frame_set(f)
            set_bone_key(pb["Socket_Pot_Carry"], f, loc=hidden_loc, rot_q=q_id, scale=hidden_scale)
            set_bone_key(pb["Socket_Ladle_R"], f, loc=hidden_loc, rot_q=q_id, scale=hidden_scale)
            set_bone_key(pb["Forearm.L"], f, rot_q=q_id)
            set_bone_key(pb["Forearm.R"], f, rot_q=q_id)

    # Action A: `Stir_Soup` (Frames 1..61 = 2.5s circular stir!)
    stir_act = bpy.data.actions.new(name="Stir_Soup")
    arm_obj.animation_data.action = stir_act
    for pbone in pb:
        pbone.rotation_mode = "QUATERNION"
        pbone.location = Vector((0, 0, 0))
        pbone.rotation_quaternion = q_id.copy()
        pbone.scale = Vector((1, 1, 1))

    for lock_name in ("Root", "Leg.L", "Leg.R", "Foot_L", "Foot_R"):
        for f in (1, 31, 61):
            set_bone_key(pb[lock_name], f, loc=Vector((0, 0, 0)), rot_q=q_id, scale=Vector((1, 1, 1)))

    q_al_pot, q_fl_pot = solve_two_bone_arm(arm_obj, "L", Vector((0.22, -0.09, 0.59)), pot_anchor + Vector((0.125, 0.0, 0.015)))
    orbit_r = 0.032
    stir_steps = [1, 9, 17, 25, 33, 41, 49, 55, 61]
    for idx_s, f in enumerate(stir_steps):
        ang = (idx_s / 4.0) * math.pi * 2.0  # 2 full circular stirs!
        ox = math.cos(ang) * orbit_r
        oy = math.sin(ang) * orbit_r
        l_tip = ladle_anchor + Vector((-0.055 + ox, -0.015 + oy, 0.11))
        q_ar_s, q_fr_s = solve_two_bone_arm(arm_obj, "R", Vector((-0.21, -0.11, 0.64)), l_tip)
        q_sp_s = Euler((math.radians(4.5), 0, math.radians(math.sin(ang) * 3.0)), "XYZ").to_quaternion()
        q_hd_s = Euler((math.radians(15.0 + math.cos(ang) * 3.0), 0, math.radians(math.sin(ang) * 4.0)), "XYZ").to_quaternion()
        bpy.context.scene.frame_set(f)
        set_bone_key(pb["Spine"], f, rot_q=q_sp_s)
        set_bone_key(pb["Head"], f, rot_q=q_hd_s)
        set_bone_key(pb["Arm.L"], f, rot_q=q_al_pot)
        set_bone_key(pb["Forearm.L"], f, rot_q=q_fl_pot)
        set_bone_key(pb["Arm.R"], f, rot_q=q_ar_s)
        set_bone_key(pb["Forearm.R"], f, rot_q=q_fr_s)
        set_bone_key(pb["Socket_Pot_Carry"], f, loc=Vector((0, 0, 0)), rot_q=q_id, scale=Vector((1, 1, 1)))
        set_bone_key(pb["Socket_Ladle_R"], f, loc=Vector((ox, oy, 0)), rot_q=q_id, scale=Vector((1, 1, 1)))

    # Action B: `Serve_Soup` (Frames 1..67 = 2.75s warm two-handed carry & offering nod!)
    serve_act = bpy.data.actions.new(name="Serve_Soup")
    arm_obj.animation_data.action = serve_act
    for pbone in pb:
        pbone.rotation_mode = "QUATERNION"
        pbone.location = Vector((0, 0, 0))
        pbone.rotation_quaternion = q_id.copy()
        pbone.scale = Vector((1, 1, 1))

    for lock_name in ("Root", "Leg.L", "Leg.R", "Foot_L", "Foot_R"):
        for f in (1, 34, 67):
            set_bone_key(pb[lock_name], f, loc=Vector((0, 0, 0)), rot_q=q_id, scale=Vector((1, 1, 1)))

    q_al_h1, q_fl_h1 = solve_two_bone_arm(arm_obj, "L", Vector((0.22, -0.09, 0.62)), pot_anchor + Vector((0.114, 0.0, 0.008)))
    q_ar_h1, q_fr_h1 = solve_two_bone_arm(arm_obj, "R", Vector((-0.22, -0.09, 0.62)), pot_anchor + Vector((-0.114, 0.0, 0.008)))

    offer_off = Vector((0.0, -0.028, 0.022))
    q_al_h2, q_fl_h2 = solve_two_bone_arm(arm_obj, "L", Vector((0.22, -0.115, 0.64)), pot_anchor + offer_off + Vector((0.114, 0.0, 0.008)))
    q_ar_h2, q_fr_h2 = solve_two_bone_arm(arm_obj, "R", Vector((-0.22, -0.115, 0.64)), pot_anchor + offer_off + Vector((-0.114, 0.0, 0.008)))

    q_sp_b = Euler((math.radians(2.0), 0, 0), "XYZ").to_quaternion()
    q_sp_o = Euler((math.radians(5.5), 0, 0), "XYZ").to_quaternion()
    q_hd_up = Euler((math.radians(-4.0), 0, 0), "XYZ").to_quaternion()
    q_hd_nod = Euler((math.radians(8.0), 0, 0), "XYZ").to_quaternion()

    serve_frames = [
        (1,  q_sp_b, q_hd_up,  q_al_h1, q_fl_h1, q_ar_h1, q_fr_h1, Vector((0, 0, 0))),
        (20, q_sp_o, q_hd_nod, q_al_h2, q_fl_h2, q_ar_h2, q_fr_h2, offer_off),
        (36, q_sp_o, q_hd_up,  q_al_h2, q_fl_h2, q_ar_h2, q_fr_h2, offer_off),
        (50, q_sp_o, q_hd_nod, q_al_h2, q_fl_h2, q_ar_h2, q_fr_h2, offer_off),
        (67, q_sp_b, q_hd_up,  q_al_h1, q_fl_h1, q_ar_h1, q_fr_h1, Vector((0, 0, 0))),
    ]
    for (f, spQ, hdQ, alQ, flQ, arQ, frQ, pLoc) in serve_frames:
        bpy.context.scene.frame_set(f)
        set_bone_key(pb["Spine"], f, rot_q=spQ)
        set_bone_key(pb["Head"], f, rot_q=hdQ)
        set_bone_key(pb["Arm.L"], f, rot_q=alQ)
        set_bone_key(pb["Forearm.L"], f, rot_q=flQ)
        set_bone_key(pb["Arm.R"], f, rot_q=arQ)
        set_bone_key(pb["Forearm.R"], f, rot_q=frQ)
        set_bone_key(pb["Socket_Pot_Carry"], f, loc=pLoc, rot_q=q_id, scale=Vector((1, 1, 1)))
        set_bone_key(pb["Socket_Ladle_R"], f, loc=hidden_loc, rot_q=q_id, scale=hidden_scale)

    bpy.ops.object.mode_set(mode="OBJECT")

    panels = [
        ("p1_front_idle",   "Idle",       1,  (0.0, -2.55, 0.72),  (0.0, 0.0, 0.64)),
        ("p2_wave_clean",   "Wave",       18, (0.0, -2.55, 0.72),  (0.0, 0.0, 0.64)),
        ("p3_stir_34",      "Stir_Soup",  17, (-0.78, -1.72, 0.88),(0.0, -0.15, 0.64)),
        ("p4_serve_34",     "Serve_Soup", 28, (0.75, -1.72, 0.86), (0.0, -0.16, 0.64)),
        ("p5_stir_52deg",   "Stir_Soup",  25, (0.0, -1.85, 2.38),  (0.0, -0.06, 0.60)),
        ("p6_serve_side",   "Serve_Soup", 28, (1.65, -0.58, 0.76), (0.0, -0.18, 0.64)),
    ]
    return finalize_export_and_render(
        "npc_chef", arm_obj, body_obj, [pot_obj, ladle_obj],
        ("Idle", "Talk", "Walk", "Wave", "Stir_Soup", "Serve_Soup"),
        panels, "XIAOMAN_V31_AUDIT_BOARD.png",
    )


def main():
    results = [build_mayor(), build_harbormaster(), build_chef()]
    print("===THREE_RESIDENTS_V31_FINAL_DONE===")
    print(json.dumps(results, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
