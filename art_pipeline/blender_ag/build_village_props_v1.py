"""
Stillwater Lagoon - 6 Village Props & Hydrangea Bushes v1 Pipeline (Blender 5.3)
--------------------------------------------------------------------------------
Builds, sculpt-polishes, and Cycles-bakes all 6 props matching `lagoon_village_props_studies.png`:
  1. prop_hydrangea_bush.glb  - Re-sculpted lush organic hydrangea bush (ZERO bowl base!)
                                with 5 plump blue/lavender/pink hydrangea flower heads
  2. prop_coastal_shrub.glb   - Re-sculpted windswept coastal shrub (ZERO bowl base!)
                                with crisp cream-white 5-petal coastal blossoms
  3. prop_pier_crate.glb      - Codex slatted fish crate + wicker creel, gouache + AO baked
  4. prop_dock_barrel.glb     - Codex hooped oak barrel + UPGRADED 3-layer helical hemp rope coil!
  5. prop_harbor_lantern.glb  - Codex braced harbor timber lantern post + separate glowing `Lantern_Glass`
  6. prop_promenade_bench.glb - Codex warm timber slatted bench + terracotta flower pot

Exports all 6 lightweight GLBs into `public/assets/models/props/` and renders
2x2 studio audit board `art_pipeline/staging/village_props_v1/PROPS_V1_AUDIT_BOARD.png`.
"""

import os
import math
import random
import bpy
import bmesh
import mathutils
import numpy as np

PROJECT = r"I:\antigravity cli\钓鱼大冒险"
SRC_BLEND = os.path.join(PROJECT, "art_pipeline", "blender", "lagoon_village_props_whitebox.blend")
OUT_DIR = os.path.join(PROJECT, "public", "assets", "models", "props")
STAGE_DIR = os.path.join(PROJECT, "art_pipeline", "staging", "village_props_v1")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(STAGE_DIR, exist_ok=True)


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_lin(h):
    h = h.lstrip("#")
    return (
        srgb_to_lin(int(h[0:2], 16) / 255.0),
        srgb_to_lin(int(h[2:4], 16) / 255.0),
        srgb_to_lin(int(h[4:6], 16) / 255.0),
        1.0,
    )


def dilate_blender_image(img, passes=12):
    w, h = img.size[0], img.size[1]
    buf = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(buf)
    rgba = buf.reshape((h, w, 4))
    rgb = rgba[:, :, :3].copy()
    valid = rgb.sum(axis=2) > 0.025
    for _ in range(passes):
        if valid.all():
            break
        acc = np.zeros_like(rgb)
        cnt = np.zeros((h, w), dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)):
            sv = np.roll(np.roll(valid, dy, axis=0), dx, axis=1)
            sc = np.roll(np.roll(rgb, dy, axis=0), dx, axis=1)
            acc += sc * sv[:, :, None]
            cnt += sv
        fill = (~valid) & (cnt > 0)
        if not fill.any():
            break
        rgb[fill] = np.clip(acc[fill] / cnt[fill, None], 0.0, 1.0)
        valid[fill] = True
    rgba[:, :, :3] = rgb
    rgba[:, :, 3] = 1.0
    img.pixels.foreach_set(rgba.ravel())
    img.update()


def stitch_2x2_board(img_paths, out_path):
    loaded = [bpy.data.images.load(p, check_existing=False) for p in img_paths]
    w, h = loaded[0].size[0], loaded[0].size[1]
    board = np.ones((h * 2, w * 2, 4), dtype=np.float32)
    slots = [(h, 0), (h, w), (0, 0), (0, w)]
    for im, (y0, x0) in zip(loaded, slots):
        buf = np.empty(w * h * 4, dtype=np.float32)
        im.pixels.foreach_get(buf)
        board[y0 : y0 + h, x0 : x0 + w, :] = buf.reshape((h, w, 4))
    out_im = bpy.data.images.new("AuditBoard", width=w * 2, height=h * 2, alpha=False)
    out_im.pixels.foreach_set(board.ravel())
    out_im.filepath_raw = out_path
    out_im.file_format = "PNG"
    out_im.save()


