"""python3 assets/panes.py   The glass of some Poly Haven things lost its transparency on the way and came out black. Makes it a clear pane again.
Changes only the material in web/public/items/*.glb and small/*.glb; safe to run twice. Run it after build.py and small.py."""
import io,json
from pathlib import Path
from PIL import Image
P=Path(__file__).resolve().parents[1]/'web/public/items'
def one(f):
    b=f.read_bytes();n=int.from_bytes(b[12:16],'little');g=json.loads(b[20:20+n]);rest=b[20+n:];done=[]
    for m in g.get('materials',[]):
        q=m.get('pbrMetallicRoughness',{});t=q.get('baseColorTexture')
        if m.get('alphaMode')!='BLEND' or 'glass' not in m['name'].lower() or not t:continue
        x=g['textures'][t['index']];x=x.get('extensions',{}).get('EXT_texture_webp',x).get('source')
        if x is not None:   # one that kept its transparency is left alone
            v=g['bufferViews'][g['images'][x]['bufferView']];o=8+v.get('byteOffset',0)
            a=Image.open(io.BytesIO(rest[o:o+v['byteLength']])).convert('RGBA').resize((16,16)).getchannel('A')
            if sum(a.tobytes())/256<200:continue
        q.pop('baseColorTexture');q.pop('metallicRoughnessTexture',0);m.pop('normalTexture',0);q.update(baseColorFactor=[.85,.93,.93,.12],roughnessFactor=.06,metallicFactor=0);done.append(m['name'])
    if done:
        j=json.dumps(g,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
        f.write_bytes(b'glTF'+(2).to_bytes(4,'little')+(20+len(j)+len(rest)).to_bytes(4,'little')+len(j).to_bytes(4,'little')+b'JSON'+j+rest)
    return done
if __name__=='__main__':
    for d in(P,P/'small'):
        for f in sorted(d.glob('ph-*.glb')):
            if r:=one(f):print(d.name,f.stem,*r)
