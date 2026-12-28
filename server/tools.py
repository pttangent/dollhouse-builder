"""Model-facing tools. All geometry, design decisions and editor commands run in core."""
import atexit
import base64
import functools
import json
import os
import re
import selectors
import subprocess
import threading
import time
from pathlib import Path

from . import houses
from .credits import credits, manifest
from .houses import Error, encode
from .package import ROOT, PUBLIC


class Worker:
    """One request in flight. The deadline covers both pipe directions."""
    def __init__(self, script=ROOT/'examples/node/worker.mjs', *args):
        self.command = ['node', '--max-old-space-size=512', str(script), *map(str, args)]
        self.guard = threading.Lock()
        self.process = None

    def close(self):
        proc, self.process = self.process, None
        if proc:
            proc.kill()
            proc.wait()
            proc.stdin.close()
            proc.stdout.close()

    def why(self):
        """Name what is missing. A partial checkout fails here first."""
        script = Path(self.command[2])
        missing = [p for p in (script, ROOT/'web/core/index.js', ROOT/'web/core/design/index.js', ROOT/'web/agent.js',
                               PUBLIC/'catalogue.json', PUBLIC/'finishes.json') if not p.exists()]
        if not missing:
            try:
                run = subprocess.run(self.command, cwd=ROOT, input=b'', capture_output=True, timeout=10)
                text = run.stderr.decode(errors='replace')
                found = re.search(r"Cannot find (?:module|package) '([^']+)'", text)
                if found:
                    missing = [Path(found[1])]
                elif run.returncode:
                    line = next((x for x in text.splitlines() if re.match(r'\w*Error', x)), 'Node stopped')
                    return 'Worker stopped: ' + line.replace(str(ROOT)+'/', '')[:300]
            except (OSError, subprocess.TimeoutExpired):
                pass
        if missing:
            names = ', '.join(str(p.relative_to(ROOT)) if p.is_relative_to(ROOT) else str(p) for p in missing)
            return (f'Missing: {names}. This copy of the builder is incomplete. '
                    'It needs dh.py, server/, web/, examples/node/ and handbook/.')
        return 'Worker stopped while working on this house. Run dh.py check on it, then retry.'

    def _exchange(self, raw, deadline):
        if self.process is None or self.process.poll() is not None:
            self.close()
            self.process = subprocess.Popen(self.command, cwd=ROOT, bufsize=0,
                                            stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                            stderr=subprocess.DEVNULL)
        proc = self.process
        answer = bytearray()
        with selectors.DefaultSelector() as events:
            os.set_blocking(proc.stdin.fileno(), False)
            os.set_blocking(proc.stdout.fileno(), False)
            events.register(proc.stdin, selectors.EVENT_WRITE)
            sent = 0
            while True:
                left = deadline - time.monotonic()
                if left <= 0 or not events.select(left):
                    raise TimeoutError
                if sent < len(raw):
                    sent += os.write(proc.stdin.fileno(), memoryview(raw)[sent:])
                    if sent == len(raw):
                        events.unregister(proc.stdin)
                        events.register(proc.stdout, selectors.EVENT_READ)
                else:
                    chunk = os.read(proc.stdout.fileno(), 65536)
                    if not chunk or len(answer) + len(chunk) > 96*1024**2:
                        raise OSError
                    answer.extend(chunk)
                    if chunk.endswith(b'\n'):
                        return json.loads(answer)

    def call(self, op, *, timeout=None, **params):
        timeout = timeout or (60 if op in ('options', 'mix', 'revise') else 15)
        if not self.guard.acquire(timeout=timeout):
            raise Error(503, 'Design worker busy. Retry shortly.')
        try:
            try:
                response = self._exchange(encode(dict(op=op, **params))+b'\n', time.monotonic()+timeout)
            except FileNotFoundError:
                raise Error(503, 'This operation runs the shared JavaScript core. Install Node.js 22 or newer and retry.') from None
            except (OSError, ValueError, RecursionError) as exc:
                self.close()
                message = 'Worker timed out. Try a smaller plan.' if isinstance(exc, TimeoutError) else (
                    self.why())
                raise Error(503, message) from None
            if 'error' in response:
                raise Error(400, response.pop('error'), **response)
            return response['result']
        finally:
            self.guard.release()


