#!/usr/bin/env python3
"""Codex: the reference vault + search engine. Stdlib only (Pillow for `sheet`).

  codex.py styles                                  list style ids, keywords, counts
  codex.py search "hand painted sword" [--style handpainted] [--subject weapon] [--max-faces 20000]
                  [--dl] [--tool blender] [--n 15] [--uids]
  codex.py sheet OUT.jpg (QUERY | --uids a,b,c) [--style s] [--n 24] [--cell 200]   one labeled <=1024px contact sheet
  codex.py study UID                               full record + description (tools, texture sizes, process)
  codex.py live "query" [--n 24] [--add STYLE]     search Sketchfab now; --add saves hits into the vault
  codex.py add URL_OR_UID --style s [--note ".."]  add one ref (Sketchfab uid/url, or any URL/upload path)
  codex.py taste [UID --pick|--reject "why"|--score 1-10 "why"]   record / show the user's taste
  codex.py sync [--only SEED_ID]                   (re)pull every seed in styles.json
Data: ../data/models.jsonl (one ref per line), ../data/taste.jsonl, ../styles.json
"""
import json, os, re, sys, time, math, argparse, urllib.request, urllib.parse, hashlib

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DATA = os.path.join(ROOT, 'data')
DB = os.path.join(DATA, 'models.jsonl')
TASTE = os.path.join(DATA, 'taste.jsonl')
STYLES = os.path.join(ROOT, 'styles.json')
CACHE = os.path.join(os.path.expanduser('~'), '.cache', 'forge-codex')
API = 'https://api.sketchfab.com/v3/'
TOOLS = ['blender', 'substance', 'zbrush', '3d-coat', '3dcoat', 'maya', '3ds max', '3dsmax', 'blockbench', 'photoshop',
         'krita', 'aseprite', 'marmoset', 'procreate', 'armorpaint', 'quixel', 'mudbox', 'houdini', 'magicavoxel',
         'cinema 4d', 'modo', 'nomad', 'clip studio', 'pixelorama', 'ucupaint', 'painter']
WORD = re.compile(r"[a-z0-9]+")


def styles():
    return json.load(open(STYLES))


def load():
    if not os.path.exists(DB):
        return {}
    out = {}
    for line in open(DB, encoding='utf-8'):
        if line.strip():
            r = json.loads(line); out[r['uid']] = r
    return out


def save(db):
    os.makedirs(DATA, exist_ok=True)
    rows = sorted(db.values(), key=lambda r: (-r.get('likes', 0), r['uid']))
    with open(DB, 'w', encoding='utf-8') as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False, separators=(',', ':')) + '\n')


def get(url, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'forge-codex/1'})
            tok = os.environ.get('SKETCHFAB_API_TOKEN')
            if tok:
                req.add_header('Authorization', 'Token ' + tok)
            return json.load(urllib.request.urlopen(req, timeout=40))
        except Exception as e:
            if i == tries - 1:
                raise
            time.sleep(1.5 * (i + 1))


def classify(r, st):
    """Assign style + subject labels from words; seed style always kept."""
    text = ' '.join([r.get('name', ''), ' '.join(r.get('tags', [])), r.get('desc', '')[:400]]).lower()
    words = set(WORD.findall(text)) | {t.lower() for t in r.get('tags', [])}
    flat = ' ' + ' '.join(WORD.findall(text)) + ' '
    def hit(keys):
        return any((k in words) if ' ' not in k else (' ' + k + ' ' in flat) for k in keys)
    r.setdefault('base', list(r.get('style', [])))
    sty = set(r['base'])
    for sid, s in st['styles'].items():
        if hit(s.get('match', [])):
            sty.add(sid)
    sub = set()
    for sid, keys in st['subjects'].items():
        if hit(keys):
            sub.add(sid)
    r['style'] = sorted(sty); r['subject'] = sorted(sub)
    d = r.get('desc', '').lower()
    r['tools'] = sorted({t.replace(' ', '').replace('-', '') for t in TOOLS if t in d})
    tex = re.findall(r'(\d{3,4})\s?[x×]\s?(\d{3,4})|\b([1248])k\b', d)
    if tex:
        r['tex'] = sorted({(a + 'x' + b) if a else (c + 'k') for a, b, c in tex})[:4]
    return r


