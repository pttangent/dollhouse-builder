"""One chart for the sky and bounced sunlight, one for each room's switches."""
import time
import math
import struct
import zlib

import bpy
from mathutils import Vector
import numpy as np

from charts import Cleanup, Denoiser, encode
from panels import inside


def linear(color):
    def channel(x):
        return x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4
    return tuple(channel(int(color[i:i+2],16)/255) for i in (1,3,5))


def configure(scene, device):
    scene.render.engine = 'CYCLES'
    cycles = scene.cycles
    cycles.device = 'CPU'
    if device != 'TEST':
        pref = bpy.context.preferences.addons['cycles'].preferences
        try:
            backend = 'OPTIX' if device == 'OPTIX' else 'METAL'
            pref.compute_device_type = backend
            pref.get_devices()
            for d in pref.devices:
                d.use = d.type == backend
            if any(d.use for d in pref.devices):
                cycles.device = 'GPU'
        except (TypeError, RuntimeError):
            pass
        if device == 'OPTIX' and cycles.device != 'GPU':
            raise RuntimeError('OPTIX device unavailable')
    cycles.max_bounces = 9
    cycles.diffuse_bounces = 7
    cycles.transparent_max_bounces = 24
    cycles.caustics_reflective = cycles.caustics_refractive = False
    cycles.sample_clamp_indirect = 12
    print('## cycles', cycles.device, flush=True)


def illuminate(scene, data, panels, glow):
    def lamp(kind, color, energy):
        light = bpy.data.lights.new('source',kind)
        light.color, light.energy = color, energy
        o = bpy.data.objects.new('source',light)
        scene.collection.objects.link(o)
        return o

    settings = data['lighting']
    sun = settings['current']['sun']
    world = scene.world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    beam = lamp('SUN',sun['color'],sun['strength'])
    beam.data.angle = .012
    sources, rooms = [], {}
    dims = {it['id']:it.get('dim',1) for it in data['plan'].get('items',[])}
    for it in data['plan'].get('items',[]):
        spec = data['items'][it['asset']].get('lamp')
        if not spec:
            continue
        key = it['id']
        rooms.setdefault(it['room'],[]).append(key)
        color = linear(settings['colours'].get(key,spec['color']))
        a = math.radians(it.get('yaw',0))
        x,y,z = it['at']
        for u,v,w in spec['at']:
            o = lamp('POINT',color,spec['lumens']/(18*len(spec['at'])))
            o.location = (x+u*math.cos(a)+w*math.sin(a), -z-w*math.cos(a)+u*math.sin(a), y+v)
            o.data.shadow_soft_size = .075
            sources.append((o,key,o.data.energy))

    # A number is the lamps of one room alone. 'sky' is all but the sun's beam, 'bounce' the beam alone.
    def mode(source):
        group = list(rooms.values())[source] if isinstance(source,int) else None
        state = settings['night' if source=='night' else 'current']
        solar = state['sun']
        sky = solar['sky']
        day = (sky['strength']-.038)/1.19
        setting = solar['moon'] if solar['moon']['strength'] else solar
        color = tuple(.65*h+.35*z for h,z in zip(sky['horizon'],sky['zenith']))
        radiance = sky['strength'] if source in ('meter','verify','sky','night','photo') else 0
        scale = .04+.96*day if source in ('verify','sky','night','photo') else 0
        bg.inputs[0].default_value = (*color,1)
        bg.inputs[1].default_value = radiance
        panels.set(1 if source=='unit' else scale,radiance,color,source=='unit')
        x,y,z = setting['dir']
        beam.rotation_euler = Vector((x,-z,y)).to_track_quat('Z','Y').to_euler()
        beam.data.color, beam.data.energy = setting['colour'], setting['strength']
        beam.hide_render = source not in ('photo','night','bounce','meter-sun')
        levels = {k:dims.get(k,1) for k in group} if group else state['levels'] if source in ('night','photo') else {}
        for o,key,power in sources:
            o.data.energy = power*levels.get(key,0)
            o.hide_render = not o.data.energy
        for socket,key in glow:
            socket.default_value = 2.6*levels.get(key,0)
        return np.array(color)*radiance

    return mode,dict(sun=sun,lamps=[dict(items=ids) for ids in rooms.values()][:8])


