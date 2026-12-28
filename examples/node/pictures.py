"""python3 examples/node/pictures.py [--check]   Small copies of the catalogue's pictures, so that the preview needs no WebP reader. Needs Pillow.
Run it after adding or replacing things. pictures.bin: a line of JSON (deflated length, then an entry per picture), then deflated palettes and pixels."""
import hashlib,io,json,struct,sys,zlib
from pathlib import Path
HERE=Path(__file__).resolve().parent
def textures(path):
    b=path.read_bytes();n=struct.unpack_from('<I',b,12)[0];g=json.loads(b[20:20+n])
    for m in g.get('materials',[]):
        t=m.get('pbrMetallicRoughness',{}).get('baseColorTexture')
        if not t:continue
        t=g['textures'][t['index']];s=t.get('extensions',{}).get('EXT_texture_webp',t).get('source')
        if s is None:continue
        v=g['bufferViews'][g['images'][s]['bufferView']];a=28+n+v.get('byteOffset',0)
        yield b[a:a+v['byteLength']],m.get('alphaMode','OPAQUE')!='OPAQUE'
def small(raw,holes):
    from PIL import Image
    x=Image.open(io.BytesIO(raw)).convert('RGBA');side=128 if holes else 48
    k=min(1,side/max(x.size));size=[max(1,round(v*k)) for v in x.size]
    # Colours are averaged by how much of them can be seen, so no dark rim grows round a leaf
    y=x.convert('RGBa').resize(size,Image.BOX).convert('RGBA') if holes else x.convert('RGB').resize(size,Image.BOX).convert('RGBA')
    p=y.convert('RGB').quantize(31 if holes else 48,Image.MEDIANCUT,dither=Image.Dither.NONE);pal=p.getpalette()[:3*(max(p.tobytes())+1)]
    px=bytes(255 if a<118 else i for i,a in zip(p.tobytes(),y.getchannel('A').tobytes())) if holes else p.tobytes()
    seen=[c for c in y.getdata() if c[3]>=118] or [(150,150,150,0)]
    return dict(w=size[0],h=size[1],n=len(pal)//3,mean=''.join('%02x'%round(sum(c[i] for c in seen)/len(seen)) for i in range(3))),bytes(pal)+px
def main():
    found={}
    for f in sorted((HERE.parents[1]/'web/public/items').glob('*.glb')):
        for raw,holes in textures(f):
            k=hashlib.sha256(raw).hexdigest()[:16];found[k]=(raw,holes or found.get(k,(0,False))[1])
    out=HERE/'pictures.bin'
    if '--check' in sys.argv:
        with out.open('rb') as f:have=set(json.loads(f.readline())['pictures'])
        gone=set(found)-have
        if gone:raise SystemExit(f'{len(gone)} pictures are not in pictures.bin. Run python3 examples/node/pictures.py')
        return
    index,body={},b''
    for k in sorted(found):
        e,data=small(*found[k]);index[k]=[e['w'],e['h'],e['n'],e['mean']];body+=data
    out.write_bytes(json.dumps({'pictures':index},separators=(',',':')).encode()+b'\n'+zlib.compress(body,9));print(len(found),'pictures',out.stat().st_size>>10,'KB')
if __name__=='__main__':main()
