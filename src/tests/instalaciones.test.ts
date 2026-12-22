/**
 * Bloque 5 · instalaciones del club (centro de entrenamiento, área médica, museo y tour, estacionamiento y accesos):
 * efectos exactos, mantenimiento fijado al construir, recupero, partidas viejas, `g.rng` intacto, extremos sin NaN y UI.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  CALENDAR,
  DEVELOPMENT,
  FACILITIES,
  FACILITY_KINDS,
  TIERS,
  TIER_LIST,
  advanceWeek,
  createCareer,
  createRng,
  developPlayer,
  developmentCoachOf,
  expectedInjuryWeeks,
  fanCeiling,
  facilityLevelCost,
  facilityLevelOpex,
  facilityLevelWeeks,
  facilityQuoteFor,
  facilityOf,
  getFacilityQuotes,
  infraWeekly,
  injuryChance,
  leagueDemand,
  matchIncome,
  leagueAttendance,
  medicalWeeks,
  migrateGame,
  museumWeekly,
  parkingFactor,
  repFactor,
  startWorks,
  trainingCoachBonus,
  trainingInjuryFactor,
  upgradeFacility,
  userClub,
  weeklyRecurring,
  type Club,
  type FacilityKind,
  type Game,
  type Player,
  type Tier,
} from '../engine';
import { medicalDurationFactor } from '../engine/economy';
import { FacilitiesScreen } from '../ui/club/Facilities';
import { WorksScreen, facilityLevelsOf } from '../ui/club/StadiumCard';
import { StadiumVisual } from '../ui/StadiumVisual';

const noop = (() => undefined) as never;
const text = (h: string): string => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const rich = (g: Game): Club => {
  const u = userClub(g);
  u.balance = 1e12;
  return u;
};
/** Construye ya el nivel `level` de una instalación (sin pasar por la obra). */
function setLevel(c: Club, kind: FacilityKind, level: number): void {
  c.stadium[kind] = { level, opex: level * facilityLevelOpex(c.tier, kind) };
}

describe('Instalaciones · nivel 0 = economía anterior (la IA y los bots no cambian)', () => {
  it('los factores del nivel 0 son exactamente neutros', () => {
    const u = userClub(createCareer({ seed: 3, tier: 4 }));
    expect(parkingFactor(u)).toBe(1);
    expect(trainingInjuryFactor(u)).toBe(1);
    expect(trainingCoachBonus(u)).toBe(0);
    expect(museumWeekly(u)).toBe(0);
    expect(FACILITY_KINDS.every((k) => facilityOf(u, k).level === 0 && facilityOf(u, k).opex === 0)).toBe(true);
    const rng = createRng(5);
    const before = JSON.stringify(rng);
    expect(medicalWeeks(u, 4, rng)).toBe(4);
    expect(JSON.stringify(rng)).toBe(before);
  });

  it('un club de la IA no construye durante la temporada (solo decide al cierre)', () => {
    const g = createCareer({ seed: 4, tier: 5 });
    for (let i = 0; i < 12; i++) advanceWeek(g, { auto: true });
    for (const c of Object.values(g.clubs)) if (!c.isUser) expect(FACILITY_KINDS.some((k) => c.stadium[k] !== undefined)).toBe(false);
  });
});

