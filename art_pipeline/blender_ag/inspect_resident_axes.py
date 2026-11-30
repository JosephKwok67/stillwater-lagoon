"""Inspect Tripo glTF front direction by splatting colored source samples."""
import io
import json
import struct
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

stage = Path(__file__).resolve().parents[2] / "art_pipeline/staging/v23_residents"
tag = sys.argv[1]
raw = (stage / (tag+"_source.glb")).read_bytes()
length = struct.unpack_from("<I", raw, 12)[0]
j = json.loads(raw[20:20+length])
binary = raw[28+length:]
def view(i):
    v = j["bufferViews"][i]
    off = v.get("byteOffset",0)
    return binary[off:off+v["byteLength"]]
def acc(k):
    i = j["meshes"][0]["primitives"][0]["attributes"][k]
    return np.frombuffer(view(j["accessors"][i]["bufferView"]),np.float32)
pos, uv = acc("POSITION").reshape(-1,3), acc("TEXCOORD_0").reshape(-1,2)
im = np.asarray(Image.open(io.BytesIO(view(j["images"][0]["bufferView"]))).convert("RGB"))
pix = im[(uv[:,1].clip(0,.99999)*im.shape[0]).astype(int),(uv[:,0].clip(0,.99999)*im.shape[1]).astype(int)]
canvas = Image.new("RGB",(1000,320),"white")
dr = ImageDraw.Draw(canvas)
for i,(ax,sgn) in enumerate(((0,1),(0,-1),(2,1),(2,-1))):
    h = 2 if ax==0 else 0
    a = np.argsort(pos[:,ax]*sgn)
    v = (145-pos[a,1]*260).astype(int).clip(0,299)
    u = (125+pos[a,h]*260).astype(int).clip(0,249)
    buf = np.full((300,250,3),236,dtype=np.uint8)
    buf[v,u] = pix[a]
    canvas.paste(Image.fromarray(buf),(250*i,0))
    dr.text((250*i,300),("+X","-X","+Z","-Z")[i],fill="black")
canvas.save(stage / (tag+"_orientation.jpg"))
