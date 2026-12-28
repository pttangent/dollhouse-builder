"""blender -b --factory-startup -P assets/soft.py -- PART OF [id,id]   Makes web/public/items/soft/*.glb: the same things modelled soft.
Only the sharp edges go. What a thing is known by stays: a laptop stays thin, a sofa may be softer. The colours are printed back on it."""
import bpy,bmesh,sys,json
from mathutils.bvhtree import BVHTree
from pathlib import Path
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'assets'));sys.dont_write_bytecode=True
import ao
I=R/'web/public/items';O=I/'soft';O.mkdir(exist_ok=True)
a=sys.argv[sys.argv.index('--')+1:];part,of=int(a[0]),int(a[1]);only=a[2].split(',') if len(a)>2 else None
c=json.loads((R/'web/public/catalogue.json').read_text());c=c['items'] if isinstance(c,dict) else c
def plain(p):
    b=p.read_bytes();n=int.from_bytes(b[12:16],'little');g=json.loads(b[20:20+n])
    for m in g['meshes']:
        for q in m['primitives']:q['attributes'].pop('_AO',0);q.get('extensions',{}).get('KHR_draco_mesh_compression',{}).get('attributes',{}).pop('_AO',0)
    j=json.dumps(g).encode();j+=b' '*(-len(j)%4);b=b[20+n:];t=Path(bpy.app.tempdir)/p.name
    t.write_bytes(b'glTF'+(2).to_bytes(4,'little')+(20+len(j)+len(b)).to_bytes(4,'little')+len(j).to_bytes(4,'little')+b'JSON'+j+b);return t
def keep(m,e):
    # Screens, bulbs and shades are switched on by the page, so they stay materials of their own
    n=m.name.lower();lit=(e.get('lamp') or {}).get('glow') or []
    return m.name in lit or n.startswith(('glow','screen')) or bool(e.get('lamp') and not lit and any(k in n for k in('bulb','glass','lamps_')))
def clear(p):
    # Glass, water, voile and prints lie over something else. They are left as they are and laid back on top
    b=p.read_bytes();g=json.loads(b[20:20+int.from_bytes(b[12:16],'little')])
    return {m.get('name') for m in g['materials'] if m.get('alphaMode')=='BLEND' or m.get('extensions',{}).get('KHR_materials_transmission',{}).get('transmissionFactor',0)>.2}
# How fine the skin is (parts of the longest side), how much it swells, how often it is smoothed, triangles, picture
def touch(e):
    f,k=e['function'];big=max(e['size'])
    if f in('av','work') and k not in('desk','standing-desk','vanity') or f=='machines' and big<.7 or k in('clock','camera','instrument','frame','art','picture'):return 210,.35,4,4600,512
    if f in('machines','cook','wash','light') or f=='tabletop':return 165,.5,6,3000,512 if big>.4 else 256
    if f in('sit','sleep','soft') and k not in('coffee-table','side-table') or k=='plush':return 115,.8,10,2700,512
    return 140,.6,7,2700,512 if big>.4 else 256