describe('Instalaciones · obra, mantenimiento fijo y efectos exactos', () => {
  it('upgradeFacility paga ahora, deja una obra y al terminar sube el nivel y el mantenimiento (infraWeekly exacto)', () => {
    const g = createCareer({ seed: 7, tier: 4 });
    const u = rich(g);
    const q = getFacilityQuotes(g).find((x) => x.kind === 'training');
    expect(q?.available).toBe(true);
    const bal = u.balance;
    const infra0 = infraWeekly(u);
    const r = upgradeFacility(g, 'training');
    expect(r.ok).toBe(true);
    expect(u.balance).toBe(bal - (q?.cost ?? 0));
    expect(u.ledger.works).toBe(q?.cost);
    expect(u.stadium.works.some((w) => w.kind === 'training' && w.weeksLeft === q?.weeks)).toBe(true);
    expect(upgradeFacility(g, 'training').ok).toBe(false); // una obra por instalación
    expect(infraWeekly(u)).toBe(infra0); // el gasto empieza al terminar
    for (let i = 0; i < (q?.weeks ?? 0) + 1; i++) advanceWeek(g, { auto: true });
    expect(facilityOf(u, 'training').level).toBe(1);
    expect(facilityOf(u, 'training').opex).toBeCloseTo(facilityLevelOpex(4, 'training'), 9);
    expect(u.stadium.works.some((w) => w.kind === 'training')).toBe(false);
  });

  it('startWorks delega las instalaciones y el mantenimiento queda fijado aunque el club cambie de división', () => {
    const g = createCareer({ seed: 8, tier: 4 });
    const u = rich(g);
    expect(startWorks(g, 'medical').ok).toBe(true);
    const fixed = facilityLevelOpex(4, 'medical');
    for (let i = 0; i < 20; i++) advanceWeek(g, { auto: true });
    const lvl = facilityOf(u, 'medical');
    expect(lvl.level).toBe(1);
    const infra = infraWeekly(u);
    u.tier = 3 as Tier;
    expect(infraWeekly(u)).not.toBe(infra); // la infraestructura de la división nueva cambia…
    expect(facilityOf(u, 'medical').opex).toBeCloseTo(fixed, 9); // …pero el gasto de la instalación sigue siendo el fijado
  });

  it('centro de entrenamiento: riesgo de lesión −5 % por nivel y coaching +5 por nivel con tope 99', () => {
    const g = createCareer({ seed: 9, tier: 4 });
    const u = rich(g);
    const p = u.squad.find((x) => x.pos !== 'POR') as Player;
    const base = injuryChance(u, p, null);
    setLevel(u, 'training', 5);
    expect(injuryChance(u, p, null)).toBeCloseTo(base * (1 - 5 * 0.05), 12);
    expect(trainingCoachBonus(u)).toBe(25);
    u.manager.C = 60;
    expect(developmentCoachOf(u)).toBe(85);
    u.manager.C = 95;
    expect(developmentCoachOf(u)).toBe(FACILITIES.training.coachCap);
  });

  it('niveles altos: efectos acumulados monótonos con rendimiento decreciente, N1–N5 idénticos a los de antes', () => {
    const g = createCareer({ seed: 12, tier: 3 });
    const u = rich(g);
    const series = (f: (l: number) => number, n: number): number[] => Array.from({ length: n + 1 }, (_, l) => f(l));
    const inc = (a: number[]): number[] => a.slice(1).map((v, i) => v - a[i]);
    const checks: Array<[string, number[], number[]]> = [
      ['coaching', series((l) => trainingCoachBonus(u, l), 10), series((l) => l * 5, 5)],
      ['lesiones', series((l) => 1 - trainingInjuryFactor(u, l), 10), series((l) => l * 0.05, 5)],
      ['duración', series((l) => 1 - medicalDurationFactor(u, l), 10), series((l) => l * 0.09, 5)],
      ['demanda', series((l) => parkingFactor(u, l) - 1, 6), series((l) => l * 0.03, 3)],
      ['museo', series((l) => museumWeekly(u, l), 6), series((l) => l * museumWeekly(u, 1), 3)],
    ];
    for (const [name, got, old] of checks) {
      const d = inc(got);
      for (const x of d) expect(x, name).toBeGreaterThan(0);
      for (let i = 1; i < d.length; i++) expect(d[i], name).toBeLessThanOrEqual(d[i - 1] * (1 + 1e-9));
      for (let l = 0; l < old.length; l++) expect(got[l], `${name} N${l}`).toBeCloseTo(old[l], 9);
    }
    expect(trainingCoachBonus(u, 10)).toBeCloseTo(33, 9);
    expect(1 - trainingInjuryFactor(u, 10)).toBeGreaterThan(0.3);
    expect(1 - trainingInjuryFactor(u, 10)).toBeLessThan(0.34);
    expect(1 - medicalDurationFactor(u, 10)).toBeGreaterThan(0.5);
    expect(parkingFactor(u, 6) - 1).toBeCloseTo(0.14, 9);
    for (const l of [-1, 0, 99]) for (const v of [trainingCoachBonus(u, l), trainingInjuryFactor(u, l), medicalDurationFactor(u, l), parkingFactor(u, l), museumWeekly(u, l)]) expect(Number.isFinite(v)).toBe(true);
    u.fanbase = NaN;
    expect(Number.isFinite(museumWeekly(u, 6))).toBe(true);
    expect(medicalWeeks(u, 1, createRng(1), 10)).toBe(1);
  });

  it('niveles altos: inversión, obra y mantenimiento crecientes en todas las divisiones', () => {
    for (const tier of TIER_LIST)
      for (const k of FACILITY_KINDS) {
        for (let l = 1; l < FACILITIES[k].levels; l++) {
          expect(facilityLevelWeeks(k, l)).toBeGreaterThan(facilityLevelWeeks(k, l - 1));
          expect(facilityLevelOpex(tier, k, l)).toBeGreaterThanOrEqual(facilityLevelOpex(tier, k, l - 1));
        }
        for (let l = 0; l < (k === 'training' || k === 'medical' ? 5 : 3); l++) expect(facilityLevelOpex(tier, k, l)).toBe(facilityLevelOpex(tier, k));
        expect(facilityLevelOpex(tier, k, FACILITIES[k].levels - 1)).toBeGreaterThan(facilityLevelOpex(tier, k, 0));
      }
  });

  it('la evolución mejora con el coaching extra: más crecimiento de los que crecen, igual en los que decaen, sin pasar el potencial', () => {
    const mk = (age: number): Player => ({ age, ovr: 50, pot: 99, youth: false }) as Player;
    let gain = 0;
    let gainBonus = 0;
    for (let s = 1; s <= 200; s++) {
      const a = mk(21);
      const b = mk(21);
      developPlayer(createRng(s), a, 50, 0);
      developPlayer(createRng(s), b, 50 + 25, 0);
      gain += a.ovr - 50;
      gainBonus += b.ovr - 50;
      expect(b.ovr).toBeGreaterThanOrEqual(a.ovr);
    }
    const f = (c: number): number => DEVELOPMENT.coachBase + c / DEVELOPMENT.coachDiv;
    expect(gainBonus / gain).toBeGreaterThan(1.05);
    expect(gainBonus / gain).toBeLessThan(f(75) / f(50) + 0.03);
    const old = mk(35);
    const old2 = mk(35);
    developPlayer(createRng(1), old, 50, 0);
    developPlayer(createRng(1), old2, 75, 0);
    expect(old2.ovr).toBe(old.ovr);
    const capped = { age: 19, ovr: 50, pot: 51, youth: false } as Player;
    developPlayer(createRng(2), capped, 99 + 40, 0);
    expect(capped.ovr).toBeLessThanOrEqual(51);
  });

  it('área médica: −9 % de duración por nivel (con redondeo al azar que conserva la media), nunca menos de 1 semana', () => {
    const g = createCareer({ seed: 10, tier: 4 });
    const u = rich(g);
    setLevel(u, 'medical', 5);
    const cut = 1 - 5 * 0.09;
    for (const w of [1, 2, 3, 4, 8, 16]) {
      let sum = 0;
      const rng = createRng(100 + w);
      for (let i = 0; i < 4000; i++) {
        const x = medicalWeeks(u, w, rng);
        expect(x).toBeGreaterThanOrEqual(1);
        expect(x).toBeLessThanOrEqual(w);
        sum += x;
      }
      expect(sum / 4000).toBeCloseTo(Math.max(1, w * cut), 1);
    }
    expect(expectedInjuryWeeks(cut)).toBeLessThan(expectedInjuryWeeks(1) * 0.7);
  });

  it('museo: ingreso fijo semanal que escala con hinchada y reputación, se acredita en el libro mayor', () => {
    const g = createCareer({ seed: 11, tier: 4 });
    const u = rich(g);
    setLevel(u, 'museum', 2);
    const t = TIERS[4];
    u.fanbase = t.avgAttendance;
    u.reputation = 0.5;
    const expected = (0.04 * t.annualRevenue * repFactor(0.5)) / CALENDAR.weeks;
    expect(museumWeekly(u)).toBeCloseTo(expected, 6);
    u.fanbase = t.avgAttendance * 1.3;
    expect(museumWeekly(u)).toBeCloseTo(expected * 1.3, 6);
    u.reputation = 0.9;
    expect(museumWeekly(u)).toBeGreaterThan(expected * 1.3);
    const m0 = u.ledger.museum ?? 0;
    const before = museumWeekly(u);
    weeklyRecurring(u, 6);
    expect((u.ledger.museum ?? 0) - m0).toBeCloseTo(before, 6);
    // Nivel 3 rinde más que nivel 2 y sin museo no hay renglón.
    setLevel(u, 'museum', 3);
    expect(museumWeekly(u)).toBeGreaterThan(before);
    const clean = createCareer({ seed: 11, tier: 4 });
    weeklyRecurring(userClub(clean), 6);
    expect(userClub(clean).ledger.museum ?? 0).toBe(0);
  });

  it('estacionamiento: +3 % de demanda de local por nivel (liga) y más taquilla solo si sobra lugar', () => {
    const g = createCareer({ seed: 12, tier: 4 });
    const u = rich(g);
    u.stadium.capacity = 1e6;
    const d0 = leagueDemand(u);
    setLevel(u, 'parking', 3);
    expect(parkingFactor(u)).toBeCloseTo(1.09, 12);
    expect(leagueDemand(u) - (u.seasonTickets - u.seasonTickets)).toBeGreaterThan(d0);
    const a0 = leagueAttendance({ ...u, stadium: { ...u.stadium, parking: { level: 0, opex: 0 } } });
    const a3 = leagueAttendance(u);
    expect(a3.attendance).toBeGreaterThan(a0.attendance);
    expect(matchIncome(u, a3).gate).toBeGreaterThan(matchIncome(u, a0).gate);
    // Estadio lleno: la demanda extra no mete a nadie más.
    u.stadium.capacity = 10;
    expect(leagueAttendance(u).attendance).toBe(leagueAttendance({ ...u, stadium: { ...u.stadium, parking: { level: 0, opex: 0 } } }).attendance);
  });
});

