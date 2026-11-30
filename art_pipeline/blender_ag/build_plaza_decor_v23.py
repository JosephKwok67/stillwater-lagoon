"""Rebuild the six set-dressed Stillwater plaza clay masters in Blender 5.3."""
import math
import random
import sys
from collections import defaultdict
from math import sin, cos, pi
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

sys.path.insert(0,str(Path(__file__).resolve().parent))
from plaza_decor_pipeline import ASSETS, PALETTE, SOURCE, slab_material
M={}

class Shape:
    def __init__(self):
        self.vertices, self.faces, self.materials = [], [], []

    def patch(self, vertices, faces, mat):
        start = len(self.vertices)
        self.vertices.extend(vertices)
        self.faces.extend(tuple(start+i for i in face) for face in faces)
        self.materials.extend(mat if isinstance(mat,list) else [mat]*len(faces))

    def loft(self, rings, mat, closed=False):
        n = len(rings[0])
        faces = []
        for i in range(len(rings) if closed else len(rings)-1):
            a,b=i*n, ((i+1)%len(rings))*n
            faces.extend((a+j,a+(j+1)%n,b+(j+1)%n,b+j) for j in range(n))
        if not closed:
            faces.extend([tuple(range(n-1,-1,-1)),tuple(range((len(rings)-1)*n,len(rings)*n))])
        self.patch([v for ring in rings for v in ring],faces,mat)

    def block(self, center, size, mat, bevel=0., yaw=0.):
        x,y,z=center
        u,v,h=(f/2 for f in size)
        if bevel>0:
            b=min(bevel,u*.42,v*.42)
            edges=[(-u+b,-v),(u-b,-v),(u,-v+b),(u,v-b),(u-b,v),(-u+b,v),(-u,v-b),(-u,-v+b)]
        else:
            edges=[(-u,-v),(u,-v),(u,v),(-u,v)]
        self.loft([[(x+cos(yaw)*a-sin(yaw)*b,y+sin(yaw)*a+cos(yaw)*b,z+c)
                    for a,b in edges] for c in (-h,h)],mat)

    def tube(self, chain, radii, mat, sides=7, closed=False):
        points=list(map(Vector,chain))
        rings=[]
        for i,p in enumerate(points):
            pre=points[(i-1)%len(points)] if i>0 or closed else p
            post=points[(i+1)%len(points)] if i<len(points)-1 or closed else p
            axis=(post-pre).normalized()
            if i == 0:
                proxy=Vector((0,0,1)) if abs(axis.z)<.92 else Vector((0,1,0))
                a=axis.cross(proxy).normalized()
            else:
                a=(a-axis*axis.dot(a)).normalized()
            b=axis.cross(a)
            r=radii if isinstance(radii,(int,float)) else radii[i]
            rings.append([p+r*(a*cos(2*pi*j/sides)+b*sin(2*pi*j/sides)) for j in range(sides)])
        self.loft(rings,mat,closed)

    def lathe(self, x,y, radius_z, mat, sides=10):
        self.loft([[(x+r*cos(2*pi*k/sides),y+r*sin(2*pi*k/sides),z) for k in range(sides)]
                   for r,z in radius_z],mat)

    def mesh(self, name, collection, origin):
        if not self.faces:
            return None
        origin=Vector(origin)
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata([Vector(p)-origin for p in self.vertices],[],self.faces)
        palette=list(dict.fromkeys(self.materials))
        for key in palette: mesh.materials.append(M[key])
        for p,key in zip(mesh.polygons,self.materials):
            p.material_index=palette.index(key)
        bm=bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
        assert all(edge.is_manifold and edge.is_contiguous for edge in bm.edges),name
        assert all(v.is_manifold for v in bm.verts),name
        assert all(f.calc_area()>1e-10 for f in bm.faces),name
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        ob=bpy.data.objects.new(name,mesh)
        collection.objects.link(ob)
        ob.location=origin
        return ob


