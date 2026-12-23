"""Rasterizes Natural Earth (public domain) countries, seas and well-known regions to a half-degree grid of place names.
Usage: python3 scripts/build-place-grid.py <dir with the unzipped ne_50m_* folders> public/data/places.json"""
import sys, json, shapefile
from PIL import Image, ImageDraw
src, out = sys.argv[1], sys.argv[2]
W, H = 720, 360
names = ['']
def idx(n):
    if n not in names: names.append(n)
    return names.index(n)
rd = lambda n: shapefile.Reader(f'{src}/{n}/{n}.shp').iterShapeRecords()
A, B = Image.new('I', (W, H)), Image.new('I', (W, H))
def fill(im, shape, v):
    d = ImageDraw.Draw(im); pts = shape.points; ps = list(shape.parts) + [len(pts)]
    for a, b in zip(ps, ps[1:]):
        r = [((x + 180) * 2 - .5, (90 - y) * 2 - .5) for x, y in pts[a:b]]
        area = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(r, r[1:]))
        if len(r) > 2 and area > 0: d.polygon(r, fill=v)   # outer rings only (clockwise in lon/lat)
OCEAN = {'SOUTHERN OCEAN': 'the Southern Ocean', 'INDIAN OCEAN': 'the Indian Ocean', 'Golfo de California': 'the Gulf of California', 'Bahía de Campeche': 'the Gulf of Mexico', 'Golfe du Lion': 'the Mediterranean Sea', 'Golfo de Panamá': 'the Gulf of Panama', 'Río de la Plata': 'the Río de la Plata', 'Golfo San Jorge': 'the South Atlantic'}
seas = []
for r in rd('ne_50m_geography_marine_polys'):
    n = r.record['name']
    if any(k in n for k in ('River', 'Inner', 'Shelikhova', 'North Western')): continue
    n = OCEAN.get(n) or ('' if n in ('Baffin Bay', 'Hudson Bay', 'James Bay', 'Cook Inlet', 'Bristol Bay', 'Ungava Bay', 'Chesapeake Bay', 'Melville Bay', 'Bo Hai', 'Viscount Melville Sound') else 'the ') + n.replace(' Ocean', '' if 'tlantic' in n or 'acific' in n else ' Ocean')
    b = r.shape.bbox; seas.append(((b[2]-b[0])*(b[3]-b[1]), n, r.shape))
for _, n, s in sorted(seas, key=lambda x: -x[0]): fill(A, s, idx(n))
THE = {'United States of America': 'the United States', 'Philippines': 'the Philippines', 'Netherlands': 'the Netherlands', 'Democratic Republic of the Congo': 'the Democratic Republic of the Congo', 'Republic of the Congo': 'the Republic of the Congo', 'Dominican Republic': 'the Dominican Republic', 'Central African Republic': 'the Central African Republic', 'United Kingdom': 'the United Kingdom', 'United Arab Emirates': 'the United Arab Emirates', 'The Bahamas': 'the Bahamas', 'Solomon Islands': 'the Solomon Islands', 'Falkland Islands': 'the Falkland Islands', 'Maldives': 'the Maldives', 'United Republic of Tanzania': 'Tanzania', 'Republic of Serbia': 'Serbia', 'French Southern and Antarctic Lands': 'the Kerguelen Islands'}
for r in rd('ne_50m_admin_0_countries'):
    n = r.record['ADMIN']; fill(A, r.shape, idx(THE.get(n, n)))
R = {'SAHARA': 'the Sahara', 'HIMALAYAS': 'the Himalayas', 'ANDES': 'the Andes', 'ROCKY MOUNTAINS': 'the Rocky Mountains', 'CONGO BASIN': 'the Congo Basin', 'AMAZON BASIN': 'the Amazon Basin', 'GOBI DESERT': 'the Gobi Desert', 'PLATEAU OF TIBET': 'the Tibetan Plateau', 'KALAHARI DESERT': 'the Kalahari', 'GREAT BASIN': 'the Great Basin', 'ALPS': 'the Alps', 'TIAN SHAN': 'the Tian Shan', 'URAL MOUNTAINS': 'the Urals', 'NAMIB DESERT': 'the Namib Desert', 'DESIERTO DE ATACAMA': 'the Atacama Desert', "RUB’ AL KHALI": 'the Empty Quarter', 'GREAT VICTORIA DESERT': 'the Great Victoria Desert', 'GREAT SANDY DESERT': 'the Great Sandy Desert', 'HAWAIIAN ISLANDS': 'Hawaii', 'CENTRAL SIBERIAN PLATEAU': 'the Central Siberian Plateau', 'APPALACHIAN MTS.': 'the Appalachians', 'ETHIOPIAN HIGHLANDS': 'the Ethiopian Highlands', 'BORNEO': 'Borneo', 'SUMATRA': 'Sumatra', 'NEW GUINEA': 'New Guinea', 'TASMANIA': 'Tasmania', 'MADAGASCAR': '', 'ALEUTIAN ISLANDS': 'the Aleutian Islands', 'TAKLIMAKAN DESERT': 'the Taklamakan Desert', 'THAR DESERT': 'the Thar Desert', 'CASCADE RANGE': 'the Cascades', 'HINDU KUSH': 'the Hindu Kush', 'CARPATHIAN MOUNTAINS': 'the Carpathians', 'ATLAS MOUNTAINS': 'the Atlas Mountains', 'CAUCASUS MTS.': 'the Caucasus', 'KAMCHATKA': 'Kamchatka'}
reg = []
for r in rd('ne_50m_geography_regions_polys'):
    n = R.get(r.record['NAME'])
    if n: b = r.shape.bbox; reg.append(((b[2]-b[0])*(b[3]-b[1]), n, r.shape))
for _, n, s in sorted(reg, key=lambda x: -x[0]): fill(B, s, idx(n))
def rle(im):
    rows = []
    px = im.load()
    for y in range(H):
        row, x = [], 0
        while x < W:
            v, k = px[x, y], x
            while x < W and px[x, y] == v: x += 1
            row += [v, x - k]
        rows.append(row)
    return rows
a = rle(A); json.dump({'w': W, 'h': H, 'names': names, 'main': a, 'region': rle(B), 'credit': 'Natural Earth (public domain)'}, open(out, 'w'), separators=(',', ':'), ensure_ascii=False)
px = A.load(); print(len(names), sum(1 for y in range(H) for x in range(W) if not px[x, y]))
for n, lat, lon in [('sp', -40, -130), ('br', -5, -62), ('us', 40, -100), ('sah', 23, 10), ('it', 42, 13), ('jp', 36, 138), ('caspian', 41, 51), ('fr',47,2),('zaf',-29,25)]:
    print(n, names[px[int((lon+180)*2), int((90-lat)*2)]], '|', names[B.load()[int((lon+180)*2), int((90-lat)*2)]])
