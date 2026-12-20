"""
Resume resultados reales del fútbol inglés (openfootball/england, dominio público CC0) para comparar el motor.
Uso: git clone --depth 1 https://github.com/openfootball/england /ruta && python3 scripts/futbol-real.py /ruta > src/tests/data/futbolInglesReal.json
Temporadas 2010-11 a 2024-25 sin 2019-20 ni 2020-21 (pandemia). Puntos normalizados a 38 fechas (mediana).
"""
import re, sys, os, statistics as st, json
root = sys.argv[1]
files = {1:'1-premierleague.txt',2:'2-championship.txt',3:'3-league1.txt',4:'4-league2.txt',5:'5-nationalleague.txt'}
seasons = [f'{y}-{str(y+1)[2:]}' for y in range(2010, 2025) if y not in (2019, 2020)]
pat = re.compile(r'^\s*(?:\d\d[:.]\d\d\s+)?(.+?)\s+v\s+(.+?)\s+(\d+)-(\d+)(?:\s|$)')
pat2 = re.compile(r'^\s*(?:\d\d[:.]\d\d\s+)?([A-Za-z].+?)\s+(\d+)-(\d+)(?:\s+\(\d+-\d+\))?\s+([A-Za-z].+?)\s*$')
out = {}
for t, fn in files.items():
    H=D=A=G=Z=N=0; seasons_ok=0; pts={'champ':[], 'second':[], 'sixth':[], 'seventh':[], 'rel':[], 'last':[]}; homeg=awayg=0
    for s in seasons:
        p = os.path.join(root, s, fn)
        if not os.path.exists(p): continue
        table = {}
        for line in open(p, encoding='utf-8'):
            if line.lstrip().startswith(('#','=','▪')): continue
            m = pat.match(line.rstrip())
            if m: h,a,hg,ag = m.group(1).strip(), m.group(2).strip(), int(m.group(3)), int(m.group(4))
            else:
                m = pat2.match(line.rstrip())
                if not m: continue
                h,hg,ag,a = m.group(1).strip(), int(m.group(2)), int(m.group(3)), m.group(4).strip()
            N+=1; G+=hg+ag; homeg+=hg; awayg+=ag
            if hg>ag: H+=1; table[h]=table.get(h,0)+3; table.setdefault(a,0)
            elif hg<ag: A+=1; table[a]=table.get(a,0)+3; table.setdefault(h,0)
            else: D+=1; table[h]=table.get(h,0)+1; table[a]=table.get(a,0)+1
            if hg==0 and ag==0: Z+=1
        seasons_ok = seasons_ok + 1 if len(table) >= 20 else seasons_ok
        if len(table) >= 20:
            v = sorted(table.values(), reverse=True)
            n = len(v)
            # normalizar a 38 fechas (24 equipos = 46 fechas)
            games = 2*(n-1); k = 38/games
            pts['champ'].append(v[0]*k); pts['second'].append(v[1]*k); pts['sixth'].append(v[5]*k); pts['seventh'].append(v[6]*k)
            pts['rel'].append(v[n-3]*k); pts['last'].append(v[-1]*k)
    if N==0: continue
    out[t] = dict(temporadas=seasons_ok, partidos=N, local=round(100*H/N,1), empate=round(100*D/N,1), visita=round(100*A/N,1), goles=round(G/N,2), goles_local=round(homeg/N,2), goles_visita=round(awayg/N,2), cero_cero=round(100*Z/N,1),
                  pts38={k: round(st.median(v),1) for k,v in pts.items() if v})
print(json.dumps({'fuente': 'openfootball/england (CC0)', 'temporadas': '2010-11 a 2024-25 sin 2019-20 ni 2020-21', 'divisiones': {f'N{t}': v for t, v in out.items()}}, ensure_ascii=False, indent=2))
