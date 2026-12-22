/**
 * Fase 3 — Invariante 13 (capa de alma): catálogo de dilemas contextuales con ritmo 6–9 por temporada,
 * 3 semanas entre dos y sin repetir dentro de la temporada (Bloque 3), clásicos y matagigantes, ídolos (homenaje, premios, salidas),
 * robo de DT y migración de partidas viejas. La regresión completa (solvencia IA, r OVR–tabla e
 * Invariante 10) vive en balance.test.ts y corre con todo esto activo.
 */
import { describe, expect, it } from 'vitest';
import {
  CALENDAR,
  MANAGER_MARKET,
  DILEMMAS,
  PLAYERS,
  SOUL,
  TIERS,
  TIER_LIST,
  advanceWeek,
  afterClassic,
  checkGiantKilling,
  classicAttendance,
  classicKind,
  classicMultiplier,
  computeAwards,
  coolSportingRival,
  createCareer,
  ffpSeasonNet,
  fillerPool,
  getDecisionConsequences,
  getIdolExitWarning,
  harshOnStart,
  idolMerchFactor,
  idolMerit,
  idolMoraleDamping,
  leagueAttendance,
  managerCandidates,
  migrateGame,
  offerClassicBonus,
  organizeTribute,
  renewManager,
  resolveDecision,
  resolveManagerPick,
  resolvePoaching,
  setTransferListed,
  upcomingClassic,
  userClub,
  valueOf,
  type Decision,
  type Game,
  type Tier,
  dilemmaPace,
} from '../engine';
import { BOTS, botWeek, newBotCareer } from './bots';

const log = (s: string): void => console.log(s);
const snap = (g: Game): string => JSON.stringify(g);

/** Partida en la división pedida, en la semana pedida, sin decisiones pendientes. */
function careerAt(seed: number, tier: Tier, week = 10): Game {
  const g = createCareer({ seed, tier });
  while (g.week < week && !g.gameOver) botWeek(g, BOTS.competent);
  g.decisions = [];
  return g;
}

describe('Invariante 13 (a) — catálogo de dilemas', () => {
  it('catálogo contextual: ids únicos, títulos cortos, 4–5 opciones con £ exacto y 2–3 etiquetas, ánimo y categoría', () => {
    expect(DILEMMAS.length).toBeGreaterThanOrEqual(40);
    expect(new Set(DILEMMAS.map((d) => d.id)).size).toBe(DILEMMAS.length);
    for (const d of DILEMMAS) {
      expect(d.title.split(/\s+/).length, d.id).toBeLessThanOrEqual(7);
      expect(d.options.length).toBeGreaterThanOrEqual(4);
      expect(d.options.length).toBeLessThanOrEqual(5);
      expect(d.options.map((o) => o.id)).toEqual(['A', 'B', 'C', 'D', 'E'].slice(0, d.options.length));
      expect(d.options.some((o) => o.id === d.balanced)).toBe(true);
      expect(['exito', 'crisis', 'neutral']).toContain(d.mood);
      for (const o of d.options) expect(o.tags.length, `${d.id}/${o.id}`).toBeGreaterThanOrEqual(2);
      for (const o of d.options) expect(o.tags.length, `${d.id}/${o.id}`).toBeLessThanOrEqual(3);
    }
  });

  it('cada división tiene al menos 20 dilemas de relleno (alcanza para 9 por año sin repetir dentro de la temporada)', () => {
    for (const t of TIER_LIST) {
      const n = fillerPool(t).length;
      log(`(13a) ${TIERS[t].code}: ${n} dilemas de relleno`);
      expect(n).toBeGreaterThanOrEqual(20);
    }
  });
});

