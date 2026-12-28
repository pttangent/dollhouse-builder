"""python3 assets/fetch.py   The CC0 models of things.py from Poly Haven, 1k pictures, into .work/raw/ph. Checks every md5."""
import json,hashlib,sys,urllib.request,concurrent.futures as cf;from pathlib import Path
sys.path.insert(0,str(Path(__file__).parent));import things
R=Path(__file__).resolve().parents[1]/'.work/raw/ph';UA={'User-Agent':'DollhouseBuilder/1.0 (furniture catalogue; CC0 models)'}
get=lambda u:urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=60).read()
def one(i):
    try:
        g=json.loads(get('https://api.polyhaven.com/files/'+i))['gltf'];g=g['1k']['gltf'];n=0
        for p,f in [(i+'.gltf',g)]+list(g['include'].items()):
            q=(R/i/p).resolve();assert R in q.parents
            if not(q.exists() and hashlib.md5(q.read_bytes()).hexdigest()==f['md5']):
                b=get(f['url']);assert hashlib.md5(b).hexdigest()==f['md5'],p;q.parent.mkdir(parents=True,exist_ok=True);q.write_bytes(b)
            n+=f['size']
        return i,n
    except Exception as e:return i,repr(e)
with cf.ThreadPoolExecutor(6) as x:r=list(x.map(one,[a['src'][3:] for a in things.T if a['src'].startswith('ph:')]))
print(sum(n for _,n in r if isinstance(n,int))>>20,'MB',[a for a in r if not isinstance(a[1],int)])
