/**
 * Bloque 5 · Premios: premio por el puesto (curva más empinada, mismo pozo), premio por ascenso (igual para la IA),
 * beneficios del ascenso, anti-abuso del ciclo ascenso/descenso y la Fase 5 de la auditoría (5.1, 5.3, 5.4).
 */
import { describe, expect, it } from 'vitest';
import {
  AI_EXPECTED_WIN_RATE,
  CALENDAR,
  CLOSING_RULES,
  DEVELOPMENT,
  ECONOMY,
  FORM_MORALE,
  MANAGER_AGING,
  NO_BONUSES_FACTOR,
  PLAYERS,
  PROMOTION_BENEFITS,
  PROMOTION_PRIZE,
  SCOUTING_DIV,
  TIER_LIST,
  TIERS,
  advanceWeek,
  applyPromotion,
  bestXI,
  createCareer,
  developPlayer,
  euphoriaMoraleLift,
  ffpSeasonNet,
  getPromotionOutlook,
  isRepeatPromotion,
  ledgerIncome,
  managerRetires,
  merchAnnual,
  migrateGame,
  noteRelegation,
  promotionKind,
  promotionPrizeFull,
  promotionWageFactor,
  seasonTicketHolders,
  setEuphoria,
  standings,
  tvAnnual,
  tvMerit,
  userClub,
  createRng,
  type Club,
  type Game,
  type Tier,
} from '../engine';
import { advanceClosing } from '../engine/season';
import { BOTS, botWeek, type BotPolicy } from './bots';
import { resolveDecision } from '../engine';

const mean = (a: number[]): number => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);

/** Juega la temporada con el bot (o en automático) y frena en el veredicto del cierre (Paso 1). */
function playToVerdict(g: Game, bot: BotPolicy | null): void {
  let guard = 0;
  while (!g.gameOver && !g.closing && guard++ < 90) {
    if (bot) {
      botWeek(g, bot);
      let n = 0;
      while (g.decisions.length > 0 && n++ < 50) {
        const d = g.decisions[0]!;
        resolveDecision(g, d.id, bot.decide(g, d));
      }
    }
    advanceWeek(g, { auto: g.week < CALENDAR.playoffFinal });
  }
}

describe('Premio por el puesto: curva más empinada, mismo pozo', () => {
  it('el pozo de la división no cambia: la suma de los 20 puestos es 20 × (40 % de la TV)', () => {
    for (const t of TIER_LIST) {
      const pool = tvAnnual(t) * ECONOMY.tvMerit * 20;
      const sum = Array.from({ length: 20 }, (_, i) => tvMerit(t, i + 1)).reduce((s, x) => s + x, 0);
      expect(sum).toBeCloseTo(pool, 4);
    }
  });

  it('el 1.º cobra varias veces lo del 20.º (7×), y baja puesto a puesto', () => {
    for (const t of TIER_LIST) {
      expect(tvMerit(t, 1) / tvMerit(t, 20)).toBeGreaterThanOrEqual(5);
      for (let p = 2; p <= 20; p++) expect(tvMerit(t, p)).toBeLessThan(tvMerit(t, p - 1));
    }
    expect(ECONOMY.tvMeritSpread).toBe(0.75);
  });

  it('al cerrar, los 20 clubes de cada división cobran exactamente el pozo (anclas intactas)', () => {
    const g = createCareer({ seed: 11, tier: 5 });
    playToVerdict(g, null);
    expect(g.closing).not.toBeNull();
    for (const t of TIER_LIST) {
      const ids = g.divisions[t];
      const total = ids.reduce((s, id) => s + (g.clubs[id]!.ledger.tvMerit ?? 0), 0);
      expect(total).toBeCloseTo(tvAnnual(t) * ECONOMY.tvMerit * ids.length, 3);
    }
  });
});

