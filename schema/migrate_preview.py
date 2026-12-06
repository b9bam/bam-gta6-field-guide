#!/usr/bin/env python3
"""READ-ONLY dry run: reads the current site data and writes schema_version 2 previews
to ../migration_preview/. Never touches the site folder. Dev Desk owns the real migration."""
import json, re, os, sys, collections
SITE='/workspace/gta6/site/data'; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','migration_preview')
os.makedirs(OUT,exist_ok=True)
DOM={'Game8':'game8.co','Output Lag':'outputlag.com','Games.gg':'games.gg','GamesRadar':'gamesradar.com','Radar Leonida':'radarleonida.com','GameSpot':'gamespot.com','Polygon':'polygon.com','GTA wiki':'gta.wiki','Game Rant':'gamerant.com','GTABase':'gtabase.com','PC Gamer':'pcgamer.com'}
def host(u):
    from urllib.parse import urlparse; h=urlparse(u).hostname or ''; return h[4:] if h.startswith('www.') else h
def parse_names(s):
    s=re.sub(r'\b(Dec|Nov|Oct) \d{1,2}, 20\d\d','',s); s=re.sub(r'single source|cheat lists|main mission index','',s,flags=re.I)
    s=re.sub(r',\s*and\b|\band\b',',',s); names=[n.strip(' ,') for n in s.split(',') if n.strip(' ,')]
    return names
def pubdate(s):
    m=re.search(r'(Dec|Nov|Oct) (\d{1,2}), (20\d\d)',s)
    if not m: return None
    mo={'Oct':10,'Nov':11,'Dec':12}[m.group(1)]; return f"{m.group(3)}-{mo:02d}-{int(m.group(2)):02d}"
def slug(s): return re.sub(r'(^-|-$)','',re.sub(r'[^a-z0-9]+','-',s.lower().replace("'",'')))
CAT={'Main story':'story'}
items=json.load(open(f'{SITE}/items.json')); upd=items['updated']
stats=collections.Counter(); out=[]
for it in items['items']:
    names=parse_names(it['source']); h=host(it['href']); srcs=[]; used=False
    for n in names:
        dom=DOM.get(n,'')
        if dom and dom==h and not used: srcs.append({'source_name':n,'source_url':it['href'],'checked_date':upd}); used=True
        else: srcs.append({'source_name':n,'source_url':None,'checked_date':upd,'needs_backfill':True})
    if not used and srcs: srcs[0]['source_url']=it['href']; srcs[0].pop('needs_backfill',None)
    if not srcs: srcs=[{'source_name':host(it['href']),'source_url':it['href'],'checked_date':upd}]
    pd=pubdate(it['source']); 
    if pd: srcs[0]['published_date']=pd
    for s in srcs[1:]:
        pass
    status='verified' if it['confidence']=='confirmed' and len(srcs)>=2 else 'single_source'
    if it['confidence']=='confirmed' and len(srcs)<2: stats['confirmed_but_one_named_source']+=1
    m=re.search(r'Chapter (\d)',it['region']) or re.search(r'Chapter (\d)',it['unlock'])
    ch=int(m.group(1)) if m else None
    region=None if it['region'].startswith('Chapter') else it['region']
    r={'id':it['id'],'name':it['name'],'category':it['category'],'region':region,'grid':it.get('grid') if region else None,'unlock_chapter':ch,'unlock':it['unlock'],'how':it['how'],'sources':srcs,'verification_status':status,'tags':[],'added':upd,'updated':upd}
    if r['grid'] is None and region is None and it.get('grid'): r['grid']=None
    out.append(r)
    stats['status_'+status]+=1; stats['chapter_'+str(ch)]+=1
    if any(s.get('needs_backfill') for s in srcs): stats['rows_needs_backfill']+=1
json.dump({'schema_version':2,'updated':upd,'regionLabels':items['regionLabels'],'items':out},open(f'{OUT}/items.json','w'),indent=1)
# cheats
ch=json.load(open(f'{SITE}/cheats.json')); cu=ch['updated']; gr=[s for s in ch['sources'] if s['site']=='GamesRadar'][0]
ARROW={'↑':'DPAD_UP','↓':'DPAD_DOWN','←':'DPAD_LEFT','→':'DPAD_RIGHT'}
seen=collections.Counter(); cout=[]
for c in ch['cheats']:
    base='cheat:'+slug(c['name']); seen[base]+=1; cid=base if seen[base]==1 else f'{base}-{seen[base]}'
    srcs=[{'source_name':'GamesRadar','source_url':gr['href'],'checked_date':cu,'published_date':'2026-11-27'}]
    for k in range(c['outlets']-1): srcs.append({'source_name':'PC Gamer or Polygon','source_url':None,'checked_date':cu,'needs_backfill':True})
    toks=[ARROW[a] for a in c['dpad'] if a in ARROW]
    cout.append({'id':cid,'name':c['name'],'type':c['type'],'unlock':c['unlock'],'unlock_chapter':6,'input':[{'mode':'hold','buttons':['LB','RB']},{'mode':'press','buttons':toks}],'sources':srcs,'verification_status':'verified' if c['outlets']>1 else 'single_source','tags':[],'added':cu,'updated':cu,'xbox_input_tested':None})
    stats['cheat_outlets_'+str(c['outlets'])]+=1
json.dump({'schema_version':2,'updated':cu,'cheats':cout},open(f'{OUT}/cheats.json','w'),indent=1)
# leads
ld=json.load(open(f'{SITE}/x-leads.json')); lu=ld['updated']; lout=[]
for l in ld['leads']:
    nm=l['detail'].split(',')[0].split('.')[0].strip()
    lout.append({'id':'lead:'+slug(l['title'])[:60].strip('-'),'name':l['title'],'unlock_chapter':None,'posted':'2026-12-0'+re.sub(r'\D','',l['date'])[-1:] if False else '2026-12-%02d'%int(re.sub(r'\D','',l['date'])),'detail':l['detail'],'sources':[{'source_name':nm if len(nm)<=60 else 'X post','source_url':l['href'],'checked_date':lu,'source_type':'social'}],'verification_status':'rumor','tags':[],'added':lu,'updated':lu})
json.dump({'schema_version':2,'updated':lu,'leads':lout},open(f'{OUT}/x-leads.json','w'),indent=1)
# chapters
by={i['id']:i for i in out}; nxt=collections.defaultdict(list)
for n in items['nextIds']:
    c=by[n]['unlock_chapter'] or 1; nxt[c].append(n)
labels={1:'Chapter 1',2:'Chapter 2',3:'Chapter 3',4:'Chapter 4',5:'Chapter 5',6:'Story complete'}
json.dump({'schema_version':2,'default_chapter':1,'cheats_unlock_chapter':6,'chapters':[{'number':n,'label':labels[n],'next_ids':nxt.get(n,[])[:5]} for n in range(1,7)]},open(f'{OUT}/chapters.json','w'),indent=1)
print(dict(stats))