def oval(s,p,rad,mat,n=8, bands=3,twist=0):
    x,y,z=p
    rx,ry,rz=rad
    rings=[]
    for j in range(1,bands+1):
        phi=pi*j/(bands+1)
        rings.append([(x+rx*sin(phi)*cos(i*2*pi/n+twist),y+ry*sin(phi)*sin(i*2*pi/n+twist),z-rz*cos(phi)) for i in range(n)])
    v=[(x,y,z-rz)]+sum(rings,[])+[(x,y,z+rz)]
    f=[(0,1+(i+1)%n,1+i) for i in range(n)]
    for k in range(bands-1):
        a=1+k*n
        f.extend((a+i,a+(i+1)%n,a+n+(i+1)%n,a+n+i) for i in range(n))
    f.extend((1+(bands-1)*n+i,1+(bands-1)*n+(i+1)%n,len(v)-1) for i in range(n))
    s.patch(v,f,mat)

def beam(s,a,b,w,mat,depth=None):
    p,q=map(Vector,(a,b))
    axis=(q-p).normalized()
    guide=Vector((0,1,0)) if abs(axis.y)<.90 else Vector((0,0,1))
    side=axis.cross(guide).normalized()*w/2
    other=axis.cross(side).normalized()*(depth or w)/2
    s.loft([[v+side*i+other*j for i,j in ((-1,-1),(1,-1),(1,1),(-1,1))] for v in (p,q)],mat)

def prism(s,points,delta,mat):
    s.loft([points,[tuple(Vector(p)+Vector(delta)) for p in points]],mat)

def leaf(s,center,vec,w,mat):
    p=Vector(center); axis=Vector(vec)
    width=axis.cross(Vector((0,-.8,.55))).normalized()*w
    if width.length<1e-5: width=Vector((w,0,0))
    mid=p+axis*.51
    ridge=axis.cross(width).normalized()*w*.25
    s.patch([p,mid-width,p+axis,mid+width,mid+ridge,mid-ridge],
            [(i,(i+1)%4,4) for i in range(4)]+[((i+1)%4,i,5) for i in range(4)],mat)

def blossom(s,pos,size,petal,angle=0):
    x,y,z=pos
    # Petals tilt forward: the corolla reads in both front elevation and game view.
    oval(s,(x,y+.045*size,z-.07*size),(size*.67,size*.39,size*.42),"LeafLight",5,1,angle)
    for i in range(5):
        a=i*2*pi/5+angle
        oval(s,(x+size*.55*cos(a),y+size*.32*sin(a),z+size*.46*sin(a)),(size*.48,size*.31,size*.44),petal,5,1,a)
    oval(s,(x,y-size*.23,z+size*.12),(size*.23,)*3,"Gold",5,1)

def lamp(s,g,x,y,top,scale=1):
    d=scale
    s.tube([(x,y,top),(x,y,top-.15*d)],[.022*d,.021*d],"Timber",6)
    s.lathe(x,y,[(.07*d,top-.12*d),(.13*d,top-.18*d),(.12*d,top-.22*d)],"Gold",8)
    oval(g,(x,y,top-.32*d),(.14*d,.14*d,.15*d),"Lamp",10,3)
    s.lathe(x,y,[(.065*d,top-.50*d),(.11*d,top-.47*d),(.11*d,top-.44*d)],"Gold",8)
    s.tube([(x,y,top-.47*d),(x,y,top-.58*d)],[.023*d,.014*d],"Red",6)

