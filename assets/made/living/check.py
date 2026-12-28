"""Run with Python and NumPy. Add --exports to check the files from assets/try.py."""
import argparse
import json
from pathlib import Path
import struct

import numpy as np

import make
from living_tools import palette

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]


def check_export(entry, size, count, materials):
    name = entry['id']
    web = ROOT / 'web/public'
    meta = json.loads((ROOT / '.work/meta' / (name+'.json')).read_text())
    np.testing.assert_allclose(size, meta['size'], atol=.00051)
    assert count == meta['was'] == meta['tris']
    thumb = (web / 'thumbs' / (name+'.webp')).read_bytes()
    assert thumb[:4] == b'RIFF' and thumb[8:12] == b'WEBP'
    data = (web / 'items' / (name+'.glb')).read_bytes()
    magic, version, length, header, kind = struct.unpack_from('<4sIII4s',data)
    assert (magic, version, length, kind) == (b'glTF', 2, len(data), b'JSON')
    doc = json.loads(data[20:20+header])
    triangles = 0
    for mesh in doc['meshes']:
        for part in mesh['primitives']:
            assert {'NORMAL','POSITION','TEXCOORD_0'} <= part['attributes'].keys()
            triangles += doc['accessors'][part['indices']]['count']//3
    assert triangles == count
    mats = {m['name']:m for m in doc['materials']}
    assert set(materials) == mats.keys()
    lit = {key for key,m in mats.items() if any(m.get('emissiveFactor',()))}
    assert lit == set(meta['glow']) == {k for k in mats if k.startswith('glow')}
    for key,mat in mats.items():
        style = palette[key][3] if len(palette[key])>3 else None
        if style == 'glass':
            assert mat['extensions']['KHR_materials_transmission']['transmissionFactor'] > .95
        elif style:
            assert 'baseColorTexture' in mat['pbrMetallicRoughness']


def check(entry, exports):
    p, faces, slots, uv, materials = getattr(make,entry['make'])()
    assert len(slots) == len(faces) and len(uv) == sum(map(len,faces))
    assert np.isfinite(p).all() and np.isfinite(uv).all() and p[:,2].min() == 0
    size = np.ptp(p,axis=0)[[0,2,1]]
    assert (size>0).all()
    count = len(uv)-2*len(faces)
    assert 500 <= count <= (40000 if entry['category']=='plant' else 20000)
    if entry['mount']=='rug':
        assert entry['flat'] and .006 <= size[1] <= .0201
    if entry.get('lamp'):
        lamp = entry['lamp']
        assert lamp['lm']>0 and len(lamp['k'])==3 and all(0<=k<=1 for k in lamp['k'])
    assert bool(entry.get('lamp')) == any(m.startswith('glow') for m in materials)
    assert materials.keys() <= palette.keys()
    # Detect repeated surfaces even when the parts have independent vertex indices.
    index = np.unique(p.round(6),axis=0,return_inverse=True)[1].ravel()
    assert len({tuple(sorted(index[list(face)])) for face in faces}) == len(faces)
    for n in (3,4):
        f = [face for face in faces if len(face)==n]
        if f:
            points = p[np.asarray(f)]
            edges = points[:,1:] - points[:,:1]
            area = np.cross(edges[:,:-1],edges[:,1:])
            assert (np.linalg.norm(area,axis=2)>1e-13).all()
    if exports:
        check_export(entry,size,count,materials)
    return count


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--exports',action='store_true')
    args = parser.parse_args()
    entries = json.loads((HERE / 'things.json').read_text())
    for key in ('id','make'):
        assert len({e[key] for e in entries}) == len(entries)
    counts = []
    for entry in entries:
        try:
            assert entry['id'].startswith('mk-')
            counts.append(check(entry,args.exports))
        except Exception as error:
            raise RuntimeError(entry['id']) from error
    print(len(entries),'objects,',sum('lamp' in e for e in entries),'lights,',min(counts),'to',max(counts),'triangles')
