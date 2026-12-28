"""python3 assets/remote.py [id,id]   Runs build.py on the GPU machine (four Blenders at once) and brings items, thumbs and measurements back."""
import sys,os,json,time,zipfile,getpass;from pathlib import Path
R=Path(__file__).resolve().parents[1];AP=str(Path(os.environ['DOLLHOUSE_REMOTE']).expanduser());sys.path[:0]=[AP,str(R/'assets')];sys.dont_write_bytecode=True
import gpu_mac as g,things
os.environ.update(GPU_NODE_BASE=f'http://{g.node_address()}:8765',GPU_NODE_PROXY='',GPU_NODE_TOKEN=g.read_key(getpass.getuser()).decode())
from gpu_runner import BASE,curl
JOB='''import subprocess,os,glob,shutil
B=sorted(glob.glob(os.path.expandvars(r"%%LOCALAPPDATA%%\\\\Programs\\\\Blender\\\\*\\\\blender.exe")));B=[b for b in B if "5.2" in b or "5.3" in b][-1:] or B[-1:]
os.environ["DH_DEVICE"]="OPTIX"
for d in ("web/public/items","web/public/thumbs",".work/meta"):os.makedirs(d,exist_ok=True)
def go(i,n):return subprocess.Popen([B[0],"-b","--factory-startup","-P","assets/build.py","--",str(i),str(n),*%r],stdout=open(f"log{i}.txt","w",errors="replace"),stderr=subprocess.STDOUT)
P=[go(i,%d) for i in range(%d)];[p.wait() for p in P]
os.makedirs("out",exist_ok=True)
for a,b in (("web/public/items","items"),("web/public/thumbs","thumbs"),(".work/meta","meta")):shutil.copytree(a,"out/"+b)
L=[l for i in range(%d) for l in open(f"log{i}.txt",errors="replace").read().splitlines() if l.startswith("##")];open("out/log.txt","w",encoding="utf-8").write("\\n".join(L));print(len(L),"\\n".join(l for l in L if "FAIL" in l)[-2000:])
'''
def main(ids=None):
    E=[e for e in things.T if not ids or e['id'] in ids];n=min(4,len(E));z=R/'.work/assets_job.zip'
    with zipfile.ZipFile(z,'w',zipfile.ZIP_STORED) as f:
        f.writestr('job.py',JOB%([','.join(e['id'] for e in E)],n,n,n))
        for p in ('assets/build.py','assets/ao.py','assets/things.py','assets/turn.json'):
            if (R/p).exists():f.write(R/p,p)
        for q in sorted((R/'web/public/finishes').glob('*.webp')):
            if any(q.name in m.read_text() or q.name.split('-map')[0] in m.read_text() for m in (R/'assets/made').glob('*/make.py')):f.write(q,str(q.relative_to(R)))   # code-made things borrow a few finishes
        for q in sorted((R/'assets/made').rglob('*')):
            if q.is_file() and '__pycache__' not in q.parts:f.write(q,str(q.relative_to(R)))
        done=set()
        for e in E:
            k,_,r=e['src'].partition(':')
            for p in ([] if k=='made' else [R/'.work/raw/home.glb'] if k=='home' else [R/f'.work/raw/train/{r}.glb'] if k=='train' else [q for q in (R/'.work/raw/ph'/r).rglob('*') if q.is_file()]):
                if p not in done:done.add(p);f.write(p.resolve(),str(p.relative_to(R)))
    print('sending',z.stat().st_size>>20,'MB',flush=True);j=json.loads(curl('-F',f'file=@{z}',BASE+'/jobs',max_time=900))['job_id'];z.unlink();print('job',j,flush=True)
    while True:
        s=json.loads(curl(f'{BASE}/jobs/{j}',max_time=30))
        if s['state'] not in('queued','running'):break
        time.sleep(4)
    print(s['state'],(s.get('log_tail') or '')[-1500:])
    if s['state']!='done':raise SystemExit(1)
    o=R/'.work/assets_out.zip';curl('-o',str(o),f'{BASE}/jobs/{j}/out',max_time=900)
    to={'items':R/'web/public/items','thumbs':R/'web/public/thumbs','meta':R/'.work/meta'}
    with zipfile.ZipFile(o) as f:
        for n in f.namelist():
            q=Path(n);
            if q.parts[0] in to and len(q.parts)==2 and q.suffix in('.glb','.webp','.json'):(to[q.parts[0]]/q.name).write_bytes(f.read(n))
            elif n=='log.txt':(R/'.work/assets_log.txt').write_bytes(f.read(n))
    o.unlink();print('back',len(list(to['items'].glob('*.glb'))))
if __name__=='__main__':main(set(sys.argv[1].split(',')) if len(sys.argv)>1 else None)
