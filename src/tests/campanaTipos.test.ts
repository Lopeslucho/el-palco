/**
 * Las 4 mejoras · campaña en la ciudad con 3 tipos (`barrios`, `cancha`, `marca`). Las cotizaciones tienen que coincidir
 * con la misma partida jugada con y sin campaña. `barrios` se sigue probando en `hinchasCampanaPromesa`.
 */
import { describe, expect, it } from 'vitest';
import {
  CALENDAR,
  CITY_CAMPAIGN,
  ECONOMY,
  TIERS,
  TIER_LIST,
  advanceWeek,
  campaignDemand,
  clubFanCeiling,
  confirmPricing,
  createCareer,
  getCityCampaignQuote,
  getCityCampaignQuotes,
  leagueAttendance,
  merchAnnual,
  migrateGame,
  startCityCampaign,
  userClub,
  type CampaignKind,
  type Game,
  type Tier,
} from '../engine';
import { BOTS, botWeek } from './bots';

const at = (seed: number, tier: Tier, w: number): Game => {
  const g = createCareer({ seed, tier });
  confirmPricing(g);
  while (g.week < w && !g.gameOver) botWeek(g, BOTS.competent);
  return g;
};
const quote = (g: Game, kind: CampaignKind) => getCityCampaignQuotes(g).find((q) => q.kind === kind)!;
const median = (a: number[]): number => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0;
const log = (s: string): void => console.log(s);

describe('Campaña por tipos · reglas', () => {
  it('tres cotizaciones; barrios es la de siempre; costos exactos y textos completos', () => {
    for (const tier of TIER_LIST) {
      const g = at(1, tier, 5);
      const qs = getCityCampaignQuotes(g);
      expect(qs.map((q) => q.kind)).toEqual(['barrios', 'cancha', 'marca']);
      expect(getCityCampaignQuote(g)).toEqual(qs[0]);
      const rev = TIERS[userClub(g).tier].annualRevenue;
      expect(qs[0]!.cost).toBe(Math.round(rev * CITY_CAMPAIGN.costShare[userClub(g).tier]));
      expect(qs[1]!.cost).toBe(Math.round(rev * CITY_CAMPAIGN.cancha.costShare[userClub(g).tier]));
      expect(qs[2]!.cost).toBe(Math.round(rev * CITY_CAMPAIGN.marca.costShare[userClub(g).tier]));
      for (const q of qs) {
        expect(q.label.length).toBeGreaterThan(3);
        expect(q.effect.endsWith('.')).toBe(true);
        if (!q.available) expect(q.reason).toMatch(/\.$/);
        expect(Number.isFinite(q.extraIncomePerSeason)).toBe(true);
      }
    }
  });

  it('cada tipo cobra lo cotizado, una por temporada entre todos, sin tocar g.rng', () => {
    for (const kind of ['cancha', 'marca'] as const) {
      const g = at(2, 3, 5);
      const u = userClub(g);
      const q = quote(g, kind);
      expect(q.available, q.reason ?? '').toBe(true);
      const cash = u.balance;
      const rng = JSON.stringify(g.rng);
      const paid = u.ledger.campaign ?? 0;
      expect(startCityCampaign(g, kind).ok).toBe(true);
      expect(cash - u.balance).toBeCloseTo(q.cost, 4);
      expect((u.ledger.campaign ?? 0) - paid).toBe(q.cost);
      expect(JSON.stringify(g.rng)).toBe(rng);
      for (const other of ['barrios', 'cancha', 'marca'] as const) {
        expect(quote(g, other).available).toBe(false);
        expect(startCityCampaign(g, other).ok).toBe(false);
      }
      for (let i = 0; i < CITY_CAMPAIGN.weeks; i++) botWeek(g, BOTS.competent);
      expect(u.campaign?.weeksLeft).toBe(0);
      expect(campaignDemand(u)).toBe(0);
      expect(quote(g, kind).reason).toContain('esta temporada');
    }
  });

  it('cancha: con lugares vacíos trae gente solo 8 semanas; con la cancha llena no está disponible', () => {
    const g = at(3, 3, 5);
    const u = userClub(g);
    const before = leagueAttendance(u).attendance;
    startCityCampaign(g, 'cancha');
    expect(leagueAttendance(u).attendance).toBeGreaterThan(before);
    const full = at(3, 3, 5);
    userClub(full).fanbase = userClub(full).stadium.capacity * 4;
    expect(quote(full, 'cancha').available).toBe(false);
    expect(quote(full, 'cancha').reason).toContain('llena');
    expect(quote(full, 'cancha').paybackSeasons).toBeNull();
  });
});

