"""blender -b --factory-startup -P assets/build.py -- PART OF [id,id]   Makes web/public/items/*.glb and thumbs/*.webp from the raw models.
Real size, front to +z, origin as SPEC.md says; fewer triangles, smaller pictures; measures the tops other things can stand on.
Several can run side by side (PART 0..OF-1). Each writes .work/meta/<id>.json; catalogue.py joins them."""
import bpy,bmesh,sys,json,math,os,re;import numpy as np
from pathlib import Path;from mathutils import Matrix,Vector;from mathutils.bvhtree import BVHTree
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'assets'));import things
A=sys.argv[sys.argv.index('--')+1:];part,of=int(A[0]),int(A[1]);only=set(A[2].split(',')) if len(A)>2 else None
OUT=R/'web/public';META=R/'.work/meta';META.mkdir(parents=True,exist_ok=True);HOME=None
FIX=json.loads((R/'assets/turn.json').read_text()) if (R/'assets/turn.json').exists() else {}   # turns found by looking at the pictures
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=32;s.cycles.use_denoising=True;s.render.film_transparent=True;s.view_settings.view_transform='AgX'
    p=bpy.context.preferences.addons['cycles'].preferences;dev=os.environ.get('DH_DEVICE','METAL')
    if dev!='CPU':
        p.compute_device_type=dev;p.get_devices()
        for d in p.devices:d.use=True
        s.cycles.device='GPU'
    return s
def arrays(o):
    m=o.data;v=np.zeros(len(m.vertices)*3);m.vertices.foreach_get('co',v);return v.reshape(-1,3)
def join(name):
    M=[o for o in bpy.context.scene.objects if o.type=='MESH' and len(o.data.polygons)]
    for o in M:
        if o.data.users>1:o.data=o.data.copy()
        n=o.matrix_world.copy();o.parent=None;o.matrix_world=n
        for x in list(o.modifiers):o.modifiers.remove(x)
        for i,l in enumerate(o.data.uv_layers):l.name='UVMap' if i==0 else f'uv{i}'
    bpy.ops.object.select_all(action='DESELECT')
    for o in M:o.select_set(True)
    bpy.context.view_layer.objects.active=M[0]
    if len(M)>1:bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    for q in list(bpy.context.scene.objects):
        if q!=o:bpy.data.objects.remove(q)
    o.name=name;o.data.name=name;return o
def cut(box):   # the loose parts of the old doll house whose middle lies in the box
    x0,y0,z0,x1,y1,z1=box;y0-=.03 if y0==0 else 0   # feet stand a hair below the floor
    for o in list(bpy.context.scene.objects):
        if o.type!='MESH':continue
        if o.data.materials and o.data.materials[0] and re.match(r'(tile|lime|oakfloor|deck(?!wood)|grout|plaster)',o.data.materials[0].name):bpy.data.objects.remove(o);continue   # the room itself
        b=bmesh.new();b.from_mesh(o.data);b.transform(o.matrix_world);seen=set();gone=[]
        key={};up=list(range(len(b.verts)))
        def find(a):
            while up[a]!=a:up[a]=up[up[a]];a=up[a]
            return a
        b.verts.ensure_lookup_table();near=[]
        inb=lambda c,e=.35:x0-e<c.x<x1+e and y0-e<c.z<y1+e and z0-e<-c.y<z1+e
        for v in b.verts:
            if inb(v.co):
                k=(round(v.co.x*5e3),round(v.co.y*5e3),round(v.co.z*5e3))
                if k in key:up[find(v.index)]=find(key[k])
                else:key[k]=v.index
        F=[f for f in b.faces if inb(f.calc_center_median())]
        for f in F:
            a=find(f.verts[0].index)
            for v in f.verts[1:]:up[find(v.index)]=a
        lo,hi={},{}
        for f in F:
            r=find(f.verts[0].index)
            for v in f.verts:
                c=v.co
                if r in lo:lo[r]=[min(p,q) for p,q in zip(lo[r],c)];hi[r]=[max(p,q) for p,q in zip(hi[r],c)]
                else:lo[r]=list(c);hi[r]=list(c)
        ok={r for r in lo if x0<=lo[r][0] and hi[r][0]<=x1 and y0<=lo[r][2] and hi[r][2]<=y1 and z0<=-hi[r][1] and -lo[r][1]<=z1}
        keep={f.index for f in F if find(f.verts[0].index) in ok};b.faces.ensure_lookup_table()
        if not keep:b.free();bpy.data.objects.remove(o);continue
        bmesh.ops.delete(b,geom=[f for f in b.faces if f.index not in keep],context='FACES');o.parent=None;o.matrix_world=Matrix();b.to_mesh(o.data);b.free()