describe('Premio por ascenso', () => {
  it('es 25–40 % del ingreso anual de la división nueva: campeón > 2.º > play-off', () => {
    for (const t of [6, 5, 4, 3, 2] as Tier[]) {
      const next = (t - 1) as Tier;
      const c = promotionPrizeFull('champion', next);
      const s = promotionPrizeFull('second', next);
      const p = promotionPrizeFull('playoff', next);
      expect(c).toBeGreaterThan(s);
      expect(s).toBeGreaterThan(p);
      expect(p / TIERS[next].annualRevenue).toBeGreaterThanOrEqual(0.25);
      expect(c / TIERS[next].annualRevenue).toBeLessThanOrEqual(0.4);
      expect(c / TIERS[next].annualRevenue).toBeGreaterThanOrEqual(0.3);
    }
    // N6 → N5: £125k–£175k, más que todo un año de N6 (£120k).
    expect(promotionPrizeFull('playoff', 5)).toBe(125_000);
    expect(promotionPrizeFull('champion', 5)).toBe(175_000);
    expect(promotionPrizeFull('playoff', 5)).toBeGreaterThan(TIERS[6].annualRevenue);
    expect(promotionKind(1)).toBe('champion');
    expect(promotionKind(2)).toBe('second');
    expect(promotionKind(4)).toBe('playoff');
  });

  it('al cierre lo cobran TODOS los ascendidos (IA y usuario) en el renglón propio, y nadie más', () => {
    const g = createCareer({ seed: 12, tier: 5 });
    playToVerdict(g, null);
    const cl = g.closing!;
    let promoted = 0;
    for (const c of Object.values(g.clubs)) {
      const m = cl.movements[c.id]!;
      if (m.promoted) {
        promoted++;
        const full = promotionPrizeFull(promotionKind(m.position), m.next);
        expect(c.ledger.promoPrize, c.id).toBe(full);
      } else expect(c.ledger.promoPrize ?? 0, c.id).toBe(0);
    }
    // 3 ascensos por división de N6 a N2 (N1 no asciende).
    expect(promoted).toBe(15);
    expect(Object.values(g.clubs).some((c) => c.isUser)).toBe(true);
  });

  it('el veredicto del usuario trae el premio y el bono del sponsor; "lo que viene" sale del mismo código', () => {
    let found = false;
    // Un plantel muy superior a la división asciende con cualquier semilla (se corta en la primera).
    for (const seed of [1, 2, 3, 4, 5]) {
      if (found) break;
      const g = createCareer({ seed, tier: 6 });
      for (const p of userClub(g).squad) p.ovr += 15;
      playToVerdict(g, BOTS.competent);
      const v = g.closing?.verdict;
      if (!v?.promotion) continue;
      found = true;
      const u = userClub(g);
      expect(v.promotion.prize).toBe(u.ledger.promoPrize);
      expect(v.promotion.next).toBe(5);
      expect(v.promotion.prize).toBe(Math.round(promotionPrizeFull(v.promotion.kind, 5) * (v.promotion.repeat ? PROMOTION_PRIZE.repeatShare : 1)));
      if (u.sponsor) expect(v.promotion.sponsorBonus).toBe(Math.round(u.sponsor.annual * PROMOTION_BENEFITS.sponsorBonus));
      expect(u.euphoria).toBeDefined();
      const o = getPromotionOutlook(6, 5);
      expect(o.expectedIncome).toBe(TIERS[5].annualRevenue);
      expect(o.multiple).toBeCloseTo(500_000 / 120_000, 9);
    }
    expect(found).toBe(true);
  }, 60_000);

  it('sin ascenso no hay premio ni euforia, y el FFP no cuenta el premio único', () => {
    const g = createCareer({ seed: 13, tier: 4 });
    const c = userClub(g);
    c.ledger = { tv: 500, promoPrize: 10_000 };
    expect(ffpSeasonNet(c)).toBe(500);
    expect(ledgerIncome(c.ledger)).toBe(10_500);
    expect(c.euphoria).toBeUndefined();
  });
});