worker = Worker()
atexit.register(worker.close)


@functools.lru_cache(maxsize=2)
def _library(stamps):
    catalogue = json.loads((PUBLIC/'catalogue.json').read_bytes())
    finishes = json.loads((PUBLIC/'finishes.json').read_bytes())
    return {a['id']: a for a in catalogue['items'] + finishes['finishes']}


def library():
    return _library(tuple((PUBLIC/file).stat().st_mtime_ns for file in ('catalogue.json', 'finishes.json')))


def rights(plan, licence=None):
    lib = library()
    ids = {i['asset'] for i in plan.get('items', [])}
    ids.update([plan.get('trim'), plan.get('outside', {}).get('ground'), plan.get('outside', {}).get('wall')])
    if plan.get('roof', {}).get('kind', 'none') != 'none':
        ids.add(plan['roof'].get('finish'))
    for r in plan['rooms']:
        ids.update([r.get('floor'), r.get('wall'), r.get('ceiling'), *r.get('walls', {}).values()])
    ids.update(o.get('trim') for o in plan.get('openings', []))
    unknown = {i['asset'] for i in plan.get('items', []) if not lib.get(i['asset'], {}).get('mount')}
    if unknown:
        raise Error(400, 'Unknown assets. Search the catalogue.', ids=sorted(unknown))
    entries = [lib[k] for k in sorted(ids & lib.keys())]
    restricted = [a['id'] for a in entries if a.get('licence') != 'CC0' or a['id'].startswith(('dc-', 'dh-', 'fs-'))]
    if restricted and licence == 'CC0':
        raise Error(400, 'CC0 required. Replace the listed assets.', ids=restricted,
                    commercial=False, credits=credits(entries))
    return manifest(entries)


def obj(props=None, required=(), extra=False, **kw):
    return dict(type='object', properties=props or {}, required=list(required), additionalProperties=extra, **kw)


def array(item, n=64, minimum=0):
    return dict(type='array', items=item, minItems=minimum, maxItems=n)


def enum(*values):
    return dict(type='string', enum=list(values))


def num(lo, hi, kind='number'):
    return dict(type=kind, minimum=lo, maximum=hi)


def either(*options):
    return dict(anyOf=list(options))


TEXT = dict(type='string', maxLength=4096)
NAME = dict(type='string', minLength=1, maxLength=128)
NUMBER = num(-100000, 100000)
BOOL = dict(type='boolean')
FREE = obj(extra=True)
ID = dict(type='string', pattern='^[0-9a-f]{20}$')
REV = num(1, 9007199254740991, 'integer')
HOUR = num(0, 24)
PAIR = array(NUMBER, 2, 2)
XYZ = array(NUMBER, 3, 3)
LICENCE = enum('any', 'CC0')
WEIGHTS = obj({k: num(0, 20) for k in 'openness privacy light storage guests work walking cosiness cooking'.split()})
WISH = obj(dict(who=NAME, text=TEXT), ['text'])
PERSON = obj(dict(id=NAME, name=NAME, kind=enum('adult', 'child', 'baby', 'elder', 'dog', 'cat', 'guest'),
                  notes=array(TEXT), wishes=array(TEXT), weights=WEIGHTS, height=num(.1, 3)), ['kind'])
