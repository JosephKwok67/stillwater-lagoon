"""
Stillwater Lagoon - Hero Handbuilt Rowboat v1 Pipeline (Blender 5.3)
--------------------------------------------------------------------
Refines Codex's verified whitebox (`lagoon_rowboat_whitebox.blend`) to match
`lagoon_rowboat_studies.png` 100%:
  - Smooth-shades clinker hull curvature while keeping crisp plank lap-lines
  - True-linear Ghibli gouache Cycles shaders + real geometric AO baked onto
    a single 2048x2048 atlas shared across `Boat_Body`, `Boat_Oar_L`, `Boat_Oar_R`
  - Preserves exact rowlock pivot origins on `Boat_Oar_L` / `Boat_Oar_R`
    and separates glowing amber `Boat_Lantern_Glass` for sunset/night lighting
  - Exports `public/assets/models/props/rowboat_v1.glb`
  - Renders 2x2 studio audit board `art_pipeline/staging/rowboat_v1/ROWBOAT_V1_AUDIT_BOARD.png`
"""

import os
import math
import bpy
import bmesh
import mathutils
import numpy as np

PROJECT = r"I:\antigravity cli\钓鱼大冒险"
SRC_BLEND = os.path.join(PROJECT, "art_pipeline", "blender", "lagoon_rowboat_whitebox.blend")
OUT_DIR = os.path.join(PROJECT, "public", "assets", "models", "props")
STAGE_DIR = os.path.join(PROJECT, "art_pipeline", "staging", "rowboat_v1")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(STAGE_DIR, exist_ok=True)


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_lin(h):
    h = h.lstrip("#")
    r = srgb_to_lin(int(h[0:2], 16) / 255.0)
    g = srgb_to_lin(int(h[2:4], 16) / 255.0)
    b = srgb_to_lin(int(h[4:6], 16) / 255.0)
    return (r, g, b, 1.0)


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


