import { createCareer, userClub } from '/home/user/w-audit-motor/src/engine';
import { BOTS, botWeek } from '/home/user/w-audit-motor/src/tests/bots';
const bot = BOTS.competent;
function run(g: any, weeks: number) { for (let i = 0; i < weeks && !g.gameOver; i++) botWeek(g, bot); }
const a = createCareer({ seed: 42, tier: 5 });
run(a, 70);
const b = JSON.parse(JSON.stringify(a));
run(a, 150); run(b, 150);
const sa = JSON.stringify(a), sb = JSON.stringify(b);
console.log('roundtrip equal', sa === sb, sa.length, sb.length);
if (sa !== sb) { const ja = JSON.parse(sa), jb = JSON.parse(sb); for (const k of Object.keys(ja)) if (JSON.stringify(ja[k]) !== JSON.stringify(jb[k])) console.log('diff key', k); }
const c = createCareer({ seed: 42, tier: 5 }); run(c, 220);
console.log('fresh rerun equal', JSON.stringify(c) === sa);
