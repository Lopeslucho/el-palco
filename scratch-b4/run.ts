import { writeFileSync } from 'node:fs';
import {
  advanceWeek, advanceClosing, resolveDecision, userClub, CALENDAR, TIERS, leagueAttendance, classicKind,
  type Game, type Decision, type Tier, type Ledger, type Club,
} from '/home/user/w-audit-motor/src/engine/index';
import { BOTS, newBotCareer } from '/home/user/w-audit-motor/src/tests/bots';

const tier = Number(process.argv[2]) as Tier;
const from = Number(process.argv[3]);
const to = Number(process.argv[4]);
const MAXS = 3;
const bot = BOTS.competent;
const out: any[] = [];

const snap = (c: Club): { ledger: Ledger; balance: number } => ({ ledger: { ...c.ledger }, balance: c.balance });

function playSeason(g: Game, tierAtStart: Tier, seed: number, idx: number): any | null {
  const s = g.season;
  const u0 = userClub(g);
  const rec: any = {
    seed, idx, tier: tierAtStart, startCap: u0.stadium.capacity, startFan: u0.fanbase, startApproval: u0.approval,
    startReputation: u0.reputation, startBalance: u0.balance, comfort0: u0.stadium.comfort, academy0: u0.stadium.academy,
    matches: [], worksBuilt: {}, aiOcc: {},
  };
  const aiIds = [...g.divisions[tierAtStart]].filter((id) => id !== g.userId);
  const aiOccSum: Record<string, { sum: number; n: number; peak: number }> = {};
  for (const id of aiIds) aiOccSum[id] = { sum: 0, n: 0, peak: 0 };
  let snapped = false;
  while (!g.gameOver && g.season === s) {
    if (g.closing) {
      // manual closing stepping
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
        rec.cupResult = g.history.at(-1)!.cup;
      }
      if (g.closing && g.closing.step === 'STEP_4_SUMMARY') {
        const sumTier = g.history.at(-1)!.tier;
        rec.userTierAfter = userClub(g).tier;
        advanceClosing(g, { auto: true }); // finishClosing -> new season
        rec.balanceAfterClose = userClub(g).balance;
        void sumTier;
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
      for (const id of aiIds) {
        const c = g.clubs[id] as Club;
        const a = leagueAttendance(c).attendance / c.stadium.capacity;
        const o = aiOccSum[id] as { sum: number; n: number; peak: number };
        o.sum += a; o.n++; o.peak = Math.max(o.peak, a);
      }
    }
    const rep = advanceWeek(g, { auto: week < CALENDAR.playoffFinal });
    if (week === 1) {
      rec.week1Approval = approvalBefore;
    }
    for (const m of rep.matches) {
      if (m.comp === 'Liga' && m.home === g.userId && m.attendance !== null) {
        rec.matches.push({ week, att: m.attendance, cap, occ: m.attendance / cap, approval: approvalBefore, classic: classicKind(g, m.home, m.away) !== null });
      }
    }
    if (g.closing && !snapped && g.closing.step === 'STEP_1_VERDICT') {
      const uu = userClub(g);
      rec.verdict = snap(uu);
      rec.verdictAi = {};
      for (const id of aiIds) rec.verdictAi[id] = snap(g.clubs[id] as Club);
      rec.verdictTvMerit = g.closing.verdict.tvMerit;
      rec.verdictRecess = g.closing.verdict.recess;
    }
    if (rep.blocked) { return null; }
  }
  const uEnd = userClub(g);
  rec.venues = { catering: uEnd.stadium.catering?.level ?? 0, shop: uEnd.stadium.shop?.level ?? 0, pitchCare: uEnd.stadium.pitchCare ?? 'estandar', pitch: uEnd.stadium.pitch };
  rec.endCap = uEnd.stadium.capacity; rec.endComfort = uEnd.stadium.comfort; rec.endAcademy = uEnd.stadium.academy;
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
writeFileSync(`/tmp/claude-0/s/262312946873/scratchpad/diag/raw_t${tier}_${from}_${to}.json`, JSON.stringify(out));
console.log(`tier ${tier} seeds ${from}-${to} seasons ${out.length} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
