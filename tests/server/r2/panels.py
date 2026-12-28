"""Calibrate the cutaway light field with tiny diffuse receivers in world space."""
import math
import bmesh
import bpy
import numpy as np

SKY = (.76,.86,1.)
NIGHT = (.18,.34,.88)
WARM = (1,.945,.865)


def inside(x,z,poly):
    hit = False
    a,b = poly[-1]
    for c,d in poly:
        if (b > z) != (d > z) and x < a + (c-a)*(z-b)/(d-b):
            hit = not hit
        a,b = c,d
    return hit


def panel_material(base, cut=False):
    m = base.copy()
    t = m.node_tree
    out = next(n for n in t.nodes if n.type=='OUTPUT_MATERIAL').inputs['Surface']
    surface = out.links[0].from_socket
    emit = t.nodes.new('ShaderNodeEmission')
    emit.inputs[0].default_value = (*WARM,1)
    emit.inputs[1].default_value = 0
    # Camera rays see the original finish. Only the open section sees the exterior hemisphere.
    ray = t.nodes.new('ShaderNodeLightPath')
    mix = t.nodes.new('ShaderNodeMixShader')
    t.links.new(ray.outputs['Is Camera Ray'],mix.inputs[0])
    if cut:
        color = t.nodes.get('Principled BSDF').inputs['Base Color']
        if color.is_linked:
            mix_color = t.nodes.new('ShaderNodeMixRGB')
            mix_color.blend_type = 'MULTIPLY'
            mix_color.inputs[0].default_value = 1
            t.links.new(color.links[0].from_socket,mix_color.inputs[1])
            t.links.new(mix_color.outputs[0],emit.inputs[0])
        t.links.new(surface,mix.inputs[1])
        t.links.new(emit.outputs[0],mix.inputs[2])
    else:
        add = t.nodes.new('ShaderNodeAddShader')
        t.links.new(surface,add.inputs[0])
        t.links.new(emit.outputs[0],add.inputs[1])
        t.links.new(add.outputs[0],mix.inputs[1])
        t.links.new(surface,mix.inputs[2])
    t.links.new(mix.outputs[0],out)
    return m,emit


def front_bounds(objects):
    return [(np.min(o.bound_box,axis=0),np.max(o.bound_box,axis=0))
            for o,kind,side in objects if kind=='wall' and side and side[1]<-.99]


def split_sills(objects):
    # Give the footprint under a removed front wall its own light island.
    front = front_bounds(objects)
    for o,kind,_ in objects:
        if kind!='floor':
            continue
        lo,hi = np.min(o.bound_box,axis=0),np.max(o.bound_box,axis=0)
        planes = {round(float(y),5) for a,b in front if abs(a[2]-hi[2])<.002
                  and a[0]<hi[0] and b[0]>lo[0] for y in (a[1],b[1]) if lo[1]+.001<y<hi[1]-.001}
        if not planes:
            continue
        bm = bmesh.new()
        bm.from_mesh(o.data)
        for y in sorted(planes):
            result = bmesh.ops.bisect_plane(bm,geom=[*bm.verts,*bm.edges,*bm.faces],
                                            plane_co=(0,y,0),plane_no=(0,1,0),dist=.00001)
            bmesh.ops.split_edges(bm,edges=[e for e in result['geom_cut'] if isinstance(e,bmesh.types.BMEdge)])
        bmesh.ops.triangulate(bm,faces=list(bm.faces))
        bm.to_mesh(o.data)
        bm.free()
        o.data.update()


