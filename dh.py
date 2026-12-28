#!/usr/bin/env python3
"""Check, describe and bake a doll-house. Exit 1 for failed checks/jobs, 2 for input errors."""
import argparse
import base64
import hashlib
import http.client
import json
from pathlib import Path
import subprocess
import os
import tempfile
import sys
import time
import webbrowser
import zipfile

from server import houses, tools
from server.jobs import Queue, DONE
from server.core import core, catalogue, query
from server.package import ROOT, LIMIT, QUALITY, TARGET, parse, require


def read_plan(path):
    require(path.stat().st_size<=4*1024**2,'Plan exceeds 4 MB')
    plan = parse(path.read_bytes())
    require(isinstance(plan,dict) and isinstance(plan.get('rooms'),list),'Expected a plan with rooms')
    return core('normalize',plan)


def save(path, plan, new=False):
    if 'rooms' in plan:
        plan = dict(plan, **tools.rights(plan))
    if new:
        require(not path.exists(),'Plan already exists')
    with tempfile.NamedTemporaryFile('w',dir=path.parent,delete=False,encoding='utf-8') as f:
        json.dump(plan,f,ensure_ascii=False,indent=2)
        f.write('\n')
    try:
        if new:
            os.link(f.name,path)
        else:
            Path(f.name).replace(path)
    finally:
        Path(f.name).unlink(missing_ok=True)


def add(plan,args):
    req = parse(args.asset) if args.asset.lstrip().startswith('{') else {'asset':args.asset}
    require(isinstance(req,dict),'Expected an asset id or JSON object')
    cmd = req.pop('cmd','add')
    bucket = {'room':'rooms','opening':'openings','stairs':'stairs','level':'levels','add':'items'}
    require(cmd in bucket,'Use add, room, opening, stairs or level')
    if cmd=='add':
        for k in ('room','id','on','beside','facing','side','against','along','gap','height','at','yaw','u','v','tint'):
            if getattr(args,k) is not None:
                req[k] = getattr(args,k)
        for k in ('centre','hang'):
            if getattr(args,k):
                req[k] = True
        if 'at' not in req:
            placed = core('place',plan,req)
            require('at' in placed,placed.get('reason','No placement found'))
            req.update(placed)
        if not req.get('room'):
            ref = next((it for it in plan['items'] if it['id'] in [req.get(k) for k in ('on','beside','facing')]),None)
            if ref:
                req['room'] = ref['room']
        req = {k:req[k] for k in ('asset','id','room','at','yaw','on','on_state','tint') if k in req}
    plan[bucket[cmd]].append(req)
    plan = core('normalize',plan)
    if cmd=='add':
        item = plan['items'][-1]
        problems = core('check',plan)
        for issue in problems:
            if issue['level']=='error' and item['id'] in issue['ids']:
                raise ValueError(issue['message']['en'])
    return plan


def report(result):
    """What was built, what moved and why, what found no place, what is still wrong."""
    lines = [f"{len(result['plan']['rooms'])} rooms, {len(result['plan']['items'])} things"]
    lines += ['moved  '+(x if isinstance(x,str) else f"{x['id']}{' by '+str(x['by'])+' cm' if 'by' in x else ''}: {x['why']}")
              for x in result.get('notes',[])+result.get('moved',[])]
    lines += [f"no room  {x['item']}: {x['why']}" for x in result.get('unplaced',[])]
    lines += [f"{p['level']}  {p['code']}  {p['message']['en']}" for p in result['problems']]
    return '\n'.join(lines)


