#!/usr/bin/env python3
"""Reference validator for schema_version 2, v2 addenda (early_win, leads feed).
Use with gta6-data.schema_v2.json. Does not replace validate_data.py.
Usage: validate_data_v2.py DATA_DIR [--previous PREV_DATA_DIR] [--today YYYY-MM-DD]
Needs: pip install jsonschema. Exit 1 on any error.
"""
import json, sys, re, os, argparse
from urllib.parse import urlparse
from jsonschema import Draft202012Validator
HERE = os.path.dirname(os.path.abspath(__file__))
SCHEMA = json.load(open(os.path.join(HERE, 'gta6-data.schema_v2.json')))
BAD_HOSTS = {'t.co', 'news.google.com', 'bit.ly', 'tinyurl.com', 'l.facebook.com'}
BAD_PATH = re.compile(r'(/search\b|[?&]q=)')

def domain(u):
    h = (urlparse(u).hostname or '').lower()
    return h[4:] if h.startswith('www.') else h

def root(h):
    p = h.split('.')
    return '.'.join(p[-2:]) if len(p) > 2 and p[-2] not in ('co', 'com') else h

def check_file(path, root_def, errors):
    data = json.load(open(path))
    v = Draft202012Validator({**SCHEMA, "$ref": f"#/$defs/{root_def}"})
    for e in sorted(v.iter_errors(data), key=lambda e: list(e.path)):
        errors.append(f"{os.path.basename(path)}: {'/'.join(map(str, e.path))}: {e.message[:140]}")
    return data