def arch(p):
    wood,stone,bloom=p["Bent oak and lattice"],p["Pier shoes"],p["Hydrangeas and daisies"]
    for side in (-1,1):
        x=1.26*side
        stone.block((x,0,.04),(.48,.81,.38),"Stone",.08)
        stone.block((x,0,.25),(.52,.86,.09),"CutStone",.07)
        for y in (-.25,.25):
            wood.block((x,y,1.12),(.19,.18,1.74),"Wood",.02)
            wood.block((x,y,1.89),(.26,.23,.14),"PaleWood",.027)
        for z in (.45,1.18):
            for sy in (-1,1):
                beam(wood,(x,sy*.24,z),(x,-sy*.24,z+.68),.084,"PaleWood")
        for y in (-.25,.25):
            chain=[(side*(1.26*cos(t*pi/2/7)),y,1.9+.87*sin(t*pi/2/7)) for t in range(8)]
            for a,b in zip(chain,chain[1:]): beam(wood,a,b,.22,"Wood",.19)
    for ang in (.14,.65,1.16,1.65,2.15,2.68,3.0):
        x,z=1.28*cos(ang),1.9+.87*sin(ang)
        beam(wood,(x,-.354,z),(x,.354,z),.105,"PaleWood")
    rng=random.Random(15)
    sites=[(-1.29,0,.69),(-1.27,0,1.95),(-.85,0,2.54),(-.27,.01,2.77),(.39,0,2.73),(.96,0,2.45),(1.25,0,2.06),(1.28,0,.73)]
    for j,(x,y,z) in enumerate(sites):
        oval(bloom,(x,y,z),(.24,.28,.19),"LeafDark",7,2)
        for i in range(4):
            a=i*pi/2+rng.uniform(-.5,.5)
            leaf(bloom,(x+.006*cos(a),y+.006*sin(a),z+.05),(.40*cos(a),.30*sin(a),rng.uniform(-.16,.23)),.15,"Leaf" if i%2 else "LeafLight")
        color=("Lilac","Cream","BluePetal")[j%3]
        blossom(bloom,(x-.04,-.20,z+.10),.165,color)
        if j%2==0: blossom(bloom,(x+.09,.16,z+.13),.14,color,.6)

def fountain(p):
    stone,water,fish=p["Carved basin"],p["Ripple pool"],p["Dolphin and curling waves"]
    stone.lathe(0,0,[(1.19,-.15),(1.28,.05),(1.26,.14),(1.22,.18),(1.24,.40),(1.30,.46),(1.30,.58),(1.19,.62),(1.105,.56),(1.05,.27)],"Stone",12)
    stone.lathe(0,0,[(1.24,.16),(1.265,.19),(1.264,.23),(1.235,.245)],"CutStone",12)
    water.lathe(0,0,[(1.06,.262),(1.095,.50)],"Lagoon",12)
    for k in range(12):
        a=(k+.5)*2*pi/12
        dt=.165
        chain=[(1.206*cos(a+(i-2)*dt/2),1.206*sin(a+(i-2)*dt/2),.29+.074*sin(i*pi/4)) for i in range(5)]
        stone.tube(chain,.025,"Stone",4)
    for a,rx,rz,h in ((0,.34,.34,.8),(2.7,.26,.28,.74),(1.75,.20,.25,.66)):
        chain=[]
        for k in range(11):
            t=k/10; v=pi*(.05+1.65*t)
            r=1-.65*t
            d=rx*cos(v)*r+.17
            chain.append((d*cos(a),d*sin(a),h+rz*sin(v)*r))
        fish.tube(chain,[.13*(1-i/13)+.024 for i in range(11)],"Dolphin",8)
    # Leaning crescent body with a tapering rostrum; the smaller end rests in the wave.
    path=[(-.01,0,.66),(-.23,0,.83),(-.41,0,1.11),(-.43,0,1.45),(-.28,0,1.77),(-.06,0,1.98),(.18,0,2.03),(.33,0,1.98),(.42,0,1.94),(.59,0,1.98),(.66,0,2.015)]
    fish.tube(path,[.055,.10,.155,.215,.24,.235,.202,.147,.088,.065,.025],"Dolphin",12)
    for side in (-1,1):
        fish.tube([(-.23,side*.10,1.79),(-.19,side*.24,1.67),(-.26,side*.42,1.51),(-.31,side*.46,1.50)],[.10,.095,.047,.014],"Dolphin",7)
        oval(fish,(.224,side*.175,2.065),(.034,.023,.037),"Dark",8,2)
        fish.tube([(-.02,0,.69),(.09,side*.18,.65),(.24,side*.31,.68)],[.055,.078,.014],"Dolphin",7)
    fish.tube([(-.37,0,1.67),(-.58,.015,1.79),(-.75,.035,1.80)],[.15,.10,.014],"Dolphin",8)
    for j in range(4):
        a=j*1.6; r=.70+(j%2)*.17
        water.tube([(r*cos(a+i*.10),r*sin(a+i*.10),.50) for i in range(7)],.014,"WaterLight",5)
