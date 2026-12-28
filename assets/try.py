"""python3 assets/try.py <id>[,<id>]   One Blender at a time on this machine (16 GB): waits for its turn."""
import fcntl,subprocess,sys;from pathlib import Path
R=Path(__file__).resolve().parents[1];(R/'.work').mkdir(exist_ok=True)
with open(R/'.work/blender.lock','w') as f:
    fcntl.flock(f,fcntl.LOCK_EX);p=subprocess.run(['/Applications/Blender.app/Contents/MacOS/Blender','-b','--factory-startup','-P','assets/build.py','--','0','1',sys.argv[1]],cwd=R,capture_output=True,text=True,errors='replace')
print('\n'.join(l for l in (p.stdout+p.stderr).splitlines() if l.startswith('##') or 'Error' in l))
