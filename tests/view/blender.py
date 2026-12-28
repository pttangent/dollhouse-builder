"""Use the same exclusive lock as the catalogue's Blender jobs."""
from pathlib import Path
import sys

if '--' not in sys.argv:
    import fcntl
    import subprocess

    lock = Path(__file__).resolve().parents[2] / '.work' / 'blender.lock'
    with lock.open('rb') as handle:
        fcntl.flock(handle, fcntl.LOCK_EX)
        subprocess.run(['/Applications/Blender.app/Contents/MacOS/Blender', '-b', '--factory-startup',
                        '-t', '2', '--python-exit-code', '1', '-P', __file__, '--', sys.argv[1]], check=True)
else:
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=sys.argv[-1])
    objects = bpy.context.scene.objects
    assert 'lamp-one' in objects
    assert any('ceiling' in obj.name for obj in objects)
    assert not any('ground' in obj.name or 'helper' in obj.name for obj in objects)
    assert any(obj.type == 'LIGHT' and obj.data.energy > 0 for obj in objects)
    assert any(obj.type == 'MESH' and obj.name.startswith('lamp-one') for obj in objects)
    assert any(image.size[0] >= 256 and image.packed_file for image in bpy.data.images)
    print('Export verified:', len(objects), 'objects, packed PBR colour map and punctual light')