describe('Beneficios del ascenso', () => {
  it('bono del sponsor vigente: la mitad de su monto anual, en el renglón del sponsor', () => {
    const g = createCareer({ seed: 14, tier: 6 });
    const c = userClub(g);
    c.sponsor = { name: 'Sponsor', kind: 'fixed3', annual: 20_000, yearsLeft: 2, bonus: 0, target: null };
    const before = c.ledger.sponsor ?? 0;
    const r = applyPromotion(g, c, 1, 5);
    expect(r.sponsorBonus).toBe(10_000);
    expect(c.ledger.sponsor).toBe(before + 10_000);
    expect(c.ledger.promoPrize).toBe(175_000);
    c.sponsor = null;
    expect(applyPromotion(g, c, 2, 5).sponsorBonus).toBe(0);
  });

  it('euforia: más abonados y camisetas la temporada siguiente, escalada campeón > 2.º > play-off', () => {
    const g = createCareer({ seed: 15, tier: 5 });
    const c = userClub(g);
    const t0 = seasonTicketHolders(c);
    const m0 = merchAnnual(c);
    setEuphoria(c, 'champion');
    const B = PROMOTION_BENEFITS.byKind;
    expect(merchAnnual(c) / m0).toBeCloseTo(1 + B.champion.merch, 9);
    expect(seasonTicketHolders(c)).toBeGreaterThanOrEqual(Math.round(t0 * (1 + B.champion.tickets)) - 1);
    expect(seasonTicketHolders(c)).toBeLessThanOrEqual(Math.round(t0 * (1 + B.champion.tickets)) + 1);
    expect(B.champion.tickets).toBeGreaterThan(B.second.tickets);
    expect(B.second.tickets).toBeGreaterThan(B.playoff.tickets);
    expect(B.champion.merch).toBeGreaterThan(B.second.merch);
    delete c.euphoria;
    expect(merchAnnual(c)).toBeCloseTo(m0, 6);
  });

  it('moral: el plantel sube de golpe y la euforia sostiene el equilibrio cada semana', () => {
    const g = createCareer({ seed: 16, tier: 5 });
    const c = userClub(g);
    for (const p of c.squad) p.morale = 50;
    setEuphoria(c, 'second');
    for (const p of c.squad) expect(p.morale).toBe(50 + PROMOTION_BENEFITS.byKind.second.bump);
    for (const p of c.squad) p.morale = 50;
    euphoriaMoraleLift(c);
    for (const p of c.squad.filter((x) => !x.underpaid)) expect(p.morale).toBeCloseTo(50 + PLAYERS.morale.drift * PROMOTION_BENEFITS.byKind.second.lift, 9);
  });

  it('los jugadores aceptan menos sueldo para ir a un club recién ascendido (factor listo para demandedWage)', () => {
    const g = createCareer({ seed: 17, tier: 5 });
    const c = userClub(g);
    expect(promotionWageFactor(c)).toBe(1);
    setEuphoria(c, 'playoff');
    expect(promotionWageFactor(c)).toBeCloseTo(1 - PROMOTION_BENEFITS.byKind.playoff.wage, 9);
    expect(promotionWageFactor(c)).toBeLessThan(1);
    expect(promotionWageFactor(c)).toBeGreaterThan(0.9);
  });

  it('la euforia dura una temporada: al siguiente cierre se borra, y un valor corrupto se descarta al migrar', () => {
    const g = createCareer({ seed: 18, tier: 5 });
    userClub(g).euphoria = { tickets: 0.1, merch: 0.2, morale: 6, wage: 0.06 };
    playToVerdict(g, null);
    // El usuario no ascendió con el modo automático de esta semilla: la euforia vieja ya no está.
    const u = userClub(g);
    if (!g.closing!.verdict!.promotion) expect(u.euphoria).toBeUndefined();
    const h = createCareer({ seed: 19, tier: 5 });
    const k = userClub(h) as unknown as { euphoria?: unknown; lastRelegation?: unknown };
    k.euphoria = { tickets: 'x' };
    k.lastRelegation = { tier: 9, season: 1 };
    const m = migrateGame(JSON.parse(JSON.stringify(h)) as Game);
    expect(userClub(m).euphoria).toBeUndefined();
    expect(userClub(m).lastRelegation).toBeUndefined();
  });
});

