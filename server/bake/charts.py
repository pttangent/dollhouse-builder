"""Metric box projections split at silhouettes, packed into disjoint padded rectangles."""
import ctypes as C
from pathlib import Path
import os
import sys
import numpy as np


def components(tri, direction):
    n = len(tri)
    a, b = tri.reshape(-1), tri[:, [1,2,0]].reshape(-1)
    key = np.minimum(a, b).astype(np.int64) * (int(tri.max())+1) + np.maximum(a, b)
    order = key.argsort()
    same = key[order[:-1]] == key[order[1:]]
    same &= ~np.r_[same[1:],False] & ~np.r_[False,same[:-1]]
    i, j = order[:-1][same], order[1:][same]
    # Non-manifold edges and inconsistent winding are seams.
    good = (a[i] == b[j]) & (direction[i//3] == direction[j//3])
    i, j = i[good]//3, j[good]//3
    parent = np.arange(n)
    while len(i):
        hi, lo = np.maximum(parent[i], parent[j]), np.minimum(parent[i], parent[j])
        np.minimum.at(parent, hi, lo)
        while np.any(parent != parent[parent]):
            parent = parent[parent]
        keep = parent[i] != parent[j]
        i, j = i[keep], j[keep]
    return np.unique(parent, return_inverse=True)[1].reshape(-1)


def project(mesh, kind, inward, contacts):
    p = np.empty((len(mesh.vertices), 3), np.float32)
    mesh.vertices.foreach_get('co', p.ravel())
    tri = np.empty((len(mesh.polygons), 3), np.int32)
    mesh.loops.foreach_get('vertex_index', tri.ravel())
    xyz = p[tri]
    n = np.cross(xyz[:,1]-xyz[:,0], xyz[:,2]-xyz[:,0])
    axis = np.argmax(abs(n), axis=1)
    direction = 2*axis + (n[np.arange(len(axis)),axis] < 0)
    # Separate texture seams need not split an otherwise continuous light chart.
    if kind == 'item':
        weld = np.unique(p, axis=0, return_inverse=True)[1].reshape(-1)
        tri = weld[tri].astype(np.int32)
    face = components(tri, direction)
    uv = np.take_along_axis(xyz, ((axis[:,None,None] + [1,2]) % 3), axis=2)
    size = int(face.max()) + 1
    low = np.full((size,2), np.inf, np.float32)
    high = -low
    np.minimum.at(low, face, uv.min(axis=1))
    np.maximum.at(high, face, uv.max(axis=1))
    span = np.maximum(high-low, 1e-8)
    uv = (uv-low[face,None,:])/span[face,None,:]
    weight = np.full(len(n), {'ground':.2,'slab':.22,'trim':.55,'glass':.08,
                              'item':.82,'rail':.65}.get(kind, 1.), np.float32)
    if kind in ('floor','ceiling','ground'):
        weight[(axis != 2) | ((n[:,2] < 0) != (kind == 'ceiling'))] = .06
    elif kind == 'wall':
        weight[axis == 2] = .1
        if inward:
            weight[n @ [inward[0],-inward[1],0] < 0] = .28
    scale = np.zeros(size, np.float32)
    np.maximum.at(scale, face, weight)
    if size <= 64 and kind in ('floor','ceiling','wall','slab','ground'):
        # The opposite faces of the two wall halves meet on the centre plane.
        for i in range(size):
            points = np.unique(xyz[face == i].reshape(-1,3).round(5), axis=0)
            key = tuple(map(tuple,points))
            normal = int(direction[np.flatnonzero(face == i)[0]])
            other = contacts.get((key,normal ^ 1))
            if other is not None:
                other[0][other[1]] = scale[i] = .035
            else:
                contacts[key,normal] = scale,i
    return face, uv, span, scale


def shelves(spans, size):
    # Rotate tall islands. Fit shelves from the tallest down.
    spans = np.sort(spans, axis=1)[:,::-1]
    order = np.argsort(-spans[:,1])
    pad = 3 if size >= 4096 else 2
    while pad and len(spans)*(2+2*pad)**2 > size*size*.55:
        pad -= 1
    if not pad and size >= 2048:
        raise ValueError('Too many light islands for this resolution')

    def fit(density):
        dims = np.maximum(2, np.ceil(spans*density).astype(np.int32)) + 2*pad
        if dims.max() > size:
            return None
        rects = np.empty((len(spans),4), np.int32)
        x = y = height = 0
        for i, (w,h) in zip(order, dims[order].tolist()):
            if x+w > size:
                x, y, height = 0, y+height, 0
            if y+h > size:
                return None
            rects[i] = x,y,w,h
            x += w
            height = max(height,h)
        return rects

    lo, hi = 0., size / max(1e-5, np.sqrt(np.prod(spans,axis=1).sum()))
    best = fit(0)
    if best is None:
        raise ValueError('Atlas too small for house')
    for _ in range(12):
        mid = (lo+hi)/2
        result = fit(mid)
        if result is None:
            hi = mid
        else:
            lo, best = mid, result
    print('## charts', len(spans), 'texels/m', round(lo,1), 'margin', pad, flush=True)
    return best, pad


def atlas(objects, size):
    contacts = {}
    projects = [project(o.data, kind, inward, contacts) for o,kind,inward in objects]
    rects, pad = shelves(np.concatenate([p[2]*p[3][:,None] for p in projects]), size)
    start = 0
    for (o,_,_), (face, uv, span, _) in zip(objects, projects):
        r = rects[start:start+len(span)]
        flip = (span[:,1] > span[:,0])[face]
        uv[flip] = uv[flip,:,::-1]
        # A sub-texel strip must still contain at least one sample.
        coord = (r[face,None,:2] + pad + .15 + uv*(r[face,None,2:]-2*pad-.3))/size
        layer = o.data.uv_layers.new(name='light', do_init=False)
        layer.data.foreach_set('uv', np.ascontiguousarray(coord, np.float32).ravel())
        o.data.uv_layers.active_index = 0
        o.data.uv_layers[0].active_render = True
        start += len(span)
    return rects, pad


class Denoiser:
    """Blender ships OIDN 2. Use its C API so no compositor or scene render is needed."""
    def __init__(self, executable):
        root = Path(executable).parent
        if sys.platform == 'darwin':
            path = root.parent / 'Resources/lib/libOpenImageDenoise.dylib'
        elif sys.platform == 'win32':
            # Release builds keep their libraries in blender.shared, others next to the program.
            path = next((p for d in (root/'blender.shared', root) for p in d.glob('OpenImageDenoise.dll')), None)
            path = path or next(root.rglob('OpenImageDenoise.dll'), root/'OpenImageDenoise.dll')
            self.folder = os.add_dll_directory(str(path.parent))
        else:
            path = next((root/'lib').glob('libOpenImageDenoise.so*'), 'libOpenImageDenoise.so')
        self.lib = lib = C.CDLL(str(path))
        ptr, word, string, integer = C.c_void_p, C.c_size_t, C.c_char_p, C.c_int
        def bind(name, result, *args):
            fn = getattr(lib, 'oidn'+name)
            fn.restype, fn.argtypes = result, args
            return fn
        self.device = bind('NewDevice', ptr, integer)(1)  # CPU accepts shared host buffers
        bind('CommitDevice', None, ptr)(self.device)
        self.error = bind('GetDeviceError', integer, ptr, C.POINTER(string))
        self.check()
        self.filter = bind('NewFilter', ptr, ptr, string)(self.device, b'RT')
        bind('SetFilterBool', None, ptr,string,C.c_bool)(self.filter, b'hdr', True)
        self.image = bind('SetSharedFilterImage', None, ptr,string,ptr,integer,word,word,word,word,word)
        self.commit = bind('CommitFilter', None, ptr)
        self.execute = bind('ExecuteFilter', None, ptr)
        self.release = bind('ReleaseFilter', None, ptr)
        self.close_device = bind('ReleaseDevice', None, ptr)

    def check(self):
        message = C.c_char_p()
        if self.error(self.device, C.byref(message)):
            raise RuntimeError('OIDN: ' + str(message.value))

    def __call__(self, pixels):
        a = np.ascontiguousarray(pixels, dtype=np.float32)
        h,w = a.shape[:2]
        for key in (b'color', b'output'):
            self.image(self.filter, key, a.ctypes.data, 3, w,h,0,0,0)
        self.commit(self.filter)
        self.execute(self.filter)
        self.check()
        pixels[:] = a

    def close(self):
        self.release(self.filter)
        self.close_device(self.device)


class Cleanup:
    def __init__(self, sky, rects, pad, denoise):
        sky, rects = np.asarray(sky), np.asarray(rects)
        size = len(sky)
        self.rects, self.denoise = rects, denoise
        ids = np.zeros((size,size), np.int32)
        for i,(x,y,w,h) in enumerate(rects.tolist()):
            ids[y:y+h,x:x+w] = i+1
        # Only the sky classifies buried texels. A lamp may legitimately be black.
        inside = (sky[:,:,3] > .5) & (ids > 0)
        valid = inside & (sky[:,:,:3].max(axis=2) > 1e-7)
        self.buried = self.propagate(ids, valid, inside, 4, average=True)
        self.gutter = self.propagate(ids, inside, ids > 0, pad+2)

    @staticmethod
    def propagate(ids, live, region, steps, average=False):
        width = len(ids)
        ids = ids.ravel()
        todo = np.flatnonzero(region & ~live).astype(np.int32)
        live = live.ravel().copy()
        layers = []
        for _ in range(steps):
            if not len(todo):
                break
            if average:
                neighbours = []
                for d in (1,-1,width,-width):
                    ix = np.clip(todo+d,0,len(ids)-1)
                    neighbours.append(np.where(live[ix] & (ids[ix]==ids[todo]),ix,-1))
                sources = np.stack(neighbours, axis=1)
                ok = (sources >= 0).any(axis=1)
                if not ok.any():
                    break
                layers.append((todo[ok],sources[ok]))
                live[todo[ok]] = True
                todo = todo[~ok]
                continue
            moved, sources = [], []
            for d in (1,-1,width,-width):
                n = np.clip(todo+d, 0, len(ids)-1)
                ok = live[n] & (ids[n] == ids[todo])
                moved.append(todo[ok])
                sources.append(n[ok])
                todo = todo[~ok]
            dest = np.concatenate(moved)
            if not len(dest):
                break
            live[dest] = True
            layers.append((dest.astype(np.int32), np.concatenate(sources).astype(np.int32)))
        return layers

    def clean(self, pixels, boundaries=None):
        rgb = np.ascontiguousarray(np.asarray(pixels)[:,:,:3], dtype=np.float32)
        flat = rgb.reshape(-1,3)
        for dst,src in self.buried:
            mask = (src >= 0)[:,:,None]
            flat[dst] = (flat[src]*mask).sum(axis=1)/mask.sum(axis=1)
        for dst,src in self.gutter:
            flat[dst] = flat[src]
        for x,y,w,h in self.rects.tolist():
            if w*h < 100 or self.denoise is None:
                continue
            tile = rgb[y:y+h,x:x+w]
            if not tile.any():
                continue
            # A symmetric separable filter redistributes outliers without clipping their energy.
            for axis in (0,1):
                rows = tile.swapaxes(0,axis)
                delta = .25*(rows[1:]-rows[:-1])
                rows[:-1] += delta
                rows[1:] -= delta
            if w*h >= 1500 and h >= 12:
                energy = tile.sum(dtype=np.float64)
                extended = np.pad(tile,((8,8),(8,8),(0,0)),mode='reflect')
                self.denoise(extended)
                tile[:] = np.maximum(0,extended[8:-8,8:-8])
                tile *= np.clip(energy/max(1e-9,tile.sum(dtype=np.float64)),.85,1.15)
        if boundaries:
            boundaries.stitch(rgb)
        for dst,src in self.gutter:
            flat[dst] = flat[src]
        return rgb


def encode(linear):
    return np.rint(np.clip(np.nan_to_num(linear)/16,0,1)**.25 * 255).astype(np.uint8)


class Boundaries:
    """Match chart edges by plane and interval, including T junctions around openings."""
    def __init__(self, objects, panels, size, pad):
        from collections import defaultdict
        cuts = {mat:up for (_,up),(mat,_) in panels.cut.items()}
        self.sky, self.pairs = [], []
        edges = defaultdict(list)
        for o,kind,_ in objects:
            if kind not in ('wall','floor','trim','slab'):
                continue
            m = o.data
            uv = m.uv_layers['light'].data
            for p in m.polygons:
                n = p.normal
                axis = max(range(3),key=lambda k:abs(n[k]))
                surface = m.materials[p.material_index]
                if surface not in cuts and (kind not in ('wall','floor') or abs(n[axis]) < .999):
                    continue
                pos = np.array([m.vertices[i].co for i in p.vertices])
                points = np.array([uv[i].uv for i in p.loop_indices])*size
                if surface in cuts:
                    self.sky.append((points,cuts[surface]))
                    continue
                if p.area < .008:
                    continue
                for j in range(3):
                    delta = abs(pos[j]-pos[j-1])
                    if (delta>.0001).sum()!=1 or delta.max()<.03:
                        continue
                    dim = int(delta.argmax())
                    fixed = 3-axis-dim
                    if fixed==axis or fixed==dim or not 0<=fixed<3:
                        continue
                    key = (axis,round(n[axis]),round(pos[j,axis],4),dim,round(pos[j,fixed],4))
                    i,k = sorted((j,j-1),key=lambda q:pos[q,dim])
                    direction = np.sign(pos[j-2,fixed]-pos[j,fixed])
                    along = int(np.argmax(abs(points[i]-points[k])))
                    step = np.zeros(2)
                    step[1-along] = np.sign(points[j-2,1-along]-points[i,1-along])
                    edges[key].append((pos[i,dim],pos[k,dim],direction,points[i],points[k],step))
        for runs in edges.values():
            for a in runs:
                if a[2]<0:
                    continue
                for b in runs:
                    lo,hi = max(a[0],b[0]),min(a[1],b[1])
                    if b[2]>=0 or hi-lo<.002:
                        continue
                    density = max(np.linalg.norm(e[4]-e[3])/(e[1]-e[0]) for e in (a,b))
                    count = max(1,int(np.ceil((hi-lo)*density)))
                    t = lo+(np.arange(count)+.5)*(hi-lo)/count
                    def line(e):
                        xy = e[3]+((t-e[0])/(e[1]-e[0]))[:,None]*(e[4]-e[3])
                        return (xy+.4*e[5]).astype(int)
                    self.pairs.append((line(a),line(b)))

    def exterior(self, sky, radiance):
        for points,up in self.sky:
            lo = points.min(0).astype(int)
            hi = points.max(0).astype(int)+1
            x,y = lo
            xx,yy = hi
            # Each cap is its own convex island. Gutter propagation uses the coverage mask.
            sky[y:yy,x:xx,:3] = radiance*(.72+.28*up)

    def stitch(self, rgb):
        for a,b in self.pairs:
            x,y = a.T
            u,v = b.T
            common = .5*(rgb[y,x]+rgb[v,u])
            rgb[y,x] = rgb[v,u] = common