BRIEF = obj(dict(who=array(PERSON, 32), needs=array(either(TEXT, WISH)), wishes=array(WISH),
                 rooms=array(obj(dict(use=NAME, area=num(1, 1000), must=array(TEXT), near=array(NAME),
                                      light=TEXT), ['use']), 48),
                 size=num(1, 10000), floors=num(1, 2, 'integer'), plot=PAIR,
                 outdoor=enum('balcony', 'terrace', 'garden', 'none'), style=TEXT, colours=array(NAME),
                 avoid=array(TEXT), keep=array(NAME), weights=WEIGHTS, licence=LICENCE,
                 routine=array(obj({'who': NAME, 'from': HOUR, 'to': HOUR, 'does': TEXT, 'room': NAME},
                                   ['from', 'to', 'does'])),
                 climate=obj(dict(lat=num(-90, 90), month=num(1, 12, 'integer'))),
                 shell=obj(dict(outline=array(PAIR, 256, 4), width=NUMBER, depth=NUMBER,
                                windows=array(FREE), entrance=FREE, pipes=array(either(PAIR, FREE)))),
                 seed=num(0, 2147483647, 'integer'), guests=num(0, 32, 'integer')))
EDGE = either(num(0, 1023, 'integer'), enum('north', 'east', 'south', 'west'))
UNIT = num(0, 1)
POSE = dict(room=NAME, asset=NAME, at=either(PAIR, XYZ), yaw=NUMBER, against=EDGE,
            along=either(UNIT, enum('left', 'middle', 'right')), gap=NUMBER, on=NAME, u=UNIT, v=UNIT,
            beside=NAME, side=enum('left', 'right', 'front', 'behind'), facing=NAME, distance=NUMBER,
            centre=BOOL, hang=BOOL, height=NUMBER, on_state=BOOL, tint=dict(type='string', pattern='^#[a-fA-F0-9]{6}$'))
SURFACES = dict(wall=NAME, floor=NAME, ceiling=NAME, walls=obj(extra=NAME))
MODULE = either(NAME, obj(dict(asset=NAME, id=NAME, height=NUMBER, tint=POSE['tint'], on_state=BOOL, corner=BOOL), ['asset']))


def command(cmd, required=(), **props):
    return obj(dict(cmd=enum(cmd), **props), ['cmd', *required])


COMMAND = either(
    command('set', ['plan'], plan=FREE),
    command('room', ['poly'], id=NAME, name=NAME, level=NAME, use=NAME, poly=array(PAIR, 1024, 4),
            open=BOOL, void=BOOL, **SURFACES),
    command('opening', ['room', 'edge', 'at'], room=NAME, id=NAME, edge=EDGE, at=NUMBER, to=NAME,
            kind=enum('door', 'arch', 'window', 'glass', 'double-door', 'sliding', 'french'),
            width=NUMBER, height=NUMBER, open=UNIT, sill=NUMBER, trim=NAME),
    command('stairs', ['at'], **{'id': NAME, 'from': NAME, 'to': NAME, 'at': PAIR, 'yaw': NUMBER, 'width': NUMBER}),
    command('add', ['asset'], id=NAME, **POSE), command('move', ['id'], id=NAME, **POSE),
    command('remove', ['id'], id=NAME), command('finish', ['id'], id=NAME, **SURFACES),
    command('light', hour=HOUR, turn=NUMBER, lat=num(-90, 90), month=num(1, 12, 'integer'),
            cycle=BOOL, lamps=enum('auto', 'manual'), room=NAME, item=NAME, on=BOOL, fit=BOOL,
            dim=either(num(.05, 1), dict(type='null')), warm=either(num(2200, 6500), dict(type='null'))),
    command('render', item=NAME, room=NAME, **{'as': either(enum('real', 'toon', 'paint', 'pencil', 'clay'), dict(type='null'))}),
    command('switch', ['id', 'on'], id=NAME, on=BOOL),
    command('roof', kind=enum('flat', 'none', 'gable', 'shed'), pitch=num(0, 80), overhang=num(0, 5), finish=NAME),
    command('run', ['room', 'against', 'assets'], room=NAME, against=EDGE, assets=array(MODULE, 32, 1),
            upper=array(either(MODULE, dict(type='null')), 32), gap=NUMBER, start=NUMBER,
            **{'from': enum('left', 'right', 'centre')}),
    command('around', ['around', 'asset'], around=NAME, asset=NAME, count=num(1, 32, 'integer'), gap=NUMBER))
