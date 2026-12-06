"""Rebuild plans/*.cachelog from the source PDFs (needs poppler pdftoppm and ImageMagick convert).
frames.json holds each PDF page's corner coordinates as the app's GeoPDF reader returns them."""
import json, math, subprocess, base64, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = ROOT + '/plans'
os.makedirs(OUT, exist_ok=True)
frames = json.load(open('' + os.path.dirname(os.path.abspath(__file__)) + '/frames.json'))
TMP = '/tmp/test-maps-img'
os.makedirs(TMP, exist_ok=True)

# name, pdf stem, crop (x0,y0,x1,y1 as fractions of the page picture), block centre (fraction in crop), block size m (w,h), label
SPECS = [
    ('wa-portrait', 'WA_Abercrombie_Mountain_OE_N_20170313_TM_geo', (0, 0, 1, 1), (0.5, 0.68), (1500, 900)),
    ('ak-island-square', 'AK_Afognak_B-3_NW_20210803_TM_geo', (0.5, 0.5, 0.95, 0.82), (0.62, 0.62), (1200, 800)),
    ('mt-landscape', 'MT_Abbott_Lake_20170504_TM_geo', (0.0, 0.22, 1, 0.62), (0.5, 0.5), (2200, 1100)),
    ('or-long-thin', 'OR_Acty_Mountain_20170313_TM_geo', (0, 0.42, 1, 0.55), (0.55, 0.5), (1800, 380)),
    ('mt-tall-thin', 'MT_Abbott_Lake_20170504_TM_geo', (0.3, 0.08, 0.5, 0.84), (0.5, 0.5), (500, 1700)),
]


def lerp(a, b, t):
    return a + (b - a) * t


def at(corners, u, v):
    tl, tr, br, bl = corners
    top = [lerp(tl[i], tr[i], u) for i in (0, 1)]
    bot = [lerp(bl[i], br[i], u) for i in (0, 1)]
    return [lerp(top[i], bot[i], v) for i in (0, 1)]


for name, stem, (cx0, cy0, cx1, cy1), (bu, bv), (bw, bh) in SPECS:
    fr = frames[stem + '.pdf']
    pdf = f'{ROOT}/{stem}.pdf'
    if not os.path.exists(pdf):
        pdf = f'{ROOT}/_nogit/{stem}.pdf'  # licence not clear enough to commit
    if not os.path.exists(pdf):
        print('skip', name, '(no PDF)'); continue
    # picture of the whole page at 1 px per pt (1638 x 2088), then crop
    W, H = 1638, 2088
    base = f'{TMP}/{name}'
    subprocess.check_call(['pdftoppm', '-r', '72', '-png', '-singlefile', pdf, base + '_full'])
    x0, y0, x1, y1 = [round(v) for v in (cx0 * W, cy0 * H, cx1 * W, cy1 * H)]
    png = base + '.png'
    subprocess.check_call(['convert', base + '_full.png', '-crop', f'{x1 - x0}x{y1 - y0}+{x0}+{y0}', '+repage', png])
    corners_page = fr['corners']
    # page corners at fractions
    sub = [at(corners_page, cx0, cy0), at(corners_page, cx1, cy0), at(corners_page, cx1, cy1), at(corners_page, cx0, cy1)]
    c = at(sub, bu, bv)
    lat = c[1]
    mlat = 111320.0
    mlng = 111320.0 * math.cos(math.radians(lat))
    def pt(dx, dy):  # metres east, north of centre
        return [round(c[0] + dx / mlng, 6), round(c[1] + dy / mlat, 6)]
    cols, rows = 3, 2
    pw, ph = bw / cols, bh / rows
    pieces = []
    for r in range(rows):
        for q in range(cols):
            xa = -bw / 2 + q * pw + 8
            xb = -bw / 2 + (q + 1) * pw - 8
            ya = bh / 2 - (r + 1) * ph + 8
            yb = bh / 2 - r * ph - 8
            # slightly irregular
            j = (q * 3 + r * 5) % 7 * 0.01 * pw
            pieces.append({'id': f'pc{r}{q}', 'name': f'Piece {r * cols + q + 1}',
                           'polygon': [pt(xa, ya), pt(xb - j, ya + j), pt(xb, yb), pt(xa + j, yb - j)],
                           'prescription': {'spacingM': 2.3, 'densityPerHa': 1600, 'species': ['Sx', 'Pl']}})
    caches = []
    for i, (fx, fy) in enumerate([(0.0, 0.5), (0.5, 0.0), (1.0, 0.5), (0.5, 1.0)][:3 if bw > 2 * bh else 4]):
        caches.append({'id': f'ca{i}', 'name': f'Cache {i + 1}', 'position': pt(-bw / 2 + fx * bw, -bh / 2 + fy * bh),
                       'trees': [{'species': 'Sx', 'count': 3200}, {'species': 'Pl', 'count': 1800}]})
    planters = [{'id': 'sam', 'name': 'Sam'}, {'id': 'p1', 'name': 'Jess'}, {'id': 'p2', 'name': 'Kai'}, {'id': 'p3', 'name': 'Priya'}]
    assigns = [{'planterId': pl['id'], 'pieceId': pieces[i]['id'], 'cacheId': caches[i % len(caches)]['id']} for i, pl in enumerate(planters)]
    hazards = [
        {'id': 'h1', 'kind': 'point', 'note': 'Wasp nest by the stump pile', 'geometry': [pt(-bw * 0.1, bh * 0.1)]},
        {'id': 'h2', 'kind': 'area', 'note': 'Wet ground, stay out', 'geometry': [pt(bw * 0.3, -bh * 0.3), pt(bw * 0.38, -bh * 0.3), pt(bw * 0.38, -bh * 0.1), pt(bw * 0.3, -bh * 0.1)]},
    ]
    bid = f'test-{name}'
    d = {
        'format': 'cachelog-plan', 'formatVersion': 1,
        'block': {'id': bid, 'name': f'Test {name}', 'pricesCents': {'Sx': 18, 'Pl': 16},
                  'emergency': {'radioChannel': 'LAD 4', 'musterPoint': caches[0]['position'], 'evacRoute': 'Access road south', 'nearestHospital': 'Town hospital'},
                  'layers': [{'id': 'map1', 'kind': 'raster', 'name': stem, 'imageUri': 'file:///maps/map1.png', 'corners': sub}],
                  'createdAt': '2026-12-05T13:00:00Z'},
        'version': {'blockId': bid, 'version': 1, 'parentVersion': None, 'publishedAt': '2026-12-05T13:00:00Z',
                    'content': {'blockId': bid, 'day': '2026-12-05', 'planters': planters, 'caches': caches, 'pieces': pieces,
                                'assignments': assigns, 'hazards': hazards, 'notes': 'Test map plan.'},
                    'author': 'Test boss', 'message': 'Test plan', 'quick': False},
        'exportedAt': '2026-12-05T13:00:00Z',
        'images': {'map1': base64.b64encode(open(png, 'rb').read()).decode()},
    }
    out = f'{OUT}/{name}.cachelog' if not stem.startswith('AK_') else f'{ROOT}/_nogit/{name}.cachelog'
    json.dump(d, open(out, 'w'))
    print(name, x1 - x0, y1 - y0, round((x1 - x0) / (y1 - y0), 2), os.path.getsize(out) // 1000, 'kB')