describe('Anti-abuso: el ciclo ascenso/descenso nunca rinde más que mantenerse', () => {
  it('subir de nuevo a la división de la que se bajó hace ≤ 3 temporadas paga solo el 10 % (premio y bono)', () => {
    const g = createCareer({ seed: 20, tier: 6 });
    const c = userClub(g);
    c.sponsor = { name: 'S', kind: 'fixed3', annual: 20_000, yearsLeft: 2, bonus: 0, target: null };
    // Bajó de N5 a N6 en la temporada anterior.
    c.tier = 5;
    noteRelegation(c, g.season - 1);
    c.tier = 6;
    expect(c.lastRelegation).toEqual({ tier: 5, season: g.season - 1 });
    expect(isRepeatPromotion(c, 5, g.season)).toBe(true);
    const r = applyPromotion(g, c, 1, 5);
    expect(r.repeat).toBe(true);
    expect(r.prize).toBe(Math.round(175_000 * PROMOTION_PRIZE.repeatShare));
    expect(r.sponsorBonus).toBe(Math.round(10_000 * PROMOTION_PRIZE.repeatShare));
    // Pasadas más de 3 temporadas, o subiendo a otra división: premio completo.
    expect(isRepeatPromotion(c, 5, g.season - 1 + PROMOTION_PRIZE.repeatSeasons)).toBe(true);
    expect(isRepeatPromotion(c, 5, g.season + PROMOTION_PRIZE.repeatSeasons)).toBe(false);
    expect(isRepeatPromotion(c, 4, g.season)).toBe(false);
  });

  it('simulado: con la regla, un ciclo sube-baja rinde menos por año que mantenerse a mitad de tabla arriba; sin la regla, más', { timeout: 120_000 }, () => {
    // Misma conducta para todos (clubes IA): resultado operativo por puesto, como fracción del ingreso de su división.
    const opOf = (c: Club): number => {
      const l = c.ledger;
      const incEx = (l.transfersIn ?? 0) + (l.managerIn ?? 0) + (l.fanFund ?? 0) + (l.promoPrize ?? 0);
      const expEx = (l.transfersOut ?? 0) + (l.signing ?? 0) + (l.managerOut ?? 0) + (l.works ?? 0) + (l.fines ?? 0) + (l.severance ?? 0) + (l.loans ?? 0);
      const exp = Object.entries(l).filter(([k]) => ['wages', 'bonuses', 'infra', 'interest', 'transfersOut', 'signing', 'severance', 'loans', 'fines', 'works', 'course', 'managerOut'].includes(k)).reduce((s, [, v]) => s + (v as number), 0);
      return (ledgerIncome(l) - incEx - (exp - expEx)) / TIERS[c.tier].annualRevenue;
    };
    const rows: { tier: Tier; pos: number; promoted: boolean; op: number }[] = [];
    for (let seed = 1; seed <= 4; seed++) {
      const g = createCareer({ seed, tier: 5 });
      for (let k = 0; k < 3 && !g.gameOver; k++) {
        playToVerdict(g, null);
        const cl = g.closing;
        if (!cl) break;
        for (const c of Object.values(g.clubs)) {
          const m = cl.movements[c.id]!;
          rows.push({ tier: c.tier, pos: m.position, promoted: m.promoted, op: opOf(c) });
        }
        let n = 0;
        while (g.closing && n++ < 8) advanceClosing(g, { auto: true });
      }
    }
    const U: Tier = 4;
    const L: Tier = 5;
    const sel = (t: Tier, f: (r: (typeof rows)[number]) => boolean): number => mean(rows.filter((r) => r.tier === t && f(r)).map((r) => r.op));
    const opURel = sel(U, (r) => r.pos >= 18);
    const opUMid = sel(U, (r) => r.pos >= 7 && r.pos <= 12);
    const opLTop = sel(L, (r) => r.pos <= 2);
    const ratio = TIERS[L].annualRevenue / TIERS[U].annualRevenue;
    // Un ciclo = una temporada en L ascendiendo (campeón) + una en U descendiendo; por año, en múltiplos del ingreso de U.
    const yearly = (prizeShare: number): number => (prizeShare + opLTop * ratio + opURel) / 2;
    const withRule = yearly(PROMOTION_PRIZE.share.champion * PROMOTION_PRIZE.repeatShare);
    const withoutRule = yearly(PROMOTION_PRIZE.share.champion);
    expect(withRule).toBeLessThan(opUMid);
    expect(withoutRule).toBeGreaterThan(opUMid);
  });
});

describe('IA: el premio no la rompe', () => {
  it('tres temporadas desde N5: cajas finitas, pocas administraciones y los ascendidos no dominan', { timeout: 120_000 }, () => {
    const g = createCareer({ seed: 21, tier: 5 });
    let promoted = 0;
    let relegatedNext = 0;
    let prev = new Set<string>();
    for (let k = 0; k < 3 && !g.gameOver; k++) {
      playToVerdict(g, null);
      const cl = g.closing!;
      const now = new Set<string>();
      for (const c of Object.values(g.clubs)) {
        const m = cl.movements[c.id]!;
        expect(Number.isFinite(c.balance)).toBe(true);
        if (prev.has(c.id)) {
          promoted++;
          if (m.relegated) relegatedNext++;
        }
        if (m.promoted) now.add(c.id);
      }
      prev = now;
      let n = 0;
      while (g.closing && n++ < 8) advanceClosing(g, { auto: true });
    }
    const inAdmin = Object.values(g.clubs).filter((c) => c.adminWeeksLeft !== null).length;
    expect(inAdmin).toBeLessThan(20);
    // Un ascendido sigue siendo un candidato al descenso: una parte baja de nuevo (colchón, no dominio).
    expect(relegatedNext / Math.max(1, promoted)).toBeGreaterThan(0.1);
  });
});

