"""Bring the body language of Formosa Sports over to the animals of the shared house.
    python3 assets/moves.py <folder with cloudedleopard.bin, .moves.bin and .emote.bin>
Same 21 bones, same names, same T pose, so the turns fit as they are. Writes web/public/people/moves.bin:
gzip of [length][JSON: name -> {T, n, m, loop, q, d, touch}][for each clip: 16 bit steps, low bytes, then high bytes]."""
import gzip,json,struct,sys
from pathlib import Path

# What needs a ball stays behind
LEAVE={'hold','swing','throw'}

def read(path):
    b=path.read_bytes()
    if b[:1]==b'\x1f':b=gzip.decompress(b)
    n=struct.unpack('<I',b[:4])[0]
    return json.loads(b[4:4+n]),b[4+n:]

def main(folder):
    clips,data={},[]
    for part in ('','.moves','.emote'):
        head,b=read(Path(folder)/f'cloudedleopard{part}.bin')
        # Before the clips the first file holds the animal itself: corners with 19 bytes each and the triangles
        at=0 if part else head['i']*2+(2 if head['i']%2 else 0)+head['n']*19
        for name,c in head['clips'].items():
            q=c['q'] if isinstance(c['q'],list) else list(range(c['q']))
            keep=len(q)*4+len(c['d'])*3
            wide=keep+1+3*(c['ball'] or 0)+7*len(c.get('at') or [])
            size=wide*c['m']
            low,high=b[at:at+size],b[at+size:at+2*size]
            at+=2*size
            if name in LEAVE:continue
            # turns, shifts and the squash; no ball, nothing carried
            cut=(keep+1)*c['m']
            data.append(low[:cut]+high[:cut])
            clips[name]={'T':c['T'],'n':c['n'],'m':c['m'],'loop':int(bool(c['loop'])),'q':q,'d':c['d'],**({'touch':1} if c.get('touch') else {})}
        assert at==len(b),(part,at,len(b))
    h=json.dumps(clips,separators=(',',':')).encode()
    out=Path(__file__).resolve().parent.parent/'web/public/people/moves.bin'
    out.write_bytes(gzip.compress(struct.pack('<I',len(h))+h+b''.join(data),9,mtime=0))
    print(len(clips),'clips',out.stat().st_size//1024,'KB')

if __name__=='__main__':main(sys.argv[1])
