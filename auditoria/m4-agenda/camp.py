import json,glob,sys,collections
rows=[json.loads(l) for f in glob.glob(sys.argv[1]+'/*.jsonl') for l in open(f) if l.startswith('{')]
for w in [5,14]:
    print('--- semana',w)
    for tier in [6,5,4,3,2,1,0]:
        rs=[r for r in rows if r['w']==w and (tier==0 or r['tier']==tier)]
        if not rs: continue
        pays=collections.Counter(); best=collections.Counter(); anyp=0; low=0; ratios=collections.defaultdict(list)
        for r in rs:
            ok=[q for q in r['q'] if q['a'] and q['p'] is not None and q['p']<=3]
            for q in ok: pays[q['k']]+=1
            for q in r['q']:
                if q['a']:
                    ratios[q['k']].append(q['x']/q['c'])
                    if q['p'] is not None and q['p']<1-1e-9: low+=1
            if ok:
                anyp+=1
                b=max(ok,key=lambda q:q['x']/q['c'] if q['k']!='barrios' else q['x']/0.25/q['c'])
                best[b['k']]+=1
        def med(a):
            a=sorted(a); return a[len(a)//2] if a else 0
        print(f"N{tier or 'all'} n={len(rs)} alguno {100*anyp/len(rs):.0f}% | paga:",{k:f'{100*v/len(rs):.0f}%' for k,v in pays.items()},'| mejor:',{k:f'{100*v/max(1,anyp):.0f}%' for k,v in best.items()},'| x/c med:',{k:round(med(v),2) for k,v in ratios.items()},'| <1:',low)
