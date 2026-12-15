"""Build keyword-bank.tsv from the Semrush exports in this folder.

usage: python data/semrush/build-keyword-bank.py data/semrush
Reads kmt/*.tsv, competitors/<domain>.tsv, rtk/keyword-strategy-builder.tsv,
rtk/rankings-2026-12-15.tsv, keywords-2026-12-08.tsv and cpc-2026-12-08.tsv;
writes keyword-bank.tsv. Drops searches that are not about running.
"""
import csv, glob, os, re, sys
from collections import defaultdict

D = sys.argv[1]


def rows(path):
    with open(path, encoding='utf-8') as f:
        return list(csv.DictReader(f, delimiter='\t'))


def n(v):
    v = (v or '').replace(',', '').strip()
    m = re.fullmatch(r'(\d+(?:\.\d+)?)([KM])', v)
    if m:
        return int(round(float(m.group(1)) * {'K': 1e3, 'M': 1e6}[m.group(2)]))
    try:
        return int(float(v))
    except ValueError:
        return None


def norm(k):
    return re.sub(r'\s+', ' ', (k or '').strip().lower())


bank = defaultdict(lambda: {'volume': None, 'kd': None, 'intent': '', 'cpc': '', 'seeds': set(),
                            'comp': {}, 'our_pos': None, 'our_url': '', 'ksb': set()})


def merge(k, vol=None, kd=None, intent='', cpc=''):
    b = bank[norm(k)]
    if vol is not None and (b['volume'] is None or vol > b['volume']):
        b['volume'] = vol
    if kd is not None and b['kd'] is None:
        b['kd'] = kd
    if intent and not b['intent']:
        b['intent'] = intent
    if cpc and not b['cpc']:
        b['cpc'] = cpc
    return b


def rows_c(path):
    with open(path, encoding='utf-8') as f:
        return list(csv.DictReader((l for l in f if not l.startswith('#')), delimiter='\t'))


rows = rows_c

for p in sorted(glob.glob(os.path.join(D, 'kmt', '*.tsv'))):
    seed = os.path.basename(p)[:-4].replace('-', ' ')
    for r in rows(p):
        b = merge(r['Keyword'], n(r.get('Volume')), n(r.get('KD %')), r.get('Intent', ''), r.get('CPC (USD)', ''))
        b['seeds'].add(seed)

for p in sorted([q for q in glob.glob(os.path.join(D, 'competitors', '*.tsv')) if not q.endswith('backlink-gap-prospects.tsv')]):
    dom = os.path.basename(p)[:-4]
    for r in rows(p):
        url = r.get('URL', '')
        if dom == 'mcmillanrunning.com' and 'web2.' in url:
            continue  # hacked subdomain serving unrelated PDFs
        b = merge(r['Keyword'], n(r.get('Volume')), n(r.get('KD %')), r.get('Intent', ''))
        pos = n(r.get('Position'))
        if pos is not None and (dom not in b['comp'] or pos < b['comp'][dom][0]):
            b['comp'][dom] = (pos, url)

ksb = os.path.join(D, 'rtk', 'keyword-strategy-builder.tsv')
if os.path.exists(ksb):
    for r in rows(ksb):
        if not r.get('keyword'):
            continue
        b = merge(r['keyword'], n(r.get('volume')), n(r.get('kd')), r.get('intent', ''))
        b['ksb'].add(('improve: ' if r['item_type'] == 'improve' else 'create: ') + (r.get('item_url') or r['item_title']))

for r in rows(os.path.join(D, 'keywords-2026-12-08.tsv')):
    merge(r['keyword'], n(r.get('searches')), n(r.get('difficulty')))
for r in rows(os.path.join(D, 'cpc-2026-12-08.tsv')):
    merge(r['keyword'], n(r.get('volume')), n(r.get('kd')), cpc=r.get('cpc_usd', ''))

