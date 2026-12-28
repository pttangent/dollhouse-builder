"""Windows runner entry point. All arguments and code are fixed."""
import glob
import os
import subprocess

versions = sorted(glob.glob(os.path.expandvars(r'%LOCALAPPDATA%\Programs\Blender\*\blender.exe')))
blender = [p for p in versions if '5.2' in p or '5.3' in p] or versions
if not blender:
    raise SystemExit('Blender 5.x not found')
with subprocess.Popen([blender[-1], '-b', '--factory-startup', '--python-exit-code', '1',
                       '-P', 'scene.py', '--', 'OPTIX'], stdout=subprocess.PIPE,
                      stderr=subprocess.STDOUT, text=True, errors='replace') as process:
    for line in process.stdout:
        if line.startswith(('##', '  File', 'Traceback')) or 'Error' in line:
            print(line.rstrip(), flush=True)
raise SystemExit(process.returncode)
