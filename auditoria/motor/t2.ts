import { advanceWeek, advanceClosing, createCareer, userClub, clubDebtCap, TIERS, resolveDecision } from '/home/user/w-audit-motor/src/engine';
function skipTo(g: any, week: number) { while (g.week < week && !g.gameOver && !g.closing) advanceWeek(g, { auto: true }); }
// 1) admin 4-week rule mid-season
{
  const g = createCareer({ seed: 5, tier: 4 });
  skipTo(g, 10);
  const u = userClub(g);
  u.balance = -clubDebtCap(u) * 1.2;
  const trace: string[] = [];
  for (let i = 0; i < 6 && !g.gameOver; i++) {
    advanceWeek(g, { auto: true });
    u.balance = Math.min(u.balance, -clubDebtCap(u) * 1.2); // keep below
    trace.push(`w${g.week} admin=${u.adminWeeksLeft} over=${!!g.gameOver}`);
  }
  console.log('admin trace', trace.join(' | '));
}
// 2) recess: balance below cap at week 44, no game over at closing; alert 4 at wk1
{
  const g = createCareer({ seed: 6, tier: 4 });
  skipTo(g, 44);
  const u = userClub(g);
  u.balance = -clubDebtCap(u) * 1.5;
  u.adminWeeksLeft = 1; // would trigger game over at next check if not recess
  advanceWeek(g, { auto: false });
  console.log('after wk44 advance: closing=', !!g.closing, 'gameOver=', JSON.stringify(g.gameOver), 'admin', u.adminWeeksLeft, 'week', g.week);
}
// 3) relegation N6 gameover
{
  const g = createCareer({ seed: 7, tier: 6, squadOvr: 20 });
  let n = 0;
  while (!g.gameOver && g.season === 1 && n++ < 100) advanceWeek(g, { auto: false });
  const u = userClub(g);
  console.log('N6 bad squad: season', g.season, 'week', g.week, 'closing', g.closing?.step, 'gameOver', JSON.stringify(g.gameOver), 'pos', g.closing?.verdict.position, 'relegated', g.closing?.verdict.relegated);
  console.log('advanceClosing ->', JSON.stringify(advanceClosing(g)));
  console.log('advanceWeek after gameover returns', JSON.stringify(advanceWeek(g, {auto:false}).blocked ?? 'noop'));
}