for p in [os.path.join(D, 'rtk', 'rankings-2026-12-15.tsv')]:
    if os.path.exists(p):
        for r in rows(p):
            b = merge(r['Keyword'], n(r.get('Volume')), n(r.get('KD %')), r.get('Intent', ''))
            pos = n(r.get('Position'))
            if pos is not None and (b['our_pos'] is None or pos < b['our_pos']):
                b['our_pos'], b['our_url'] = pos, re.sub(r'^https?://(www\.)?runnertoolkit\.com', '', r.get('URL', ''))

# Searches that share a seed word but are not about running.
NOISE = re.compile(
    r'gas station|petroleum|player count|marathon (game|oil|petroleum|sports|kids|health|county|cheese|bar|candy)|'
    r'edgenuity|biology|\bstocks?\b|bungie|\bmovies?\b|\bfilm\b|\btv\b|netflix|lyrics|\bgold\b|karat|\brings?\b|\bchain\b|necklace|'
    r'\bcars?\b|\bautos?\b|\bhomes?\b|\bhouses?\b|salary|a year|an hour|per hour|income|\bloan|\bvram\b|computer|\bpc\b|\bgpu\b|'
    r'\bgames?\b|governor|senate|president|election|nascar|formula 1|\bf1\b|horse|derby|bruno mars|sentence|\bjjk\b|jogo|hanami|'
    r'anime|one piece|one pace|episodes?|a river runs|long-running|mail run|acres|planet|\bearth\b|'
    r'\bcan (i|you|my computer|it|we) run\b|\brun it\b|\bit run\b|running (for|against) (governor|president|office|senate|mayor|re-?election)|'
    r'who is running|running against|race is\b|what race|ethnicity|racis[mt]|race car|car race|drag race|rat race|space race|human race|'
    r'mixed race|\bnfl\b|\bnba\b|crypto|bitcoin|\bmeme|\bcast(ing)?\b|\bactor|actress|who plays|pacers|pacemaker|pace university|'
    r'pace (bus|car|program|medicare|pharmacy|login|academy|school|insurance|e-?bike)|\bpacs\b|mile high|\b8 mile|green mile|'
    r'miles morales|extra mile|blade runner|table runner|rug runner|front.?runner|maze runner|road ?runner|bed runner|stair runner|'
    r'hallway runner|runner rug|carpet|trail (mix|cam|camera|blazers)|oregon trail|trail of tears|trailer|run on sentence|'
    r'\bvs code\b|power ?ball|lottery|weather radar|nail|eyeliner|stockings|pantyhose|hosiery|\bfootball\b|\bsoccer\b|cricket|'
    r'run (dmc|bts|rabbit run)|chicken run|temple run|subway surf|minecraft|roblox|fortnite|\bsql\b|python|windows|\bapp\b store|'
    r'square mile|steps? (to|in|per) (a )?(km|kilometer)|\bpaces? (in|to) (feet|steps)|walking pace of a|horse race|dog race|boat race|'
    r'\b(10|14|18|24)k (gold|white|yellow|rose|solid|real)|under (5|10|20|50)k\b|\b(5|10|20|50)k (a year|salary|loan|car|budget)|'
    r'\b50k (in|to) (hours|hourly)|how much is \d+k|codex|\bcli\b|\bgta\b|ps5|xbox|soulframe|\brune\b', re.I)


# Keep only searches about running: Keyword Magic seeds like "pace" or "race"
# also return anime, horse racing and car searches.
RUNNING = re.compile(r'\brun|jog|marathon|\b(5|10|15|21|42|50|100) ?k\b|ultra|treadmill|\btrails?\b|sneaker|shoe|cadence|bpm|playlist|'
                     r'couch to|tempo|fartlek|vo2|strava|garmin|hoka|brooks|saucony|asics|nike|adidas|new balance|on cloud|\bon running|'
                     r'mizuno|altra|puma|vomero|pegasus|clifton|bondi|novablast|kayano|plantar|shin splint|it band|achilles|piriformis|'
                     r'stress fracture|side stitch|\bgels?\b|electrolyte|carb load|boston|\bbq\b|age grad|mile|\bpace|race|\blaps?\b|'
                     r'track (workout|running|race|meet|spikes|and field|near me|laps?|distance)|running track|split|stride|calf strain|hamstring|'
                     r'zone 2|heart rate zone|stretch', re.I)


