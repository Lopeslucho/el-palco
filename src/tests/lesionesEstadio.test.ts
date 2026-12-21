/**
 * Bloque 2: lesiones simétricas (frecuencia, edad, césped, arquero de emergencia), césped, gastronomía y tienda
 * (OpEx, pérdida en N6, recupero en N4) y carga de partidas guardadas previas.
 */
import { describe, expect, it } from 'vitest';
import {
  INJURIES,
  PITCH,
  TIERS,
  advanceWeek,
  aftermath,
  bestXI,
  closeVenue,
  createCareer,
  forcedReseedCost,
  infraWeekly,
  injuryChance,
  matchIncome,
  leagueAttendance,
  migrateGame,
  pitchCareWeekly,
  pitchHomeFactor,
  pitchOf,
  reseedPitch,
  reseedQuote,
  setPitchCare,
  simulateMatch,
  startWorks,
  userClub,
  venueProjection,
  type Club,
  type Game,
  type Player,
} from '../engine';

const log = (s: string): void => console.log(s);

/** Juega una temporada entera (cierre automático) y cuenta lesiones nuevas por club y su duración. */
function seasonInjuries(seed: number): { perClub: Map<string, number>; weeks: number[]; userId: string } {
  const g = createCareer({ seed, tier: 6 });
  const perClub = new Map<string, number>();
  const weeks: number[] = [];
  const s0 = g.season;
  let guard = 0;
  while (g.season === s0 && !g.gameOver && guard++ < 80) {
    const prev = new Map<number, number>();
    for (const c of Object.values(g.clubs)) for (const p of c.squad) prev.set(p.id, p.injury);
    advanceWeek(g, { auto: true });
    if (g.season !== s0) break;
    for (const c of Object.values(g.clubs))
      for (const p of c.squad) {
        const p0 = prev.get(p.id);
        if (p0 === undefined || p.injury <= Math.max(p0 - 1, 0)) continue;
        perClub.set(c.id, (perClub.get(c.id) ?? 0) + 1);
        weeks.push(p.injury);
      }
  }
  for (const c of Object.values(g.clubs)) if (!perClub.has(c.id)) perClub.set(c.id, 0);
  return { perClub, weeks, userId: g.userId };
}

function player(club: Club, age: number): Player {
  const p = structuredClone(club.squad.find((x) => x.pos !== 'POR') as Player);
  p.age = age;
  return p;
}