describe('Invariante 13 (b) — ritmo y enfriamiento en carrera', () => {
  it('según la división (N4–N1: 6–9, T1 6–8, tope 10, 3+ semanas; N6–N5: 9–11, tope 13, 2+ semanas), sin repetir un id en la temporada', () => {
    for (const seed of [1, 2, 3]) {
      const g = newBotCareer({ seed });
      while (!g.gameOver && g.history.length < 8) botWeek(g, BOTS.competent);
      const seasons = [...new Set(g.history.map((h) => h.season))];
      const counts: number[] = [];
      for (const s of seasons) {
        const log = g.soul.dilemmaLog.filter((l) => l.season === s);
        counts.push(log.length);
        const pace = dilemmaPace(g.history.find((h) => h.season === s)!.tier);
        expect(log.length, `seed ${seed} T${s}`).toBeGreaterThanOrEqual(s === 1 ? pace.firstSeasonPerSeason[0] : pace.perSeason[0]);
        expect(log.length, `seed ${seed} T${s}`).toBeLessThanOrEqual(pace.hardCap);
        for (let i = 1; i < log.length; i++) expect((log[i] as { week: number }).week - (log[i - 1] as { week: number }).week).toBeGreaterThanOrEqual(pace.gap);
        expect(new Set(log.map((l) => l.id)).size, `seed ${seed} T${s} repetido`).toBe(log.length);
      }
      const last: Record<string, number> = {};
      for (const l of g.soul.dilemmaLog) last[l.id] = l.season;
      for (const [id, s] of Object.entries(g.soul.dilemmaSeen)) expect(last[id]).toBe(s);
      log(`(13b) seed ${seed}: dilemas por temporada ${counts.join(', ')}`);
    }
  });

  it('temporada 1 protegida: ningún dilema antes de la semana 13 ni dilemas destructivos de caja o plantel', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7]) {
      const g = newBotCareer({ seed });
      while (!g.gameOver && g.history.length < 1) botWeek(g, BOTS.competent);
      expect(g.gameOver, `seed ${seed}: game over en la temporada 1`).toBeFalsy();
      for (const l of g.soul.dilemmaLog.filter((x) => x.season === 1)) {
        const def = DILEMMAS.find((d) => d.id === l.id)!;
        expect(l.week, `seed ${seed} ${l.id}`).toBeGreaterThanOrEqual(SOUL.dilemmas.firstSeasonWeek);
        if (!def.strict) expect(harshOnStart(def), `seed ${seed} ${l.id}`).toBe(false);
      }
    }
  });

  it('las consecuencias de un dilema muestran caja exacta y etiquetas', () => {
    const g = newBotCareer({ seed: 4 });
    let d: Decision | undefined;
    while (!d && g.week < 40) {
      botWeek(g, BOTS.competent);
      d = g.decisions.find((x) => x.kind === 'dilemma');
    }
    if (!d) throw new Error('sin dilema');
    expect(d.options.every((o) => o.consequence.includes('£') && o.consequence.includes(' · '))).toBe(true);
    const c = getDecisionConsequences(g, d.id);
    expect(c?.options.length).toBe(d.options.length);
    log(`(13b) ejemplo: ${d.title} — ${d.options.map((o) => `${o.label}: ${o.consequence}`).join(' | ')}`);
  });
});