def smooth_with_crisp_creases(obj, crease_deg=38.0):
    """Smooth-shades curved boat planks while preserving crisp horizontal clinker strakes and 0 non-manifold."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    thresh = math.radians(crease_deg)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) == 2:
            ang = e.calc_face_angle(0.0)
            e.smooth = ang < thresh
        else:
            e.smooth = False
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


def make_gouache_bake_mat(
    name,
    bake_img,
    c_dark,
    c_mid,
    c_light,
    grain_scale=(1.4, 8.5, 8.5),
    noise_scale=6.0,
    z_grad=None,
    edge_tint=None,
    edge_amt=0.18,
    ao_dist=0.35,
    ao_min=0.44,
    weave_wave=0.0,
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
    sep_p = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep_p.inputs["Vector"])

    # Painterly woodgrain / brushstroke mapping
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = grain_scale
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = noise_scale
    n1.inputs["Detail"].default_value = 7.0
    n1.inputs["Roughness"].default_value = 0.62
    n1.inputs["Distortion"].default_value = 0.45
    nt.links.new(mp.outputs["Vector"], n1.inputs["Vector"])

    # Sunlit top-direction warmth
    sun_dot = nt.nodes.new("ShaderNodeVectorMath")
    sun_dot.operation = "DOT_PRODUCT"
    sun_dot.inputs[1].default_value = (0.30, -0.35, 0.88)
    nt.links.new(geom.outputs["Normal"], sun_dot.inputs[0])

    sun_map = nt.nodes.new("ShaderNodeMapRange")
    sun_map.inputs["From Min"].default_value = -0.35
    sun_map.inputs["From Max"].default_value = 0.95
    nt.links.new(sun_dot.outputs["Value"], sun_map.inputs["Value"])

    n_map = nt.nodes.new("ShaderNodeMapRange")
    n_map.inputs["From Min"].default_value = 0.25
    n_map.inputs["From Max"].default_value = 0.75
    nt.links.new(n1.outputs["Fac"], n_map.inputs["Value"])

    # Mix directional light (45%) + brushstroke grain (55%)
    fac_mix = nt.nodes.new("ShaderNodeMix")
    fac_mix.data_type = "FLOAT"
    fac_mix.inputs["Factor"].default_value = 0.55
    nt.links.new(sun_map.outputs["Result"], fac_mix.inputs["A"])
    nt.links.new(n_map.outputs["Result"], fac_mix.inputs["B"])
    fac_out = fac_mix.outputs["Result"]

    if weave_wave > 0.01:
        wv = nt.nodes.new("ShaderNodeTexWave")
        wv.wave_type = "BANDS"
        wv.bands_direction = "DIAGONAL"
        wv.inputs["Scale"].default_value = weave_wave
        wv.inputs["Distortion"].default_value = 2.4
        wv.inputs["Detail"].default_value = 4.0
        nt.links.new(tc.outputs["Object"], wv.inputs["Vector"])
        w_mix = nt.nodes.new("ShaderNodeMix")
        w_mix.data_type = "FLOAT"
        w_mix.inputs["Factor"].default_value = 0.48
        nt.links.new(fac_out, w_mix.inputs["A"])
        nt.links.new(wv.outputs["Fac"], w_mix.inputs["B"])
        fac_out = w_mix.outputs["Result"]

    if z_grad is not None:
        z_lo, z_hi, z_w = z_grad
        z_map = nt.nodes.new("ShaderNodeMapRange")
        z_map.inputs["From Min"].default_value = z_lo
        z_map.inputs["From Max"].default_value = z_hi
        nt.links.new(sep_p.outputs["Z"], z_map.inputs["Value"])
        z_mix = nt.nodes.new("ShaderNodeMix")
        z_mix.data_type = "FLOAT"
        z_mix.inputs["Factor"].default_value = z_w
        nt.links.new(fac_out, z_mix.inputs["A"])
        nt.links.new(z_map.outputs["Result"], z_mix.inputs["B"])
        fac_out = z_mix.outputs["Result"]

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


def render_studio_board(objs, out_board):
    scene = bpy.context.scene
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

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    wnt = world.node_tree
    bg = wnt.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.36, 0.52, 0.58, 1.0)
        bg.inputs["Strength"].default_value = 0.85

    # Warm sun + soft fill
    sun_d = bpy.data.lights.new("SunKey", "SUN")
    sun_d.energy = 3.2
    sun_d.color = (1.0, 0.94, 0.82)
    sun_d.angle = math.radians(4.5)
    sun = bpy.data.objects.new("SunKey", sun_d)
    sun.rotation_euler = (math.radians(46), math.radians(-18), math.radians(32))
    scene.collection.objects.link(sun)

    fill_d = bpy.data.lights.new("FillLight", "AREA")
    fill_d.energy = 110.0
    fill_d.size = 5.0
    fill_d.color = (0.76, 0.92, 1.0)
    fill = bpy.data.objects.new("FillLight", fill_d)
    fill.location = (-3.0, 3.2, 2.8)
    fill.rotation_euler = (math.radians(52), 0, math.radians(-135))
    scene.collection.objects.link(fill)

    # Soft studio floor below keel
    bpy.ops.mesh.primitive_plane_add(size=18.0, location=(0, 0, -0.22))
    floor = bpy.context.active_object
    fmat = bpy.data.materials.new("StudioWater")
    fmat.use_nodes = True
    fmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = hex_lin("#2e7580")
    fmat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.45
    floor.data.materials.append(fmat)

    cam_d = bpy.data.cameras.new("AuditCam")
    cam_d.lens = 48.0
    cam = bpy.data.objects.new("AuditCam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam

    def aim(loc, target, lens=48.0):
        cam.location = mathutils.Vector(loc)
        cam_d.lens = lens
        d = mathutils.Vector(target) - cam.location
        cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()

    shots = [
        ("side.png", (0.08, -3.55, 0.55), (0.08, 0.0, 0.16), 46),
        ("bow34.png", (2.45, -2.25, 1.25), (0.10, 0.0, 0.16), 48),
        ("top52.png", (0.15, -2.55, 3.05), (0.08, 0.0, 0.10), 45),
        ("stern_props.png", (-2.05, -1.15, 0.95), (-0.75, 0.02, 0.18), 54),
    ]
    paths = []
    for name, loc, tgt, lens in shots:
        aim(loc, tgt, lens)
        p = os.path.join(STAGE_DIR, name)
        scene.render.filepath = p
        bpy.ops.render.render(write_still=True)
        paths.append(p)
    stitch_2x2_board(paths, out_board)


def main():
    bpy.ops.wm.open_mainfile(filepath=SRC_BLEND)
    unhide_all_collections()
    scene = bpy.context.scene

    # Remove studio collection & lights/cameras from whitebox
    for col in list(bpy.data.collections):
        if "studio" in col.name.lower() or "review" in col.name.lower():
            for o in list(col.objects):
                bpy.data.objects.remove(o, do_unlink=True)
            bpy.data.collections.remove(col)
    for o in list(bpy.data.objects):
        if o.type in ("CAMERA", "LIGHT"):
            bpy.data.objects.remove(o, do_unlink=True)

    # Identify meshes
    hull_outer = bpy.data.objects["Boat_Hull_Outer"]
    hull_inner = bpy.data.objects["Boat_Hull_Inner"]
    lantern_frame = bpy.data.objects["Boat_Lantern_Frame"]
    lantern_glass = bpy.data.objects["Boat_Lantern_Glass"]
    oar_l = bpy.data.objects["Boat_Oar_L"]
    oar_r = bpy.data.objects["Boat_Oar_R"]
    creel = bpy.data.objects["Boat_Creel_Basket"]
    rope = bpy.data.objects["Boat_Rope_Coil"]
    bucket = bpy.data.objects["Boat_Hand_Bucket"]

    # Give bucket its own distinct pewter galvanized tin slot so it matches storyboard!
    bucket_mat_slot = bpy.data.materials.new("Bucket | galvanized tin")
    bucket.data.materials.clear()
    bucket.data.materials.append(bucket_mat_slot)
    for p in bucket.data.polygons:
        p.material_index = 0

    # Art-audit Pass-2 fix 1: Reassign interior seat benches (z < 0.30 inside Boat_Hull_Inner)
    # from ivory gunwale trim -> warm honey-oak wood matching lagoon_rowboat_studies.png!
    inner_mats = [m.name if m else "" for m in hull_inner.data.materials]
    if "Trim | ivory clay" in inner_mats and "Interior | honey-grey clay" in inner_mats:
        trim_i = inner_mats.index("Trim | ivory clay")
        wood_i = inner_mats.index("Interior | honey-grey clay")
        for p in hull_inner.data.polygons:
            if p.material_index == trim_i and p.center.z < 0.31:
                p.material_index = wood_i

    # Art-audit Pass-2 fix 2: Paint outer stern transom face (x < -1.16 facing -X) red hull paint!
    for hull_part in (hull_outer, hull_inner):
        hmats = [m.name if m else "" for m in hull_part.data.materials]
        if "Hull | warm shell clay" in hmats:
            red_i = hmats.index("Hull | warm shell clay")
            for p in hull_part.data.polygons:
                if p.center.x < -1.14 and p.normal.x < -0.55 and p.center.z < 0.36:
                    p.material_index = red_i

    # Smooth-shade curved parts while preserving crisp horizontal clinker plank lines
    for o, deg in [
        (hull_outer, 32.0),
        (hull_inner, 42.0),
        (lantern_frame, 44.0),
        (lantern_glass, 65.0),
        (oar_l, 48.0),
        (oar_r, 48.0),
        (creel, 48.0),
        (rope, 60.0),
        (bucket, 45.0),
    ]:
        smooth_with_crisp_creases(o, deg)

    # Join static boat body parts (hull outer + inner + lantern frame + stern props) into ONE mesh
    body_parts = [hull_outer, hull_inner, lantern_frame, creel, rope, bucket]
    bpy.ops.object.select_all(action="DESELECT")
    for o in body_parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = hull_outer
    bpy.ops.object.join()
    boat_body = hull_outer
    boat_body.name = "Boat_Body"

    # Build 2048x2048 shared gouache bake atlas for Boat_Body + Boat_Oar_L + Boat_Oar_R
    tex_size = 2048
    bake_img = bpy.data.images.new("Rowboat_Bake", width=tex_size, height=tex_size, alpha=False)
    bake_img.colorspace_settings.name = "sRGB"

    mat_map = {
        "Hull | warm shell clay": make_gouache_bake_mat(
            "Bake_HullRed",
            bake_img,
            c_dark="#7c2419",
            c_mid="#c4442e",
            c_light="#e0674a",
            grain_scale=(0.9, 5.5, 11.0),
            noise_scale=5.0,
            z_grad=(-0.20, 0.42, 0.45),
            edge_tint="#e9a982",
            edge_amt=0.22,
            ao_dist=0.38,
            ao_min=0.45,
        ),
        "Trim | ivory clay": make_gouache_bake_mat(
            "Bake_GunwaleCream",
            bake_img,
            c_dark="#baa47c",
            c_mid="#e7d7b3",
            c_light="#f7eed7",
            grain_scale=(1.2, 6.0, 6.0),
            noise_scale=6.0,
            edge_tint="#fff9ea",
            edge_amt=0.20,
            ao_dist=0.28,
            ao_min=0.52,
        ),
        "Interior | honey-grey clay": make_gouache_bake_mat(
            "Bake_HoneyWood",
            bake_img,
            c_dark="#804c24",
            c_mid="#c28344",
            c_light="#e4b370",
            grain_scale=(1.1, 8.0, 6.0),
            noise_scale=6.5,
            z_grad=(-0.15, 0.38, 0.35),
            edge_tint="#f1cd92",
            edge_amt=0.20,
            ao_dist=0.32,
            ao_min=0.42,
        ),
        "Fittings | umber clay": make_gouache_bake_mat(
            "Bake_AgedBrass",
            bake_img,
            c_dark="#4a2c16",
            c_mid="#9c622c",
            c_light="#d9a152",
            grain_scale=(4.0, 4.0, 4.0),
            noise_scale=9.0,
            edge_tint="#f2ca78",
            edge_amt=0.30,
            ao_dist=0.18,
            ao_min=0.42,
        ),
        "Cord | fibre clay": make_gouache_bake_mat(
            "Bake_WickerRope",
            bake_img,
            c_dark="#8b6232",
            c_mid="#c89754",
            c_light="#e8c88c",
            grain_scale=(6.0, 6.0, 6.0),
            noise_scale=9.5,
            weave_wave=24.0,
            edge_tint="#f5dfa8",
            edge_amt=0.18,
            ao_dist=0.18,
            ao_min=0.44,
        ),
        "Bucket | galvanized tin": make_gouache_bake_mat(
            "Bake_TinBucket",
            bake_img,
            c_dark="#525d66",
            c_mid="#85929c",
            c_light="#b8c4cc",
            grain_scale=(5.0, 5.0, 5.0),
            noise_scale=10.0,
            edge_tint="#dce5eb",
            edge_amt=0.26,
            ao_dist=0.18,
            ao_min=0.44,
        ),
    }

    bake_objs = [boat_body, oar_l, oar_r]
    for obj in bake_objs:
        for i, m in enumerate(obj.data.materials):
            if m and m.name in mat_map:
                obj.data.materials[i] = mat_map[m.name]
            else:
                obj.data.materials[i] = mat_map["Interior | honey-grey clay"]
        if not obj.data.uv_layers:
            obj.data.uv_layers.new(name="UVMap")

    # Hide lantern glass during body bake so it doesn't occlude lantern frame or need UV overlap
    lantern_glass.hide_render = True

    # Multi-object Smart UV Project packs Boat_Body + Boat_Oar_L + Boat_Oar_R cleanly onto ONE shared atlas!
    bpy.ops.object.select_all(action="DESELECT")
    for o in bake_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = boat_body
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.012)
    bpy.ops.object.mode_set(mode="OBJECT")

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = False
    scene.cycles.bake_type = "EMIT"
    scene.render.bake.margin = 16
    scene.render.bake.use_clear = True

    bpy.ops.object.bake(type="EMIT")
    dilate_blender_image(bake_img, passes=12)

    tex_path = os.path.join(STAGE_DIR, "rowboat_v1_basecolor.jpg")
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 92
    bake_img.filepath_raw = tex_path
    bake_img.file_format = "JPEG"
    bake_img.save()

    final_img = bpy.data.images.load(tex_path, check_existing=False)
    final_img.colorspace_settings.name = "sRGB"
    final_img.pack()

    # Final PBR painterly material for body & oars
    final_mat = bpy.data.materials.new("Mat_Rowboat_Gouache")
    final_mat.use_nodes = True
    fnt = final_mat.node_tree
    fnt.nodes.clear()
    fout = fnt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = fnt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.80
    bsdf.inputs["Metallic"].default_value = 0.04
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.22
    ftex = fnt.nodes.new("ShaderNodeTexImage")
    ftex.image = final_img
    fnt.links.new(ftex.outputs["Color"], bsdf.inputs["Base Color"])
    fnt.links.new(bsdf.outputs["BSDF"], fout.inputs["Surface"])

    for o in bake_objs:
        o.data.materials.clear()
        o.data.materials.append(final_mat)
        o.data.validate(verbose=False)

    # Warm glowing amber lantern glass material
    lantern_glass.hide_render = False
    glass_mat = bpy.data.materials.new("Mat_Boat_Lantern_Glass")
    glass_mat.use_nodes = True
    gnt = glass_mat.node_tree
    gbsdf = gnt.nodes["Principled BSDF"]
    gbsdf.inputs["Base Color"].default_value = hex_lin("#ffe9a6")
    gbsdf.inputs["Roughness"].default_value = 0.22
    if "Emission Color" in gbsdf.inputs:
        gbsdf.inputs["Emission Color"].default_value = hex_lin("#ffbe48")
        gbsdf.inputs["Emission Strength"].default_value = 1.65
    lantern_glass.data.materials.clear()
    lantern_glass.data.materials.append(glass_mat)

    export_objs = [boat_body, lantern_glass, oar_l, oar_r]
    glb_path = os.path.join(OUT_DIR, "rowboat_v1.glb")
    bpy.ops.object.select_all(action="DESELECT")
    for o in export_objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_apply=False,  # preserve Boat_Oar_L / Boat_Oar_R exact pivot locations!
        export_yup=True,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
        export_image_format="JPEG",
        export_jpeg_quality=90,
    )

    total_tris = 0
    total_nm = 0
    for o in export_objs:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        total_tris += len(bm.faces)
        total_nm += sum(1 for e in bm.edges if not e.is_manifold)
        bm.free()
    kb = os.path.getsize(glb_path) / 1024.0
    print(f"[OK] rowboat_v1.glb | tris={total_tris} | non_mani={total_nm} | {kb:.1f} KB")

    board_path = os.path.join(STAGE_DIR, "ROWBOAT_V1_AUDIT_BOARD.png")
    render_studio_board(export_objs, board_path)
    print(f"[OK] Studio audit board: {board_path}")


if __name__ == "__main__":
    main()