describe('Bloque 2 — lesiones', () => {
  it('frecuencia: 4 a 7 lesiones por plantel y temporada, mayoría leves, para la IA y el usuario', () => {
    const counts: number[] = [];
    const weeks: number[] = [];
    let user = 0;
    for (const seed of [11, 12, 13]) {
      const r = seasonInjuries(seed);
      counts.push(...r.perClub.values());
      weeks.push(...r.weeks);
      user += r.perClub.get(r.userId) ?? 0;
    }
    const mean = counts.reduce((s, x) => s + x, 0) / counts.length;
    const mild = weeks.filter((w) => w <= 3).length / weeks.length;
    const medium = weeks.filter((w) => w >= 4 && w <= 6).length / weeks.length;
    const severe = weeks.filter((w) => w >= 8).length / weeks.length;
    log(`(lesiones) media ${mean.toFixed(2)} por plantel · leves ${(mild * 100).toFixed(0)} % · medias ${(medium * 100).toFixed(0)} % · graves ${(severe * 100).toFixed(1)} % · usuario ${user} en 3 temporadas`);
    expect(mean).toBeGreaterThanOrEqual(4);
    expect(mean).toBeLessThanOrEqual(7);
    expect(mild).toBeGreaterThan(0.6);
    expect(medium).toBeGreaterThan(0.1);
    expect(severe).toBeGreaterThan(0.01);
    expect(severe).toBeLessThan(0.12);
    expect(user).toBeGreaterThan(0);
  });

  it('edad 31+, césped gastado y mal entrenamiento suben el riesgo; cancha neutral no cuenta el césped', () => {
    const g = createCareer({ seed: 21, tier: 4 });
    const c = userClub(g);
    const young = player(c, 25);
    const old = player(c, 32);
    expect(injuryChance(c, old, c)).toBeGreaterThan(injuryChance(c, young, c) * 1.3);
    const good = structuredClone(c);
    good.stadium.pitch = 0.95;
    const bad = structuredClone(c);
    bad.stadium.pitch = 0.2;
    expect(injuryChance(c, young, bad)).toBeGreaterThan(injuryChance(c, young, good) * 1.4);
    expect(injuryChance(c, young, null)).toBeCloseTo(injuryChance(c, young, { ...c, stadium: { ...c.stadium, pitch: INJURIES.pitchRef } }), 12);
    const coached = structuredClone(c);
    coached.manager.C = 95;
    const poor = structuredClone(c);
    poor.manager.C = 15;
    expect(injuryChance(poor, young, null)).toBeGreaterThan(injuryChance(coached, young, null));
  });

  it('el césped descuidado da más lesiones de local que el intensivo en una temporada', () => {
    const run = (care: 'reducido' | 'intensivo'): number => {
      let total = 0;
      for (const seed of [31, 32]) {
        const g = createCareer({ seed, tier: 4 });
        for (const c of Object.values(g.clubs)) c.stadium.pitchCare = care;
        const s0 = g.season;
        while (g.season === s0 && !g.gameOver) {
          const before = new Map<number, number>();
          for (const c of Object.values(g.clubs)) for (const p of c.squad) before.set(p.id, p.injury);
          advanceWeek(g, { auto: true });
          if (g.season !== s0) break;
          for (const c of Object.values(g.clubs)) for (const p of c.squad) if (p.injury > Math.max((before.get(p.id) ?? 0) - 1, 0)) total++;
        }
      }
      return total;
    };
    const careless = run('reducido');
    const careful = run('intensivo');
    log(`(césped) lesiones con cuidado reducido ${careless} vs intensivo ${careful}`);
    expect(careless).toBeGreaterThan(careful);
  });

  it('las lesiones usan su propio azar: no mueven g.rng', () => {
    const g = createCareer({ seed: 41, tier: 5 });
    const c = userClub(g);
    const xi = bestXI(c);
    const s = g.rng.s;
    // Sin goles no hay sorteo de goleadores: lo único que podría tocar g.rng serían las lesiones.
    for (let i = 0; i < 30; i++) aftermath(g, c, xi, 0, 0, 'Liga', c);
    expect(g.rng.s).toBe(s);
  });

  it('arquero único lesionado: entra un juvenil de emergencia y el partido y la temporada siguen', () => {
    const g = createCareer({ seed: 51, tier: 6 });
    const u = userClub(g);
    for (const p of u.squad) if (p.pos === 'POR') p.injury = 60;
    const xi = bestXI(u);
    const gk = xi.find((x) => x.pos === 'POR');
    expect(gk?.player?.id).toBe(-1);
    expect(gk?.eff).toBe(TIERS[6].ovrMin - INJURIES.emergencyKeeperGap);
    expect(u.squad.some((p) => p.id === -1)).toBe(false);
    const rival = Object.values(g.clubs).find((c) => c.tier === 6 && !c.isUser) as Club;
    const r = simulateMatch(g, u, rival, { comp: 'Liga', round: 'Prueba', neutral: false, knockout: false });
    expect(Number.isInteger(r.result.hg)).toBe(true);
    const s0 = g.season;
    let weeks = 0;
    while (g.season === s0 && !g.gameOver && weeks++ < 80) {
      for (const p of userClub(g).squad) if (p.pos === 'POR') p.injury = Math.max(p.injury, 2);
      advanceWeek(g, { auto: true });
    }
    expect(weeks).toBeLessThan(80);
    expect(g.season !== s0 || g.gameOver !== null).toBe(true);
  });
});

