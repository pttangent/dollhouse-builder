"""The only files allowed to cross from the editor into a render job."""
import base64
import hashlib
import json
import math
import os
import re
import struct
import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'web/public'
LIMIT = 80 * 1024**2
QUALITY = ('draft', 'good', 'final')
TARGET = ('auto', 'local', '5090')
SCRIPTS = ('job.py', 'scene.py', 'charts.py', 'lighting.py', 'panels.py', 'glb.py')
KINDS = 'wall floor ceiling slab trim door window glass stair rail ground roof'.split()


def require(condition, message):
    if not condition:
        raise ValueError(message)


def parse(data):
    try:
        return json.loads(data, parse_constant=lambda _: require(False, 'Non-finite number'))
    except (UnicodeError, RecursionError, json.JSONDecodeError) as exc:
        raise ValueError('Invalid JSON') from exc


def canonical(v):
    # JSON.stringify uses fixed notation in [1e-6, 1e21) and UTF-16 key order.
    if isinstance(v, dict):
        return '{' + ','.join(canonical(k) + ':' + canonical(v[k])
                              for k in sorted(v, key=lambda s: s.encode('utf-16-be'))
                              if k not in ('name', 'on_state', 'render')) + '}'
    if isinstance(v, list):
        return '[' + ','.join(map(canonical, v)) + ']'
    if type(v) in (int, float):
        x = float(v)
        require(math.isfinite(x), 'Non-finite number')
        if not x:
            return '0'
        s = repr(x)
        if 'e' not in s:
            return s.removesuffix('.0')
        a, b = s.split('e')
        exponent = int(b)
        if -6 <= exponent < 21:
            from decimal import Decimal
            return format(Decimal(s), 'f')
        return a + 'e' + format(exponent, '+d')
    return json.dumps(v, ensure_ascii=False)


def plan_hash(plan):
    return hashlib.sha256(canonical(plan).encode()).hexdigest()


def number(x, low=-10000, high=10000):
    return type(x) in (float, int) and low <= x <= high


def vector(v, n):
    return isinstance(v, list) and len(v) == n and all(number(x) for x in v)


def label(s, n=160):
    return isinstance(s, str) and 0 < len(s) <= n and s.isprintable()


def ident(s):
    return label(s, 96) and not any(c in s for c in '/\\') and s not in ('.', '..')


def records(obj, key, limit, required=False):
    a = obj.get(key, [])
    require(isinstance(a, list) and int(required) <= len(a) <= limit, 'Invalid ' + key)
    ids = set()
    for rec in a:
        require(isinstance(rec, dict) and ident(rec.get('id')) and rec['id'] not in ids,
                'Invalid or duplicate id in ' + key)
        ids.add(rec['id'])
    return a


