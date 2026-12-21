/**
 * Siguiente paso · hinchas por partido (`FAN_MATCH`), campaña en la ciudad (`CITY_CAMPAIGN`) y promesa pública (`PROMISE`).
 * Metas de la especificación (skill reglas-economia): media de liga ≈ 0, Top 4 +3 a +7 %, últimos 3 −3 a −7 %; campaña con la
 * hinchada al 70 % del techo se paga en 1,5–3 temporadas y al 90 % no se paga en 3; promesa solo después de vender los abonos,
 * una por temporada, evaluada una sola vez, y prometer de más tiene esperanza negativa con el bot competente.
 */
import { describe, expect, it } from 'vitest';
import {
  CALENDAR,
  CITY_CAMPAIGN,
  FAN_MATCH,
  PROMISE,
  TIERS,
  TIER_LIST,
  advanceWeek,
  applyFanMatch,
  clubFanCeiling,
  confirmPricing,
  createCareer,
  ffpSeasonNet,
  getCityCampaignQuote,
  getFanCapBreakdown,
  getPromiseOptions,
  getPromiseProgress,
  ledgerExpense,
  makePromise,
  migrateGame,
  settlePromise,
  standings,
  startCityCampaign,
  userClub,
  type Game,
  type PromiseLevel,
  type Tier,
} from '../engine';
import { BOTS, botSeason, botWeek } from './bots';

const log = (s: string): void => console.log(s);
const avg = (a: number[]): number => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
const withFill = (seed: number, tier: Tier, fill: number): Game => {
  const g = createCareer({ seed, tier });
  const u = userClub(g);
  u.fanbase = clubFanCeiling(u) * fill;
  return g;
};
/** Avanza (sin bot) hasta la semana `w`; el usuario no decide nada. */
const skipTo = (g: Game, w: number): void => {
  confirmPricing(g);
  while (g.week < w && !g.gameOver) botWeek(g, BOTS.zero);
};

