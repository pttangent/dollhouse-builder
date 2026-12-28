#!/usr/bin/env python3
"""Take from the doll-house builder only what one house needs. Needs Python 3 and nothing else, not even the repository.

  python3 pull.py houses                           the show houses, one line each
  python3 pull.py find sofa --mount floor          look through the furniture (words, --category, --room, --free)
  python3 pull.py space loft ./home                a folder with the page, that house and its things: serve it as it is
  python3 pull.py space house.json ./home --add mk-loveseat,mk-tall-bookcase
  python3 pull.py models house.json                inside a partial copy of the repository: only the models this house still lacks
  python3 pull.py item mk-loveseat ./folder        one thing: model, picture and licence

space  --catalogue near   (default) every other thing is still in the drawer and comes from the web when someone takes it
       --catalogue only   only what was pulled: for a page that may not fetch from elsewhere. Without it such a page
                          shows empty pictures in the drawer.
       --resident NAME:ANIMAL   who lives there when the page opens, more than once for more. Their files are pulled too.
                          Animals: kit/animals.json. The others come from the web when someone chooses them.
       --no-building      life mode only: whoever opens the page cannot change the house
       --backend          for a Space with its own server: one resident to each person, kept for everybody. Gives page/, server/src/ and
                          client/src/bridge.ts, with all animals. The house starts empty. Read kit/space/README.md.
       --layout WHAT      layouts to choose from in building mode, more than once for more: the id of a show house, 'show' for all ten,
                          or a house.json of your own: --layout 'cosy.json=Two desks by the window'. A cosy.webp or .png beside it is its picture.
       --people           all animals and their movements as files (38 MB): for a page that may not fetch from elsewhere
"""
import argparse,base64,hashlib,json,posixpath,re,sys,urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

SOURCE='https://raw.githubusercontent.com/pttangent/dollhouse-builder/main/'
HERE=Path(__file__).resolve().parent.parent
P='web/public/'

class Source:
    """The web, or a copy of the repository on this computer"""
    def __init__(s,at):s.at=at if '://' in at else str(Path(at).resolve())+'/';s.web='://' in at
    def read(s,path):
        if not s.web:return (Path(s.at)/path).read_bytes()
        for again in (1,1,0):
            try:
                with urllib.request.urlopen(urllib.request.Request(s.at+urllib.request.quote(path),headers={'User-Agent':'dollhouse-pull'}),timeout=40) as r:return r.read()
            except OSError as e:
                if not again or getattr(e,'code',0)==404:raise SystemExit(f'Could not fetch {path}: {e}')
    def json(s,path):return json.loads(s.read(path))

def safe(path):
    if not re.fullmatch(r'[\w./-]+',path) or '..' in path or path.startswith('/'):raise SystemExit('Not a path of this library: '+path)
    return path
def fetch(source,jobs,folder):
    """jobs: path in the library -> path in the folder"""
    done=[0]
    def one(job):
        a,b=job;to=folder/b;to.parent.mkdir(parents=True,exist_ok=True)
        data=source.read(safe(a));to.write_bytes(data);done[0]+=len(data)
    with ThreadPoolExecutor(8) as pool:list(pool.map(one,jobs.items()))
    return done[0]

def surfaces(plan,known):
    out=set()
    def look(v,key=''):
        if isinstance(v,dict):
            for k,x in v.items():
                if k not in ('items','name'):look(x,k)
        elif isinstance(v,list):[look(x,key) for x in v]
        elif isinstance(v,str) and v in known:out.add(v)
    look(plan);return out

def choices(source,houses,wanted):
    """Layouts to choose from: ids of show houses, 'show' for all ten, or your own house.json, with '=a sentence for the person'"""
    out=[]
    for w in wanted:
        at,_,words=w.partition('=')
        for i in (list(houses) if at=='show' else [at]):
            if i in houses:
                h=houses[i];out.append(({k:h[k] for k in ('zh','en','words','area','floors') if k in h},source.json(safe(h['plan'])),source.read(safe(h['picture'])),h['picture'].rsplit('.',1)[1]))
                if words:out[-1][0]['words']=words
            else:
                f=Path(i);plan=json.loads(f.read_text('utf8'));pic=next((q for q in (f.with_suffix(x) for x in ('.webp','.png','.jpg')) if q.exists()),None)
                out.append(({'name':plan.get('name') or f.stem,'words':words},plan,pic and pic.read_bytes(),pic and pic.suffix[1:]))
    if len(out)>24:raise SystemExit('At most 24 layouts.')
    return out

