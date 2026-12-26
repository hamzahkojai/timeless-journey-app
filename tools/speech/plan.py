"""Writes android/app/src/main/assets/talk/plan.bin: all of the finished model that isn't in the download.

usage: plan.py model.safetensors malay-q5.bin plan.bin
Both files hold the same weights in the same order, so the phone can turn one into the other as it comes in (VoiceFile.java).
"""
import json, os, struct, sys
source, made, out = sys.argv[1:4]
with open(source, 'rb') as f:
    n = struct.unpack('<Q', f.read(8))[0]
    head = json.loads(f.read(n))
weights = sorted(v['data_offsets'] + [v['dtype'], k] for k, v in head.items() if k != '__metadata__')
g = open(made, 'rb').read()
p = 48
a, b = struct.unpack_from('<2i', g, p)
p += 8 + a * b * 4
count, = struct.unpack_from('<i', g, p)
p += 4
for _ in range(count):
    p += 4 + struct.unpack_from('<i', g, p)[0]
# Big-endian, the way Java reads: where the weights begin, the size of the download, the front of the file, then each weight.
o = struct.pack('>iqi', 8 + n, os.path.getsize(source), p) + g[:p] + struct.pack('>i', len(weights))
at = 0
for start, end, kind, name in weights:
    dims, length, ft = struct.unpack_from('<3i', g, p)
    header = 12 + 4 * dims + length
    given = (end - start) // 2
    shape = struct.unpack_from(f'<{dims}i', g, p + 12)
    size = 1
    for d in shape:
        size *= d
    # The published word list has a few rows more than are used. They are at the end.
    amount = size
    assert kind == 'BF16' and start == at and size <= given and ft in (0, 1, 6), name
    at = end
    o += struct.pack('>i', header) + g[p:p + header] + struct.pack('>bii', ft, amount, given)
    p += header + {0: amount * 4, 1: amount * 2, 6: amount // 32 * 22}[ft]
assert p == len(g) and 8 + n + at == os.path.getsize(source)
open(out, 'wb').write(o)
