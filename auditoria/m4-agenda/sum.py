import json,glob,sys,collections,math
d=sys.argv[1]
rows=collections.defaultdict(dict); best=collections.Counter(); seen=collections.Counter(); weeks=0; none=0
for f in glob.glob(d+'/*.jsonl'):
    mode=f.split('/')[-1].split('_')[0]
    for line in open(f):
        if not line.startswith('{'): continue
        j=json.loads(line)
        if 'bestCount' in j:
            best.update(j['bestCount']); seen.update(j['seen']); weeks+=j['weeks']; none+=j['weeksNone']; continue
        rows[(j['tier'],j['seed'],j['season'])][mode]=j
for mode in ['best','random']:
    for tier in [6,4,2,0]:
        ps=[v for k,v in rows.items() if (tier==0 or k[0]==tier) and mode in v and 'none' in v]
        if not ps: continue
        out=[]
        for key in ['pts','xpts','inc','approval','net','conf','mor']:
            ds=[p[mode][key]-p['none'][key] for p in ps]
            m=sum(ds)/len(ds); se=math.sqrt(sum((x-m)**2 for x in ds)/max(1,len(ds)-1)/len(ds))
            if key in('inc','net'): m*=100; se*=100
            out.append(f'{key} {m:+.2f}±{se:.2f}')
        print(mode,'N%d'%tier if tier else 'all',len(ps),' '.join(out))
if weeks:
    print('weeks',weeks,'none',round(100*none/weeks,1))
    for a,_ in seen.most_common():
        print(f'  {a}: best {100*best[a]/weeks:.1f}% of weeks; {100*best[a]/seen[a]:.1f}% of appearances; seen {seen[a]}')
