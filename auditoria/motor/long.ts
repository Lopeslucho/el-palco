import { createCareer, userClub, resolveDecision } from '/home/user/w-audit-motor/src/engine';
import { BOTS, botWeek } from '/home/user/w-audit-motor/src/tests/bots';
const bad: string[] = [];
function inv(g: any, tag: string) {
  const ids = new Set<number>();
  for (const c of Object.values(g.clubs) as any[]) {
    if (!Number.isFinite(c.balance) || !Number.isFinite(c.fanbase) || !Number.isFinite(c.approval) || !Number.isFinite(c.reputation)) bad.push(`${tag} NaN club ${c.id} bal=${c.balance} fan=${c.fanbase} app=${c.approval} rep=${c.reputation}`);
    if (c.approval < 0 || c.approval > 100) bad.push(`${tag} approval out of range ${c.id} ${c.approval}`);
    if (c.stadium.pitch !== undefined && (c.stadium.pitch < 0.1 - 1e-9 || c.stadium.pitch > 1 + 1e-9)) bad.push(`${tag} pitch ${c.stadium.pitch}`);
    for (const p of c.squad) { if (ids.has(p.id)) bad.push(`${tag} dup ${p.id}`); ids.add(p.id); if (p.morale < 0 || p.morale > 100 || !Number.isFinite(p.morale)) bad.push(`${tag} morale ${p.morale}`); if (p.wage < 0 || !Number.isFinite(p.wage)) bad.push(`${tag} wage`); if (p.ovr < 1 || p.ovr > 99) bad.push(`${tag} ovr ${p.ovr}`); if (p.age > 45) bad.push(`${tag} age ${p.age}`); }
    if (c.manager.confidence < 0 || c.manager.confidence > 100) bad.push(`${tag} conf ${c.manager.confidence}`);
    if (c.adminWeeksLeft !== null && c.adminWeeksLeft < 0) bad.push(`${tag} adm ${c.adminWeeksLeft}`);
  }
  for (const t of [1,2,3,4,5,6]) if (g.divisions[t].length !== 20) bad.push(`${tag} div ${t} size ${g.divisions[t].length}`);
}
for (const [seed, tier, bn] of [[21, 1, 'competent'], [22, 3, 'zero'], [23, 6, 'competent'], [24, 4, 'arbitrage']] as const) {
  const g = createCareer({ seed, tier });
  let n = 0, lastSeason = 1;
  try {
    while (!g.gameOver && g.season <= 20 && n++ < 20 * 56) {
      botWeek(g, (BOTS as any)[bn]);
      if (g.season !== lastSeason) { inv(g, `seed${seed}/${bn} s${g.season}`); lastSeason = g.season; }
    }
  } catch (e: any) { bad.push(`EXC seed${seed}/${bn} s${g.season}w${g.week}: ${e.stack?.split('\n').slice(0,3).join(' | ')}`); }
  console.log(seed, tier, bn, 'season', g.season, 'tier', userClub(g).tier, 'over', g.gameOver?.reason ?? '-');
}
console.log([...new Set(bad)].slice(0, 30).join('\n') || 'no invariant violations');
