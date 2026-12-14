const fs = require('fs'); const D = '/tmp/claude-0/s/262312946873/scratchpad/b4/';
const mean = (a) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN;
const INC = ['tv', 'tvMerit', 'sponsor', 'merch', 'naming', 'seasonTickets', 'gate', 'hospitality', 'cup', 'prizes', 'continental', 'managerIn'];
const EXP = ['wages', 'bonuses', 'infra', 'interest', 'severance', 'loans', 'fines', 'works', 'course', 'managerOut'];
const opNet = (L) => INC.reduce((s, k) => s + (L[k] || 0), 0) - EXP.reduce((s, k) => s + (L[k] || 0), 0);
const g = (L, ...ks) => ks.reduce((s, k) => s + (L[k] || 0), 0);
function load(tag, tier) { let a = []; for (const f of fs.readdirSync(D)) if (f.startsWith(`raw_${tag}_t${tier}_`)) a = a.concat(JSON.parse(fs.readFileSync(D + f))); return a; }
const GR = { top4: (p) => p >= 1 && p <= 4, mid: (p) => p >= 8 && p <= 12 };
const res = {};
for (const tag of ['old', 'new']) for (const tier of [6, 4, 2]) {
  const all = load(tag, tier); const R = (res[`${tag}${tier}`] = { n: all.length });
  R.leagueAtt = all.reduce((s, r) => s + r.league.att, 0) / all.reduce((s, r) => s + r.league.n, 0);
  R.leagueInc = mean(all.map((r) => r.league.inc));
  R.leagueSo = all.reduce((s, r) => s + r.league.so, 0) / all.reduce((s, r) => s + r.league.n, 0);
  const aiAll = all.flatMap((r) => Object.values(r.finalAi));
  R.aiOp = mean(aiAll.map((v) => opNet(v.ledger)));
  R.aiOpEx = mean(aiAll.map((v) => opNet(v.ledger) + (v.ledger.severance || 0)));
  R.aiGateHosp = mean(aiAll.map((v) => g(v.ledger, 'gate', 'hospitality')));
  R.aiBal = mean(aiAll.map((v) => v.balance));
  for (const [gn, fn] of Object.entries(GR)) {
    const rs = all.filter((r) => fn(r.position));
    const o = (R[gn] = { n: rs.length });
    o.occ = mean(rs.map((r) => mean(r.matches.map((m) => m.occ))));
    o.peak = mean(rs.map((r) => Math.max(...r.matches.map((m) => m.occ))));
    o.maxPeak = Math.max(...rs.map((r) => Math.max(...r.matches.map((m) => m.occ))));
    o.so = rs.reduce((s, r) => s + r.matches.filter((m) => m.so).length, 0) / rs.reduce((s, r) => s + r.matches.length, 0);
    o.seasonsWithSo = rs.filter((r) => r.matches.some((m) => m.so)).length / rs.length;
    o.gateST = mean(rs.map((r) => g(r.final.ledger, 'gate', 'seasonTickets')));
    o.hospMerch = mean(rs.map((r) => g(r.final.ledger, 'hospitality', 'merch')));
    o.op = mean(rs.map((r) => opNet(r.final.ledger)));
    o.cash = mean(rs.map((r) => r.final.balance));
    o.cashAfter = mean(rs.map((r) => r.balanceAfterClose ?? r.final.balance));
    o.st = mean(rs.map((r) => g(r.final.ledger, 'seasonTickets')));
    const ai = all.flatMap((r) => Object.entries(r.finalAi).filter(([, v]) => fn(v.position)).map(([id, v]) => ({ v, occ: r.aiOcc[id] })));
    o.aiOcc = mean(ai.map((x) => x.occ.mean)); o.aiPeak = mean(ai.map((x) => x.occ.peak)); o.aiOp = mean(ai.map((x) => opNet(x.v.ledger)));
  }
}
fs.writeFileSync(D + 'an.json', JSON.stringify(res, null, 1));
const f = (x) => Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const pc = (x) => (100 * x).toFixed(1).replace('.', ',') + ' %';
for (const tier of [6, 4, 2]) {
  const A = res[`old${tier}`], B = res[`new${tier}`];
  console.log(`\n### N${tier} (temporadas: antes ${A.n}, después ${B.n}; Top 4 ${A.top4.n}→${B.top4.n}, Mitad ${A.mid.n}→${B.mid.n})`);
  console.log('| Métrica | Top 4 antes | Top 4 después | Mitad antes | Mitad después |\n|---|---|---|---|---|');
  const row = (name, fn) => console.log(`| ${name} | ${fn(A.top4)} | ${fn(B.top4)} | ${fn(A.mid)} | ${fn(B.mid)} |`);
  row('Ocupación media', (o) => pc(o.occ));
  row('Pico medio (máx.)', (o) => `${pc(o.peak)} (${pc(o.maxPeak)})`);
  row('Partidos de local agotados', (o) => pc(o.so));
  row('Taquilla + Abonos £', (o) => f(o.gateST));
  row('Consumo + Tienda £', (o) => f(o.hospMerch));
  row('Resultado operativo £', (o) => f(o.op));
  row('Caja al cierre £', (o) => f(o.cash));
  row('Abonos £', (o) => f(o.st));
  row('IA: ocupación / pico', (o) => `${pc(o.aiOcc)} / ${pc(o.aiPeak)}`);
  row('IA: resultado op. £', (o) => f(o.aiOp));
  console.log(`| Liga: asistencia media | ${f(A.leagueAtt)} → ${f(B.leagueAtt)} (${((B.leagueAtt / A.leagueAtt - 1) * 100).toFixed(2)} %) | taquilla+consumo de liga/temp. £${f(A.leagueInc)} → £${f(B.leagueInc)} (${((B.leagueInc / A.leagueInc - 1) * 100).toFixed(2)} %) | agotados liga ${pc(A.leagueSo)} → ${pc(B.leagueSo)} | IA res.op. £${f(A.aiOp)} → £${f(B.aiOp)} (sin resc. ${f(A.aiOpEx)} → ${f(B.aiOpEx)}); IA taquilla+consumo £${f(A.aiGateHosp)} → £${f(B.aiGateHosp)}; IA caja £${f(A.aiBal)} → £${f(B.aiBal)} |`);
}