def clean_smooth(obj, crease_deg=42.0, do_merge=False):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    if do_merge:
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=1e-5)
    loose = [v for v in bm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    th = math.radians(crease_deg)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = (len(e.link_faces) == 2) and (e.calc_face_angle(0.0) < th)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.validate(verbose=False)
    obj.data.update()


def unhide_all_collections():
    def rec(lc):
        lc.exclude = False
        lc.hide_viewport = False
        lc.collection.hide_viewport = False
        lc.collection.hide_render = False
        for c in lc.children:
            rec(c)
    rec(bpy.context.view_layer.layer_collection)
    for o in bpy.data.objects:
        o.hide_viewport = False
        o.hide_render = False
        try:
            o.hide_set(False)
        except Exception:
            pass


def add_organic_blob(bm, center, radii, rot_euler, mat_idx, subdiv=2, seed=1, bump=0.14):
    """Adds a soft organic sculpted icosphere cushion to bmesh with assigned material_index."""
    rng = random.Random(seed)
    res = bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    verts = res["verts"]
    rot_m = mathutils.Euler(rot_euler, "XYZ").to_matrix()
    rx, ry, rz = radii
    cx, cy, cz = center
    for v in verts:
        p = v.co
        n_val = (
            math.sin(p.x * 3.1 + seed) * 0.45
            + math.cos(p.y * 3.7 - seed * 1.3) * 0.35
            + math.sin(p.z * 2.9 + seed * 0.7) * 0.25
        )
        sc = 1.0 + n_val * bump + rng.uniform(-0.03, 0.03)
        q = mathutils.Vector((p.x * rx * sc, p.y * ry * sc, p.z * rz * sc))
        # Soften underside slightly so bushes hug the earth naturally
        if q.z < -rz * 0.35:
            q.z = -rz * 0.35 + (q.z + rz * 0.35) * 0.55
        q = rot_m @ q
        v.co = mathutils.Vector((cx + q.x, cy + q.y, cz + q.z))
    vset = set(verts)
    for f in bm.faces:
        if all(v in vset for v in f.verts):
            f.material_index = mat_idx
            f.smooth = True


def add_leaf_paddle(bm, center, length, width, thickness, rot_euler, mat_idx):
    """Adds a plump closed sculpted Ghibli hydrangea leaf blade (0 non-manifold!)."""
    res = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
    verts = res["verts"]
    rot_m = mathutils.Euler(rot_euler, "XYZ").to_matrix()
    cx, cy, cz = center
    for v in verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Broad heart/spade leaf taper toward +X tip with gentle downward arch
        t = (x + 1.0) * 0.5  # 0..1
        w_prof = math.sin(max(0.05, min(0.98, t)) * math.pi) * (1.12 - 0.25 * t)
        lx = x * length * 0.5
        ly = y * width * 0.5 * w_prof
        lz = z * thickness + math.sin(t * math.pi) * length * 0.09 - (t * t) * length * 0.12
        q = rot_m @ mathutils.Vector((lx, ly, lz))
        v.co = mathutils.Vector((cx + q.x, cy + q.y, cz + q.z))
    vset = set(verts)
    for f in bm.faces:
        if all(v in vset for v in f.verts):
            f.material_index = mat_idx
            f.smooth = True


def build_resculpted_hydrangea_bush():
    """
    Re-sculpts 01 Hydrangea Bush Lush to match `lagoon_village_props_studies.png`:
      - Soft organic mossy-leaf dome mound draping smoothly to Z = -0.13m (ZERO bowl base!)
      - 22 broad sculpted outer leaves fanning around the skirt & between blossoms
      - 5 lush multi-lobed rounded hydrangea flower clusters (blue, lavender, pastel rose)
    """
    mesh = bpy.data.meshes.new("Hydrangea_Bush")
    obj = bpy.data.objects.new("Hydrangea_Bush", mesh)
    bpy.context.scene.collection.objects.link(obj)

    # Material slots: 0=LeafDark, 1=LeafMid, 2=FlowerBlue, 3=FlowerLavender, 4=FlowerPink
    slot_names = ["LeafDark", "LeafMid", "FlowerBlue", "FlowerLavender", "FlowerPink"]
    for sn in slot_names:
        obj.data.materials.append(bpy.data.materials.new(f"Tmp_{sn}"))

    bm = bmesh.new()
    rng = random.Random(101)

    # 1. Lush overlapping rounded foliage cushions hugging down to Z = -0.14m (no boxy pot!)
    foliage_cushions = [
        ((0.0, 0.0, 0.24), (0.50, 0.42, 0.34), (0.0, 0.0, 0.1), 0, 11),
        ((-0.34, -0.16, 0.14), (0.34, 0.30, 0.27), (0.08, -0.12, 0.4), 0, 12),
        ((0.35, -0.14, 0.16), (0.34, 0.29, 0.27), (-0.06, 0.10, -0.3), 0, 13),
        ((-0.26, 0.22, 0.20), (0.34, 0.30, 0.28), (-0.10, -0.05, 0.8), 1, 14),
        ((0.28, 0.20, 0.22), (0.35, 0.31, 0.29), (0.06, 0.08, -0.6), 1, 15),
        ((0.0, -0.24, 0.12), (0.36, 0.28, 0.24), (0.14, 0.0, 0.0), 1, 16),
    ]
    for pos, rad, rot, midx, sd in foliage_cushions:
        add_organic_blob(bm, pos, rad, rot, midx, subdiv=2, seed=sd, bump=0.14)

    # 2. Broad Ghibli hydrangea leaves fanning around the perimeter & under flower heads
    for i in range(20):
        ang = (i / 20.0) * math.tau + rng.uniform(-0.12, 0.12)
        ring_r = 0.44 + (i % 2) * 0.10
        z_h = 0.08 + (i % 3) * 0.14
        cx = math.cos(ang) * ring_r
        cy = math.sin(ang) * ring_r * 0.84
        pitch = 0.22 + (i % 3) * 0.12
        add_leaf_paddle(
            bm,
            (cx, cy, z_h),
            length=0.34 + rng.uniform(-0.04, 0.05),
            width=0.22 + rng.uniform(-0.03, 0.04),
            thickness=0.032,
            rot_euler=(0.0, pitch, ang),
            mat_idx=1 if i % 2 == 0 else 0,
        )

    # 3. 5 plump multi-floret hydrangea globes (blue center, lavender top-left & right, pink top-right & lower-left)
    flower_heads = [
        ((0.02, -0.10, 0.58), 0.22, 2, 201),   # Sky-periwinkle blue hero center!
        ((-0.24, 0.10, 0.72), 0.21, 3, 202),   # Soft lavender upper-left
        ((0.27, 0.08, 0.66), 0.21, 4, 203),    # Pastel rose-pink upper-right
        ((-0.34, -0.20, 0.44), 0.19, 4, 204),  # Pastel rose-pink lower-left
        ((0.33, -0.18, 0.42), 0.19, 3, 205),   # Soft periwinkle-lavender lower-right
    ]
    for (fx, fy, fz), fr, midx, sd in flower_heads:
        # Core bumpy hydrangea sphere + 5 cozy floret sub-lobes for scalloped cloud silhouette!
        add_organic_blob(bm, (fx, fy, fz), (fr, fr * 0.96, fr * 0.88), (0, 0, sd), midx, subdiv=2, seed=sd, bump=0.16)
        frng = random.Random(sd)
        for k in range(5):
            a = (k / 5.0) * math.tau + frng.uniform(-0.2, 0.2)
            el = frng.uniform(0.15, 0.75)
            ox = fx + math.cos(a) * math.cos(el) * fr * 0.52
            oy = fy + math.sin(a) * math.cos(el) * fr * 0.52
            oz = fz + math.sin(el) * fr * 0.48
            add_organic_blob(
                bm,
                (ox, oy, oz),
                (fr * 0.46, fr * 0.44, fr * 0.40),
                (frng.uniform(-0.3, 0.3), frng.uniform(-0.3, 0.3), a),
                midx,
                subdiv=1,
                seed=sd + k * 7,
                bump=0.12,
            )

    bm.to_mesh(mesh)
    bm.free()
    clean_smooth(obj, 62.0)
    return obj


def build_resculpted_coastal_shrub():
    """
    Re-sculpts 02 Coastal Shrub Low matching `lagoon_village_props_studies.png`:
      - Windswept low asymmetric seaside shrub leaning gently east (ZERO bowl base!)
      - Visible dark-bark gnarled woody base stem tucked under lush olive/emerald leaf puffs
      - 14 crisp white coastal blossoms with golden centers scattered across sunlit crown
    """
    mesh = bpy.data.meshes.new("Coastal_Shrub")
    obj = bpy.data.objects.new("Coastal_Shrub", mesh)
    bpy.context.scene.collection.objects.link(obj)

    for sn in ["ShrubWood", "LeafDark", "LeafSun", "BlossomWhite", "BlossomGold"]:
        obj.data.materials.append(bpy.data.materials.new(f"Tmp_{sn}"))

    bm = bmesh.new()
    rng = random.Random(303)

    # Low gnarled root/branch cluster grounding down to Z = -0.14m
    add_organic_blob(bm, (-0.10, 0.0, 0.04), (0.28, 0.16, 0.16), (0.0, -0.35, 0.15), 0, subdiv=1, seed=31, bump=0.14)
    add_organic_blob(bm, (0.16, -0.04, 0.12), (0.24, 0.12, 0.12), (0.0, -0.22, -0.15), 0, subdiv=1, seed=32, bump=0.14)

    # Layered windswept foliage mounds (leaning organically from left-low to right-upper!)
    mounds = [
        ((-0.34, 0.02, 0.16), (0.30, 0.26, 0.22), (0.05, -0.15, 0.2), 1, 41),
        ((-0.06, -0.06, 0.28), (0.36, 0.30, 0.27), (-0.06, -0.12, -0.2), 1, 42),
        ((0.26, 0.04, 0.34), (0.34, 0.28, 0.26), (0.08, -0.10, 0.3), 2, 43),
        ((0.02, 0.16, 0.36), (0.32, 0.27, 0.25), (-0.05, 0.08, 0.5), 2, 44),
        ((-0.18, -0.16, 0.20), (0.26, 0.22, 0.20), (0.10, -0.08, -0.4), 2, 45),
        ((0.36, -0.12, 0.22), (0.24, 0.20, 0.19), (-0.06, -0.18, 0.1), 1, 46),
        ((-0.02, 0.02, 0.45), (0.26, 0.22, 0.18), (0.02, -0.14, 0.0), 2, 47),
    ]
    for pos, rad, rot, midx, sd in mounds:
        add_organic_blob(bm, pos, rad, rot, midx, subdiv=2, seed=sd, bump=0.16)

    # Crisp cream-white coastal blossoms + warm gold centers nestled on upper foliage!
    blossom_spots = [
        (-0.36, -0.12, 0.34), (-0.18, -0.22, 0.37), (0.04, -0.24, 0.45),
        (0.24, -0.18, 0.46), (0.42, -0.06, 0.38), (-0.26, 0.14, 0.40),
        (-0.04, 0.22, 0.54), (0.18, 0.18, 0.55), (0.34, 0.14, 0.46),
        (-0.08, 0.00, 0.61), (0.10, -0.04, 0.59), (-0.42, 0.06, 0.30),
        (0.28, -0.22, 0.34), (0.02, 0.32, 0.44),
    ]
    for k, (bx, by, bz) in enumerate(blossom_spots):
        add_organic_blob(bm, (bx, by, bz), (0.055, 0.055, 0.026), (rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3), k), 3, subdiv=1, seed=500 + k, bump=0.14)
        add_organic_blob(bm, (bx, by, bz + 0.018), (0.024, 0.024, 0.018), (0, 0, 0), 4, subdiv=1, seed=600 + k, bump=0.05)

    bm.to_mesh(mesh)
    bm.free()
    clean_smooth(obj, 62.0)
    return obj


