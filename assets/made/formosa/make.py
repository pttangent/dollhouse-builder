"""Garden plants from Formosa Sports, brought here by extract.py: plain meshes in plants/, barks in bark/."""
import bpy,numpy as np
from pathlib import Path
H=Path(__file__).resolve().parent
NAMES=dict(leaf='leaves',petal='petals',bark='nuts')
GREEN=np.array([.46,.66,.24])      # what the picture shows without the page: a plain leaf green
def cards(d):
    """hand-painted sprays: one square each, here turned to the camera of the thumbnail; web/view/painted.js turns them to the eye. _TINT: the colour of the sheet"""
    M,S,N,C,q=(d['card_'+x] for x in'MSNCQ');Q=lambda v:v[...,[0,2,1]]*[1,-1,1];n=len(M);M=Q(M.astype(float));z=np.array([np.sin(.55)*np.cos(.36),-np.cos(.55)*np.cos(.36),np.sin(.36)]);x=np.cross([0,0,1],z);x/=np.linalg.norm(x);y=np.cross(z,x);r=np.random.default_rng(1).uniform(0,6.283,n)*((q[:,0]<2)&(q[:,1]<2));k=np.array([(-1,-1),(1,-1),(1,1),(-1,1)])
    P=(M[:,None]+S[:,None,None]*((np.cos(r)[:,None]*k[:,0]-np.sin(r)[:,None]*k[:,1])[...,None]*x+(np.sin(r)[:,None]*k[:,0]+np.cos(r)[:,None]*k[:,1])[...,None]*y)).reshape(-1,3);U=np.stack([(q[:,None,0]+.5+k[:,0]*.494)/4,1-(q[:,None,1]+.5-k[:,1]*.494)/3],-1).reshape(-1,2)
    me=bpy.data.meshes.new('sprays');me.from_pydata(P.tolist(),[],np.arange(4*n).reshape(-1,4).tolist());me.update();uv=me.uv_layers.new(name='UVMap');uv.data.foreach_set('uv',U.astype('f').ravel());me.shade_smooth();v=Q(N.reshape(-1,3)/127.);v/=np.linalg.norm(v,axis=1,keepdims=True).clip(1e-6);me.normals_split_custom_set_from_vertices(v.tolist())
    a=me.attributes.new('_TINT','FLOAT_VECTOR','POINT');a.data.foreach_set('vector',np.repeat(C/GREEN,4,0).astype('f').ravel())
    im=bpy.data.images.load(str(H/'bark/leaf.webp'));w=np.empty(im.size[0]*im.size[1]*4,'f');im.pixels.foreach_get(w);w=w.reshape(-1,4);w[:,:3]=np.clip(w[:,:3]*2*GREEN,0,1);w[:,3]=np.clip((w[:,3]-.5)*4+.5,0,1);j=bpy.data.images.new('painted leaves',*im.size,alpha=True);j.alpha_mode='CHANNEL_PACKED';j.pixels.foreach_set(w.ravel());j.pack()
    m=bpy.data.materials.new('painted leaves');m.use_nodes=True;b=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED');b.inputs['Roughness'].default_value=.9;t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=j;m.node_tree.links.new(t.outputs['Color'],b.inputs['Base Color']);m.node_tree.links.new(t.outputs['Alpha'],b.inputs['Alpha']);me.materials.append(m);o=bpy.data.objects.new('sprays',me);bpy.context.scene.collection.objects.link(o)
# The same painted trees, young: for a courtyard or a small garden
YOUNG=dict(court_tree=('chinaberry',.62),young_camphor=('camphor',.5),young_longan=('longan',.68))
def build(name):
    of,k=YOUNG.get(name,(name,1));z=np.load(H/f'plants/{of}.npz');d={x:z[x] for x in z.files};Q=lambda v:v[:,[0,2,1]]*[1,-1,1]
    for x in d:
        if x in('card_M','card_S') or x.endswith('_P'):d[x]=d[x]*k
    if 'card_M' in d:cards(d)
    for t in sorted({k[:-2] for k in d}-{'card'}):
        P,N,U,F,T=(d[f'{t}_{x}'] for x in'PNUFT');me=bpy.data.meshes.new(t);me.from_pydata(Q(P.astype(float)).tolist(),[],F.tolist());me.update()
        i=np.empty(len(me.loops),int);me.loops.foreach_get('vertex_index',i);uv=me.uv_layers.new(name='UVMap');uv.data.foreach_set('uv',np.stack([U[i,0],1-U[i,1]],1).astype('f').ravel())
        n=Q(N/127.);n/=np.linalg.norm(n,axis=1,keepdims=True).clip(1e-6);me.shade_smooth();me.normals_split_custom_set_from_vertices(n.tolist())
        m=bpy.data.materials.new(NAMES.get(t) or 'bark '+t[5:]);m.use_nodes=True;b=next(x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED');b.inputs['Roughness'].default_value=.62 if t=='leaf' else .85;x=m.node_tree.nodes.new('ShaderNodeTexImage')
        if t.startswith('wood_'):x.image=bpy.data.images.load(str(H/f'bark/{t[5:]}.webp'))
        else:
            im=bpy.data.images.new(f'{name} {t}',64,64);im.pixels.foreach_set(np.dstack([T[::-1]/255.,np.ones((64,64))]).astype('f').ravel());im.pack();x.image=im
        m.node_tree.links.new(x.outputs['Color'],b.inputs['Base Color']);me.materials.append(m);o=bpy.data.objects.new(t,me);bpy.context.scene.collection.objects.link(o)
def __getattr__(name):return lambda:build(name)
