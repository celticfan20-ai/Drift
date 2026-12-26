"""python3 -I scripts/pano/fetch-usgs.py <work folder> moon|titan : downloads only the piece we need of two USGS maps (rows of the file, by range).
moon: heights from LRO's laser and Kaguya's camera, 59 m a pixel (NASA/JAXA/USGS), 14-22 N, 60-74 E -> dl/moon.npy. titan: Cassini radar mosaic, 351 m a pixel (NASA/JPL-Caltech/ASI/USGS), north of 72 N -> dl/titansar.npy"""
import io, sys, urllib.request, numpy as np, tifffile
from concurrent.futures import ThreadPoolExecutor
S, what = sys.argv[1:3]; B = 'https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/'
def rng(u, a, n):
    for k in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(u, headers={'Range': f'bytes={a}-{a + n - 1}'}), timeout=30).read()
        except Exception as e: err = e
    raise err
class Far(io.RawIOBase): # a file read over the network, a megabyte at a time
    def __init__(s, u): s.u, s.p, s.c = u, 0, {}; s.n = int(urllib.request.urlopen(urllib.request.Request(u, method='HEAD'), timeout=30).headers['Content-Length'])
    def seekable(s): return True
    def readable(s): return True
    def tell(s): return s.p
    def seek(s, o, w=0): s.p = o if w == 0 else s.p + o if w == 1 else s.n + o; return s.p
    def read(s, n=-1):
        n = s.n - s.p if n < 0 else n; out = b''; q = 1 << 20
        while n > 0 and s.p < s.n:
            b = s.p // q
            if b not in s.c: s.c[b] = rng(s.u, b * q, min(q, s.n - b * q))
            d = s.c[b][s.p - b * q:][:n]; out += d; s.p += len(d); n -= len(d)
        return out
def piece(name, box): # box(width, height) -> rows, columns
    f = Far(B + name); t = tifffile.TiffFile(f); p = t.pages[0]; H, W = p.shape[:2]; r0, r1, c0, c1 = box(W, H); print(name, p.shape, p.dtype, 'tiled' if p.is_tiled else f'strips of {p.rowsperstrip}', p.compression, r0, r1, c0, c1, flush=True)
    if p.is_tiled: th, tw = p.tilelength, p.tilewidth; J = [(i, j) for i in range(r0 // th, (r1 - 1) // th + 1) for j in range(c0 // tw, (c1 - 1) // tw + 1)]; nw = (W + tw - 1) // tw
    else: th, tw = p.rowsperstrip, W; J = [(i, 0) for i in range(r0 // th, (r1 - 1) // th + 1)]; nw = 1
    out = np.zeros((r1 - r0, c1 - c0), p.dtype); plain = p.compression == 1 and not p.is_tiled and th == 1
    def one(ij):
        i, j = ij; k = i * nw + j; o, n = p.dataoffsets[k], p.databytecounts[k]
        if n == 0: return
        if plain: out[i - r0] = np.frombuffer(rng(f.u, o + c0 * p.dtype.itemsize, (c1 - c0) * p.dtype.itemsize), p.parent.byteorder + p.dtype.str[1:]); return
        a = p.decode(rng(f.u, o, n), k)[0]; a = np.asarray(a).reshape(-1, np.asarray(a).shape[-2] if np.asarray(a).shape[-1] == 1 else np.asarray(a).shape[-1]); y, x = i * th, j * tw
        ya, yb, xa, xb = max(y, r0), min(y + a.shape[0], r1), max(x, c0), min(x + a.shape[1], c1); out[ya - r0:yb - r0, xa - c0:xb - c0] = a[ya - y:yb - y, xa - x:xb - x]
    list(ThreadPoolExecutor(24).map(one, J)); return out
if what == 'moon': A = piece('LolaKaguya_Topo/Lunar_LRO_LOLAKaguya_DEMmerge_60N60S_512ppd.tif', lambda W, H: (int((60 - 22) * 512), int((60 - 14) * 512), int((180 + 60) * 512), int((180 + 74) * 512))); np.save(f'{S}/dl/moon.npy', A)
else: A = piece('Titan_SAR_HiSAR_MosaicThru_T104_Jan2015_clon180_128ppd.tif', lambda W, H: (0, int(H * 18 / 180), 0, W)); np.save(f'{S}/dl/titansar.npy', A)
print(A.shape, np.percentile(A, [0, 1, 50, 99, 100]))
