const { run } = require('./sur.js');
const B = run({ base: true });
const pc = (x) => (100 * x).toFixed(1);
const base = { curve: [[30, 0.8], [45, 1], [65, 1], [80, 1.1]], N: 12, zoneTop: 4, zoneProm: 6, min: 0.75, max: 1.4 };
const res = [];
for (const win of [[[2, 0.08], [3, 0.12], [4, 0.15]], [[2, 0.1], [3, 0.15]], [[2, 0.06], [3, 0.1], [4, 0.13], [5, 0.15]]])
for (const winless of [[[3, -0.06], [4, -0.08], [5, -0.1]], [[3, -0.08], [4, -0.1]], [[3, -0.1]]])
for (const fight of [0.15, 0.18])
for (const mid of [-0.08, -0.1, -0.12])
for (const bottom of [-0.1, -0.12])
for (const [gapMin, gpm] of [[3, 0.5], [2, 0.34], [2, 0.25], [1, 0.25]]) {
  const P = { ...base, win, winless, fight, mid, bottom, gapMin, gpm };
  const o = run(P);
  let t4 = 0, md = 0, att = 0, attMax = 0;
  for (const t of [6, 4, 2]) { t4 += o[t].top4.occ / 3; md += o[t].mid.occ / 3; const a = o[t].att / B[t].att - 1; att += a / 3; attMax = Math.max(attMax, Math.abs(a)); }
  res.push({ P, t4, md, att, attMax, o });
}
res.sort((a, b) => (b.t4 - b.md) - (a.t4 - a.md));
for (const r of res.filter((r) => r.attMax < 0.004).slice(0, 12)) console.log(pc(r.t4), pc(r.md), (100 * r.att).toFixed(2), (100 * r.attMax).toFixed(2), JSON.stringify({ w: r.P.win, wl: r.P.winless, f: r.P.fight, m: r.P.mid, b: r.P.bottom, g: [r.P.gapMin, r.P.gpm] }));
