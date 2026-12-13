import { advanceWeek, createCareer, resolveDecision, userClub, weeklyWages, TIERS, PLAYERS, CALENDAR, clubDebtCap } from '/home/user/w-audit-motor/src/engine';
import { BOTS, botWeek } from '/home/user/w-audit-motor/src/tests/bots';

function check(g: any, tag: string, issues: Map<string, string>) {
  const add = (k: string, m: string) => { if (!issues.has(k)) issues.set(k, `${tag}: ${m}`); };
  const ids = new Set<number>();
  for (const c of Object.values(g.clubs) as any[]) {
    if (!Number.isFinite(c.balance)) add('nanbal', `${c.id} balance ${c.balance}`);
    if (!Number.isFinite(c.fanbase) || c.fanbase < 0) add('fan', `${c.id} fanbase ${c.fanbase}`);
    if (!Number.isFinite(c.approval)) add('appr', c.id);
    for (const p of c.squad) {
      if (ids.has(p.id)) add('dupplayer', `player ${p.id} ${p.name} dup (club ${c.id})`);
      ids.add(p.id);
      if (!Number.isFinite(p.wage) || p.wage < 0) add('wage', `${p.name} wage ${p.wage}`);
      if (!Number.isFinite(p.ovr)) add('ovr', p.name);
    }
    for (const p of c.loanedOut ?? []) { if (ids.has(p.id)) add('dupplayer', `loanedOut dup ${p.id}`); ids.add(p.id); }
    if (c.squad.length > 25 + 2 && !c.isUser) add('bigsquad', `${c.id} squad ${c.squad.length} wk ${g.week}`);
    if (!g.closing && g.week > 4 && c.squad.length < 16) add('smallsquad', `${c.id} squad ${c.squad.length} wk ${g.week} user=${c.isUser}`);
    if (g.week > 4 && !g.closing && !c.squad.some((p: any) => p.pos === 'POR' && !p.loanFrom)) add('nogk', `${c.id} wk ${g.week}`);
  }
  for (const t of [1,2,3,4,5,6]) if (g.divisions[t].length !== 20) add('divsize', `tier ${t}: ${g.divisions[t].length}`);
  const u = userClub(g);
  for (const d of g.decisions) {
    if (d.kind === 'renewal' && !u.squad.find((p: any) => p.id === d.playerId)) add('renewalmissing', `renewal ${d.playerId}`);
    if (d.kind === 'bid' && !u.squad.find((p: any) => p.id === d.bid.playerId)) add('bidmissing', `bid ${d.bid.playerId}`);
    if (d.kind === 'exitSuggestion' && !u.squad.find((p: any) => p.id === d.playerId)) add('exitmissing', `exit ${d.playerId}`);
  }
}
const issues = new Map<string,string>();
for (const seed of [1,2,3]) for (const botName of ['competent','zero'] as const) {
  const g = createCareer({ seed });
  const bot = BOTS[botName];
  let n = 0;
  while (!g.gameOver && g.season <= 8 && n++ < 8*60) {
    botWeek(g, bot);
    check(g, `seed${seed}/${botName} s${g.season}w${g.week}`, issues);
  }
  console.log(seed, botName, 'season', g.season, 'tier', userClub(g).tier, 'gameOver', JSON.stringify(g.gameOver));
}
for (const [k,v] of issues) console.log('ISSUE', k, v);
console.log('done');