def topic(k):
    t = [('shoes', r'shoe|sneaker|hoka|brooks|saucony|asics|nike|adidas|new balance|\bon cloud|mizuno|altra|puma|topo|vomero|pegasus|clifton|ghost|glycerin|kayano|novablast|nimbus|cumulus|superblast|gel[- ]?(1130|nyc|new york|excite|contend|venture|resolution)|bondi|mach \d|rincon|speedgoat|cloud ?(monster|surfer|flow|boom|eclipse|runner|\d)|endorphin|kinvara|triumph|cohesion|p6000|alphafly|vaporfly|adizero|supernova|fresh foam|fuelcell|wave rider|hyperwarp|stand all day|flat feet|arch support|insole'),
         ('pace & race', r'pace|mile time|minute mile|per mile|split|marathon|half|5k|10k|50k|ultra|race|qualif|bq|finish time|how many miles|how long is|laps|age grad|km'),
         ('fuel', r'gel|electrolyte|carb|fuel|hydrat|caffeine|\beat|food|nutrition|drink|salt|sodium|chew|maurten|gu '),
         ('music', r'bpm|song|playlist|music|beats per'),
         ('injury', r'pain|splint|knee|it band|plantar|achilles|fracture|injur|strain|stitch|piriformis|hamstring|ankle|hip'),
         ('training', r'train|plan|start running|running tips|endurance|tempo|zone|vo2|cadence|heart rate|interval|long run|taper|faster|beginner|form|fartlek|easy run|warm|stretch|strength|couch'),
         ('treadmill', r'treadmill|incline'),
         ('gear & weather', r'wear|cloth|cold|heat|weather|sock|belt|vest|shorts|jacket|gear|watch')]
    for name, rx in t:
        if re.search(rx, k):
            return name
    return 'other'


out = []
for k, b in bank.items():
    if not k or (b['our_pos'] is None and (NOISE.search(k) or not RUNNING.search(k))):
        continue
    comps = sorted(b['comp'].items(), key=lambda x: x[1][0])
    out.append({
        'keyword': k, 'volume': b['volume'] if b['volume'] is not None else '', 'kd': b['kd'] if b['kd'] is not None else '',
        'intent': '' if b['intent'] == 'n/a' else b['intent'], 'topic': topic(k), 'cpc_usd': b['cpc'],
        'our_position': b['our_pos'] or '', 'our_url': b['our_url'],
        'competitors_top20': '; '.join(f'{d} #{pos}' for d, (pos, _) in comps),
        'best_competitor_url': comps[0][1][1] if comps else '',
        'semrush_strategy': '; '.join(sorted(b['ksb']))[:300],
        'seeds': '; '.join(sorted(b['seeds'])),
    })
out.sort(key=lambda r: (-(r['volume'] or 0), r['keyword']))
cols = list(out[0].keys())
with open(os.path.join(D, 'keyword-bank.tsv'), 'w', encoding='utf-8', newline='') as f:
    w = csv.DictWriter(f, fieldnames=cols, delimiter='\t', lineterminator='\n')
    w.writeheader()
    w.writerows(out)
print(len(out), 'keywords;', sum(1 for r in out if r['our_position']), 'we rank for;',
      sum(1 for r in out if r['kd'] != '' and r['kd'] <= 29 and not r['our_position']), 'kd<=29 we do not rank for')
from collections import Counter
print(Counter(r['topic'] for r in out).most_common())