describe('Invariante 13 (c) — clásicos y matagigantes', () => {
  it('clásico histórico: llena la cancha aun en crisis y duplica el peso del resultado', () => {
    const g = careerAt(2, 5);
    const u = userClub(g);
    expect(classicKind(g, u.id, u.rivalClubId as string)).toBe('historico');
    u.approval = 10;
    expect(classicAttendance(u).attendance).toBeGreaterThan(leagueAttendance(u).attendance);
    expect(classicMultiplier(g, u, u.rivalClubId as string, 2, 0)).toBe(SOUL.classic.deltaMultiplier);
    expect(classicMultiplier(g, u, u.rivalClubId as string, 1, 1)).toBe(1);
    const other = g.divisions[u.tier].find((id) => id !== u.id && id !== u.rivalClubId) as string;
    expect(classicMultiplier(g, u, other, 2, 0)).toBe(1);
  });

  it('premio de clásico: decisión de 1 toque antes del partido, se paga solo si se gana', () => {
    const g = careerAt(3, 4, 5);
    let found = false;
    for (let guard = 0; guard < 45 && !found && !g.closing; guard++) {
      const next = upcomingClassic(g, g.week);
      if (next) {
        g.decisions = [];
        const d = offerClassicBonus(g);
        expect(d?.kind).toBe('classicBonus');
        resolveDecision(g, (d as Decision).id, 'promise');
        const u = userClub(g);
        const before = u.ledger.bonuses ?? 0;
        afterClassic(g, next.rivalId, false, false, false);
        expect(u.ledger.bonuses ?? 0).toBe(before);
        expect(g.soul.classicBonus).toBeNull();
        found = true;
      } else advanceWeek(g, { auto: true });
    }
    expect(found).toBe(true);
  });

  it('rival deportivo: mismo doble impacto que el clásico histórico en aprobación, moral, copa y taquilla', () => {
    const g = careerAt(4, 4, 2);
    const u = userClub(g);
    const sporting = g.divisions[u.tier].find((id) => id !== u.id && id !== u.rivalClubId) as string;
    u.sportingRivalId = sporting;
    u.sportingRivalSince = g.season;
    expect(classicKind(g, u.id, sporting)).toBe('deportivo');
    // Aprobación: el delta por resultado se multiplica igual que en el histórico.
    expect(classicMultiplier(g, u, sporting, 2, 0)).toBe(SOUL.classic.deltaMultiplier);
    expect(classicMultiplier(g, u, sporting, 0, 2)).toBe(classicMultiplier(g, u, u.rivalClubId as string, 0, 2));
    // Moral del plantel y aprobación en copa: mismos deltas que el histórico.
    const swing = (rivalId: string, won: boolean): [number, number] => {
      for (const p of u.squad) p.morale = 60;
      u.approval = 50;
      afterClassic(g, rivalId, won, false, true);
      return [(u.squad[0] as { morale: number }).morale - 60, u.approval - 50];
    };
    const hWin = swing(u.rivalClubId as string, true);
    const sWin = swing(sporting, true);
    const sLoss = swing(sporting, false);
    expect(sWin).toEqual(hWin);
    expect(sWin[0]).toBe(SOUL.classic.morale * SOUL.classic.deltaMultiplier);
    expect(sWin[1]).toBe(SOUL.classic.cupApproval * SOUL.classic.deltaMultiplier);
    expect(sLoss).toEqual([-sWin[0], -sWin[1]]);
    // Taquilla: el empuje de demanda vale para los dos tipos (la función no distingue el tipo).
    u.approval = 10;
    expect(classicAttendance(u).attendance).toBeGreaterThan(leagueAttendance(u).attendance);
  });

  it('rivalidad deportiva: se enfría tras 3 temporadas en distintas divisiones', () => {
    const g = careerAt(5, 4, 2);
    const u = userClub(g);
    const far = Object.values(g.clubs).find((c) => c.tier !== u.tier && c.id !== u.rivalClubId) as { id: string };
    u.sportingRivalId = far.id;
    u.sportingRivalSince = g.season;
    for (let i = 0; i < SOUL.classic.sportingCooldown - 1; i++) coolSportingRival(g);
    expect(u.sportingRivalId).toBe(far.id);
    coolSportingRival(g);
    expect(u.sportingRivalId).toBeNull();
  });

  it('matagigantes: eliminar a un club 2+ divisiones arriba da +15 y queda en el historial', () => {
    const g = careerAt(6, 5, 2);
    const u = userClub(g);
    const giant = g.divisions[3][0] as string;
    const a0 = u.approval;
    u.approval = 50;
    expect(checkGiantKilling(g, u.id, giant, 'Segunda ronda', '2–1')).toBe(true);
    expect(u.approval).toBe(50 + SOUL.giantKilling.approval);
    expect(u.records.giantKillings.at(-1)?.opponentTier).toBe(3);
    const near = g.divisions[4][0] as string;
    expect(checkGiantKilling(g, u.id, near, 'Tercera ronda', '1–0')).toBe(false);
    void a0;
  });
});

