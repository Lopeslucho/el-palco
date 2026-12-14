const { load } = require('./sur.js');
function trail(f, win) { let n = 0; for (let i = f.length - 1; i >= 0 && ((f[i] === 'G') === win); i--) n++; return n; }
for (const tier of [6, 4, 2]) {
  const S = load('v1', tier);
  for (const grp of ['top4', 'mid']) {
    const fn = grp === 'top4' ? (p) => p <= 4 : (p) => p >= 8 && p <= 12;
    let n = 0, w2 = 0, w3 = 0, wl3 = 0, stretch = 0, fightIn = 0, fightGap = 0, bottom = 0, fb = 0, cap = 0, ho = 0, cl = 0, apr = 0;
    for (const s of S) { if (!fn(s.finalPos[s.userId])) continue;
      for (const r of s.recs) { if (r.h !== s.userId) continue; n++;
        const w = trail(r.f, true), wl = trail(r.f, false);
        if (w >= 2) w2++; if (w >= 3) w3++; if (wl >= 3) wl3++; if (r.cl) cl++;
        fb += r.fb / r.capacity; ho += r.ho / r.capacity; apr += r.ap;
        if (r.md > 26) { stretch++; const zone = tier === 1 ? 4 : 6; if (r.pos < zone) fightIn++; else if (r.gap <= Math.max(3, 0.5 * (39 - r.md))) fightGap++; else if (r.pos >= 17) bottom++; }
      } }
    const p = (x) => (100 * x / n).toFixed(1);
    console.log('N' + tier, grp, 'n', n, 'w2', p(w2), 'w3', p(w3), 'winless3', p(wl3), 'stretch', p(stretch), 'inZone', p(fightIn), 'gapFight', p(fightGap), 'bottom', p(bottom), 'classic', p(cl), 'fan/cap', (fb / n).toFixed(3), 'holders/cap', (ho / n).toFixed(3), 'appr', (apr / n).toFixed(1));
  }
}
