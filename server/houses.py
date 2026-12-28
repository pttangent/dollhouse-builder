"""Revisioned snapshots shared by the editor, HTTP clients and stdio processes."""
import base64
import contextlib
import json
import os
from pathlib import Path
import re
import secrets
import tempfile
import threading
import time

from .jobs import lock
from .credits import text as credit_text
from .package import ROOT, parse

ID = re.compile(r'[a-f0-9]{20}')
MAX_BODY = 2 * 1024**2
MAX_FILE = 8 * 1024**2
MAX_HOUSES = 256
MAX_HISTORY = 32
MAX_SHOT = 4 * 1024**2
STREAMS = threading.BoundedSemaphore(32)


class Error(ValueError):
    def __init__(self, status, message, **details):
        super().__init__(message)
        self.status = status
        self.data = dict(error=message, **details)


def encode(data):
    return json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode()


def decode(raw):
    try:
        data = parse(raw.decode('utf-8'))
        encode(data)  # Reject unpaired surrogates and overflow before writing or forwarding.
        return data
    except (ValueError, RecursionError, OverflowError):
        raise Error(400, 'Invalid JSON') from None


def origin(h):
    host = h.headers.get('Host')
    if h.headers.get_all('Host') != [host] or host not in (
            f'127.0.0.1:{h.server.server_port}', f'localhost:{h.server.server_port}'):
        raise Error(403, 'Invalid Host')
    url = 'http://' + host
    if (h.headers.get_all('Origin', []) not in ([], [url]) or
            h.headers.get_all('Sec-Fetch-Site', []) not in ([], ['none'], ['same-origin'])):
        raise Error(403, 'Invalid Origin')
    return url


def read_json(h, body=None, limit=MAX_BODY):
    if len(h.headers.get_all('Content-Type', [])) != 1 or h.headers.get_content_type() != 'application/json':
        raise Error(415, 'Expected application/json')
    lengths = h.headers.get_all('Content-Length', [])
    if ('Transfer-Encoding' in h.headers or len(lengths) != 1 or
            not re.fullmatch('[0-9]+', lengths[0])):
        raise Error(400, 'Invalid Content-Length')
    if len(lengths[0]) > 10 or int(lengths[0]) > limit:
        raise Error(413, 'Request too large')
    length = int(lengths[0])
    if body is None:
        h.connection.settimeout(15)
        body = h.rfile.read(length)
    if not isinstance(body, bytes):
        body = encode(body)
    if len(body) != length:
        raise Error(400, 'Incomplete request')
    return decode(body)


def send(h, status, data=None, mime='application/json', **headers):
    raw = b'' if data is None else data if isinstance(data, bytes) else encode(data)
    h.send_response(status)
    h.send_header('Content-Type', mime)
    h.send_header('Content-Length', str(len(raw)))
    h.send_header('Cache-Control', 'no-store')
    h.send_header('X-Content-Type-Options', 'nosniff')
    h.send_header('Cross-Origin-Resource-Policy', 'same-origin')
    for key, value in headers.items():
        h.send_header(key.replace('_', '-'), value)
    h.end_headers()
    if h.command != 'HEAD' and raw:
        h.wfile.write(raw)