def upgrade_barrel_coiled_rope(barrel_obj):
    """
    Keeps Codex's crisp bulging oak barrel + iron hoops, strips the thin flat rope
    (verts at X > 0.08 and Z < 0.14), and generates a lush 3-layer stacked helical hemp rope coil!
    """
    bm = bmesh.new()
    bm.from_mesh(barrel_obj.data)

    # Identify rope material index (Clay wicker) and delete old flat coil faces on the +X side
    wicker_idx = 0
    for idx, m in enumerate(barrel_obj.data.materials):
        if m and ("wicker" in m.name.lower() or "rope" in m.name.lower()):
            wicker_idx = idx
            break

    old_rope_faces = []
    for f in bm.faces:
        c = f.calc_center_median()
        if c.x > 0.08 and c.z < 0.12:
            old_rope_faces.append(f)
    if old_rope_faces:
        bmesh.ops.delete(bm, geom=old_rope_faces, context="FACES")
        loose_v = [v for v in bm.verts if not v.link_faces]
        if loose_v:
            bmesh.ops.delete(bm, geom=loose_v, context="VERTS")

    # Build chunky 3-layer stacked nautical rope coil sitting at (0.28, -0.02, Z=0.0..0.175)
    cx, cy = 0.29, -0.02
    tube_r = 0.030
    segs_per_turn = 26
    ring_sides = 8
    layers = [
        (0.030, 0.115, 0.175, 2.0),  # bottom wide 2-turn spiral
        (0.084, 0.118, 0.168, 1.85), # middle stacked coil
        (0.136, 0.122, 0.158, 1.45), # top resting loop
    ]
    for z_base, r_in, r_out, turns in layers:
        total_steps = int(segs_per_turn * turns)
        rings = []
        for s in range(total_steps + 1):
            t = s / total_steps
            ang = t * turns * math.tau
            rad = r_in + (r_out - r_in) * (0.5 + 0.5 * math.sin(t * math.pi * 1.15 - 0.3))
            px = cx + math.cos(ang) * rad
            py = cy + math.sin(ang) * rad
            pz = z_base + math.sin(ang * 2.0) * 0.004

            tx = -math.sin(ang)
            ty = math.cos(ang)
            tang = mathutils.Vector((tx, ty, 0.0)).normalized()
            norm = mathutils.Vector((math.cos(ang), math.sin(ang), 0.0)).normalized()
            binorm = mathutils.Vector((0.0, 0.0, 1.0))

            ring = []
            # Taper ends smoothly into closed rounded rope caps
            end_cap = 1.0
            if s == 0 or s == total_steps:
                end_cap = 0.25
            for j in range(ring_sides):
                phi = (j / ring_sides) * math.tau + t * turns * 10.0
                # Slight twisted-strand cross-section
                strand = 1.0 + 0.08 * math.sin(phi * 3.0)
                rr = tube_r * end_cap * strand
                off = norm * (math.cos(phi) * rr) + binorm * (math.sin(phi) * rr)
                ring.append(bm.verts.new((px + off.x, py + off.y, max(0.0, pz + off.z))))
            rings.append(ring)

        for s in range(len(rings) - 1):
            r0, r1 = rings[s], rings[s + 1]
            for j in range(ring_sides):
                jn = (j + 1) % ring_sides
                f = bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))
                f.material_index = wicker_idx
                f.smooth = True
        # Cap start & end rings cleanly for 0 non-manifold!
        f_start = bm.faces.new(list(reversed(rings[0])))
        f_start.material_index = wicker_idx
        f_end = bm.faces.new(rings[-1])
        f_end.material_index = wicker_idx

    bm.to_mesh(barrel_obj.data)
    bm.free()
    clean_smooth(barrel_obj, 46.0)


