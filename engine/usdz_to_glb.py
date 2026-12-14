#!/usr/bin/env python3
"""Turn a Meshy .usdz into a small .glb for Siege projectiles.

  python3 engine/usdz_to_glb.py <in.usdz> <out.glb> [--tris 5000] [--tex 1024]

Uses only macOS tools (usdcat, sips) and the standard library:
  1. unzip the .usdz, convert its .usdc to text with usdcat
  2. read the mesh (points, triangles, per-vertex UVs)
  3. simplify by vertex clustering (vertices that share a small grid cell AND a UV cell merge; triangles that collapse
     are dropped), shrinking the grid until it is under --tris triangles
  4. color each merged vertex with the average texture color it replaced (sips makes a BMP to sample), smooth
     normals, write a GLB with vertex colors
"""
import json, math, os, re, struct, subprocess, sys, tempfile, zipfile


def floats(s):
    return [float(x) for x in re.findall(r'-?\d+(?:\.\d+)?(?:e-?\d+)?', s)]


def read_usda(path):
    txt = open(path).read()
    def arr(name):
        m = re.search(name + r' = \[(.*?)\]', txt, re.S)
        if not m:
            raise SystemExit(f'no {name} in {path}')
        return m.group(1)
    counts = [int(x) for x in arr(r'int\[\] faceVertexCounts').split(',')]
    idx = [int(x) for x in arr(r'int\[\] faceVertexIndices').split(',')]
    p = floats(arr(r'point3f\[\] points'))
    st = floats(arr(r'texCoord2f\[\] primvars:st'))
    pts = [tuple(p[i:i + 3]) for i in range(0, len(p), 3)]
    uvs = [tuple(st[i:i + 2]) for i in range(0, len(st), 2)]
    if len(uvs) != len(pts):
        raise SystemExit('expected per-vertex UVs')
    tris, k = [], 0
    for c in counts:   # fan-triangulate anything that isn't a triangle
        for j in range(1, c - 1):
            tris.append((idx[k], idx[k + j], idx[k + j + 1]))
        k += c
    return pts, uvs, tris


def read_bmp(path):
    """24/32-bit BMP (what sips writes) -> (w, h, rows bottom-up, bytes per pixel)."""
    d = open(path, 'rb').read()
    off, w, h, bpp = struct.unpack_from('<I', d, 10)[0], struct.unpack_from('<i', d, 18)[0], struct.unpack_from('<i', d, 22)[0], struct.unpack_from('<H', d, 28)[0]
    bp = bpp // 8; stride = (w * bp + 3) & ~3
    return w, abs(h), d, off, bp, stride, h > 0


def sampler(bmp):
    w, h, d, off, bp, stride, bottom_up = bmp
    def at(u, v):   # USD UVs: v = 0 at the bottom
        x = min(w - 1, max(0, int((u % 1) * w))); y = min(h - 1, max(0, int((v % 1) * h)))
        row = y if bottom_up else h - 1 - y
        i = off + row * stride + x * bp
        return d[i + 2], d[i + 1], d[i]
    return at


def cluster(pts, uvs, tris, grid, color):
    """Vertex clustering: vertices in the same grid cell merge into one (average position, average texture color).
    Triangles whose corners collapse are dropped. Output is an indexed mesh with vertex colors (no texture: a
    simplified mesh can't keep a texture's UV layout, so the colors are baked into the vertices instead)."""
    lo = [min(p[i] for p in pts) for i in range(3)]
    hi = [max(p[i] for p in pts) for i in range(3)]
    size = max(hi[i] - lo[i] for i in range(3)) or 1
    cell = size / grid
    key_of, groups = [], {}
    for p in pts:
        k = (int((p[0] - lo[0]) / cell), int((p[1] - lo[1]) / cell), int((p[2] - lo[2]) / cell))
        key_of.append(groups.setdefault(k, len(groups)))
    acc = [[0.0] * 7 for _ in groups]
    for i, g in enumerate(key_of):
        a = acc[g]; p = pts[i]; r, gg, bb = color(*uvs[i])
        a[0] += p[0]; a[1] += p[1]; a[2] += p[2]; a[3] += r; a[4] += gg; a[5] += bb; a[6] += 1
    seen, out = set(), []
    for x, y, z in tris:
        A, B, C = key_of[x], key_of[y], key_of[z]
        if A == B or B == C or A == C:
            continue
        k = tuple(sorted((A, B, C)))
        if k in seen:
            continue
        seen.add(k); out.append((A, B, C))
    used = sorted({v for t in out for v in t}); remap = {v: i for i, v in enumerate(used)}
    lin = lambda c: (c / 255) ** 2.2   # glTF vertex colors are linear
    P = [(acc[v][0] / acc[v][6], acc[v][1] / acc[v][6], acc[v][2] / acc[v][6]) for v in used]
    K = [(lin(acc[v][3] / acc[v][6]), lin(acc[v][4] / acc[v][6]), lin(acc[v][5] / acc[v][6])) for v in used]
    F = [(remap[a], remap[b], remap[c]) for a, b, c in out]
    # (Clustering folds some triangles, so these normals are rough: the game draws these flat-shaded and two-sided.)
    return P, normals(P, F), K, F