def rec(m, style=None, seed=None):
    ims = sorted((m.get('thumbnails') or {}).get('images', []), key=lambda i: i.get('width', 0))
    pick = lambda w: next((i['url'] for i in ims if i.get('width', 0) >= w), ims[-1]['url'] if ims else '')
    lic = m.get('license')
    r = {'uid': m['uid'], 'name': (m.get('name') or '').strip()[:90], 'author': (m.get('user') or {}).get('username', ''),
         'url': m.get('viewerUrl') or 'https://sketchfab.com/3d-models/' + m['uid'],
         'thumb': pick(256), 'big': pick(1000), 'faces': m.get('faceCount') or 0, 'verts': m.get('vertexCount') or 0,
         'likes': m.get('likeCount') or 0, 'anim': m.get('animationCount') or 0, 'dl': bool(m.get('isDownloadable')),
         'license': (lic or {}).get('label', '') if isinstance(lic, dict) else (lic or ''),
         'tags': [t['name'] for t in m.get('tags', [])][:20],
         'cats': [c['name'] for c in m.get('categories', [])][:3],
         'desc': re.sub(r'\s+', ' ', m.get('description') or '')[:600],
         'staff': bool(m.get('staffpickedAt')), 'date': (m.get('publishedAt') or '')[:10],
         'style': [style] if style else [], 'base': [style] if style else [], 'seed': [seed] if seed else []}
    return r


def merge(db, r):
    old = db.get(r['uid'])
    if old:
        r['base'] = sorted(set(old.get('base', old.get('style', []))) | set(r.get('base', [])))
        r['seed'] = sorted(set(old.get('seed', [])) | set(r['seed']))
        for k in ('note', 'user'):
            if k in old:
                r[k] = old[k]
    db[r['uid']] = r


def pages(url, limit):
    n = 0
    while url and n < limit:
        d = get(url)
        for m in d.get('results', []):
            yield m; n += 1
            if n >= limit:
                return
        url = d.get('next'); time.sleep(0.25)


def seed_url(s):
    k, v = s['kind'], s['id']
    if k == 'collection':
        return f'{API}collections/{v}/models?count=24'
    if k == 'user':
        return API + 'search?' + urllib.parse.urlencode({'type': 'models', 'user': v, 'count': 24, 'sort_by': '-likeCount'})
    if k == 'model':
        return None
    if k == 'search':
        p = {'type': 'models', 'q': v, 'count': 24, 'sort_by': '-likeCount'}
        p.update(s.get('params', {}))
        return API + 'search?' + urllib.parse.urlencode(p)


def cmd_sync(a):
    st = styles(); db = load()
    for s in st['seeds']:
        if a.only and s['sid'] != a.only:
            continue
        n0 = len(db)
        if s['kind'] == 'model':
            merge(db, classify(rec(get(API + 'models/' + s['id']), s['style'], s['sid']), st))
        else:
            for m in pages(seed_url(s) or '', s.get('limit', 2000)):
                merge(db, classify(rec(m, s['style'], s['sid']), st))
        print(f"{s['sid']:<22} +{len(db)-n0:<5} total {len(db)}", flush=True)
    for r in db.values():
        classify(r, st)
    save(db)


def score(r, q, st):
    if not q:
        return 1.0 + math.log1p(r.get('likes', 0)) / 10
    fields = [(r['name'], 3.0), (' '.join(r['tags']), 2.0), (' '.join(r['style'] + r['subject']), 2.5),
              (r['author'], 1.5), (r.get('desc', ''), 0.6), (r.get('note', ''), 3.0)]
    s = 0.0
    for t in q:
        syn = {t} | set(st.get('synonyms', {}).get(t, []))
        for txt, w in fields:
            ws = WORD.findall(txt.lower())
            if any(x in ws or (len(x) > 3 and any(y.startswith(x) for y in ws)) for x in syn):
                s += w
    if s == 0:
        return 0
    return s * (1 + math.log1p(r.get('likes', 0)) / 12) * (1.15 if r.get('staff') else 1) * (1.3 if r.get('user') else 1)