def request(path):
    require(path.stat().st_size <= LIMIT, 'File exceeds 80 MB')
    if path.suffix.lower() == '.zip':
        # Never extract a browser download or accept its code, paths or assets.
        with zipfile.ZipFile(path) as z:
            require(sum(x.file_size for x in z.infolist()) <= LIMIT, 'Unpacked data exceeds 80 MB')
            for key in ('bake.json', 'request.json', 'input.json'):
                if key in z.namelist():
                    body = parse(z.read(key))
                    if isinstance(body, dict) and 'plan' in body and 'shell' in body:
                        return body
            require('plan.json' in z.namelist(), 'Missing plan.json in bake.zip')
            plan = parse(z.read('plan.json'))
            if 'shell.json' in z.namelist():
                return dict(plan=plan, shell=parse(z.read('shell.json')))
    else:
        plan = parse(path.read_bytes())
    plan = core('normalize', plan)
    return dict(plan=plan, shell=core('shell', plan))


def wait_for(queue, jid):
    while True:
        j = queue.get(jid)
        require(j, 'Job deleted')
        if j['state'] in DONE:
            return j
        lane = '5090' if j['target'] == '5090' else 'local'
        if not queue.run_one(lane) and not (j['target']=='auto' and queue.run_one('5090')):
            time.sleep(.5)


def line(j):
    return f"{j['id']}  {j['state']}  {j['progress']:.0%}  {j['seconds']}s  {j['note']}"


