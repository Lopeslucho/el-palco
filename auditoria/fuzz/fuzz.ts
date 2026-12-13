/* Chaos-human fuzz driver. Usage: npx vite-node fuzz.ts -- mode tier seedFrom seedTo seasons outFile */
import * as E from '/home/user/w-audit-fuzz/src/engine';
import { BOTS, botWeek } from '/home/user/w-audit-fuzz/src/tests/bots';
import { writeFileSync, appendFileSync } from 'fs';

const {
  advanceWeek, advanceClosing, createCareer, userClub, resolveDecision, setPricing, confirmPricing, setWindowBudget, setBudgets, setDirective,
  sendManagerToCourse, requestStyleChange, startWorks, setPitchCare, reseedPitch, closeVenue, takeLoan, releasePlayer, loanOutPlayer,
  improvePlayerContract, fireManager, hireManager, setTransferListed, setLoanListed, renewExpired, releaseExpired, releaseRemainingExpired,
  renewManager, releaseManager, promoteYouth, dismissYouth, organizeTribute, confirmInterim, getManagerMarket, getWindowBudgetOptions,
  clubDebtCap, bestXI, managerSearchBlocker, migrateGame, TIERS, PLAYERS, CALENDAR, skipToMatchday1, getLoanOutStatus, marketCandidates,
} = E as any;

const argv = process.argv.slice(process.argv.indexOf('--') >= 0 ? process.argv.indexOf('--') + 1 : 2);
const [MODE, TIER, SF, ST, SEASONS, OUT] = [argv[0] ?? 'chaos', Number(argv[1] ?? 4), Number(argv[2] ?? 1), Number(argv[3] ?? 2), Number(argv[4] ?? 3), argv[5] ?? '/tmp/fuzz.log'];

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type G = any;
interface Ctx {
  seed: number; tier: number; mode: string; g: G; r: () => number; trail: string[]; violations: Map<string, any>; weeks: number; belowCapWeeks: number;
  extraCash: number; // loans etc. tracked
  rejectedThrows: number; k: number; hybrid: boolean; tame: boolean;
}
const pick = <T,>(r: () => number, a: T[]): T => a[Math.floor(r() * a.length)] as T;
const chance = (r: () => number, p: number) => r() < p;

function viol(ctx: Ctx, key: string, detail: string) {
  if (ctx.violations.has(key)) { ctx.violations.get(key).count++; return; }
  const g = ctx.g;
  ctx.violations.set(key, { key, detail, seed: ctx.seed, tier: ctx.tier, mode: ctx.mode, season: g.season, week: g.week, closing: g.closing?.step ?? null, trail: ctx.trail.slice(-14), count: 1 });
}

function note(ctx: Ctx, s: string) { ctx.trail.push(`S${ctx.g.season}W${ctx.g.week}:${s}`); if (ctx.trail.length > 60) ctx.trail.shift(); }

function safe<T>(ctx: Ctx, label: string, fn: () => T): T | undefined {
  try { return fn(); } catch (e: any) {
    viol(ctx, `THROW ${label} ${String(e?.message).slice(0, 80)}`, `${e?.stack?.split('\n').slice(0, 4).join(' | ')}`);
    return undefined;
  }
}

/* ---------------- invariants ---------------- */
function walkNum(o: any, path: string, out: string[], depth = 0) {
  if (out.length > 3 || depth > 12) return;
  if (typeof o === 'number') { if (!Number.isFinite(o)) out.push(path); return; }
  if (o === null || typeof o !== 'object') return;
  if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) walkNum(o[i], `${path}[${i}]`, out, depth + 1); return; }
  for (const k of Object.keys(o)) walkNum(o[k], `${path}.${k}`, out, depth + 1);
}

