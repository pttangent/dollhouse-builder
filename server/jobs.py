"""A file queue shared by the server and CLI, with one lease per device."""
import contextlib
import fcntl
import functools
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import sys
import threading
import time
import zipfile

from .credits import manifest, text as credit_text
from .package import ROOT, PUBLIC, package, prepare, plan_hash, require

ID = re.compile('[0-9a-f]{20}')
DONE = ('done', 'failed')
RUNNER = ROOT / 'server/gpu.py'
BLENDER_LOCK = ROOT / '.work/blender.lock'


def blender():
    mac = Path('/Applications/Blender.app/Contents/MacOS/Blender')
    return str(mac) if mac.is_file() else shutil.which('blender')


def gpu(action, *args, cwd=None, timeout=40, lease=()):
    try:
        p = subprocess.run([sys.executable, '-I', str(RUNNER), action, *args], cwd=cwd,
                           text=True, capture_output=True, timeout=timeout, pass_fds=lease)
        if not p.returncode:
            return p.stdout.strip()
    except (OSError, subprocess.TimeoutExpired):
        pass
    return None


@functools.lru_cache(maxsize=1)
def online(bucket):
    return bool(os.getenv('DOLLHOUSE_REMOTE')) and gpu('probe', timeout=16) is not None


def health():
    targets = [k for k, ready in [('local', blender()), ('5090', online(int(time.time()/30))),
                                  ('fake', os.getenv('DOLLHOUSE_FAKE_BAKE') == '1')] if ready]
    return dict(ok=True, targets=targets, local='local' in targets, **{'5090': '5090' in targets})


@contextlib.contextmanager
def lock(path, wait=True):
    with path.open('a') as fd:
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | (0 if wait else fcntl.LOCK_NB))
        except BlockingIOError:
            yield None
        else:
            yield fd.fileno()


def write(path, state):
    temp = path.with_suffix('.tmp')
    temp.write_text(json.dumps(state, allow_nan=False), encoding='utf-8')
    temp.replace(path)


def run_blender(args, **kw):
    BLENDER_LOCK.parent.mkdir(parents=True, exist_ok=True)
    with lock(BLENDER_LOCK) as fd:
        return subprocess.run([blender(), '-b', '--factory-startup', '--python-exit-code', '1',
                               '-P', 'scene.py', '--', *args],
                              pass_fds=(*kw.pop('pass_fds',()),fd), **kw)


def status(j):
    out = {k: v for k, v in j.items() if k not in ('created', 'started', 'remote', 'deleted', 'uploading')}
    if 'started' in j and j['state'] not in DONE:
        out['seconds'] = round(max(0, time.time()-j['started']), 1)
        if j['state'] == 'baking':
            duration = {'draft': 105, 'good': 300, 'final': 720}[j['quality']]
            out['progress'] = max(out['progress'], min(.87, .12 + .7*out['seconds']/duration))
    if j['state']=='done':
        base = 'public/bakes/'+j['id']+'/'
        out['thumbnail'] = base + ('thumb.webp' if 'phases' in j.get('result',{}) else 'preview.webp')
        out['view'] = (j['result']['image'] if j.get('kind')=='render'
                       else 'api/bake/'+j['id']+'/view')
        if j.get('result',{}).get('plan'):
            out['plan'] = base+'plan.json'
    return out


def failure_note(path):
    tail = (path/'log.txt').read_text(encoding='utf-8') if (path/'log.txt').exists() else ''
    if re.search('out of memory|bad_alloc|memoryerror',tail,re.I):
        return '5090 ran out of memory. Try draft or fewer high-detail items.'
    if re.search('OpenImageDenoise|OIDN',tail,re.I):
        return '5090 denoiser failed. Check the Blender installation and blender.shared.'
    if re.search('OPTIX|CUDA',tail,re.I):
        return '5090 device error. Check OPTIX and the graphics driver.'
    if 'Too many light islands' in tail:
        return 'Too many light islands. Use good quality or simplify highly detailed assets.'
    phase = re.findall(r'## (?:phase|bake) ([a-zA-Z0-9]+)',tail)
    error = re.findall(r'([A-Za-z]+Error)\b',tail)
    return '5090 '+(error[-1] if error else 'job failed') + (
        ' near '+phase[-1] if phase else '') + '. See this job’s log.txt.'


