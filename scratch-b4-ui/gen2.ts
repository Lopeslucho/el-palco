import { advanceWeek, userClub, migrateGame, type Game } from '/home/user/w-b4-ui/src/engine';
import { readFileSync, writeFileSync } from 'fs';
const out = '/tmp/claude-0/s/262312946873/scratchpad/b4-ui/';
const load = (): Game => JSON.parse(readFileSync(out + 'base.json', 'utf8'));
const save = (n: string, g: Game) => writeFileSync(out + n + '.json', JSON.stringify(g));
const um = (g: Game) => g.lastReport!.matches.find((m) => m.home === g.userId || m.away === g.userId)!;

// pre-play variants (cap)
let g = load(); userClub(g).stadium.capacity = 100000; advanceWeek(g); const dem = um(g).demand!; console.log('demand', dem, 'att', um(g).attendance);
for (const [n, cap] of [['pre_away', 300], ['pre_exact', Math.ceil(dem)], ['pre_not', 100000]] as const) {
  g = load(); userClub(g).stadium.capacity = cap; save(n, g);
  const p = load(); userClub(p).stadium.capacity = cap; advanceWeek(p); const m = um(p); console.log(n, m.attendance, m.capacity, m.demand); save('post_' + n.slice(4), p);
  if (n === 'pre_away') { const o = JSON.parse(JSON.stringify(p)) as Game; const mm = um(o); delete mm.capacity; delete mm.demand; save('post_old', o); }
}
