"""blender -b --factory-startup -P assets/small.py -- PART OF [id,id]   Makes web/public/items/small/*.glb: the same things for phones,
a quarter of the triangles and small pictures. Painted sprays are left whole: they are few already and turn to the eye."""
import bpy,sys,json,math
from pathlib import Path
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'assets'));sys.dont_write_bytecode=True
import ao
I=R/'web/public/items';O=I/'small';O.mkdir(exist_ok=True)
a=sys.argv[sys.argv.index('--')+1:];part,of=int(a[0]),int(a[1]);only=a[2].split(',') if len(a)>2 else None
c=json.loads((R/'web/public/catalogue.json').read_text());c=c['items'] if isinstance(c,dict) else c
def plain(p):
    # Blender cannot read back a normalised byte attribute; the creases are made anew anyway
    b=p.read_bytes();n=int.from_bytes(b[12:16],'little');g=json.loads(b[20:20+n])
    for m in g['meshes']:
        for q in m['primitives']:q['attributes'].pop('_AO',0);q.get('extensions',{}).get('KHR_draco_mesh_compression',{}).get('attributes',{}).pop('_AO',0)
    j=json.dumps(g).encode();j+=b' '*(-len(j)%4);b=b[20+n:];t=Path(bpy.app.tempdir)/p.name
    t.write_bytes(b'glTF'+(2).to_bytes(4,'little')+(20+len(j)+len(b)).to_bytes(4,'little')+len(j).to_bytes(4,'little')+b'JSON'+j+b);return t
def one(e):
    bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(plain(I/(e['id']+'.glb'))))
    M=[o for o in bpy.data.objects if o.type=='MESH'];big=max(e['size'])
    lim=6000 if big>.9 else 3500 if big>.35 else 1800
    if e['category']=='plant':lim=11000   # leaves take the share of the pot otherwise
    for o in M:
        o.select_set(True);bpy.context.view_layer.objects.active=o
        hold={i for i,m in enumerate(o.data.materials) if m and m.name.startswith('painted')}
        n=len(o.data.polygons);free=sum(p.material_index not in hold for p in o.data.polygons);want=max(min(free,2200),min(lim,free*(.45 if lim==11000 else .27)))
        if free>want*1.1:
            # seams split the vertices of a glb; closed again, the surface keeps together while it shrinks
            bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.remove_doubles(threshold=1e-5,use_sharp_edge_from_normals=True);bpy.ops.object.mode_set(mode='OBJECT')
            d=o.modifiers.new('d','DECIMATE');d.use_collapse_triangulate=True;d.ratio=(want+n-free)/n
            if hold:
                g=o.vertex_groups.new(name='h');g.add(list({v for p in o.data.polygons if p.material_index not in hold for v in p.vertices}),1,'REPLACE');d.vertex_group='h'
            bpy.ops.object.modifier_apply(modifier='d')
            if o.vertex_groups:o.vertex_groups.clear()
        if '_AO' in o.data.attributes:o.data.attributes.remove(o.data.attributes['_AO'])
        painted={v for p in o.data.polygons if p.material_index in hold for v in p.vertices};ao.ao(o)
        for v in painted:o.data.attributes['_AO'].data[v].value=127
    px=512 if big>.6 else 256
    for i in bpy.data.images:
        if max(i.size)>px:q=px/max(i.size);i.scale(max(1,int(i.size[0]*q)),max(1,int(i.size[1]*q)))
    g=O/(e['id']+'.glb')
    with ao.byte_ao():bpy.ops.export_scene.gltf(filepath=str(g),export_format='GLB',export_attributes=True,use_selection=True,export_yup=True,export_image_format='WEBP',export_image_quality=78,export_draco_mesh_compression_enable=True,export_draco_position_quantization=13,export_draco_normal_quantization=9,export_draco_texcoord_quantization=11,export_animations=False)
    ao.verify(g);t=sum(len(p.vertices)-2 for o in M for p in o.data.polygons);print('##',e['id'],e['tris'],'->',t,e['kb'],'->',g.stat().st_size>>10,'kB',flush=True)
for e in [e for e in c if (e['id'] in only if only else not (O/(e['id']+'.glb')).exists())][part::of]:
    try:one(e)
    except Exception as x:print('## FAIL',e['id'],repr(x)[:300],flush=True)
