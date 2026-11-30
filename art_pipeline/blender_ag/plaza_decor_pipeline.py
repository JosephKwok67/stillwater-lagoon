"""Bake, review, and export the six v2.3 plaza decorations in Blender 5.3."""
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from bake_vacant_workshops_v2 import hex_lin, make_gouache_bake_mat, unhide_all_collections

SOURCE = ROOT / "art_pipeline/blender/stillwater_plaza_decor_whitebox.blend"
STAGE = ROOT / "art_pipeline/staging/v23_cooking_decor"
CACHE = STAGE / "working"
GLBS = ROOT / "public/assets/models/props"
VIEWS = (("front", 0, 3), ("right", 90, 4), ("back", 180, 4), ("game52", 24, 52))
ASSETS = (
    ("decor_archway", "01 - Flower Archway"),
    ("decor_fountain", "02 - Dolphin Stone Fountain"),
    ("decor_bunting", "03 - Festive Bunting Poles"),
    ("decor_clock_planter", "04 - Harbor Clock Planter"),
    ("decor_blossom_tree", "05 - Lantern Blossom Tree"),
    ("decor_gazebo", "06 - Seaside Notice Gazebo"),
)

# Dark, middle and lighter pigments used for the dry brush variation.
PALETTE = {
    "Stone": ("8f9990", "c8c7ac", "f0dfb9"),
    "CutStone": ("718a83", "aeb7aa", "e2d9bd"),
    "Dolphin": ("6e8f8f", "a3bab4", "d2d8c4"),
    "Lagoon": ("39867e", "75b4a1", "a8d9b9"),
    "WaterLight": ("70aa97", "b5d9bf", "e7f0cc"),
    "Wood": ("955f37", "c58c51", "edbc78"),
    "PaleWood": ("ad794a", "d6a86b", "f2d696"),
    "Timber": ("684632", "8b6244", "bc8d5b"),
    "Metal": ("435c5c", "667778", "a0a597"),
    "Gold": ("ad793b", "d9aa58", "f4d180"),
    "Cream": ("d4c7a7", "f2e7cb", "fff2cf"),
    "Dark": ("344952", "4d6368", "708786"),
    "Red": ("ac4939", "d96b4d", "f59a70"),
    "Teal": ("387579", "63999a", "91bab1"),
    "Roof": ("416c72", "6e9691", "9cb7a4"),
    "LeafDark": ("49705a", "658759", "91aa6d"),
    "Leaf": ("58894e", "80a75f", "b1c781"),
    "LeafLight": ("72995c", "9bb66e", "c3d489"),
    "Lilac": ("9188a5", "b4a2bf", "dac6da"),
    "BluePetal": ("698eaf", "9cbdca", "c4d8d2"),
    "Pink": ("ba7b84", "dda6a0", "f5c6b0"),
    "Lamp": ("e9ae57", "f8d58a", "fff0b4"),
    "Soil": ("695b46", "877652", "b59767"),
}

def select(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objects:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]

def isolate(collection):
    unhide_all_collections()
    for coll in bpy.context.scene.collection.children:
        if coll != collection:
            coll.hide_render = True
            coll.hide_viewport = True
    bpy.context.view_layer.update()
    return [ob for ob in collection.all_objects if ob.type == "MESH"]

def inspect(objects):
    points = []
    triangles = nonmanifold = degenerate = bad_winding = 0
    for ob in objects:
        points.extend(ob.matrix_world @ v.co for v in ob.data.vertices)
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        nonmanifold += sum(not e.is_manifold for e in bm.edges)
        nonmanifold += sum(not v.is_manifold for v in bm.verts)
        bad_winding += sum(not e.is_contiguous for e in bm.edges)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        triangles += len(bm.faces)
        degenerate += sum(f.calc_area() <= 1e-10 for f in bm.faces)
        bm.free()
    low = [min(v[i] for v in points) for i in range(3)]
    high = [max(v[i] for v in points) for i in range(3)]
    assert 600 <= triangles <= 2200, triangles
    assert abs(low[2] + .15) < 1e-5, low
    assert not (nonmanifold or degenerate or bad_winding), (nonmanifold,degenerate,bad_winding)
    return dict(triangles=triangles, nonmanifold=nonmanifold, degenerate=degenerate,
                inconsistent_winding=bad_winding, min=low, max=high)