def make_prop_bake_mat(
    name,
    bake_img,
    c_dark,
    c_mid,
    c_light,
    grain_scale=(2.0, 6.0, 6.0),
    noise_scale=6.5,
    edge_tint=None,
    edge_amt=0.18,
    ao_dist=0.35,
    ao_min=0.44,
    weave_wave=0.0,
    floret_voronoi=0.0,
):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Strength"].default_value = 1.0
    nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])

    img_node = nt.nodes.new("ShaderNodeTexImage")
    img_node.image = bake_img
    nt.nodes.active = img_node

    tc = nt.nodes.new("ShaderNodeTexCoord")
    geom = nt.nodes.new("ShaderNodeNewGeometry")

    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = grain_scale
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = noise_scale
    n1.inputs["Detail"].default_value = 7.0
    n1.inputs["Roughness"].default_value = 0.64
    n1.inputs["Distortion"].default_value = 0.42
    nt.links.new(mp.outputs["Vector"], n1.inputs["Vector"])

    sun_dot = nt.nodes.new("ShaderNodeVectorMath")
    sun_dot.operation = "DOT_PRODUCT"
    sun_dot.inputs[1].default_value = (0.32, -0.38, 0.86)
    nt.links.new(geom.outputs["Normal"], sun_dot.inputs[0])

    sun_map = nt.nodes.new("ShaderNodeMapRange")
    sun_map.inputs["From Min"].default_value = -0.35
    sun_map.inputs["From Max"].default_value = 0.92
    nt.links.new(sun_dot.outputs["Value"], sun_map.inputs["Value"])

    n_map = nt.nodes.new("ShaderNodeMapRange")
    n_map.inputs["From Min"].default_value = 0.25
    n_map.inputs["From Max"].default_value = 0.75
    nt.links.new(n1.outputs["Fac"], n_map.inputs["Value"])

    fac_mix = nt.nodes.new("ShaderNodeMix")
    fac_mix.data_type = "FLOAT"
    fac_mix.inputs["Factor"].default_value = 0.52
    nt.links.new(sun_map.outputs["Result"], fac_mix.inputs["A"])
    nt.links.new(n_map.outputs["Result"], fac_mix.inputs["B"])
    fac_out = fac_mix.outputs["Result"]

    if weave_wave > 0.01:
        wv = nt.nodes.new("ShaderNodeTexWave")
        wv.wave_type = "BANDS"
        wv.bands_direction = "DIAGONAL"
        wv.inputs["Scale"].default_value = weave_wave
        wv.inputs["Distortion"].default_value = 2.0
        wv.inputs["Detail"].default_value = 3.5
        nt.links.new(tc.outputs["Object"], wv.inputs["Vector"])
        w_mix = nt.nodes.new("ShaderNodeMix")
        w_mix.data_type = "FLOAT"
        w_mix.inputs["Factor"].default_value = 0.46
        nt.links.new(fac_out, w_mix.inputs["A"])
        nt.links.new(wv.outputs["Fac"], w_mix.inputs["B"])
        fac_out = w_mix.outputs["Result"]

    if floret_voronoi > 0.01:
        # Crisp multi-petal hydrangea floret cluster texture (dark shaded gaps + bright pastel florets!)
        vf = nt.nodes.new("ShaderNodeTexVoronoi")
        vf.feature = "DISTANCE_TO_EDGE"
        vf.inputs["Scale"].default_value = floret_voronoi
        vf.inputs["Randomness"].default_value = 0.82
        nt.links.new(tc.outputs["Object"], vf.inputs["Vector"])
        v_map = nt.nodes.new("ShaderNodeMapRange")
        v_map.inputs["From Min"].default_value = 0.02
        v_map.inputs["From Max"].default_value = 0.24
        v_map.inputs["To Min"].default_value = 0.0
        v_map.inputs["To Max"].default_value = 1.0
        nt.links.new(vf.outputs["Distance"], v_map.inputs["Value"])
        v_mix = nt.nodes.new("ShaderNodeMix")
        v_mix.data_type = "FLOAT"
        v_mix.inputs["Factor"].default_value = 0.68
        nt.links.new(fac_out, v_mix.inputs["A"])
        nt.links.new(v_map.outputs["Result"], v_mix.inputs["B"])
        fac_out = v_mix.outputs["Result"]

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.12
    cr.elements[0].color = hex_lin(c_dark)
    em = cr.elements.new(0.50)
    em.color = hex_lin(c_mid)
    cr.elements[1].position = 0.88
    cr.elements[1].color = hex_lin(c_light)
    nt.links.new(fac_out, ramp.inputs["Fac"])
    col_out = ramp.outputs["Color"]

    if edge_tint is not None:
        pt = nt.nodes.new("ShaderNodeMapRange")
        pt.inputs["From Min"].default_value = 0.515
        pt.inputs["From Max"].default_value = 0.61
        pt.inputs["To Min"].default_value = 0.0
        pt.inputs["To Max"].default_value = edge_amt
        nt.links.new(geom.outputs["Pointiness"], pt.inputs["Value"])
        emix = nt.nodes.new("ShaderNodeMix")
        emix.data_type = "RGBA"
        nt.links.new(pt.outputs["Result"], emix.inputs["Factor"])
        nt.links.new(col_out, emix.inputs["A"])
        emix.inputs["B"].default_value = hex_lin(edge_tint)
        col_out = emix.outputs["Result"]

    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 24
    ao.inputs["Distance"].default_value = ao_dist
    ao_map = nt.nodes.new("ShaderNodeMapRange")
    ao_map.inputs["From Min"].default_value = 0.0
    ao_map.inputs["From Max"].default_value = 1.0
    ao_map.inputs["To Min"].default_value = ao_min
    ao_map.inputs["To Max"].default_value = 1.03
    nt.links.new(ao.outputs["AO"], ao_map.inputs["Value"])

    ao_mix = nt.nodes.new("ShaderNodeMix")
    ao_mix.data_type = "RGBA"
    ao_mix.blend_type = "MULTIPLY"
    ao_mix.inputs["Factor"].default_value = 1.0
    nt.links.new(col_out, ao_mix.inputs["A"])
    nt.links.new(ao_map.outputs["Result"], ao_mix.inputs["B"])

    nt.links.new(ao_mix.outputs["Result"], emit.inputs["Color"])
    return mat


