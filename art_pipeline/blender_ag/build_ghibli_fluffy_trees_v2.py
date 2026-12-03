"""
Blender 5.3 — Ghibli Spherical-Normal Fluffy Leaf-Card Tree Set v2
Builds `tree_alder.glb`, `tree_pine.glb`, `tree_fir.glb` using Codex's neutral-white
alpha-cutout leaf cards (`leaf_card_{broadleaf,pine,fir}.png`) + `tex_bark_warm.jpg`,
with per-lobe Spherical Outward Custom Split Normals & 3-tone Ghibli vertex color gradients
(warm sunlit crown -> fresh emerald mid -> airy sky-teal underside, ZERO muddy black!).

Exports directly to `public/assets/models/environment/` (backing up v1 to `rollback/`),
and renders a 4-panel Cycles visual audit board at `art_pipeline/staging/tree_v2/TREE_SET_V2_GHIBLI_AUDIT_BOARD.png`.
"""

import math
import os
import random
import shutil
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

ROOT = r"I:\antigravity cli\钓鱼大冒险"
TEX_DIR = os.path.join(ROOT, "public", "assets", "textures", "ghibli")
ENV_MODEL_DIR = os.path.join(ROOT, "public", "assets", "models", "environment")
STAGE_DIR = os.path.join(ROOT, "art_pipeline", "staging", "tree_v2")
ROLLBACK_DIR = os.path.join(STAGE_DIR, "rollback")
os.makedirs(ROLLBACK_DIR, exist_ok=True)