describe('Instalaciones · calibración y recupero', () => {
  it('cotizaciones finitas y positivas en las 6 divisiones; nivel a nivel el costo crece', () => {
    for (const tier of TIER_LIST) {
      const g = createCareer({ seed: 20 + tier, tier });
      for (const q of getFacilityQuotes(g)) {
        for (const v of [q.cost, q.weeks, q.opexWeekly, q.extraSeason, q.netSeason, q.extraWeekly]) expect(Number.isFinite(v)).toBe(true);
        expect(q.cost).toBeGreaterThan(0);
        expect(q.opexWeekly).toBeGreaterThan(0);
        expect(q.effectNext.length).toBeGreaterThan(0);
      }
      for (const k of FACILITY_KINDS)
        for (let l = 1; l < FACILITIES[k].levels; l++) expect(facilityLevelCost(tier, k, l)).toBeGreaterThan(facilityLevelCost(tier, k, l - 1));
    }
  });

  it('recupero: N6 no se paga, N5 tarda varias temporadas, desde N4 también (≥ 3); las deportivas no rinden en caja', () => {
    for (const tier of TIER_LIST) {
      const g = createCareer({ seed: 30 + tier, tier });
      for (const q of getFacilityQuotes(g)) {
        if (q.sporting) {
          expect(q.paybackSeasons).toBeNull();
          expect(q.netSeason).toBeLessThan(0);
          continue;
        }
        if (tier === 6) expect(q.paybackSeasons).toBeNull();
        else {
          expect(q.paybackSeasons).not.toBeNull();
          expect(q.paybackSeasons as number).toBeGreaterThanOrEqual(tier === 5 ? 4 : 3);
        }
      }
    }
  });

  it('nunca un exploit: ni con la hinchada y la reputación al máximo, construir deja plata neta en una temporada', () => {
    for (const tier of TIER_LIST) {
      for (const kind of ['museum', 'parking'] as const) {
        const g = createCareer({ seed: 40 + tier, tier });
        const u = rich(g);
        // La mayor hinchada posible de la división (techo por reputación y comodidad) y un estadio que nunca se llena.
        u.fanbase = fanCeiling(tier, 1, 1);
        u.reputation = 1;
        u.stadium.capacity = 1e7;
        const q = getFacilityQuotes(g).find((x) => x.kind === kind);
        expect(q).toBeDefined();
        const firstSeasonNet = (q?.extraSeason ?? 0) - (q?.opexWeekly ?? 0) * CALENDAR.weeks - (q?.cost ?? 0);
        expect(firstSeasonNet).toBeLessThan(0);
        // …ni al subir todos los niveles juntos.
        let income = 0;
        let invest = 0;
        for (let l = 0; l < FACILITIES[kind].levels; l++) invest += facilityLevelCost(tier, kind, l);
        if (kind === 'museum') income = museumWeekly(u, FACILITIES.museum.levels) * CALENDAR.weeks;
        expect(income).toBeLessThan(invest);
      }
    }
  });

  it('sin exploit en los niveles altos: cada nivel del museo y los accesos cuesta más que lo que rinde en una temporada', () => {
    for (const tier of TIER_LIST) {
      for (const kind of ['museum', 'parking'] as const) {
        const g = createCareer({ seed: 80 + tier, tier });
        const u = rich(g);
        u.fanbase = fanCeiling(tier, 1, 1);
        u.reputation = 1;
        u.stadium.capacity = 1e7;
        for (let l = 0; l < FACILITIES[kind].levels; l++) {
          setLevel(u, kind, l);
          const q = facilityQuoteFor(g, u, kind);
          expect(q.extraSeason - q.opexWeekly * CALENDAR.weeks - q.cost, `${kind} N${l + 1} div ${tier}`).toBeLessThan(0);
          if (!q.sporting && q.paybackSeasons !== null) expect(q.paybackSeasons).toBeGreaterThan(1);
        }
      }
    }
  });

  it('jugando una temporada con todo construido a la vez, la caja no queda por encima de la de no construir', () => {
    const play = (seed: number, build: boolean): { cash: number; tier: Tier } => {
      const g = createCareer({ seed, tier: 4 });
      const u = rich(g);
      u.balance = 5e6;
      if (build) for (const k of FACILITY_KINDS) upgradeFacility(g, k);
      const s0 = g.season;
      let guard = 0;
      while (g.season === s0 && guard++ < 70) advanceWeek(g, { auto: true });
      return { cash: u.balance, tier: u.tier };
    };
    // Se comparan solo las semillas que terminan en la misma división: el centro de entrenamiento cambia los partidos y
    // un ascenso de más o de menos mueve la caja mucho más que las instalaciones.
    const diffs: number[] = [];
    for (let seed = 40; seed < 48; seed++) {
      const on = play(seed, true);
      const off = play(seed, false);
      if (on.tier === off.tier) diffs.push(on.cash - off.cash);
    }
    expect(diffs.length).toBeGreaterThanOrEqual(5);
    diffs.sort((a, b) => a - b);
    expect(diffs[Math.floor(diffs.length / 2)]!).toBeLessThan(0);
    expect(diffs.reduce((s, x) => s + x, 0) / diffs.length).toBeLessThan(0);
  }, 60_000);
});