def ensure_server(port):
    def running():
        conn = http.client.HTTPConnection('127.0.0.1',port,timeout=2)
        try:
            conn.request('GET','/.well-known/mcp.json')
            response = conn.getresponse()
            require(response.status==200 and json.loads(response.read(4096)).get('name')=='dollhouse-builder',
                    'Port in use. Pick another with --port.')
            return True
        except ConnectionRefusedError:
            return False
        finally:
            conn.close()
    if running():
        return
    process = subprocess.Popen([sys.executable,'-B',str(ROOT/'serve.py'),'--port',str(port)],
                               cwd=ROOT,start_new_session=True,stdin=subprocess.DEVNULL,
                               stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    for _ in range(80):
        time.sleep(.05)
        if running():
            return
        if process.poll() is not None:
            break
    raise ValueError('Could not start serve.py. Check --port and try again.')


def fingerprint(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def exchange(args):
    path = args.file
    note = path.with_name('.'+path.name+'.live')
    state = parse(note.read_bytes()) if note.exists() else {}
    db = houses.store
    if args.cmd=='open':
        ensure_server(args.port)
        if not state or state['digest']!=fingerprint(path):
            plan = read_plan(path)
            row = db.commit(plan,key=state.get('id'),expected=state.get('revision'))
            save(note,dict(id=row['id'],revision=row['revision'],digest=fingerprint(path)))
        else:
            row = db.get(state['id'])
        result = tools.info(row,f'http://127.0.0.1:{args.port}')
        if not args.no_browser:
            webbrowser.open(result['link'])
        return result,result['link']
    require(state,'Open this file with dh.py open first.')
    row = db.get(state['id'])
    out = args.out or path
    if out.resolve()==path.resolve():
        require(state['digest']==fingerprint(path),'Local file changed. Use read --out another.json to compare.')
        save(path,row['plan'])
        save(note,dict(id=row['id'],revision=row['revision'],digest=fingerprint(path)))
    else:
        save(out,row['plan'],new=True)
    placed = [i['id'] for field in ('rooms','openings','stairs','items','points') for i in row['plan'].get(field, [])
              if i.get('by')=='human']
    return dict(file=str(out),id=row['id'],revision=row['revision'],human=placed,plan=row['plan']), (
        f"{out} · revision {row['revision']} · human: "+(', '.join(placed) or '—'))


def cli(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    machine = '--json' in argv
    if machine:
        argv.remove('--json')
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--json', action='store_true', help='machine-readable output, also after command')
    commands = parser.add_subparsers(dest='cmd', required=True)
    commands.add_parser('mcp', help='Talk MCP over stdin and stdout')
    commands.add_parser('answer',help='Find a handbook answer and picture').add_argument('question')
    build = commands.add_parser('build',help='Turn a draft in plain relations into a checked house')
    build.add_argument('draft',type=Path)
    build.add_argument('--out',type=Path,default=Path('house.json'))
    build.add_argument('--again',action='store_true',help='replace the house made from an earlier draft')
    repair = commands.add_parser('mend',help='Repair small slips: walls, tops, doors that do not fit')
    repair.add_argument('file',type=Path,nargs='?',default=Path('house.json'))
    show = commands.add_parser('houses',help='List the show houses, or copy one with its draft')
    show.add_argument('house',nargs='?')
    show.add_argument('--out',type=Path,default=Path('house.json'))
    commands.add_parser('catalogue-short',help='Regenerate web/catalogue-short.txt')
    for action in ('open','read','render'):
        cmd = commands.add_parser(action)
        cmd.add_argument('file',type=Path,nargs='?',default=Path('house.json'))
        if action=='open':
            cmd.add_argument('--port',type=int,default=5190)
            cmd.add_argument('--no-browser',action='store_true')
        else:
            cmd.add_argument('--out',type=Path)
        if action=='render':
            cmd.add_argument('--view',default='dollhouse',help='top, dollhouse or a room id')
    search = commands.add_parser('catalogue')
    for k in ('q','category','room','licence','mount'):
        search.add_argument('--'+k)
    search.add_argument('--limit', type=int, default=30)
    take = commands.add_parser('export')
    take.add_argument('id')
    take.add_argument('folder',type=Path)
    for action in ('new','add','suggest','check','describe','resolve','bake','photo'):
        cmd = commands.add_parser(action)
        if action in ('check','describe'):
            cmd.add_argument('file',type=Path,nargs='?',default=Path('house.json'))
        elif action!='new':
            cmd.add_argument('file', type=Path)
        if action=='new':
            cmd.add_argument('sentence',help='A .json path for a blank room. A sentence gives only a rough guess: better write a draft and use build')
            cmd.add_argument('--out',type=Path)
            cmd.add_argument('--room',default='living')
            cmd.add_argument('--name',default='My house')
            cmd.add_argument('--use',default='living')
            cmd.add_argument('--width',type=float,default=5)
            cmd.add_argument('--depth',type=float,default=4)
        if action=='add':
            cmd.add_argument('asset',help='Catalogue id or JSON command')
            for k in ('room','id','on','beside','facing','side','against','along','tint'):
                cmd.add_argument('--'+k)
            for k in ('gap','height','yaw','u','v'):
                cmd.add_argument('--'+k,type=float)
            cmd.add_argument('--at',nargs=3,type=float)
            cmd.add_argument('--centre',action='store_true')
            cmd.add_argument('--hang',action='store_true')
        if action=='suggest':
            cmd.add_argument('--room',required=True)
            cmd.add_argument('--style',default='any')
            cmd.add_argument('--people',type=int,default=1)
            cmd.add_argument('--budget',type=int)
            cmd.add_argument('--apply',action='store_true')
        if action=='photo':
            cmd.add_argument('--room',default='dollhouse')
            cmd.add_argument('--eye',nargs=3,type=float)
            cmd.add_argument('--at',nargs=3,type=float)
            cmd.add_argument('--fov',type=float,default=58)
            cmd.add_argument('--width',type=int,default=1600)
            cmd.add_argument('--height',type=int,default=1000)
            cmd.add_argument('--hour',type=float)
            cmd.add_argument('--out',type=Path,required=True)
        if action in ('bake','photo'):
            cmd.add_argument('--quality', choices=QUALITY)
            cmd.add_argument('--target', choices=(*TARGET,'fake'))
            cmd.add_argument('--wait', action='store_true')
    commands.add_parser('status').add_argument('id',nargs='?')
    serve = commands.add_parser('serve')
    serve.add_argument('--port', type=int, default=5190)
    serve.add_argument('--open', action='store_true')
    args = parser.parse_args(argv)
    code = 0
    try:
        if args.cmd=='mcp':
            from server.mcp import stdio
            stdio()
            return 0
        if args.cmd == 'serve':
            from serve import main
            main(['--port', str(args.port)] + (['--open'] if args.open else []), json_output=machine)
            return 0
        if args.cmd=='answer':
            result,pictures = tools.answer_person(args.question)
            if result['matched']:
                display = '\n\n'.join('\n'.join(filter(None, [
                    x['question'], x['answer'], 'handbook/'+x['picture'] if 'image' in x else '', x['offer']
                ])) for x in result['answers'])
            else:
                display = '\n'.join([result['message'], *result['nearest']])
            result['images'] = pictures
        elif args.cmd=='catalogue-short':
            (ROOT/'web/catalogue-short.txt').write_text(tools.short_catalogue(), encoding='utf8')
            result,display = {'file':'web/catalogue-short.txt'},'web/catalogue-short.txt'
        elif args.cmd=='build':
            require(args.again or not args.out.exists(),'Plan already exists. Use --again or --out another.json.')
            require(args.draft.resolve()!=args.out.resolve(),'Keep the draft and the house in two files.')
            result = tools.worker.call('build',args=dict(draft=parse(args.draft.read_bytes())),timeout=60)
            if args.out.exists():
                mine = [i['id'] for f in ('rooms','openings','stairs','items') for i in read_plan(args.out).get(f,[]) if i.get('by')=='human']
                require(not mine,'A person has placed '+', '.join(mine[:8])+'. Edit that house, or use --out another.json.')
            save(args.out,result['plan'])
            code = int(bool(result['unplaced']) or any(p['level']=='error' for p in result['problems']))
            display = str(args.out)+'\n'+report(result)
        elif args.cmd=='mend':
            result = tools.worker.call('mend',plan=read_plan(args.file))
            save(args.file,result['plan'])
            code = int(any(p['level']=='error' for p in result['problems']))
            display = report(result)
        elif args.cmd=='houses':
            result = tools.worker.call('houses',args=dict(house=args.house) if args.house else {})
            if args.house:
                note = args.out.with_suffix('.draft.json')
                require(not args.out.exists() and not note.exists(),'Plan already exists. Use --out another.json.')
                save(args.out,result['plan'],new=True)
                note.write_bytes((ROOT/'examples/houses'/(args.house+'.json')).read_bytes())
                display = f'{args.out}\n{note}  what an agent wrote to build it'
            else:
                display = '\n'.join(f"{h['id']:15} {h['en']} · {h['area']} m² · {h['floors']} floor{'s' if h['floors']>1 else ''} · {h['words']['en']}" for h in result['houses'])
        elif args.cmd in ('open','read'):
            result,display = exchange(args)
        elif args.cmd=='render':
            plan = read_plan(args.file)
            require(args.view in ('top','dollhouse',*(r['id'] for r in plan['rooms'])), 'Choose top, dollhouse or a room id')
            out = args.out or args.file.with_suffix('.png')
            require(out.resolve()!=args.file.resolve() and out.suffix.lower()=='.png','Choose a .png output')
            raw = tools.worker.call('preview',plan=plan,args=dict(view=args.view))
            houses.atomic(out,base64.b64decode(raw))
            result,display = dict(file=str(out),**tools.rights(plan)),str(out)
        elif args.cmd=='catalogue':
            result = catalogue({k:v for k,v in vars(args).items() if k not in ('cmd','json') and v is not None})
            display = '\n'.join(f"{a['id']}  {a['en']}  {a['mount']}  {a['size']}  {a['licence']}" for a in result['items'])
        elif args.cmd=='new' and (args.out or not args.sentence.lower().endswith('.json')):
            out = args.out or Path('house.json')
            require(not out.exists(), 'Plan already exists. Use --out another.json.')
            require(args.sentence.strip(), 'Describe the home in a sentence.')
            brief = dict(needs=[args.sentence])
            option = tools.worker.call('options',brief=brief,args=dict(count=1))['options'][0]
            result = option['plan']
            save(out,result,new=True)
            display = str(out)+'\nA rough guess. For a home that fits the person, write a draft: python3 dh.py houses, then python3 dh.py build draft.json'
        elif args.cmd=='new':
            args.file = Path(args.sentence)
            w,d = args.width,args.depth
            require(0<w<=1000 and 0<d<=1000,'Use positive room dimensions in metres')
            result = core('normalize',dict(name=args.name,rooms=[dict(id=args.room,use=args.use,
                          poly=[[0,0],[w,0],[w,d],[0,d]])]))
            save(args.file,result,new=True)
            display = str(args.file)
        elif args.cmd=='add':
            result = add(read_plan(args.file),args)
            save(args.file,result)
            display = core('describe',result)
        elif args.cmd=='suggest':
            plan = read_plan(args.file)
            req = dict(room=args.room,style=args.style,people=args.people,plan=plan)
            if args.budget is not None:
                req['budget'] = args.budget
            result = query('suggest',req)
            code = int('reason' in result)
            if args.apply and not code:
                plan['items'].extend({k:v for k,v in c.items() if k!='cmd'} for c in result['commands'])
                save(args.file,core('normalize',plan))
            display = json.dumps(result,ensure_ascii=False,indent=2)
        elif args.cmd=='export':
            from server.export import export
            result = export(Queue(),args.id,args.folder)
            display = result['folder']+'\n'+result['zip']
        elif args.cmd in ('check','describe','resolve'):
            require(args.file.stat().st_size <= LIMIT, 'Plan too large')
            result = core(args.cmd,read_plan(args.file))
            if args.cmd == 'check':
                code = int(any(p['level']=='error' for p in result))
                display = '\n'.join(f"{p['level']} {p['code']} {p['message']['en']}" for p in result) or 'OK'
            else:
                display = result
        elif args.cmd in ('bake','photo'):
            body = request(args.file)
            if args.target:
                body['target'] = args.target
            if args.quality:
                body['quality'] = args.quality
            q = Queue()
            photo = args.cmd=='photo'
            if photo:
                require(args.file.resolve()!=args.out.resolve(), 'Choose a separate output file')
                require(bool(args.eye)==bool(args.at),'Use --eye and --at together')
                view = dict(eye=args.eye,at=args.at,fov=args.fov) if args.eye else args.room
                body.update(view=view,width=args.width,height=args.height)
                if args.hour is not None:
                    body['hour'] = args.hour
            jid = q.enqueue(body,render=photo)
            if args.wait or photo:
                result = wait_for(q, jid)
                code = int(result['state']=='failed')
                display = line(result)
                if not code and photo:
                    houses.atomic(args.out,(q.out/jid/'photo.webp').read_bytes())
                    result['out'] = display = str(args.out)
                elif not code:
                    display += '\n'+str(q.out/jid/'bake.json')
            else:
                subprocess.Popen([sys.executable, str(ROOT/'dh.py'), '_wait', jid], cwd=ROOT,
                                 stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                 stdin=subprocess.DEVNULL, start_new_session=True)
                result,display = {'id':jid}, jid
        else:
            q = Queue()
            if args.id:
                result = q.get(args.id)
                require(result, 'Unknown bake id')
                code = int(result['state']=='failed')
                display = line(result)
            else:
                result = q.list()
                display = '\n'.join(map(line,result)) or 'No bakes'
        print(json.dumps(result,ensure_ascii=False) if machine else display)
        return code
    except (OSError, ValueError, TypeError, KeyError, OverflowError, RecursionError,
            zipfile.BadZipFile, RuntimeError) as exc:
        if isinstance(exc,FileNotFoundError) and exc.filename=='node':
            exc = ValueError('Install Node.js 22 or newer to run the shared JavaScript core.')
        if machine:
            print(json.dumps({'error':str(exc)}))
        else:
            print('dh:',exc,file=sys.stderr)
        return 2


if __name__ == '__main__':
    if len(sys.argv)==3 and sys.argv[1]=='_wait':
        wait_for(Queue(),sys.argv[2])
    else:
        sys.exit(cli())
