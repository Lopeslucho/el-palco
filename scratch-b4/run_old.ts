// Diagnóstico Bloque 4: mismo método que diag/run.ts (bot competente, semillas, hasta 3 temporadas en la división de
// arranque, cierre paso a paso), más asistencia de TODA la división y ocupación real de la IA en sus partidos de local.
import { writeFileSync } from 'node:fs';
import * as E from '/home/user/w-audit-motor/src/engine/index';
import { BOTS, newBotCareer } from '/home/user/w-audit-motor/src/tests/bots';
import type { Game, Decision, Tier, Ledger, Club } from '/home/user/w-audit-motor/src/engine/index';
const { advanceWeek, advanceClosing, resolveDecision, userClub, CALENDAR, leagueAttendance, classicAttendance, matchIncome, classicKind } = E as any;
const NEW = 'old' === 'new';
const tier = Number(process.argv[2]) as Tier;
const from = Number(process.argv[3]);
const to = Number(process.argv[4]);
const MAXS = 3;
const bot = BOTS.competent;
const out: any[] = [];
const snap = (c: Club): { ledger: Ledger; balance: number } => ({ ledger: { ...c.ledger }, balance: c.balance });

function homeAttendance(g: Game, c: Club, awayId: string, stretch: Record<string, string> | null) {
  const classic = classicKind(g, c.id, awayId) !== null;
  if (NEW) {
    const live = (E as any).liveDemandFactor(c, stretch?.[c.id] ?? null);
    return { classic, inc: matchIncome(c, classic ? classicAttendance(c, false, live) : leagueAttendance(c, live)) };
  }
  return { classic, inc: matchIncome(c, classic ? classicAttendance(c) : leagueAttendance(c)) };
}

function playSeason(g: Game, tierAtStart: Tier, seed: number, idx: number): any | null {
  const s = g.season;
  const u0 = userClub(g);
  const rec: any = {
    seed, idx, tier: tierAtStart, startCap: u0.stadium.capacity, startFan: u0.fanbase, startApproval: u0.approval,
    startReputation: u0.reputation, startBalance: u0.balance, comfort0: u0.stadium.comfort, academy0: u0.stadium.academy,
    matches: [], aiOcc: {}, league: { att: 0, n: 0, inc: 0, so: 0 },
  };
  const aiIds = [...g.divisions[tierAtStart]].filter((id) => id !== g.userId);
  const aiOccSum: Record<string, { sum: number; n: number; peak: number }> = {};
  for (const id of aiIds) aiOccSum[id] = { sum: 0, n: 0, peak: 0 };
  let snapped = false;
  while (!g.gameOver && g.season === s) {
    if (g.closing) {
      let guard = 0;
      while (g.closing && g.closing.step !== 'STEP_4_SUMMARY' && guard++ < 6) advanceClosing(g, { auto: true });
      if (g.closing && g.closing.step === 'STEP_4_SUMMARY' && !snapped) {
        snapped = true;
        const u = userClub(g);
        rec.final = snap(u);
        rec.finalAi = {};
        for (const id of aiIds) {
          const c = g.clubs[id] as Club;
          rec.finalAi[id] = { ...snap(c), position: g.closing.movements[id]?.position, cap: c.stadium.capacity, fan: c.fanbase };
        }
        rec.position = g.history.at(-1)!.position;
        rec.promoted = g.history.at(-1)!.promoted;
        rec.relegated = g.history.at(-1)!.relegated;
        rec.endApproval = g.history.at(-1)!.approval;
      }
      if (g.closing && g.closing.step === 'STEP_4_SUMMARY') {
        rec.userTierAfter = userClub(g).tier;
        advanceClosing(g, { auto: true });
        rec.balanceAfterClose = userClub(g).balance;
      }
      continue;
    }
    const u = userClub(g);
    bot.week(g);
    let guard = 0;
    while (g.decisions.length > 0 && guard++ < 50) {
      const d = g.decisions[0] as Decision;
      resolveDecision(g, d.id, bot.decide(g, d));
    }
    const week = g.week;
    const cap = u.stadium.capacity;
    const approvalBefore = u.approval;
    if (week >= CALENDAR.leagueStart && week <= CALENDAR.leagueEnd) {
      const md = week - CALENDAR.leagueStart;
      const stretch = NEW ? (E as any).stretchStatuses(g, tierAtStart, md + 1) : null;
      for (const [h, a] of g.fixtures[tierAtStart][md] ?? []) {
        const c = g.clubs[h] as Club;
        const { inc } = homeAttendance(g, c, a, stretch);
        rec.league.att += inc.attendance; rec.league.n++; rec.league.inc += inc.gate + inc.hospitality;
        if (inc.attendance >= 0.98 * c.stadium.capacity) rec.league.so++;
        if (h !== g.userId) {
          const o = aiOccSum[h]!;
          const occ = inc.attendance / c.stadium.capacity;
          o.sum += occ; o.n++; o.peak = Math.max(o.peak, occ);
        }
      }
    }
    const rep = advanceWeek(g, { auto: week < CALENDAR.playoffFinal });
    for (const m of rep.matches) {
      if (m.comp === 'Liga' && m.home === g.userId && m.attendance !== null) {
        const so = NEW ? (E as any).soldOutInfo(m).soldOut : m.attendance >= 0.98 * cap;
        rec.matches.push({ week, att: m.attendance, cap, occ: m.attendance / cap, approval: approvalBefore, classic: classicKind(g, m.home, m.away) !== null, so, demand: (m as any).demand ?? null });
      }
    }
    if (g.closing && !snapped && g.closing.step === 'STEP_1_VERDICT') rec.verdict = snap(userClub(g));
    if (rep.blocked) return null;
  }
  const uEnd = userClub(g);
  rec.venues = { catering: uEnd.stadium.catering?.level ?? 0, shop: uEnd.stadium.shop?.level ?? 0 };
  rec.endCap = uEnd.stadium.capacity;
  rec.managerWageFactor = uEnd.manager.wageFactor ?? 1;
  rec.aiOcc = Object.fromEntries(Object.entries(aiOccSum).map(([k, v]) => [k, { mean: v.sum / Math.max(1, v.n), peak: v.peak }]));
  return rec;
}

const t0 = Date.now();
for (let seed = from; seed < to; seed++) {
  const g = newBotCareer({ seed, tier });
  for (let i = 0; i < MAXS && !g.gameOver; i++) {
    const tierAtStart = userClub(g).tier;
    if (tierAtStart !== tier) break;
    const rec = playSeason(g, tierAtStart, seed, i);
    if (!rec || !rec.final) break;
    out.push(rec);
    if (rec.userTierAfter !== tier) break;
  }
}
writeFileSync(`/tmp/claude-0/s/262312946873/scratchpad/b4/raw_old_t${tier}_${from}_${to}.json`, JSON.stringify(out));
console.log(`old tier ${tier} seeds ${from}-${to} seasons ${out.length} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