COMMANDS = array(COMMAND, 128, 1)
HOUSE = dict(id=ID)
CHANGE = dict(id=ID, revision=REV)
COUNT = num(1, 3, 'integer')
SCHEMAS = {}


def tool(name, description, props, required=(), *, write=False, changes=False, outputs=None, **kw):
    SCHEMAS[name] = dict(name=name, description=description,
                         inputSchema=obj(dict(**props, licence=LICENCE), required, **kw),
                         outputSchema=obj(dict(credits=array(FREE, 4096), commercial=dict(type=['boolean', 'null']),
                                               **(outputs or {})), ['credits', 'commercial'], extra=True),
                         annotations=dict(readOnlyHint=not write, destructiveHint=changes,
                                          idempotentHint=not write, openWorldHint=False))


DRAFT = dict(type='object', description='A house in plain relations. rooms: {id,use,level,box:[west,north,east,south]} or poly, floor, wall, '
             'open for a garden, void for a double height. openings: {room,wall:"south",along,kind,width} or {between:["living","court"],...}. '
             'items: {asset,room,against:"north",along}, {asset,on:"desk",u,v}, {asset,beside:"bed"}, {asset,room,at:[x,z],yaw} or {set,room,against}. '
             'along and at are metres on the plan. See the draft of any show house.')
tool('show_houses', 'Start here. Ten finished homes in different building types: loft, courtyard houses, farmhouse, townhouse, barn and more. '
     'With house, returns its draft: copy it, change it for this person and give it to build_house. With open:true it also opens it for them.',
     dict(house=NAME, open=BOOL), write=True, outputs=dict(houses=array(FREE, 64)))
tool('build_house', 'Main way to make a home. Write a draft for this person and send it. You decide the rooms and what belongs where; '
     'wall thickness, corners, table heights and free spots are worked out. Read notes, unplaced and problems, correct the draft and send again '
     'with the same id and revision. Then use look_at_house before you show it.',
     dict(draft=DRAFT, id=ID, revision=REV), ['draft'], write=True, outputs=dict(notes=array(FREE), unplaced=array(FREE), problems=array(FREE, 65536)))
tool('mend_house', 'Repair small slips in a saved house: things 3 cm inside a wall or above a shelf, doors past a corner. '
     'Says what moved and why. Never moves what a person placed.', dict(**CHANGE), ['id', 'revision'], write=True, changes=True,
     outputs=dict(moved=array(FREE), problems=array(FREE, 65536)))
tool('interview', 'Questions worth asking before you build. Give words verbatim or a partial brief. Ask only useful unanswered questions, '
     'including each resident’s wishes. Metres and m².',
     dict(words=TEXT, brief=BRIEF), anyOf=[{'required': ['words']}, {'required': ['brief']}],
     outputs=dict(brief=FREE, questions=array(FREE, 5), defaults=FREE, understood=FREE))
tool('design_house', 'Only a rough guess by rules, when you cannot write a draft: it does not understand the person as you do. Prefer build_house. Makes three alternatives. Put wishes in who[].wishes or wishes:[{who,text}]. '
     'Show the comparison and link. Ask everyone which layout feels right and why. Wait before choose_option. '
     'Use count:1 only on explicit request. licence:CC0 restricts assets to commercial-friendly choices.',
     dict(words=TEXT, brief=BRIEF, count=COUNT), anyOf=[{'required': ['words']}, {'required': ['brief']}], write=True, outputs=dict(options=array(FREE, 3), link=TEXT, id=ID))