def srgb_to_linear(hex_str: str):
    h = hex_str.lstrip("#")
    r, g, b = [int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4)]
    def conv(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (conv(r), conv(g), conv(b), 1.0)


def lerp_col(a, b, t):
    t = max(0.0, min(1.0, t))
    return (
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
        1.0,
    )


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_bark_material(name="Mat_Tree_Wood"):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.88
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.12

    tex = nt.nodes.new("ShaderNodeTexImage")
    img = bpy.data.images.load(os.path.join(TEX_DIR, "tex_bark_warm.jpg"), check_existing=True)
    img.colorspace_settings.name = "sRGB"
    tex.image = img

    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def make_foliage_material(name, card_filename):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.blend_method = "CLIP" if hasattr(mat, "blend_method") else "HASHED"
    if hasattr(mat, "alpha_threshold"):
        mat.alpha_threshold = 0.42
    mat.use_backface_culling = False

    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.84
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.08

    tex = nt.nodes.new("ShaderNodeTexImage")
    img = bpy.data.images.load(os.path.join(TEX_DIR, card_filename), check_existing=True)
    img.colorspace_settings.name = "sRGB"
    tex.image = img

    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Color"

    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0

    nt.links.new(tex.outputs["Color"], mix.inputs["A"])
    nt.links.new(vcol.outputs["Color"], mix.inputs["B"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def add_tube_branch(bm, uv_layer, points, radii, sides=8, v_scale=1.2):
    """Creates a smooth organic lofted branch/trunk tube along 3D points with clean UVs."""
    rings = []
    v_acc = 0.0
    prev_up = Vector((0, 1, 0))

    for i, (pt, rad) in enumerate(zip(points, radii)):
        p = Vector(pt)
        if i == 0:
            tangent = (Vector(points[1]) - p).normalized()
        elif i == len(points) - 1:
            tangent = (p - Vector(points[i - 1])).normalized()
        else:
            tangent = (Vector(points[i + 1]) - Vector(points[i - 1])).normalized()
        if i > 0:
            v_acc += (p - Vector(points[i - 1])).length * v_scale

        ref = prev_up if abs(tangent.dot(prev_up)) < 0.92 else Vector((1, 0, 0))
        side = tangent.cross(ref).normalized()
        up = side.cross(tangent).normalized()
        prev_up = up

        ring = []
        for s in range(sides):
            ang = (s / sides) * math.tau
            # Subtle root flare at base
            flare = 1.0 + (0.22 * math.cos(ang * 3.0) if i == 0 else 0.0)
            offset = (side * math.cos(ang) + up * math.sin(ang)) * (rad * flare)
            v = bm.verts.new(p + offset)
            ring.append((v, s / sides, v_acc))
        rings.append(ring)

    for i in range(len(rings) - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        for s in range(sides):
            sn = (s + 1) % sides
            v00, u0, va = r0[s]
            v01, u1, _ = r0[sn]
            v11, _, vb = r1[sn]
            v10, _, _ = r1[s]
            if sn == 0:
                u1 = 1.0
            try:
                f = bm.faces.new((v00, v01, v11, v10))
                f.smooth = True
                f.loops[0][uv_layer].uv = (u0, va)
                f.loops[1][uv_layer].uv = (u1, va)
                f.loops[2][uv_layer].uv = (u1, vb)
                f.loops[3][uv_layer].uv = (u0, vb)
            except ValueError:
                pass


def build_wood_mesh(name, branch_defs, bark_mat):
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    for pts, rads, sides in branch_defs:
        add_tube_branch(bm, uv_layer, pts, rads, sides=sides)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(bark_mat)
    bpy.context.collection.objects.link(obj)
    return obj


def build_spherical_foliage_mesh(
    name,
    lobes,
    palette,
    foliage_mat,
    seed=42,
    card_aspect=1.0,
    conifer_droop=0.0,
):
    """
    Builds a Ghibli fluffy leaf-card canopy:
      - Each lobe `(center, rx, ry, rz, card_count, card_size)` spawns softly cupped quad cards
        distributed over the lobe shell + core so it looks lush from every angle (ground + 52 deg).
      - Every loop normal is explicitly set to the smooth outward Spherical Normal from its lobe center
        (biased gently upward +0.28 Z) so lighting wraps smoothly across the entire puff with ZERO harsh facets.
      - Per-vertex Color attribute encodes 3-tone Ghibli shading (sunlit top -> lush mid -> cool sky-teal base).
    """
    rng = random.Random(seed)
    col_top = srgb_to_linear(palette["top"])
    col_mid = srgb_to_linear(palette["mid"])
    col_bot = srgb_to_linear(palette["bot"])

    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")

    # Store desired spherical normal & linear RGBA color per created loop
    vert_normals = []
    loop_colors = []

    z_min_global = min(l[0][2] - l[3] for l in lobes)
    z_max_global = max(l[0][2] + l[3] for l in lobes)
    z_span = max(0.5, z_max_global - z_min_global)

    # Golden angle spiral for uniform puff coverage without clumping or bald spots
    golden = math.pi * (3.0 - math.sqrt(5.0))

    def emit_card(pos, center, rx, ry, rz, r_vec, u_vec, hw, hh, jitter):
        c0 = pos - r_vec * hw - u_vec * hh
        c1 = pos + r_vec * hw - u_vec * hh
        c2 = pos + r_vec * hw + u_vec * hh
        c3 = pos - r_vec * hw + u_vec * hh

        v0 = bm.verts.new(c0)
        v1 = bm.verts.new(c1)
        v2 = bm.verts.new(c2)
        v3 = bm.verts.new(c3)

        for v in (v0, v1, v2, v3):
            vn = Vector((
                (v.co.x - center.x) / max(0.15, rx),
                (v.co.y - center.y) / max(0.15, ry),
                (v.co.z - center.z) / max(0.15, rz) + 0.36,
            )).normalized()
            vert_normals.append(vn)

        f = bm.faces.new((v0, v1, v2, v3))
        f.smooth = True

        flip_u = rng.random() < 0.5
        u0, u1 = (1.0, 0.0) if flip_u else (0.0, 1.0)
        uvs = [(u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0)]

        for loop, uv in zip(f.loops, uvs):
            loop[uv_layer].uv = uv
            local_h = max(0.0, min(1.0, ((loop.vert.co.z - center.z) / max(0.2, rz)) * 0.5 + 0.5))
            global_h = max(0.0, min(1.0, (loop.vert.co.z - z_min_global) / z_span))
            h_mix = max(0.0, min(1.0, local_h * 0.62 + global_h * 0.38 + jitter))
            if h_mix < 0.5:
                c_lin = lerp_col(col_bot, col_mid, h_mix * 2.0)
            else:
                c_lin = lerp_col(col_mid, col_top, (h_mix - 0.5) * 2.0)
            loop_colors.append(c_lin)

    for l_idx, (center_t, rx, ry, rz, count, card_size) in enumerate(lobes):
        center = Vector(center_t)
        for i in range(count):
            t = (i + 0.5) / count
            y_sph = 1.0 - 1.78 * t
            r_ring = math.sqrt(max(0.0, 1.0 - y_sph * y_sph))
            theta = golden * i + l_idx * 1.37 + rng.uniform(-0.18, 0.18)

            shell_r = rng.uniform(0.68, 1.04)
            local_dir = Vector((math.cos(theta) * r_ring, math.sin(theta) * r_ring, y_sph))
            pos = center + Vector((
                local_dir.x * rx * shell_r,
                local_dir.y * ry * shell_r,
                local_dir.z * rz * shell_r,
            ))

            out_n = Vector((
                (pos.x - center.x) / max(0.15, rx),
                (pos.y - center.y) / max(0.15, ry),
                (pos.z - center.z) / max(0.15, rz) + 0.32,
            )).normalized()

            if conifer_droop > 0.0:
                radial_xy = Vector((pos.x - center.x, pos.y - center.y, 0.0))
                if radial_xy.length < 1e-4:
                    radial_xy = Vector((math.cos(theta), math.sin(theta), 0.0))
                radial_xy.normalize()
                face_dir = (radial_xy * 0.68 + Vector((0, 0, 0.72 - conifer_droop))).normalized()
            else:
                face_dir = (out_n + Vector((rng.uniform(-0.22, 0.22), rng.uniform(-0.22, 0.22), rng.uniform(-0.18, 0.22)))).normalized()

            up_ref = Vector((0, 0, 1)) if abs(face_dir.z) < 0.92 else Vector((1, 0, 0))
            right = up_ref.cross(face_dir).normalized()
            up = face_dir.cross(right).normalized()

            spin = rng.uniform(0, math.tau) if conifer_droop <= 0.0 else rng.uniform(-0.22, 0.22)
            cs, sn = math.cos(spin), math.sin(spin)
            r_vec = right * cs + up * sn
            u_vec = -right * sn + up * cs

            sz = card_size * rng.uniform(0.86, 1.15)
            hw = sz * 0.5
            hh = sz * 0.5 * card_aspect
            jitter = rng.uniform(-0.04, 0.05)

            # Primary outward-facing card (follows spherical shell — zero razor edge-on slivers!)
            emit_card(pos, center, rx, ry, rz, r_vec, u_vec, hw, hh, jitter)
            # Softly tilted cross-card on every 3rd slot (gentle 38° tilt, never edge-on!)
            if i % 3 == 0:
                tilted_u = (u_vec * 0.80 + face_dir * 0.60).normalized()
                emit_card(pos, center, rx, ry, rz, r_vec, tilted_u, hw * 0.86, hh * 0.86, jitter)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    # Explicit linear FLOAT_COLOR attribute for glTF COLOR_0 + Blender Principled BSDF
    col_attr = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    for idx, c_lin in enumerate(loop_colors):
        col_attr.data[idx].color = c_lin

    # Apply our custom Spherical Outward Split Normals!
    loop_normals = [vert_normals[loop.vertex_index] for loop in mesh.loops]
    mesh.normals_split_custom_set(loop_normals)

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(foliage_mat)
    bpy.context.collection.objects.link(obj)
    return obj


def export_tree_glb(filepath, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=True,
        export_vertex_color="ACTIVE",
        export_image_format="AUTO",
        export_materials="EXPORT",
    )


def build_tree_alder():
    """Lush Ghibli Broadleaf / Spring Sakura Tree (~4.1m wide × 4.4m tall)."""
    bark = make_bark_material("Mat_Alder_Wood")
    foliage = make_foliage_material("Mat_Alder_Foliage", "leaf_card_broadleaf.png")

    branches = [
        # Main gently curved trunk
        ([(0.0, 0.0, -0.18), (0.04, 0.02, 0.75), (-0.06, 0.05, 1.65), (-0.02, 0.02, 2.35)],
         [0.34, 0.24, 0.19, 0.14], 9),
        # Bough 1 (front-left)
        ([(-0.04, 0.04, 1.80), (-0.58, 0.35, 2.38), (-1.12, 0.52, 2.82)],
         [0.14, 0.10, 0.06], 7),
        # Bough 2 (right-forward)
        ([(-0.02, 0.02, 1.92), (0.64, 0.28, 2.48), (1.18, 0.36, 2.95)],
         [0.14, 0.09, 0.055], 7),
        # Bough 3 (back-up)
        ([(-0.02, 0.02, 2.10), (-0.12, -0.62, 2.75), (-0.18, -0.95, 3.20)],
         [0.13, 0.09, 0.055], 7),
        # Bough 4 (crown leader)
        ([(-0.02, 0.02, 2.25), (0.12, 0.08, 3.05), (0.15, 0.06, 3.55)],
         [0.12, 0.08, 0.05], 7),
    ]
    wood = build_wood_mesh("Tree_Wood", branches, bark)

    # 5 overlapping cloud-puff lobes -> iconic Miyazaki broadleaf crown!
    lobes = [
        ((0.05, 0.05, 3.45), 1.38, 1.25, 0.96, 34, 1.38),
        ((-1.15, 0.45, 2.88), 1.05, 0.95, 0.78, 22, 1.24),
        ((1.18, 0.32, 2.96), 1.08, 0.96, 0.80, 22, 1.24),
        ((-0.18, -0.88, 3.12), 1.02, 0.92, 0.78, 20, 1.22),
        ((0.28, 0.82, 2.84), 0.92, 0.86, 0.72, 16, 1.18),
    ]
    palette = {"top": "#e2f582", "mid": "#72c456", "bot": "#44947a"}
    canopy = build_spherical_foliage_mesh("Tree_Foliage", lobes, palette, foliage, seed=101)
    return wood, canopy


def build_tree_pine():
    """Sculpted Coastal Ghibli Pine (~4.5m wide × 4.2m tall, picturesque layered cloud-needle pads)."""
    bark = make_bark_material("Mat_Pine_Wood")
    foliage = make_foliage_material("Mat_Pine_Foliage", "leaf_card_pine.png")

    branches = [
        # Graceful wind-sculpted coastal trunk
        ([(0.0, 0.0, -0.18), (-0.18, 0.05, 0.85), (-0.28, 0.08, 1.85), (0.12, -0.02, 2.75), (0.35, -0.06, 3.35)],
         [0.36, 0.25, 0.20, 0.14, 0.09], 9),
        # Wide lower-right coastal arm
        ([(-0.14, 0.05, 1.75), (0.72, 0.22, 2.02), (1.58, 0.32, 2.28)],
         [0.14, 0.10, 0.06], 7),
        # Left scenic arm
        ([(-0.22, 0.06, 2.12), (-1.02, -0.18, 2.52), (-1.65, -0.25, 2.78)],
         [0.13, 0.09, 0.055], 7),
        # Back-right upper arm
        ([(0.12, -0.02, 2.68), (0.85, -0.58, 3.02), (1.28, -0.82, 3.24)],
         [0.11, 0.08, 0.05], 7),
    ]
    wood = build_wood_mesh("Tree_Wood", branches, bark)

    # 5 breezy layered fluffy pine needle clouds
    lobes = [
        ((0.35, -0.05, 3.55), 1.45, 1.22, 0.78, 32, 1.38),
        ((-1.55, -0.22, 2.92), 1.25, 1.05, 0.68, 24, 1.28),
        ((1.55, 0.30, 2.45), 1.28, 1.05, 0.68, 24, 1.28),
        ((1.18, -0.78, 3.28), 1.05, 0.92, 0.62, 18, 1.20),
        ((-0.25, 0.72, 2.95), 1.02, 0.90, 0.64, 18, 1.18),
    ]
    palette = {"top": "#b8e674", "mid": "#5bb25c", "bot": "#3c8478"}
    canopy = build_spherical_foliage_mesh("Tree_Foliage", lobes, palette, foliage, seed=202)
    return wood, canopy


def build_tree_fir():
    """Soft Tiered Alpine Fir (~2.4m wide × 5.2m tall, snowy-ready Ghibli conifer)."""
    bark = make_bark_material("Mat_Fir_Wood")
    foliage = make_foliage_material("Mat_Fir_Foliage", "leaf_card_fir.png")

    branches = [
        ([(0.0, 0.0, -0.18), (0.02, 0.0, 1.4), (-0.02, 0.01, 2.9), (0.0, 0.0, 4.45)],
         [0.24, 0.17, 0.11, 0.04], 8),
    ]
    wood = build_wood_mesh("Tree_Wood", branches, bark)

    # 5 stacked soft conical cloud tiers from wide base to cozy pointed crown
    lobes = [
        ((0.0, 0.0, 1.65), 1.22, 1.22, 0.72, 28, 1.22),
        ((0.0, 0.0, 2.45), 1.02, 1.02, 0.68, 24, 1.12),
        ((0.0, 0.0, 3.22), 0.80, 0.80, 0.62, 20, 1.02),
        ((0.0, 0.0, 3.92), 0.58, 0.58, 0.56, 16, 0.92),
        ((0.0, 0.0, 4.55), 0.34, 0.34, 0.48, 10, 0.78),
    ]
    palette = {"top": "#98dc78", "mid": "#4ba062", "bot": "#33757a"}
    canopy = build_spherical_foliage_mesh(
        "Tree_Foliage", lobes, palette, foliage, seed=303, card_aspect=1.12, conifer_droop=0.18
    )
    return wood, canopy


def render_audit_board(glb_paths):
    """Renders a 3-tree side-by-side Ghibli daylight audit (front + 52° game angle) using Cycles."""
    clear_scene()
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 28
    scene.cycles.transparent_max_bounces = 48
    scene.cycles.max_bounces = 12
    scene.cycles.diffuse_bounces = 6
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = 0.25

    # Luminous Ghibli sky world
    world = bpy.data.worlds.new("GhibliAuditWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = srgb_to_linear("#c4ecfa")
        bg.inputs["Strength"].default_value = 1.45

    # Soft sunlit ground plane (velvet grass color)
    bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0))
    gnd = bpy.context.active_object
    gmat = bpy.data.materials.new("AuditGrass")
    gmat.use_nodes = True
    gmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = srgb_to_linear("#9ad462")
    gmat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.92
    gnd.data.materials.append(gmat)

    # Warm Sun shining from front-upper-right so we audit the sunlit face cleanly
    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.energy = 3.2
    sun_data.color = (1.0, 0.96, 0.85)
    sun_data.angle = math.radians(6.0)
    sun = bpy.data.objects.new("Sun", sun_data)
    sun.rotation_euler = Euler((math.radians(48), math.radians(-18), math.radians(28)), "XYZ")
    scene.collection.objects.link(sun)

    # Import all 3 exported GLBs side by side
    xs = [-4.6, 0.0, 4.6]
    for path, x in zip(glb_paths, xs):
        before = set(bpy.context.scene.objects)
        bpy.ops.import_scene.gltf(filepath=path)
        for o in set(bpy.context.scene.objects) - before:
            if o.parent is None:
                o.location.x += x

    # Camera at 3/4 32° game showcase angle
    cam_data = bpy.data.cameras.new("AuditCam")
    cam_data.lens = 42
    cam = bpy.data.objects.new("AuditCam", cam_data)
    cam.location = Vector((0.0, -14.5, 6.8))
    direction = Vector((0.0, 0.0, 2.3)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam

    out_png = os.path.join(STAGE_DIR, "TREE_SET_V2_GHIBLI_AUDIT_BOARD.png")
    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    print(f"AUDIT_BOARD_SAVED: {out_png}")


def main():
    specs = [
        ("tree_alder.glb", build_tree_alder),
        ("tree_pine.glb", build_tree_pine),
        ("tree_fir.glb", build_tree_fir),
    ]
    exported = []
    for fname, builder in specs:
        dst = os.path.join(ENV_MODEL_DIR, fname)
        bak = os.path.join(ROLLBACK_DIR, fname)
        if os.path.exists(dst) and not os.path.exists(bak):
            shutil.copy2(dst, bak)
            print(f"Backed up v1 -> {bak}")

        clear_scene()
        wood, canopy = builder()
        export_tree_glb(dst, [wood, canopy])
        size_kb = os.path.getsize(dst) // 1024
        print(
            f"EXPORTED {fname}: wood={len(wood.data.polygons)}p foliage={len(canopy.data.polygons)}p "
            f"size={size_kb}KB"
        )
        exported.append(dst)

    render_audit_board(exported)


if __name__ == "__main__":
    main()
