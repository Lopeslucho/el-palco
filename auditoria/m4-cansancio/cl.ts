const root = process.argv[2]!;
const E = require(root + '/engine');
const B = require(root + '/tests/bots');
const g = E.createCareer({ seed: 8, tier: 6 });
const bot = B.BOTS.fair;
let guard = 0;
while (!g.gameOver && g.season === 1 && !g.closing && guard++ < 80) {
  bot.week(g);
  let n = 0;
  while (g.decisions.length > 0 && n++ < 50) { const d = g.decisions[0]; E.resolveDecision(g, d.id, bot.decide(g, d)); }
  E.advanceWeek(g, { auto: g.week < E.CALENDAR.playoffFinal });
}
const u = g.clubs[g.userId];
console.log(root.includes('base') ? 'base' : 'new ', g.season, g.week, !!g.closing, g.gameOver ? JSON.stringify(g.gameOver).slice(0,80) : null, (g.gateLog ?? []).length, E.positionOf ? E.positionOf(g, u.id) : '', u.balance|0, u.squad.length);
