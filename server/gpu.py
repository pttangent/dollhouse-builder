"""Short-lived runner client. Only this process touches Keychain."""
import getpass
import importlib.util
import json
import os
from pathlib import Path
import re
import socket
import sys

sys.dont_write_bytecode = True
ADAPTER = os.getenv('DOLLHOUSE_REMOTE')


def clean_tail(tail, token=''):
    if token:
        tail = tail.replace(token,'[redacted]')
    safe = []
    for line in tail[-12000:].splitlines():
        if re.search(r'(?i)bearer|token|pass(word)?\s*[:=]|api[-_]?key|authorization|secret|credential|cookie',line):
            continue
        line = re.sub(r'(?i)File\s+"[^"]*[\\/](\w+\.py)"',r'File "\1"',line)
        line = re.sub(r'''["'][^"']*[\\/][^"']*["']''','[path]',line)
        line = re.sub(r'(?:[a-zA-Z]:|https?:)?[\\/][^\r\n]*','[path]',line)
        line = re.sub(r'[\w.+~=-]{32,}','[redacted]',line)
        line = ''.join(c for c in line if c.isprintable()).strip()
        if line:
            safe.append(line[:240])
    return '\n'.join(safe[-40:])


def load(name):
    spec = importlib.util.spec_from_file_location(name, Path(ADAPTER).expanduser() / (name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main(action, arg=None):
    if not ADAPTER:
        raise ValueError('Remote adapter not configured')
    mac = load('gpu_mac')
    host = mac.node_address()
    with socket.create_connection((host, 8765), timeout=2):
        pass
    os.environ.update(GPU_NODE_BASE=f'http://{host}:8765', GPU_NODE_PROXY='',
                      GPU_NODE_TOKEN=mac.read_key(getpass.getuser()).decode())
    runner = load('gpu_runner')
    url = runner.BASE + '/jobs'
    if action == 'probe':
        return
    if action == 'submit':
        response = runner.curl('-F', 'file=@input.zip', url, max_time=600)
        job = json.loads(response)['job_id']
        if not re.fullmatch('[A-Za-z0-9_-]{1,128}', job):
            raise ValueError()
        # The parent can restart while our upload is in flight.
        Path('receipt.tmp').write_text(job, encoding='ascii')
        Path('receipt.tmp').replace('receipt')
        print(job)
        return
    if not re.fullmatch('[A-Za-z0-9_-]{1,128}', arg):
        raise ValueError()
    url += '/' + arg
    if action == 'poll':
        record = json.loads(runner.curl(url, max_time=15))
        state = record['state']
        if state not in ('queued','running','done'):
            tail = clean_tail(record.get('log_tail') or '',runner.TOKEN)
            Path('log.txt').write_text(tail,encoding='utf-8')
        print(state if state in ('queued', 'running', 'done') else 'failed')
    elif action == 'fetch':
        runner.curl('-o', 'out.zip', url + '/out', max_time=900)


if __name__ == '__main__':
    try:
        main(*sys.argv[1:])
    except (Exception, SystemExit):
        # No runner diagnostics, remote logs or credentials on the HTTP side.
        sys.exit(1)