class Panels:
    def __init__(self, data, objects):
        self.materials = {}
        self.cut = {}
        self.strength = {}
        self.stats = {}
        self.receivers = []
        rooms = {r['id']:r for r in data['plan']['rooms'] if not r.get('open')}
        levels = {level['id']:level['y']+level['height'] for level in data['plan']['levels']}
        split = {part.get('room') for part in data['shell'] if part.get('finish')=='cut'}
        front = front_bounds(objects)
        for part,(o,kind,side) in zip(data['shell'],objects):
            room = part.get('room')
            if room not in rooms or kind not in ('wall','floor','ceiling','trim','slab'):
                continue
            mesh = o.data
            base = mesh.materials[0]
            poly = rooms[room]['poly']
            for face in mesh.polygons:
                n,c = face.normal,face.center
                cap = kind=='wall' and n.z>.99 and (part.get('finish')=='cut' or
                      abs(c.z-levels[rooms[room]['level']]) < .0001)
                edge = (kind in ('wall','trim','slab') and n.y<-.4 and
                        not (side and side[1]<-.99) and
                        any(all(a[k]-.002<=c[k]<=b[k]+.002 for k in range(3)) for a,b in front))
                sill = (kind=='floor' and n.z>.99 and
                        any(abs(c.z-a[2])<.002 and a[0]-.002<=c.x<=b[0]+.002 and
                            a[1]-.002<=c.y<=b[1]+.002 for a,b in front))
                if cap or edge or sill:
                    key = (base,round(max(0.,n.z),3))
                    if key not in self.cut:
                        self.cut[key] = panel_material(base,True)
                    mat = self.cut[key][0]
                else:
                    # Reject the coincident back face of the exterior wall half.
                    offset = -.002 if room in split else .001
                    inward = (side and n.x*side[0]-n.y*side[1]>.99
                              and inside(c.x+n.x*offset,-c.y-n.y*offset,poly))
                    if (kind=='wall' and inward and face.area>.035) or (kind=='floor' and n.z>.99):
                        self.receivers.append((room,face.area,[mesh.vertices[i].co.copy() for i in face.vertices],n.copy()))
                    if kind=='ceiling' and n.z<-.99:
                        gain = .72
                    elif kind=='wall' and inward and side[1]<-.99:
                        gain = 1.55
                    else:
                        continue
                    key = (room,base,gain)
                    if key not in self.materials:
                        self.materials[key] = panel_material(base)
                    mat = self.materials[key][0]
                if mat.name not in mesh.materials:
                    mesh.materials.append(mat)
                face.material_index = mesh.materials.find(mat.name)

    def set(self, scale, sky, color=SKY, unit=False):
        for (room,_,gain),(_,em) in self.materials.items():
            em.inputs[1].default_value = gain*scale*(1 if unit else self.strength.get(room,.8))
        for (base,up),(_,em) in self.cut.items():
            albedo = base.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value
            if em.inputs[0].is_linked:
                em.inputs[0].links[0].from_node.inputs[2].default_value = (*color,1)
            else:
                em.inputs[0].default_value = (*[a*b for a,b in zip(albedo,color)],1)
            em.inputs[1].default_value = sky*(.72+.28*up)

    def solve(self, scene, mode, test):
        if not self.materials or not self.receivers:
            return
        points, weights, owners = [],[],[]
        rng = np.random.default_rng(42)
        for room,area,(a,b,c),n in self.receivers:
            # Sample in proportion to actual surface area, excluding window holes.
            count = min(48,max(1,math.ceil(area*3)))
            u = n.orthogonal().normalized()*.002
            v = n.cross(u)
            for r,s in rng.random((count,2)):
                if r+s>1:
                    r,s = 1-r,1-s
                p = a + (b-a)*r + (c-a)*s + .012*n
                points.extend((p,p+u,p+v))
                owners.append(room)
                weights.append(area/count)
        m = bpy.data.meshes.new('meter')
        m.from_pydata(points,[],[(i,i+1,i+2) for i in range(0,len(points),3)])
        m.update()
        mat = bpy.data.materials.new('meter')
        mat.use_nodes = True
        m.materials.append(mat)
        attr = m.color_attributes.new('reading','FLOAT_COLOR','POINT')
        m.color_attributes.active_color_name = 'reading'
        obj = bpy.data.objects.new('meter',m)
        scene.collection.objects.link(obj)
        obj.visible_shadow = obj.visible_diffuse = False
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        scene.cycles.samples = 6 if test else 16
        scene.cycles.use_denoising = scene.cycles.use_adaptive_sampling = False
        def read(source, indirect=False):
            mode(source)
            bpy.ops.object.bake(type='DIFFUSE',target='VERTEX_COLORS',use_clear=True,
                                pass_filter={'INDIRECT'} if indirect else {'DIRECT','INDIRECT'})
            rgba = np.empty((len(points),4),np.float32)
            m.color_attributes['reading'].data.foreach_get('color',rgba.ravel())
            return rgba[:,:3].reshape(-1,3,3).mean(1) @ [.213,.715,.072]
        indirect = read('meter-sun',True)
        natural = read('meter') + indirect
        response = read('unit')
        owners,weights = np.array(owners),np.array(weights)
        def mean(room,values):
            mask = owners==room
            return float(np.average(np.clip(values[mask],0,3),weights=weights[mask]))
        for room in sorted({key[0] for key in self.materials}):
            if not (owners==room).any():
                continue
            base,gain = mean(room,natural),mean(room,response)
            # Keep a small advantage for rooms with more real daylight.
            target = .40 + min(.11,base*.40)
            power = max(0,min(3.2,(target-base)/max(gain,.08)))
            self.strength[room] = power
            self.stats[room] = dict(natural=round(base,4),unit=round(gain,4),
                                    strength=round(power,4),target=round(target,4))
        # Light also travels between rooms. Measure the combined solution through open doors.
        measured = read('verify') + indirect
        for room,stats in self.stats.items():
            stats['mean'] = round(mean(room,measured),4)
        bpy.data.objects.remove(obj,do_unlink=True)
        print('## calibrated rooms',len(self.stats),flush=True)
