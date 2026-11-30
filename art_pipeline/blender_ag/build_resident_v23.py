"""Blender 5.3: build one resident from its decompressed Tripo source and render QA."""
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from resident_animation_seams import smooth_seams
TAG = sys.argv[sys.argv.index("--") + 1]
NAME = "npc_" + TAG
STAGE = ROOT / "art_pipeline/staging/v23_residents"
OUT = STAGE / TAG
OUT.mkdir(exist_ok=True)
HEIGHT = {"exchange": 1.24, "mayor": 1.25, "harbormaster": 1.31, "chef": 1.22}[TAG]
SCENE = bpy.context.scene


def active(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def arrays(mesh):
    a = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", a)
    return a.reshape(-1, 3)


def tris(obj):
    obj.data.calc_loop_triangles()
    return len(obj.data.loop_triangles)


def apply(obj, mod):
    active(obj)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def geometry():
    bpy.ops.import_scene.gltf(filepath=str(STAGE / (TAG + "_source.glb")))
    high = next(o for o in bpy.context.selected_objects if o.type == "MESH")
    high.name = NAME + "_sculpt"
    active(high)
    # Tripo HD's character axis is GLTF +X, converted here to Blender -Y.
    rot = float(sys.argv[sys.argv.index("--") + 2]) if len(sys.argv) > sys.argv.index("--") + 2 else -90
    m = Matrix.Rotation(math.radians(rot), 4, "Z") @ high.matrix_world
    high.data.transform(m)
    high.matrix_world = Matrix.Identity(4)
    xyz = arrays(high.data)
    lo, hi = xyz.min(axis=0), xyz.max(axis=0)
    shift = Vector(((lo[0]+hi[0])/2,(lo[1]+hi[1])/2,lo[2]))
    high.data.transform(Matrix.Scale(HEIGHT/(hi[2]-lo[2]),4) @ Matrix.Translation(-shift))
    original_triangles = tris(high)
    low = high.copy()
    low.data = high.data.copy()
    bpy.context.collection.objects.link(low)
    low.name = NAME + "_body"
    low.data.materials.clear()
    active(low)
    low.data.remesh_voxel_size = .0085
    low.data.use_remesh_preserve_attributes = False
    bpy.ops.object.voxel_remesh()
    # A small remesh fragment e.g. flying 1mm button can otherwise survive
    # voxel closure. Keep only the fully connected exterior of this character.
    bm = bmesh.new()
    bm.from_mesh(low.data)
    remaining = set(bm.verts)
    components = []
    while remaining:
        seed = remaining.pop()
        stack = [seed]
        comp = [seed]
        while stack:
            for edge in stack.pop().link_edges:
                for v in edge.verts:
                    if v in remaining:
                        remaining.remove(v)
                        comp.append(v)
                        stack.append(v)
        components.append(comp)
    components.sort(key=len, reverse=True)
    if len(components) > 1:
        # Preserve disconnected accessories if they cover at least 2cm.
        for comp in components[1:]:
            if len(comp) < 60:
                bmesh.ops.delete(bm, geom=comp, context="VERTS")
    bm.to_mesh(low.data)
    bm.free()
    mod = low.modifiers.new("Soften voxel steps", "SMOOTH")
    mod.factor, mod.iterations = .55, 3
    apply(low, mod)
    mod = low.modifiers.new("WebGL character budget", "DECIMATE")
    mod.ratio = min(1, 3970 / tris(low))
    mod.use_collapse_triangulate = True
    apply(low, mod)
    apply(low, low.modifiers.new("Explicit triangles", "TRIANGULATE"))
    for p in low.data.polygons:
        p.use_smooth = True
    bm = bmesh.new()
    bm.from_mesh(low.data)
    geometry_audit = {
        "high_triangles": original_triangles, "triangles": tris(low),
        "nonmanifold_edges": sum(not e.is_manifold for e in bm.edges),
        "inconsistent_edges": sum(not e.is_contiguous for e in bm.edges),
        "degenerate_faces": sum(f.calc_area() < 1e-10 for f in bm.faces),
    }
    bm.free()
    print("GEOMETRY", geometry_audit, flush=True)
    assert geometry_audit["triangles"] < 4200 and not any(geometry_audit[k] for k in ("nonmanifold_edges","inconsistent_edges","degenerate_faces"))
    low.data.uv_layers.clear() if hasattr(low.data.uv_layers, "clear") else None
    while low.data.uv_layers:
        low.data.uv_layers.remove(low.data.uv_layers[0])
    active(low)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(68), island_margin=.009, area_weight=.4)
    bpy.ops.object.mode_set(mode="OBJECT")
    return low, high, geometry_audit


