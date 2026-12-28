"""Binary glTF helpers, shared by Blender and the Mac packer."""
import json
import struct


def unpack(data):
    magic, version, size, n, kind = struct.unpack_from('<4sIII4s', data)
    if (magic, version, size, kind) != (b'glTF', 2, len(data), b'JSON'):
        raise ValueError('Invalid GLB')
    doc = json.loads(data[20:20+n])
    length, kind = struct.unpack_from('<I4s', data, 20+n)
    if kind != b'BIN\0' or length + 28 + n != size:
        raise ValueError('Invalid binary chunk')
    return doc, data[28+n:]


def pack(doc, binary):
    doc['buffers'] = [{'byteLength': len(binary)}]
    header = json.dumps(doc, separators=(',', ':'), allow_nan=False).encode()
    header += b' ' * (-len(header) % 4)
    binary = bytes(binary) + bytes(-len(binary) % 4)
    return (struct.pack('<4sIII4s', b'glTF', 2, 28+len(header)+len(binary), len(header), b'JSON')
            + header + struct.pack('<I4s', len(binary), b'BIN\0') + binary)


def append(binary, data):
    binary.extend(bytes(-len(binary) % 4))
    start = len(binary)
    binary.extend(data)
    return dict(buffer=0, byteOffset=start, byteLength=len(data))