function checkInvariants(ctx: Ctx, phase: string) {
  const g = ctx.g as any;
  const u = userClub(g);
  const bad: string[] = [];
  walkNum(g, 'g', bad);
  if (bad.length) viol(ctx, 'NaN/Infinity', `${phase}: ${bad.join(', ')}`);
  if (g.week < 1 || g.week > 44) viol(ctx, 'week out of range', `${g.week}`);
  const ids = new Map<number, string>();
  const add = (id: number, where: string) => {
    if (ids.has(id)) viol(ctx, 'dup player id', `${id} in ${ids.get(id)} and ${where}`);
    else ids.set(id, where);
  };
  for (const c of Object.values(g.clubs) as any[]) {
    for (const p of c.squad) {
      add(p.id, `${c.id}.squad`);
      if (p.morale < 0 || p.morale > 100) viol(ctx, 'player morale OOB', `${p.id} ${p.morale}`);
      if (p.pot < 1 || p.pot > 99 || p.ovr < 1 || p.ovr > 99) viol(ctx, 'ovr/pot OOB', `${p.id} ovr${p.ovr} pot${p.pot}`);
      if (p.injury < 0) viol(ctx, 'injury<0', `${p.id}`);
      if (p.age < 14 || p.age > 50) viol(ctx, 'age OOB', `${p.id} ${p.age}`);
      if (p.wage < 0) viol(ctx, 'wage<0', `${p.id} ${p.wage}`);
      if (p.loanFrom && !g.clubs[p.loanFrom]) viol(ctx, 'loanFrom missing club', `${p.id}`);
      if (p.loanFrom && p.loanFrom === c.id) viol(ctx, 'loanFrom self', `${p.id}`);
    }
    for (const p of c.loanedOut ?? []) {
      add(p.id, `${c.id}.loanedOut`);
      if (!p.loanTo || !g.clubs[p.loanTo]) viol(ctx, 'loanedOut without valid loanTo', `${p.id} ${p.loanTo}`);
      if (p.loanTo === g.userId) viol(ctx, 'loanedOut to user', `${p.id}`);
      if (!c.isUser) viol(ctx, 'AI has loanedOut', `${c.id}`);
    }
    if ((c.loanedOut?.length ?? 0) > PLAYERS.maxLoansOut) viol(ctx, 'loansOut > 6', `${c.loanedOut.length}`);
    if (c.squad.filter((p: any) => p.loanFrom).length > PLAYERS.maxLoansIn) viol(ctx, 'loansIn > 2', `${c.id} ${c.squad.filter((p: any) => p.loanFrom).length}`);
    if (c.approval < 0 || c.approval > 100) viol(ctx, 'approval OOB', `${c.id} ${c.approval}`);
    if (c.manager.confidence < 0 || c.manager.confidence > 100) viol(ctx, 'confidence OOB', `${c.id} ${c.manager.confidence}`);
    for (const k of ['C', 'M', 'S', 'pot']) if (c.manager[k] < 1 || c.manager[k] > 99) viol(ctx, `manager ${k} OOB`, `${c.id} ${c.manager[k]}`);
    if (c.fanbase < 0) viol(ctx, 'fanbase<0', `${c.id} ${c.fanbase}`);
    if (c.reputation < 0 || c.reputation > 1) viol(ctx, 'reputation OOB', `${c.id} ${c.reputation}`);
    const st = c.stadium;
    if (st.comfort < -1e-9 || st.comfort > 1 + 1e-9) viol(ctx, 'comfort OOB', `${c.id} ${st.comfort}`);
    if (st.pitch !== undefined && (st.pitch < -1e-9 || st.pitch > 1 + 1e-9)) viol(ctx, 'pitch OOB', `${c.id} ${st.pitch}`);
    if (st.capacity <= 0) viol(ctx, 'capacity<=0', `${c.id}`);
    if (c.seasonTickets < 0) viol(ctx, 'seasonTickets<0', `${c.id}`);
    for (const k of ['catering', 'shop']) if (st[k] && (st[k].level < 0 || st[k].level > 3 || st[k].opex < -1e-6)) viol(ctx, `venue ${k} OOB`, JSON.stringify(st[k]));
    if (c.pricing.p < 0.7 - 1e-9 || c.pricing.p > 1.5 + 1e-9) viol(ctx, 'pricing.p OOB', `${c.id} ${c.pricing.p}`);
    if (c.pricing.d < -1e-9 || c.pricing.d > 0.25 + 1e-9) viol(ctx, 'pricing.d OOB', `${c.id} ${c.pricing.d}`);
    if (c.isUser && c.squad.length > PLAYERS.maxSquad && !g.closing) viol(ctx, 'user squad > 25', `${c.squad.length}`);
    if (!c.isUser && c.squad.length > PLAYERS.maxSquad) viol(ctx, 'AI squad > 25', `${c.id} ${c.squad.length}`);
    if (c.tier < 1 || c.tier > 6) viol(ctx, 'tier OOB', `${c.tier}`);
    if (c.stadium.works.length > 5) viol(ctx, 'too many works', `${c.stadium.works.length}`);
    for (const w of c.stadium.works) if (w.weeksLeft <= 0) viol(ctx, 'work weeksLeft<=0', JSON.stringify(w));
    for (const l of c.loans) if (l.weeksLeft <= 0 || l.principal <= 0) viol(ctx, 'loan invalid', JSON.stringify(l));
    if (!c.isUser && c.loans.length) viol(ctx, 'AI has bank loans', c.id);
    if (c.adminWeeksLeft !== null && (c.adminWeeksLeft < 0 || c.adminWeeksLeft > 4)) viol(ctx, 'adminWeeksLeft OOB', `${c.adminWeeksLeft}`);
    if (!g.closing && g.week >= 5 && !c.isUser && c.squad.length < PLAYERS.minSquad) viol(ctx, 'AI squad < 16', `${c.id} ${c.squad.length}`);
  }
  if (!g.closing) {
    for (const d of g.decisions) if (d.expires < g.week && !(d.kind === 'managerPick')) viol(ctx, 'decision past expiry', `${d.kind} id${d.id} exp${d.expires} week${g.week}`);
    // pending proposals refer to players not already in user's squad
    for (const d of g.decisions) {
      if (d.kind === 'proposal' && u.squad.some((p: any) => p.id === d.proposal.player.id)) viol(ctx, 'pending proposal for player already in squad', `${d.proposal.player.id}`);
      if (d.kind === 'bid' && !u.squad.some((p: any) => p.id === d.bid.playerId)) viol(ctx, 'pending bid for player not in squad', `${d.bid.playerId} week${g.week}`);
      if (d.kind === 'renewal' && !u.squad.some((p: any) => p.id === d.playerId)) viol(ctx, 'pending renewal for player not in squad', `${d.playerId}`);
    }
  }
  const dseen = new Set<number>();
  for (const d of g.decisions) { if (dseen.has(d.id)) viol(ctx, 'dup decision id', `${d.id}`); dseen.add(d.id); if (!d.options.some((o: any) => o.id === d.defaultOption) && d.kind !== 'sponsor' && d.kind !== 'proposal' && d.kind !== 'bid' && d.kind !== 'exitSuggestion' && d.kind !== 'managerPick') viol(ctx, 'decision default not in options', `${d.kind} ${d.defaultOption}`); }
  if (g.closing) {
    for (const p of g.closing.expired) add(p.id, 'closing.expired');
    for (const p of g.closing.youth) add(p.id, 'closing.youth');
  }
  // tables
  for (const t of [1, 2, 3, 4, 5, 6]) {
    if (g.divisions[t].length !== 20) viol(ctx, 'division size != 20', `T${t} ${g.divisions[t].length} phase ${phase}`);
    for (const id of g.divisions[t]) if (g.clubs[id].tier !== t) viol(ctx, 'club tier != division', `${id} ${g.clubs[id].tier} vs ${t}`);
    for (const row of Object.values(g.tables[t]) as any[]) {
      if (row.p !== row.w + row.d + row.l) viol(ctx, 'table p != w+d+l', JSON.stringify(row));
      if (row.gf < 0 || row.ga < 0) viol(ctx, 'table goals<0', JSON.stringify(row));
    }
  }
  // user in exactly one division list
  let cnt = 0; for (const t of [1, 2, 3, 4, 5, 6]) if (g.divisions[t].includes(g.userId)) cnt++;
  if (cnt !== 1) viol(ctx, 'user in != 1 division', `${cnt}`);
  // XI: no injured
  if (!g.closing) {
    for (const c of Object.values(g.clubs) as any[]) {
      const xi = bestXI(c);
      for (const s of xi) if (s.player && s.player.injury > 0 && s.player.id !== -1) viol(ctx, 'injured in XI', `${c.id} p${s.player.id} inj${s.player.injury}`);
      if (xi.length !== 11 && xi.length) viol(ctx, 'XI size', `${xi.length}`);
    }
  }
  // user squad rules at league weeks
  if (!g.closing && g.week > 4 && g.week <= 44) {
    if (u.squad.length < PLAYERS.minSquad) viol(ctx, 'user squad < 16 after window', `${u.squad.length}`);
    if (!u.squad.some((p: any) => p.pos === 'POR' && !p.loanFrom) && !u.squad.some((p: any) => p.pos === 'POR')) viol(ctx, 'user without GK after window', ``);
  }
}

