"""A small self-contained catalogue and sunlit test room."""
import base64
import json
from pathlib import Path
import struct

from server.bake.glb import append, pack
from server.package import prepare, package


def box(lo, hi):
    pos, norm, uv, idx = [], [], [], []
    for axis in range(3):
        for sign in (-1,1):
            start = len(pos)//3
            for u,v in [(0,0),(1,0),(1,1),(0,1)]:
                q = [0,0,0]
                q[axis],q[(axis+1)%3],q[(axis+2)%3] = int(sign>0),u,v
                pos.extend([hi[k] if q[k] else lo[k] for k in range(3)])
                norm.extend([sign if k==axis else 0 for k in range(3)])
                uv.extend([u,v])
            faces = [0,1,2,0,2,3]
            idx.extend(start+j for j in (faces if sign>0 else reversed(faces)))
    return [struct.pack('<'+fmt*len(a),*a) for a,fmt in zip((pos,norm,uv,idx),'fffI')]


def cube():
    binary = bytearray()
    parts = box([-.3,0,-.3],[.3,.7,.3])
    views = [append(binary,v) for v in parts]
    acc = [dict(bufferView=i,componentType=5125 if i==3 else 5126,count=36 if i==3 else 24,
                type=t) for i,t in enumerate(('VEC3','VEC3','VEC2','SCALAR'))]
    acc[0].update(min=[-.3,0,-.3],max=[.3,.7,.3])
    mesh = dict(primitives=[dict(attributes=dict(POSITION=0,NORMAL=1,TEXCOORD_0=2),
                                 indices=3,material=0)])
    return pack(dict(asset=dict(version='2.0'),scene=0,scenes=[dict(nodes=[0,1])],
                     nodes=[dict(mesh=0,scale=[1,.9,1]),
                            dict(mesh=0,translation=[0,.63,0],scale=[.8,.1,.8])],
                     materials=[dict(name='terracotta',pbrMetallicRoughness={
                         'baseColorFactor':[.65,.16,.03,1],'metallicFactor':0})],
                     meshes=[mesh],accessors=acc,bufferViews=views),binary)


def fixture(root):
    public = root / 'web/public'
    (public/'items').mkdir(parents=True)
    (public/'finishes').mkdir()
    (public/'items/cube.glb').write_bytes(cube())
    (public/'items/unused.glb').write_bytes(cube())
    catalogue = dict(items=[dict(id='cube',glb='items/cube.glb',size=[.6,.7,.6],mount='floor',
                                 lamp=dict(at=[[0,1,0]],lumens=450,color='#ffd9a8',glow=[])),
                            dict(id='unused',glb='items/unused.glb')])
    (public/'catalogue.json').write_text(json.dumps(catalogue))
    finishes = dict(finishes=[dict(id='ivory',color='#e8dfce'),dict(id='wood',color='#b68b72')])
    (public/'finishes.json').write_text(json.dumps(finishes))
    plan = dict(version=1,levels=[dict(id='g',y=0,height=2.7)],
                rooms=[dict(id='r',level='g',poly=[[0,0],[4,0],[4,3],[0,3]])],
                items=[dict(id='a',asset='cube',room='r',at=[1,0,1],yaw=30),
                       dict(id='b',asset='cube',room='r',at=[3,0,2],yaw=0)])
    parts = []
    def add(kind,lo,hi,side=None):
        part = dict(name=kind+str(len(parts)),kind=kind,finish='wood' if kind=='floor' else 'ivory',
                    room='r',level='g')
        if side:
            part['side'] = dict(normal=side,room='r')
        for k,raw in zip(('positions','normals','uvs','indices'),box(lo,hi)):
            part[k] = base64.b64encode(raw).decode()
        parts.append(part)
    add('floor',[0,-.1,0],[4,0,3])
    add('wall',[0,0,-.1],[4,2.7,0],[0,1])
    add('wall',[4,0,0],[4.1,2.7,3],[-1,0])
    add('wall',[-.1,0,0],[0,.7,3],[1,0])
    add('glass',[-.05,.7,0],[0,2.7,3],[1,0])
    add('wall',[0,0,3],[4,2.7,3.1],[0,-1])
    add('ceiling',[0,2.7,0],[4,2.8,3])
    return public,dict(plan=plan,shell=parts,quality='draft',target='local')


if __name__ == '__main__':
    import sys
    import zipfile
    root = Path(sys.argv[1])
    public,body = fixture(root)
    data,files,_ = prepare(body,public)
    package(root/'input.zip',data,files)
    with zipfile.ZipFile(root/'input.zip') as archive:
        archive.extractall(root)