def bake_and_export_prop(asset_key, main_obj, extra_objs, slot_shader_fn, tex_size=1024):
    scene = bpy.context.scene
    # Isolate only this prop for clean AO baking!
    for o in bpy.data.objects:
        if o.type == "MESH":
            o.hide_render = (o != main_obj)

    bake_img = bpy.data.images.new(f"{asset_key}_Bake", width=tex_size, height=tex_size, alpha=False)
    bake_img.colorspace_settings.name = "sRGB"

    slot_shader_fn(main_obj, bake_img)
    if not main_obj.data.uv_layers:
        main_obj.data.uv_layers.new(name="UVMap")

    bpy.ops.object.select_all(action="DESELECT")
    main_obj.select_set(True)
    bpy.context.view_layer.objects.active = main_obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.015)
    bpy.ops.object.mode_set(mode="OBJECT")

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = False
    scene.cycles.bake_type = "EMIT"
    scene.render.bake.margin = 12
    scene.render.bake.use_clear = True

    bpy.ops.object.bake(type="EMIT")
    dilate_blender_image(bake_img, passes=12)

    tex_path = os.path.join(STAGE_DIR, f"{asset_key}_basecolor.jpg")
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 90
    bake_img.filepath_raw = tex_path
    bake_img.file_format = "JPEG"
    bake_img.save()

    final_img = bpy.data.images.load(tex_path, check_existing=False)
    final_img.colorspace_settings.name = "sRGB"
    final_img.pack()

    final_mat = bpy.data.materials.new(f"Mat_{asset_key}")
    final_mat.use_nodes = True
    fnt = final_mat.node_tree
    fnt.nodes.clear()
    fout = fnt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = fnt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.86
    bsdf.inputs["Metallic"].default_value = 0.02
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.16
    ftex = fnt.nodes.new("ShaderNodeTexImage")
    ftex.image = final_img
    fnt.links.new(ftex.outputs["Color"], bsdf.inputs["Base Color"])
    fnt.links.new(bsdf.outputs["BSDF"], fout.inputs["Surface"])

    main_obj.data.materials.clear()
    main_obj.data.materials.append(final_mat)
    main_obj.data.validate(verbose=False)

    export_list = [main_obj] + list(extra_objs)
    glb_path = os.path.join(OUT_DIR, f"{asset_key}.glb")
    bpy.ops.object.select_all(action="DESELECT")
    for o in export_list:
        o.hide_render = False
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
        export_image_format="JPEG",
        export_jpeg_quality=90,
    )

    tris = 0
    nm = 0
    for o in export_list:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        tris += len(bm.faces)
        nm += sum(1 for e in bm.edges if not e.is_manifold)
        bm.free()
    kb = os.path.getsize(glb_path) / 1024.0
    print(f"[OK] {asset_key:22s} | tris={tris:4d} | non_mani={nm} | {kb:.1f} KB")
    return export_list