def tidy(o):   # only what hangs together: crumbs of neighbouring things go
    P=arrays(o);n=len(P);up=np.arange(n);m=o.data;e=np.zeros(len(m.edges)*2,int);m.edges.foreach_get('vertices',e);e=e.reshape(-1,2)
    _,j=np.unique(np.round(P*4e3).astype(int),axis=0,return_inverse=True);j=j.ravel();lab=j.copy()
    for _ in range(400):   # labels run along the edges until they settle
        a=lab[j[e[:,0]]];b=lab[j[e[:,1]]];q=np.minimum(a,b);l2=lab.copy();np.minimum.at(l2,j[e[:,0]],q);np.minimum.at(l2,j[e[:,1]],q);l2=l2[l2]
        if (l2==lab).all():break
        lab=l2
    L=lab[j];ids,k=np.unique(L,return_inverse=True);k=k.ravel();lo=np.full((len(ids),3),9e9);hi=-lo;np.minimum.at(lo,k,P);np.maximum.at(hi,k,P)
    if len(ids)>6000:return
    g=-np.ones(len(ids),int);c=0
    for i in range(len(ids)):
        if g[i]>=0:continue
        g[i]=c;st=[i]
        while st:
            a=st.pop();t=np.nonzero((g<0)&(lo<=hi[a]+.004).all(1)&(hi>=lo[a]-.004).all(1))[0];g[t]=c;st+=t.tolist()
        c+=1
    if c<2:return
    size=[np.linalg.norm(hi[g==i].max(0)-lo[g==i].min(0)) for i in range(c)];best=int(np.argmax(size));b=bmesh.new();b.from_mesh(m);b.verts.ensure_lookup_table();bmesh.ops.delete(b,geom=[b.verts[i] for i in np.nonzero(g[k]!=best)[0]],context='VERTS');b.to_mesh(m);b.free()