def rules(rec, errors, warns, today):
    i = rec['id']
    st = rec['verification_status']
    src = rec['sources']
    doms = [domain(s['source_url']) for s in src if s['source_url']]
    named = len({root(d) for d in doms})
    nb = any(s.get('needs_backfill') for s in src)
    for s in src:
        if s['source_url'] is None and st != 'source_missing' and not s.get('needs_backfill'):
            errors.append(f"{i}: null source_url but status {st}")
        if s['source_url']:
            p = urlparse(s['source_url'])
            if (p.hostname or '').lower() in BAD_HOSTS or BAD_PATH.search(s['source_url']):
                errors.append(f"{i}: redirect or search URL {s['source_url']}")
        if s.get('source_type') == 'social' or domain(s.get('source_url') or '') in ('x.com', 'twitter.com'):
            if not re.fullmatch(r'X, @[A-Za-z0-9_]+', s['source_name']):
                errors.append(f"{i}: social source_name must be the platform and account, like 'X, @handle': '{s['source_name']}'")
        elif re.search(r'\b(and|,)\b|\d{4}', s['source_name']):
            errors.append(f"{i}: source_name must be one outlet, no dates: '{s['source_name']}'")
        if s['checked_date'] > today:
            errors.append(f"{i}: checked_date in the future")
    if st == 'verified':
        if len(src) < 2:
            errors.append(f"{i}: verified needs 2 or more sources")
        elif named < 2 and not nb:
            errors.append(f"{i}: verified needs 2 different domains")
        quoted = [s for s in src if isinstance(s.get('evidence'), str) and s.get('evidence').strip()]
        if not quoted:
            errors.append(f"{i}: verified needs a verbatim evidence sentence from the confirming page")
        else:
            primary = domain(src[0]['source_url']) if src and src[0].get('source_url') else ''
            for s in quoted:
                if not str(s.get('evidence_url') or '').startswith('https://'):
                    errors.append(f"{i}: verified evidence needs evidence_url")
                if not re.fullmatch(r'\d{4}-\d{2}-\d{2}', str(s.get('evidence_checked_date') or '')):
                    errors.append(f"{i}: verified evidence needs evidence_checked_date")
                if domain(s.get('evidence_url') or '') == primary:
                    errors.append(f"{i}: evidence page is the same domain as the primary source")
            if i.startswith('cheat:'):
                blob = ' '.join(s.get('evidence') or '' for s in quoted)
                name = rec.get('name') or ''
                parts = re.split(r'\s+', name.strip())
                title = r'(?<!\w)' + r'\s+'.join(re.escape(part) for part in parts) + r'(?!\w)'
                if not re.search(title, blob):
                    errors.append(f"{i}: verified cheat evidence must contain the cheat title as a word")
                if blob.strip().lower().startswith('to activate'):
                    errors.append(f"{i}: verified cheat evidence must state the claim, not only the button line")
            for s in quoted:
                ev = s.get('evidence') or ''
                if '...' in ev or '…' in ev or '[' in ev or ']' in ev:
                    errors.append(f"{i}: evidence must be one passage, with no ellipsis or bracketed splice")
    if st == 'single_source' and (len(src) != 1 and named != 1):
        errors.append(f"{i}: single_source needs exactly one source domain")
    if st == 'source_missing':
        dead = all(s['source_url'] is None or str(s.get('note', '')).startswith('Link not working') for s in src)
        if not dead:
            errors.append(f"{i}: source_missing needs null urls or sources noted 'Link not working as of DATE'")
    if rec.get('unlock_chapter') is None:
        warns.append(f"{i}: unlock_chapter not tagged")
    if rec.get('early_win') and rec.get('unlock_chapter') is None:
        warns.append(f"{i}: early_win is set but unlock_chapter is not tagged; Home will skip it")
    if nb:
        warns.append(f"{i}: needs_backfill")
    if rec.get('added') and rec.get('updated') and rec['added'] > rec['updated']:
        errors.append(f"{i}: updated before added")
    blob = rec.get('how', '') + rec.get('unlock', '') + rec.get('body', '') + rec.get('detail', '')
    if re.search(r'\b(PS5|PlayStation|Cross button|Circle button)\b', blob):
        errors.append(f"{i}: non-Xbox wording")
    # Lead feed rules
    if i.startswith('lead:'):
        lead_st = rec.get('status')
        added = rec.get('added_date') or rec.get('added')
        confirmed = rec.get('confirmed_date')
        if lead_st == 'confirmed':
            if st != 'verified':
                errors.append(f"{i}: confirmed lead must have verification_status verified")
            if not confirmed:
                errors.append(f"{i}: confirmed lead needs confirmed_date")
            if confirmed and added and confirmed < added:
                errors.append(f"{i}: confirmed_date is before added_date")
        elif lead_st == 'unconfirmed':
            if st == 'verified':
                errors.append(f"{i}: unconfirmed lead cannot be verified")
            if confirmed not in (None,):
                errors.append(f"{i}: unconfirmed lead must have confirmed_date null")
            if len(src) != 1 and not nb:
                errors.append(f"{i}: unconfirmed lead needs exactly one source")
        if not added:
            errors.append(f"{i}: lead needs added_date")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('data')
    ap.add_argument('--previous')
    ap.add_argument('--today', default='9999-12-31')
    a = ap.parse_args()
    errors = []
    warns = []
    ids = {}
    files = {
        'items': ('items.json', 'ItemsFile', 'items'),
        'cheats': ('cheats.json', 'CheatsFile', 'cheats'),
        'tips': ('tips.json', 'TipsFile', 'tips'),
        'leads': ('x-leads.json', 'LeadsFile', 'leads'),
    }
    for k, (fn, rd, key) in files.items():
        p = os.path.join(a.data, fn)
        if not os.path.exists(p):
            warns.append(f"missing {fn}")
            continue
        d = check_file(p, rd, errors)
        for r in d.get(key, []):
            if r.get('id') in ids:
                errors.append(f"duplicate id {r['id']} in {fn} and {ids[r['id']]}")
            ids[r.get('id')] = fn
            try:
                rules(r, errors, warns, a.today)
            except KeyError:
                pass
    p = os.path.join(a.data, 'chapters.json')
    if os.path.exists(p):
        c = check_file(p, 'ChaptersFile', errors)
        for ch in c.get('chapters', []):
            for n in ch['next_ids']:
                if n not in ids:
                    errors.append(f"chapters.json: next_ids unknown id {n}")
    meta_path = os.path.join(a.data, 'meta.json')
    if os.path.exists(meta_path):
        meta = json.load(open(meta_path))
        counts = meta.get('counts') or {}
        loaded = {}
        for k, (fn, rd, key) in files.items():
            p = os.path.join(a.data, fn)
            loaded[k] = json.load(open(p)).get(key, []) if os.path.exists(p) else []
        all_rows = loaded['items'] + loaded['cheats'] + loaded['tips'] + loaded['leads']
        expected = {
            'items': len(loaded['items']),
            'cheats': len(loaded['cheats']),
            'tips': len(loaded['tips']),
            'leads': len(loaded['leads']),
            'verified': sum(r.get('verification_status') == 'verified' for r in all_rows),
            'single_source': sum(r.get('verification_status') == 'single_source' for r in all_rows),
            'rumor': sum(r.get('verification_status') == 'rumor' for r in all_rows),
            'source_missing': sum(r.get('verification_status') == 'source_missing' for r in all_rows),
            'needs_backfill': sum(any(s.get('needs_backfill') for s in (r.get('sources') or [])) for r in all_rows),
        }
        for key, value in expected.items():
            if counts.get(key) != value:
                errors.append(f"meta.json counts.{key} is {counts.get(key)}, data has {value}")
    if a.previous:
        for k, (fn, rd, key) in files.items():
            pp = os.path.join(a.previous, fn)
            if os.path.exists(pp):
                old = {r['id'] for r in json.load(open(pp)).get(key, [])}
                for oid in old - set(ids):
                    errors.append(f"id removed since previous: {oid}")
    unsorted = sum('not tagged' in w for w in warns)
    nbf = sum('needs_backfill' in w for w in warns)
    print(f"records: {len(ids)}  errors: {len(errors)}  warnings: {len(warns)}  (unsorted chapter: {unsorted}, needs_backfill rows: {nbf})")
    for e in errors[:80]:
        print('ERROR', e)
    sys.exit(1 if errors else 0)

if __name__ == '__main__':
    main()
