"""
Stillwater Isle v2.0 - East Harbor & Merchant Schooner 4 Assets Pipeline (Blender 5.3)
--------------------------------------------------------------------------------------
Refines Codex's verified whiteboxes (`stillwater_harbor_trade_whitebox.blend`)
matching `stillwater_harbor_industry_studies.png` gouache palettes:
  1. public/assets/models/environment/landmark_customs_wharf.glb
     - Customs Wharf & Jib Crane (7.6m x 5.2m): honey timber siding, slate/sea-blue shingle roof,
       braced wharf jib crane + hook, bollards, cargo crates, -0.75m stone plinth & glowing Window_Glass
  2. public/assets/models/environment/landmark_smokehouse_cannery.glb
     - Smokehouse & Cannery (5.6m x 4.4m): terracotta roof, brick firebox & chimney flue,
       amber glass jar display shelf, outdoor fish drying rack, -0.75m plinth & glowing Window_Glass
  3. public/assets/models/environment/landmark_shipyard_guild.glb
     - Shipyard & Rope Guild (6.8m x 4.8m): sea-pine green double barn doors, slate shingle roof,
       covered drydock canopy with wooden boat ribs on trestles, coiled ropes, glowing Window_Glass + lamps
  4. public/assets/models/props/prop_merchant_schooner.glb
     - Coastal Merchant Schooner (7.2m x 2.6m, bow pointing +X): coral-red clinker hull strakes,
       cream sheer stripe, honey cargo crates, glowing stern cabin windows (`Window_Glass`),
       and SEPARATE `Ship_Sails` at exact pivot [-0.77, 0.0, 2.09] for live wind billowing & furling!

Bakes 2048px Cycles gouache + subtle AO textures (12-pass UV bleed dilation), exports 4 GLBs,
and renders 2x2 studio audit board `art_pipeline/staging/harbor_trade_v2/HARBOR_TRADE_V2_AUDIT_BOARD.png`.
"""

import os
import math
import bpy
import bmesh
import mathutils
import numpy as np

PROJECT = r"I:\antigravity cli\钓鱼大冒险"
SRC_BLEND = os.path.join(PROJECT, "art_pipeline", "blender", "stillwater_harbor_trade_whitebox.blend")
ENV_OUT_DIR = os.path.join(PROJECT, "public", "assets", "models", "environment")
PROP_OUT_DIR = os.path.join(PROJECT, "public", "assets", "models", "props")
STAGE_DIR = os.path.join(PROJECT, "art_pipeline", "staging", "harbor_trade_v2")
os.makedirs(ENV_OUT_DIR, exist_ok=True)
os.makedirs(PROP_OUT_DIR, exist_ok=True)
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
    valid = rgb.sum(axis=2) > 0.02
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