def square(o):   # taken out of a room where it stood askew: turn it until its footprint is smallest
    P=arrays(o)[:,:2];P=P[::max(1,len(P)//6000)];best=(9e9,0)
    for a in np.arange(-45,45,.5):
        q=math.radians(a);x=P[:,0]*math.cos(q)-P[:,1]*math.sin(q);y=P[:,0]*math.sin(q)+P[:,1]*math.cos(q);v=np.ptp(x)*np.ptp(y)
        if v<best[0]*(.985 if abs(a)>abs(best[1]) else 1.0):best=(v,a)
    o.data.transform(Matrix.Rotation(math.radians(best[1]),4,'Z'))
def tops(o,size):   # flat, level, with room above: the biggest free rectangle at each height
    P=arrays(o);m=o.data;m.calc_loop_triangles();t=np.zeros(len(m.loop_triangles)*3,int);m.loop_triangles.foreach_get('vertices',t);t=t.reshape(-1,3);V=P[t];n=np.cross(V[:,1]-V[:,0],V[:,2]-V[:,0]);a=np.linalg.norm(n,axis=1)/2;ok=(n[:,2]/np.maximum(a*2,1e-12)>.95)&(V[:,:,2].mean(1)>.12)
    if not ok.any():return []
    h=V[ok][:,:,2].mean(1);bins=np.round(h/.01).astype(int);foot=size[0]*size[2];T=BVHTree.FromPolygons(P.tolist(),t.tolist());g=.02;out=[]
    for b in sorted(set(bins)):
        if a[ok][(abs(bins-b)<=1)].sum()<max(.02,.12*foot) or (out and b*.01-out[-1]['y']<.06):continue
        xs=np.arange(-size[0]/2+g/2,size[0]/2,g);zs=np.arange(-size[2]/2+g/2,size[2]/2,g);G=np.zeros((len(zs),len(xs)),bool);H=[]
        for j,z in enumerate(zs):
            for i,x in enumerate(xs):
                hit=T.ray_cast(Vector((x,-z,b*.01+.05)),Vector((0,0,-1)),.075)
                if hit[0] is None or hit[1].z<.9:continue
                up=T.ray_cast(Vector((x,-z,hit[0].z+.004)),Vector((0,0,1)),.14)
                if up[0] is None:G[j,i]=True;H.append(hit[0].z)
        if not G.any():continue
        best=(0,);hh=np.zeros(len(xs),int)
        for j in range(len(zs)):
            hh=np.where(G[j],hh+1,0);st=[]
            for i in range(len(xs)+1):
                c=hh[i] if i<len(xs) else 0;s=i
                while st and st[-1][1]>=c:
                    s,q=st.pop()
                    if q*(i-s)>best[0]:best=(q*(i-s),s,i,j-q+1,j+1)
                st.append((s,c))
        if best[0]*g*g<max(.015,.10*foot):continue
        _,i0,i1,j0,j1=best;r=lambda v:round(float(v),3);out.append(dict(y=r(np.median(H)),x=[r(xs[i0]-g/2),r(xs[i1-1]+g/2)],z=[r(zs[j0]-g/2),r(zs[j1-1]+g/2)]))
    return out
def picture(s,o,size,mount,to):
    w,h,d=size;c=Vector((0,0,h/2 if mount!='ceiling' else -h/2)) if mount!='wall' else Vector((0,-d/2,h/2));r=max(.5*math.sqrt(w*w+h*h+d*d),.02)
    cam=bpy.data.objects.new('c',bpy.data.cameras.new('c'));s.collection.objects.link(cam);s.camera=cam;cam.data.lens=70;cam.data.clip_start=.001;el=.95 if mount=='rug' else .36;q=Vector((math.sin(.55)*math.cos(el),-math.cos(.55)*math.cos(el),math.sin(el) if mount!='ceiling' else .05));cam.location=c+q*r*4.35;cam.rotation_euler=(c-cam.location).to_track_quat('-Z','Y').to_euler()
    W=bpy.data.worlds.new('w');s.world=W;W.use_nodes=True;W.node_tree.nodes['Background'].inputs[0].default_value=(1,.98,.95,1);W.node_tree.nodes['Background'].inputs[1].default_value=.75
    for a,e,k in (((-1.2,-1.6,2.4),380,2.),((2.2,-1.,1.2),110,3.)):
        l=bpy.data.lights.new('l','AREA');l.energy=e*r*r;l.size=k*r;x=bpy.data.objects.new('l',l);s.collection.objects.link(x);x.location=c+Vector(a)*r*2;x.rotation_euler=(c-x.location).to_track_quat('-Z','Y').to_euler()
    s.render.resolution_x=s.render.resolution_y=320;s.render.image_settings.file_format='WEBP';s.render.image_settings.color_mode='RGBA';s.render.image_settings.quality=86;s.render.filepath=str(to);bpy.ops.render.render(write_still=True)
def one(e):
    s=reset();k,_,ref=e['src'].partition(':')
    if k=='made':   # built by our own code: assets/made/<batch>/make.py, one function per thing; Blender axes, front to -y
        import importlib.util;b,fn=ref.split('/');sys.path.insert(0,str(R/'assets/made'/b));q=importlib.util.spec_from_file_location('made_'+b,R/'assets/made'/b/'make.py');m=importlib.util.module_from_spec(q);q.loader.exec_module(m);getattr(m,fn)()
        for o in list(bpy.context.scene.objects):   # modifiers and curves become plain meshes
            if o.type in('MESH','CURVE','SURFACE','FONT'):
                bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o;bpy.ops.object.convert(target='MESH')
    else:
        f={'ph':R/f'.work/raw/ph/{ref}/{ref}.gltf','train':R/f'.work/raw/train/{ref}.glb','home':R/'.work/raw/home.glb'}[k];bpy.ops.import_scene.gltf(filepath=str(f.resolve()))
    bpy.context.view_layer.update()
    if k=='home':cut([float(v) for v in ref.split(',')])
    o=join(e['id'])
    if k in('train','home') and not e.get('flat'):tidy(o)
    if k=='train' and e['mount'] in('floor','surface'):square(o)
    yaw=math.radians(e.get('yaw',0)+FIX.get(e['id'],0));sc=e.get('scale',1);o.data.transform(Matrix.Rotation(yaw,4,'Z')@Matrix.Scale(sc,4))
    bpy.context.view_layer.objects.active=o;bpy.ops.object.material_slot_remove_unused()
    P=arrays(o);lo,hi=P.min(0),P.max(0);mo=e['mount'];c=(lo+hi)/2
    if e.get('root'):q=P[P[:,2]<max(lo[2],0)+.05*(hi[2]-lo[2])];c=(q.min(0)+q.max(0))/2;r=np.maximum(hi-c,c-lo);lo,hi=np.r_[c[:2]-r[:2],0],np.r_[c[:2]+r[:2],hi[2]]   # planted by its root; the box stays even on all sides
    off={'wall':(c[0],hi[1],lo[2]),'ceiling':(c[0],c[1],hi[2])}.get(mo,(c[0],c[1],lo[2]));o.data.transform(Matrix.Translation([-v for v in off]));size=[hi[0]-lo[0],hi[2]-lo[2],hi[1]-lo[1]]
    n0=sum(len(p.vertices)-2 for p in o.data.polygons);big=max(size);lim=26000 if big>.9 else 16000 if big>.35 else 8000
    if e['category']=='plant':lim=e.get('tris',45000)
    if n0>lim*1.15:
        d=o.modifiers.new('d','DECIMATE');d.ratio=lim/n0;d.use_collapse_triangulate=True;bpy.ops.object.modifier_apply(modifier='d')
    # Pictures: what the eye can tell apart at arm's length, no more
    px=1024 if big>.6 else 512
    for i in bpy.data.images:
        if i.size[0]>px or i.size[1]>px:q=px/max(i.size);i.scale(max(1,int(i.size[0]*q)),max(1,int(i.size[1]*q)))
    for l in [l.name for l in o.data.uv_layers][1:]:o.data.uv_layers.remove(o.data.uv_layers[l])
    n=sum(len(p.vertices)-2 for p in o.data.polygons);T=tops(o,size) if e.get('tops') else []
    glow=[m.name for m in o.data.materials if m and m.use_nodes and any(x.type=='BSDF_PRINCIPLED' and x.inputs['Emission Strength'].default_value>0 and sum(x.inputs['Emission Color'].default_value[:3])>.01 for x in m.node_tree.nodes)]
    g=OUT/'items'/(e['id']+'.glb');bpy.ops.object.select_all(action='DESELECT');o.select_set(True)
    import ao;painted={v for p in o.data.polygons if o.data.materials[p.material_index].name.startswith('painted') for v in p.vertices};ao.ao(o)
    if painted:      # sheets that turn to the eye have no creases of their own; their light is in _TINT
        x=o.data.attributes['_AO'].data
        for v in range(len(x)):x[v].value=127
    #  # its own creases, kept with the mesh: no house ever has to bake them
    with ao.byte_ao():bpy.ops.export_scene.gltf(filepath=str(g),export_format='GLB',export_attributes=True,use_selection=True,export_yup=True,export_image_format='WEBP',export_image_quality=84,export_draco_mesh_compression_enable=True,export_draco_position_quantization=14,export_draco_normal_quantization=10,export_draco_texcoord_quantization=12,export_animations=False)
    picture(s,o,size,mo,OUT/'thumbs'/(e['id']+'.webp'))
    (META/(e['id']+'.json')).write_text(json.dumps(dict(size=[round(float(v),3) for v in size],tris=n,was=n0,kb=g.stat().st_size>>10,tops=T,glow=glow,materials=[m.name for m in o.data.materials if m])));print('##',e['id'],[round(float(v),2) for v in size],n0,'->',n,g.stat().st_size>>10,'kB tops',[(q['y'],q['x'],q['z']) for q in T],glow,flush=True)
L=[e for e in things.T if (e['id'] in only if only else not (META/(e['id']+'.json')).exists())][part::of]
for e in L:
    try:one(e)
    except Exception as x:
        import traceback;print('## FAIL',e['id'],traceback.format_exc().splitlines()[-3:],flush=True)
