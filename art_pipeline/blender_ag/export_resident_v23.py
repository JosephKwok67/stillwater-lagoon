"""Publish a visually reviewed Blender resident after testing its delivered GLB."""
import json
import math
import struct
import sys
from pathlib import Path

import bpy
import numpy as np


ROOT = Path(__file__).resolve().parents[2]
TAG = sys.argv[sys.argv.index("--") + 1]
NAME = "npc_" + TAG
OUT = ROOT / "art_pipeline/staging/v23_residents" / TAG
sys.path.insert(0, str(ROOT / ".agents/skills/blender-asset-qa/scripts"))
from qa_check import run as check_mesh

body = bpy.data.objects[NAME + "_body"]
rig = body.parent
qa = check_mesh(objects=[body.name], profile="game")
(OUT / "mesh_qa.json").write_text(json.dumps(qa, indent=2), encoding="utf8")
if not qa["pass"]:
    raise ValueError(qa["errors"])
for v in body.data.vertices:
    assert 1 <= len(v.groups) <= 4
    assert math.isclose(sum(g.weight for g in v.groups), 1, abs_tol=1e-5)
bpy.ops.object.select_all(action="DESELECT")
rig.select_set(True)
body.select_set(True)
bpy.context.view_layer.objects.active = rig
temp = OUT / (NAME + ".glb")
bpy.ops.export_scene.gltf(filepath=str(temp), export_format="GLB", use_selection=True,
                          export_animations=True, export_animation_mode="ACTIONS",
                          export_yup=True, export_cameras=False, export_lights=False)

data = temp.read_bytes()
assert data[:4] == b"glTF" and struct.unpack_from("<I", data, 8)[0] == len(data)
js = struct.unpack_from("<I", data, 12)[0]
doc = json.loads(data[20:20+js])
binary = memoryview(data)[28+js:]
def view(index):
    spec = doc["bufferViews"][index]
    start = spec.get("byteOffset", 0)
    return binary[start:start+spec["byteLength"]]

skin, = doc["skins"]
assert len(skin["joints"]) == 7
mesh, = doc["meshes"]
prim, = mesh["primitives"]
assert {"POSITION", "NORMAL", "TEXCOORD_0", "JOINTS_0", "WEIGHTS_0"} <= prim["attributes"].keys()
metrics = json.loads((OUT / "geometry.json").read_text())
assert doc["accessors"][prim["indices"]]["count"] == 3 * metrics["triangles"] < 12600
atlas, = doc["images"]
png = view(atlas["bufferView"])
assert png[:8] == b"\x89PNG\r\n\x1a\n" and struct.unpack_from(">II", png, 16) == (1024, 1024)
mat, = doc["materials"]
pbr = mat["pbrMetallicRoughness"]
assert pbr["metallicFactor"] == 0 and .78 <= pbr["roughnessFactor"] <= .88
assert "baseColorTexture" in pbr
clips = {}
for action in doc["animations"]:
    animated = False
    for sampler in action["samplers"]:
        acc = doc["accessors"][sampler["output"]]
        vals = np.frombuffer(view(acc["bufferView"]), "<f4",
                             count=acc["count"] * {"VEC3":3,"VEC4":4}[acc["type"]],
                             offset=acc.get("byteOffset", 0)).reshape(acc["count"], -1)
        animated |= bool(np.ptp(vals, axis=0).max() > .001)
    assert animated, action["name"]
    clips[action["name"]] = len(action["channels"])
assert set(clips) == {"Idle", "Walk", "Wave", "Talk"}
target = ROOT / "public/assets/models/characters" / temp.name
temp.replace(target)
summary = {"runtime_bytes": len(data), "triangles": metrics["triangles"], "joints": len(skin["joints"]),
           "atlas": [1024,1024], "animated_channels": clips, "mesh_warnings": qa["warnings"]}
(OUT / "export.json").write_text(json.dumps(summary, indent=2), encoding="utf8")
print("PUBLISHED", NAME, summary)
