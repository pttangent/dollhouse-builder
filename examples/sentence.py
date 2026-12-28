#!/usr/bin/env python3
"""Run from the repository with Python 3 and Node 22+. Writes to a new directory."""
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def main():
    sentence = sys.argv[1] if len(sys.argv)>1 else '兩個人和一隻狗，在家工作，喜歡下午的光'
    if not (ROOT/'web/core/design/index.js').is_file():
        raise SystemExit('No design engine in this checkout. Restore web/core/design/index.js to build from words.')
    out = Path(sys.argv[2] if len(sys.argv)>2 else 'example-home')
    if out.exists():
        raise SystemExit('Choose a new directory as the second argument.')
    out.mkdir(parents=True)
    plan = out/'house.json'

    def run(*args):
        result = subprocess.run([sys.executable, ROOT/'dh.py', '--json', *args],
                                capture_output=True, text=True, encoding='utf8')
        data = json.loads(result.stdout)
        if result.returncode:
            raise SystemExit(data.get('error') if isinstance(data,dict) else data)
        return data

    home = run('new', sentence, '--out', plan)
    issues = run('check', plan)
    picture = run('render', plan)
    (out/'credits.json').write_text(json.dumps(picture['credits'],ensure_ascii=False,indent=2),encoding='utf8')
    print(f"{len(home['rooms'])} rooms, {len(home['items'])} things, {len(issues)} notes to review.")
    print(picture['file'])
    print(f'python3 dh.py open "{plan}"')


if __name__ == '__main__':
    main()