def bunting(p):
    post,trim,cloth,g=p["Turned festival poles"],p["Knotted bridle"],p["Dyed cotton pennants"],p["Lamp_Glass"]
    for x in (-2.0,2.0):
        post.block((x,0,.015),(.40,.40,.33),"Stone",.055)
        post.lathe(x,0,[(.16,.16),(.16,.33),(.112,.36),(.094,2.85),(.115,2.90)],"Wood",10)
        for h in (.33,2.37,2.87):
            trim.lathe(x,0,[(.116,h-.047),(.14,h-.023),(.14,h+.018),(.112,h+.038)],"Gold",9)
        oval(trim,(x,0,2.99),(.115,.115,.11),"Gold",10,3)
    def z(x,lower):return (1.73 if lower else 2.30)+(.64 if lower else .54)*(x/2)**2
    for lower in (False,True):
        trim.tube([(x/6,0,z(x/6,lower)) for x in range(-12,13,2)],.021,"Timber",6)
    for i,m in enumerate(("Red","Lilac","Gold","Teal","Red","Lilac","Gold")):
        x=(i-3)*.535
        L,R=x-.248,x+.248
        prism(cloth,[(L,-.021,z(L,False)),(R,-.021,z(R,False)),(x+.02,-.072,z(x,False)-.46)],(0,.034,0),m)
    for i in range(7):
        x=(i-3)*.51
        h=z(x,True)
        trim.tube([(x,0,h),(x,0,h-.085)],[.025,.037],"Gold",6)
        oval(g,(x,0,h-.145),(.078,.078,.088),"Lamp",8,2)

def roof(s,cx,cy,w,d,low,high,mat,ridge=.2):
    def corners(h,dx,dy):return [(cx-dx,cy-dy,h),(cx+dx,cy-dy,h),(cx+dx,cy+dy,h),(cx-dx,cy+dy,h)]
    rings=[corners(low-.08,w/2*.97,d/2*.97),corners(low,w/2,d/2),corners(high,ridge,.04)]
    s.loft(rings,mat)
    for x in (-1,1):
        for y in (-1,1):
            beam(s,(cx+x*w*.495,cy+y*d*.495,low+.015),(cx+x*ridge,cy+y*.04,high+.02),.054,"Teal")
    for t in (.36,.68):
        dx=(1-t)*w/2+t*ridge
        dy=(1-t)*d/2+t*.04
        h=low+(high-low)*t+.012
        for sign in (-1,1):
            beam(s,(cx-dx,cy+sign*dy,h),(cx+dx,cy+sign*dy,h),.028,"Roof")
            beam(s,(cx+sign*dx,cy-dy,h),(cx+sign*dx,cy+dy,h),.028,"Roof")