def space(source,house,folder,add,catalogue,people,residents,building=True,layouts=()):
    houses={h['id']:h for h in source.json('kit/houses.json')['houses']}
    plan=source.json(safe(houses[house]['plan'])) if house in houses else json.loads(Path(house).read_text('utf8'))
    lib=source.json(P+'catalogue.json');fin=source.json(P+'finishes.json');things={a['id']:a for a in lib['items']}
    chosen=choices(source,houses,layouts);used={i['asset'] for p in [plan,*(c[1] for c in chosen)] for i in p.get('items',[])}|set(add);strange=sorted(used-set(things))
    if strange:raise SystemExit('Not in the catalogue: '+', '.join(strange))
    if folder.exists() and any(folder.iterdir()):raise SystemExit(f'{folder} is not empty. Choose a new folder.')
    known={f['id']:f for f in fin['finishes']};ground=set().union(*(surfaces(p,known) for p in [plan,*(c[1] for c in chosen)]))|{'ceiling','trim-white','plaster-white','ground'}
    jobs={p:p[4:] if p.startswith('web/') else p for p in source.json('kit/engine.json')['files']}
    FILES=('glb','glb_small','glb_soft','thumb','thumb_soft')
    for i in used:
        for k in FILES:
            if things[i].get(k):jobs[P+things[i][k]]='public/'+things[i][k]
    def pictures(f):return [v for k,v in f.items() if isinstance(v,str) and v.startswith('finishes/')]
    for g in ground:
        for v in pictures(known.get(g,{})):jobs[P+v]='public/'+v
    far=(source.at if source.web else SOURCE)+P
    def away(a):return {k:far+v if isinstance(v,str) and re.match(r'(items|thumbs|finishes)/',v) else v for k,v in a.items()}
    if catalogue=='only':
        lib['items']=[a for a in lib['items'] if a['id'] in used];fin['finishes']=[f for f in fin['finishes'] if f['id'] in ground];sets={'version':1,'styles':[],'sets':[]}
    else:
        lib['items']=[a if a['id'] in used else away(a) for a in lib['items']];fin['finishes']=[f if f['id'] in ground else away(f) for f in fin['finishes']];sets=source.json(P+'sets.json')
    kinds=source.json(P+'people/kinds.json');live=[]
    for r in residents:
        name,_,kind=r.rpartition(':')
        if kind not in kinds or not name.strip():raise SystemExit(f'--resident NAME:ANIMAL, with one of {", ".join(kinds)}. Not: {r}')
        live.append({'name':name.strip()[:20],'kind':kind,'colours':{}})
    animals=people or catalogue=='only'
    if animals:jobs[P+'people/moves.bin']='public/people/moves.bin'
    for name,k in kinds.items():
        if animals or any(r['kind']==name for r in live):
            for f in {k['map'],k['mask'],k['irises'],*(l['file'] for l in k['levels'])}:jobs[P+'people/'+f]='public/people/'+f
        else:
            for key in ('file','map','mask','irises'):
                if key in k:k[key]=far+'people/'+k[key]
            for l in k['levels']:l['file']=far+'people/'+l['file']
        if not animals:k['moves']=far+'people/moves.bin'
    size=fetch(source,jobs,folder)
    write=lambda p,d:((folder/p).parent.mkdir(parents=True,exist_ok=True),(folder/p).write_text(json.dumps(d,ensure_ascii=False,separators=(',',':')),'utf8'))
    write('public/catalogue.json',lib);write('public/finishes.json',fin);write('public/sets.json',sets)
    # Every script at once. Found one by one they stand in line, and behind a slow door that takes longer than anybody waits.
    have,seen,line=set(jobs.values()),[],['view/main.js','together.js']
    while line:
        b=line.pop(0)
        if b in seen or b not in have:continue
        seen.append(b)
        for ref in re.findall(r'''(?:from|import)\s*\(?\s*['"]([^'"]+)['"]''',(folder/b).read_text('utf8')):
            if ref=='three':line.append('vendor/three.module.js')
            elif ref.startswith('three/addons/'):line.append('vendor/jsm/'+ref[13:])
            elif ref.startswith('.'):line.append(posixpath.normpath(posixpath.join(posixpath.dirname(b),ref)))
    # What the house needs at once in one file: some doors turn a hundred requests away, and then the furniture stays a gray box.
    mine={i['asset'] for i in plan.get('items',[])};first=['public/catalogue.json','public/finishes.json','public/sets.json','public/people/kinds.json','plans/studio.json','plans/houses.json','public/people/moves.bin']
    first+=['public/'+things[i][k] for i in sorted(mine) for k in ('glb_soft','glb_small') if things[i].get(k)]+['public/'+things[i]['glb'] for i in sorted(mine) if not things[i].get('glb_small')]
    first+=['public/'+(f.get('map_small') or f['map']) for f in (known.get(g,{}) for g in sorted(surfaces(plan,known)|{'ceiling','trim-white','plaster-white','ground'})) if f.get('map')]
    ahead=''.join(f'  <link rel="modulepreload" href="./{b}">\n' for b in seen)
    html=(folder/'index.html').read_text('utf8')
    for a,b in (('<html ','<html data-light data-pack '),('<body>','<body>\n  <div id="waiting"><i></i><p></p><button type="button" class="primary" hidden></button><button type="button" hidden></button></div>\n  <script src="./waiting.js"></script>'),('</head>','  <link rel="stylesheet" href="./together.css">\n  <link rel="preload" as="fetch" crossorigin href="./pack.bin">\n'+ahead+'</head>')):
        if html.count(a)!=1:raise SystemExit('index.html has changed: '+a)
        html=html.replace(a,b)
    (folder/'index.html').write_text(html,'utf8');(folder/'waiting.js').write_bytes(source.read('kit/space/waiting.js'))
    # The page opens plans/studio.json by itself, so the chosen house takes that place
    write('plans/studio.json',plan);shelf=[]
    # The house it opens with is one of them, so that one can come back to it
    for n,(about,p,pic,kind) in enumerate([({'name':plan.get('name') or 'Home'},plan,None,None),*(c for c in chosen if c[1]!=plan)] if chosen else []):
        at=f'plans/layouts/{n}';write(at+'.json',p);entry={'id':'first' if n==0 else f'layout-{n}',**about,'plan':at+'.json'}
        if pic:(folder/f'{at}.{kind}').write_bytes(pic);entry['picture']=f'{at}.{kind}'
        shelf.append(entry)
    write('plans/houses.json',{'houses':shelf,'residents':live,**({} if building else {'building':False})});write('public/people/kinds.json',kinds)
    first=[p for p in dict.fromkeys(first) if (folder/p).exists()]
    # Where a page may load scripts and fetch nothing, everything else comes as scripts too: a pack for each animal, one for the rest
    parts={}
    for name,k in kinds.items():
        # The body with fewer triangles goes by the name of the whole one
        if (folder/'public/people'/k['file']).exists():parts['public/people/'+name]={'public/people/'+k[f]:'public/people/'+(k['levels'][min(1,len(k['levels'])-1)]['file'] if f=='file' else k[f]) for f in ('file','map','mask','irises') if k.get(f)}
    rest=[p for a in lib['items'] if not a['glb'].startswith('http') for p in ['public/'+(a.get('glb_soft') or a.get('glb_small') or a['glb'])]]+['public/'+(f.get('map_small') or f['map']) for f in fin['finishes'] if f.get('map') and not f['map'].startswith('http')]+[h['plan'] for h in shelf]
    parts['more']={p:p for p in dict.fromkeys(rest) if p not in first and (folder/p).exists()}
    also={p:name for name,part in parts.items() for p in part}
    bound(folder,'pack',{p:p for p in first},also)
    for name,part in parts.items():
        if part:bound(folder,name,part,{},False)
    stamp(folder,seen)
    credit={}
    for a in [things[i] for i in sorted(used)]+[known[g] for g in sorted(ground) if g in known]:
        nc=a['licence']!='CC0' or a['id'][:3] in ('dc-','dh-','fs-');credit.setdefault((a.get('source',''),a.get('credit',''),a['licence'] if a['licence']!='CC0' or not nc else 'CC BY-NC 4.0',a.get('url','')),[]).append(a['id'])
    nc=any('NC' in k[2] for k in credit)
    (folder/'CREDITS.txt').write_text(('Non-commercial use only. Keep this file with the house.\n' if nc or live or people else 'Free to use, also commercially.\n')+'\n'.join(' · '.join(filter(None,[', '.join(v),*k])) for k,v in credit.items())+'\nDogs and cats · pttangent · CC BY-NC 4.0'+'\n','utf8')
    return {'folder':str(folder),'open':'index.html (serve the folder, a file:// page cannot load models)','files':len(jobs)+6,'mb':round(size/1048576,1),'things':len(used),'noncommercial':nc,'credits':'CREDITS.txt'}