let lastSnap: { season: number; bal: Record<string, number>; led: Record<string, number> } | null = null;
function snap(g: G) {
  const bal: Record<string, number> = {}; const led: Record<string, number> = {}; const lk: Record<string, any> = {};
  for (const c of Object.values(g.clubs) as any[]) { bal[c.id] = c.balance; led[c.id] = E.ledgerIncome(c.ledger) - E.ledgerExpense(c.ledger); lk[c.id] = c.stats.administrations; }
  return { season: g.season, bal, led, lk } as any;
}

/* ---------------- chaos actions ---------------- */
const randOpt = (r: () => number, d: any) => pick(r, d.options).id as string;

function resolveSomeDecisions(ctx: Ctx, forceAll: boolean) {
  const g = ctx.g; const r = ctx.r;
  const copy = [...g.decisions];
  for (const d of copy) {
    if (!forceAll && chance(r, 0.35)) continue; // leave to expire
    let opt: string = randOpt(r, d);
    if (ctx.hybrid && chance(r, ctx.tame ? 0.8 : 0.65)) { const o2 = safe(ctx, 'bot.decide', () => BOTS.competent.decide(g, d)); if (o2 !== undefined) opt = o2; }
    const bal0 = userClub(g).balance;
    note(ctx, `resolve ${d.kind}:${opt}`);
    const msg = safe(ctx, `resolveDecision ${d.kind}`, () => resolveDecision(g, d.id, opt));
    if (msg === undefined) continue;
    // double resolve must be graceful
    if (chance(r, 0.1)) {
      const m2 = safe(ctx, 'resolveDecision twice', () => resolveDecision(g, d.id, opt));
      if (m2 !== undefined && m2 !== 'La decisión ya no está.' && d.kind !== 'proposal') viol(ctx, 'double resolve not rejected', `${d.kind}: ${m2}`);
    }
    void bal0;
  }
}

