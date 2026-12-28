"""python3 assets/catalogue.py   things.py + what build.py measured -> web/public/catalogue.json. Leaves out what has no file yet."""
import json,sys;from pathlib import Path
R=Path(__file__).resolve().parents[1];sys.path.insert(0,str(R/'assets'));import things
P=json.loads((R/'.work/raw/ph.json').read_text()) if (R/'.work/raw/ph.json').exists() else {};old={}
f=R/'web/public/catalogue.json'
if f.exists():old={e['id']:e for e in json.loads(f.read_text())['items']}
TR={o['id']:o for o in json.loads((R.parent/'docs/assets/catalogue.json').read_text())['objects']} if (R.parent/'docs/assets/catalogue.json').exists() else {}
out=[];miss=[]
def mean(i):   # the colour a thing throws back into the room, from its picture
    from PIL import Image
    x=Image.open(R/f'web/public/thumbs/{i}.webp').convert('RGBA').resize((48,48));p=list(x.getdata());b=p[0]
    lin=lambda v:(v/255/12.92 if v<11 else ((v/255+.055)/1.055)**2.4)
    q=[c for c in p if c[3]>200 and (b[3]<50 or max(abs(c[k]-b[k]) for k in range(3))>14)] or p
    m=[sum(lin(c[k]) for c in q)/len(q) for k in range(3)]
    return '#'+''.join('%02x'%round(255*(v*12.92 if v<.0031 else 1.055*v**(1/2.4)-.055)) for v in m)
SOLID=json.loads((R/'assets/solid.json').read_text()) if (R/'assets/solid.json').exists() else {}   # assets/solid.mjs
def soft(i):   # modelled again without a sharp edge, for the cosy look
    f=R/f'web/public/items/soft/{i}.glb'
    t=f'thumbs/soft/{i}.webp'
    return dict(glb_soft=f'items/soft/{i}.glb',**(dict(thumb_soft=t) if (R/'web/public'/t).exists() else {})) if f.exists() else {}
def light(i,m):   # the phone's model, when it is really smaller
    f=R/f'web/public/items/small/{i}.glb'
    if not f.exists() or f.stat().st_size>>10>=m['kb']:return {}
    b=f.read_bytes();g=json.loads(b[20:20+int.from_bytes(b[12:16],'little')])
    return dict(glb_small=f'items/small/{i}.glb',tris_small=sum(g['accessors'][p['indices']]['count']//3 for q in g['meshes'] for p in q['primitives']),kb_small=f.stat().st_size>>10)

for e in things.T:
    m=R/f".work/meta/{e['id']}.json";g=R/f"web/public/items/{e['id']}.glb"
    if not(m.exists() and g.exists()):
        if e['id'] in old and g.exists():out.append(old[e['id']])
        else:miss.append(e['id'])
        continue
    m=json.loads(m.read_text());k,_,ref=e['src'].partition(':');w,h,d=m['size']
    o=dict(id=e['id'],zh=e['zh'],en=e['en'],category=e['category'],tags=sorted({*e['en'].lower().replace('-',' ').split()}-{'a','of','with','and','the','on','in'}),rooms=e['rooms'],size=m['size'],mount=e['mount'])
    if m['tops']:o['tops']=m['tops']
    if e.get('foot'):o['foot']=e['foot']
    if e.get('step'):o['step']=True   # one walks over it
    if e.get('seats'):o['seats']=e['seats']
    if e.get('front'):o['clear']={'front':e['front']}
    if e.get('y') is not None:o['height']=e['y']
    glow=[n for n in m['materials'] if n.lower().startswith(('glow','screen'))] or m['glow']
    if e.get('lamp'):
        l=e['lamp'];x,y,z=l['k'];base=-h if e['mount']=='ceiling' else 0;o['lamp']=dict(at=[[round((x-.5)*w,3),round(base+y*h,3),round(z*d if e['mount']=='wall' else (z-.5)*d,3)]],color=l.get('color','#ffd9a8'),lumens=l['lm'],glow=glow)
    if e.get('power') or e.get('lamp'):o['power']=True
    if glow and not e.get('lamp'):o['glow']=glow
    o.update(glb=f"items/{e['id']}.glb",thumb=f"thumbs/{e['id']}.webp",tris=m['tris'],kb=m['kb'])
    o.update(light(e['id'],m));o.update(soft(e['id']))
    o['mean']=mean(e['id'])
    if e['id'] in SOLID:o['solid']=SOLID[e['id']]
    if k=='ph':o.update(source='Poly Haven',licence='CC0',credit=', '.join(P.get(ref,{}).get('authors',{})),url='https://polyhaven.com/a/'+ref)
    elif k=='made' and ref.startswith('formosa/'):
        o.update(source='Formosa Sports',licence='CC BY-NC 4.0',credit='pttangent')
        if o['id'] in('fs-longan','fs-camphor','fs-chinaberry','fs-cedar'):o['note']='trunk generated with Tripo Studio, then cleaned up'
    elif k=='made':o.update(source='Doll-house builder',licence='CC0',credit='pttangent')
    else:
        lic=TR.get(ref,{}).get('licence','');o.update(source='Dream Express' if k=='train' else 'First doll house',licence='CC BY-NC 4.0',credit='pttangent')
        if 'Solar System Scope' in lic:o['credit']+='; planet maps: Solar System Scope (CC BY 4.0)'
        if 'Tripo' in lic:o['note']='generated with Tripo Studio, then cleaned up'
        if 'NASA' in lic:o['credit']+='; NASA'
    out.append(o)
from classify import publish
publish(out)
f.write_text(json.dumps(dict(version=1,categories=[dict(id=a,zh=b,en=c) for a,b,c in things.CATEGORIES],items=out),ensure_ascii=False,indent=1))
from collections import Counter
print(len(out),'items',sum(o['kb'] for o in out)>>10,'MB',Counter(o['source'] for o in out),'missing',len(miss),miss[:12])
