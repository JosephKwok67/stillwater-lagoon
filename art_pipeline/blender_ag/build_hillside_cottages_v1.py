"""
Stillwater Lagoon - 2 Hillside Background Cottages v1 Pipeline (Blender 5.3)
----------------------------------------------------------------------------
Refines Codex's verified whiteboxes (`lagoon_hillside_cottages_whitebox.blend`)
to match `lagoon_hillside_cottages_studies.png` and our 3 front-row hero cottages:
  1. public/assets/models/environment/house_hillside_dormer.glb
     - Apricot-cream stucco, scalloped terracotta red-orange barrel tiles, projecting dormer,
       window flower boxes, cobblestone chimney & -0.75m slope foundation + glowing `Window_Glass`
  2. public/assets/models/environment/house_hillside_stonebase.glb
     - Soft sage-cream stucco, slate-blue shingle roof, side timber porch, olive shutters,
       SOLID patched rough stone chimney (fixing whitebox seam slots!) & -0.75m foundation + glowing `Window_Glass`

Bakes crisp 2048x2048 Cycles gouache + AO atlas per cottage (12-pass UV gutter dilation)
and renders 2x2 studio audit board `art_pipeline/staging/hillside_cottages_v1/HILLSIDE_COTTAGES_V1_AUDIT_BOARD.png`.
"""

import os
import math
import bpy
import bmesh
import mathutils
import numpy as np

PROJECT = r"I:\antigravity cli\钓鱼大冒险"
SRC_BLEND = os.path.join(PROJECT, "art_pipeline", "blender", "lagoon_hillside_cottages_whitebox.blend")
OUT_DIR = os.path.join(PROJECT, "public", "assets", "models", "environment")
STAGE_DIR = os.path.join(PROJECT, "art_pipeline", "staging", "hillside_cottages_v1")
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


def clean_smooth(obj, crease_deg=34.0):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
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


def patch_stonebase_chimney_core(stone_obj):
    """Plugs a full-width solid stone flue core inside Cottage 02's chimney & cap so ZERO black shadow slits appear!"""
    bm = bmesh.new()
    bm.from_mesh(stone_obj.data)
    trim_idx = 0
    for idx, m in enumerate(stone_obj.data.materials):
        if m and "trim stone" in m.name.lower():
            trim_idx = idx
            break
    # Strictly isolate chimney vertices on the western side (x < -1.05, z > 0.35)
    chim_pts = [v.co for v in bm.verts if v.co.x < -1.05 and v.co.z > 0.35]
    if chim_pts:
        x0, x1 = min(p.x for p in chim_pts), max(p.x for p in chim_pts)
        y0, y1 = min(p.y for p in chim_pts), max(p.y for p in chim_pts)
        z1 = max(p.z for p in chim_pts)
        cx = (x0 + x1) * 0.5
        cy = (y0 + y1) * 0.5
        wx = max(0.32, (x1 - x0) * 0.90)
        wy = max(0.38, (y1 - y0) * 0.90)
        h = max(2.60, z1 - 0.15)
        mat4 = mathutils.Matrix.Translation((cx, cy, 0.15 + h * 0.5)) @ mathutils.Matrix.Diagonal((wx, wy, h, 1.0))
        res = bmesh.ops.create_cube(bm, size=1.0, matrix=mat4)
        vset = set(res["verts"])
        for f in bm.faces:
            if all(v in vset for v in f.verts):
                f.material_index = trim_idx
                f.smooth = False
    bm.to_mesh(stone_obj.data)
    bm.free()
    stone_obj.data.validate(verbose=False)
    stone_obj.data.update()