def normals(P, tris):
    N = [[0.0, 0.0, 0.0] for _ in P]
    for a, b, c in tris:
        ax, ay, az = P[a]; bx, by, bz = P[b]; cx, cy, cz = P[c]
        ux, uy, uz = bx - ax, by - ay, bz - az; vx, vy, vz = cx - ax, cy - ay, cz - az
        n = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
        for v in (a, b, c):
            N[v][0] += n[0]; N[v][1] += n[1]; N[v][2] += n[2]
    out = []
    for n in N:
        l = math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) or 1
        out.append((n[0] / l, n[1] / l, n[2] / l))
    return out


def write_glb(path, P, N, K, tris):
    def pad(b, c=b'\0'):
        return b + c * ((4 - len(b) % 4) % 4)
    pos = b''.join(struct.pack('<3f', *p) for p in P)
    nor = b''.join(struct.pack('<3f', *n) for n in N)
    col = b''.join(struct.pack('<3f', *k) for k in K)
    big = len(P) > 65535
    ind = b''.join(struct.pack('<3I' if big else '<3H', *t) for t in tris)
    chunks, views, off = [], [], 0
    for data, target in ((pos, 34962), (nor, 34962), (col, 34962), (ind, 34963)):
        d = pad(data); v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data), 'target': target}
        views.append(v); chunks.append(d); off += len(d)
    binc = b''.join(chunks)
    lo = [min(p[i] for p in P) for i in range(3)]; hi = [max(p[i] for p in P) for i in range(3)]
    js = {
        'asset': {'version': '2.0', 'generator': 'brawlpets usdz_to_glb'},
        'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0}],
        'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'COLOR_0': 2}, 'indices': 3, 'material': 0}]}],
        'materials': [{'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0.0, 'roughnessFactor': 0.6}}],
        'accessors': [
            {'bufferView': 0, 'componentType': 5126, 'count': len(P), 'type': 'VEC3', 'min': lo, 'max': hi},
            {'bufferView': 1, 'componentType': 5126, 'count': len(N), 'type': 'VEC3'},
            {'bufferView': 2, 'componentType': 5126, 'count': len(K), 'type': 'VEC3'},
            {'bufferView': 3, 'componentType': 5125 if big else 5123, 'count': len(tris) * 3, 'type': 'SCALAR'},
        ],
        'bufferViews': views,
        'buffers': [{'byteLength': len(binc)}],
    }
    j = pad(json.dumps(js, separators=(',', ':')).encode(), b' ')
    glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(binc))
    glb += struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(binc), 0x004E4942) + binc
    open(path, 'wb').write(glb)


def main():
    a = sys.argv[1:]
    if len(a) < 2:
        raise SystemExit(__doc__)
    src, dst = a[0], a[1]
    tris_max = int(a[a.index('--tris') + 1]) if '--tris' in a else 5000
    tex = int(a[a.index('--tex') + 1]) if '--tex' in a else 1024
    with tempfile.TemporaryDirectory() as d:
        zipfile.ZipFile(src).extractall(d)
        usdc = next(os.path.join(r, f) for r, _, fs in os.walk(d) for f in fs if f.endswith('.usdc'))
        usda = os.path.join(d, 'm.usda')
        subprocess.run(['usdcat', usdc, '-o', usda], check=True)
        pts, uvs, tris = read_usda(usda)
        diffuse = next((os.path.join(r, f) for r, _, fs in os.walk(d) for f in fs if 'diffuse' in f.lower() or 'basecolor' in f.lower()), None)
        if not diffuse:
            raise SystemExit('no diffuse texture')
        bmp = os.path.join(d, 'tex.bmp')
        subprocess.run(['sips', '-s', 'format', 'bmp', '-Z', str(tex), diffuse, '--out', bmp], check=True, capture_output=True)
        color = sampler(read_bmp(bmp))
    grid = 64
    while True:
        P, N, K, F = cluster(pts, uvs, tris, grid, color)
        if len(F) <= tris_max or grid <= 8:
            break
        grid = int(grid * 0.85)
    write_glb(dst, P, N, K, F)
    print(f'{os.path.basename(src)}: {len(tris)} -> {len(F)} tris (grid {grid}), {os.path.getsize(dst) // 1024} KB')


if __name__ == '__main__':
    main()