tool('choose_option', 'After a human responds, pass the liked house id and its revision, optionally a disliked sibling id, '
     'because in their words, who and keep (room/area ids). next_round:true proposes three new homes. Otherwise '
     'save this choice and keep its layout. Never infer a choice from a score.',
     dict(liked=ID, revision=REV, disliked=ID, because=TEXT, who=NAME, keep=array(NAME), next_round=BOOL),
     ['liked', 'revision'], write=True, changes=True)
tool('edit_house', 'When asked to change the house, send one batch against revision. Use propose:true to show ghosts before touching human work. Example commands: [{"cmd":"add","asset":"<product id>",'
     '"room":"living","against":"north"}]. x east, y up, z south in metres. Yaw 0 faces south. '
     'Use undo:true alone for one saved step. On conflict read check_house.',
     dict(**CHANGE, commands=COMMANDS, propose=BOOL, undo=dict(type='boolean', const=True)), ['id', 'revision'],
     oneOf=[{'required': ['commands']}, {'required': ['undo']}], write=True, changes=True)
tool('check_house', 'Before discussing a change, read latest revision, room and item ids, a text map, per-person scores and physical problems. '
     'Fix errors before baking. include_plan:true adds the editable JSON.', dict(**HOUSE, include_plan=BOOL), ['id'],
     outputs=dict(revision=REV, summary=TEXT, problems=array(FREE, 65536)))
tool('next_request', 'Listen for the person’s words from the live editor. Poll at least once a minute. '
     'A null request means wait. Answer the returned token with reply_request.', HOUSE, ['id'], write=True)
tool('reply_request', 'Answer next_request with text and/or edits for review. Nothing changes until accepted.',
     dict(**CHANGE, token=NAME, text=TEXT, commands=COMMANDS), ['id', 'revision', 'token'], write=True)
tool('list_houses', 'Find saved house ids, revisions and sibling options. Most recent first. Use check_house to reopen.',
     dict(limit=num(1, 256, 'integer'), offset=num(0, 256, 'integer')), outputs=dict(houses=array(FREE, 256)))
tool('start_house', 'When someone starts fresh, create a blank house or import their plan. Give them the live link.',
     dict(name=NAME, plan=FREE), write=True)
tool('look_at_house', 'Before deciding what to change, show the plan from above and the requested views '
     '(dollhouse or room ids). Pictures follow the order in views.',
     dict(**HOUSE, views=array(NAME, 5), hour=HOUR), ['id'])
tool('search_things', 'When choosing furniture together, find ids by word, function, style, set or maximum '
     '[width,height,depth] in metres. Pass licence CC0 for commercial use.',
     dict(q=TEXT, function=NAME, style=NAME, set=NAME, size=XYZ, mount=NAME, room=NAME,
          limit=num(1, 50, 'integer')))
ROOM = dict(**CHANGE, room=NAME, style=NAME, budget=num(1, 64, 'integer'), people=num(1, 32, 'integer'))
tool('fill_room', 'When asked to furnish a room, show a ghost layout for approval. Use propose:false only '
     'when the person wants it placed now.', dict(**ROOM, propose=BOOL), ['id','revision','room'], write=True, changes=True)
tool('suggest', 'When the person is unsure, propose a room layout or specific commands. Wait for them to accept '
     'or discard on the page.', dict(**ROOM, commands=COMMANDS), ['id','revision'],
     anyOf=[{'required':['commands']}, {'required':['room']}], write=True)
tool('light', 'When deciding where to sit, compare daylight at hours, or give hour and revision to set the clock.',
     dict(**CHANGE, hour=HOUR, hours=array(HOUR, 25, 1)), ['id'], write=True, changes=True)
tool('photo', 'When the person wants a picture, show a room id, top or dollhouse at an optional hour. '
     'Use strip:true to compare five times.', dict(**HOUSE, view=NAME, hour=HOUR, strip=BOOL), ['id'])
tool('export', 'When ready to hand over the house, give the editable file, GLB, live link and required credits.',
     HOUSE, ['id'])