describe('Auditoría Fase 5', () => {
  it('5.1 el que se recupera esta semana no cuenta como "sano sin jugar" en la moral', () => {
    const base = createCareer({ seed: 22, tier: 4 });
    for (let i = 0; i < 6 && !base.closing; i++) advanceWeek(base, { auto: true });
    const u0 = userClub(base);
    const xi = new Set(bestXI(u0).map((x) => x.player?.id));
    const pick = u0.squad.filter((p) => !xi.has(p.id) && p.injury === 0 && !p.loanFrom && p.pos !== 'POR').sort((a, b) => a.ovr - b.ovr)[0]!;
    const a = structuredClone(base);
    const b = structuredClone(base);
    userClub(a).squad.find((p) => p.id === pick.id)!.injury = 1;
    userClub(b).squad.find((p) => p.id === pick.id)!.injury = 0;
    advanceWeek(a, { auto: true });
    advanceWeek(b, { auto: true });
    const ma = userClub(a).squad.find((p) => p.id === pick.id)!;
    const mb = userClub(b).squad.find((p) => p.id === pick.id)!;
    // El lesionado que se recupera hoy tiene el objetivo neutro (0), no el −6 del suplente sano: su moral queda más arriba.
    expect(ma.injury).toBe(0);
    expect(ma.morale).toBeGreaterThan(mb.morale);
  });

  it('5.3 el DT mayor se retira: nunca por debajo de la edad mínima, siempre desde la máxima, chance creciente en el medio', () => {
    const g = createCareer({ seed: 23, tier: 4 });
    const c = Object.values(g.clubs).find((x) => !x.isUser)!;
    c.manager.age = MANAGER_AGING.retireFrom - 1;
    expect(managerRetires(g, c)).toBe(false);
    c.manager.age = MANAGER_AGING.retireAlways;
    expect(managerRetires(g, c)).toBe(true);
    // En el medio es un sorteo aislado: misma partida, mismo resultado, y con muchas semillas cae cerca de la chance.
    c.manager.age = MANAGER_AGING.retireFrom + 1;
    expect(managerRetires(g, c)).toBe(managerRetires(g, c));
    let hits = 0;
    for (let s = 1; s <= 400; s++) if (managerRetires({ ...g, seed: s } as Game, c)) hits++;
    expect(hits / 400).toBeGreaterThan(0.3);
    expect(hits / 400).toBeLessThan(0.5);
  });

  it('5.3 al cierre, el DT IA de 80 años se va y entra uno joven; el interino no se retira', () => {
    const g = createCareer({ seed: 24, tier: 4 });
    const ai = Object.values(g.clubs).find((x) => !x.isUser)!;
    ai.manager.age = 80;
    const oldName = ai.manager.name;
    playToVerdict(g, null);
    advanceClosing(g, { auto: true });
    expect(ai.manager.name).not.toBe(oldName);
    expect(ai.manager.age).toBeLessThan(MANAGER_AGING.retireFrom);
    const u = userClub(g);
    u.manager.interim = true;
    u.manager.age = 90;
    expect(managerRetires(g, u)).toBe(false);
  });

  it('5.4 las curvas y los números mágicos viven en tiers.config y dan lo mismo que antes', () => {
    expect(NO_BONUSES_FACTOR).toBeCloseTo(1.085, 12);
    expect(FORM_MORALE).toEqual({ neutralPts: 1.37, adjCap: 8 });
    expect(CLOSING_RULES.wageBudgetRoom).toBe(1.05);
    expect(AI_EXPECTED_WIN_RATE).toBe(0.37);
    expect(SCOUTING_DIV).toEqual({ freeAgentReach: 25, proposals: 12, adaptation: 150 });
    // Desarrollo anual: rangos por edad (20 años crece, 35 cae) con el DT promedio.
    const rng = createRng(5);
    for (let i = 0; i < 200; i++) {
      const young = { age: 19, ovr: 50, pot: 99, youth: false } as Parameters<typeof developPlayer>[1];
      developPlayer(rng, young, 50, 0);
      expect(young.ovr - 50).toBeGreaterThanOrEqual(1);
      const old = { age: 34, ovr: 60, pot: 99, youth: false } as Parameters<typeof developPlayer>[1];
      developPlayer(rng, old, 50, 0);
      expect(old.ovr).toBeLessThan(60);
    }
    expect(DEVELOPMENT.curve[0]!.upTo).toBe(20);
  });
});

void standings;