def bound(folder,name,part,also,plain=True):
    files,at,body={},0,[]
    for p,real in part.items():b=(folder/real).read_bytes();files[p]=[at,len(b)];at+=len(b);body.append(b)
    head=json.dumps({'files':files,'also':also},separators=(',',':')).encode();whole=len(head).to_bytes(4,'little')+head+b''.join(body)
    if plain:(folder/(name+'.bin')).write_bytes(whole)
    (folder/(name+'.js')).write_text('dollhousePack('+json.dumps(name)+',"'+base64.b64encode(whole).decode()+'")\n','utf8')

def stamp(page,scripts):
    # A browser keeps files by their address. After an update it would draw the new page with an old style sheet, so every file says which version it is.
    v=hashlib.sha1(b''.join((page/f).read_bytes() for f in [*sorted(scripts),'style.css','together.css','waiting.js','pack.bin'])).hexdigest()[:10]
    html=(page/'index.html').read_text('utf8');at=html.index('<script type="importmap">')+25;end=html.index('</script>',at)
    names={'./'+f:f'./{f}?v={v}' for f in scripts}|{'three':'./vendor/three.module.js?v='+v}|{'three/addons/'+f[11:]:f'./{f}?v={v}' for f in scripts if f.startswith('vendor/jsm/')}
    html=html[:at]+json.dumps({'imports':{**json.loads(html[at:end])['imports'],**names}},separators=(',',':'))+html[end:]
    html=re.sub(r'((?:src|href)="\./(?:[\w./-]+\.(?:js|css)|pack\.bin))"',rf'\1?v={v}"',html).replace(' data-pack ',f' data-pack="{v}" ',1)
    (page/'index.html').write_text(html,'utf8')

