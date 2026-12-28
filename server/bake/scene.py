"""Blender 5.x entry point. Run inside the unpacked job directory."""
import base64
import json
import math
from pathlib import Path
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
from charts import atlas, Boundaries
from panels import Panels, split_sills
from glb import pack, unpack
from lighting import illuminate, linear, preview, bake, configure

OUT = ROOT / 'out'
OUT.mkdir(exist_ok=True)
phases = {}
last = time.perf_counter()


def mark(name):
    global last
    now = time.perf_counter()
    phases[name] = round(now-last,3)
    print('## phase',name,phases[name],flush=True)
    last = now


data = json.loads((ROOT / 'scene.json').read_bytes())
plan = data['plan']
photo = data.get('photo')
if photo:
    plan.setdefault('light',{})['hour'] = photo['hour']
args = sys.argv[sys.argv.index('--')+1:]
device = args[0]
size, samples, still = {'draft':(2048,112,48), 'good':(4096,192,96),
                        'final':(4096,320,192)}[data['quality']]
width = photo['width'] if photo else 1600
if device == 'TEST':
    size, samples, still, width = 320, 8, 5, min(width,480)
    if photo:
        photo['height'] = min(photo['height'],320)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
configure(scene, device)
objects, labels, names, mats, shade = [], {}, {}, {}, set()
cutaway = []


def node(mat, kind):
    return mat.node_tree.nodes.new('ShaderNode'+kind)


def finish(part):
    key = '@glass' if part['kind'] == 'glass' else part.get('finish') or part['kind']
    if key in mats:
        return mats[key]
    f = data['finishes'].get(key, {})
    m = mats[key] = bpy.data.materials.new(key)
    names[m.name] = key
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Roughness'].default_value = f.get('roughness', .72)
    b.inputs['Metallic'].default_value = f.get('metalness', 0)
    b.inputs['Base Color'].default_value = (*linear(f.get('color', '#e5ddd0')), 1.)
    if key == '@glass':
        b.inputs['Alpha'].default_value = .065
        b.inputs['Roughness'].default_value = .03
    link = m.node_tree.links.new
    for k, dest in [('map','Base Color'), ('normal','Normal'), ('rough','Roughness')]:
        if not f.get(k):
            continue
        tex = node(m, 'TexImage')
        tex.image = bpy.data.images.load(str(ROOT / f[k]), check_existing=True)
        if k != 'map':
            tex.image.colorspace_settings.name = 'Non-Color'
        src = tex.outputs[0]
        if k == 'normal':
            nm = node(m, 'NormalMap')
            nm.inputs[0].default_value = .72
            link(src, nm.inputs[1])
            src = nm.outputs[0]
        link(src, b.inputs[dest])
    return m


def register(mesh, label, kind, side=None):
    o = bpy.data.objects.new('piece', mesh)
    scene.collection.objects.link(o)
    labels[o.name] = label
    if not mesh.materials:
        mesh.materials.append(finish({'kind':'default'}))
    while len(mesh.uv_layers) > 1:
        mesh.uv_layers.remove(mesh.uv_layers[-1])
    if not mesh.uv_layers:
        mesh.uv_layers.new(name='UVMap')
    mesh.uv_layers[0].name = 'UVMap'
    objects.append((o,kind,side))
    if kind in ('ceiling','roof') or side and side[1] < -.7 and kind!='rail':
        cutaway.append(o)
    return o


def shell_part(part):
    def array(key, n, dtype='<f4'):
        return np.frombuffer(base64.b64decode(part[key]), dtype=dtype).reshape(-1,n)
    p, normal, uv = array('positions',3), array('normals',3), array('uvs',2)
    triangles = array('indices',3,'<i4')
    mesh = bpy.data.meshes.new('shell')
    def z_up(x):
        return np.stack((x[:,0],-x[:,2],x[:,1]), axis=1)
    mesh.from_pydata(z_up(p).tolist(), [], triangles.tolist())
    mesh.update()
    mesh.normals_split_custom_set_from_vertices(z_up(normal).tolist())
    mesh.materials.append(finish(part))
    register(mesh, part['name'], part['kind'], (part.get('side') or {}).get('normal'))
    mesh.uv_layers[0].data.foreach_set('uv', uv[triangles.ravel()].ravel())


def select(obs):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in obs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]