def clock(p):
    s,b,flora,g=p["Clock case and joinery"],p["Planter and stone pier"],p["Flower trough"],p["Lamp_Glass"]
    b.block((0,0,.045),(1.2,.89,.39),"Wood",.045)
    for x in (-.51,.51):
        for y in (-.364,.364): b.block((x,y,.11),(.16,.15,.49),"PaleWood",.023)
    b.block((0,0,.26),(1.17,.91,.10),"PaleWood",.023)
    b.block((0,0,.292),(1.03,.73,.05),"Soil",.04)
    for i in range(5):
        w=.58+(.04 if i in (0,4) else 0)
        b.block((0,.095,.494+i*.227),(w,.50,.237),"Stone" if i%2 else "CutStone",.035)
    s.block((0,.095,2.06),(.87,.62,1.23),"Wood",.04)
    for sign in (-1,1):
        s.block((sign*.397,-.223,2.04),(.085,.075,1.18),"PaleWood")
    for z in (1.46,2.61): s.block((0,.095,z),(.98,.73,.115),"PaleWood",.04)
    for sign in (-1,1):
        y=.095+sign*.301
        s.tube([(0,y,2.12),(0,y+.062*sign,2.12)],.403,"Gold",24)
        s.tube([(0,y+.054*sign,2.12),(0,y+.077*sign,2.12)],.337,"Cream",24)
        yf=y+.080*sign
        for j in range(12):
            a=j*pi/6; r=.275 if j%3 else .26
            beam(s,(r*sin(a),yf,2.12+r*cos(a)),(.307*sin(a),yf,2.12+.307*cos(a)),.024,"Dark",.018)
        for j,(a,r) in enumerate(((-.89,.18),(.9,.245))):
            hand_y=yf+sign*(.002+.004*j)
            beam(s,(0,hand_y,2.12),(r*sin(a),hand_y,2.12+r*cos(a)),.036,"Dark",.028)
    roof(s,0,.095,1.12,.87,2.71,3.01,"Roof",.03)
    oval(s,(0,.095,3.095),(.10,.10,.105),"Gold",8,2)
    lamp(s,g,0,-.225,1.425,.75)
    for i in range(6):
        a=i*2*pi/6
        x,y=.395*cos(a),.265*sin(a)
        oval(flora,(x,y,.36),(.17,.12,.10),"LeafDark",7,2)
        blossom(flora,(x,y-.03,.44),.116,("Pink","Lilac","Cream")[i%3],a)

def tree(p):
    stone,tr,flora,g=p["Octagonal tree well"],p["Twisting trunk"],p["Blossom crown"],p["Lamp_Glass"]
    stone.lathe(0,0,[(.84,-.15),(.90,.01),(.87,.19),(.90,.23),(.895,.34),(.76,.36),(.716,.28)],"Stone",8)
    stone.lathe(0,0,[(.72,.255),(.736,.32)],"LeafDark",8)
    tr.tube([(0,0,.26),(.035,0,.50),(-.105,.02,.78),(-.01,.025,1.05),(.19,.04,1.35),(.15,.02,1.65)],[.23,.18,.16,.13,.105,.065],"Timber",9)
    sites=[(-.65,-.08,1.73),(-.36,.30,2.04),(.02,-.10,2.29),(.45,.18,2.13),(.68,-.13,1.84)]
    for j,(x,y,z) in enumerate(sites):
        tr.tube([(-.03,.015,.92),(.32*x,y*.16,1.24),(.78*x,y*.7,z-.36),(x,y,z-.06)],[.11,.09,.058,.035],"Wood",7)
        oval(flora,(x,y,z),(.42,.43,.28),"LeafDark" if j%2 else "Leaf",8,3,j*.3)
        for k in range(3):
            a=2*pi*k/3+j
            leaf(flora,(x+.018*cos(a),y+.018*sin(a),z-.055),(.47*cos(a),.38*sin(a),-.13),.13,"LeafLight")
        for k in range(2):
            a=k*pi+.4*j
            px,py=x+.176*cos(a),y+.185*sin(a)
            blossom(flora,(px,py,z+.212),.218,("Cream","Pink","Pink")[(j+k)%3],a)
    for x,y,h in ((-.70,-.10,1.66),(.54,-.18,1.63),(.78,.08,1.81)):
        lamp(tr,g,x,y,h,.86)
    for a in (0,2.3,4.5):
        leaf(flora,(.35*cos(a),.27*sin(a),.32),(.29*cos(a+.6),.29*sin(a+.6),.12),.12,"LeafLight")