describe('Bloque 2 — estadio: césped, gastronomía y tienda', () => {
  it('nivel base = economía actual: sin obras, consumo, camisetas e infraestructura no cambian', () => {
    const g = createCareer({ seed: 61, tier: 4 });
    const u = userClub(g);
    const att = leagueAttendance(u);
    const plain = structuredClone(u) as Club;
    delete plain.stadium.catering;
    delete plain.stadium.shop;
    delete plain.stadium.pitchCare;
    expect(matchIncome(u, att).hospitality).toBe(matchIncome(plain, att).hospitality);
    expect(infraWeekly(u)).toBe(infraWeekly(plain));
    expect(pitchCareWeekly(u)).toBe(0);
  });

  it('cuidado del césped: costo exacto por semana; la resiembra cobra y levanta el campo', () => {
    const g = createCareer({ seed: 62, tier: 4 });
    const u = userClub(g);
    const base = infraWeekly(u);
    expect(setPitchCare(g, 'intensivo').ok).toBe(true);
    expect(infraWeekly(u) - base).toBeCloseTo(TIERS[4].weeklyInfraStaff * PITCH.care.intensivo.cost, 6);
    expect(setPitchCare(g, 'reducido').ok).toBe(true);
    expect(infraWeekly(u) - base).toBeCloseTo(TIERS[4].weeklyInfraStaff * PITCH.care.reducido.cost, 6);
    u.stadium.pitch = 0.3;
    const q = reseedQuote(u);
    const cash = u.balance;
    expect(reseedPitch(g).ok).toBe(true);
    expect(u.balance).toBeCloseTo(cash - q.cost, 6);
    expect(pitchOf(u)).toBeCloseTo(0.3 + PITCH.reseed.gain, 9);
  });

  it('césped en el piso: la liga obliga a resembrar a 1,5× y suma los mismos puntos; aviso único bajo el 20 %', () => {
    const g = createCareer({ seed: 63, tier: 4 });
    const u = userClub(g);
    u.stadium.pitch = PITCH.min;
    const fines = u.ledger.fines ?? 0; // la resiembra obligatoria es una multa de la liga (Fase 4.1)
    advanceWeek(g, { auto: true });
    const v = userClub(g);
    const forced = forcedReseedCost(v);
    expect(forced).toBeCloseTo(reseedQuote(v).cost * PITCH.forcedReseedMult, 0);
    expect((v.ledger.fines ?? 0) - fines).toBeCloseTo(forced, 6);
    expect(pitchOf(v)).toBeCloseTo(PITCH.min + PITCH.reseed.gain + PITCH.care.estandar.recovery, 9);
    expect(g.news.some((n) => n.text.includes('obligó a resembrar'))).toBe(true);

    v.stadium.pitch = PITCH.warnBelow - 0.05;
    advanceWeek(g, { auto: true });
    advanceWeek(g, { auto: true });
    expect(g.news.filter((n) => n.text.includes(`bajó del ${Math.round(PITCH.warnBelow * 100)} %`)).length).toBe(1);
  });

  it('localía: completa desde el 35 % y la mitad con el césped en el piso', () => {
    const u = userClub(createCareer({ seed: 64, tier: 4 }));
    expect(pitchHomeFactor(u, 0.6)).toBe(1);
    expect(pitchHomeFactor(u, PITCH.homeFull)).toBeCloseTo(1, 9);
    expect(pitchHomeFactor(u, PITCH.min)).toBeCloseTo(PITCH.homeMinFactor, 9);
    expect(pitchHomeFactor(u, (PITCH.min + PITCH.homeFull) / 2)).toBeCloseTo((1 + PITCH.homeMinFactor) / 2, 9);
  });

  it('cuidado reducido no es plata gratis y el intensivo no es un botón muerto, en todas las divisiones', () => {
    const weeks = 52;
    const recGap = (PITCH.care.estandar.recovery - PITCH.care.reducido.recovery) * weeks;
    const intGap = (PITCH.care.intensivo.recovery - PITCH.care.estandar.recovery) * weeks;
    for (const tier of [6, 5, 4, 3, 2, 1] as const) {
      const t = TIERS[tier];
      const perPoint = (t.annualRevenue * PITCH.reseed.cost) / PITCH.reseed.gain; // £ por punto de césped con resiembra voluntaria
      const saving = -t.weeklyInfraStaff * PITCH.care.reducido.cost * weeks;
      const extra = t.weeklyInfraStaff * PITCH.care.intensivo.cost * weeks;
      log(`(césped N${tier}) reducido ahorra £${Math.round(saving)}/año y recomprar lo perdido cuesta £${Math.round(recGap * perPoint)}; intensivo cuesta £${Math.round(extra)} vs £${Math.round(intGap * perPoint)} en resiembras`);
      // b) y c): reponer con resiembras voluntarias lo que el reducido deja de recuperar cuesta más que lo que ahorra.
      expect(saving).toBeLessThan(recGap * perPoint * 0.95);
      // a): dejar que la liga obligue sale todavía más caro.
      expect(saving).toBeLessThan(recGap * perPoint * PITCH.forcedReseedMult * 0.95);
      // Intensivo: más barato que comprar la misma recuperación con resiembras.
      expect(extra).toBeLessThan(intGap * perPoint);
    }
  });

  it('la IA en estándar sigue sana 19 temporadas en todas las divisiones: nunca debajo del 35 % ni arriba del techo', () => {
    // El usuario va en automático y no es lo que se mide (solo los clubes IA): caja enorme para que no termine la partida en administración.
    const g = createCareer({ seed: 501, tier: 1, balance: 5_000_000_000 });
    const cap = PITCH.care.estandar.cap;
    const range = new Map<number, [number, number]>();
    let seasons = 0;
    let forced = 0;
    while (seasons < 19 && !g.gameOver) {
      const s0 = g.season;
      while (g.season === s0 && !g.gameOver) {
        const works = new Map(Object.values(g.clubs).map((c) => [c.id, c.ledger.fines ?? 0]));
        advanceWeek(g, { auto: true });
        for (const c of Object.values(g.clubs)) {
          if (c.isUser) continue;
          const p = pitchOf(c);
          const [lo, hi] = range.get(c.tier) ?? [1, 0];
          range.set(c.tier, [Math.min(lo, p), Math.max(hi, p)]);
          if (g.season === s0 && (c.ledger.fines ?? 0) > (works.get(c.id) ?? 0)) forced++;
        }
      }
      seasons++;
    }
    log(`(césped IA, ${seasons} temporadas) ${[...range].sort((a, b) => a[0] - b[0]).map(([t, [lo, hi]]) => `N${t} ${lo.toFixed(2)}–${hi.toFixed(2)}`).join(' · ')}`);
    expect(seasons).toBe(19);
    expect(forced).toBe(0);
    for (const [lo, hi] of range.values()) {
      expect(lo).toBeGreaterThan(PITCH.homeFull);
      expect(hi).toBeLessThanOrEqual(cap + 1e-9);
    }
  });

  it('estándar no recupera arriba de su techo ni recorta un campo resembrado; intensivo sí sube', () => {
    const g = createCareer({ seed: 66, tier: 4 });
    const u = userClub(g);
    u.stadium.pitch = 0.85;
    advanceWeek(g, { auto: true });
    expect(pitchOf(userClub(g))).toBeCloseTo(0.85, 9);
    expect(setPitchCare(g, 'intensivo').ok).toBe(true);
    advanceWeek(g, { auto: true });
    expect(pitchOf(userClub(g))).toBeCloseTo(0.85 + PITCH.care.intensivo.recovery, 9);
  });

  it('gastronomía en N6 con poca gente: el neto por temporada da pérdida', () => {
    const g = createCareer({ seed: 63, tier: 6 });
    const v = venueProjection(userClub(g), 'catering');
    log(`(N6 gastronomía) inversión £${v.cost} · OpEx £${v.opexWeekly.toFixed(0)}/sem · extra £${v.extraSeason.toFixed(0)} · neto £${v.netSeason.toFixed(0)}`);
    expect(v.netSeason).toBeLessThan(0);
    expect(v.paybackSeasons).toBeNull();
  });

  it('tienda: recupero de 2,5 a 4 temporadas desde N4; en N6 no se paga', () => {
    for (const seed of [64, 65]) {
      const g4 = createCareer({ seed, tier: 4 });
      const v4 = venueProjection(userClub(g4), 'shop');
      const g6 = createCareer({ seed, tier: 6 });
      const v6 = venueProjection(userClub(g6), 'shop');
      log(`(tienda) N4 recupero ${v4.paybackSeasons?.toFixed(2)} temporadas · N6 neto £${v6.netSeason.toFixed(0)}`);
      expect(v4.paybackSeasons).not.toBeNull();
      expect(v4.paybackSeasons as number).toBeGreaterThanOrEqual(2.5);
      expect(v4.paybackSeasons as number).toBeLessThanOrEqual(4);
      expect(v6.netSeason).toBeLessThanOrEqual(0);
    }
  });

  it('construir sube el nivel al terminar la obra, suma el OpEx semanal y cerrar lo saca sin reintegro', () => {
    const g = createCareer({ seed: 66, tier: 4, balance: 5_000_000 });
    const u = userClub(g);
    const v = venueProjection(u, 'shop');
    const cash = u.balance;
    expect(startWorks(g, 'shop').ok).toBe(true);
    expect(u.balance).toBeCloseTo(cash - v.cost, 6);
    let guard = 0;
    while (u.stadium.works.some((w) => w.kind === 'shop') && guard++ < 20) advanceWeek(g, { auto: true });
    const me = userClub(g);
    expect(me.stadium.shop?.level).toBe(1);
    expect(me.stadium.shop?.opex).toBeCloseTo(v.opexWeekly, 9);
    const infra = infraWeekly(me);
    expect(closeVenue(g, 'shop').ok).toBe(true);
    expect(infraWeekly(userClub(g))).toBeCloseTo(infra - v.opexWeekly, 6);
  });

  it('una partida guardada antes del Bloque 2 carga limpia y sigue jugando', () => {
    const g = createCareer({ seed: 67, tier: 5 });
    for (let i = 0; i < 3; i++) advanceWeek(g, { auto: true });
    const raw = JSON.parse(JSON.stringify(g)) as Game;
    for (const c of Object.values(raw.clubs)) {
      delete c.stadium.pitch;
      delete c.stadium.pitchCare;
      delete c.stadium.catering;
      delete c.stadium.shop;
    }
    // Y un guardado dañado a mano: valores inválidos se descartan.
    const u = raw.clubs[raw.userId] as Club;
    (u.stadium as unknown as Record<string, unknown>).shop = { level: 9, opex: -1 };
    (u.stadium as unknown as Record<string, unknown>).pitch = 'x';
    const m = migrateGame(raw);
    const mu = userClub(m);
    expect(mu.stadium.shop).toBeUndefined();
    expect(pitchOf(mu)).toBe(PITCH.start);
    for (let i = 0; i < 6; i++) advanceWeek(m, { auto: true });
    expect(m.gameOver).toBeNull();
    expect(Number.isFinite(userClub(m).balance)).toBe(true);
  });
});