def setup_cycles():
    SCENE.render.engine = "CYCLES"
    SCENE.cycles.samples = 8
    SCENE.cycles.use_denoising = True
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for backend in ("OPTIX", "CUDA", "HIP"):
        try:
            prefs.compute_device_type = backend
            prefs.refresh_devices()
            if any(d.type == backend for d in prefs.devices):
                for d in prefs.devices:
                    d.use = d.type == backend
                SCENE.cycles.device = "GPU"
                break
        except TypeError:
            continue


def bake(low, high):
    mat = bpy.data.materials.new(NAME + "_gouache")
    mat.use_nodes = True
    low.data.materials.append(mat)
    tree = mat.node_tree
    tex = tree.nodes.new("ShaderNodeTexImage")
    color = bpy.data.images.new(NAME + "_BaseColor", 1024, 1024, alpha=False)
    tex.image = color
    tree.nodes.active = tex
    for source in high.data.materials:
        nt = source.node_tree
        bsdf = next(n for n in nt.nodes if n.type=="BSDF_PRINCIPLED")
        out = next(n for n in nt.nodes if n.type=="OUTPUT_MATERIAL")
        emit = nt.nodes.new("ShaderNodeEmission")
        nt.links.new(bsdf.inputs["Base Color"].links[0].from_socket, emit.inputs["Color"])
        nt.links.new(emit.outputs[0], out.inputs["Surface"])
    active(low)
    high.select_set(True)
    SCENE.render.bake.use_selected_to_active = True
    SCENE.render.bake.cage_extrusion = .016
    SCENE.render.bake.max_ray_distance = .075
    SCENE.render.bake.margin = 12
    bpy.ops.object.bake(type="EMIT")
    print("COLOR_BAKED", flush=True)
    high.hide_render = True
    ao = bpy.data.images.new(NAME + "_AO", 1024, 1024, alpha=False, is_data=True)
    tex.image = ao
    tree.nodes.active = tex
    active(low)
    SCENE.render.bake.use_selected_to_active = False
    ao_node = tree.nodes.new("ShaderNodeAmbientOcclusion")
    ao_node.inputs["Distance"].default_value = .11
    ao_node.samples = 16
    emit = tree.nodes.new("ShaderNodeEmission")
    output = next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL")
    tree.links.new(ao_node.outputs["AO"], emit.inputs["Color"])
    tree.links.new(emit.outputs[0], output.inputs["Surface"])
    bpy.ops.object.bake(type="EMIT")
    print("AO_BAKED", flush=True)
    size = 1024*1024*4
    rgb, ambient = np.empty(size,np.float32), np.empty(size,np.float32)
    color.pixels.foreach_get(rgb)
    ao.pixels.foreach_get(ambient)
    rgb = rgb.reshape(1024,1024,4)
    ambient = ambient.reshape(1024,1024,4)
    y, x = np.mgrid[:1024,:1024]
    # Inherent brushwork comes from the source concept; subtle variation in
    # pigment density retains cheeks, embroidery and individual abacus beads.
    grain = .005*np.sin(x*.29 + .8*np.sin(y*.41)) + .003*np.cos(y*1.21+x*.15)
    rgb[:,:,:3] *= (.81 + .19 * ambient[:,:,0] + grain)[:,:,None]
    rgb[:,:,3] = 1
    color.pixels.foreach_set(rgb.ravel())
    color.update()
    color.filepath_raw = str(OUT / (NAME + "_BaseColor.png"))
    color.file_format = "PNG"
    color.save()
    color.pack()
    tree.nodes.remove(ao_node)
    tree.nodes.remove(emit)
    tex.image = color
    tree.nodes.active = tex
    bsdf = tree.nodes.get("Principled BSDF")
    tree.links.new(bsdf.outputs[0], output.inputs["Surface"])
    tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = .85
    bsdf.inputs["Metallic"].default_value = 0
    bpy.data.images.remove(ao)
    bpy.data.objects.remove(high,do_unlink=True)
    # Ground/normalize the slightly rounded voxel exterior after projection.
    xyz = arrays(low.data)
    lo, hi = xyz.min(axis=0),xyz.max(axis=0)
    low.data.transform(Matrix.Scale(HEIGHT/(hi[2]-lo[2]),4) @ Matrix.Translation((-(lo[0]+hi[0])/2,-(lo[1]+hi[1])/2,-lo[2])))
    low.data.update()


