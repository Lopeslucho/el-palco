const { run } = require('./sur.js');
const B = run({ base: true });
const pc = (x) => (100 * x).toFixed(1);
const base = { curve: [[30, 0.8], [45, 1], [65, 1], [80, 1.1]], N: 12, zoneTop: 4, zoneProm: 6, min: 0.75, max: 1.4, win: [[2, 0.08], [3, 0.12], [4, 0.15]], winless: [[3, -0.06], [4, -0.08], [5, -0.1]], fight: 0.18, gapMin: 2, gpm: 0.25 };
for (const [m, b] of [[-0.1, -0.12], [-0.12, -0.12], [-0.11, -0.12], [-0.12, -0.1]]) {
  const o = run({ ...base, mid: m, bottom: b });
  for (const t of [6, 4, 2]) { const x = o[t], bb = B[t]; console.log(m, b, 'N' + t, 'T4', pc(x.top4.occ), 'pk', pc(x.top4.peak), 'so', pc(x.top4.so), '| Mid', pc(x.mid.occ), 'pk', pc(x.mid.peak), '| AI T4', pc(x.aiTop4), 'mid', pc(x.aiMid), '| att', ((x.att / bb.att - 1) * 100).toFixed(2) + '%', 'inc', ((x.inc / bb.inc - 1) * 100).toFixed(2) + '%'); }
}