def backend(source,house,folder,add,layouts):
    if folder.exists() and any(folder.iterdir()):raise SystemExit(f'{folder} is not empty. Choose a new folder.')
    # Anyone may choose any animal, and there is no drawer to take furniture from: nothing has to come from the web later
    out=space(source,house,folder/'page',add,'only',True,[],False,layouts);page=folder/'page'
    # Everything the rules need, and nothing that draws
    need,open_={},['web/core/residents.js']
    while open_:
        p=open_.pop()
        if p in need:continue
        need[p]=source.read(p).decode('utf8');here=p.rsplit('/',1)[0]
        for ref in re.findall(r'''from\s*['"](\.[^'"]+)['"]''',need[p]):
            parts=here.split('/')
            for x in ref.split('/'):
                if x=='..':parts.pop()
                elif x!='.':parts.append(x)
            open_.append(safe('/'.join(parts)))
    put=lambda p,t:((folder/p).parent.mkdir(parents=True,exist_ok=True),(folder/p).write_text(t,'utf8'))
    for p,t in need.items():put('server/src/dollhouse/'+p[len('web/core/'):],t)
    plan=json.loads((page/'plans/studio.json').read_text('utf8'));shelf=json.loads((page/'plans/houses.json').read_text('utf8'))['houses']
    items=[{k:v for k,v in a.items() if not k.startswith(('glb','thumb','kb'))} for a in json.loads((page/'public/catalogue.json').read_text('utf8'))['items']]
    dump=lambda d:json.dumps(d,ensure_ascii=False,separators=(',',':'))
    put('server/src/dollhouse/house.js','// Written by kit/pull.py. The same house as page/plans/studio.json.\nexport const plan='+dump(plan)+'\nexport const items='+dump(items)+'\nexport const layouts='+dump([{'id':h['id'],'name':h.get('name') or h['zh'],'words':h.get('words') if isinstance(h.get('words'),str) else (h.get('words') or {}).get('zh',''),'plan':json.loads((page/h['plan']).read_text('utf8'))} for h in shelf])+'\n')
    for f in ('actions.ts','schema.ts','identity.ts'):put('server/src/'+f,source.read('kit/space/'+f).decode('utf8'))
    put('client/src/bridge.ts',source.read('kit/space/bridge.ts').decode('utf8'));put('README.md',source.read('kit/space/README.md').decode('utf8'))
    html=(page/'index.html').read_text('utf8');(page/'index.html').write_text(html.replace('<html ','<html data-space ',1),'utf8')
    return {**out,'folder':str(folder),'open':'README.md','server':len(need)+4}

