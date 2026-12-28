"""Image conversion happens here so the Windows job only needs Blender."""
import base64
import io
import json
import math
import struct
import time
from datetime import datetime, timezone

from PIL import Image
from .glb import append, pack, unpack
from ..credits import xmp


def textures(path, output, limit=1024, rights=None):
    doc, src = unpack(path.read_bytes())
    images = doc.get('images', [])
    image_views = {im['bufferView'] for im in images}
    dst, seen = bytearray(), {}
    for i, v in enumerate(doc['bufferViews']):
        start = v.get('byteOffset', 0)
        data = src[start:start + v['byteLength']]
        if i in image_views:
            if data not in seen:
                with Image.open(io.BytesIO(data)) as im:
                    im.thumbnail((limit, limit), Image.Resampling.LANCZOS)
                    buf = io.BytesIO()
                    im.save(buf, 'WEBP', quality=87 if limit==1024 else 81, method=4)
                    seen[data] = append(dst, buf.getvalue())
            v.update(seen[data])
        else:
            v.update(append(dst, data))
    for im in images:
        im['mimeType'] = 'image/webp'
    if images:
        for key in ('extensionsUsed', 'extensionsRequired'):
            if 'EXT_texture_webp' not in doc.setdefault(key, []):
                doc[key].append('EXT_texture_webp')
        for tex in doc['textures']:
            if 'source' in tex:
                tex.setdefault('extensions', {})['EXT_texture_webp'] = {'source': tex.pop('source')}
    for mesh in doc['meshes']:
        for prim in mesh['primitives']:
            if not {'TEXCOORD_0', 'TEXCOORD_1'} <= prim['attributes'].keys():
                raise ValueError('Missing light UVs')
            if 'KHR_draco_mesh_compression' not in prim.get('extensions', {}):
                raise ValueError('Blender did not export Draco')
    if rights:
        doc['asset']['extras'] = rights
    output.write_bytes(pack(doc, dst))