def validate_plan(p, assets):
    require(isinstance(p, dict) and type(p.get('version')) is int and p['version'] == 1,
            'Expected a version 1 plan')
    require(len(json.dumps(p, allow_nan=False)) <= 4 * 1024**2, 'Plan too large')
    require(isinstance(p.get('name', ''), str), 'Invalid plan name')
    outside = p.get('outside', {})
    require(isinstance(outside, dict) and ident(outside.get('ground','ground'))
            and ident(outside.get('wall','wall')) and ident(p.get('trim','trim')), 'Invalid finishes')
    roof = p.get('roof', {})
    require(isinstance(roof, dict) and roof.get('kind','none') in ('none','flat','gable','shed')
            and number(roof.get('pitch',30),0,80) and number(roof.get('overhang',.3),0,5)
            and ident(roof.get('finish','roof')), 'Invalid roof')
    levels = records(p, 'levels', 32, True)
    for level in levels:
        require(number(level.get('y')) and number(level.get('height'), .1, 100), 'Invalid level')
    rooms = records(p, 'rooms', 512, True)
    room_ids = {r['id'] for r in rooms}
    level_ids = {lv['id'] for lv in levels}
    for room in rooms:
        poly = room.get('poly')
        require(ident(room.get('level')) and room['level'] in level_ids and isinstance(poly, list) and
                4 <= len(poly) <= 1024 and all(vector(v, 2) for v in poly), 'Invalid room')
        require(all(isinstance(room.get(k,''), str) for k in ('name','use')), 'Invalid room labels')
        require(all((a[0] == b[0]) != (a[1] == b[1]) for a,b in zip(poly,poly[1:]+poly[:1])),
                'Expected right-angled rooms')
        require(all(type(room.get(k, False)) is bool for k in ('open', 'void')), 'Invalid room flags')
        walls = room.get('walls', {})
        require(isinstance(walls, dict) and all(ident(s) for s in walls.values()), 'Invalid walls')
        require(all(ident(room[k]) for k in ('floor', 'wall', 'ceiling') if k in room), 'Invalid finish')
    for op in records(p, 'openings', 2048):
        require(ident(op.get('room')) and op['room'] in room_ids
                and op.get('kind') in ('door','window','arch','glass','double-door','sliding','french')
                and number(op.get('open',0),0,1) and ident(op.get('trim','trim'))
                and type(op.get('edge')) is int and op['edge'] >= 0 and number(op.get('at'))
                and number(op.get('width'), .001) and number(op.get('height'), .001)
                and number(op.get('sill', 0)), 'Invalid opening')
    for st in records(p, 'stairs', 128):
        require(ident(st.get('from')) and ident(st.get('to'))
                and st['from'] in level_ids and st['to'] in level_ids and vector(st.get('at'), 2)
                and number(st.get('yaw', 0)) and number(st.get('width'), .001), 'Invalid stairs')
    tris = 0
    for it in records(p, 'items', 1024):
        require(ident(it.get('asset')) and it['asset'] in assets, 'Unknown asset id')
        require(ident(it.get('room')) and it['room'] in room_ids
                and vector(it.get('at'), 3) and number(it.get('yaw', 0))
                and type(it.get('on_state', True)) is bool and ident(it.get('on', 'floor')),
                'Invalid item placement')
        require(number(it.get('dim',1),0,1) and number(it.get('warm',3000),2200,6500),
                'Invalid lamp settings')
        require(it.get('tint') is None or isinstance(it['tint'], str) and
                re.fullmatch('#[0-9a-fA-F]{6}', it['tint']), 'Invalid tint')
        tris += assets[it['asset']].get('tris', 0)
    require(tris <= 5000000, 'Too many item triangles')
    light = p.get('light', {})
    require(isinstance(light, dict) and number(light.get('hour', 15), 0, 24)
            and number(light.get('turn', 0)) and number(light.get('lat',35),-90,90)
            and number(light.get('month',6),1,12), 'Invalid light')
    wall = p.get('wall', {})
    require(isinstance(wall, dict) and all(number(wall.get(k, .1), .001, 10)
                                         for k in ('inner', 'outer')), 'Invalid wall')
    ids = [r['id'] for k in ('levels','rooms','openings','stairs','items') for r in p.get(k,[])]
    require(len(set(ids)) == len(ids), 'Duplicate plan id')
    return {it['asset'] for it in p.get('items', [])}


def decode(s):
    require(isinstance(s, str) and len(s) > 0, 'Expected base64 mesh array')
    return base64.b64decode(s, validate=True)


def validate_shell(parts):
    require(isinstance(parts, list) and 0 < len(parts) <= 20000, 'Invalid or empty shell')
    names, used = set(), set()
    for part in parts:
        require(isinstance(part, dict) and label(part.get('name'), 512) and part['name'] not in names
                and part.get('kind') in KINDS, 'Invalid shell part or duplicate name')
        names.add(part['name'])
        for key in ('room', 'level', 'finish'):
            require(part.get(key) in (None, '') or ident(part[key]), 'Invalid shell ' + key)
        used.add(part.get('finish'))
        if 'side' in part and part['side'] is not None:
            side = part['side']
            require(isinstance(side, dict) and vector(side.get('normal'), 2), 'Invalid wall side')
        for key, stride in [('positions', 12), ('normals', 12), ('uvs', 8)]:
            data = decode(part.get(key))
            if key == 'positions':
                count = len(data) // stride
            require(count >= 3 and len(data) == stride * count and
                    all(abs(v) <= 100000 for v, in struct.iter_unpack('<f', data)),
                    'Invalid shell ' + key)
        idx = decode(part.get('indices'))
        require(len(idx) % 12 == 0 and all(i < count for i, in struct.iter_unpack('<I', idx)),
                'Invalid shell indices')
    return used - {None, ''}