describe('Instalaciones · g.rng intacto y partidas viejas', () => {
  it('cotizar y construir no consumen g.rng', () => {
    const g = createCareer({ seed: 60, tier: 4 });
    rich(g);
    const before = JSON.stringify(g.rng);
    getFacilityQuotes(g);
    for (const k of FACILITY_KINDS) upgradeFacility(g, k);
    expect(JSON.stringify(g.rng)).toBe(before);
  });

  it('con museo y estacionamiento construidos, 10 semanas de partidos dejan g.rng en el mismo estado que sin ellos', () => {
    const run = (build: boolean): string => {
      const g = createCareer({ seed: 61, tier: 4 });
      const u = rich(g);
      if (build) {
        setLevel(u, 'museum', 3);
        setLevel(u, 'parking', 3);
      }
      for (let i = 0; i < 10; i++) advanceWeek(g, { auto: true });
      return JSON.stringify(g.rng);
    };
    expect(run(true)).toBe(run(false));
  });

  it('migrateGame: sin campos queda igual; los inválidos se descartan y los válidos se conservan', () => {
    const g = createCareer({ seed: 62, tier: 4 });
    const once = JSON.stringify(g);
    expect(JSON.stringify(migrateGame(JSON.parse(once) as Game))).toBe(once);
    const raw = JSON.parse(once) as Game;
    const st = userClub(raw).stadium as unknown as Record<string, unknown>;
    st.training = { level: 3, opex: 500 };
    st.medical = { level: 99, opex: 10 };
    st.museum = { level: 1, opex: Number.NaN };
    st.parking = 'mucho';
    (st.works as unknown[]).push({ kind: 'museum', weeksLeft: 3, cost: 1, amount: 1 }); // sin opex: obra inválida
    (st.works as unknown[]).push({ kind: 'parking', weeksLeft: 3, cost: 1, amount: 1, opex: 40 });
    const m = userClub(migrateGame(JSON.parse(JSON.stringify(raw)) as Game)).stadium;
    expect(m.training).toEqual({ level: 3, opex: 500 });
    expect(m.medical).toBeUndefined();
    expect(m.museum).toBeUndefined();
    expect(m.parking).toBeUndefined();
    expect(m.works.filter((w) => w.kind === 'museum')).toHaveLength(0);
    expect(m.works.filter((w) => w.kind === 'parking')).toHaveLength(1);
  });

  it('migrateGame no cambia nada de lo que ya hacía con partidas con gastronomía y tienda', () => {
    const g = createCareer({ seed: 63, tier: 4 });
    userClub(g).stadium.catering = { level: 2, opex: 100 };
    const once = JSON.stringify(g);
    expect(JSON.stringify(migrateGame(JSON.parse(once) as Game))).toBe(once);
  });
});