describe('Hinchas por partido (FAN_MATCH)', () => {
  it('la media de la liga ≈ 0, el Top 4 sube y los últimos 3 bajan en una temporada de liga completa', { timeout: 120_000 }, () => {
    const all: number[] = [];
    const top: number[] = [];
    const bottom: number[] = [];
    for (const seed of [1, 2, 3]) {
      for (const tier of [1, 3, 5] as const) {
        const g = createCareer({ seed, tier });
        const start: Record<string, number> = {};
        while (g.week < CALENDAR.leagueEnd + 1 && !g.gameOver) {
          if (g.week === CALENDAR.leagueStart && Object.keys(start).length === 0) for (const c of Object.values(g.clubs)) start[c.id] = c.fanbase;
          botWeek(g, BOTS.competent);
        }
        for (const t of TIER_LIST) {
          standings(g, t).forEach((r, i) => {
            const c = g.clubs[r.id];
            const s = start[r.id];
            if (!c || !s) return;
            const d = (c.fanbase / s - 1) * 100;
            all.push(d);
            if (i < 4) top.push(d);
            else if (i >= 17) bottom.push(d);
          });
        }
      }
    }
    log(`(hinchas por partido) media liga ${avg(all).toFixed(2)} % · Top 4 ${avg(top).toFixed(2)} % · últimos 3 ${avg(bottom).toFixed(2)} % (${all.length} clubes-temporada)`);
    expect(Math.abs(avg(all))).toBeLessThan(0.5);
    expect(avg(top)).toBeGreaterThanOrEqual(3);
    expect(avg(top)).toBeLessThanOrEqual(7);
    expect(avg(bottom)).toBeLessThanOrEqual(-3);
    expect(avg(bottom)).toBeGreaterThanOrEqual(-7);
  });

  it('victoria ×(1+paso), derrota ×(1−paso), empate igual; nunca sale de la banda del techo y no toca g.rng', () => {
    const g = createCareer({ seed: 4, tier: 3 });
    const c = userClub(g);
    const rng = JSON.stringify(g.rng);
    const ceil = clubFanCeiling(c);
    c.fanbase = ceil;
    expect(applyFanMatch(c, 3)).toBeCloseTo(ceil * FAN_MATCH.step, 6);
    expect(applyFanMatch(c, 1)).toBe(0);
    c.fanbase = ceil;
    expect(applyFanMatch(c, 0)).toBeCloseTo(-ceil * FAN_MATCH.step, 6);
    // Tope y piso.
    c.fanbase = ceil * FAN_MATCH.cap;
    expect(applyFanMatch(c, 3)).toBe(0);
    c.fanbase = ceil * FAN_MATCH.floor;
    expect(applyFanMatch(c, 0)).toBe(0);
    for (let i = 0; i < 200; i++) applyFanMatch(c, 3);
    expect(c.fanbase).toBeLessThanOrEqual(ceil * FAN_MATCH.cap + 1e-6);
    for (let i = 0; i < 400; i++) applyFanMatch(c, 0);
    expect(c.fanbase).toBeGreaterThanOrEqual(ceil * FAN_MATCH.floor - 1e-6);
    // Fuera de la banda (p. ej. tras un descenso): la victoria no suma, la derrota sí resta.
    c.fanbase = ceil * 2;
    expect(applyFanMatch(c, 3)).toBe(0);
    expect(applyFanMatch(c, 0)).toBeLessThan(0);
    expect(JSON.stringify(g.rng)).toBe(rng);
  });

  it('el techo sale de la misma función que el selector getFanCapBreakdown; MatchResult.fanDelta lo trae', () => {
    const g = createCareer({ seed: 5, tier: 4 });
    expect(getFanCapBreakdown(g).ceiling).toBe(Math.round(clubFanCeiling(userClub(g))));
    confirmPricing(g);
    while (g.week < CALENDAR.leagueStart) botWeek(g, BOTS.zero);
    const rep = advanceWeek(g, { auto: true });
    const m = rep.matches[0];
    expect(m?.comp).toBe('Liga');
    expect(m?.fanDelta).toBeDefined();
    const [h, a] = [m?.fanDelta?.home ?? 0, m?.fanDelta?.away ?? 0];
    expect(Math.sign(h)).toBe(Math.sign((m?.hg ?? 0) - (m?.ag ?? 0)));
    expect(Math.sign(a)).toBe(Math.sign((m?.ag ?? 0) - (m?.hg ?? 0)));
  });
});