def main():
    bpy.ops.wm.open_mainfile(filepath=SRC_BLEND)
    unhide_all_collections()
    scene = bpy.context.scene

    # Remove studio objects & old boxy bushes (we re-sculpt bushes cleanly!)
    for col in list(bpy.data.collections):
        if "studio" in col.name.lower():
            for o in list(col.objects):
                bpy.data.objects.remove(o, do_unlink=True)
            bpy.data.collections.remove(col)
    for o in list(bpy.data.objects):
        if o.type in ("CAMERA", "LIGHT") or o.name in ("Hydrangea_Bush", "Coastal_Shrub"):
            bpy.data.objects.remove(o, do_unlink=True)

    # 1 & 2: Re-sculpt lush organic Hydrangea Bush & Windswept Coastal Shrub!
    hydrangea = build_resculpted_hydrangea_bush()
    shrub = build_resculpted_coastal_shrub()

    # 3, 4, 5, 6: Refine Codex's clean wood/barrel/lantern/bench meshes
    crate = bpy.data.objects["Pier_Crate_and_Creel"]
    barrel = bpy.data.objects["Dock_Barrel_and_Rope"]
    lantern_post = bpy.data.objects["Harbor_Lantern_Post"]
    lantern_glass = bpy.data.objects["Lantern_Glass"]
    bench = bpy.data.objects["Promenade_Bench_and_Planter"]

    clean_smooth(crate, 36.0)
    upgrade_barrel_coiled_rope(barrel)
    clean_smooth(lantern_post, 38.0)
    clean_smooth(lantern_glass, 65.0)
    clean_smooth(bench, 36.0)

    # Setup glowing warm lantern glass material
    gmat = bpy.data.materials.new("Mat_Harbor_Lantern_Glass")
    gmat.use_nodes = True
    gbsdf = gmat.node_tree.nodes["Principled BSDF"]
    gbsdf.inputs["Base Color"].default_value = hex_lin("#ffebb0")
    gbsdf.inputs["Roughness"].default_value = 0.22
    if "Emission Color" in gbsdf.inputs:
        gbsdf.inputs["Emission Color"].default_value = hex_lin("#ffc14d")
        gbsdf.inputs["Emission Strength"].default_value = 1.75
    lantern_glass.data.materials.clear()
    lantern_glass.data.materials.append(gmat)

    # Assign Gouache Bake Shaders per prop (Pass-2: crisp hydrangea florets & vibrant bush contrast!)
    def assign_hydrangea(obj, img):
        mats = [
            make_prop_bake_mat("H_LeafDark", img, "#1b4218", "#356e28", "#619e3c", (3.5, 3.5, 3.5), 6.5, "#8ec255", 0.18, 0.34, 0.38),
            make_prop_bake_mat("H_LeafMid", img, "#285820", "#4b8a32", "#82bc4c", (3.5, 3.5, 3.5), 7.0, "#b0d96f", 0.20, 0.32, 0.44),
            make_prop_bake_mat("H_Blue", img, "#2a52a8", "#659ef0", "#cde5ff", (4.5, 4.5, 4.5), 9.0, "#eef6ff", 0.24, 0.24, 0.56, floret_voronoi=26.0),
            make_prop_bake_mat("H_Lav", img, "#55459e", "#9588e2", "#e2dcff", (4.5, 4.5, 4.5), 9.0, "#f5f2ff", 0.24, 0.24, 0.56, floret_voronoi=26.0),
            make_prop_bake_mat("H_Pink", img, "#a23e62", "#eb89a8", "#ffdce7", (4.5, 4.5, 4.5), 9.0, "#fff0f5", 0.24, 0.24, 0.56, floret_voronoi=26.0),
        ]
        for i, m in enumerate(mats):
            obj.data.materials[i] = m

    def assign_shrub(obj, img):
        mats = [
            make_prop_bake_mat("S_Wood", img, "#442a17", "#734c2d", "#9b6d46", (2.0, 6.0, 6.0), 7.0, None, 0.0, 0.28, 0.40),
            make_prop_bake_mat("S_LeafDark", img, "#214c1c", "#3e782b", "#6da640", (4.0, 4.0, 4.0), 7.5, "#98c95a", 0.18, 0.30, 0.40),
            make_prop_bake_mat("S_LeafSun", img, "#336622", "#5c9936", "#98c852", (4.0, 4.0, 4.0), 8.0, "#c8e67e", 0.20, 0.28, 0.46),
            make_prop_bake_mat("S_White", img, "#d6d0bc", "#faf7ea", "#ffffff", (6.0, 6.0, 6.0), 8.0, None, 0.0, 0.18, 0.72),
            make_prop_bake_mat("S_Gold", img, "#c47d1c", "#f2b838", "#ffe478", (6.0, 6.0, 6.0), 8.0, None, 0.0, 0.15, 0.75),
        ]
        for i, m in enumerate(mats):
            obj.data.materials[i] = m

    def assign_codex_prop(obj, img):
        palette = {
            "Ivory timber": make_prop_bake_mat("P_Timber", img, "#784924", "#bd8144", "#e3b270", (1.6, 7.0, 7.0), 6.5, "#f0ce96", 0.20, 0.34, 0.42),
            "Clay metal": make_prop_bake_mat("P_Iron", img, "#2e2a28", "#544c47", "#847970", (4.0, 4.0, 4.0), 9.0, "#b0a396", 0.26, 0.26, 0.40),
            "Clay wicker": make_prop_bake_mat("P_Wicker", img, "#855e30", "#c49352", "#e8c88d", (5.0, 5.0, 5.0), 9.0, "#f5e0ae", 0.18, 0.24, 0.44, weave_wave=22.0),
            "Clay terracotta": make_prop_bake_mat("P_Terra", img, "#853d27", "#c46342", "#e28d68", (3.0, 3.0, 3.0), 6.5, "#f0b294", 0.20, 0.26, 0.48),
            "Clay leaf": make_prop_bake_mat("P_Leaf", img, "#2e5c26", "#538c38", "#84ba52", (4.0, 4.0, 4.0), 7.0, "#aed474", 0.16, 0.26, 0.48),
            "Clay pale leaf": make_prop_bake_mat("P_PLeaf", img, "#467a32", "#70a848", "#a4cf66", (4.0, 4.0, 4.0), 7.0, None, 0.0, 0.24, 0.50),
            "Clay white flower": make_prop_bake_mat("P_WFlw", img, "#d4ceb8", "#f7f3e4", "#ffffff", (6.0, 6.0, 6.0), 8.0, None, 0.0, 0.18, 0.68),
            "Clay lavender": make_prop_bake_mat("P_Lav", img, "#756bb8", "#a59ce0", "#dad4fb", (5.0, 5.0, 5.0), 10.0, None, 0.0, 0.20, 0.56),
            "Clay pink": make_prop_bake_mat("P_Pink", img, "#be667e", "#ec9bb2", "#ffd4e0", (5.0, 5.0, 5.0), 10.0, None, 0.0, 0.20, 0.56),
            "Clay porcelain glass": make_prop_bake_mat("P_Glass", img, "#d8a848", "#ffe28a", "#fff6cf", (4.0, 4.0, 4.0), 6.0, None, 0.0, 0.15, 0.72),
        }
        for i, m in enumerate(obj.data.materials):
            if m and m.name in palette:
                obj.data.materials[i] = palette[m.name]
            else:
                obj.data.materials[i] = palette["Ivory timber"]

    groups = [
        bake_and_export_prop("prop_hydrangea_bush", hydrangea, [], assign_hydrangea, 1024),
        bake_and_export_prop("prop_coastal_shrub", shrub, [], assign_shrub, 1024),
        bake_and_export_prop("prop_pier_crate", crate, [], assign_codex_prop, 1024),
        bake_and_export_prop("prop_dock_barrel", barrel, [], assign_codex_prop, 1024),
        bake_and_export_prop("prop_harbor_lantern", lantern_post, [lantern_glass], assign_codex_prop, 1024),
        bake_and_export_prop("prop_promenade_bench", bench, [], assign_codex_prop, 1024),
    ]

    # Arrange all 6 props neatly in a studio showcase lineup for 2x2 visual audit!
    xs = [-4.2, -2.55, -1.05, 0.45, 1.95, 3.65]
    for grp, px in zip(groups, xs):
        for o in grp:
            o.hide_render = False
            o.location.x = px

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 32
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 960
    scene.render.resolution_y = 640
    scene.render.image_settings.file_format = "PNG"
    try:
        scene.view_settings.view_transform = "AgX"
    except Exception:
        pass

    world = bpy.data.worlds.new("PropsStudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.48, 0.64, 0.72, 1.0)
        bg.inputs["Strength"].default_value = 0.90

    sun_d = bpy.data.lights.new("SunKey", "SUN")
    sun_d.energy = 3.2
    sun_d.color = (1.0, 0.94, 0.82)
    sun_d.angle = math.radians(4.5)
    sun = bpy.data.objects.new("SunKey", sun_d)
    sun.rotation_euler = (math.radians(46), math.radians(-16), math.radians(28))
    scene.collection.objects.link(sun)

    bpy.ops.mesh.primitive_plane_add(size=24.0, location=(0, 0, 0.0))
    floor = bpy.context.active_object
    fmat = bpy.data.materials.new("MeadowFloor")
    fmat.use_nodes = True
    fmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = hex_lin("#7da656")
    fmat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.92
    floor.data.materials.append(fmat)

    cam_d = bpy.data.cameras.new("AuditCam")
    cam = bpy.data.objects.new("AuditCam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam

    def aim(loc, target, lens=46.0):
        cam.location = mathutils.Vector(loc)
        cam_d.lens = lens
        d = mathutils.Vector(target) - cam.location
        cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()

    shots = [
        ("front_lineup.png", (-0.2, -9.8, 1.55), (-0.2, 0.0, 0.62), 50),
        ("top52_lineup.png", (-0.2, -7.2, 8.6), (-0.2, 0.0, 0.35), 48),
        ("close_foliage.png", (-3.35, -3.15, 1.25), (-3.35, 0.0, 0.40), 52),
        ("close_dockprops.png", (1.35, -4.55, 1.85), (1.35, 0.0, 0.62), 52),
    ]
    paths = []
    for name, loc, tgt, lens in shots:
        aim(loc, tgt, lens)
        p = os.path.join(STAGE_DIR, name)
        scene.render.filepath = p
        bpy.ops.render.render(write_still=True)
        paths.append(p)
    board_path = os.path.join(STAGE_DIR, "PROPS_V1_AUDIT_BOARD.png")
    stitch_2x2_board(paths, board_path)
    print(f"[OK] Studio audit board: {board_path}")


if __name__ == "__main__":
    main()