def make_gouache_bake_mat(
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
    ao_min=0.46,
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
        v_sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(vor.outputs["Color"], v_sep.inputs["Color"])
        vmix = nt.nodes.new("ShaderNodeMix")
        vmix.data_type = "FLOAT"
        vmix.inputs["Factor"].default_value = 0.48
        nt.links.new(fac_out, vmix.inputs["A"])
        nt.links.new(v_sep.outputs["Red"], vmix.inputs["B"])
        fac_out = vmix.outputs["Result"]

    if tile_wave > 0.01:
        wv = nt.nodes.new("ShaderNodeTexWave")
        wv.wave_type = "BANDS"
        wv.bands_direction = "Z"
        wv.inputs["Scale"].default_value = tile_wave
        wv.inputs["Distortion"].default_value = 1.5
        wv.inputs["Detail"].default_value = 3.0
        nt.links.new(tc.outputs["Object"], wv.inputs["Vector"])
        wmix = nt.nodes.new("ShaderNodeMix")
        wmix.data_type = "FLOAT"
        wmix.inputs["Factor"].default_value = 0.34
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


def build_harbor_trade_palette(bake_img):
    return {
        "实心砂浆石基": make_gouache_bake_mat(
            "HT_MortarBase", bake_img, "#53575d", "#837e73", "#aea696",
            grain_scale=(1.4, 1.4, 2.0), noise_scale=4.0, voronoi_stone=3.2, z_grad=(-0.7, 0.5, 0.25),
            edge_tint="#d4cbb8", edge_amt=0.16, ao_dist=0.48, ao_min=0.56
        ),
        "石灰石 | 暖灰": make_gouache_bake_mat(
            "HT_LimeWarm", bake_img, "#7d7361", "#b5a890", "#ded2ba",
            grain_scale=(1.6, 1.6, 2.0), noise_scale=4.2, voronoi_stone=3.4,
            edge_tint="#f2e8d4", edge_amt=0.18, ao_dist=0.42, ao_min=0.58
        ),
        "石灰石 | 青灰": make_gouache_bake_mat(
            "HT_LimeSlate", bake_img, "#52606c", "#7c8d99", "#a9bac4",
            grain_scale=(1.6, 1.6, 2.0), noise_scale=4.4, voronoi_stone=3.6,
            edge_tint="#cddce3", edge_amt=0.18, ao_dist=0.42, ao_min=0.56
        ),
        "石灰抹面 | 乳黄": make_gouache_bake_mat(
            "HT_StuccoCream", bake_img, "#ccb282", "#efdcb2", "#fcf2d6",
            grain_scale=(1.2, 1.2, 1.2), noise_scale=3.2, z_grad=(0.2, 3.8, 0.26), ao_dist=0.62, ao_min=0.52
        ),
        "木构 | 蜂蜜": make_gouache_bake_mat(
            "HT_HoneyWood", bake_img, "#78491f", "#b67838", "#e2a762",
            grain_scale=(1.5, 5.2, 5.2), noise_scale=5.4, edge_tint="#f2c68c", edge_amt=0.18, ao_dist=0.42, ao_min=0.48
        ),
        "木构 | 烟熏橡木": make_gouache_bake_mat(
            "HT_SmokedOak", bake_img, "#3d2311", "#6a3f20", "#966138",
            grain_scale=(1.5, 5.6, 5.6), noise_scale=5.8, edge_tint="#b88252", edge_amt=0.16, ao_dist=0.42, ao_min=0.46
        ),
        "瓦 | 青灰": make_gouache_bake_mat(
            "HT_SlateTile", bake_img, "#2b3d4e", "#4d6b82", "#7899b0",
            grain_scale=(2.0, 2.0, 1.6), noise_scale=4.8, tile_wave=5.4, edge_tint="#a9c5d8", edge_amt=0.20, ao_dist=0.44, ao_min=0.48
        ),
        "瓦 | 柔雾海蓝": make_gouache_bake_mat(
            "HT_SeaBlueTile", bake_img, "#3b5d73", "#628ea8", "#91bad1",
            grain_scale=(2.0, 2.0, 1.6), noise_scale=4.8, tile_wave=5.4, edge_tint="#c0dff0", edge_amt=0.18, ao_dist=0.44, ao_min=0.50
        ),
        "瓦 | 浅陶红": make_gouache_bake_mat(
            "HT_TerraLight", bake_img, "#842916", "#ca4d2c", "#eb7c4e",
            grain_scale=(2.0, 2.0, 1.6), noise_scale=4.4, tile_wave=5.2, edge_tint="#f6ac80", edge_amt=0.22, ao_dist=0.44, ao_min=0.48
        ),
        "瓦 | 蜜陶红": make_gouache_bake_mat(
            "HT_TerraHoney", bake_img, "#9b3d1b", "#dc6735", "#f69860",
            grain_scale=(2.0, 2.0, 1.6), noise_scale=4.4, tile_wave=5.2, edge_tint="#fcd0a6", edge_amt=0.20, ao_dist=0.44, ao_min=0.50
        ),
        "砖体 | 烟陶": make_gouache_bake_mat(
            "HT_SmokeBrick", bake_img, "#6b2618", "#ab442b", "#d66b47",
            grain_scale=(2.2, 2.2, 3.0), noise_scale=5.0, voronoi_stone=4.6,
            edge_tint="#eba07a", edge_amt=0.18, ao_dist=0.40, ao_min=0.48
        ),
        "砖体 | 蜜陶": make_gouache_bake_mat(
            "HT_HoneyBrick", bake_img, "#9d4d20", "#da7c38", "#f6ad62",
            grain_scale=(2.4, 2.4, 2.4), noise_scale=5.2,
            edge_tint="#ffe09e", edge_amt=0.18, ao_dist=0.35, ao_min=0.52
        ),
        "门 | 海松绿": make_gouache_bake_mat(
            "HT_PineGreenDoor", bake_img, "#25574c", "#448676", "#72b3a0",
            grain_scale=(2.0, 5.2, 5.2), noise_scale=5.2, edge_tint="#9cd4c4", edge_amt=0.18, ao_dist=0.38, ao_min=0.50
        ),
        "铁件 | 暗石色": make_gouache_bake_mat(
            "HT_ForgedIron", bake_img, "#20252a", "#404952", "#6b7882",
            grain_scale=(3.0, 3.0, 3.0), noise_scale=5.5, edge_tint="#9aa7b0", edge_amt=0.20, ao_dist=0.30, ao_min=0.50
        ),
        "船漆 | 暗珊瑚": make_gouache_bake_mat(
            "HT_HullCoralDk", bake_img, "#731e16", "#b33827", "#dc5b43",
            grain_scale=(4.6, 1.8, 3.0), noise_scale=5.2, z_grad=(-0.55, 0.9, 0.32),
            edge_tint="#f2896e", edge_amt=0.18, ao_dist=0.40, ao_min=0.48
        ),
        "船漆 | 暖珊瑚": make_gouache_bake_mat(
            "HT_HullCoralWarm", bake_img, "#8e2a1b", "#d14c32", "#f07a59",
            grain_scale=(4.6, 1.8, 3.0), noise_scale=5.2, z_grad=(-0.3, 1.3, 0.28),
            edge_tint="#f8aa8b", edge_amt=0.18, ao_dist=0.40, ao_min=0.50
        ),
        "帆布 | 乳白": make_gouache_bake_mat(
            "HT_SailCanvas", bake_img, "#c4b495", "#ede4cd", "#fffcf2",
            grain_scale=(3.0, 3.0, 3.0), noise_scale=4.8, edge_tint="#ffffff", edge_amt=0.14, ao_dist=0.35, ao_min=0.60
        ),
        "帆边 | 亚麻": make_gouache_bake_mat(
            "HT_FlaxRope", bake_img, "#7d5f39", "#b8935f", "#dfc18d",
            grain_scale=(4.0, 4.0, 4.0), noise_scale=6.2, edge_tint="#f2ddb0", edge_amt=0.16, ao_dist=0.32, ao_min=0.52
        ),
        "窗格 | 蜂蜜色粘土": make_gouache_bake_mat(
            "HT_AmberJar", bake_img, "#b56f1e", "#eca93d", "#ffdc7d",
            grain_scale=(3.0, 3.0, 3.0), noise_scale=5.0, edge_tint="#fff2b8", edge_amt=0.20, ao_dist=0.25, ao_min=0.66
        ),
    }


def bake_single_mesh(mesh_obj, asset_tag, tex_size, ao_occluders=None):
    scene = bpy.context.scene
    for o in bpy.data.objects:
        if o.type == "MESH":
            o.hide_render = (o != mesh_obj) and (ao_occluders is None or o not in ao_occluders)

    bake_img = bpy.data.images.new(f"{asset_tag}_Bake", width=tex_size, height=tex_size, alpha=False)
    bake_img.colorspace_settings.name = "sRGB"

    palette = build_harbor_trade_palette(bake_img)
    for i, m in enumerate(mesh_obj.data.materials):
        mname = m.name if m else ""
        if mname in palette:
            mesh_obj.data.materials[i] = palette[mname]
        else:
            print(f"  [WARN] Unmapped material '{mname}' on {mesh_obj.name}, falling back to HoneyWood")
            mesh_obj.data.materials[i] = palette["木构 | 蜂蜜"]

    if not mesh_obj.data.uv_layers:
        mesh_obj.data.uv_layers.new(name="UVMap")

    bpy.ops.object.select_all(action="DESELECT")
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = mesh_obj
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

    tex_path = os.path.join(STAGE_DIR, f"{asset_tag}_basecolor.jpg")
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 90
    bake_img.filepath_raw = tex_path
    bake_img.file_format = "JPEG"
    bake_img.save()

    final_img = bpy.data.images.load(tex_path, check_existing=False)
    final_img.colorspace_settings.name = "sRGB"
    final_img.pack()

    final_mat = bpy.data.materials.new(f"Mat_{asset_tag}")
    final_mat.use_nodes = True
    fnt = final_mat.node_tree
    fnt.nodes.clear()
    fout = fnt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = fnt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.86
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.14
    ftex = fnt.nodes.new("ShaderNodeTexImage")
    ftex.image = final_img
    fnt.links.new(ftex.outputs["Color"], bsdf.inputs["Base Color"])
    fnt.links.new(bsdf.outputs["BSDF"], fout.inputs["Surface"])

    mesh_obj.data.materials.clear()
    mesh_obj.data.materials.append(final_mat)
    mesh_obj.data.validate(verbose=False)


def process_harbor_asset(asset_key, col_name, out_dir):
    col = bpy.data.collections[col_name]
    meshes = [o for o in col.objects if o.type == "MESH"]

    glass_objs = []
    sails_obj = None
    body_objs = []
    for o in meshes:
        low = o.name.lower()
        if "window_glass" in low or "lamp_clay" in low:
            glass_objs.append(o)
        elif "ship_sails" in low:
            clean_smooth(o, 36.0)
            sails_obj = o
        else:
            clean_smooth(o, 32.0)
            body_objs.append(o)

    bpy.ops.object.select_all(action="DESELECT")
    for o in body_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = body_objs[0]
    if len(body_objs) > 1:
        bpy.ops.object.join()
    body = body_objs[0]
    body.name = f"{asset_key}_Body"

    bake_single_mesh(body, asset_key, 2048, ao_occluders=[sails_obj] if sails_obj else None)

    export_objs = [body]

    # Preserve Ship_Sails at exact pivot [-0.77, 0.0, 2.09] with its own crisp 1024px canvas bake!
    if sails_obj is not None:
        sails_obj.name = "Ship_Sails"
        bake_single_mesh(sails_obj, f"{asset_key}_Sails", 1024, ao_occluders=[body])
        export_objs.append(sails_obj)

    if glass_objs:
        if len(glass_objs) > 1:
            bpy.ops.object.select_all(action="DESELECT")
            for g in glass_objs:
                g.select_set(True)
            bpy.context.view_layer.objects.active = glass_objs[0]
            bpy.ops.object.join()
        glass = glass_objs[0]
        glass.name = "Window_Glass"
        wmat = bpy.data.materials.new(f"Mat_{asset_key}_WindowGlass")
        wmat.use_nodes = True
        wbsdf = wmat.node_tree.nodes["Principled BSDF"]
        wbsdf.inputs["Base Color"].default_value = hex_lin("#ffe4a0")
        wbsdf.inputs["Roughness"].default_value = 0.24
        if "Emission Color" in wbsdf.inputs:
            wbsdf.inputs["Emission Color"].default_value = hex_lin("#ffb94c")
            wbsdf.inputs["Emission Strength"].default_value = 0.85
        glass.data.materials.clear()
        glass.data.materials.append(wmat)
        export_objs.append(glass)

    glb_path = os.path.join(out_dir, f"{asset_key}.glb")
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
        export_jpeg_quality=88,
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
    print(f"[OK] {asset_key:30s} | tris={tris:4d} | non_mani={nm} | {kb:.1f} KB")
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

    g1 = process_harbor_asset("landmark_customs_wharf", "01 - Customs Wharf", ENV_OUT_DIR)
    g2 = process_harbor_asset("landmark_smokehouse_cannery", "02 - Smokehouse Cannery", ENV_OUT_DIR)
    g3 = process_harbor_asset("landmark_shipyard_guild", "03 - Shipyard Guild", ENV_OUT_DIR)
    g4 = process_harbor_asset("prop_merchant_schooner", "04 - Merchant Schooner", PROP_OUT_DIR)

    # Line up all 4 harbor assets cleanly for 2x2 studio visual inspection
    offsets = [(g1, -13.0, 0.0), (g2, -4.4, 0.0), (g3, 4.0, 0.0), (g4, 13.0, 0.55)]
    for grp, ox, oz in offsets:
        for o in grp:
            o.hide_render = False
            o.location.x += ox
            o.location.z += oz

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 32
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 640
    scene.render.image_settings.file_format = "PNG"
    try:
        scene.view_settings.view_transform = "AgX"
    except Exception:
        pass

    world = bpy.data.worlds.new("HarborTradeStudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.50, 0.72, 0.82, 1.0)
        bg.inputs["Strength"].default_value = 0.88

    sun_d = bpy.data.lights.new("SunKey", "SUN")
    sun_d.energy = 3.2
    sun_d.color = (1.0, 0.94, 0.82)
    sun_d.angle = math.radians(4.5)
    sun = bpy.data.objects.new("SunKey", sun_d)
    sun.rotation_euler = (math.radians(46), math.radians(-22), math.radians(28))
    scene.collection.objects.link(sun)

    bpy.ops.mesh.primitive_plane_add(size=120.0, location=(0, 0, -0.02))
    floor = bpy.context.active_object
    fmat = bpy.data.materials.new("HarborFloor")
    fmat.use_nodes = True
    fmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = hex_lin("#578d99")
    fmat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.88
    floor.data.materials.append(fmat)

    cam_d = bpy.data.cameras.new("AuditCam")
    cam = bpy.data.objects.new("AuditCam", cam_d)
    scene.collection.objects.link(cam)
    scene.camera = cam

    def aim(loc, target, lens=40.0):
        cam.location = mathutils.Vector(loc)
        cam_d.lens = lens
        d = mathutils.Vector(target) - cam.location
        cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()

    shots = [
        ("front34.png", (-0.5, -31.0, 8.2), (0.0, 0.0, 2.3), 38),
        ("rear34.png", (1.5, 30.0, 8.5), (0.0, 0.0, 2.3), 38),
        ("top52.png", (0.0, -23.0, 24.0), (0.0, 0.0, 1.5), 38),
        ("schooner_shipyard.png", (9.0, -13.5, 4.6), (8.8, 0.0, 2.2), 42),
    ]
    paths = []
    for name, loc, tgt, lens in shots:
        aim(loc, tgt, lens)
        p = os.path.join(STAGE_DIR, name)
        scene.render.filepath = p
        bpy.ops.render.render(write_still=True)
        paths.append(p)
    board_path = os.path.join(STAGE_DIR, "HARBOR_TRADE_V2_AUDIT_BOARD.png")
    stitch_2x2_board(paths, board_path)
    print(f"[OK] Studio audit board: {board_path}")


if __name__ == "__main__":
    main()