def rig(low):
    arm = bpy.data.armatures.new(NAME + "_skeleton")
    obj = bpy.data.objects.new("Rig_" + NAME, arm)
    bpy.context.collection.objects.link(obj)
    active(obj)
    bpy.ops.object.mode_set(mode="EDIT")
    def bone(name, a, b, parent=None):
        eb = arm.edit_bones.new(name)
        eb.head = Vector(a)*HEIGHT
        eb.tail = Vector(b)*HEIGHT
        if parent:
            eb.parent = arm.edit_bones[parent]
    bone("Root",(0,0,0),(0,0,.29))
    bone("Spine",(0,0,.30),(0,0,.64),"Root")
    bone("Head",(0,0,.64),(0,0,.98),"Spine")
    body_extent = float(np.abs(arrays(low.data)[:,0]).max()/HEIGHT)
    for sign,s in ((1,"L"),(-1,"R")):
        bone("Arm."+s,(sign*body_extent*.51,0,.65),(sign*body_extent*.92,-.015,.38),"Spine")
        bone("Leg."+s,(sign*.085,0,.35),(sign*.097,-.012,.032),"Root")
    bpy.ops.object.mode_set(mode="OBJECT")
    groups = {b.name:low.vertex_groups.new(name=b.name) for b in arm.bones}
    def ramp(x, a, b):
        t = max(0, min(1,(x-a)/(b-a)))
        return t*t*(3-2*t)
    for v in low.data.vertices:
        x,y,z = v.co/HEIGHT
        armw = ramp(abs(x)/body_extent,.49,.77) * ramp(z,.34,.40) * (1-ramp(z,.60,.70))
        headw = ramp(z,.62,.72)
        legw = 1-ramp(z,.22,.40)
        sid = "L" if x>=0 else "R"
        weights = {"Arm."+sid:armw, "Head":headw*(1-armw), "Leg."+sid:legw*(1-armw)}
        weights["Spine"] = max(0,1-sum(weights.values()))
        for name, w in weights.items():
            if w>.000001:
                groups[name].add([v.index], w, "REPLACE")
    low.parent = obj
    mod = low.modifiers.new("Resident skeleton", "ARMATURE")
    mod.object = obj
    return obj


