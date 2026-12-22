import json,glob,sys
rows=[json.loads(l) for f in glob.glob(sys.argv[1]+'/*.jsonl') for l in open(f) if l.startswith('{')]
def med(a):
    a=sorted(a); return round(a[len(a)//2],2) if a else None
for k in ['barrios','cancha','marca']:
    rs=[r for r in rows if r['kind']==k]
    if not rs: print(k,'sin casos'); continue
    print(k,'n',len(rs),'real/est med',med([r['real']/r['est'] for r in rs if r['est']>r['cost']*0.1]),'sum ratio',round(sum(r['real'] for r in rs)/sum(r['est'] for r in rs),2))
    if k=='marca':
        o=[r for r in rows if r['kind']=='marca' and r['offB']>0]
        print('  ofertas sponsor A/B med',med([r['offA']/r['offB']-1 for r in o]),'n',len(o),'pct med',med([r['spPct'] for r in o]), 'merch real/cost med', med([r['real']/r['cost'] for r in rs]))