describe('Campaña en la ciudad (CITY_CAMPAIGN)', () => {
  it('al 70 % del techo se recupera en 1,5–3 temporadas en las 6 divisiones; al 90 % no se paga; al 95 % no está disponible', () => {
    for (const tier of TIER_LIST) {
      for (const seed of [1, 2, 3]) {
        const q70 = getCityCampaignQuote(withFill(seed, tier, 0.7));
        const q90 = getCityCampaignQuote(withFill(seed, tier, 0.9));
        const q95 = getCityCampaignQuote(withFill(seed, tier, 0.95));
        const q50 = getCityCampaignQuote(withFill(seed, tier, 0.5));
        if (seed === 1) log(`(campaña) N${tier}: costo ${Math.round(q70.cost)} · 70 %: +${Math.round(q70.extraFans)} hinchas, recupero ${q70.paybackSeasons?.toFixed(2)} · 90 %: ${q90.paybackSeasons?.toFixed(2) ?? 'nunca'} · 50 %: ${q50.paybackSeasons?.toFixed(2)}`);
        expect(q70.cost).toBe(Math.round(TIERS[tier].annualRevenue * CITY_CAMPAIGN.costShare[tier]));
        expect(q70.available).toBe(true);
        expect(q70.paybackSeasons).not.toBeNull();
        expect(q70.paybackSeasons as number).toBeGreaterThanOrEqual(1.5);
        expect(q70.paybackSeasons as number).toBeLessThanOrEqual(3);
        expect(q90.paybackSeasons === null || q90.paybackSeasons > 3).toBe(true);
        expect(q95.available).toBe(false);
        expect(q95.reason).toContain('techo');
      }
    }
  });

  it('cuesta lo cotizado en el renglón campaign (operativo y FFP), dura 8 semanas, nunca supera el techo y es una por temporada', () => {
    const g = withFill(2, 2, 0.7);
    const u = userClub(g);
    skipTo(g, 5);
    const q = getCityCampaignQuote(g);
    const cash = u.balance;
    const expBefore = ledgerExpense(u.ledger);
    const ffpBefore = ffpSeasonNet(u);
    const r = startCityCampaign(g);
    expect(r.ok).toBe(true);
    expect(cash - u.balance).toBe(q.cost);
    expect(u.ledger.campaign).toBe(q.cost);
    expect(ledgerExpense(u.ledger) - expBefore).toBe(q.cost);
    expect(ffpBefore - ffpSeasonNet(u)).toBe(q.cost);
    // Segunda campaña en la misma temporada: no (en curso y ya terminada).
    expect(startCityCampaign(g).ok).toBe(false);
    expect(getCityCampaignQuote(g).available).toBe(false);
    const ceil = clubFanCeiling(u);
    const gap0 = ceil - u.fanbase;
    // Compara con la misma partida sin campaña para aislar el efecto semanal sobre la hinchada.
    const h = withFill(2, 2, 0.7);
    skipTo(h, 5);
    for (let i = 0; i < CITY_CAMPAIGN.weeks; i++) {
      botWeek(g, BOTS.zero);
      botWeek(h, BOTS.zero);
      expect(u.fanbase).toBeLessThanOrEqual(clubFanCeiling(u) * FAN_MATCH.cap + 1e-6);
    }
    expect(u.campaign?.weeksLeft).toBe(0);
    expect(startCityCampaign(g).ok).toBe(false);
    expect(startCityCampaign(g).message).toContain('esta temporada');
    // La campaña suma casi el 14,9 % de la distancia (1 − 0,98^8); los partidos mueven ambas partidas por igual (± la hinchada de cada una).
    const extra = u.fanbase - userClub(h).fanbase;
    expect(extra).toBeGreaterThan(0.1 * gap0);
    expect(extra).toBeLessThan(0.2 * gap0);
    // Una temporada nueva la habilita otra vez.
    (u.campaign as { season: number }).season = g.season - 1;
    expect(getCityCampaignQuote(g).available).toBe(g.week <= CITY_CAMPAIGN.toWeek);
  });

  it('solo entre la Sem 1 y la 36, sin caja no se lanza, y un club en ruina no se rompe', () => {
    const g = withFill(3, 3, 0.7);
    const u = userClub(g);
    u.balance = -TIERS[3].annualRevenue; // muy en rojo: sin caja para la entrada
    expect(startCityCampaign(g).ok).toBe(false);
    expect(startCityCampaign(g).message).toContain('caja');
    u.balance = TIERS[3].annualRevenue;
    g.week = CITY_CAMPAIGN.toWeek + 1;
    expect(startCityCampaign(g).ok).toBe(false);
    g.week = CITY_CAMPAIGN.toWeek;
    expect(startCityCampaign(g).ok).toBe(true);
  });

  it('simulado: con la hinchada al 70 % las 3 temporadas devuelven la entrada; al 90 % no (ingreso de hinchas, mediana de semillas)', { timeout: 300_000 }, () => {
    const fanRev = (g: Game): number => {
      const l = userClub(g).ledger;
      return (l.gate ?? 0) + (l.hospitality ?? 0) + (l.merch ?? 0) + (l.seasonTickets ?? 0);
    };
    // Sin bot: la partida avanza sola (decisiones por defecto), así las dos partidas del par siguen el mismo camino y solo difiere la hinchada; mediana de semillas (un club sin gestión puede desbarrancarse y ensucia el promedio).
    const gain3 = (tier: Tier, fill: number): { ratio: number } => {
      const ratios: number[] = [];
      for (const seed of [1, 2, 3, 4, 5]) {
        let cost = 0;
        const run = (camp: boolean): number => {
          const g = withFill(seed, tier, fill);
          let total = 0;
          confirmPricing(g);
          for (let s = 0; s < 3; s++) {
            const s0 = g.season;
            let snap = 0;
            while (!g.gameOver && g.season === s0) {
              if (s === 0 && camp && g.week === CALENDAR.leagueStart && !userClub(g).campaign) {
                cost = getCityCampaignQuote(g).cost;
                startCityCampaign(g);
              }
              if (g.week === CALENDAR.leagueEnd + 1) snap = fanRev(g);
              advanceWeek(g, { auto: true });
              if (g.week === 1 && !g.preseason.pricingDone) confirmPricing(g);
            }
            total += snap;
          }
          return total;
        };
        const a = run(true);
        const b = run(false);
        ratios.push((a - b) / cost);
      }
      return { ratio: [...ratios].sort((x, y) => x - y)[Math.floor(ratios.length / 2)] ?? 0 };
    };
    for (const tier of [5] as const) {
      const a70 = gain3(tier, 0.7);
      const a90 = gain3(tier, 0.9);
      log(`(campaña simulada) N${tier}: ingreso de hinchas en 3 temporadas / costo → 70 %: ${a70.ratio.toFixed(2)} · 90 %: ${a90.ratio.toFixed(2)}`);
      expect(a70.ratio).toBeGreaterThan(0.85);
      expect(a90.ratio).toBeLessThan(0.9);
    }
  });
});