def unpack_result(path, raw):
    allowed = {'house.glb','preview.png','preview-night.png','light.json','detail.png','day.png','photo.png',
               *(f'lamps{i}.png' for i in range(8))}
    with zipfile.ZipFile(path) as z:
        require(sum(x.file_size for x in z.infolist()) <= 768 * 1024**2, 'Output too large')
        for name in allowed:
            for entry in (name, 'out/'+name):
                if entry in z.namelist():
                    with z.open(entry) as src, (raw / name).open('wb') as dst:
                        shutil.copyfileobj(src, dst)
                    break


class Queue:
    def __init__(self, root=ROOT / '.work/jobs', public=PUBLIC):
        self.root, self.public = root, public
        self.out = public / 'bakes'
        self.root.mkdir(parents=True, exist_ok=True)
        self.guard = root / '.state'
        self.stop = threading.Event()

    def enqueue(self, body, render=False):
        data, files, target = prepare(body, self.public, render)
        digest = plan_hash(data['plan'])
        jid = secrets.token_hex(10)
        job = dict(id=jid, created=time.time(), quality=data['quality'], target=target, phases={},
                   kind='render' if render else 'bake', name=data['plan'].get('name',''),
                   plan_hash=digest, state='queued', progress=0, seconds=0, note='Waiting')
        path = self.root / jid
        path.mkdir()
        try:
            package(path / 'input.zip', data, files)
            job['phases']['package'] = round(time.time()-job['created'],3)
            write(path / 'state.json', job)
        except Exception:
            shutil.rmtree(path)
            raise
        return jid

    def _read(self, jid):
        if ID.fullmatch(jid):
            try:
                return json.loads((self.root / jid / 'state.json').read_bytes())
            except FileNotFoundError:
                return None

    def get(self, jid):
        j = self._read(jid)
        return status(j) if j and not j.get('deleted') else None

    def _jobs(self):
        return sorted((j for p in self.root.iterdir() if (j := self._read(p.name))),
                      key=lambda j: j['created'])

    def list(self):
        return [status(j) for j in reversed(self._jobs()) if not j.get('deleted')]

    def delete(self, jid):
        with lock(self.guard):
            j = self._read(jid)
            if not j or j.get('deleted'):
                return False
            if j['state'] in (*DONE, 'queued'):
                self._remove(jid)
            else:
                # Keep the lease until Cycles or the shared runner has really stopped.
                write(self.root / jid / 'state.json', dict(j, deleted=True))
            return True

    def _remove(self, jid):
        shutil.rmtree(self.out / jid, ignore_errors=True)
        shutil.rmtree(self.root / jid, ignore_errors=True)

    def _update(self, j, **changes):
        with lock(self.guard):
            path = self.root / j['id'] / 'state.json'
            j.update(changes)
            if self._read(j['id']).get('deleted'):
                j['deleted'] = True
                if j['state'] in DONE:
                    self._remove(j['id'])
                    return
            write(path, j)

    def run_one(self, lane):
        with lock(self.root / ('.' + lane), False) as fd:
            if fd is None:
                return False
            # A restarted worker must recover its outstanding submission before any new work.
            for j in sorted(self._jobs(), key=lambda job: job['state'] == 'queued'):
                if j['state'] in DONE:
                    if lane == '5090' and j.get('uploading'):
                        # Unknown POST outcomes must be reconciled before submitting again.
                        return False
                    continue
                target = j['target']
                if target == 'auto':
                    target = '5090' if online(int(time.time()/30)) else 'local'
                if ('5090' if target == '5090' else 'local') != lane:
                    continue
                with lock(self.guard):
                    job = self._read(j['id'])
                    if not job or job['target'] not in ('auto', target) or job['state'] in DONE:
                        continue
                    job.update(target=target, started=job.get('started', time.time()),
                               state='sending', progress=.04, note='Preparing scene')
                    write(self.root / job['id'] / 'state.json', job)
                self._run(job, fd)
                return True
            return False

    def _remote(self, j, path, raw, fd):
        if 'remote' not in j and (path / 'receipt').is_file():
            self._update(j, remote=(path / 'receipt').read_text('ascii'), uploading=False)
        if 'remote' not in j:
            if j.get('uploading'):
                raise ValueError('Interrupted upload. Check runner, then delete this job to resume 5090.')
            if gpu('probe', timeout=16) is None:
                raise ValueError('5090 unavailable. Check Tailscale, Keychain and runner path.')
            self._update(j, uploading=True, note='Uploading to 5090')
            start = time.perf_counter()
            remote = gpu('submit', cwd=path, timeout=630, lease=(fd,))
            if not remote:
                raise ValueError('Upload unconfirmed. Check runner, then delete this job to resume 5090.')
            j.setdefault('phases',{})['upload'] = round(time.perf_counter()-start,3)
            self._update(j, remote=remote, uploading=False)
        while True:
            state = gpu('poll', j['remote'], cwd=path, timeout=65)
            if state == 'done':
                break
            if state == 'failed':
                raise ValueError(failure_note(path))
            note = {'running':'Cycles on 5090', 'queued':'Waiting for 5090'}.get(state, 'Reconnecting to 5090')
            self._update(j, state='baking', progress=.12, note=note)
            if self.stop.wait(5 if state else 20):
                return False
        if j.get('deleted'):
            raise ValueError('Deleted')
        self._update(j, state='packing', progress=.88, note='Downloading light maps')
        start = time.perf_counter()
        if gpu('fetch', j['remote'], cwd=path, timeout=2800) is None:
            raise ValueError('5090 download failed')
        unpack_result(path / 'out.zip', raw)
        j.setdefault('phases',{})['download'] = round(time.perf_counter()-start,3)
        return True

    def _run(self, j, fd):
        path = self.root / j['id']
        raw, stage = path / 'out', path / 'publish'
        elapsed = lambda: round(time.time()-j['started'], 2)
        try:
            from .bake.pack import fake_bake, publish
            dest = self.out / j['id']
            if (dest / 'bake.json').exists():
                result = json.loads((dest / 'bake.json').read_bytes())
            else:
                raw.mkdir(exist_ok=True)
                if j['target'] == '5090':
                    if not self._remote(j, path, raw, fd):
                        return
                else:
                    self._update(j, state='baking', progress=.12, note='Local bake')
                    with zipfile.ZipFile(path / 'input.zip') as z:
                        if j['target'] == 'fake':
                            require(os.getenv('DOLLHOUSE_FAKE_BAKE') == '1', 'Fake bake disabled')
                            fake_bake(json.loads(z.read('scene.json')), raw)
                        else:
                            require(blender(), 'Install Blender 5.x locally or use target 5090')
                            # Only our own freshly packaged archive is unpacked here.
                            z.extractall(path)
                    if j['target'] == 'local':
                        with (path / 'blender.log').open('wb') as log:
                            p = run_blender(['LOCAL'], cwd=path,
                                               stdout=log, stderr=subprocess.STDOUT, pass_fds=(fd,))
                        require(not p.returncode, 'Cycles failed. See this job’s blender.log')
                self._update(j, state='packing', progress=.92, note='Encoding WebP')
                stage.mkdir(exist_ok=True)
                with zipfile.ZipFile(path/'input.zip') as z:
                    snapshot = json.loads(z.read('scene.json'))
                rights = manifest([*snapshot['items'].values(), *snapshot['finishes'].values()])
                (stage/'credits.txt').write_text(credit_text(rights),encoding='utf-8')
                if j.get('kind')!='render':
                    plan = snapshot['plan']
                    if any(a['licence']!='?' for a in rights['credits']):
                        plan.update(rights)
                    write(stage/'plan.json',plan)
                    write(stage/'nodes.json',{p['name']:{k:p[k] for k in ('kind','room','level','side') if k in p}
                                              for p in snapshot['shell']})
                    write(stage/'items.json',{a:{k:s[k] for k in ('lamp','power') if k in s}
                                              for a,s in snapshot['items'].items()})
                del snapshot
                result = publish(raw, stage, j, elapsed, rights)
                self.out.mkdir(parents=True, exist_ok=True)
                stage.replace(dest)
            for child in path.iterdir():
                if child.name != 'state.json':
                    if child.is_dir():
                        shutil.rmtree(child, ignore_errors=True)
                    else:
                        child.unlink(missing_ok=True)
            self._update(j, state='done', result=result, progress=1, note='Ready', seconds=result['seconds'])
        except Exception as exc:
            note = str(exc) if type(exc) is ValueError else 'Bake failed (' + type(exc).__name__ + ')'
            self._update(j, state='failed', note=note, seconds=elapsed())

    def worker(self, lane):
        while not self.stop.is_set():
            if not self.run_one(lane):
                self.stop.wait(.5)

    def start(self):
        for lane in ('local', '5090'):
            threading.Thread(target=self.worker, args=(lane,), daemon=True).start()