describe('Instalaciones · extremos sin NaN', () => {
  it('hinchada, reputación y niveles absurdos nunca dan NaN ni infinito', () => {
    const g = createCareer({ seed: 70, tier: 5 });
    const u = rich(g);
    for (const fan of [0, -5, Number.NaN, 1e12]) {
      for (const rep of [0, -10, 1e6, Number.NaN]) {
        u.fanbase = fan;
        u.reputation = rep;
        for (const level of [-3, 0, 1, 3, 99]) expect(Number.isFinite(museumWeekly(u, level))).toBe(true);
      }
    }
    expect(parkingFactor(u, -4)).toBe(1);
    expect(Number.isFinite(trainingInjuryFactor(u, 99))).toBe(true);
  });

  it('sin plata o con todo al máximo, las cotizaciones se bloquean con motivo y no rompen la partida', () => {
    const g = createCareer({ seed: 71, tier: 6 });
    const u = userClub(g);
    u.balance = -1e9;
    for (const q of getFacilityQuotes(g)) {
      expect(q.available).toBe(false);
      expect(q.reason).toBeTruthy();
    }
    expect(upgradeFacility(g, 'training').ok).toBe(false);
    expect(u.balance).toBe(-1e9);
    u.balance = 1e12;
    for (const k of FACILITY_KINDS) setLevel(u, k, FACILITIES[k].levels);
    for (const q of getFacilityQuotes(g)) {
      expect(q.available).toBe(false);
      expect(q.reason).toBe('Está al máximo.');
      for (const v of [q.cost, q.netSeason, q.extraSeason]) expect(Number.isFinite(v)).toBe(true);
    }
    for (let i = 0; i < 6; i++) advanceWeek(g, { auto: true });
    expect(Number.isFinite(u.balance)).toBe(true);
    expect(upgradeFacility(g, 'nada' as FacilityKind).ok).toBe(false);
  });
});