def find(a, db=None):
    st = styles(); db = db or load()
    q = [w for w in WORD.findall((a.query or '').lower()) if w not in st.get('stop', [])]
    hits = []
    for r in db.values():
        if a.style and a.style not in r['style']: continue
        if getattr(a, 'subject', None) and a.subject not in r['subject']: continue
        if getattr(a, 'max_faces', None) and r['faces'] > a.max_faces: continue
        if getattr(a, 'dl', False) and not r['dl']: continue
        if getattr(a, 'tool', None) and a.tool not in r['tools']: continue
        s = score(r, q, st)
        if s > 0:
            hits.append((s, r))
    hits.sort(key=lambda x: -x[0])
    return hits[:a.n]


def fmt(r):
    k = lambda n: f"{n/1000:.1f}k" if n >= 1000 else str(n)
    extra = ' '.join(x for x in [','.join(r['tools']), ','.join(r.get('tex', [])), 'DL:' + r['license'] if r['dl'] else ''] if x)
    return f"{r['uid'][:10]} {r['name'][:38]:<38} @{r['author'][:16]:<16} {k(r['faces']):>6}f {'/'.join(r['style'])[:28]:<28} {extra}"


def cmd_search(a):
    hits = find(a)
    if a.uids:
        print(','.join(r['uid'] for _, r in hits)); return
    for _, r in hits:
        print(fmt(r))
    print(f"-- {len(hits)} hits. url: https://sketchfab.com/3d-models/<uid> | sheet: codex.py sheet out.jpg \"{a.query}\"")


def thumb(r, big=False):
    os.makedirs(CACHE, exist_ok=True)
    u = r['big'] if big else r['thumb']
    f = os.path.join(CACHE, r['uid'] + ('_b' if big else '') + '.jpg')
    if not os.path.exists(f) and u:
        try:
            urllib.request.urlretrieve(u, f)
        except Exception:
            return None
    return f if os.path.exists(f) else None