def photograph(body, plan):
    view = body.get('view','dollhouse')
    if isinstance(view, dict):
        require(vector(view.get('eye'),3) and vector(view.get('at'),3)
                and math.dist(view['eye'],view['at']) > .001 and number(view.get('fov',58),10,130),
                'Use eye and at as distinct [x,y,z] positions and vertical fov in degrees')
        view = dict(eye=view['eye'],at=view['at'],fov=view.get('fov',58))
    else:
        require(isinstance(view,str) and (view=='dollhouse' or view in {r['id'] for r in plan['rooms']}),
                'Unknown camera or room')
    w,h = body.get('width',1600),body.get('height',1000)
    require(all(type(x) is int and 64 <= x <= 4096 for x in (w,h)) and w*h <= 12_000_000,
            'Image must be 64–4096 pixels per side and at most 12 megapixels')
    hour = body.get('hour',plan.get('light',{}).get('hour',15.5))
    require(number(hour,0,24), 'Invalid hour')
    return dict(view=view,width=w,height=h,hour=hour)


def prepare(body, public=PUBLIC, render=False):
    require(isinstance(body, dict), 'Expected bake object')
    quality, target = body.get('quality', 'draft'), body.get('target', 'auto')
    require(quality in QUALITY, 'Invalid quality')
    require(target in TARGET or target == 'fake' and os.getenv('DOLLHOUSE_FAKE_BAKE') == '1',
            'Invalid or disabled target')
    p, shell = body.get('plan'), body.get('shell')
    catalogue = parse((public / 'catalogue.json').read_bytes())
    finishes = parse((public / 'finishes.json').read_bytes())
    assets = {a['id']: a for a in catalogue['items']}
    wanted = validate_plan(p, assets)
    used = validate_shell(shell)
    require(not (used - {f['id'] for f in finishes['finishes']} - {'glass','cut'}), 'Unknown shell finish')
    require(not ({it['id'] for it in p.get('items',[])} & {s['name'] for s in shell}),
            'Item id conflicts with shell node')
    files, items, surfaces = {}, {}, {}

    def asset_file(path, folder):
        # Catalogue paths never come from the submitted plan or zip.
        src = (public / path).resolve()
        require(src.is_relative_to(public.resolve() / folder) and src.is_file(),
                'Missing or invalid catalogue file')
        name = f'data/{len(files)}{src.suffix.lower()}'
        return files.setdefault(src, name)

    for key in sorted(wanted):
        a = assets[key]
        require(a['glb'].lower().endswith('.glb'), 'Invalid catalogue mesh')
        items[key] = dict(a, glb=asset_file(a['glb'], 'items'))
    for f in finishes['finishes']:
        if f['id'] in used:
            entry = surfaces[f['id']] = f.copy()
            for k in ('map', 'normal', 'rough'):
                if f.get(k):
                    entry[k] = asset_file(f[k], 'finishes')
    require(sum(src.stat().st_size for src in files) <= 512 * 1024**2, 'Assets too large')
    data = dict(plan=p, shell=shell, quality=quality, items=items, finishes=surfaces)
    if render:
        data['photo'] = photograph(body,p)
    hour = data.get('photo',{}).get('hour',p.get('light',{}).get('hour',15.5))
    # Never trust a supplied sun or run JavaScript from a downloaded request.
    try:
        state = subprocess.run(['node',str(ROOT/'server/bake/daylight.mjs')],
                               input=json.dumps(dict(plan=p,hour=hour)).encode(),
                               capture_output=True,timeout=15)
    except (OSError,subprocess.TimeoutExpired) as exc:
        raise ValueError('Node 22 or later is needed to calculate the light') from exc
    require(not state.returncode,'Could not calculate light for this plan')
    data['lighting'] = parse(state.stdout)
    return data, files, target


def package(dest, data, files):
    with zipfile.ZipFile(dest, 'w', zipfile.ZIP_DEFLATED, compresslevel=2) as z:
        for script in SCRIPTS:
            z.write(ROOT / 'server/bake' / script, script)
        z.writestr('scene.json', json.dumps(data, allow_nan=False, separators=(',', ':')))
        for src, name in files.items():
            z.write(src, name, compress_type=zipfile.ZIP_STORED)
