// Registro por partido de local de liga (división de arranque del usuario) para el sustituto de calibración.
import { writeFileSync } from 'node:fs';
import {
  advanceWeek, resolveDecision, userClub, CALENDAR, classicKind, standings, elasticity, approvalAttendance, approvalBand,
  seasonTicketLoyalty, seasonTicketConversion, ECONOMY, ticketPrice, consumptionPerHead, venueFactor, fightZone,
  type Decision, type Tier, type Club, type Game,
} from '/home/user/w-b4/src/engine/index';
import { BOTS, newBotCareer } from '/home/user/w-b4/src/tests/bots';
const tier = Number(process.argv[2]) as Tier;
const from = Number(process.argv[3]);
const to = Number(process.argv[4]);
const tag = process.argv[5] ?? 'x';
const bot = BOTS.competent;
const seasons: any[] = [];
for (let seed = from; seed < to; seed++) {
  const g: Game = newBotCareer({ seed, tier });
  for (let i = 0; i < 3 && !g.gameOver; i++) {
    if (userClub(g).tier !== tier) break;
    const s = g.season;
    const recs: any[] = [];
    let finalPos: Record<string, number> | null = null;
    let userPos = 0;
    while (!g.gameOver && g.season === s) {
      bot.week(g);
      let guard = 0;
      while (g.decisions.length > 0 && guard++ < 50) { const d = g.decisions[0] as Decision; resolveDecision(g, d.id, bot.decide(g, d)); }
      const w = g.week;
      if (w >= CALENDAR.leagueStart && w <= CALENDAR.leagueEnd) {
        const md = w - CALENDAR.leagueStart;
        const table = standings(g, tier);
        const zone = fightZone(tier);
        const edge = table[zone - 1]!.pts;
        for (const [h, a] of g.fixtures[tier][md] ?? []) {
          const c = g.clubs[h] as Club;
          const pos = table.findIndex((r) => r.id === h);
          const band = approvalBand(c.approval);
          let cap = c.stadium.capacity;
          if (band.attendanceCap !== null) cap = Math.min(cap, c.fanbase * band.attendanceCap);
          const { p, d } = c.pricing;
          const std = (c.seasonTickets * seasonTicketConversion(p * (1 - ECONOMY.defaultDiscount))) / seasonTicketConversion(p * (1 - d));
          recs.push({
            md: md + 1, h, u: c.isUser ? 1 : 0, cl: classicKind(g, h, a) ? 1 : 0, fb: c.fanbase, E: elasticity(p), ap: c.approval,
            loy: seasonTicketLoyalty(c.approval) * (c.seasonTickets - std), cap, capacity: c.stadium.capacity, ho: c.seasonTickets,
            pr: ticketPrice(c), ph: consumptionPerHead(c.tier, c.stadium.comfort) * (1 + (c.consumptionBoost ?? 0)) * venueFactor(c, 'catering'),
            f: c.form.join(''), pos, gap: edge - table[pos]!.pts, n: table.length,
          });
        }
      }
      const wasWeek = g.week;
      advanceWeek(g, { auto: true });
      if (wasWeek === CALENDAR.playoffFinal && !finalPos) {
        const h = g.history.at(-1);
        userPos = h?.position ?? 0;
      }
      if (wasWeek === CALENDAR.leagueEnd) {
        finalPos = {};
        standings(g, tier).forEach((r, i) => (finalPos![r.id] = i + 1));
      }
    }
    seasons.push({ seed, idx: i, tier, userId: g.userId, userPos, finalPos, recs });
    if (userClub(g).tier !== tier) break;
  }
}
writeFileSync(`/tmp/claude-0/s/262312946873/scratchpad/b4/rec_${tag}_t${tier}_${from}_${to}.json`, JSON.stringify(seasons));
console.log('done', tier, from, to, seasons.length);