def publish(raw, out, job, elapsed, rights=None):
    metadata = {'xmp': xmp(rights)} if rights else {}
    meta = json.loads((raw / 'light.json').read_bytes())
    started = time.perf_counter()
    phases = {**job.get('phases',{}), **meta.get('phases',{})}
    result = dict(id=job['id'], plan_hash=job['plan_hash'], quality=job['quality'],
                  target=job['target'], made=datetime.now(timezone.utc).isoformat(),
                  phases=phases, rooms=meta.get('rooms',{}))
    if rights:
        result['attribution'] = 'credits.txt'
    photo = job.get('kind')=='render'
    base = 'photo' if photo else 'preview'
    with Image.open(raw / (base+'.png')) as im:
        im.save(out / (base+'.webp'), quality=93, method=4, **metadata)
        im.thumbnail((320,200),Image.Resampling.LANCZOS)
        im.save(out / 'thumb.webp',quality=81,**metadata)
    if photo:
        result.update(image='public/bakes/'+job['id']+'/photo.webp')
    else:
        files = {'day':'preview.webp'}
        if (raw/'preview-night.png').is_file():
            with Image.open(raw/'preview-night.png') as im:
                im.save(out/'preview-night.webp',quality=93,method=4,**metadata)
            files['night'] = 'preview-night.webp'
        result.update(encode=dict(range=16,power=4),mesh='house.glb',day='day.webp',
                      lamps=meta['lamps'],sun=meta['sun'],previews=files,plan='plan.json')
        if len(meta['lamps'])>8:
            raise ValueError('Too many lamp groups')
        dest = out/'house.glb'
        if job['target']=='fake':
            doc,binary = unpack((raw/'house.glb').read_bytes())
            if rights:
                doc['asset']['extras'] = rights
            dest.write_bytes(pack(doc,binary))
        else:
            for limit in (1024,640,384):
                textures(raw/'house.glb',dest,limit,rights)
                if dest.stat().st_size<=26_000_000:
                    break
        phases['meshPack'] = round(time.perf_counter()-started,3)
        started = time.perf_counter()
        for i in range(-1,len(meta['lamps'])):
            name = 'day' if i<0 else f'lamps{i}'
            if i>=0:
                meta['lamps'][i]['file'] = name+'.webp'
            with Image.open(raw/(name+'.png')) as im:
                # One code step near black carries much less irradiance than one near white.
                lut = [min(255,round(c/s)*s) for c in range(256)
                       for s in [1 if c>=130 else 2 if c>=64 else 3 if c>=28 else 5]]
                rgb = im.convert('RGB').point(lut*3)
                dest = out/(name+'.webp')
                rgb.save(dest,lossless=True,quality=65,method=3)
                if dest.stat().st_size > (2_600_000 if i<0 else 1_450_000):
                    buf = io.BytesIO()
                    rgb.save(buf,'WEBP',quality=96 if i<0 else 94,method=4)
                    if buf.tell()<dest.stat().st_size:
                        dest.write_bytes(buf.getvalue())
        if sum(f.stat().st_size for f in out.iterdir())>39_900_000:
            for f in sorted(out.glob('*.webp'),key=lambda f:-f.stat().st_size):
                if f.stem!='day' and not f.stem.startswith('lamps'):
                    continue
                with Image.open(raw/(f.stem+'.png')) as im:
                    buf = io.BytesIO()
                    im.save(buf,'WEBP',quality=90,method=4)
                    if buf.tell()<f.stat().st_size:
                        f.write_bytes(buf.getvalue())
                if sum(q.stat().st_size for q in out.iterdir())<=39_900_000:
                    break
    phases['webp'] = round(time.perf_counter()-started,3)
    result['seconds'] = elapsed()
    (out/'bake.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
    return result


def fake_bake(scene, raw):
    """A loadable shell with constant light, for exercising the browser without Cycles."""
    if 'photo' in scene:
        photo = scene['photo']
        Image.new('RGB',(photo['width'],photo['height']),(193,200,213)).save(raw/'photo.png')
        (raw/'light.json').write_text('{}')
        return
    doc = dict(asset={'version': '2.0'}, scenes=[{'nodes': []}], scene=0, nodes=[], meshes=[],
               accessors=[], bufferViews=[], materials=[])
    binary = bytearray()

    def attribute(data, n, index=False):
        v = append(binary, data)
        doc['bufferViews'].append(v)
        a = dict(bufferView=len(doc['bufferViews'])-1, componentType=5125 if index else 5126,
                 count=len(data)//(4*n), type='SCALAR' if index else f'VEC{n}')
        if n == 3:
            cols = list(zip(*struct.iter_unpack('<3f', data)))
            a.update(min=list(map(min, cols)), max=list(map(max, cols)))
        doc['accessors'].append(a)
        return len(doc['accessors'])-1

    def mesh(name, material, pos, norm, uv, idx, **transform):
        i = len(doc['nodes'])
        attr = dict(POSITION=attribute(pos, 3), NORMAL=attribute(norm, 3),
                    TEXCOORD_0=attribute(uv, 2), TEXCOORD_1=attribute(uv, 2))
        doc['scenes'][0]['nodes'].append(i)
        doc['nodes'].append(dict(name=name, mesh=i, **transform))
        doc['materials'].append(dict(name=material, doubleSided=True,
                                     pbrMetallicRoughness=dict(metallicFactor=0)))
        doc['meshes'].append(dict(primitives=[dict(attributes=attr, indices=attribute(idx, 1, True),
                                                    material=i)]))
    for part in scene['shell']:
        buffers = [base64.b64decode(part[k]) for k in ('positions','normals','uvs','indices')]
        mesh(part['name'],part.get('finish') or part['kind'],*buffers)
    # Simple bounding boxes keep fake output small while exercising item transforms and switches.
    vertices = [(x,y,z) for x in (-1,1) for y in (-1,1) for z in (-1,1)]
    pos = b''.join(struct.pack('<3f',*p) for p in vertices)
    norm = b''.join(struct.pack('<3f',*(x/math.sqrt(3) for x in p)) for p in vertices)
    uv = struct.pack('<2f',.5,.5)*8
    idx = struct.pack('<36I',0,1,3,0,3,2,4,6,7,4,7,5,0,4,5,0,5,1,2,3,7,2,7,6,
                     0,2,6,0,6,4,1,5,7,1,7,3)
    for item in scene['plan'].get('items',[]):
        asset = scene['items'][item['asset']]
        w,h,d = (v/2 for v in asset['size'])
        x,y,z = item['at']
        a = math.radians(item.get('yaw',0))
        y += -h if asset.get('mount')=='ceiling' else h
        if asset.get('mount')=='wall':
            x,z = x+d*math.sin(a),z+d*math.cos(a)
        mesh(item['id'],item['asset'],pos,norm,uv,idx,translation=[x,y,z],
             scale=[w,h,d],rotation=[0,math.sin(a/2),0,math.cos(a/2)])
    (raw / 'house.glb').write_bytes(pack(doc, binary))
    rooms = {}
    for item in scene['plan'].get('items', []):
        if scene['items'][item['asset']].get('lamp'):
            rooms.setdefault(item['room'], []).append(item['id'])
    groups = list(rooms.values())
    while len(groups) > 8:
        groups[0].extend(groups.pop())
    meta = dict(lamps=[dict(items=g, color=[1,.85,.66]) for g in groups],
                sun=dict(dir=[0,1,0], color=[1,1,1], strength=1))
    for i in range(len(groups)):
        Image.new('RGB', (16,16), (75,67,60)).save(raw / f'lamps{i}.png')
    Image.new('RGB', (16,16), (128,128,128)).save(raw / 'day.png')
    Image.new('RGB', (160,100), (193,200,213)).save(raw / 'preview.png')
    if groups:
        Image.new('RGB',(160,100),(28,44,75)).save(raw/'preview-night.png')
    (raw / 'light.json').write_text(json.dumps(meta))
