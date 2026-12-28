#!/usr/bin/env python3
"""Bring finished animals into the page:
  python3 assets/people.py <folder with kinds.json> [<15000 folder> <8000 folder>]

Every animal comes with all its triangles, and with 15, 10 and 8 thousand for slower machines. One picture serves them all,
since they share one uv layout. The page loads pictures by itself, so the copy inside each .glb goes. Needs Pillow.
Without the two folders the small body serves every slower machine. Animals that are not in this kinds.json stay as they are."""
import json,struct,sys
from pathlib import Path
from PIL import Image
source,fifteen,eight=[*map(Path,sys.argv[1:4]),None,None][:3];to=Path(__file__).resolve().parent.parent/'web/public/people'
kinds=json.loads((source/'kinds.json').read_text())
def bare(file,name,still=True):
    data=file.read_bytes();size=struct.unpack('<I',data[12:16])[0];j=json.loads(data[20:20+size]);blob=data[28+size:]
    drop={i['bufferView'] for i in j.pop('images',[])}
    if still:
        # Its own clips are played only where one chooses, with all triangles
        for a in j.pop('animations',[]):
            for s in a['samplers']:drop|={j['accessors'][s[k]]['bufferView'] for k in ('input','output')}
        keep=[i for i,a in enumerate(j['accessors']) if a['bufferView'] not in drop];new={o:n for n,o in enumerate(keep)};j['accessors']=[j['accessors'][i] for i in keep]
        for m in j['meshes']:
            for p in m['primitives']:p['indices']=new[p['indices']];p['attributes']={k:new[v] for k,v in p['attributes'].items()}
        for s in j['skins']:s['inverseBindMatrices']=new[s['inverseBindMatrices']]
    for k in ('textures','samplers'):j.pop(k,None)
    j['extensionsUsed']=[e for e in j.get('extensionsUsed',[]) if e!='EXT_texture_webp'];j.pop('extensionsRequired',None)
    if not j['extensionsUsed']:del j['extensionsUsed']
    for m in j['materials']:m.get('pbrMetallicRoughness',{}).pop('baseColorTexture',None)
    views,where,out=[],{},bytearray()
    for i,v in enumerate(j['bufferViews']):
        if i in drop:continue
        start=v.get('byteOffset',0);where[i]=len(views);views.append({**v,'byteOffset':len(out)});out+=blob[start:start+v['byteLength']];out+=bytes(-len(out)%4)
    def point(x):
        if isinstance(x,dict):
            if 'bufferView' in x:x['bufferView']=where[x['bufferView']]
            for y in x.values():point(y)
        elif isinstance(x,list):
            for y in x:point(y)
    del j['bufferViews'];point(j);j['bufferViews']=views;j['buffers']=[{'byteLength':len(out)}]
    text=json.dumps(j,separators=(',',':')).encode();text+=b' '*(-len(text)%4)
    (to/name).write_bytes(struct.pack('<4sII',b'glTF',2,28+len(text)+len(out))+struct.pack('<I4s',len(text),b'JSON')+text+struct.pack('<I4s',len(out),b'BIN\0')+out)
def picture(name,size,**how):
    i=Image.open(source/name);out=Path(name).stem+'.webp'
    if i.width>size:
        # Colour and alpha are separate things here: alpha is the height of the hairs, or the iris
        i=Image.merge(i.mode,[c.resize((size,size),Image.LANCZOS) for c in i.split()])
    i.save(to/out,exact=True,method=6,**how);return out
def triangles(name):
    data=(to/name).read_bytes();j=json.loads(data[20:20+struct.unpack('<I',data[12:16])[0]]);return j['accessors'][j['meshes'][0]['primitives'][0]['indices']]['count']//3
for name,k in kinds.items():
    k.pop('repaint',None);f=k.pop('full');k['file']=f['file'];k['luminance']=f['luminance']
    small=name+'.10k.glb';sizes=[small]*3
    bare(source/f['file'],f['file'],False);bare(source/(name+'.glb'),small)
    if fifteen:sizes=[name+'.15k.glb',small,name+'.8k.glb'];bare(fifteen/(name+'.glb'),sizes[0]);bare(eight/(name+'.glb'),sizes[2])
    k['levels']=[{'file':n,'triangles':triangles(n)} for n in (f['file'],*sizes)]
    k['map']=picture(f['map'],2048,quality=88,alpha_quality=90);k['mask']=picture(f['mask'],1024,quality=90);k['irises']=picture(f['eyes'],1024,lossless=True)
kinds={**json.loads((to/'kinds.json').read_text()),**kinds}
(to/'kinds.json').write_text(json.dumps(kinds,ensure_ascii=False,indent=1)+'\n')
used={'kinds.json','moves.bin',*(v for k in kinds.values() for v in (k['map'],k['mask'],k['irises'],*(l['file'] for l in k['levels'])))}
print('not used any more:',*sorted(p.name for p in to.iterdir() if p.name not in used))
