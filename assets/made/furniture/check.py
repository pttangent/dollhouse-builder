"""python3 -B check.py [--built] [function names]. No Blender or scene setup."""
import argparse
import json
from pathlib import Path
import struct

import numpy as np
import make

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
GRID = {
    'base_60': (.6,.9,.6), 'drawers_60': (.6,.9,.6), 'sink_80': (.8,None,.6),
    'corner_base': (.9,.9,.9), 'dishwasher_60': (.6,.9,.6), 'hob_60': (.6,.9,.6),
    'tall_larder': (.6,2.1,.6), 'wall_60': (.6,.65,None), 'wall_80': (.8,.65,None),
    'kitchen_island': (1.6,.9,.9), 'pullout_30': (.3,.9,.6),
    'corner_shower': (.9,None,.9), 'linen_curtains': (1.6,None,None),
    'tv_unit': (1.8,None,None)
}

def inspect(row):
    name = row['make']
    parts = getattr(make,name)()
    bounds = []
    triangles = 0
    for v,f,uv,m in parts:
        assert np.isfinite(v).all() and np.isfinite(uv).all(), (name,m)
        assert len(uv) == sum(map(len,f)) and m in make.PALETTE, (name,m)
        triangles += len(uv)-2*len(f)
        bounds.append([v.min(axis=0),v.max(axis=0)])
    lo,hi = np.array(bounds).transpose(1,0,2)
    # Conservative test. Boxes can intersect even when their contents do not.
    near = (lo[:,None] <= hi[None,:]+.00015).all(axis=2)
    edges = near & near.T
    if row['mount']=='wall':
        seen = hi[:,1] >= hi[:,1].max()-.00015
        assert 'y' in row, name
    else:
        assert abs(lo[:,2].min()) < .001, (name,lo[:,2].min())
        seen = lo[:,2] < .00015
    while True:
        more = edges[seen].any(axis=0)
        if (seen==more).all():
            break
        seen = more
    assert seen.all(), (name,'separated parts',np.where(~seen)[0].tolist())
    assert 2000 <= triangles <= 26000, (name,triangles)
    size = (hi.max(0)-lo.min(0))[[0,2,1]]
    for a,b in zip(size,GRID.get(name,())):
        if b is not None:
            assert abs(a-b) < .00051, (name,size)
    if name in ('wall_60','wall_80'):
        assert row['y']==1.45
    return size,triangles

def exported(row,size,triangles):
    name = row['id']
    meta = json.loads((ROOT/'.work/meta'/f'{name}.json').read_text())
    thumb = ROOT/'web/public/thumbs'/f'{name}.webp'
    data = (ROOT/'web/public/items'/f'{name}.glb').read_bytes()
    assert thumb.read_bytes()[8:12] == b'WEBP', name
    magic,version,total,n = struct.unpack_from('<4sIII',data)
    assert (magic,version,total) == (b'glTF',2,len(data)), name
    doc = json.loads(data[20:20+n])
    assert meta['was']==triangles and 2000<=meta['tris']<=26000, (name,triangles,meta['was'])
    assert np.allclose(meta['size'],size,atol=.00051), (name,meta['size'],size)
    assert not row.get('tops') or meta['tops'], name
    assert not row.get('power') or meta['glow'], name
    lo,hi = [],[]
    count = 0
    for p in doc['meshes'][0]['primitives']:
        assert {'POSITION','NORMAL','TEXCOORD_0'} <= p['attributes'].keys(), name
        pos = doc['accessors'][p['attributes']['POSITION']]
        lo.append(pos['min'])
        hi.append(pos['max'])
        count += doc['accessors'][p['indices']]['count']
    assert count == 3*meta['tris'], (name,count,meta['tris'])
    lo,hi = np.min(lo,0),np.max(hi,0)
    assert abs(lo[1])<.0002 and abs(lo[0]+hi[0])<.0002, (name,lo,hi)
    assert abs(lo[2] if row['mount']=='wall' else lo[2]+hi[2])<.0002, (name,lo,hi)
    assert np.allclose(hi-lo,size,atol=.00025), (name,hi-lo,size)
    for m in doc['materials']:
        if make.tile(m['name']) != (1,1):
            assert 'baseColorTexture' in m['pbrMetallicRoughness'], (name,m['name'])
    return len(data)

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--built',action='store_true')
    parser.add_argument('names',nargs='*')
    args = parser.parse_args()
    rows = json.loads((HERE/'things.json').read_text())
    assert len({r['id'] for r in rows}) == len(rows) == len({r['make'] for r in rows})
    if args.names:
        assert set(args.names) <= {r['make'] for r in rows}
        rows = [r for r in rows if r['make'] in args.names]
    total = 0
    counts = []
    for r in rows:
        assert r['id']=='mk-'+r['make'].replace('_','-')
        size,tris = inspect(r)
        counts.append(tris)
        if args.built:
            total += exported(r,size,tris)
    print(f'{len(rows)} passed, {min(counts)} to {max(counts)} triangles')
    if args.built:
        print(f'{total/1048576:.2f} MiB of GLBs')
