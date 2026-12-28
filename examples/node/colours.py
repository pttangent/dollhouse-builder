"""Optional macOS cache builder. Run after replacing catalogue textures."""
import ctypes as c
import hashlib
import json
from pathlib import Path
import struct


def system(name):
    return c.CDLL('/System/Library/Frameworks/' + name + '.framework/' + name)


def func(lib, name, returns, *args):
    f = getattr(lib, name)
    f.restype, f.argtypes = returns, args
    return f


class Rect(c.Structure):
    _fields_ = [(x, c.c_double) for x in 'xywh']


def textures(path):
    b = path.read_bytes()
    size = struct.unpack_from('<I', b, 12)[0]
    g = json.loads(b[20:20+size])
    for m in g.get('materials', []):
        tex = m.get('pbrMetallicRoughness', {}).get('baseColorTexture')
        if not tex:
            continue
        t = g['textures'][tex['index']]
        source = t.get('extensions', {}).get('EXT_texture_webp', t).get('source')
        if source is None:
            continue
        v = g['bufferViews'][g['images'][source]['bufferView']]
        start = 28 + size + v.get('byteOffset', 0)
        yield b[start:start+v['byteLength']]


def main():
    p, n = c.c_void_p, c.c_size_t
    cf, cg, io = map(system, ['CoreFoundation', 'CoreGraphics', 'ImageIO'])
    release = func(cf, 'CFRelease', None, p)
    data = func(cf, 'CFDataCreate', p, p, p, n)
    source = func(io, 'CGImageSourceCreateWithData', p, p, p)
    image = func(io, 'CGImageSourceCreateImageAtIndex', p, p, n, p)
    draw = func(cg, 'CGContextDrawImage', None, p, Rect, p)
    cs = func(cg, 'CGColorSpaceCreateDeviceRGB', p)()
    pixels = c.create_string_buffer(32*32*4)
    ctx = func(cg, 'CGBitmapContextCreate', p, p, n, n, n, n, p, c.c_int)(pixels, 32, 32, 8, 128, cs, 1)
    cache = {}
    folder = Path(__file__).resolve().parent
    for path in (folder.parents[1]/'web/public/items').glob('*.glb'):
        for raw in textures(path):
            key = hashlib.sha256(raw).hexdigest()[:16]
            if key in cache:
                continue
            d = data(None, raw, len(raw))
            s = source(d, None)
            i = image(s, 0, None) if s else None
            if i:
                c.memset(pixels, 0, len(pixels))
                draw(ctx, Rect(0, 0, 32, 32), i)
                buf = pixels.raw
                alpha = sum(buf[3::4])
                if alpha:
                    cache[key] = ''.join('%02x' % min(255, round(sum(buf[j::4])*255/alpha)) for j in range(3))
            for obj in (d, s, i):
                if obj:
                    release(obj)
    release(ctx)
    release(cs)
    (folder/'colours.json').write_text(json.dumps(cache, sort_keys=True, indent=1)+'\n')


if __name__ == '__main__':
    main()