function chaosActions(ctx: Ctx) {
  const g = ctx.g; const r = ctx.r; const u = userClub(g);
  if (ctx.hybrid && chance(r, ctx.tame ? 1 : 0.8)) { note(ctx, 'bot.week'); safe(ctx, 'bot.week', () => BOTS.competent.week(g)); }
  const act = (label: string, fn: () => any) => { note(ctx, label); const res = safe(ctx, label, fn); return res; };
  const p = () => (u.squad.length ? pick(r, u.squad) : null) as any;
  if (g.week === 1 || chance(r, 0.03 * (ctx.tame ? 0.2 : 1))) {
    const prices = [0.3, 0.6, 0.7, 0.85, 1, 1.15, 1.5, 1.8, 3, 10];
    const discs = [-0.2, 0, 0.1, 0.25, 0.4, 1];
    act('setPricing', () => setPricing(g, ctx.tame ? 0.7 + r() * 0.8 : pick(r, prices), ctx.tame ? r() * 0.25 : pick(r, discs)));
  }
  if (g.week === 1 && chance(r, 0.7)) act('confirmPricing', () => confirmPricing(g));
  else if (chance(r, 0.02)) act('confirmPricing(late)', () => confirmPricing(g));
  if (chance(r, 0.25)) {
    const opts = safe(ctx, 'getWindowBudgetOptions', () => getWindowBudgetOptions(g)) as any[] | undefined;
    if (opts?.length) act('setWindowBudget', () => setWindowBudget(g, pick(r, opts).tier));
  }
  if (chance(r, 0.1)) act('setBudgets', () => setBudgets(g, pick(r, [0, 1e5, 5e6, 1e9]) * (chance(r, 0.1) ? -1 : 1), pick(r, [0, 1e3, 1e5, 2e6, 1e8].slice(0, ctx.k < 1 ? 3 : 5))));
  if (chance(r, 0.05)) act('setDirective', () => setDirective(g, pick(r, ['Formar y Vender', 'Equilibrado', 'Ganar Ya'])));
  if (chance(r, 0.04 * (ctx.tame ? 0.3 : 1))) act('course', () => sendManagerToCourse(g));
  if (chance(r, 0.03)) act('style', () => requestStyleChange(g, pick(r, ['Posesión', 'Mixto', 'Directo'])));
  if (chance(r, 0.06 * ctx.k * (ctx.tame ? 0.3 : 1))) act('works', () => startWorks(g, pick(r, ['capacity', 'comfort', 'academy', 'catering', 'shop'])));
  if (chance(r, 0.04)) act('pitchCare', () => setPitchCare(g, pick(r, ['reducido', 'estandar', 'intensivo'])));
  if (chance(r, 0.03)) act('reseed', () => reseedPitch(g));
  if (chance(r, 0.02)) act('closeVenue', () => closeVenue(g, pick(r, ['catering', 'shop'])));
  if (chance(r, 0.05 * ctx.k * (ctx.tame ? 0.3 : 1))) act('takeLoan', () => takeLoan(g, pick(r, [1e4, 1e5, 1e6, 1e7, 1e8, 5e8].slice(0, ctx.k < 1 ? 3 : 6))));
  if (chance(r, 0.05 * ctx.k)) { const x = p(); if (x) act('release', () => releasePlayer(g, x.id)); }
  if (chance(r, 0.07 * ctx.k)) { const x = p(); if (x) act('loanOut', () => loanOutPlayer(g, x.id)); }
  if (chance(r, 0.07)) { const x = p(); if (x) act('transferListed', () => setTransferListed(g, x.id, chance(r, 0.7))); }
  if (chance(r, 0.05)) { const x = p(); if (x) act('loanListed', () => setLoanListed(g, x.id, chance(r, 0.7))); }
  if (chance(r, 0.05)) { const x = p(); if (x) act('improveContract', () => improvePlayerContract(g, x.id)); }
  if (chance(r, 0.01 * (ctx.tame ? 0.2 : 1))) act('fireManager', () => fireManager(g));
  if (chance(r, 0.03 * (ctx.tame ? 0.3 : 1))) {
    const mk = safe(ctx, 'getManagerMarket', () => getManagerMarket(g)) as any;
    const cands = safe(ctx, 'marketCandidates', () => marketCandidates(g)) as any[] | undefined;
    if (cands?.length && chance(r, 0.6)) act('hireManager', () => hireManager(g, pick(r, cands).id));
    else if (u.manager.interim) act('confirmInterim', () => confirmInterim(g));
    void mk;
  }
  // actions on invalid ids
  if (chance(r, 0.03)) {
    act('releaseGhost', () => releasePlayer(g, -999));
    act('loanOutGhost', () => loanOutPlayer(g, -999));
    act('hireGhost', () => hireManager(g, 'ghost'));
    act('transferListedGhost', () => setTransferListed(g, -999, true));
  }
  // closing actions out of step
  if (!g.closing && chance(r, 0.03)) { act('renewExpired(out of closing)', () => renewExpired(g, 1)); act('promoteYouth(out)', () => promoteYouth(g, 1)); act('advanceClosing(out)', () => advanceClosing(g)); }
  // pending decisions
  if (g.decisions.length) resolveSomeDecisions(ctx, false);
  // sell-loop probes: list all and see
}