def room_camera(plan, assets, room):
    r = next(r for r in plan['rooms'] if r['id']==room)
    poly = r['poly']
    level = next(l for l in plan['levels'] if l['id']==r['level'])
    eye_y = level['y'] + min(1.5,level['height']*.8)
    x,z = zip(*poly)
    grid = [(u,v) for u in np.linspace(min(x),max(x),17)[1:-1]
            for v in np.linspace(min(z),max(z),17)[1:-1] if inside(u,v,poly)]
    if not grid:
        raise ValueError('No camera position inside room')
    obstacles = []
    for item in plan.get('items',[]):
        if item['room']!=room:
            continue
        a = assets[item['asset']]
        w,h,d = a['size']
        u,y,v = item['at']
        bottom = y-h if a['mount']=='ceiling' else y
        if bottom<=eye_y<=bottom+h:
            obstacles.append((u,v,min(w,d)*.55+.18))
    # Prefer a clear diagonal across the largest visible part of a concave room.
    points = np.array(grid)
    best = None
    for u,v in grid:
        visible = np.ones(len(grid),bool)
        for f in (.25,.5,.75):
            q = points*f + np.array([u,v])*(1-f)
            crossing = np.zeros(len(grid),bool)
            for (ax,az),(bx,bz) in zip(poly,poly[1:]+poly[:1]):
                if ax==bx:
                    crossing ^= ((az>q[:,1])!=(bz>q[:,1])) & (q[:,0]<ax)
            visible &= crossing
        target = points[visible].mean(axis=0)
        distance = math.hypot(u-target[0],v-target[1])
        penalty = sum(10*max(0,radius-math.hypot(u-x,v-z)) for x,z,radius in obstacles)
        score = distance*visible.mean()**2 - penalty + .035*v
        if best is None or score>best[0]:
            best = score,dict(eye=[u,eye_y,v],at=[target[0],level['y']+1.,target[1]],fov=67)
    return best[1]


def lamp_rooms(data):
    return [[it['id']] for it in data['plan'].get('items',[]) if data['items'][it['asset']].get('lamp')]


def preview(scene, objects, data, mode, source, samples, width, out):
    photo = data.get('photo',{})
    view = photo.get('view','dollhouse')
    mode(source)
    height = photo.get('height',width*5//8)
    camera = scene.camera
    if not camera:
        camera = bpy.data.objects.new('still',bpy.data.cameras.new('still'))
        scene.collection.objects.link(camera)
        scene.camera = camera
    if view=='dollhouse':
        points = [Vector(p) for o,kind,_ in objects if kind not in ('ground','roof') for p in o.bound_box]
        points = points or [Vector(p) for o,_,_ in objects for p in o.bound_box]
        center = Vector((np.min(points,axis=0)+np.max(points,axis=0))*.5)
        direction = Vector((.16,-1,.48)).normalized()
        q = (-direction).to_track_quat('-Z','Y')
        camera.rotation_euler = q.to_euler()
        local = np.array([q.inverted() @ (p-center) for p in points])
        camera.data.type = 'ORTHO'
        camera.data.ortho_scale = 1.12*max(float(np.ptp(local[:,0])), float(np.ptp(local[:,1]))*width/height, .1)
        camera.data.sensor_fit = 'HORIZONTAL'
        camera.location = center + direction*(10+camera.data.ortho_scale+float(np.max(local[:,2])))
    else:
        if isinstance(view,str):
            view = room_camera(data['plan'],data['items'],view)
        def xyz(v):
            return Vector((v[0],-v[2],v[1]))
        camera.location = xyz(view['eye'])
        camera.rotation_euler = (xyz(view['at'])-camera.location).to_track_quat('-Z','Y').to_euler()
        camera.data.type = 'PERSP'
        camera.data.sensor_fit = 'VERTICAL'
        camera.data.lens = camera.data.sensor_height/(2*math.tan(math.radians(view['fov'])/2))
    camera.data.clip_start = .015
    camera.data.clip_end = 10000
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.use_adaptive_sampling = True
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    state = data['lighting']['night' if source=='night' else 'current']
    dark = 1-max(0,min(1,(state['sun']['sky']['strength']-.038)/1.19))
    # With no lamp on, a night has only the sky. An eye that waits sees more of it.
    scene.view_settings.exposure = .25 + dark*(.3 if any(state['levels'].get(k) for r in lamp_rooms(data) for k in r) else 2.3)
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(out)
    bpy.ops.render.render(write_still=True)


def chart_png(path, pixels):
    # No display transform or alpha premultiplication on irradiance.
    def chunk(tag, payload):
        return struct.pack('>I',len(payload))+tag+payload+struct.pack('>I',zlib.crc32(tag+payload))
    h,w,_ = pixels.shape
    rows = b''.join(b'\0'+row.tobytes() for row in encode(pixels)[::-1])
    path.write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR',struct.pack('>2I5B',w,h,8,2,0,0,0))
                     + chunk(b'IDAT',zlib.compress(rows,3)) + chunk(b'IEND',b''))


