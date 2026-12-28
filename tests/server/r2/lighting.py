"""One chart for the sky and bounced sunlight, one for each room's switches."""
import time
import math
import struct
import zlib

import bpy
from mathutils import Vector
import numpy as np

from charts import Cleanup, Denoiser, encode
from panels import SKY, NIGHT, inside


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


def solar(light):
    t = (light.get('hour',15.5)-12)*math.pi/12
    elev = math.cos(t)
    a = math.radians(light.get('turn',0))
    x,z = -math.sin(t), .47
    v = Vector((x*math.cos(a)+z*math.sin(a), max(.016,elev*.91), z*math.cos(a)-x*math.sin(a)))
    warmth = min(1,max(0,elev*1.18))
    day = min(1,max(0,(elev+.19)/.51))
    return dict(dir=list(v.normalized()), color=[1,.33+.55*warmth,.12+.57*warmth],
                strength=17.0*math.sqrt(max(0,elev))), day*day*(3-2*day)


def illuminate(scene, plan, assets, panels, glow):
    def lamp(kind, color, energy):
        light = bpy.data.lights.new('source',kind)
        light.color, light.energy = color, energy
        o = bpy.data.objects.new('source',light)
        scene.collection.objects.link(o)
        return o

    sun, day = solar(plan.get('light',{}))
    world = scene.world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (.76,.86,1,1)
    bg.inputs[1].default_value = .02 + 1.62 * day
    beam = lamp('SUN', sun['color'], sun['strength'])
    beam.data.angle = .012

    rooms = {}
    for it in plan.get('items',[]):
        spec = assets[it['asset']].get('lamp')
        if spec:
            rooms.setdefault(it['room'],[]).append((it,spec))
    groups = list(rooms.values())
    while len(groups) > 8:
        groups.sort(key=len)
        groups[1].extend(groups.pop(0))
    meta, sources = [], []
    for i, group in enumerate(groups):
        ids, colors = [], []
        for it,spec in group:
            ids.append(it['id'])
            colors.append(linear(spec['color']))
            a = math.radians(it.get('yaw',0))
            x,y,z = it['at']
            for u,v,w in spec['at']:
                o = lamp('POINT', colors[-1], spec['lumens']/(18*len(spec['at'])))
                o.location = (x+u*math.cos(a)+w*math.sin(a), -z-w*math.cos(a)+u*math.sin(a), y+v)
                o.data.shadow_soft_size = .075
                sources.append((o,i,it.get('on_state',True)))
        meta.append(dict(items=ids,color=np.mean(colors,axis=0).tolist()))
    def mode(source):
        day_view = source in ('day','meter','meter-sun','verify')
        setting = solar({'hour':15.5})[0] if day_view and day < .2 else sun
        factor = 1. if day_view else day
        night = source=='night' or source in ('photo','sky') and factor < .15
        color = NIGHT if night else SKY
        sky = (.065 if night else 1.38*factor) if source in ('day','meter','verify','sky','night','photo') else 0
        bg.inputs[0].default_value = (*color,1)
        bg.inputs[1].default_value = sky
        panels.set((.055 if night else factor) if source in ('day','night','sky','photo','verify') else int(source=='unit'),
                   sky,color,source=='unit')
        x,y,z = setting['dir']
        beam.rotation_euler = Vector((x,-z,y)).to_track_quat('Z','Y').to_euler()
        beam.data.color, beam.data.energy = setting['color'], setting['strength']
        beam.hide_render = night or source not in ('day','photo','meter-sun','bounce')
        for o,i,on in sources:
            o.hide_render = not (source=='night' or source in ('day','photo') and on or i==source)
        for socket,power,on in glow:
            socket.default_value = power if source=='night' or source in ('day','photo') and on else 0
        return np.array(color)*sky
    return mode,dict(sun=sun,lamps=meta)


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
    scene.view_settings.exposure = .55 if source=='night' else .25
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