function resolveBlocker(ctx: Ctx, why: string) {
  const g = ctx.g; const r = ctx.r;
  const cands = (safe(ctx, 'marketCandidates', () => marketCandidates(g)) as any[]) ?? [];
  note(ctx, `blocked: ${why.slice(0, 30)}`);
  if (cands.length && chance(r, 0.6)) {
    const res = safe(ctx, 'hireManager(blocker)', () => hireManager(g, pick(r, cands).id)) as any;
    if (res && !res.ok) safe(ctx, 'confirmInterim(blocker)', () => confirmInterim(g));
  } else {
    // UI: through the pending managerPick decision
    const d = g.decisions.find((x: any) => x.kind === 'managerPick' && x.search);
    if (d && chance(r, 0.5)) safe(ctx, 'resolve managerPick', () => resolveDecision(g, d.id, pick(r, d.options).id));
    else safe(ctx, 'confirmInterim(blocker)', () => confirmInterim(g));
  }
}

function chaosClosing(ctx: Ctx) {
  const g = ctx.g; const r = ctx.r; const u = userClub(g);
  const cl = g.closing;
  note(ctx, `closing ${cl.step}`);
  // premature advance must be refused when pending
  if (cl.step === 'STEP_1_VERDICT') {
    // ledger at verdict, out-of-step calls
    if (chance(r, 0.3)) safe(ctx, 'renewExpired@step1', () => { const x = renewExpired(g, 1); if (x.ok) viol(ctx, 'renewExpired ok at step1', ''); });
    if (chance(r, 0.3)) safe(ctx, 'advanceWeek@closing', () => { const w = g.week, s = g.season; advanceWeek(g); if (g.week !== w || g.season !== s || !g.closing) viol(ctx, 'advanceWeek moved during closing', ''); });
    safe(ctx, 'advanceClosing1', () => advanceClosing(g));
  } else if (cl.step === 'STEP_2_SQUAD') {
    if (cl.expired.length + (cl.managerExpired ? 1 : 0) > 0 && chance(r, 0.5)) {
      const st = cl.step; const rr = safe(ctx, 'advanceClosing(premature)', () => advanceClosing(g)) as any;
      if (rr && rr.ok && g.closing && g.closing.step !== st) viol(ctx, 'advanceClosing advanced with pending contracts', `${cl.expired.length}`);
      if (rr && rr.ok && !g.closing) viol(ctx, 'advanceClosing advanced with pending contracts', ``);
      return;
    }
    for (const p of [...cl.expired]) {
      const a = r();
      if (a < 0.6) {
        const opt = pick(r, ['renew', 'renewNoBonus', 'renewCut', 'lowball', 'bogus']);
        note(ctx, `renewExpired ${opt}`);
        safe(ctx, 'renewExpired', () => renewExpired(g, p.id, opt));
      } else if (a < 0.9) { note(ctx, 'releaseExpired'); safe(ctx, 'releaseExpired', () => releaseExpired(g, p.id)); }
      else { /* leave */ }
      if (a >= 0.6 && a < 0.9 && chance(r, 0.1)) { const x = safe(ctx, 'releaseExpired twice', () => releaseExpired(g, p.id)) as any; if (x?.ok) viol(ctx, 'releaseExpired twice ok', ''); }
    }
    if (cl.managerExpired && chance(r, 0.7)) {
      if (chance(r, 0.7)) safe(ctx, 'renewManager', () => renewManager(g)); else safe(ctx, 'releaseManager', () => releaseManager(g));
    }
    for (const rp of cl.retiredIdols ?? []) if (chance(r, 0.6)) safe(ctx, 'organizeTribute', () => organizeTribute(g, rp.playerId));
    if (chance(r, 0.15)) safe(ctx, 'releaseRemaining', () => releaseRemainingExpired(g));
    // force through if stuck
    if (chance(r, 0.4)) {
      for (const p of [...cl.expired]) { if (chance(r, 0.5)) renewExpired(g, p.id, 'renew'); }
      releaseRemainingExpired(g);
      if (cl.managerExpired) { renewManager(g); if (cl.managerExpired) releaseManager(g); }
      safe(ctx, 'advanceClosing2', () => advanceClosing(g));
    }
  } else if (cl.step === 'STEP_3_YOUTH') {
    for (const p of [...cl.youth]) {
      if (chance(r, 0.5)) { safe(ctx, 'promoteYouth', () => promoteYouth(g, p.id)); }
      else if (chance(r, 0.7)) safe(ctx, 'dismissYouth', () => dismissYouth(g, p.id));
      if (chance(r, 0.1)) { const x = safe(ctx, 'dismissYouth twice', () => dismissYouth(g, p.id)) as any; if (x?.ok) viol(ctx, 'dismissYouth twice ok', ''); }
    }
    if (cl.youth.length === 0 || chance(r, 0.3)) {
      for (const p of [...cl.youth]) { if (u.squad.length < PLAYERS.maxSquad && chance(r, 0.5)) promoteYouth(g, p.id); else dismissYouth(g, p.id); }
      safe(ctx, 'advanceClosing3', () => advanceClosing(g));
    }
  } else {
    safe(ctx, 'advanceClosing4', () => advanceClosing(g));
  }
}