describe('Invariante 13 (d) — ídolos, homenaje y premios', () => {
  it('mérito, merchandising (+10 % por ídolo, tope +25 %) y amortiguación de moral', () => {
    const g = careerAt(7, 4, 2);
    const u = userClub(g);
    const [a, b, c] = u.squad;
    if (!a || !b || !c) throw new Error('plantel');
    a.seasonsAtClub = 3;
    a.starterSeasons = 3;
    expect(idolMerit(u, a, 4)).toBe(true);
    a.starterSeasons = 1;
    expect(idolMerit(u, a, 4)).toBe(false);
    expect(idolMerchFactor(u)).toBe(1);
    expect(idolMoraleDamping(u)).toBe(1);
    a.isIdol = true;
    expect(idolMerchFactor(u)).toBeCloseTo(1.1);
    expect(idolMoraleDamping(u)).toBeCloseTo(1 - SOUL.idols.moraleDamping);
    b.isIdol = true;
    c.isIdol = true;
    expect(idolMerchFactor(u)).toBeCloseTo(1 + SOUL.idols.merchCap);
  });

  it('poner en venta a un ídolo que quiere quedarse cuesta 15–22 de aprobación y avisa antes', () => {
    const g = careerAt(8, 4, 6);
    const u = userClub(g);
    const p = u.squad.find((x) => !x.loanFrom) as (typeof u.squad)[number];
    p.isIdol = true;
    p.seasonsAtClub = 6;
    expect(getIdolExitWarning(g, p.id)).toContain('ídolo');
    u.approval = 60;
    setTransferListed(g, p.id, true);
    expect(60 - u.approval).toBeGreaterThanOrEqual(SOUL.idols.exitApproval[0]);
    expect(60 - u.approval).toBeLessThanOrEqual(SOUL.idols.exitApproval[1]);
    const q = u.squad.find((x) => !x.loanFrom && x.id !== p.id) as typeof p;
    q.isIdol = true;
    q.wantsOut = true;
    expect(getIdolExitWarning(g, q.id)).toBeNull();
    const a1 = u.approval;
    setTransferListed(g, q.id, true);
    expect(u.approval).toBe(a1);
  });

  it('partido homenaje: taquilla llena extra, +aprobación y el Leal queda como futuro DT', () => {
    const g = careerAt(9, 4, 2);
    const u = userClub(g);
    g.closing = {
      step: 'STEP_2_SQUAD',
      season: g.season,
      movements: {},
      verdict: null,
      expired: [],
      managerExpired: false,
      youth: [],
      awards: null,
      retiredIdols: [{ playerId: 999001, name: 'Tom Ashby', personality: 'Leal', age: 36, tribute: false }],
    };
    const gate = u.ledger.gate ?? 0;
    u.approval = 50;
    expect(organizeTribute(g, 999001).ok).toBe(true);
    expect((u.ledger.gate ?? 0) - gate).toBeGreaterThan(0);
    expect(u.approval).toBe(50 + SOUL.idols.tributeApproval);
    expect(organizeTribute(g, 999001).ok).toBe(false);
    expect(g.soul.formerIdolManagers.map((f) => f.name)).toContain('Tom Ashby');
    g.closing = null;
    const ex = managerCandidates(g, true).find((c) => c.kind === 'exIdolo');
    expect(ex?.manager.confidence).toBe(SOUL.idols.exManagerConfidence);
    expect(ex?.manager.exIdol).toBe(true);
  });

  it('premios de la división: Goleador y Mejor Jugador del club suben 15 % su valor', () => {
    const g = careerAt(10, 4, 2);
    const u = userClub(g);
    const star = u.squad.find((x) => !x.loanFrom) as (typeof u.squad)[number];
    for (const id of g.divisions[u.tier]) for (const p of g.clubs[id]?.squad ?? []) { p.goals = 0; p.leagueGoals = 0; }
    star.goals = 40;
    star.leagueGoals = 40; // los premios cuentan solo la liga (Fase 4.2)
    star.apps = 38;
    star.leagueApps = 38;
    const v0 = valueOf(star, u);
    const aw = computeAwards(g, u.tier);
    expect(aw.topScorer?.playerId).toBe(star.id);
    expect(star.awards?.some((a) => a.kind === 'Goleador de la División')).toBe(true);
    expect(valueOf(star, u)).toBeCloseTo(v0 * SOUL.awards.valueBoost, 0);
    expect(aw.fans?.clubId).toBe(u.id);
  });
});