describe('Instalaciones · evolución en el cierre', () => {
  it('el cierre usa el coaching con el centro de entrenamiento: con el mismo azar, los jugadores evolucionan igual o más', () => {
    // Mismo estado hasta la semana del cierre (después ya no hay partidos ni lesiones que separen las trayectorias).
    const base = createCareer({ seed: 9, tier: 4 });
    while (base.week < CALENDAR.playoffFinal && !base.gameOver) advanceWeek(base, { auto: true });
    const a = structuredClone(base);
    const b = structuredClone(base);
    userClub(b).stadium.training = { level: 5, opex: 0 };
    const s0 = base.season;
    for (const g of [a, b]) while (g.season === s0 && !g.gameOver) advanceWeek(g, { auto: true });
    const ovr = (g: typeof a) => new Map(userClub(g).squad.map((p) => [p.id, p.ovr]));
    const oa = ovr(a);
    const ob = ovr(b);
    let more = 0;
    for (const [id, v] of oa) {
      const w = ob.get(id);
      if (w === undefined) continue;
      expect(w, `jugador ${id}`).toBeGreaterThanOrEqual(v);
      if (w > v) more++;
    }
    expect(more).toBeGreaterThan(0);
  });
});

describe('Instalaciones · UI', () => {
  it('Instalaciones muestra las 4 filas con nivel, costo, mantenimiento, efecto y recupero antes de confirmar', () => {
    const g = createCareer({ seed: 80, tier: 4 });
    rich(g);
    const h = renderToStaticMarkup(createElement(FacilitiesScreen, { game: g, act: noop, say: noop, onBack: noop }));
    const t = text(h);
    for (const name of ['Centro de entrenamiento', 'Área médica', 'Museo y tour del estadio', 'Estacionamiento y accesos']) expect(t).toContain(name);
    expect(t).toContain('Elegí una opción');
    expect(t).toContain('Mant.');
    expect(t).toContain('recupero');
    expect(t).toContain('inversión deportiva');
    expect(t).toContain('Nivel 0/10');
    for (const q of getFacilityQuotes(g)) expect(t).toContain(`£${q.cost.toLocaleString('es-AR')}`);
  });

  it('Estadio y obras suma el salto Instalaciones; el estadio dibuja solo las instalaciones construidas', () => {
    const g = createCareer({ seed: 81, tier: 4 });
    const u = rich(g);
    const h0 = renderToStaticMarkup(createElement(WorksScreen, { game: g, act: noop, say: noop, onBack: noop }));
    expect(text(h0)).toContain('Instalaciones');
    expect(h0).not.toContain('data-facility');
    setLevel(u, 'training', 2);
    setLevel(u, 'museum', 1);
    const h = renderToStaticMarkup(createElement(WorksScreen, { game: g, act: noop, say: noop, onBack: noop }));
    expect(h).toContain('data-facility="training"');
    expect(h).toContain('data-facility="museum"');
    expect(h).not.toContain('data-facility="medical"');
    expect(facilityLevelsOf(u)).toEqual({ training: 2, medical: 0, museum: 1, parking: 0 });
    const v = renderToStaticMarkup(createElement(StadiumVisual, { level: 3, primary: '#336699', facilities: { parking: 3 } }));
    expect(v).toContain('data-level="3"');
  });
});