def main():
    p=argparse.ArgumentParser(description=__doc__,formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--from',dest='source',default=str(HERE) if (HERE/'kit/houses.json').exists() and (HERE/P).exists() else SOURCE,help='another address or a folder with the repository')
    c=p.add_subparsers(dest='cmd',required=True);c.add_parser('houses')
    f=c.add_parser('find');f.add_argument('words',nargs='*');[f.add_argument('--'+k) for k in ('category','room','mount','does')];f.add_argument('--free',action='store_true',help='only CC0');f.add_argument('--limit',type=int,default=20)
    s=c.add_parser('space');s.add_argument('house');s.add_argument('folder',type=Path);s.add_argument('--add',default='');s.add_argument('--catalogue',choices=['near','only'],default='near');s.add_argument('--layout',action='append',default=[]);s.add_argument('--backend',action='store_true');s.add_argument('--no-building',action='store_true');s.add_argument('--people',action='store_true');s.add_argument('--resident',action='append',default=[])
    m=c.add_parser('models');m.add_argument('house')
    i=c.add_parser('item');i.add_argument('id');i.add_argument('folder',type=Path)
    a=p.parse_args();source=Source(a.source)
    if a.cmd=='houses':out=[{k:h[k] for k in ('n','id','zh','for','style','ping','floors','offers','picture')} for h in source.json('kit/houses.json')['houses']]
    elif a.cmd=='find':
        words=[w.lower() for w in a.words]
        def fits(t):
            text=' '.join([t['id'],t['zh'],t['en'],t['category'],*t['styles']]).lower()
            return all(w in text for w in words) and (not a.category or t['category']==a.category) and (not a.room or a.room in t['rooms']) and (not a.mount or t['mount']==a.mount) and (not a.does or a.does in t.get('does',[])) and not (a.free and t.get('noncommercial'))
        out=[{k:t[k] for k in ('id','zh','en','size','mount','seats','does','licence','kb') if k in t} for t in source.json('kit/items.json')['items'] if fits(t)][:a.limit]
    elif a.cmd=='item':
        t=next((t for t in source.json('kit/items.json')['items'] if t['id']==a.id),None) or sys.exit('No such thing: '+a.id)
        a.folder.mkdir(parents=True,exist_ok=True);fetch(source,{P+t['glb']:a.id+'.glb',P+t['thumb']:a.id+'.webp'},a.folder);(a.folder/(a.id+'.json')).write_text(json.dumps(t,ensure_ascii=False,indent=1),'utf8');out={'folder':str(a.folder),'licence':t['licence']}
    elif a.cmd=='models':
        # Always from the web: the copy on this computer is the one that lacks them
        far=Source(SOURCE if not source.web else a.source);plan=json.loads(Path(a.house).read_text('utf8'));base=HERE if (HERE/P/'catalogue.json').exists() else sys.exit('Run it inside the repository: web/public/catalogue.json is not here.')
        lib={t['id']:t for t in json.loads((base/P/'catalogue.json').read_text('utf8'))['items']};used={i['asset'] for i in plan.get('items',[])};strange=sorted(used-set(lib))
        if strange:sys.exit('Not in the catalogue: '+', '.join(strange))
        jobs={P+lib[i]['glb']:P+lib[i]['glb'] for i in sorted(used) if not (base/P/lib[i]['glb']).exists()};size=fetch(far,jobs,base);out={'fetched':len(jobs),'mb':round(size/1048576,1),'things':len(used)}
    elif a.backend:
        if a.resident:raise SystemExit('With --backend nobody is put there beforehand: everyone moves in through addMyResident.')
        out=backend(source,a.house,a.folder,[x for x in a.add.split(',') if x],a.layout)
    else:out=space(source,a.house,a.folder,[x for x in a.add.split(',') if x],a.catalogue,a.people,a.resident,not a.no_building,a.layout)
    if isinstance(out,list):print('\n'.join(json.dumps(o,ensure_ascii=False) for o in out))
    else:print(json.dumps(out,ensure_ascii=False,indent=1))
if __name__=='__main__':main()