def cycles(samples):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = "OPTIX"
        prefs.get_devices()
        gpu = [d for d in prefs.devices if d.type == "OPTIX"]
        for d in prefs.devices:
            d.use = d.type == "OPTIX"
        scene.cycles.device = "GPU" if gpu else "CPU"
    except (RuntimeError,TypeError):
        scene.cycles.device = "CPU"
    scene.view_settings.view_transform = "AgX"
    scene.cycles.use_denoising = True
    return scene

def slab_material(name, color, rough=.86):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = 0
    bsdf.inputs["Specular IOR Level"].default_value = .18
    return mat, bsdf

def set_studio():
    scene = cycles(12)
    world = bpy.data.worlds.new("Plaza preview • noon")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (.71,.78,.82,1)
    bg.inputs["Strength"].default_value = .67
    scene.render.resolution_x, scene.render.resolution_y = 460, 370
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.16))
    floor=bpy.context.object
    floor.name="Studio Floor"
    floor.data.materials.append(slab_material("Studio Floor",hex_lin("c4c9b8"))[0])
    for name,loc,power,size,col in (("Apricot key",(-4,-6,8),700,6,(1,.88,.72)),
                                    ("Sea fill",(4,-1,6),380,5,(.73,.90,1)),
                                    ("Pearl rim",(-1,4,7),520,5,(1,.96,.82))):
        light=bpy.data.lights.new(name,"AREA")
        light.energy=power
        light.shape="DISK"
        light.size=size
        light.color=col
        ob=bpy.data.objects.new(name,light)
        scene.collection.objects.link(ob)
        ob.location=loc
        ob.rotation_euler=(Vector((0,0,1))-ob.location).to_track_quat("-Z","Y").to_euler()
    camera=bpy.data.cameras.new("Plaza camera")
    cam=bpy.data.objects.new("Plaza camera",camera)
    scene.collection.objects.link(cam)
    scene.camera=cam
    camera.type="ORTHO"
    return scene,cam

def shoot(key,objects,prefix):
    points=[ob.matrix_world@v.co for ob in objects for v in ob.data.vertices]
    scene,cam=set_studio()
    for label,yaw,pitch in VIEWS:
        a,p=math.radians(yaw), math.radians(pitch)
        outward=Vector((math.sin(a)*math.cos(p),-math.cos(a)*math.cos(p),math.sin(p)))
        q=(-outward).to_track_quat("-Z","Y")
        right,up=q@Vector((1,0,0)),q@Vector((0,1,0))
        x=[v.dot(right) for v in points]
        y=[v.dot(up) for v in points]
        center=right*((min(x)+max(x))/2)+up*((min(y)+max(y))/2)
        cam.location=center+outward*18
        cam.rotation_euler=q.to_euler()
        cam.data.ortho_scale=max(max(x)-min(x),(max(y)-min(y))*460/370)*1.17
        scene.render.filepath=str(STAGE/f"{prefix}_{key}_{label}.png")
        bpy.ops.render.render(write_still=True)