def template(asset):
    path = ROOT / asset['glb']
    document, binary = unpack(path.read_bytes())
    # Blender cannot read a normalised byte attribute, and traced light makes the creases by itself.
    for mesh in document['meshes']:
        for p in mesh['primitives']:
            for a in (p['attributes'], p.get('extensions',{}).get('KHR_draco_mesh_compression',{}).get('attributes',{})):
                a.pop('_AO',None)
    path = path.with_suffix('.plain.glb')
    path.write_bytes(pack(document,binary))
    original = {m.get('name') for m in document.get('materials', [])}
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(path), import_pack_images=True)
    bpy.context.view_layer.update()
    imported = set(bpy.data.objects) - before
    meshes = [o for o in imported if o.type == 'MESH' and len(o.data.polygons)]
    remaining = list(imported - set(meshes[1:]))
    transforms = [o.matrix_world.copy() for o in meshes]
    for o, transform in zip(meshes, transforms):
        m = o.data.copy()
        m.transform(transform)
        o.parent = None
        o.matrix_world = Matrix.Identity(4)
        o.data = m
        if not m.materials:
            m.materials.append(finish({'kind':'default'}))
        for mat in m.materials:
            if mat:
                name = mat.name
                if name not in original and name.rsplit('.',1)[0] in original:
                    name = name.rsplit('.',1)[0]
                names[mat.name] = name
                if name in asset.get('lamp', {}).get('glow', []):
                    shade.add(mat)
    if not meshes:
        raise ValueError('Empty catalogue mesh')
    if len(meshes) > 1:
        select(meshes)
        bpy.ops.object.join()
    result = meshes[0].data
    for o in remaining:
        bpy.data.objects.remove(o, do_unlink=True)
    return result


def export():
    select([o for o,_,_ in objects])
    path = OUT / 'house.glb'
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True,
        export_yup=True, export_animations=False, export_skins=False, export_morph=False,
        export_texcoords=True, export_normals=True, export_materials='EXPORT',
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
        export_draco_position_quantization=18, export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=18)
    doc, binary = unpack(path.read_bytes())
    for n in doc['nodes']:
        n['name'] = labels.get(n.get('name'), n.get('name'))
    for m in doc.get('materials', []):
        m['name'] = names.get(m.get('name'), m.get('name',''))
        if m['name']=='@glass':
            m.update(alphaMode='BLEND',doubleSided=True,pbrMetallicRoughness={
                'baseColorFactor':[.72,.89,.93,.055],'metallicFactor':0,'roughnessFactor':.045})
    path.write_bytes(pack(doc, binary))


for part in data['shell']:
    shell_part(part)
templates = {key:template(a) for key,a in data['items'].items()}
for it in plan.get('items', []):
    x,y,z = it['at']
    m = templates[it['asset']].copy()
    m.transform(Matrix.Translation((x,-z,y)) @ Matrix.Rotation(math.radians(it.get('yaw',0)),4,'Z'))
    register(m, it['id'], 'item')
bpy.context.view_layer.update()
split_sills(objects)
mark('build')
if not photo:
    rects, pad = atlas(objects, size)
    mark('charts')
    export()
    mark('draco')

# The viewer applies tint to the original material when displaying the GLB.
bulbs = {}
for it,(o,_,_) in zip(plan.get('items', []), objects[len(data['shell']):]):
    spec = data['items'][it['asset']].get('lamp')
    for slot in o.material_slots:
        old = slot.material
        if not old or not old.use_nodes or not (it.get('tint') or old in shade):
            continue
        m = old.copy()
        slot.material = m
        if old in shade:
            shade.add(m)
            bulbs[m] = spec,it['id']
        if not it.get('tint'):
            continue
        b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not b:
            continue
        color = b.inputs['Base Color']
        tint = linear(it['tint'])
        if color.is_linked:
            mix = node(m, 'MixRGB')
            mix.blend_type = 'MULTIPLY'
            mix.inputs[0].default_value = 1
            mix.inputs[2].default_value = (*tint,1)
            m.node_tree.links.new(color.links[0].from_socket, mix.inputs[1])
            m.node_tree.links.new(mix.outputs[0], color)
        else:
            color.default_value = (*[a*b for a,b in zip(tint,color.default_value)],1)

glow = []
for m,(spec,key) in bulbs.items():
    for b in m.node_tree.nodes:
        if b.type == 'BSDF_PRINCIPLED':
            b.inputs['Alpha'].default_value = .18
            b.inputs['Emission Color'].default_value = (*linear(data['lighting']['colours'].get(key,spec['color'])),1)
            glow.append((b.inputs['Emission Strength'],key))
panels = Panels(data,objects)
lights = illuminate(scene,data,panels,glow)
mode,meta = lights
panels.solve(scene,mode,device=='TEST')
meta['rooms'] = panels.stats
mark('meter')
if not photo or photo['view']=='dollhouse':
    for o in cutaway:
        o.visible_camera = False
if photo:
    preview(scene,objects,data,mode,'photo',still,width,OUT/'photo.png')
    mark('photo')
else:
    preview(scene,objects,data,mode,'photo',still,width,OUT/'preview.png')
    mark('preview')
    if meta['lamps']:
        preview(scene,objects,data,mode,'night',still,width,OUT/'preview-night.png')
        mark('night')
    for o in cutaway:
        o.visible_camera = True
    boundaries = Boundaries(objects,panels,size,pad)
    select([o for o,_,_ in objects])
    if len(objects) > 1:
        bpy.ops.object.join()
    house = bpy.context.view_layer.objects.active
    mark('join')
    bake(scene,house,lights,shade,size,samples,rects,pad,OUT,boundaries,mark)
meta['phases'] = phases
(OUT/'light.json').write_text(json.dumps(meta),encoding='utf-8')
print('## finished', flush=True)