def gazebo(p):
    posts,r,detail,g=p["Honey timber frame"],p["Tiled pavilion roof"],p["Bench and harbor notices"],p["Lamp_Glass"]
    for x in (-.96,.96):
        for y in (-.75,.75):
            posts.block((x,y,.015),(.31,.31,.33),"Stone",.045)
            posts.block((x,y,.19),(.34,.34,.07),"CutStone",.035)
            posts.block((x,y,1.02),(.151,.155,1.65),"Wood",.014)
            beam(posts,(x,y,1.43),(x-math.copysign(.42,x),y,1.82),.105,"PaleWood")
            beam(posts,(x,y,1.42),(x,y-math.copysign(.35,y),1.81),.101,"PaleWood")
    for y in (-.76,.76): posts.block((0,y,1.84),(2.17,.18,.16),"Wood",.015)
    for x in (-.96,.96): posts.block((x,0,1.84),(.19,1.55,.144),"Wood",.015)
    roof(r,0,0,2.4,2.0,1.955,2.31,"Roof",.18)
    oval(r,(0,0,2.385),(.084,.084,.075),"Gold",8,2)
    # Double-sided board: the braced back remains legible when rotated.
    for i in range(9):
        x=(i-4)*.169
        detail.block((x,.726,1.045),(.164,.082,1.38),"PaleWood" if i%3==0 else "Wood",.008)
    for z in (.58,1.59): detail.block((0,.79,z),(1.56,.07,.09),"Timber")
    for x in (-.54,.54): detail.block((x,.64,1.22),(.055,.06,.63),"Timber")
    detail.block((0,.627,1.24),(1.15,.083,.63),"Timber",.025)
    for i,m in enumerate(("Cream","Teal","Cream")):
        x,z=(-.34+i*.32),1.26+(i%2)*.08
        detail.block((x,.576,z),(.22,.022,.32 if i!=2 else .21),m,.014)
        oval(detail,(x,.554,z+.102),(.021,.015,.022),"Gold",6,1)
    for y in (.18,.34,.50): detail.block((0,y,.48),(1.57,.143,.082),"PaleWood",.012)
    for x in (-.65,.65):
        for y in (.2,.48):detail.block((x,y,.27),(.103,.105,.40),"Wood",.01)
        detail.block((x,.34,.423),(.108,.44,.07),"Timber",.011)
    for x in (-.68,-.44,-.22,0,.22,.44,.68):detail.block((x,.535,.675),(.09,.084,.35),"PaleWood",.012)
    detail.block((0,.535,.86),(1.58,.117,.09),"Wood",.015)
    lamp(posts,g,-.67,-.45,1.87,.84)

def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    for i,k in enumerate(PALETTE):
        tint=.71+((i%3)-1)*.026
        M[k]=slab_material("Clay • "+k,(tint,tint*.95,tint*.86,1))[0]
        M[k]["pigment"]=k
    for (key,name),make in zip(ASSETS,(arch,fountain,bunting,clock,tree,gazebo)):
        coll=bpy.data.collections.new(name); bpy.context.scene.collection.children.link(coll)
        p=defaultdict(Shape); make(p)
        # Scale the visible model uniformly in each requested axis. Subgrade stays at -15 cm.
        v=[Vector(v) for part in p.values() for v in part.vertices]
        lo=[min(j[i] for j in v) for i in range(3)]
        hi=[max(j[i] for j in v) for i in range(3)]
        width={"decor_archway":3.2,"decor_bunting":4.4,"decor_clock_planter":1.2,"decor_gazebo":2.4}.get(key,hi[0]-lo[0])
        height={"decor_archway":3.1,"decor_fountain":2.6,"decor_bunting":3.1,"decor_clock_planter":3.2,"decor_blossom_tree":2.6,"decor_gazebo":2.4}[key]
        depth=2.0 if key=="decor_gazebo" else hi[1]-lo[1]
        tris=sum(sum(len(f)-2 for f in part.faces) for part in p.values())
        print("METRIC",key,tris,flush=True)
        for n,part in p.items():
            part.vertices=[(x*width/(hi[0]-lo[0]),y*depth/(hi[1]-lo[1]),z*height/hi[2] if z>0 else z) for x,y,z in part.vertices]
            part.mesh(n,coll,(0,0,0))
        if key!="decor_archway":coll.hide_viewport=coll.hide_render=True
    bpy.context.scene.unit_settings.system="METRIC"
    bpy.context.scene.unit_settings.scale_length=1
    for area in bpy.context.screen.areas:
        if area.type=="VIEW_3D":
            rv=area.spaces.active.region_3d; rv.view_distance=6; rv.view_location=(0,0,1.3)
    SOURCE.parent.mkdir(parents=True,exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE),compress=True)

if __name__=="__main__":build()
