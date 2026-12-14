// Sustituto: reevalúa asistencia con constantes candidatas sobre registros por partido.
const fs = require('fs');
const D = '/tmp/claude-0/s/262312946873/scratchpad/b4/';
function load(tag, tier) { let all = []; for (const f of fs.readdirSync(D)) if (f.startsWith(`rec_${tag}_t${tier}_`) && f.endsWith('.json')) all = all.concat(JSON.parse(fs.readFileSync(D + f))); return all; }
const interp = (pts, x) => { if (x <= pts[0][0]) return pts[0][1]; const l = pts[pts.length - 1]; if (x >= l[0]) return l[1]; for (let i = 1; i < pts.length; i++) { const [x1, y1] = pts[i], [x0, y0] = pts[i - 1]; if (x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0); } return l[1]; };
const step = (steps, n) => { let v = 0; for (const [m, val] of steps) if (n >= m) v = val; return v; };
const band = (a) => a >= 75 ? 1.1 : a >= 40 ? 1 : a >= 20 ? 0.8 : 1;
function trail(f, win) { let n = 0; for (let i = f.length - 1; i >= 0 && ((f[i] === 'G') === win); i--) n++; return n; }
function evalRec(r, P, tier) {
  const curve = P.base ? band(r.ap) : interp(P.curve, r.ap);
  let live = 1, st = null;
  if (!P.base) {
    const w = trail(r.f, true);
    const s = w > 0 ? step(P.win, w) : step(P.winless, trail(r.f, false));
    let t = 0;
    if (r.md > 38 - P.N) {
      const zone = tier === 1 ? P.zoneTop : P.zoneProm;
      const left = 38 - r.md + 1;
      const fight = r.pos < zone || r.gap <= Math.max(P.gapMin, P.gpm * left);
      st = fight ? 'pelea' : r.pos >= r.n - 3 ? 'abajo' : 'mitad';
      t = st === 'pelea' ? P.fight : st === 'mitad' ? P.mid : P.bottom;
    } else if (P.tbl && r.md >= P.tbl.from) {
      // Propuesta: tabla en vivo toda la temporada (fuera de la recta final).
      const zone = tier === 1 ? P.zoneTop : (P.tbl.zone ?? 4);
      t = r.pos < zone ? P.tbl.top : r.pos >= r.n - 3 ? P.tbl.bottom : (P.tbl.mid ?? 0);
    }
    live = Math.min(P.max, Math.max(P.min, (1 + s) * (1 + t)));
  }
  let att, demand, walk, cap = r.capacity;
  if (r.cl) {
    demand = r.fb * r.E * Math.max(1, curve) * 1.45 * Math.max(1, live);
    const hp = Math.min(r.ho, cap); walk = Math.max(0, Math.min(demand - hp, cap - hp)); att = hp + walk;
  } else {
    demand = r.fb * r.E * curve * live + r.loy;
    const hp = Math.min(r.ho, r.cap); walk = Math.max(0, Math.min(demand - r.ho, r.cap - hp)); att = hp + walk;
  }
  demand = Math.max(demand, Math.min(r.ho, cap));
  return { att, occ: att / cap, so: att >= 0.98 * cap || demand > cap, gate: walk * r.pr, hosp: att * r.ph, live, st };
}
const mean = (a) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN;
function run(P, tag = 'v1', tiers = [6, 4, 2], quiet = false) {
  const out = {};
  for (const tier of tiers) {
    const S = load(tag, tier);
    const g = { top4: { occ: [], peak: [], so: [], inc: [] }, mid: { occ: [], peak: [], so: [], inc: [] } };
    const ai = { top4: [], mid: [] };
    let attSum = 0, n = 0, incSum = 0;
    for (const s of S) {
      const up = s.finalPos[s.userId];
      const per = {};
      for (const r of s.recs) {
        const e = evalRec(r, P, tier);
        attSum += e.att; n++; incSum += e.gate + e.hosp;
        (per[r.h] ??= []).push(e);
      }
      for (const [id, es] of Object.entries(per)) {
        const pos = s.finalPos[id];
        const grp = pos <= 4 ? 'top4' : pos >= 8 && pos <= 12 ? 'mid' : null;
        if (!grp) continue;
        if (id === s.userId) {
          g[grp].occ.push(mean(es.map((e) => e.occ))); g[grp].peak.push(Math.max(...es.map((e) => e.occ)));
          g[grp].so.push(mean(es.map((e) => e.so ? 1 : 0))); g[grp].inc.push(es.reduce((x, e) => x + e.gate + e.hosp, 0));
        } else ai[grp].push(mean(es.map((e) => e.occ)));
      }
    }
    out[tier] = { att: attSum / n, inc: incSum / S.length, top4: { n: g.top4.occ.length, occ: mean(g.top4.occ), peak: mean(g.top4.peak), so: mean(g.top4.so), inc: mean(g.top4.inc) }, mid: { n: g.mid.occ.length, occ: mean(g.mid.occ), peak: mean(g.mid.peak), so: mean(g.mid.so), inc: mean(g.mid.inc) }, aiTop4: mean(ai.top4), aiMid: mean(ai.mid) };
  }
  return out;
}
module.exports = { run, evalRec, load };
if (require.main === module) {
  const pc = (x) => (100 * x).toFixed(1);
  const BASE = { base: true };
  const P0 = { curve: [[30, 0.8], [45, 1], [65, 1], [80, 1.1]], win: [[2, 0.06], [3, 0.1], [4, 0.13], [5, 0.15]], winless: [[3, -0.06], [4, -0.08], [5, -0.1]], N: 12, zoneTop: 4, zoneProm: 6, gapMin: 3, gpm: 0.5, fight: 0.15, mid: -0.07, bottom: -0.1, min: 0.8, max: 1.35 };
  for (const [name, P] of [['base', BASE], ['P0', P0]]) {
    const o = run(P);
    for (const t of [6, 4, 2]) { const x = o[t]; console.log(name, 'N' + t, 'T4', pc(x.top4.occ), 'pk', pc(x.top4.peak), 'so', pc(x.top4.so), '| Mid', pc(x.mid.occ), 'pk', pc(x.mid.peak), '| AI T4', pc(x.aiTop4), 'AI mid', pc(x.aiMid), '| att', x.att.toFixed(0), 'inc', x.inc.toFixed(0), 'n', x.top4.n, x.mid.n); }
  }
}
