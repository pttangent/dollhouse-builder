"""Blender 5.x. Call ao(o) after joining, applying scale and decimating.
Wrap the existing export in 'with byte_ao():' and pass export_attributes=True.
Draco must see _AO before encoding, since it may reorder or merge vertices.
Use verify(path) on the result. GLTFLoader lowercases _AO to _ao.
"""
from contextlib import contextmanager
import json
from pathlib import Path
import struct
import sys
import numpy as np
from mathutils.bvhtree import BVHTree


def ao(obj):
    mesh = obj.data
    mesh.calc_loop_triangles()
    n = len(mesh.vertices)
    pos = np.empty((n, 3), dtype='f')
    normal = np.empty_like(pos)
    mesh.vertices.foreach_get('co', pos.ravel())
    mesh.vertices.foreach_get('normal', normal.ravel())
    tri = np.empty((len(mesh.loop_triangles), 3), dtype=np.int32)
    mesh.loop_triangles.foreach_get('vertices', tri.ravel())
    tree = BVHTree.FromPolygons(pos.tolist(), tri.tolist(), all_triangles=True)
    radius = max(.003, np.linalg.norm(np.ptp(pos, axis=0)) * .105)
    origin = pos + normal * (radius * .001)
    # Frisvad's orthogonal frame keeps the poles well conditioned.
    x, y, z = normal.T
    s = np.where(z < 0, -1., 1.)
    k = -1. / (s + z)
    u = np.column_stack((1+s*x*x*k, s*x*y*k, -s*x)).astype('f')
    v = np.column_stack((x*y*k, s+y*y*k, -y)).astype('f')
    sample = np.arange(48, dtype='f') + .5
    theta = 2.39996323 * sample
    r = np.sqrt(sample / 48)
    hemisphere = np.stack((r*np.cos(theta), r*np.sin(theta), np.sqrt(1-r*r)))
    dirs = np.stack((u, v, normal), axis=2) @ hemisphere
    cast = tree.ray_cast
    values = np.empty(n, dtype=np.int8)
    for i, p in enumerate(origin.tolist()):
        occlusion = 0.
        for direction in dirs[i].T.tolist():
            hit = cast(p, direction, radius)[3]
            if hit is not None:
                occlusion += 1. - hit / radius
        values[i] = round(255 * (1 - occlusion / 48)) - 128
    attr = mesh.attributes.get('_AO') or mesh.attributes.new('_AO', 'INT8', 'POINT')
    if attr.domain != 'POINT' or attr.data_type != 'INT8':
        raise ValueError('Existing _AO needs to be a point INT8 attribute')
    attr.data.foreach_set('value', values)
    mesh.update()
    return values.astype(np.int16) + 128


@contextmanager
def byte_ao():
    # The stock Blender exporter widens INT8 to FLOAT. Keep this conversion
    # scoped to this export and after the exporter's seam/normal splits.
    from io_scene_gltf2.blender.exp import primitive_attributes as attrs
    from io_scene_gltf2.io.exp.binary_data import BinaryData
    from io_scene_gltf2.io.com.constants import ComponentType, BufferViewTarget
    original = attrs.gather_primitive_attributes

    def gather(primitive, settings):
        result = original(primitive, settings)
        a = result.get('_AO')
        if a is not None:
            raw = np.frombuffer(a.buffer_view.data, dtype='<f4')
            if len(raw) != a.count or a.type != 'SCALAR':
                raise ValueError('Unexpected _AO conversion in the glTF exporter')
            data = (raw + 128).clip(0, 255).astype(np.uint8)
            a.buffer_view = BinaryData(data.tobytes(), BufferViewTarget.ARRAY_BUFFER)
            a.component_type = ComponentType.UnsignedByte
            a.normalized = True
        return result

    attrs.gather_primitive_attributes = gather
    try:
        yield
    finally:
        attrs.gather_primitive_attributes = original


def verify(path):
    with Path(path).open('rb') as f:
        f.seek(12)
        size, = struct.unpack('<I', f.read(4))
        f.read(4)
        doc = json.loads(f.read(size))
    for mesh in doc['meshes']:
        for p in mesh['primitives']:
            attrs = p['attributes']
            a = doc['accessors'][attrs['_AO']]
            assert a['componentType'] == 5121 and a['type'] == 'SCALAR' and a['normalized']
            assert a['count'] == doc['accessors'][attrs['POSITION']]['count']
            draco = p.get('extensions', {}).get('KHR_draco_mesh_compression')
            if draco:
                assert '_AO' in draco['attributes']


if __name__ == '__main__' and '--test-ao' in sys.argv:
    import bpy
    from time import perf_counter
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # Four close curved surfaces, 25,088 triangles.
    for x in (-.51, .51):
        for y in (-.51, .51):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=50, radius=.5, location=(x, y, 0))
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.join()
    obj = bpy.context.object
    start = perf_counter()
    out = ao(obj)
    print('AO seconds', round(perf_counter()-start, 3), 'triangles', len(obj.data.loop_triangles),
          'vertices', len(out), 'byte range', out.min(), out.max(), flush=True)
    assert out.min() < 230 and out.max() == 255
    for draco in (True, False):
        path = Path('.work/light/ao' + ('-draco' if draco else '') + '.glb').resolve()
        with byte_ao():
            bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_attributes=True,
                                      export_draco_mesh_compression_enable=draco, export_animations=False)
        verify(path)
        print('Verified', path.name)
