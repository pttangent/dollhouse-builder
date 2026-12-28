"""blender -b --factory-startup -P assets/portrait.py -- PART OF [id,id]   Makes web/public/thumbs/soft/*.webp: the drawer's pictures of the rounded things."""
import bpy,sys,json,math
from mathutils import Vector
from pathlib import Path
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'assets'));sys.dont_write_bytecode=True
from soft import plain,c
O=R/'web/public/thumbs/soft';O.mkdir(exist_ok=True)
src=(R/'assets/build.py').read_text();exec(src[src.index('def picture'):src.index('def one(e)')])
def sweet(m):
    # The colours of the cosy look: a little lighter, a little purer
    t=m.node_tree;b=next((n for n in t.nodes if n.type=='BSDF_PRINCIPLED'),None)
    if not b:return
    s=b.inputs['Base Color'];h=t.nodes.new('ShaderNodeHueSaturation');g=t.nodes.new('ShaderNodeGamma');g.inputs[1].default_value=.8;h.inputs['Saturation'].default_value=1.25
    if s.is_linked:t.links.new(s.links[0].from_socket,g.inputs[0])
    else:g.inputs[0].default_value=s.default_value
    t.links.new(g.outputs[0],h.inputs['Color']);t.links.new(h.outputs[0],s);b.inputs['Metallic'].default_value=0
    b.inputs['Emission Strength'].default_value=min(b.inputs['Emission Strength'].default_value,.6)
a=sys.argv[sys.argv.index('--')+1:];part,of=int(a[0]),int(a[1]);only=a[2].split(',') if len(a)>2 else None
for e in [e for e in c if (R/f"web/public/items/soft/{e['id']}.glb").exists() and (e['id'] in only if only else not (O/(e['id']+'.webp')).exists())][part::of]:
    try:
        bpy.ops.wm.read_factory_settings(use_empty=True);s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.samples=20;s.cycles.use_denoising=True;s.render.film_transparent=True;s.view_settings.view_transform='Standard'
        bpy.ops.import_scene.gltf(filepath=str(plain(R/f"web/public/items/soft/{e['id']}.glb")))
        for m in bpy.data.materials:
            if m.use_nodes:sweet(m)
        o=[o for o in bpy.data.objects if o.type=='MESH'][0];w,h,d=e['size'];picture(s,o,(w,h,d),e['mount'],O/(e['id']+'.webp'));print('##',e['id'],flush=True)
    except Exception as x:print('## FAIL',e['id'],repr(x)[:200],flush=True)