tool('answer_person', 'When someone asks how the builder works, offer a short handbook answer, its picture '
     'and the next thing to try. If unsure, let them choose a nearby question.', dict(question=TEXT), ['question'])


def edit(plan, commands):
    return worker.call('edit', plan=plan, commands=commands)


def matches(value, wanted):
    if isinstance(value, list):
        return any(matches(v, wanted) for v in value)
    return str(value or '').casefold() == wanted.casefold()


def search(args):
    items = []
    for a in library().values():
        if not a.get('mount') or (args.get('licence') == 'CC0' and
                (a.get('licence') != 'CC0' or a['id'].startswith(('dc-', 'dh-', 'fs-')))):
            continue
        if any(k in args and not matches(a.get(field, a.get(k)), args[k])
               for k, field in [('function','function'),('style','styles'),('set','sets'),('mount','mount'),('room','rooms')]):
            continue
        if 'size' in args and any(x > y for x, y in zip(a['size'], args['size'])):
            continue
        if args.get('q','').casefold() not in ' '.join(str(a.get(k,'')) for k in ('id','zh','en','tags','function')).casefold():
            continue
        items.append({k:a[k] for k in ('id','en','zh','function','styles','set','sets','size','mount','licence',
                                       'source','credit','url') if k in a})
    return dict(total=len(items), items=items[:args.get('limit', 20)])


def short_catalogue():
    rows = ['id | name | function | W,H,D (m) | mount']
    for a in library().values():
        if a.get('mount'):
            fn = a.get('function') or [a['category']]
            rows.append('|'.join([a['id'], a['en'], '/'.join(fn) if isinstance(fn, list) else fn,
                                  ','.join(str(x) for x in a['size']), a['mount']]))
    return '\n'.join(rows)+'\n'


def image(raw, mime='image/png'):
    return dict(type='image', mimeType=mime, data=raw if isinstance(raw,str) else base64.b64encode(raw).decode())


HANDBOOK = ROOT/'handbook'


def terms(text):
    tokens = set(re.findall(r'[a-z0-9]+', text.casefold()))
    tokens.difference_update('a an the to do i is are in on can how what my it for of you does where why me this'.split())
    for phrase in re.findall(r'[一-鿿]+', text):
        tokens.update(phrase[i:i+2] for i in range(max(1,len(phrase)-1)))
    return tokens


def answer_person(question):
    path = HANDBOOK/'answers.json'
    if not path.is_file():
        return dict(matched=False, nearest=[], message='Handbook unavailable. Add handbook/answers.json to this checkout.'), []
    rows = json.loads(path.read_bytes())['answers']
    wanted = terms(question)
    zh = bool(re.search('[一-鿿]',question))
    lang = 'zh' if zh else 'en'

    def score(label):
        if question.strip().casefold()==label.casefold():
            return 2
        tokens = terms(label)
        return 2 * len(tokens & wanted) / max(1,len(tokens)+len(wanted))

    def rank(row):
        return max(map(score,row['ask']))

    def title(row):
        local = [s for s in row['ask'] if bool(re.search('[一-鿿]',s))==zh]
        return max(local or row['ask'],key=score)

    rows.sort(key=rank,reverse=True)
    if not rows or rank(rows[0]) < .4:
        return dict(matched=False, message='找不到相符的問題。你想問哪一個？' if zh else
                    'No close match. Which of these questions is closest?',
                    nearest=[title(row) for row in rows[:3]]), []
    hits, images = [], []
    for row in rows[:3]:
        if rank(row) < max(.4,rank(rows[0])*.85):
            break
        offer = row.get('next',{}).get(lang)
        if not offer and 'more' in row:
            offer = '想再聽一點細節嗎？' if zh else 'Would you like a little more detail?'
        hit = dict(row,question=title(row),answer=row['say'][lang],offer=offer or (
            '要一起看看你的房子嗎？' if zh else 'Shall we look at your home together?'))
        pic = row.get('picture')
        if pic:
            file = (HANDBOOK/pic).resolve()
            mime = {'.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg'}.get(file.suffix.lower())
            if mime and HANDBOOK.resolve() in file.parents and file.is_file() and file.stat().st_size <= houses.MAX_SHOT:
                hit.update(image=len(images))
                images.append(image(file.read_bytes(),mime))
        hits.append(hit)
    return dict(matched=True, answers=hits), images