def atomic(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        try:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
            os.replace(f.name, path)
        finally:
            Path(f.name).unlink(missing_ok=True)


def public(record):
    return {key: value for key, value in record.items() if key != 'history'}


def revision(record, expected):
    if type(expected) is not int or expected < 1:
        raise Error(400, 'Include the positive integer revision you last read')
    if record['revision'] != expected:
        raise Error(409, 'House changed. Read the latest plan before retrying.',
                    id=record['id'], revision=record['revision'])


def authors(old, plan, human):
    protected = []
    for field in ('rooms', 'openings', 'stairs', 'items', 'points'):
        before = {x['id']: x for x in old.get(field, [])}
        for item in plan.get(field, []):
            was = before.pop(item['id'], None)
            if was and was.get('by') == 'human':
                item['by'] = 'human'
                if item != was:
                    protected.append(item['id'])
            elif human and item != was:
                item['by'] = 'human'
        protected.extend(k for k, x in before.items() if x.get('by') == 'human')
    return protected


class Store:
    def __init__(self, root=ROOT / '.work/houses'):
        self.root = Path(root)

    def path(self, key):
        if not isinstance(key, str) or not ID.fullmatch(key):
            raise Error(400, 'Invalid house id')
        path = self.root / (key + '.json')
        if path.is_symlink() or self.root.is_symlink():
            raise Error(400, 'Invalid house path')
        return path

    def _read(self, key):
        path = self.path(key)
        try:
            with path.open('rb') as f:
                data = f.read(MAX_FILE + 1)
        except FileNotFoundError:
            raise Error(404, 'Unknown house') from None
        if len(data) > MAX_FILE:
            raise Error(413, 'House file too large')
        return decode(data)

    def get(self, key, expected=None):
        rec = self._read(key)
        if expected is not None:
            revision(rec, expected)
        return public(rec)

    def list(self):
        rows = []
        for path in self.root.glob('*.json'):
            if not ID.fullmatch(path.stem) or path.is_symlink():
                continue
            rec = self.get(path.stem)
            rows.append(dict(id=rec['id'], revision=rec['revision'], updated=rec['updated'],
                             name=rec['plan']['name'], rooms=len(rec['plan']['rooms']),
                             **{k: rec[k] for k in ('parent', 'option', 'commercial', 'credits') if k in rec}))
        return sorted(rows, key=lambda r: r['updated'], reverse=True)

    def options(self, key):
        row = self.get(key)
        return [self.get(k) for k in row.get('siblings', [key])]

    def group(self, choices, brief, previous=None):
        keys = [secrets.token_hex(10) for _ in choices]
        records = []
        for i, (key, choice) in enumerate(zip(keys, choices)):
            rec = dict(choice, id=key, parent=keys[0], siblings=keys,
                       revision=1, brief=brief, updated=time.time(), history=[])
            rec['option'] = rec.get('option') or chr(65+i)
            if previous:
                rec['previous'] = previous
            if len(encode(rec)) > MAX_BODY:
                raise Error(413, 'Over 2 MiB per option')
            records.append(rec)
        self.root.mkdir(parents=True, exist_ok=True)
        with lock(self.root / '.lock'):
            if (sum(1 for _ in self.root.glob('*.json')) + len(keys) > MAX_HOUSES or
                    any(self.path(k).exists() for k in keys)):
                raise Error(507, 'House limit reached')
            # Publish the parent last, after all its children exist.
            written = []
            try:
                for rec in reversed(records):
                    path = self.path(rec['id'])
                    atomic(path, encode(rec))
                    written.append(path)
            except OSError:
                for path in written:
                    path.unlink(missing_ok=True)
                raise
        return [public(r) for r in records]

    def commit(self, plan=None, *, key=None, expected=None, brief=None, undo=False, metadata=None,
               human=False, propose=False, decision=None):
        from .tools import rights
        creating = key is None
        if creating:
            key = secrets.token_hex(10)
        path = self.path(key)
        self.root.mkdir(parents=True, exist_ok=True)
        # The same compare-and-swap must protect independent CLI and HTTP processes.
        with lock(self.root / '.lock'):
            history, extra = [], {}
            if creating:
                if path.exists() or sum(1 for _ in self.root.glob('*.json')) >= MAX_HOUSES:
                    raise Error(507, 'House limit reached')
                if human:
                    authors({}, plan, True)
                expected = 0
            else:
                old = self._read(key)
                revision(old, expected)
                history = old['history']
                if decision:
                    if not old.get('proposal') or decision not in ('accept', 'discard'):
                        raise Error(409, 'No pending proposal. Read the house again.')
                    proposal = old.pop('proposal')
                    if decision == 'discard':
                        old.update(revision=expected+1, updated=time.time())
                        atomic(path, encode(old))
                        return public(old)
                    plan = proposal['plan']
                elif old.get('proposal') and not human:
                    raise Error(409, 'Wait for the person to accept or discard the proposal.', revision=expected)
                extra = {k: old[k] for k in ('parent', 'option', 'siblings', 'previous', 'idea',
                                              'gives', 'costs', 'why', 'unmet', 'people') if k in old}
                if undo:
                    if not history:
                        raise Error(400, 'Nothing to undo')
                    plan, brief, extra = history.pop()
                else:
                    history.append([old['plan'], old['brief'], extra.copy()])
                    if brief is None:
                        brief = old['brief']
                # A person's undo restores the original ownership as well as the geometry.
                protected = [] if undo and human else authors(old['plan'], plan, human and not decision)
                if (not (undo or decision or propose or metadata or old.get('proposal')) and
                        plan == old['plan'] and brief == old['brief']):
                    return public(old)
                if protected and not (human or propose):
                    raise Error(409, 'Ask first. Send propose:true for the person to review.', ids=protected)
                if propose:
                    history.pop()
                    old.update(revision=expected+1, updated=time.time(),
                               proposal=dict(plan=plan, protected=protected,
                                             **rights(plan, (brief or {}).get('licence'))))
                    if len(encode(public(old))) > MAX_BODY or len(encode(old)) > MAX_FILE:
                        raise Error(413, 'Proposal too large. Try fewer changes.')
                    atomic(path, encode(old))
                    return public(old)
            extra.update(metadata or {})
            extra.update(rights(plan, (brief or {}).get('licence')))
            record = dict(**extra, id=key, revision=expected + 1, updated=time.time(),
                          plan=plan, brief=brief or {})
            if not isinstance(plan, dict) or len(encode(record)) > MAX_BODY:
                raise Error(413, 'Over 2 MiB per snapshot')
            record['history'] = history[-MAX_HISTORY:]
            while len(raw := encode(record)) > MAX_FILE:
                record['history'].pop(0)
            atomic(path, raw)
        return public(record)

    # File rendezvous lets a stdio agent ask a page served by another process.
    def capture(self, record, opts, timeout=1.5):
        key = record['id']
        self.path(key)
        if not any(p.exists() and time.time() - p.stat().st_mtime < 12
                   for p in self.root.glob('.watch-' + key + '-*')):
            return
        token = secrets.token_hex(10)
        req = self.root / f'.shot-{key}-{token}'
        out = req.with_suffix('.png')
        try:
            atomic(req, encode(dict(token=token, revision=record['revision'], **opts)))
            deadline = time.monotonic() + timeout
            while time.monotonic() < deadline:
                if out.is_file() and not out.is_symlink():
                    return out.read_bytes()
                time.sleep(.035)
        finally:
            req.unlink(missing_ok=True)
            out.unlink(missing_ok=True)

    def answer(self, key, body):
        token = body.get('token')
        if not isinstance(token, str) or not ID.fullmatch(token):
            raise Error(400, 'Invalid shot token')
        record = self.get(key)
        revision(record, body.get('revision'))
        req = self.root / f'.shot-{key}-{token}'
        if not req.is_file() or req.is_symlink() or decode(req.read_bytes())['revision'] != record['revision']:
            raise Error(404, 'Expired shot')
        url = body.get('url')
        if not isinstance(url, str) or not url.startswith('data:image/png;base64,'):
            raise Error(400, 'Expected PNG')
        data = base64.b64decode(url.split(',', 1)[1], validate=True)
        if data[:8] != b'\x89PNG\r\n\x1a\n' or len(data) < 24:
            raise Error(400, 'Invalid PNG')
        atomic(req.with_suffix('.png'), data)

    # A one-slot mailbox is shared by HTTP and stdio, separate from snapshots and history.
    def message(self, key, action, data):
        self.path(key)
        path = self.root / f'.ask-{key}'
        with lock(self.root / '.lock'):
            row = self.get(key)
            now = time.time()
            box = decode(path.read_bytes()) if path.is_file() and not path.is_symlink() else {}
            req = box.get('request')
            if req and (now-box['sent'] > 120 or req['revision'] != row['revision']):
                box, req = {'seen': box.get('seen', 0)}, None
            token = data.get('token')
            if action == 'next_request':
                box['seen'] = now
                atomic(path, encode(box))
                return dict(request=None if 'answer' in box else req)
            if not isinstance(token, str) or not re.fullmatch('[a-f0-9-]{36}', token):
                raise Error(400, 'Invalid request token')
            if action == 'ask' and data.get('cancel') is True:
                if req and req['token'] == token:
                    atomic(path, encode(dict(seen=box['seen'])))
                return dict(ok=True)
            revision(row, data.get('revision'))
            if action == 'ask':
                if now-box.get('seen', 0) > 90:
                    raise Error(503, 'No agent is listening')
                if req:
                    raise Error(409, 'A request is pending')
                text, selected = data.get('text'), data.get('selected')
                if not isinstance(text, str) or not text.strip() or len(text) > 4096:
                    raise Error(400, 'Send up to 4096 characters')
                if not isinstance(selected, dict) or any(k not in ('item','room') or
                        v is not None and (not isinstance(v, str) or len(v)>128) for k,v in selected.items()):
                    raise Error(400, 'Invalid selection')
                box.update(sent=now, request=dict(id=key, token=token, text=text,
                                                 revision=row['revision'], selected=selected))
            else:
                if not req or req['token'] != token or 'answer' in box:
                    raise Error(409, 'Request stopped or answered. Call next_request again.')
                answer = dict(text=data.get('text',''), commands=data.get('commands',[]))
                if not answer['text'].strip() and not answer['commands']:
                    raise Error(400, 'Send text or commands')
                if len(encode(answer)) > MAX_BODY:
                    raise Error(413, 'Reply too large')
                box['answer'] = dict(id=key, token=token, revision=row['revision'], answer=answer)
            atomic(path, encode(box))
            return dict(ok=True)

    def events(self, h, key):
        record = self.get(key)
        if not STREAMS.acquire(blocking=False):
            raise Error(503, 'Too many live pages')
        marker = self.root / f'.watch-{key}-{secrets.token_hex(8)}'
        try:
            marker.touch()
            h.connection.settimeout(12)
            h.send_response(200)
            h.send_header('Content-Type', 'text/event-stream')
            h.send_header('Cache-Control', 'no-cache, no-transform')
            h.send_header('X-Accel-Buffering', 'no')
            h.send_header('Connection', 'close')
            h.end_headers()
            h.close_connection = True
            seen, stamp, beat = set(), None, 0
            inbox, answered = self.root / f'.ask-{key}', None
            while True:
                path = self.path(key)
                stat = path.stat()
                version = (stat.st_mtime_ns, stat.st_ino)
                if stamp != version:
                    record = self.get(key)
                    stamp = version
                    h.wfile.write(b'id: %d\nevent: house\ndata: ' % record['revision'] +
                                  encode(record) + b'\n\n')
                with contextlib.suppress(FileNotFoundError):
                    if not inbox.is_symlink() and (changed := inbox.stat().st_mtime_ns) != answered:
                        mail = decode(inbox.read_bytes())
                        answered = changed
                        if ('answer' in mail and mail['answer']['revision'] == record['revision']
                                and time.time()-mail['sent'] <= 120):
                            h.wfile.write(b'event: reply\ndata: ' + encode(mail['answer']) + b'\n\n')
                pending = {p for p in self.root.glob(f'.shot-{key}-*') if not p.suffix}
                for p in pending - seen:
                    with contextlib.suppress(FileNotFoundError):
                        if not p.is_symlink() and time.time() - p.stat().st_mtime < 5:
                            h.wfile.write(b'event: screenshot\ndata: ' + p.read_bytes() + b'\n\n')
                seen = pending
                if time.monotonic() >= beat:
                    marker.touch()
                    h.wfile.write(b': live\n\n')
                    beat = time.monotonic() + 5
                h.wfile.flush()
                time.sleep(.1)
        except OSError:
            pass
        finally:
            marker.unlink(missing_ok=True)
            STREAMS.release()


store = Store()


def dispatch(h, method, path, body):
    from . import tools
    origin(h)
    db = getattr(h.server, 'houses', store)
    route = re.fullmatch(r'/api/houses(?:/([a-f0-9]{20})(?:/(events|ask|screenshot|undo|accept|discard|options|comparison\.png|credits\.txt|plan\.json|house\.glb))?)?', path)
    if not route:
        raise Error(404, 'Unknown house route')
    key, action = route.groups()
    if method in ('GET', 'HEAD'):
        if not key:
            return send(h, 200, db.list())
        if action == 'events' and method == 'GET':
            return db.events(h, key)
        rec = db.get(key)
        if not action:
            return send(h, 200, rec)
        if action == 'options':
            return send(h, 200, db.options(key))
        if action == 'comparison.png':
            plans = [r['plan'] for r in db.options(key)]
            raw = tools.worker.call('comparison', plans=plans)
            return send(h, 200, base64.b64decode(raw), 'image/png')
        if action == 'credits.txt':
            return send(h, 200, credit_text(rec).encode(), 'text/plain; charset=utf-8')
        if action == 'plan.json':
            plan = rec['plan']
            if not rec['commercial'] or h.path.partition('?')[2] == 'credits=1':
                plan = dict(plan, credits=rec['credits'], commercial=rec['commercial'])
            return send(h, 200, plan, Content_Disposition='attachment; filename="plan.json"',
                        Link='<credits.txt>; rel="license"')
        if action == 'house.glb':
            raw = tools.worker.call('glb', plan=rec['plan'])
            return send(h, 200, base64.b64decode(raw), 'model/gltf-binary',
                        Content_Disposition='attachment; filename="house.glb"')
    if method != 'POST' or action not in (None, 'ask', 'undo', 'screenshot', 'accept', 'discard'):
        raise Error(405, 'Method not allowed')
    data = read_json(h, body, MAX_SHOT if action == 'screenshot' else MAX_BODY)
    if not isinstance(data, dict):
        raise Error(400, 'Expected an object')
    if action == 'ask':
        return send(h, 200, db.message(key, action, data))
    if action == 'screenshot':
        db.answer(key, data)
        return send(h, 204)
    rev = data.get('revision')
    if key:
        rec = db.get(key)
        revision(rec, rev)
    human = data.get('by') == 'human'
    if action in ('accept', 'discard'):
        return send(h, 200, db.commit(key=key, expected=rev, decision=action, human=True))
    if action == 'undo':
        return send(h, 200, db.commit(key=key, expected=rev, undo=True, human=human))
    if 'plan' in data and 'commands' not in data:
        plan = tools.worker.call('normalize', plan=data['plan'])
    elif key and 'commands' in data and 'plan' not in data:
        plan = tools.edit(rec['plan'], data['commands'])['plan']
    else:
        raise Error(400, 'Send {plan} or, for an existing house, {revision,commands}')
    return send(h, 200 if key else 201, db.commit(plan, key=key, expected=rev, human=human,
                                                 propose=bool(key and data.get('propose') is True)))


def route(handler, method, path, body=None):
    if path != '/api/houses' and not path.startswith('/api/houses/'):
        return False
    try:
        dispatch(handler, method, path, body)
    except Error as exc:
        send(handler, exc.status, exc.data)
    except (ValueError, TypeError, RecursionError):
        send(handler, 400, {'error': 'Invalid house data'})
    return True