def make_arch_bake_mat(
    name,
    bake_img,
    c_dark,
    c_mid,
    c_light,
    grain_scale=(1.6, 1.6, 1.6),
    noise_scale=3.8,
    voronoi_stone=0.0,
    tile_wave=0.0,
    z_grad=None,
    edge_tint=None,
    edge_amt=0.16,
    ao_dist=0.55,
    ao_min=0.44,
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

    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = grain_scale
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])

    n1 = nt.nodes.new("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = noise_scale
    n1.inputs["Detail"].default_value = 7.0
    n1.inputs["Roughness"].default_value = 0.64
    n1.inputs["Distortion"].default_value = 0.35
    nt.links.new(mp.outputs["Vector"], n1.inputs["Vector"])

    sun_dot = nt.nodes.new("ShaderNodeVectorMath")
    sun_dot.operation = "DOT_PRODUCT"
    sun_dot.inputs[1].default_value = (0.34, -0.42, 0.84)
    nt.links.new(geom.outputs["Normal"], sun_dot.inputs[0])

    sun_map = nt.nodes.new("ShaderNodeMapRange")
    sun_map.inputs["From Min"].default_value = -0.35
    sun_map.inputs["From Max"].default_value = 0.92
    nt.links.new(sun_dot.outputs["Value"], sun_map.inputs["Value"])

    n_map = nt.nodes.new("ShaderNodeMapRange")
    n_map.inputs["From Min"].default_value = 0.24
    n_map.inputs["From Max"].default_value = 0.76
    nt.links.new(n1.outputs["Fac"], n_map.inputs["Value"])

    fmix = nt.nodes.new("ShaderNodeMix")
    fmix.data_type = "FLOAT"
    fmix.inputs["Factor"].default_value = 0.56
    nt.links.new(sun_map.outputs["Result"], fmix.inputs["A"])
    nt.links.new(n_map.outputs["Result"], fmix.inputs["B"])
    fac_out = fmix.outputs["Result"]

    if voronoi_stone > 0.01:
        vor = nt.nodes.new("ShaderNodeTexVoronoi")
        vor.feature = "F1"
        vor.inputs["Scale"].default_value = voronoi_stone
        vor.inputs["Randomness"].default_value = 0.85
        nt.links.new(mp.outputs["Vector"], vor.inputs["Vector"])
        # Use Voronoi cell color brightness to tint individual hand-laid fieldstones!
        v_sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(vor.outputs["Color"], v_sep.inputs["Color"])
        vmix = nt.nodes.new("ShaderNodeMix")
        vmix.data_type = "FLOAT"
        vmix.inputs["Factor"].default_value = 0.52
        nt.links.new(fac_out, vmix.inputs["A"])
        nt.links.new(v_sep.outputs["Red"], vmix.inputs["B"])
        fac_out = vmix.outputs["Result"]

    if tile_wave > 0.01:
        wv = nt.nodes.new("ShaderNodeTexWave")
        wv.wave_type = "BANDS"
        wv.bands_direction = "Z"
        wv.inputs["Scale"].default_value = tile_wave
        wv.inputs["Distortion"].default_value = 1.6
        wv.inputs["Detail"].default_value = 3.0
        nt.links.new(tc.outputs["Object"], wv.inputs["Vector"])
        wmix = nt.nodes.new("ShaderNodeMix")
        wmix.data_type = "FLOAT"
        wmix.inputs["Factor"].default_value = 0.35
        nt.links.new(fac_out, wmix.inputs["A"])
        nt.links.new(wv.outputs["Fac"], wmix.inputs["B"])
        fac_out = wmix.outputs["Result"]

    if z_grad is not None:
        z_lo, z_hi, z_w = z_grad
        zm = nt.nodes.new("ShaderNodeMapRange")
        zm.inputs["From Min"].default_value = z_lo
        zm.inputs["From Max"].default_value = z_hi
        nt.links.new(sep_p.outputs["Z"], zm.inputs["Value"])
        zmix = nt.nodes.new("ShaderNodeMix")
        zmix.data_type = "FLOAT"
        zmix.inputs["Factor"].default_value = z_w
        nt.links.new(fac_out, zmix.inputs["A"])
        nt.links.new(zm.outputs["Result"], zmix.inputs["B"])
        fac_out = zmix.outputs["Result"]

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    cr = ramp.color_ramp
    cr.elements[0].position = 0.14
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
        pt.inputs["From Max"].default_value = 0.605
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


def process_cottage(asset_key, col_name, is_stonebase=False):
    scene = bpy.context.scene
    col = bpy.data.collections[col_name]
    meshes = [o for o in col.objects if o.type == "MESH"]

    glass_obj = None
    body_objs = []
    for o in meshes:
        if "window_glass" in o.name.lower():
            glass_obj = o
        else:
            if is_stonebase and "stone_foundation" in o.name.lower():
                patch_stonebase_chimney_core(o)
            clean_smooth(o, 32.0)
            body_objs.append(o)

    # Join exterior body meshes into ONE crisp mesh (preserving all per-face material indices!)
    bpy.ops.object.select_all(action="DESELECT")
    for o in body_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = body_objs[0]
    bpy.ops.object.join()
    body = body_objs[0]
    body.name = f"{asset_key}_Body"

    # Isolate for clean AO bake
    for o in bpy.data.objects:
        if o.type == "MESH":
            o.hide_render = (o != body)

    tex_size = 2048
    bake_img = bpy.data.images.new(f"{asset_key}_Bake", width=tex_size, height=tex_size, alpha=False)
    bake_img.colorspace_settings.name = "sRGB"

    mat_palette = {
        "Lime plaster": make_arch_bake_mat(
            "B_LimePlaster", bake_img, "#c8af86", "#ebd9b7", "#fbf1d8",
            grain_scale=(1.4, 1.4, 1.4), noise_scale=3.4, z_grad=(0.1, 2.8, 0.25), ao_dist=0.65, ao_min=0.48
        ),
        "Sage plaster": make_arch_bake_mat(
            "B_SagePlaster", bake_img, "#a9b098", "#d7dcc2", "#eef0dd",
            grain_scale=(1.4, 1.4, 1.4), noise_scale=3.4, z_grad=(0.1, 2.6, 0.25), ao_dist=0.65, ao_min=0.48
        ),
        "Warm roof clay": make_arch_bake_mat(
            "B_TerraRoof", bake_img, "#7e2817", "#c44729", "#e67446",
            grain_scale=(2.2, 2.2, 1.6), noise_scale=4.5, tile_wave=5.2, edge_tint="#f2a272", edge_amt=0.22, ao_dist=0.45, ao_min=0.48
        ),
        "Slate clay": make_arch_bake_mat(
            "B_SlateRoof", bake_img, "#2b3f52", "#4d6d86", "#7a9cb5",
            grain_scale=(2.2, 2.2, 1.6), noise_scale=4.8, tile_wave=5.6, edge_tint="#a6c1d4", edge_amt=0.20, ao_dist=0.45, ao_min=0.48
        ),
        "Weathered oak clay": make_arch_bake_mat(
            "B_Timber", bake_img, "#54351e", "#8f5f36", "#bd8a56",
            grain_scale=(1.6, 5.5, 5.5), noise_scale=5.8, edge_tint="#d9ad7a", edge_amt=0.18, ao_dist=0.42, ao_min=0.46
        ),
        "Cut stone": make_arch_bake_mat(
            "B_Fieldstone", bake_img, "#626469", "#a39a87", "#d4c7ac",
            grain_scale=(1.5, 1.5, 2.2), noise_scale=4.2, voronoi_stone=3.8, z_grad=(-0.6, 1.6, 0.25),
            edge_tint="#e8dcc4", edge_amt=0.18, ao_dist=0.40, ao_min=0.58
        ),
        "Trim stone clay": make_arch_bake_mat(
            "B_TrimStone", bake_img, "#7c7564", "#b8ac92", "#ded4bd",
            grain_scale=(2.0, 2.0, 2.0), noise_scale=4.5, voronoi_stone=3.0, edge_tint="#efe7d2", edge_amt=0.18, ao_dist=0.35, ao_min=0.62
        ),
        "Leaf clay": make_arch_bake_mat(
            "B_Leaf", bake_img, "#2b5924", "#4f8836", "#81b850",
            grain_scale=(3.5, 3.5, 3.5), noise_scale=6.5, ao_dist=0.25, ao_min=0.46
        ),
        "Blossom clay": make_arch_bake_mat(
            "B_Blossom", bake_img, "#cc6e82", "#f5a6b8", "#fff0d6",
            grain_scale=(4.0, 4.0, 4.0), noise_scale=8.0, ao_dist=0.20, ao_min=0.58
        ),
        "Frosted glazing": make_arch_bake_mat(
            "B_GlazeFallback", bake_img, "#d1a34b", "#ffe396", "#fff6d6",
            grain_scale=(2.0, 2.0, 2.0), noise_scale=4.0, ao_dist=0.20, ao_min=0.72
        ),
    }

    for i, m in enumerate(body.data.materials):
        if m and m.name in mat_palette:
            body.data.materials[i] = mat_palette[m.name]
        else:
            body.data.materials[i] = mat_palette["Lime plaster"]

    if not body.data.uv_layers:
        body.data.uv_layers.new(name="UVMap")
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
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

    tex_path = os.path.join(STAGE_DIR, f"{asset_key}_basecolor.jpg")
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 91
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
    bsdf.inputs["Roughness"].default_value = 0.87
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.14
    ftex = fnt.nodes.new("ShaderNodeTexImage")
    ftex.image = final_img
    fnt.links.new(ftex.outputs["Color"], bsdf.inputs["Base Color"])
    fnt.links.new(bsdf.outputs["BSDF"], fout.inputs["Surface"])

    body.data.materials.clear()
    body.data.materials.append(final_mat)
    body.data.validate(verbose=False)

    export_objs = [body]
    if glass_obj is not None:
        glass_obj.name = "Window_Glass"
        wmat = bpy.data.materials.new(f"Mat_{asset_key}_WindowGlass")
        wmat.use_nodes = True
        wbsdf = wmat.node_tree.nodes["Principled BSDF"]
        wbsdf.inputs["Base Color"].default_value = hex_lin("#ffe4a0")
        wbsdf.inputs["Roughness"].default_value = 0.24
        if "Emission Color" in wbsdf.inputs:
            wbsdf.inputs["Emission Color"].default_value = hex_lin("#ffb94c")
            wbsdf.inputs["Emission Strength"].default_value = 0.85
        glass_obj.data.materials.clear()
        glass_obj.data.materials.append(wmat)
        export_objs.append(glass_obj)

    glb_path = os.path.join(OUT_DIR, f"{asset_key}.glb")
    bpy.ops.object.select_all(action="DESELECT")
    for o in export_objs:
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
    for o in export_objs:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        tris += len(bm.faces)
        nm += sum(1 for e in bm.edges if not e.is_manifold)
        bm.free()
    kb = os.path.getsize(glb_path) / 1024.0
    print(f"[OK] {asset_key:26s} | tris={tris:4d} | non_mani={nm} | {kb:.1f} KB")
    return export_objs


def main():
    bpy.ops.wm.open_mainfile(filepath=SRC_BLEND)
    unhide_all_collections()
    scene = bpy.context.scene

    for col in list(bpy.data.collections):
        if "studio" in col.name.lower():
            for o in list(col.objects):
                bpy.data.objects.remove(o, do_unlink=True)
            bpy.data.collections.remove(col)
    for o in list(bpy.data.objects):
        if o.type in ("CAMERA", "LIGHT"):
            bpy.data.objects.remove(o, do_unlink=True)

    c1 = process_cottage("house_hillside_dormer", "01 - Hillside Cottage Dormer", is_stonebase=False)
    c2 = process_cottage("house_hillside_stonebase", "02 - Hillside Cottage StoneBase", is_stonebase=True)

    # Line up both cottages cleanly for 2x2 studio visual inspection
    for o in c1:
        o.hide_render = False
        o.location.x = -2.85
    for o in c2:
        o.hide_render = False
        o.location.x = 2.85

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

    world = bpy.data.worlds.new("CottageStudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.48, 0.68, 0.78, 1.0)
        bg.inputs["Strength"].default_value = 0.88

    sun_d = bpy.data.lights.new("SunKey", "SUN")
    sun_d.energy = 3.2
    sun_d.color = (1.0, 0.94, 0.82)
    sun_d.angle = math.radians(4.5)
    sun = bpy.data.objects.new("SunKey", sun_d)
    sun.rotation_euler = (math.radians(46), math.radians(-20), math.radians(28))
    scene.collection.objects.link(sun)

    bpy.ops.mesh.primitive_plane_add(size=36.0, location=(0, 0, -0.02))
    floor = bpy.context.active_object
    fmat = bpy.data.materials.new("GrassFloor")
    fmat.use_nodes = True
    fmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = hex_lin("#6e9c4a")
    fmat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.92
    floor.data.materials.append(fmat)

    cam_d = bpy.data.cameras.new("AuditCam")
    cam = bpy.data.objects.new("AuditCam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam

    def aim(loc, target, lens=44.0):
        cam.location = mathutils.Vector(loc)
        cam_d.lens = lens
        d = mathutils.Vector(target) - cam.location
        cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()

    shots = [
        ("front34.png", (-0.2, -10.8, 3.6), (0.0, 0.0, 1.55), 46),
        ("rear34.png", (0.8, 10.6, 3.8), (0.0, 0.0, 1.55), 46),
        ("top52.png", (0.0, -7.8, 10.2), (0.0, 0.0, 1.15), 44),
        ("chimney_close.png", (0.2, -5.6, 2.25), (2.45, -0.35, 1.65), 52),
    ]
    paths = []
    for name, loc, tgt, lens in shots:
        aim(loc, tgt, lens)
        p = os.path.join(STAGE_DIR, name)
        scene.render.filepath = p
        bpy.ops.render.render(write_still=True)
        paths.append(p)
    board_path = os.path.join(STAGE_DIR, "HILLSIDE_COTTAGES_V1_AUDIT_BOARD.png")
    stitch_2x2_board(paths, board_path)
    print(f"[OK] Studio audit board: {board_path}")


if __name__ == "__main__":
    main()