def brief_from(args):
    brief = dict(args.get('brief', {}))
    if 'words' in args:
        brief['needs'] = [*brief.get('needs', []), args['words']]
    if 'licence' in args:
        brief['licence'] = args['licence']
    return brief


def info(row, url):
    result = {k:row[k] for k in ('id','revision','option','idea','gives','costs','unmet','credits','commercial') if k in row}
    result.update(name=row['plan']['name'], link=url+'/?house='+row['id'])
    if row.get('proposal'):
        result.update(pending=True, protected=row['proposal']['protected'])
    return result


def design(db, url, brief, count=3, base=None):
    made = worker.call('options', brief=brief, args=dict(count=count), plan=base and base['plan'])
    rows = made['options']
    if len(rows) != count:
        raise Error(400, 'Too few layouts fit. Try a larger floor area or fewer required rooms.')
    for i,row in enumerate(rows):
        row.update(option=chr(65+i), **rights(row['plan'],brief.get('licence')))
    png = worker.call('comparison', plans=[r['plan'] for r in rows], timeout=60)
    saved = db.group(rows, brief, base and base['id'])
    key = saved[0]['id']
    options = [dict(info(r,url), problems=r['problems']) for r in saved]
    return dict(id=key, link=url+'/api/houses/'+key+'/comparison.png', options=options,
                comparisons=made['comparisons'], question='Which layout feels right, and why?' if count>1 else 'What would you change?',
                credits=[g for r in saved for g in r['credits']], commercial=all(r['commercial'] for r in saved)), [image(png)]