def cmd_sheet(a):
    from PIL import Image, ImageDraw
    db = load()
    rows = [db[u] for u in a.uids.split(',') if u in db] if a.uids else [r for _, r in find(a, db)]
    cols = max(1, min(a.cols, len(rows))); cw = a.cell; ch = int(cw * 0.5625)
    W = cols * cw; H = math.ceil(len(rows) / cols) * (ch + 14)
    img = Image.new('RGB', (W, max(H, 1)), (24, 24, 24)); d = ImageDraw.Draw(img); key = []
    for i, r in enumerate(rows):
        f = thumb(r, big=cw > 256)
        x, y = (i % cols) * cw, (i // cols) * (ch + 14)
        if f:
            try:
                img.paste(Image.open(f).convert('RGB').resize((cw, ch)), (x, y))
            except Exception:
                pass
        d.text((x + 3, y + ch), f"{i+1} {r['name'][:cw//7]}", fill=(230, 230, 230))
        key.append(f"{i+1} {r['uid']} {r['name']} @{r['author']}")
    if img.width > 1024:
        img = img.resize((1024, int(img.height * 1024 / img.width)))
    img.save(a.out, quality=88)
    open(a.out + '.txt', 'w').write('\n'.join(key) + '\n')
    print(a.out, len(rows), 'refs; key ->', a.out + '.txt')


def cmd_study(a):
    db = load(); r = db.get(a.uid) or next((v for k, v in db.items() if k.startswith(a.uid)), None)
    m = get(API + 'models/' + (r['uid'] if r else a.uid))
    full = classify(rec(m), styles())
    print(json.dumps({k: full[k] for k in ('uid', 'name', 'author', 'url', 'faces', 'verts', 'anim', 'license', 'tags', 'tools', 'style', 'subject')}, ensure_ascii=False))
    print('DESC:', re.sub(r'\s+', ' ', m.get('description') or '')[:1500])
    print('thumb:', full['big'])


def cmd_live(a):
    st = styles(); db = load(); n = 0
    url = API + 'search?' + urllib.parse.urlencode({'type': 'models', 'q': a.query, 'count': 24, 'sort_by': '-likeCount'})
    for m in pages(url, a.n):
        r = classify(rec(m, a.add, 'live:' + a.query[:30] if a.add else None), st)
        print(fmt(r)); n += 1
        if a.add:
            merge(db, r)
    if a.add:
        save(db); print(f'-- added {n} to vault as {a.add}')


def cmd_add(a):
    st = styles(); db = load()
    m = re.search(r'([0-9a-f]{32})', a.ref)
    if m and not os.path.exists(a.ref):
        r = classify(rec(get(API + 'models/' + m.group(1)), a.style, 'user'), st)
    else:
        uid = 'x' + hashlib.md5(a.ref.encode()).hexdigest()[:31]
        r = {'uid': uid, 'name': os.path.basename(a.ref)[:90], 'author': 'user', 'url': a.ref, 'thumb': a.ref if a.ref.startswith('http') else '',
             'big': '', 'faces': 0, 'verts': 0, 'likes': 0, 'anim': 0, 'dl': False, 'license': 'user-ref', 'tags': [], 'cats': [],
             'desc': '', 'staff': False, 'date': time.strftime('%Y-%m-%d'), 'style': [a.style], 'seed': ['user'], 'subject': [], 'tools': []}
    r['user'] = True
    if a.note:
        r['note'] = a.note
    merge(db, r); save(db); print('added', fmt(db[r['uid']]))


def cmd_taste(a):
    if a.uid:
        ev = {'t': time.strftime('%Y-%m-%d'), 'uid': a.uid, 'pick': a.pick, 'reject': a.reject, 'score': a.score, 'why': a.why}
        with open(TASTE, 'a', encoding='utf-8') as f:
            f.write(json.dumps({k: v for k, v in ev.items() if v not in (None, False, '')}) + '\n')
        print('logged'); return
    if not os.path.exists(TASTE):
        print('no taste logged yet'); return
    db = load(); ev = [json.loads(l) for l in open(TASTE) if l.strip()]
    from collections import Counter
    good, bad = Counter(), Counter()
    for e in ev:
        r = db.get(e['uid'], {}); labels = r.get('style', []) + r.get('subject', []) + r.get('tags', [])[:6]
        (good if e.get('pick') or (e.get('score') or 0) >= 8 else bad if e.get('reject') or (e.get('score') or 10) <= 5 else Counter()).update(labels)
    print('LIKES:', ', '.join(f'{k}({v})' for k, v in good.most_common(15)))
    print('DISLIKES:', ', '.join(f'{k}({v})' for k, v in bad.most_common(15)))
    for e in ev[-12:]:
        print(' ', e)


def cmd_styles(a):
    st = styles(); db = load()
    for sid, s in st['styles'].items():
        n = sum(1 for r in db.values() if sid in r['style'])
        print(f"{sid:<17} {n:>5}  {s['look'][:70]}\n{'':<23}kw: {', '.join(s['keywords'][:10])}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = ap.add_subparsers(dest='cmd', required=True)
    p = sp.add_parser('sync'); p.add_argument('--only'); p.set_defaults(f=cmd_sync)
    for name, f in (('search', cmd_search), ('sheet', cmd_sheet)):
        p = sp.add_parser(name)
        if name == 'sheet':
            p.add_argument('out'); p.add_argument('--cols', type=int, default=6); p.add_argument('--cell', type=int, default=200)
        p.add_argument('query', nargs='?', default=''); p.add_argument('--style'); p.add_argument('--subject')
        p.add_argument('--max-faces', type=int); p.add_argument('--dl', action='store_true'); p.add_argument('--tool')
        p.add_argument('--n', type=int, default=15 if name == 'search' else 24); p.add_argument('--uids', **({'action': 'store_true'} if name == 'search' else {}))
        p.set_defaults(f=f)
    p = sp.add_parser('study'); p.add_argument('uid'); p.set_defaults(f=cmd_study)
    p = sp.add_parser('live'); p.add_argument('query'); p.add_argument('--n', type=int, default=24); p.add_argument('--add'); p.set_defaults(f=cmd_live)
    p = sp.add_parser('add'); p.add_argument('ref'); p.add_argument('--style', required=True); p.add_argument('--note'); p.set_defaults(f=cmd_add)
    p = sp.add_parser('taste'); p.add_argument('uid', nargs='?'); p.add_argument('--pick', action='store_true')
    p.add_argument('--reject'); p.add_argument('--score', type=int); p.add_argument('why', nargs='?'); p.set_defaults(f=cmd_taste)
    p = sp.add_parser('styles'); p.set_defaults(f=cmd_styles)
    a = ap.parse_args(); a.f(a)


if __name__ == '__main__':
    main()
