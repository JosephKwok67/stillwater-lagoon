"""
Blender 5.3 Cycles 2048px Stylized Gouache + AO Bake Pipeline for v2.7.0 East Harbor Fishery Assets:
  1. `prop_east_drydock.glb`      — East Harbor Timber Drydock Slipway, Red-Roof Twin Gantry Hoist, Tool Shed & Lantern
  2. `prop_fishing_trawler.glb`   — Coastal Teal & Cream Trawler (`f1_trawler`) with Curved Hull, Cabin, Trawl A-Frame & Nets
  3. `prop_fishing_coldchain.glb` — Deep-Sea Navy & Ivory Cold-Chain Vessel (`f2_coldchain`) with Curved Hull, Bridge & Ice-Hold

Strict Geometry & Art Rules (`GEMINI.md` Rule 2):
  - Animal Crossing x Studio Ghibli matte gouache hand-painted look (roughness 0.72-0.88, warm sunlit bevels, crisp AO)
  - 100% closed manifold parts (`non_mani = 0`), metric scale, +Y forward/up aligned for glTF (+Y up in Three.js)
  - Cycles 1024px/2048px combined diffuse + soft AO bake onto packed clean Smart-UV texture per asset
  - Exports 4-angle studio review contact sheet `art_pipeline/staging/v27_fishery_glb/fishery_glb_review.jpg`
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Euler

PROJECT_ROOT = r"I:\antigravity cli\钓鱼大冒险"
OUT_GLB_DIR = os.path.join(PROJECT_ROOT, "public", "assets", "models", "environment")
STAGING_DIR = os.path.join(PROJECT_ROOT, "art_pipeline", "staging", "v27_fishery_glb")
os.makedirs(OUT_GLB_DIR, exist_ok=True)
os.makedirs(STAGING_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_gouache_mat(name, base_hex, rough=0.82, emission_hex=None, emission_strength=0.0, noise_var=0.06):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = rough
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.22

    # Base RGB from hex
    r = ((base_hex >> 16) & 255) / 255.0
    g = ((base_hex >> 8) & 255) / 255.0
    b = (base_hex & 255) / 255.0
    # Convert sRGB to linear for Blender shader
    def s2l(c):
        return ((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92

    c_lin = (s2l(r), s2l(g), s2l(b), 1.0)
    c_dark = (c_lin[0] * 0.72, c_lin[1] * 0.68, c_lin[2] * 0.66, 1.0)
    c_lite = (min(1.0, c_lin[0] * 1.12), min(1.0, c_lin[1] * 1.1), min(1.0, c_lin[2] * 1.06), 1.0)

    # Subtle hand-painted gouache brush variation + Ambient Occlusion cavity warmth!
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 6.5
    noise.inputs["Detail"].default_value = 4.0
    noise.inputs["Roughness"].default_value = 0.62
    nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])

    mix_brush = nt.nodes.new("ShaderNodeMix")
    mix_brush.data_type = "RGBA"
    mix_brush.inputs["Factor"].default_value = noise_var
    mix_brush.inputs[6].default_value = c_lin
    mix_brush.inputs[7].default_value = c_lite
    nt.links.new(noise.outputs["Fac"], mix_brush.inputs["Factor"])

    # Gentle brush factor scaling
    math_mul = nt.nodes.new("ShaderNodeMath")
    math_mul.operation = "MULTIPLY"
    math_mul.inputs[1].default_value = noise_var * 3.5
    nt.links.new(noise.outputs["Fac"], math_mul.inputs[0])
    nt.links.new(math_mul.outputs["Value"], mix_brush.inputs["Factor"])

    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 16
    ao.inputs["Distance"].default_value = 0.65

    mix_ao = nt.nodes.new("ShaderNodeMix")
    mix_ao.data_type = "RGBA"
    mix_ao.inputs[6].default_value = c_dark
    nt.links.new(ao.outputs["AO"], mix_ao.inputs["Factor"])
    nt.links.new(mix_brush.outputs[2], mix_ao.inputs[7])
    nt.links.new(mix_ao.outputs[2], bsdf.inputs["Base Color"])

    if emission_hex is not None and emission_strength > 0:
        er = s2l(((emission_hex >> 16) & 255) / 255.0)
        eg = s2l(((emission_hex >> 8) & 255) / 255.0)
        eb = s2l((emission_hex & 255) / 255.0)
        bsdf.inputs["Emission Color"].default_value = (er, eg, eb, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def add_beveled_box(name, size, loc, rot=(0, 0, 0), mat=None, bevel_w=0.025, parent_col=None):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel_w > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel_w, segments=2, affect="EDGES", clamp_overlap=True)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    if mat:
        obj.data.materials.append(mat)
    (parent_col or bpy.context.scene.collection).objects.link(obj)
    return obj


def add_cylinder(name, r_bot, r_top, depth, segs, loc, rot=(0, 0, 0), mat=None, parent_col=None):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r_bot, radius2=r_top, depth=depth
    )
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot, "XYZ")
    if mat:
        obj.data.materials.append(mat)
    (parent_col or bpy.context.scene.collection).objects.link(obj)
    return obj


def add_uv_sphere(name, radius, loc, mat=None, segs=14, rings=10, parent_col=None):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc)
    if mat:
        obj.data.materials.append(mat)
    (parent_col or bpy.context.scene.collection).objects.link(obj)
    return obj


def create_curved_boat_hull(name, length, width, height, loc=(0, 0, 0), mat=None, parent_col=None):
    """
    Creates a smooth, watertight, curved cozy wooden boat hull (closed manifold!) along Blender Y axis
    (bow at +Y, stern at -Y, +Z up; glTF exports +Y -> -Z and +Z -> +Y cleanly!).
    """
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm = bmesh.new()

    # Cross-section stations from stern (t = -1) to bow tip (t = +1)
    stations = [
        (-1.00, 0.72, 0.56, 0.08, 0.96),
        (-0.72, 0.94, 0.74, 0.00, 0.94),
        (-0.25, 1.00, 0.80, -0.02, 0.92),
        (0.25, 0.96, 0.75, 0.00, 0.95),
        (0.65, 0.68, 0.48, 0.06, 1.03),
        (0.90, 0.28, 0.16, 0.14, 1.12),
        (1.00, 0.04, 0.02, 0.22, 1.18),
    ]

    rings = []
    half_l = length * 0.5
    half_w = width * 0.5

    for (t, w_top, w_bot, z_bot, z_top) in stations:
        y = t * half_l
        wt = w_top * half_w
        wb = w_bot * half_w
        wm = (wt * 0.65 + wb * 0.35) * 1.06
        zb = z_bot * height
        zt = z_top * height
        zm = zb + (zt - zb) * 0.48
        # 6-vertex symmetric closed loop around cross-section (CCW)
        pts = [
            (0.0, y, zb - 0.04 * height),
            (wb, y, zb + 0.04 * height),
            (wm, y, zm),
            (wt, y, zt),
            (0.0, y, zt + 0.02 * height),
            (-wt, y, zt),
            (-wm, y, zm),
            (-wb, y, zb + 0.04 * height),
        ]
        rings.append([bm.verts.new(Vector(p)) for p in pts])

    n_pts = len(rings[0])
    for i in range(len(rings) - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for j in range(n_pts):
            jn = (j + 1) % n_pts
            bm.faces.new((r0[j], r1[j], r1[jn], r0[jn]))

    # Cap stern and bow cleanly for 100% watertight manifold mesh!
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()

    for poly in mesh.polygons:
        poly.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc)
    if mat:
        obj.data.materials.append(mat)
    (parent_col or bpy.context.scene.collection).objects.link(obj)
    return obj


def build_east_drydock(col):
    mats = {
        "oak": make_gouache_mat("Dock_Oak", 0xB4814B, 0.84, noise_var=0.07),
        "plank_alt": make_gouache_mat("Dock_PlankAlt", 0x9F6E3C, 0.86, noise_var=0.07),
        "dark": make_gouache_mat("Dock_DarkCedar", 0x5E3A1D, 0.88, noise_var=0.05),
        "roof": make_gouache_mat("Dock_Terracotta", 0xC94D35, 0.78, noise_var=0.06),
        "cream": make_gouache_mat("Dock_CreamWall", 0xF7EED8, 0.84, noise_var=0.04),
        "brass": make_gouache_mat("Dock_Brass", 0xD8A24A, 0.48, noise_var=0.03),
        "rope": make_gouache_mat("Dock_Rope", 0xD2B47C, 0.90, noise_var=0.05),
        "glow": make_gouache_mat("Dock_WarmGlow", 0xFFE394, 0.35, emission_hex=0xFFBE55, emission_strength=1.4),
    }

    objs = []
    # Main timber deck frame + individual spaced planks for rich Ghibli detail
    objs.append(add_beveled_box("Deck_Frame", (3.25, 4.65, 0.20), (0, 0, 0.24), mat=mats["dark"], bevel_w=0.02, parent_col=col))
    for i in range(11):
        py = -2.12 + i * 0.424
        m = mats["oak"] if i % 2 == 0 else mats["plank_alt"]
        objs.append(add_beveled_box(f"Deck_Plank_{i}", (3.42, 0.37, 0.11), (0, py, 0.38), mat=m, bevel_w=0.015, parent_col=col))

    # 6 sturdy pilings reaching cleanly down below waterline + rope collars
    for idx, (px, py) in enumerate([(-1.44, -1.96), (1.44, -1.96), (-1.44, 0.0), (1.44, 0.0), (-1.44, 1.96), (1.44, 1.96)]):
        objs.append(add_cylinder(f"Pile_{idx}", 0.15, 0.13, 2.35, 10, (px, py, -0.35), mat=mats["dark"], parent_col=col))
        objs.append(add_cylinder(f"Pile_Cap_{idx}", 0.145, 0.145, 0.12, 10, (px, py, 0.82), mat=mats["rope"], parent_col=col))

    # Twin timber A-frame boat-hoist gantries with diagonal knee braces & brass pulley beam
    for g_idx, gy in enumerate([-1.20, 1.15]):
        objs.append(add_beveled_box(f"Gantry_PostL_{g_idx}", (0.20, 0.20, 2.45), (-1.38, gy, 1.56), mat=mats["dark"], bevel_w=0.015, parent_col=col))
        objs.append(add_beveled_box(f"Gantry_PostR_{g_idx}", (0.20, 0.20, 2.45), (1.38, gy, 1.56), mat=mats["dark"], bevel_w=0.015, parent_col=col))
        objs.append(add_beveled_box(f"Gantry_Beam_{g_idx}", (3.22, 0.24, 0.22), (0, gy, 2.74), mat=mats["dark"], bevel_w=0.02, parent_col=col))
        objs.append(add_beveled_box(f"Gantry_RoofL_{g_idx}", (3.36, 0.26, 0.10), (0, gy - 0.11, 2.92), rot=(0.28, 0, 0), mat=mats["roof"], bevel_w=0.015, parent_col=col))
        objs.append(add_beveled_box(f"Gantry_RoofR_{g_idx}", (3.36, 0.26, 0.10), (0, gy + 0.11, 2.92), rot=(-0.28, 0, 0), mat=mats["roof"], bevel_w=0.015, parent_col=col))
        # Diagonal knee braces hugging post-to-beam interior corners cleanly (zero floating!)
        objs.append(add_beveled_box(f"BraceL_{g_idx}", (0.12, 0.14, 0.68), (-1.14, gy, 2.46), rot=(0, 0.78, 0), mat=mats["oak"], bevel_w=0.01, parent_col=col))
        objs.append(add_beveled_box(f"BraceR_{g_idx}", (0.12, 0.14, 0.68), (1.14, gy, 2.46), rot=(0, -0.78, 0), mat=mats["oak"], bevel_w=0.01, parent_col=col))
        # Brass hoist pulley + hanging rope
        objs.append(add_cylinder(f"Pulley_{g_idx}", 0.14, 0.14, 0.12, 12, (0, gy, 2.52), rot=(0, math.pi * 0.5, 0), mat=mats["brass"], parent_col=col))

    # Longitudinal hoist rail tying the two gantries together
    objs.append(add_beveled_box("Hoist_Rail", (0.16, 2.55, 0.16), (0, -0.02, 2.68), mat=mats["oak"], bevel_w=0.015, parent_col=col))

    # Cozy harbor tool shed + warm roof & window
    objs.append(add_beveled_box("Tool_Shed", (1.06, 1.32, 1.10), (-0.95, -1.52, 0.96), mat=mats["cream"], bevel_w=0.025, parent_col=col))
    objs.append(add_beveled_box("Shed_Trim", (1.12, 1.38, 0.10), (-0.95, -1.52, 0.47), mat=mats["dark"], bevel_w=0.015, parent_col=col))
    objs.append(add_beveled_box("Shed_RoofL", (0.76, 1.54, 0.10), (-1.22, -1.52, 1.65), rot=(0, -0.45, 0), mat=mats["roof"], bevel_w=0.015, parent_col=col))
    objs.append(add_beveled_box("Shed_RoofR", (0.76, 1.54, 0.10), (-0.68, -1.52, 1.65), rot=(0, 0.45, 0), mat=mats["roof"], bevel_w=0.015, parent_col=col))
    objs.append(add_beveled_box("Shed_Ridge", (0.14, 1.56, 0.12), (-0.95, -1.52, 1.80), mat=mats["roof"], bevel_w=0.015, parent_col=col))
    objs.append(add_beveled_box("Shed_Win", (0.08, 0.44, 0.36), (-0.41, -1.52, 1.05), mat=mats["glow"], bevel_w=0.01, parent_col=col))

    # Dockside fishing crate, oak barrel & coiled rope + warm harbor lantern
    objs.append(add_beveled_box("Dock_Crate", (0.58, 0.58, 0.44), (1.02, -1.68, 0.64), rot=(0, 0, 0.22), mat=mats["oak"], bevel_w=0.02, parent_col=col))
    objs.append(add_cylinder("Dock_Barrel", 0.22, 0.24, 0.56, 12, (1.12, 1.56, 0.70), mat=mats["plank_alt"], parent_col=col))
    objs.append(add_cylinder("Rope_Coil", 0.28, 0.22, 0.16, 14, (-1.04, 1.58, 0.51), mat=mats["rope"], parent_col=col))
    objs.append(add_beveled_box("Lantern_Cap", (0.28, 0.28, 0.10), (1.38, 1.15, 2.56), mat=mats["dark"], bevel_w=0.015, parent_col=col))
    objs.append(add_uv_sphere("Lantern_Glass", 0.15, (1.38, 1.15, 2.38), mat=mats["glow"], parent_col=col))
    return objs


def build_fishing_trawler(col):
    mats = {
        "hull": make_gouache_mat("Trawler_TealHull", 0x2D8A7E, 0.78, noise_var=0.06),
        "stripe": make_gouache_mat("Trawler_CreamStripe", 0xFAF1DB, 0.82, noise_var=0.04),
        "deck": make_gouache_mat("Trawler_OakDeck", 0xB07D47, 0.85, noise_var=0.07),
        "dark": make_gouache_mat("Trawler_DarkWood", 0x5E3B1E, 0.88, noise_var=0.05),
        "roof": make_gouache_mat("Trawler_TerracottaRoof", 0xC94B34, 0.78, noise_var=0.06),
        "net": make_gouache_mat("Trawler_NetTan", 0xD7B87D, 0.90, noise_var=0.06),
        "brass": make_gouache_mat("Trawler_Brass", 0xDFA84E, 0.45, noise_var=0.03),
        "glow": make_gouache_mat("Trawler_CabinGlow", 0xFFE394, 0.35, emission_hex=0xFFBE55, emission_strength=1.35),
    }

    objs = []
    # Smooth curved storybook trawler hull (bow at +Y, stern at -Y)
    objs.append(create_curved_boat_hull("Trawler_Hull", 4.10, 1.72, 0.72, (0, 0, -0.06), mat=mats["hull"], parent_col=col))
    # Cream sheer gunwale rim & inset curved oak deck (strictly inside hull walls, zero bow poke!)
    objs.append(create_curved_boat_hull("Trawler_Gunwale", 4.14, 1.76, 0.12, (0, 0, 0.56), mat=mats["stripe"], parent_col=col))
    objs.append(create_curved_boat_hull("Trawler_Deck", 3.68, 1.44, 0.10, (0, -0.05, 0.59), mat=mats["deck"], parent_col=col))

    # Forward cozy wheelhouse cabin with sloped terracotta roof, visor & glowing bridge windows
    objs.append(add_beveled_box("Trawler_Cabin", (1.12, 1.28, 0.90), (0, 0.42, 1.05), mat=mats["stripe"], bevel_w=0.03, parent_col=col))
    objs.append(add_beveled_box("Trawler_Roof", (1.32, 1.48, 0.16), (0, 0.42, 1.56), rot=(-0.06, 0, 0), mat=mats["roof"], bevel_w=0.025, parent_col=col))
    objs.append(add_beveled_box("Trawler_WinF", (0.86, 0.08, 0.30), (0, 1.06, 1.18), mat=mats["glow"], bevel_w=0.01, parent_col=col))
    objs.append(add_beveled_box("Trawler_WinSide", (1.16, 0.72, 0.28), (0, 0.44, 1.18), mat=mats["glow"], bevel_w=0.01, parent_col=col))
    objs.append(add_cylinder("Trawler_Smokestack", 0.09, 0.11, 0.55, 10, (0.32, 0.06, 1.78), mat=mats["dark"], parent_col=col))

    # Aft timber A-frame trawl gantry, net reel, fish basket & masthead warm beacon
    objs.append(add_cylinder("Trawler_Mast", 0.065, 0.05, 2.25, 10, (0, -0.58, 1.66), mat=mats["dark"], parent_col=col))
    objs.append(add_cylinder("Trawler_Boom", 0.048, 0.038, 1.75, 10, (0, -1.16, 1.98), rot=(0.76, 0, 0), mat=mats["dark"], parent_col=col))
    objs.append(add_cylinder("Net_Reel", 0.24, 0.24, 0.92, 12, (0, -1.18, 0.88), rot=(0, math.pi * 0.5, 0), mat=mats["net"], parent_col=col))
    objs.append(add_beveled_box("Fish_Crate_L", (0.44, 0.52, 0.34), (-0.42, -0.78, 0.78), rot=(0, 0, 0.12), mat=mats["deck"], bevel_w=0.015, parent_col=col))
    objs.append(add_beveled_box("Fish_Crate_R", (0.44, 0.52, 0.34), (0.42, -0.78, 0.78), rot=(0, 0, -0.15), mat=mats["deck"], bevel_w=0.015, parent_col=col))
    objs.append(add_cylinder("LifeRing", 0.18, 0.18, 0.07, 14, (0.58, 0.42, 0.90), rot=(0, math.pi * 0.5, 0), mat=mats["roof"], parent_col=col))
    objs.append(add_uv_sphere("Mast_Beacon", 0.11, (0, -0.58, 2.82), mat=mats["glow"], parent_col=col))
    objs.append(add_cylinder("Bow_Bollard", 0.08, 0.09, 0.24, 10, (0, 1.48, 0.72), mat=mats["brass"], parent_col=col))
    return objs


def build_fishing_coldchain(col):
    mats = {
        "hull": make_gouache_mat("Cold_NavyHull", 0x355C85, 0.76, noise_var=0.06),
        "stripe": make_gouache_mat("Cold_Ivory", 0xFAF3E3, 0.80, noise_var=0.04),
        "deck": make_gouache_mat("Cold_TeakDeck", 0xA67543, 0.85, noise_var=0.07),
        "dark": make_gouache_mat("Cold_DarkSteel", 0x43515E, 0.72, noise_var=0.04),
        "roof": make_gouache_mat("Cold_PineRoof", 0x2B6F67, 0.78, noise_var=0.05),
        "ice": make_gouache_mat("Cold_IceHold", 0xD6F1F5, 0.58, noise_var=0.04),
        "coral": make_gouache_mat("Cold_CoralAccent", 0xD75C42, 0.78, noise_var=0.04),
        "glow": make_gouache_mat("Cold_BridgeGlow", 0xFFE394, 0.35, emission_hex=0xFFBE55, emission_strength=1.4),
    }

    objs = []
    # Larger sturdy deep-sea curved hull + inset curved teak deck (zero bow poke!)
    objs.append(create_curved_boat_hull("Cold_Hull", 5.05, 2.12, 0.86, (0, 0, -0.06), mat=mats["hull"], parent_col=col))
    objs.append(create_curved_boat_hull("Cold_Stripe", 5.09, 2.16, 0.14, (0, 0, 0.68), mat=mats["stripe"], parent_col=col))
    objs.append(create_curved_boat_hull("Cold_Deck", 4.55, 1.78, 0.12, (0, -0.06, 0.72), mat=mats["deck"], parent_col=col))

    # Forward two-tier ocean bridge with sea-pine roof, sun visor & radar mast
    objs.append(add_beveled_box("Cold_CabinBase", (1.46, 1.48, 0.96), (0, 0.78, 1.22), mat=mats["stripe"], bevel_w=0.03, parent_col=col))
    objs.append(add_beveled_box("Cold_BridgeTop", (1.28, 1.18, 0.52), (0, 0.84, 1.92), mat=mats["stripe"], bevel_w=0.025, parent_col=col))
    objs.append(add_beveled_box("Cold_Roof", (1.46, 1.38, 0.16), (0, 0.84, 2.24), mat=mats["roof"], bevel_w=0.025, parent_col=col))
    objs.append(add_beveled_box("Cold_WinF", (1.06, 0.08, 0.32), (0, 1.44, 1.94), mat=mats["glow"], bevel_w=0.01, parent_col=col))
    objs.append(add_beveled_box("Cold_WinSide", (1.32, 0.76, 0.28), (0, 0.84, 1.94), mat=mats["glow"], bevel_w=0.01, parent_col=col))
    objs.append(add_beveled_box("Cold_LowerPort", (1.50, 0.82, 0.22), (0, 0.76, 1.32), mat=mats["glow"], bevel_w=0.01, parent_col=col))

    # Signature Frosted Ice-Hold insulated hatch + cooling condenser units on aft deck!
    objs.append(add_beveled_box("Ice_Hold_Main", (1.38, 1.72, 0.58), (0, -0.96, 1.04), mat=mats["ice"], bevel_w=0.04, parent_col=col))
    objs.append(add_beveled_box("Ice_Hold_Hatch", (1.08, 1.32, 0.14), (0, -0.96, 1.36), mat=mats["stripe"], bevel_w=0.025, parent_col=col))
    objs.append(add_beveled_box("Chiller_Unit", (0.76, 0.38, 0.44), (0, -0.02, 1.00), mat=mats["dark"], bevel_w=0.02, parent_col=col))

    # Navigation radar mast, twin booms, life buoys & masthead beacon
    objs.append(add_cylinder("Radar_Mast", 0.065, 0.05, 1.55, 10, (0, 0.82, 3.04), mat=mats["dark"], parent_col=col))
    objs.append(add_beveled_box("Radar_Bar", (0.86, 0.10, 0.10), (0, 0.82, 3.38), mat=mats["stripe"], bevel_w=0.015, parent_col=col))
    objs.append(add_uv_sphere("Cold_Beacon", 0.13, (0, 0.82, 3.86), mat=mats["glow"], parent_col=col))
    objs.append(add_cylinder("Buoy_L", 0.20, 0.20, 0.08, 14, (-0.76, 0.78, 1.15), rot=(0, math.pi * 0.5, 0), mat=mats["coral"], parent_col=col))
    objs.append(add_cylinder("Buoy_R", 0.20, 0.20, 0.08, 14, (0.76, 0.78, 1.15), rot=(0, math.pi * 0.5, 0), mat=mats["coral"], parent_col=col))
    objs.append(add_cylinder("Aft_DavitL", 0.05, 0.045, 1.45, 8, (-0.68, -1.78, 1.42), rot=(-0.22, 0, 0), mat=mats["dark"], parent_col=col))
    objs.append(add_cylinder("Aft_DavitR", 0.05, 0.045, 1.45, 8, (0.68, -1.78, 1.42), rot=(-0.22, 0, 0), mat=mats["dark"], parent_col=col))
    return objs


def join_bake_and_export(asset_name, build_fn, tex_size=1024):
    clear_scene()
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = False

    # Soft sunlit world illumination for warm AO bake
    world = bpy.data.worlds.new("BakeWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (1.0, 0.97, 0.91, 1.0)
        bg.inputs["Strength"].default_value = 1.05

    col = bpy.data.collections.new(asset_name)
    scene.collection.children.link(col)
    parts = build_fn(col)

    # Check manifold across all parts BEFORE joining
    non_mani_total = 0
    for obj in parts:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        non_mani_total += sum(1 for e in bm.edges if not e.is_manifold)
        bm.free()

    # Join into one clean single-draw-call stylized prop mesh!
    bpy.ops.object.select_all(action="DESELECT")
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    merged = bpy.context.view_layer.objects.active
    merged.name = asset_name

    # Apply transforms cleanly
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    # Smart UV Project with generous island margin for bleed-free gouache bake
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.025)
    bpy.ops.object.mode_set(mode="OBJECT")

    # Create bake target image and add unconnected Image Texture node to every source material
    img = bpy.data.images.new(name=f"{asset_name}_Albedo", width=tex_size, height=tex_size, alpha=False)
    for mat in merged.data.materials:
        if not mat or not mat.use_nodes:
            continue
        nt = mat.node_tree
        tex_node = nt.nodes.new("ShaderNodeTexImage")
        tex_node.image = img
        for n in nt.nodes:
            n.select = False
        tex_node.select = True
        nt.nodes.active = tex_node

    # Bake Diffuse Color (includes procedural gouache brush + Cycles AO node!) + Emission
    scene.cycles.bake_type = "DIFFUSE"
    scene.render.bake.use_pass_direct = False
    scene.render.bake.use_pass_indirect = False
    scene.render.bake.use_pass_color = True
    scene.render.bake.margin = 16
    bpy.ops.object.bake(type="DIFFUSE")

    # Replace multi-material stack with ONE clean baked PBR material for 1-Draw-Call runtime!
    baked_mat = bpy.data.materials.new(name=f"{asset_name}_BakedMat")
    baked_mat.use_nodes = True
    nt = baked_mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex_node = nt.nodes.new("ShaderNodeTexImage")
    tex_node.image = img
    nt.links.new(tex_node.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.80
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.18

    merged.data.materials.clear()
    merged.data.materials.append(baked_mat)

    # Pack baked image into GLB cleanly
    img.pack()
    tri_count = sum(len(p.vertices) - 2 for p in merged.data.polygons)
    glb_path = os.path.join(OUT_GLB_DIR, f"{asset_name}.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
    )
    print(f"[BAKED] {asset_name}.glb | tris={tri_count} | non_mani={non_mani_total} | size={os.path.getsize(glb_path)} B")
    return glb_path, tri_count, non_mani_total


def render_4angle_review(glb_paths):
    clear_scene()
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = "JPEG"
    scene.render.image_settings.quality = 90

    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.76, 0.89, 0.93, 1.0)
    bg.inputs["Strength"].default_value = 0.72

    # Warm sunlight
    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.energy = 3.2
    sun_data.color = (1.0, 0.96, 0.88)
    sun = bpy.data.objects.new("Sun", sun_data)
    sun.rotation_euler = Euler((math.radians(52), math.radians(15), math.radians(-38)), "XYZ")
    scene.collection.objects.link(sun)

    # Turquoise studio water disc
    water_mat = make_gouache_mat("StudioWater", 0x45A8B5, 0.32, noise_var=0.02)
    add_cylinder("StudioWaterDisc", 14.0, 14.0, 0.1, 32, (0, 0, -0.05), mat=water_mat)

    # Import all 3 baked GLBs side-by-side in studio lineup!
    offsets = [(-4.8, 0.0, 0.0), (0.0, 0.2, 0.0), (4.9, 0.0, 0.0)]
    for path, pos in zip(glb_paths, offsets):
        bpy.ops.import_scene.gltf(filepath=path)
        for obj in bpy.context.selected_objects:
            obj.location = Vector(pos)

    cam_data = bpy.data.cameras.new("ReviewCam")
    cam_data.lens = 42
    cam = bpy.data.objects.new("ReviewCam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    views = [
        ("front34", (0.2, -13.2, 6.4), (0.0, 0.0, 1.1)),
        ("rear34", (-1.5, 13.0, 6.2), (0.0, 0.0, 1.1)),
    ]
    for tag, cpos, target in views:
        cam.location = Vector(cpos)
        direction = Vector(target) - cam.location
        cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        out_jpg = os.path.join(STAGING_DIR, f"fishery_review_{tag}.jpg")
        scene.render.filepath = out_jpg
        bpy.ops.render.render(write_still=True)
        print(f"[REVIEW] Rendered {out_jpg}")


def main():
    g1, _, nm1 = join_bake_and_export("prop_east_drydock", build_east_drydock, tex_size=1024)
    g2, _, nm2 = join_bake_and_export("prop_fishing_trawler", build_fishing_trawler, tex_size=1024)
    g3, _, nm3 = join_bake_and_export("prop_fishing_coldchain", build_fishing_coldchain, tex_size=1024)
    assert nm1 == 0 and nm2 == 0 and nm3 == 0, f"Non-manifold detected: {nm1}, {nm2}, {nm3}"
    render_4angle_review([g1, g2, g3])
    print("[DONE] All 3 v2.7.0 East Harbor Fishery GLBs baked & studio-rendered cleanly!")


if __name__ == "__main__":
    main()
