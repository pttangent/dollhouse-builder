"""Run from the project root. Use the same machine-wide project lock as assets/try.py."""
import fcntl
from pathlib import Path
import subprocess

Path('.work/light').mkdir(exist_ok=True, parents=True)
with open('.work/blender.lock', 'r') as lock:
    fcntl.flock(lock, fcntl.LOCK_EX)
    subprocess.run(['/Applications/Blender.app/Contents/MacOS/Blender', '-b', '--factory-startup',
                    '--python-exit-code', '1', '-P', 'tests/light/ao.py', '--', '--test-ao'], check=True)