def bake(scene, house, lights, shade, size, samples, rects, pad, out, boundaries, mark):
    mode, meta = lights
    count = len(meta["lamps"])
    cycles = scene.cycles
    cycles.use_denoising = cycles.use_adaptive_sampling = False
    image = bpy.data.images.new('irradiance',size,size,float_buffer=True,alpha=True)
    image.colorspace_settings.name = 'Non-Color'
    for m in set(house.data.materials):
        if not m:
            continue
        m.use_nodes = True
        tree = m.node_tree
        for b in list(tree.nodes):
            if b.type == 'TEX_IMAGE' and not b.inputs['Vector'].is_linked:
                # Cycles changes the active UV while baking the second channel.
                uv = tree.nodes.new('ShaderNodeUVMap')
                uv.uv_map = 'UVMap'
                tree.links.new(uv.outputs[0],b.inputs['Vector'])
            if b.type != 'BSDF_PRINCIPLED':
                continue
            for key in ('Metallic','Emission Strength','Normal','Coat Weight','Transmission Weight'):
                socket = b.inputs[key]
                for link in list(socket.links):
                    tree.links.remove(link)
                if key != 'Normal':
                    socket.default_value = 0
            if m in shade:
                b.inputs['Alpha'].default_value = .12
            # Preserve imported alpha masks, including double-sided leaves.
            if b.inputs['Alpha'].is_linked:
                m.use_backface_culling = False
        tex = tree.nodes.new('ShaderNodeTexImage')
        tex.image = image
        tree.nodes.active = tex
        tex.select = True
    house.data.uv_layers.active_index = 1
    house.data.uv_layers[0].active_render = True
    denoise = Denoiser(bpy.app.binary_path)

    def shot(name, group, spp, indirect=False):
        print('## bake', name, spp, flush=True)
        mode(name if group==-1 else group)
        cycles.samples = spp
        bpy.ops.object.bake(type='DIFFUSE', target='IMAGE_TEXTURES', uv_layer='light',
                            pass_filter={'INDIRECT'} if indirect else {'DIRECT','INDIRECT'},
                            margin=0, use_clear=True)
        rgba = np.empty((size,size,4),np.float32)
        image.pixels.foreach_get(rgba.ravel())
        print('## coverage', round(float(rgba[:,:,3].mean()),4),
              'mean', round(float(rgba[:,:,:3].mean()),5), flush=True)
        return np.nan_to_num(rgba, copy=False)

    radiance = mode('sky')
    day = shot('sky',-1,samples)
    boundaries.exterior(day,radiance)
    mark('sky')
    cleanup = Cleanup(day, rects, pad, denoise)
    day[:,:,:3] += shot('bounce',-1,samples,True)[:,:,:3]
    mark('sunBounce')
    chart_png(out/'day.png',cleanup.clean(day,boundaries))
    mark('dayDenoise')
    del day
    for i in range(count):
        name = f'lamps{i}'
        lamp = shot(name,i,max(3,samples//3))
        mark(name)
        chart_png(out/(name+'.png'),cleanup.clean(lamp,boundaries))
        del lamp
        mark(name+'Denoise')
    denoise.close()