# Nothing but small keys: rounded together they would be one block
WHOLE={'dc-pc-keyboard'}
def one(e):
    if e['id'] in WHOLE:(O/(e['id']+'.glb')).write_bytes((R/'web/public'/(e.get('glb_small') or e['glb'])).read_bytes());print('##',e['id'],'as it was, kB',flush=True);return
    fine,swell,rounds,tris,px=touch(e)
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(plain(I/(e['id']+'.glb'))))
    M=[o for o in bpy.data.objects if o.type=='MESH'];bpy.ops.object.select_all(action='DESELECT')
    for o in M:o.select_set(True)
    src=bpy.context.view_layer.objects.active=M[0]
    if len(M)>1:bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    over={i for i,m in enumerate(src.data.materials) if m and m.name in clear(I/(e['id']+'.glb'))};pane=None
    if over and any(f.material_index in over for f in src.data.polygons):
        if all(f.material_index in over for f in src.data.polygons):
            (O/(e['id']+'.glb')).write_bytes((R/'web/public'/(e.get('glb_small') or e['glb'])).read_bytes());print('##',e['id'],'all glass, as it was, kB',flush=True);return
        pane=src.copy();pane.data=src.data.copy();bpy.context.collection.objects.link(pane)
        for o,drop in((pane,False),(src,True)):
            bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.delete(bm,geom=[f for f in bm.faces if (f.material_index in over)==drop],context='FACES');bm.to_mesh(o.data);bm.free()
        if len(pane.data.polygons)>1500:
            bpy.ops.object.select_all(action='DESELECT');pane.select_set(True);bpy.context.view_layer.objects.active=pane;d=pane.modifiers.new('d','DECIMATE');d.ratio=1500/len(pane.data.polygons);bpy.ops.object.modifier_apply(modifier='d')
        src.select_set(True);bpy.context.view_layer.objects.active=src
    big=max(e['size']);v=min(max(big/fine,.0012),.016);puff=v*swell
    # Closed parts swell, open sheets become a thin cushion
    me=src.data.copy();bm=bmesh.new();bm.from_mesh(me);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5);bm.verts.index_update()
    seen=set();closed=set();sheets=set()
    for s in bm.verts:
        if s in seen:continue
        seen.add(s);isle=[s]
        for q in isle:
            for d in q.link_edges:
                w=d.other_vert(q)
                if w not in seen:seen.add(w);isle.append(w)
        (closed if all(len(d.link_faces)==2 for q in isle for d in q.link_edges) else sheets).update(isle)
    bm.normal_update()
    faces=[f for f in bm.faces if f.verts[0] in sheets];loose=[q.index for q in sheets]
    if closed:
        cf=[f for f in bm.faces if f.verts[0] in closed];bmesh.ops.recalc_face_normals(bm,faces=cf)
        bm.normal_update()
        for q in closed:q.co+=q.normal*puff
    bm.to_mesh(me);sheet=None
    if faces:
        bmesh.ops.delete(bm,geom=[q for q in bm.verts if q in closed],context='VERTS');sheet=bpy.data.meshes.new('sheet');bm.to_mesh(sheet)
        bm.free();bm=bmesh.new();bm.from_mesh(me);bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm,geom=[bm.verts[k] for k in loose],context='VERTS');bm.to_mesh(me)
    bm.free();new=bpy.data.objects.new('soft',me);bpy.context.collection.objects.link(new)
    bpy.ops.object.select_all(action='DESELECT')
    if sheet:
        x=bpy.data.objects.new('sheet',sheet);bpy.context.collection.objects.link(x);x.select_set(True);bpy.context.view_layer.objects.active=x
        k=x.modifiers.new('k','SOLIDIFY');k.thickness=v*2.4;k.offset=0;k.use_even_offset=False;bpy.ops.object.modifier_apply(modifier='k')
    new.select_set(True);bpy.context.view_layer.objects.active=new
    if sheet:bpy.ops.object.join()
    r=new.modifiers.new('r','REMESH');r.mode='VOXEL';r.voxel_size=v;r.adaptivity=0;bpy.ops.object.modifier_apply(modifier='r')
    s=new.modifiers.new('s','SMOOTH');s.factor=.5;s.iterations=rounds;bpy.ops.object.modifier_apply(modifier='s')
    n=len(new.data.polygons)*2;want=tris if big>.35 else tris*.45
    if n>want:
        d=new.modifiers.new('d','DECIMATE');d.use_collapse_triangulate=True;d.ratio=want/n;bpy.ops.object.modifier_apply(modifier='d')
    # Sit on the same floor, wall and size as before
    B=lambda o:[[f(p.co[k] for p in o.data.vertices) for f in(min,max)] for k in range(3)]
    was,now=B(src),B(new)
    for p in new.data.vertices:
        for k in range(3):
            (lo,hi),(l,h)=was[k],now[k]
            if h-l>1e-6:p.co[k]=lo+(p.co[k]-l)*(hi-lo)/(h-l)
    mats=[m for m in src.data.materials];hold=[i for i,m in enumerate(mats) if m and keep(m,e)]
    new.data.materials.clear();skin=bpy.data.materials.new('soft');skin.use_nodes=True;new.data.materials.append(skin)
    for i in hold:new.data.materials.append(mats[i])
    src.data.calc_loop_triangles();T=src.data.loop_triangles;tree=BVHTree.FromPolygons([p.co for p in src.data.vertices],[t.vertices[:] for t in T])
    for f in new.data.polygons:
        f.use_smooth=True;hit=tree.find_nearest(f.center)[2]
        m=T[hit].material_index if hit is not None else -1
        f.material_index=1+hold.index(m) if m in hold else 0
    while new.data.uv_layers:new.data.uv_layers.remove(new.data.uv_layers[0])
    new.data.uv_layers.new(name='UVMap')
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.012);bpy.ops.object.mode_set(mode='OBJECT')
    img=bpy.data.images.new('soft',px,px);N=skin.node_tree.nodes;tex=N.new('ShaderNodeTexImage');tex.image=img
    # Colour only: every source material lights itself with its own colour while it is printed
    links=[]
    for m in {m for m in mats if m}:
        t=m.node_tree;b=next((x for x in t.nodes if x.type=='BSDF_PRINCIPLED'),None);out=next(x for x in t.nodes if x.type=='OUTPUT_MATERIAL')
        if not b:continue
        em=t.nodes.new('ShaderNodeEmission');bc=b.inputs['Base Color']
        if bc.is_linked:t.links.new(bc.links[0].from_socket,em.inputs[0])
        else:em.inputs[0].default_value=bc.default_value
        links.append((t,out.inputs[0].links[0].from_socket,out.inputs[0],em));t.links.new(em.outputs[0],out.inputs[0])
    for m in new.data.materials:
        t=m.node_tree;x=t.nodes.get('print') or t.nodes.new('ShaderNodeTexImage');x.name='print';x.image=img
        for y in t.nodes:y.select=False
        x.select=True;t.nodes.active=x
    sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.samples=4
    src.select_set(True);new.select_set(True);bpy.context.view_layer.objects.active=new
    held=[new.data.materials[i] for i in range(1,len(new.data.materials))]
    for i in range(1,len(new.data.materials)):
        h=bpy.data.materials.new('h');h.use_nodes=True;x=h.node_tree.nodes.new('ShaderNodeTexImage');x.image=img;h.node_tree.nodes.active=x;new.data.materials[i]=h
    bpy.ops.object.bake(type='EMIT',use_selected_to_active=True,cage_extrusion=v*3,max_ray_distance=v*8,margin=6,margin_type='EXTEND')
    for i,m in enumerate(held):new.data.materials[i+1]=m
    for t,frm,to,em in links:t.links.new(frm,to);t.nodes.remove(em)
    for m in new.data.materials:
        x=m.node_tree.nodes.get('print')
        if x and m is not skin:m.node_tree.nodes.remove(x)
    b=N['Principled BSDF'];skin.node_tree.links.new(N['print'].outputs[0],b.inputs['Base Color']);b.inputs['Roughness'].default_value=.85
    bpy.data.objects.remove(src)
    if pane:
        while len(pane.data.uv_layers)>1:pane.data.uv_layers.remove(pane.data.uv_layers[-1])
        if pane.data.uv_layers:pane.data.uv_layers[0].name='UVMap'
        if '_AO' in pane.data.attributes:pane.data.attributes.remove(pane.data.attributes['_AO'])
        bpy.ops.object.select_all(action='DESELECT');pane.select_set(True);new.select_set(True);bpy.context.view_layer.objects.active=new;bpy.ops.object.join();bpy.ops.object.material_slot_remove_unused()
    ao.ao(new)
    bpy.ops.object.select_all(action='DESELECT');new.select_set(True);g=O/(e['id']+'.glb')
    with ao.byte_ao():bpy.ops.export_scene.gltf(filepath=str(g),export_format='GLB',export_attributes=True,use_selection=True,export_yup=True,export_image_format='WEBP',export_image_quality=80,export_draco_mesh_compression_enable=True)
    ao.verify(g);print('##',e['id'],e['tris'],'->',len(new.data.polygons),e['kb'],'->',g.stat().st_size>>10,'kB',flush=True)
if __name__=='__main__':
    for e in [e for e in c if (e['id'] in only if only else e['category']!='plant' and not (O/(e['id']+'.glb')).exists())][part::of]:
        try:one(e)
        except Exception as x:print('## FAIL',e['id'],repr(x)[:300],flush=True)