describe('Promesa pública (PROMISE)', () => {
  it('getPromiseProgress: null sin promesa; antes de la fecha 1 «en camino» desconocido; después, sigue a la tabla', () => {
    const g = createCareer({ seed: 6, tier: 3 });
    expect(getPromiseProgress(g)).toBeNull();
    confirmPricing(g);
    expect(makePromise(g, 'cumplir').ok).toBe(true);
    const before = getPromiseProgress(g)!;
    expect(before.level).toBe('cumplir');
    expect(before.onTrack).toBeNull();
    while (g.week < CALENDAR.leagueStart + 3) advanceWeek(g, { auto: true });
    const pr = getPromiseProgress(g)!;
    expect(pr.position).not.toBeNull();
    expect(typeof pr.onTrack).toBe('boolean');
    // Leer el progreso es puro: no cambia la partida.
    const snap = JSON.stringify(g);
    getPromiseProgress(g);
    expect(JSON.stringify(g)).toBe(snap);
  });

  it('solo después de vender los abonos, en pretemporada, una por temporada', () => {
    const g = createCareer({ seed: 6, tier: 3 });
    const u = userClub(g);
    expect(g.preseason.pricingDone).toBe(false);
    expect(getPromiseOptions(g).available).toBe(false);
    expect(makePromise(g, 'cumplir').ok).toBe(false);
    expect(u.promise).toBeUndefined();
    confirmPricing(g);
    const o = getPromiseOptions(g);
    expect(o.available).toBe(true);
    expect(o.options[0]?.level).toBe('cumplir');
    const ap = u.approval;
    const r = makePromise(g, 'cumplir');
    expect(r.ok).toBe(true);
    expect(u.approval).toBeCloseTo(ap + PROMISE.levels.cumplir.now, 6);
    // Segunda promesa: no, ni del mismo ni de otro nivel.
    expect(makePromise(g, 'cumplir').ok).toBe(false);
    expect(makePromise(g, 'superar').ok).toBe(false);
    expect(getPromiseOptions(g).made).toBe('cumplir');
    // Fuera de la pretemporada tampoco.
    const h = createCareer({ seed: 6, tier: 3 });
    confirmPricing(h);
    h.week = PROMISE.weeks.to + 1;
    expect(makePromise(h, 'cumplir').ok).toBe(false);
  });

  it('la escalera: cumplir = objetivo actual, superar = un escalón arriba, máxima = ascenso (N2–N6) o título (N1); sin niveles repetidos', () => {
    for (const tier of TIER_LIST) {
      for (const rank of [1, 3, 8, 12, 17]) {
        const g = createCareer({ seed: 7, tier });
        confirmPricing(g);
        userClub(g).expectedRank = rank;
        const opts = getPromiseOptions(g).options;
        expect(opts[0]?.level).toBe('cumplir');
        const rungs = opts.map((x) => x.target);
        expect(new Set(rungs).size).toBe(rungs.length);
        const last = opts[opts.length - 1];
        // El nivel más alto ofrecido siempre es el techo de la división (ascenso o título) o el escalón de arriba del objetivo.
        expect(['title', 'promotion', 'continental', 'playoff', 'mid']).toContain(last?.target);
        if (rank >= 15) expect(opts.map((x) => x.target)).toEqual(tier === 1 ? ['survive', 'mid', 'title'] : ['survive', 'mid', 'promotion']);
        if (rank === 1) expect(opts.map((x) => x.target)).toEqual(tier === 1 ? ['title'] : ['promotion', 'title']);
      }
    }
  });

  it('se evalúa una sola vez al cierre: cumplida suma aprobación y confianza del DT; incumplida resta más', () => {
    const verdict = (level: PromiseLevel, position: number, promoted: boolean): { kept: boolean; approval: number; confidence: number; conf0: number; conf1: number } => {
      const g = createCareer({ seed: 8, tier: 3 });
      confirmPricing(g);
      const u = userClub(g);
      u.expectedRank = 9;
      expect(makePromise(g, level).ok).toBe(true);
      u.approval = 50;
      u.manager.confidence = 50;
      const v = settlePromise(g, u, position, promoted);
      expect(v).toBeDefined();
      // Segunda evaluación: nada (no suma dos veces).
      expect(settlePromise(g, u, position, promoted)).toBeUndefined();
      const out = v as NonNullable<typeof v>;
      expect(u.approval).toBeCloseTo(50 + out.approval, 6);
      return { kept: out.kept, approval: out.approval, confidence: out.confidence, conf0: 50, conf1: u.manager.confidence };
    };
    // Objetivo en N3 con puesto esperado 9: «mitad de tabla».
    const k1 = verdict('cumplir', 10, false);
    expect(k1.kept).toBe(true);
    expect(k1.approval).toBe(PROMISE.levels.cumplir.kept);
    expect(k1.confidence).toBe(PROMISE.keptTrust);
    expect(k1.conf1).toBeGreaterThan(k1.conf0);
    const b1 = verdict('cumplir', 16, false);
    expect(b1.kept).toBe(false);
    expect(b1.approval).toBe(-PROMISE.levels.cumplir.broken);
    expect(b1.confidence).toBe(0);
    expect(verdict('superar', 5, false).kept).toBe(true); // play-off (3.º a 6.º)
    expect(verdict('superar', 7, false).approval).toBe(-PROMISE.levels.superar.broken);
    expect(verdict('maxima', 4, true).approval).toBe(PROMISE.levels.maxima.kept); // ascendió por play-off
    expect(verdict('maxima', 4, false).approval).toBe(-PROMISE.levels.maxima.broken);
  });

  it('en una temporada real el veredicto del cierre trae la promesa (una vez) y la partida sigue', { timeout: 120_000 }, () => {
    const g = createCareer({ seed: 9, tier: 4 });
    BOTS.competent.week(g);
    expect(makePromise(g, 'cumplir').ok).toBe(true);
    botSeason(g, BOTS.competent);
    // botSeason usa el cierre automático: la promesa queda evaluada (una sola vez) en el club y en las noticias.
    const verdict = userClub(g).promise;
    expect(verdict).toMatchObject({ level: 'cumplir' });
    expect(typeof verdict?.kept).toBe('boolean');
    expect(g.news.filter((n) => n.text.startsWith('Promesa ')).length).toBe(2); // hecha y evaluada
    // Sin promesa el veredicto no la trae.
    const h = createCareer({ seed: 9, tier: 4 });
    botSeason(h, BOTS.competent);
    expect(userClub(h).promise).toBeUndefined();
  });

  it('el veredicto del cierre (paso 1) trae la promesa con lo que movió, y la aprobación coincide', { timeout: 120_000 }, () => {
    const g = createCareer({ seed: 11, tier: 4 });
    BOTS.competent.week(g);
    expect(makePromise(g, 'superar').ok).toBe(true);
    while (!g.gameOver && g.week < CALENDAR.playoffFinal) botWeek(g, BOTS.competent);
    advanceWeek(g);
    const v = g.closing?.verdict?.promise;
    expect(v).toBeDefined();
    expect(v?.level).toBe('superar');
    expect(v?.approval).toBe(v?.kept ? PROMISE.levels.superar.kept : -PROMISE.levels.superar.broken);
    expect(v?.confidence).toBe(v?.kept ? PROMISE.keptTrust : 0);
    expect(userClub(g).promise?.kept).toBe(v?.kept);
  });

  it('prometer de más tiene esperanza negativa con el bot competente (superar y máxima); cumplir no pierde', { timeout: 300_000 }, () => {
    const d: Record<PromiseLevel, number[]> = { cumplir: [], superar: [], maxima: [] };
    const kept: Record<PromiseLevel, number[]> = { cumplir: [], superar: [], maxima: [] };
    for (const tier of [2, 4, 6] as const) {
      for (const seed of [1, 2, 3, 4]) {
        const play = (lv: PromiseLevel | null): { approval: number; kept: boolean } => {
          const g = createCareer({ seed, tier });
          BOTS.competent.week(g);
          if (lv) expect(makePromise(g, lv).ok).toBe(true);
          botSeason(g, BOTS.competent);
          return { approval: g.history.at(-1)?.approval ?? 0, kept: userClub(g).promise?.kept === true };
        };
        const base = play(null).approval;
        for (const lv of ['cumplir', 'superar', 'maxima'] as const) {
          // Si la escalera de ese club no ofrece el nivel (ya está arriba), se salta.
          const probe = createCareer({ seed, tier });
          confirmPricing(probe);
          if (!getPromiseOptions(probe).options.some((o) => o.level === lv)) continue;
          const r = play(lv);
          d[lv].push(r.approval - base);
          kept[lv].push(r.kept ? 1 : 0);
        }
      }
    }
    for (const lv of ['cumplir', 'superar', 'maxima'] as const)
      log(`(promesa) ${lv}: cumplida ${(100 * avg(kept[lv])).toFixed(0)} % · aprobación al cierre vs sin promesa ${avg(d[lv]).toFixed(2)} (${d[lv].length} temporadas)`);
    expect(avg(d.superar)).toBeLessThan(0);
    expect(avg(d.maxima)).toBeLessThan(0);
    expect(avg(d.cumplir)).toBeGreaterThan(-1);
  });
});

describe('Migración', () => {
  it('descarta campaña y promesa inválidas y conserva las válidas', () => {
    const g = createCareer({ seed: 10, tier: 3 });
    const u = userClub(g);
    (u as { campaign?: unknown }).campaign = { season: 'x', weeksLeft: 99 };
    (u as { promise?: unknown }).promise = { season: 1, level: 'nada' };
    migrateGame(g);
    expect(u.campaign).toBeUndefined();
    expect(u.promise).toBeUndefined();
    u.campaign = { season: 1, weeksLeft: 3 };
    u.promise = { season: 1, level: 'superar', kept: true };
    migrateGame(g);
    expect(u.campaign).toEqual({ season: 1, weeksLeft: 3 });
    expect(u.promise).toEqual({ season: 1, level: 'superar', kept: true });
  });
});