/* ---------------- main loops ---------------- */
function runCareer(seed: number, tier: number, seasons: number, mode: string): { violations: any[]; weeks: number; seasonsPlayed: number; endTier: number; over: any } {
  const g: G = createCareer({ seed, tier } as any);
  const ctx: Ctx = { seed, tier, mode, g, r: mulberry(seed * 7919 + tier * 13 + 1), trail: [], violations: new Map(), weeks: 0, belowCapWeeks: 0, extraCash: 0, rejectedThrows: 0, k: [0.25, 0.5, 1][seed % 3] as number, hybrid: seed % 2 === 0 || seed % 3 !== 0, tame: seed % 3 !== 0 };
  const startSeason = g.season;
  let guard = 0;
  let lastWeekKey = '';
  let stuck = 0;
  let prevSeason = g.season, prevWeek = g.week;
  lastSnap = snap(g);
  const bot = mode === 'bot' ? BOTS.competent : null;
  while (!g.gameOver && g.season < startSeason + seasons && guard++ < seasons * 200) {
    if (bot) {
      botWeek(g, bot);
      ctx.weeks++;
      checkInvariants(ctx, 'bot');
      continue;
    }
    if (g.closing) {
      chaosClosing(ctx);
      checkInvariants(ctx, 'closing');
      const key = `${g.season}|${g.closing?.step}|${g.closing?.expired.length}|${g.closing?.youth.length}`;
      if (key === lastWeekKey) { if (++stuck > 60) { viol(ctx, 'closing stalled', key); break; } } else { stuck = 0; lastWeekKey = key; }
      continue;
    }
    // week start
    const before = snap(g);
    const w0 = g.week, s0 = g.season;
    const cashBefore = userClub(g).balance; void cashBefore;
    chaosActions(ctx);
    checkInvariants(ctx, 'post-actions');
    // sometimes save/load roundtrip mid-week (with pending decisions)
    if (chance(ctx.r, 0.01) && !g.closing) {
      const copy = JSON.parse(JSON.stringify(g));
      const mig = safe(ctx, 'migrateGame', () => migrateGame(structuredClone(copy)));
      if (mig) { const a = JSON.stringify(mig), b = JSON.stringify(g); if (a !== b) { let k = 0; while (a[k] === b[k]) k++; viol(ctx, 'migrateGame(JSON(g)) != g', `week ${g.week} idx ${k} mig=${a.slice(Math.max(0, k - 120), k + 60)} ||| orig=${b.slice(Math.max(0, k - 120), k + 60)}`); } }
    }
    // snapshot for conservation
    const pre = snap(g);
    const preLoans = userClub(g).loans.length;
    void preLoans;
    // advance (human mode)
    let rep: any = safe(ctx, 'advanceWeek', () => advanceWeek(g));
    if (rep?.blocked) {
      resolveBlocker(ctx, rep.blocked);
      if (managerSearchBlocker(g)) { resolveBlocker(ctx, 'again'); }
      if (managerSearchBlocker(g)) { viol(ctx, 'manager blocker unresolved after resolve', managerSearchBlocker(g)!); safe(ctx, 'resolveManagerSearch auto', () => E.resolveManagerSearch(g, 'auto')); }
      rep = safe(ctx, 'advanceWeek(after blocker)', () => advanceWeek(g));
      if (rep?.blocked) { viol(ctx, 'advanceWeek still blocked', rep.blocked); break; }
    }
    ctx.weeks++;
    if (process.env.TRACE) { const uu = userClub(g); console.log(`S${s0}W${w0} bal=${Math.round(uu.balance)} wages=${Math.round(E.weeklyWages(uu))} cap=${Math.round(clubDebtCap(uu))} adm=${uu.adminWeeksLeft} sq=${uu.squad.length} loans=${uu.loans.length} tb=${Math.round(uu.transferBudget)} trail=${ctx.trail.slice(-3).join(',')}`); }
    // progress
    if (!g.closing && !g.gameOver && g.week === w0 && g.season === s0) { viol(ctx, 'advanceWeek did not progress', `blocked=${rep?.blocked}`); if (++stuck > 3) break; } else stuck = 0;
    if (!g.closing && g.season === s0 && g.week !== w0 + 1) viol(ctx, 'week jump', `${w0}->${g.week}`);
    if (g.season < prevSeason || (g.season === prevSeason && g.closing === null && g.week < prevWeek)) viol(ctx, 'counter regressed', `${prevSeason}/${prevWeek} -> ${g.season}/${g.week}`);
    prevSeason = g.season; prevWeek = g.week;
    // money conservation (same season only)
    const after = snap(g);
    if (after.season === pre.season && !g.gameOver) {
      for (const id of Object.keys(after.bal)) {
        const dBal = (after.bal[id] as number) - (pre.bal[id] as number);
        const dLed = (after.led[id] as number) - (pre.led[id] as number);
        if (Math.abs(dBal - dLed) > 1 && (after as any).lk[id] === (pre as any).lk[id]) {
          const c = g.clubs[id];
          // known exceptions: admin reset, AI dividend (only at closing), user none
          viol(ctx, `ledger != balance delta ${c.isUser ? 'USER' : 'AI'}`, `${id} dBal=${dBal.toFixed(2)} dLed=${dLed.toFixed(2)} adm=${c.adminWeeksLeft} wk${w0}`);
        }
      }
    }
    void before;
    checkInvariants(ctx, 'post-week');
    // admin/game over logic
    const u = userClub(g);
    if (!g.gameOver && !g.closing) {
      if (u.balance < -clubDebtCap(u) - 1) { if (g.week > 1) ctx.belowCapWeeks++; } else ctx.belowCapWeeks = 0;
      if (ctx.belowCapWeeks > 5) viol(ctx, 'below debt cap > 5 weeks without game over', `bal ${u.balance} cap ${clubDebtCap(u)} admin ${u.adminWeeksLeft}`);
    }
    if (g.gameOver && /administración/.test(g.gameOver.reason) && u.balance >= -clubDebtCap(u)) viol(ctx, 'admin game over while above cap', `${u.balance} ${clubDebtCap(u)}`);
  }
  if (!g.gameOver && g.season < startSeason + seasons && guard >= seasons * 200) viol(ctx, 'career loop exceeded guard (stall?)', `season ${g.season} week ${g.week}`);
  if (g.gameOver) {
    const u = userClub(g);
    const ok = /Descendimos/.test(g.gameOver.reason) ? u.tier === 6 : /administración/.test(g.gameOver.reason);
    if (!ok) viol(ctx, 'unknown game over', g.gameOver.reason);
  }
  return { violations: [...ctx.violations.values()], weeks: ctx.weeks, seasonsPlayed: g.season - startSeason, endTier: userClub(g).tier, over: g.gameOver?.reason ?? null };
}

const out: any[] = [];
let totalWeeks = 0, totalSeasons = 0, careers = 0, overs = 0;
for (let seed = SF; seed <= ST; seed++) {
  let res;
  try { res = runCareer(seed, TIER, SEASONS, MODE); } catch (e: any) { res = { violations: [{ key: 'CAREER CRASH ' + String(e?.message).slice(0, 100), detail: e?.stack?.split('\n').slice(0, 5).join(' | '), seed, tier: TIER, mode: MODE }], weeks: 0, seasonsPlayed: 0, endTier: 0, over: null }; }
  if (res.over) console.log('OVER', seed, TIER, res.over, 'seasonsPlayed', res.seasonsPlayed, 'endTier', res.endTier); careers++; totalWeeks += res.weeks; totalSeasons += res.seasonsPlayed; if (res.over) overs++;
  for (const v of res.violations) appendFileSync(OUT, JSON.stringify(v) + '\n');
}
appendFileSync(OUT, JSON.stringify({ summary: true, MODE, TIER, SF, ST, SEASONS, careers, totalWeeks, totalSeasons, overs }) + '\n');
console.log(JSON.stringify({ MODE, TIER, SF, ST, careers, totalWeeks, totalSeasons, overs }));