describe('Invariante 13 (e) — robo de DT', () => {
  const poach = (g: Game): Extract<Decision, { kind: 'poaching' }> =>
    ({
      id: 9999,
      kind: 'poaching',
      suitorId: g.divisions[3][0] as string,
      clause: 100_000,
      shield: 20_000,
      title: '',
      body: '',
      options: [],
      defaultOption: 'shield',
      expires: g.week + 2,
    }) as Extract<Decision, { kind: 'poaching' }>;

  it('negar el permiso: confianza −25 y no renueva hasta recomponer la relación', () => {
    const g = careerAt(11, 4, 15);
    const u = userClub(g);
    u.manager.confidence = 60;
    resolvePoaching(g, poach(g), 'block');
    expect(u.manager.confidence).toBe(60 + SOUL.poaching.blockConfidence);
    expect(g.soul.managerRenewBlocked).toBe(true);
    g.closing = { step: 'STEP_2_SQUAD', season: g.season, movements: {}, verdict: null, expired: [], managerExpired: true, youth: [], awards: null, retiredIdols: [] };
    expect(renewManager(g).ok).toBe(false);
  });

  it('blindar: paga el aumento en Gestión del DT (cuenta para el FFP, no en infra) y vetar en la ventana prometida duele el doble', () => {
    const g = careerAt(12, 4, 15);
    const u = userClub(g);
    const infra = u.ledger.infra ?? 0;
    const out = u.ledger.managerOut ?? 0;
    const ffp = ffpSeasonNet(u);
    resolvePoaching(g, poach(g), 'shield');
    expect((u.ledger.managerOut ?? 0) - out).toBe(20_000);
    expect(u.ledger.infra ?? 0).toBe(infra);
    expect(ffpSeasonNet(u) - ffp).toBeCloseTo(-20_000, 2);
    expect(g.soul.shieldPromise?.from).toBe(CALENDAR.windows[1][0]);
  });

  it('cobrar la cláusula: entra la plata, asume un interino y se elige reemplazo (con el ex-ídolo si lo hay)', () => {
    const g = careerAt(13, 4, 15);
    const u = userClub(g);
    g.soul.formerIdolManagers.push({ playerId: 1, name: 'Ben Hollis', age: 38, personality: 'Profesional', season: g.season - 2 });
    const old = u.manager.name;
    const tin = u.ledger.transfersIn ?? 0;
    const min = u.ledger.managerIn ?? 0;
    const ffp = ffpSeasonNet(u);
    resolvePoaching(g, poach(g), 'release');
    // La cláusula va a su propio renglón: cuenta en el resultado FFP pero no infla el margen de traspasos.
    expect((u.ledger.managerIn ?? 0) - min).toBe(100_000);
    expect(u.ledger.transfersIn ?? 0).toBe(tin);
    expect(ffpSeasonNet(u) - ffp).toBeCloseTo(100_000, 2);
    expect(u.manager.name).not.toBe(old);
    expect(u.manager.interim).toBe(true);
    // Mercado de DTs: 3–4 candidatos visibles (el ex-ídolo ocupa uno) más el interino para confirmar.
    const pick = g.decisions.find((d) => d.kind === 'managerPick') as Extract<Decision, { kind: 'managerPick' }>;
    const kinds = pick.candidates.map((c) => c.kind);
    expect([...new Set(kinds)].sort()).toEqual(['exIdolo', 'interino', 'mercado']);
    expect(kinds.filter((k) => k === 'interino')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'exIdolo')).toHaveLength(1);
    expect(kinds.filter((k) => k !== 'interino').length).toBeGreaterThanOrEqual(3);
    expect(kinds.filter((k) => k !== 'interino').length).toBeLessThanOrEqual(MANAGER_MARKET.totalCandidates);
    u.approval = 50;
    resolveManagerPick(g, pick, pick.candidates.find((c) => c.kind === 'exIdolo')?.id as string);
    expect(u.manager.name).toBe('Ben Hollis');
    expect(u.manager.interim).toBeUndefined();
    expect(u.approval).toBe(50 + SOUL.idols.exManagerApproval);
  });
});

describe('Invariante 13 (f) — migración de partidas viejas', () => {
  it('una partida sin capa de alma se carga, se completa y sigue jugando; migrar dos veces no cambia nada', () => {
    const g = newBotCareer({ seed: 14 });
    for (let i = 0; i < 12; i++) botWeek(g, BOTS.competent);
    const raw = JSON.parse(snap(g)) as Record<string, unknown> & { clubs: Record<string, Record<string, unknown>> };
    delete raw.soul;
    for (const c of Object.values(raw.clubs)) {
      delete c.sportingRivalId;
      delete c.sportingRivalSince;
      delete c.sportingRivalApart;
      delete (c.records as Record<string, unknown>).giantKillings;
    }
    const m = migrateGame(raw as unknown as Game);
    expect(m.soul.dilemmaLog).toEqual([]);
    expect(userClub(m).records.giantKillings).toEqual([]);
    expect(userClub(m).sportingRivalId).toBeNull();
    const once = snap(m);
    expect(snap(migrateGame(JSON.parse(once) as Game))).toBe(once);
    for (let i = 0; i < 10 && !m.gameOver; i++) botWeek(m, BOTS.competent);
    expect(m.week).toBeGreaterThan(12);
    expect(userClub(m).squad.length).toBeGreaterThanOrEqual(PLAYERS.minSquad);
  });
});