def animate(obj):
    ad = obj.animation_data_create()
    for clip,n in (("Idle",48),("Walk",24),("Wave",40),("Talk",36)):
        action = bpy.data.actions.new(clip)
        ad.action = action
        for i in range(9):
            f, t = 1+i*n/8, math.tau*i/8
            wave = math.sin(t)
            for pb in obj.pose.bones:
                pb.rotation_mode = "XYZ"
                name = pb.name
                sign = 1 if name.endswith("L") else -1
                rx=ry=rz=0
                if clip=="Idle":
                    if name=="Spine": rx=.018*wave
                    if name=="Head": ry=.035*wave
                    if name.startswith("Arm"): rz=.016*wave*sign
                elif clip=="Walk":
                    if name.startswith("Leg"): rx=.29*wave*sign
                    if name.startswith("Arm"): rx=-.19*wave*sign
                    if name=="Spine": ry=.045*wave
                elif clip=="Wave":
                    if name=="Arm.L": rz=-(.50+.13*math.cos(2*t))*(1-math.cos(t))
                    if name=="Head": rz=.052*wave
                else:
                    if name=="Head": rx=.07*wave
                    if name=="Arm.R": rx=.11*wave
                    if name=="Spine": ry=.032*wave
                pb.rotation_euler=(rx,ry,rz)
                pb.keyframe_insert(data_path="rotation_euler",frame=f,group=name)
        slot = ad.action_slot
        smooth_seams(action, slot)
        tr = ad.nla_tracks.new()
        tr.name = clip
        strip = tr.strips.new(clip,1,action)
        if slot: strip.action_slot = slot
        tr.mute = True
        ad.action = None
    for pb in obj.pose.bones: pb.rotation_euler=(0,0,0)
    SCENE.frame_set(1)


def aim(obj, target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()


def review(low):
    SCENE.world.use_nodes = True
    bg = SCENE.world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (.83,.87,.87,1)
    bg.inputs[1].default_value = .60
    for name, loc, energy, color in [
        ("Warm main",(-2.8,-4,4.8),205,(1,.88,.74)),("Cool fill",(3,-2,2.5),95,(.73,.87,1)),
        ("Rim",(1.7,2.4,3.1),160,(1,.89,.69))]:
        bpy.ops.object.light_add(type="AREA",location=loc)
        ob=bpy.context.object
        ob.name=name
        ob.data.energy=energy
        ob.data.shape="DISK"
        ob.data.size=3
        ob.data.color=color
        aim(ob,(0,0,.65))
    bpy.ops.object.camera_add()
    cam=bpy.context.object
    SCENE.camera=cam
    cam.data.type="ORTHO"
    cam.data.ortho_scale=HEIGHT*1.18
    SCENE.render.resolution_x,SCENE.render.resolution_y=320,360
    SCENE.render.resolution_percentage=100
    SCENE.render.image_settings.file_format="PNG"
    SCENE.view_settings.view_transform="AgX"
    SCENE.render.film_transparent=True
    for label,az,el in (("front",0,3),("hero",34,10),("side",90,2),("back",180,4),("game52",20,52)):
        a,e=math.radians(az),math.radians(el)
        tar=(0,0,HEIGHT*.5)
        cam.location=Vector(tar)+Vector((math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)))*4
        aim(cam,tar)
        SCENE.render.filepath=str(OUT/(label+".png"))
        bpy.ops.render.render(write_still=True)
    cam.location=(1.5,-3,1.4)
    aim(cam,(0,0,.65))
    active(low)


bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete()
bpy.context.preferences.filepaths.save_version = 0
setup_cycles()
low,high,metrics=geometry()
bake(low,high)
arm=rig(low)
animate(arm)
review(low)
bpy.context.view_layer.update()
xyz=arrays(low.data)
metrics.update({"size_m":[float(v) for v in xyz.max(0)-xyz.min(0)], "foot_z":float(xyz.min(0)[2]),
                "bones":len(arm.data.bones),"atlas":[1024,1024],"renderer":"Cycles",
                "clips":[tr.name for tr in arm.animation_data.nla_tracks]})
(OUT/"geometry.json").write_text(json.dumps(metrics,indent=2),encoding="utf-8")
bpy.ops.outliner.orphans_purge(do_recursive=True)
source=ROOT/"art_pipeline/blender"/(NAME+"_v23.blend")
bpy.ops.wm.save_as_mainfile(filepath=str(source), compress=True)
print("REVIEW_READY", NAME, metrics, flush=True)