def call(name, args, db=None, url='http://127.0.0.1:5190'):
    db = db or houses.store
    if name in ('next_request','reply_request'):
        return db.message(args['id'], name, args), []
    if name == 'answer_person':
        return answer_person(args['question'])
    if name == 'list_houses':
        i = args.get('offset', 0)
        return dict(houses=db.list()[i:i+args.get('limit',20)]), []
    if name == 'search_things':
        found = search(args)
        return dict(found, **manifest(found['items'])), []
    if name == 'show_houses':
        found = worker.call('houses', args=dict(house=args['house']) if 'house' in args else {})
        if 'house' not in args:
            return found, []
        plan = found.pop('plan')
        if args.get('open'):
            found.update(info(db.commit(plan),url))
        return found, []
    if name == 'build_house':
        if ('id' in args) != ('revision' in args):
            raise Error(400, 'Send id and revision together to replace an earlier build.')
        made = worker.call('build', args=dict(draft=args['draft']), brief=dict(licence=args.get('licence')) if args.get('licence') else {}, timeout=60)
        if 'id' in args:
            row = db.get(args['id'], args['revision'])
            mine = [i['id'] for f in ('rooms','openings','stairs','items') for i in row['plan'].get(f,[]) if i.get('by')=='human']
            if mine:
                raise Error(409, 'A person has placed '+', '.join(mine[:8])+'. Use edit_house, or build a new house without id.')
            row = db.commit(made['plan'], key=args['id'], expected=args['revision'], brief=dict(row['brief']))
        else:
            row = db.commit(made['plan'])
        return dict(info(row,url), **{k:made[k] for k in ('notes','unplaced','problems','summary')}), []
    if name == 'interview':
        return worker.call('interview', brief=brief_from(args)), []
    if name == 'design_house':
        brief = brief_from(args)
        if args.get('words'):   # someone's own sentence is enough; understand it the way interview does
            brief = worker.call('interview', brief=brief)['brief']
        return design(db, url, brief, args.get('count',3))
    if name == 'start_house':
        plan = worker.call('normalize', plan=args.get('plan',dict(rooms=[])))
        if 'name' in args:
            plan['name'] = args['name']
        return info(db.commit(plan, brief=brief_from(args)),url), []

    key = args.get('liked') or args['id']
    row = db.get(key, args.get('revision'))
    plan, brief = row['plan'], dict(row['brief'])
    if args.get('licence') == 'CC0':
        rights(plan,'CC0')
        brief['licence'] = 'CC0'
    result = info(row,url)
    if name == 'check_house':
        result.update(worker.call('check', plan=plan, brief=brief))
        if args.get('include_plan'):
            result['plan'] = plan
        return result, []
    if name == 'mend_house':
        made = worker.call('mend', plan=plan)
        saved = db.commit(made['plan'], key=key, expected=args['revision'], brief=brief) if made['moved'] else row
        return dict(info(saved,url), moved=made['moved'], problems=made['problems']), []
    if name == 'choose_option':
        if 'siblings' not in row:
            raise Error(400, 'Use a house id from design_house options.')
        plans = [plan]
        if 'disliked' in args:
            if args['disliked'] == key or args['disliked'] not in row['siblings']:
                raise Error(400, 'Choose a different option from the same group.')
            plans.append(db.get(args['disliked'])['plan'])
        if len(plans)>1 or args.get('because') or args.get('keep'):
            brief = worker.call('learn', plans=plans, brief=brief, args=args)
        if args.get('next_round'):
            return design(db, url, brief, base=row)
        return info(db.commit(plan,key=key,expected=args['revision'],brief=brief),url), []
    if name == 'export':
        path = url+'/api/houses/'+key+'/'
        result.update(plan=path+'plan.json?credits=1', glb=path+'house.glb', attribution=path+'credits.txt')
        return result, []
    if name in ('look_at_house','photo'):
        views = (list(dict.fromkeys(['top',*args.get('views',['dollhouse'])])) if name=='look_at_house'
                 else [args.get('view','dollhouse')])
        images = []
        for view in views:
            if view not in ('top','dollhouse',*(r['id'] for r in plan['rooms'])):
                raise Error(400, 'Use top, dollhouse or a room id from check_house.')
            opts = {k:args[k] for k in ('hour','strip') if k in args}
            opts['view'] = view
            live = db.capture(row, opts) if name=='photo' and len(opts)==1 else None
            images.append(image(live or worker.call('preview',plan=plan,args=opts)))
        return dict(result, views=views), images
    if name == 'light' and 'hour' not in args:
        return dict(result, **worker.call('daylight',plan=plan,args=args)), []
    if name == 'edit_house' and args.get('undo'):
        if args.get('propose'):
            raise Error(400, 'Use undo alone. To review the old layout, ask the person to undo on the page.')
        return info(db.commit(key=key,expected=args['revision'],undo=True),url), []
    commands = args.get('commands')
    if name == 'light':
        houses.revision(row,args.get('revision'))
        commands = [dict(cmd='light', hour=args['hour'])]
    elif not commands and name in ('suggest','fill_room'):
        opts = {k:args[k] for k in ('style','budget','room','people','licence') if k in args}
        commands = worker.call('suggest',plan=plan,brief=brief,args=opts)['commands']
        if not commands:
            raise Error(400, 'No space for another item. Try a smaller budget or a different room.')
    change = edit(plan, commands)
    propose = name=='suggest' or args.get('propose',name=='fill_room')
    saved = db.commit(change['plan'],key=key,expected=args['revision'],brief=brief,propose=propose)
    result = dict(info(saved,url),ids=change['ids'],problems=change['problems'])
    if propose:
        result.update(commands=commands, credits=saved['proposal']['credits'], commercial=saved['proposal']['commercial'],
                      message='Ask the person to accept or discard on the live page.')
    return result, []