def prep_color(key, objects):
    select(objects)
    bpy.ops.object.join()
    body=bpy.context.object
    body.name=key+"_Body"
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=.006)
    bpy.ops.object.mode_set(mode="OBJECT")
    surface=cycles(8)
    surface.render.bake.margin=8
    img=bpy.data.images.new(key+"_GouacheAO",width=1024,height=1024,alpha=False)
    used=dict()
    for slot in body.material_slots:
        code=slot.material["pigment"]
        if code not in used:
            m=make_gouache_bake_mat("Paint "+code,img,*PALETTE[code],
                                     grain_scale=((2.8,2.8,.7) if code in ("Wood","Timber","PaleWood") else (1.1,1.1,1.6)),
                                     noise_scale=6.8,ao_dist=.23,ao_min=.72)
            first_mix=next(n for n in m.node_tree.nodes if n.bl_idname=="ShaderNodeMix" and n.data_type=="FLOAT")
            first_mix.inputs["Factor"].default_value=.89
            m["pigment"]=code
            used[code]=m
        slot.material=used[code]
    bpy.ops.object.bake(type="EMIT")
    surface.render.image_settings.file_format="JPEG"
    surface.render.image_settings.quality=91
    img.file_format="JPEG"
    img.filepath_raw=str(STAGE/f"{key}_gouache_ao.jpg")
    img.save()
    image=bpy.data.images.load(img.filepath_raw,check_existing=False)
    image.pack()
    glass_indices=[i for i,slot in enumerate(body.material_slots) if slot.material["pigment"]=="Lamp"]
    objects=[body]
    if glass_indices:
        surface.tool_settings.mesh_select_mode=(False,False,True)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="DESELECT")
        edit=bmesh.from_edit_mesh(body.data)
        for face in edit.faces:
            face.select_set(face.material_index in glass_indices)
        bmesh.update_edit_mesh(body.data)
        bpy.ops.mesh.separate(type="SELECTED")
        bpy.ops.object.mode_set(mode="OBJECT")
        glass=next(ob for ob in bpy.context.selected_objects if ob!=body)
        for ob in bpy.data.objects:
            if ob!=glass and ob.name=="Lamp_Glass":
                ob.name="Other_Lamp_Glass"
        glass.name="Lamp_Glass"
        objects.append(glass)
    for ob in objects:
        luminous=ob!=body
        mat,bsdf=slab_material(key+("_Lamp" if luminous else "_Paint"),(1,1,1,1))
        tex=mat.node_tree.nodes.new("ShaderNodeTexImage")
        tex.image=image
        mat.node_tree.links.new(tex.outputs["Color"],bsdf.inputs["Base Color"])
        if luminous:
            bsdf.inputs["Emission Color"].default_value=hex_lin("ffc56e")
            bsdf.inputs["Emission Strength"].default_value=.32
        ob.data.materials.clear()
        ob.data.materials.append(mat)
    return objects

def run(phase, target_ids):
    STAGE.mkdir(parents=True, exist_ok=True)
    CACHE.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version=0
    for key,collection in ASSETS:
        if target_ids and key not in target_ids:
            continue
        baked=CACHE/(key+".blend")
        if phase=="export":
            bpy.ops.wm.open_mainfile(filepath=str(baked))
            group=bpy.data.collections[collection]
            objects=isolate(group)
            select(objects)
            bpy.ops.export_scene.gltf(filepath=str(GLBS/(key+".glb")),export_format="GLB",use_selection=True,
                                      export_yup=True,export_image_format="AUTO",export_materials="EXPORT",
                                      export_cameras=False,export_lights=False)
            print("PLAZA_EXPORTED",key,flush=True)
            continue
        bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
        objects=isolate(bpy.data.collections[collection])
        metric=inspect(objects)
        if phase=="white":
            shoot(key,objects,"clay")
        elif phase=="bake":
            objects=prep_color(key,objects)
            metric=inspect(objects)
            metric["glass"]=[ob.name for ob in objects if ob.name=="Lamp_Glass"]
            metric["atlas"]=[1024,1024]
            (CACHE/(key+".json")).write_text(json.dumps(metric,indent=2),encoding="utf-8")
            bpy.context.preferences.filepaths.save_version=0
            bpy.ops.wm.save_as_mainfile(filepath=str(baked),compress=True)
            shoot(key,objects,"bake")
        print("PLAZA_CHECK",phase,key,metric,flush=True)

if __name__=="__main__":
    args=sys.argv[sys.argv.index("--")+1:]
    run(args[0],set(args[1:]))
