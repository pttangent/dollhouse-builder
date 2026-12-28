"""Bounded, data-only calls to the same geometry code used by the editor."""
import json
import subprocess
import threading

from .package import ROOT, PUBLIC, parse, require, ident, label, number

CLI = ROOT / 'web/core/cli.mjs'
SLOTS = threading.BoundedSemaphore(3)
ACTIONS = ('check','describe','resolve','suggest')


def core(action, plan, options=None):
    require(action in (*ACTIONS,'place','normalize','shell','hash'), 'Unknown core action')
    require(isinstance(plan,dict), 'Expected a plan object')
    for name,limit in [('rooms',512),('levels',32),('items',1024),('openings',2048),('stairs',128),('points',4096)]:
        records = plan.get(name,[])
        require(isinstance(records,list) and len(records)<=limit and
                all(isinstance(r,dict) for r in records), 'Invalid '+name)
    for room in plan.get('rooms',[]):
        require(isinstance(room.get('poly'),list) and len(room['poly'])<=1024,'Invalid room polygon')
    command = ['node','--max-old-space-size=384',str(CLI),action,'-']
    payload = plan
    if options is not None:
        payload = dict(plan=plan,request=options)
        if "'"+action+"'" not in CLI.read_text(encoding='utf-8'):
            # Older cli.mjs versions only expose the two-argument operations.
            command = ['node','--max-old-space-size=384','--input-type=module','-e',"""
                import {readFileSync} from 'node:fs'
                import * as core from './web/core/index.js'
                const {plan,request}=JSON.parse(readFileSync(0,'utf8'))
                const catalogue=JSON.parse(readFileSync('./web/public/catalogue.json','utf8'))
                console.log(JSON.stringify(core[process.argv[1]](plan,catalogue,request)))
            """,action]
    data = json.dumps(payload,allow_nan=False,ensure_ascii=False).encode()
    require(len(data)<=4*1024**2,'Plan exceeds 4 MB')
    require(SLOTS.acquire(timeout=2),'Core is busy. Try again shortly.')
    try:
        proc = subprocess.run(command,cwd=ROOT,input=data,capture_output=True,timeout=30 if action=='suggest' else 12)
    except subprocess.TimeoutExpired:
        raise ValueError('Core took too long. Try a smaller plan or suggestion budget.') from None
    finally:
        SLOTS.release()
    if proc.returncode:
        try:
            error = parse(proc.stderr)
        except ValueError:
            raise ValueError('Node could not run web/core/cli.mjs') from None
        raise ValueError(f"{error.get('path','plan')} · {error['message']}")
    return parse(proc.stdout)


def catalogue(filters, public=PUBLIC):
    for k,v in filters.items():
        require(k in ('q','category','room','licence','mount','limit') and
                (k=='limit' or label(v,120)), 'Invalid catalogue filter')
    limit = int(filters.get('limit',1000))
    require(1<=limit<=1000,'Limit must be 1 to 1000')
    matches = []
    for a in parse((public/'catalogue.json').read_bytes())['items']:
        if any(k in filters and filters[k].casefold()!=str(a.get(k,'')).casefold()
               for k in ('category','mount','licence')):
            continue
        if 'room' in filters and filters['room'] not in a.get('rooms',[]):
            continue
        text = ' '.join([a['id'],a.get('zh',''),a.get('en',''),a.get('category',''),*a.get('tags',[])]).casefold()
        if all(word in text for word in filters.get('q','').casefold().split()):
            matches.append(a)
    return dict(items=matches[:limit],total=len(matches))


def query(action, body):
    require(isinstance(body,dict),'Expected {plan} or a plan')
    plan = core('normalize',body.get('plan',body))
    if action=='suggest':
        req = body.get('request',body)
        require(isinstance(req,dict) and ident(req.get('room')),'Supply a room id')
        require(req.get('style','any') in ('any','modern','warm','vintage'), 'Invalid style')
        for k,limit in (('budget',120),('people',32)):
            require(type(req.get(k,1)) is int and number(req.get(k,1),1,limit),'Invalid '+k)
        require(req.get('licence','any') in ('any','CC0'),'Invalid licence')
        return core('suggest',plan,{k:req[k] for k in ('room','style','people','budget','licence') if k in req})
    result = core(action,plan)
    if action=='resolve':
        return result
    return {'problems' if action=='check' else 'description':result}