describe('Campaña por tipos · la cotización coincide con lo jugado', () => {
  /** Juega en automático la misma partida y devuelve el usuario tras `n` semanas. */
  const run = (g: Game, n: number): void => {
    for (let i = 0; i < n; i++) advanceWeek(g, { auto: true });
  };
  const gate = (g: Game): number => {
    const l = userClub(g).ledger;
    return (l.gate ?? 0) + (l.hospitality ?? 0) + (l.cup ?? 0);
  };

  it('cancha: la taquilla extra de las 8 semanas es la cotizada (±35 %)', { timeout: 120_000 }, () => {
    const ratios: number[] = [];
    for (const tier of TIER_LIST) {
      for (const seed of [1, 2, 3]) {
        const a = at(seed, tier, 5);
        const b = structuredClone(a);
        const q = quote(a, 'cancha');
        if (!q.available) continue;
        startCityCampaign(a, 'cancha');
        run(a, CITY_CAMPAIGN.weeks);
        run(b, CITY_CAMPAIGN.weeks);
        ratios.push((gate(a) - gate(b)) / q.extraIncomePerSeason);
      }
    }
    log(`(cancha) real / cotizado, mediana de ${ratios.length}: ${median(ratios).toFixed(2)}`);
    expect(ratios.length).toBeGreaterThan(10);
    expect(median(ratios)).toBeGreaterThan(0.65);
    expect(median(ratios)).toBeLessThan(1.35);
  });

  it('marca: las camisetas extra y las ofertas del próximo sponsor suben lo cotizado, una sola vez', { timeout: 120_000 }, () => {
    const merchRatios: number[] = [];
    let offers = 0;
    for (const tier of [1, 3, 5] as const) {
      for (const seed of [1, 2]) {
        const a = at(seed, tier, 5);
        const b = structuredClone(a);
        const q = quote(a, 'marca');
        if (!q.available) continue;
        const base = merchAnnual(userClub(a));
        startCityCampaign(a, 'marca');
        expect(merchAnnual(userClub(a))).toBeCloseTo(base * (1 + q.merchPct), 4);
        expect(userClub(a).brandPull).toBeCloseTo(q.sponsorPct, 10);
        const weeks = CALENDAR.playoffFinal - a.week;
        run(a, weeks);
        run(b, weeks);
        const merch = (g: Game): number => userClub(g).ledger.merch ?? 0;
        merchRatios.push((merch(a) - merch(b)) / ((base * q.merchPct * weeks) / CALENDAR.weeks));
        // Pasa el cierre: las ofertas de la pretemporada siguiente suben la fracción cotizada.
        run(a, 1);
        run(b, 1);
        const total = (g: Game): number => {
          const d = g.decisions.find((x) => x.kind === 'sponsor');
          return d && d.kind === 'sponsor' ? d.offers.reduce((s, o) => s + o.annual, 0) : 0;
        };
        expect(userClub(a).campaign?.merch).toBeUndefined();
        if (total(b) === 0) continue;
        offers++;
        expect(total(a) / total(b)).toBeGreaterThan(1 + q.sponsorPct * 0.6);
        expect(total(a) / total(b)).toBeLessThan(1 + q.sponsorPct * 1.4);
        expect(userClub(a).brandPull).toBeUndefined();
      }
    }
    log(`(marca) camisetas extra real / cotizado, mediana: ${median(merchRatios).toFixed(2)} · ofertas comparadas ${offers}`);
    expect(offers).toBeGreaterThan(2);
    expect(median(merchRatios)).toBeGreaterThan(0.7);
    expect(median(merchRatios)).toBeLessThan(1.3);
  });

  it('marca: en mal momento no se paga; recién ascendido con la cancha llena, sí (entre 1 y 3 temporadas)', () => {
    const g = at(4, 3, 12);
    const u = userClub(g);
    u.lastSeason = { position: 18, expected: 10, promoted: false, relegated: true, cup: '—' };
    g.tables[u.tier] = Object.fromEntries(Object.entries(g.tables[u.tier]).map(([id, r]) => [id, { ...r, pts: id === u.id ? 0 : 30 }]));
    expect(quote(g, 'marca').paybackSeasons).toBeNull();
    u.lastSeason = { position: 1, expected: 10, promoted: true, relegated: false, cup: '—' };
    u.fanbase = u.stadium.capacity * 2;
    const q = quote(g, 'marca');
    expect(q.paybackSeasons).not.toBeNull();
    expect(q.paybackSeasons!).toBeGreaterThanOrEqual(1);
    expect(q.paybackSeasons!).toBeLessThanOrEqual(3);
  });

  it('en la mayoría de las temporadas hay un tipo que se paga en ≤ 3, ninguno en menos de 1 y ninguno gana siempre', { timeout: 120_000 }, () => {
    let seasons = 0;
    let paying = 0;
    const best: Record<string, number> = {};
    for (const tier of TIER_LIST) {
      for (const seed of [1, 2]) {
        const g = createCareer({ seed, tier });
        for (let s = 0; s < 3 && !g.gameOver; s++) {
          const cur = g.season;
          while (!g.gameOver && g.season === cur) {
            if (g.week === 14) {
              seasons++;
              const ok = getCityCampaignQuotes(g).filter((q) => q.available && q.paybackSeasons !== null && q.paybackSeasons <= 3);
              for (const q of ok) expect(q.paybackSeasons!).toBeGreaterThan(0.6);
              if (ok.length > 0) {
                paying++;
                // El mejor: el que más devuelve por libra puesta (en «barrios» el ingreso se repite y se desgasta: ×4).
                const value = (q: (typeof ok)[number]): number => (q.extraIncomePerSeason / q.cost) * (q.kind === 'barrios' ? 1 / ECONOMY.fanConvergence : 1);
                const top = ok.sort((a, b) => value(b) - value(a))[0]!;
                best[top.kind] = (best[top.kind] ?? 0) + 1;
              }
            }
            botWeek(g, BOTS.competent);
          }
        }
      }
    }
    log(`(campaña) temporadas con un tipo que se paga: ${paying}/${seasons} · mejor: ${JSON.stringify(best)}`);
    expect(paying / seasons).toBeGreaterThanOrEqual(0.8);
    for (const n of Object.values(best)) expect(n / paying).toBeLessThanOrEqual(0.75);
  });
});

describe('Campaña por tipos · partidas viejas', () => {
  it('sin tipo es barrios; los valores rotos se descartan', () => {
    const g = at(5, 4, 5);
    const u = userClub(g);
    u.fanbase = clubFanCeiling(u) * 0.7;
    u.campaign = { season: g.season, weeksLeft: 3 };
    expect(campaignDemand(u)).toBe(0);
    const fans = u.fanbase;
    botWeek(g, BOTS.competent);
    expect(u.campaign.weeksLeft).toBe(2);
    expect(u.fanbase).not.toBe(fans);
    const raw = JSON.parse(JSON.stringify(g)) as Game;
    const k = raw.clubs[raw.userId]!;
    k.campaign = { season: 1, weeksLeft: 2, kind: 'x' as CampaignKind, merch: -1 };
    k.brandPull = 9;
    const m = userClub(migrateGame(raw));
    expect(m.campaign).toEqual({ season: 1, weeksLeft: 2 });
    expect(m.brandPull).toBe(CITY_CAMPAIGN.marca.sponsor);
  });
});
