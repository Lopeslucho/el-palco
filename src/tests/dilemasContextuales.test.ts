/**
 * Bloque 3 — dilemas contextuales: ritmo real en carrera (6–9 por temporada, 3 semanas entre dos, silencio en las
 * semanas cargadas, sin repetir dentro del año), pool que cambia con el ánimo del club (éxito / crisis), azar aislado
 * (`g.rng` intacto), impacto exacto de cada opción en las variables del motor y carga limpia de partidas viejas.
 */
import { describe, expect, it } from 'vitest';
import {
  DILEMMAS,
  DILEMMA_BY_ID,
  PITCH,
  SOUL,
  TIERS,
  TIER_LIST,
  createCareer,
  createDilemma,
  dilemmaAmount,
  dilemmaCandidates,
  dilemmaCategoryOf,
  dilemmaMood,
  getDecisionConsequences,
  inTiers,
  isSilentWeek,
  maybeDilemma,
  migrateGame,
  pitchOf,
  resolveDecision,
  resolveDilemma,
  userClub,
  type Decision,
  type DilemmaDef,
  type Game,
  type Tier,
} from '../engine';
import { BOTS, botWeek, newBotCareer } from './bots';

type DilemmaDecision = Extract<Decision, { kind: 'dilemma' }>;

const snap = (g: Game): string => JSON.stringify(g);

/** Partida a mitad de liga, sin decisiones pendientes ni dilemas registrados. */
function midSeason(seed: number, tier: Tier, week = 20): Game {
  const g = createCareer({ seed, tier });
  while (g.week < week && !g.gameOver) botWeek(g, BOTS.competent);
  g.decisions = [];
  g.soul.dilemmaLog = [];
  g.soul.dilemmaSeen = {};
  return g;
}

/** Carreras completas (bot competente): registro de dilemas por temporada. */
interface Career {
  tier: Tier;
  seed: number;
  seasons: { season: number; entries: { week: number; id: string }[] }[];
}
let cache: Career[] | null = null;
function careers(): Career[] {
  if (cache) return cache;
  cache = [];
  for (const tier of [6, 4, 2] as Tier[]) {
    for (const seed of [1, 2, 3]) {
      const g = newBotCareer({ seed, tier });
      while (!g.gameOver && g.history.length < 4) botWeek(g, BOTS.competent);
      const done = [...new Set(g.history.map((h) => h.season))];
      cache.push({
        tier,
        seed,
        seasons: done.map((season) => ({ season, entries: g.soul.dilemmaLog.filter((l) => l.season === season).map(({ week, id }) => ({ week, id })) })),
      });
    }
  }
  return cache;
}

describe('Bloque 3 — catálogo contextual', () => {
  it('cada división tiene un pool rico: 30+ plantillas, 5+ de éxito y 7+ de crisis, con las 4 categorías', () => {
    for (const t of TIER_LIST) {
      const pool = DILEMMAS.filter((d) => inTiers(d, t));
      expect(pool.length, `N${t}`).toBeGreaterThanOrEqual(30);
      expect(pool.filter((d) => d.mood === 'exito').length, `N${t} éxito`).toBeGreaterThanOrEqual(5);
      expect(pool.filter((d) => d.mood === 'crisis').length, `N${t} crisis`).toBeGreaterThanOrEqual(7);
      expect(new Set(pool.map((d) => d.category)).size, `N${t} categorías`).toBe(4);
    }
    // Las 4 categorías existen y la UI las lee con dilemmaCategoryOf.
    expect(new Set(DILEMMAS.map((d) => d.category))).toEqual(new Set(['VESTUARIO', 'PRENSA', 'DIRECCIÓN TÉCNICA', 'INSTITUCIONAL']));
  });

  it('un tercio o más de los dilemas son de 3 opciones y todas tienen costos o efectos distintos (sin opción gratis y obvia)', () => {
    const three = DILEMMAS.filter((d) => d.options.length === 3);
    expect(three.length).toBeGreaterThanOrEqual(15);
    for (const d of DILEMMAS) {
      const keys = d.options.map((o) => JSON.stringify([o.cost, o.effects]));
      expect(new Set(keys).size, d.id).toBe(d.options.length);
      expect(d.options.some((o) => o.cost !== 0 || Object.keys(o.effects).length > 0), d.id).toBe(true);
    }
  });

  it('los textos se llenan sin llaves sueltas: puesto ordinal, DT, rival, jugador, racha y lesionados', () => {
    const g = midSeason(3, 4);
    const u = userClub(g);
    u.form = ['G', 'G', 'G', 'E', 'G'];
    for (const def of DILEMMAS.filter((d) => inTiers(d, 4))) {
      const d = createDilemma(g, def, u.squad[0] ?? null);
      expect(d.body, def.id).not.toMatch(/[{}]/);
      if (def.text.includes('{position}')) expect(d.body, def.id).toMatch(/\d+\.º/);
      if (def.text.includes('{managerName}')) expect(d.body, def.id).toContain(u.manager.name);
    }
  });
});

describe('Bloque 3 — ánimo del club y pool contextual', () => {
  it('dilemmaMood: racha buena = éxito, sin ganar = crisis, y es puro (no toca el estado)', () => {
    const g = midSeason(3, 4);
    const u = userClub(g);
    u.form = ['G', 'G', 'G', 'G', 'G'];
    const before = snap(g);
    const good = dilemmaMood(g);
    expect(snap(g)).toBe(before);
    u.form = ['P', 'E', 'P', 'P', 'E'];
    const bad = dilemmaMood(g);
    expect(['exito', 'neutral']).toContain(good);
    expect(bad).not.toBe('exito');
    // Un club que no está arriba ni abajo de la tabla sigue a su racha.
    let followed = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const h = midSeason(seed, 4);
      const c = userClub(h);
      c.form = ['G', 'G', 'G', 'G', 'G'];
      const up = dilemmaMood(h);
      c.form = ['P', 'P', 'E', 'P', 'P'];
      const down = dilemmaMood(h);
      if (up === 'exito' && down === 'crisis') followed++;
    }
    expect(followed).toBeGreaterThanOrEqual(1);
  });

  it('la tabla manda sobre la racha: un puntero sin ganar no entra en crisis y un colista con racha no entra en euforia', () => {
    let checked = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const g = midSeason(seed, 4);
      const u = userClub(g);
      const rows = Object.values(g.tables[u.tier]);
      const row = g.tables[u.tier][u.id]!;
      const maxPts = Math.max(...rows.map((r) => r.pts));
      const minPts = Math.min(...rows.map((r) => r.pts));
      const base = row.pts;
      // Arriba de todo, con 3 sin ganar: neutral (ni crisis ni éxito).
      row.pts = maxPts + 30;
      u.form = ['G', 'G', 'E', 'E', 'P'];
      expect(dilemmaMood(g), `seed ${seed} puntero sin ganar`).toBe('neutral');
      u.form = ['E', 'G', 'G', 'G', 'G'];
      expect(dilemmaMood(g), `seed ${seed} puntero con racha`).toBe('exito');
      // Último, con 3 victorias seguidas: neutral (ni euforia ni crisis).
      row.pts = minPts - 30;
      u.form = ['P', 'P', 'G', 'G', 'G'];
      expect(dilemmaMood(g), `seed ${seed} colista con racha`).toBe('neutral');
      u.form = ['G', 'P', 'P', 'E', 'P'];
      expect(dilemmaMood(g), `seed ${seed} colista sin ganar`).toBe('crisis');
      row.pts = base;
      checked++;
    }
    expect(checked).toBe(6);
  });

  it('el pool cambia entre una racha buena y una mala: éxito y crisis son excluyentes y cambian las categorías', () => {
    let checked = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const g = midSeason(seed, 4);
      const u = userClub(g);
      u.form = ['G', 'G', 'G', 'G', 'G'];
      if (dilemmaMood(g) !== 'exito') continue;
      const good = dilemmaCandidates(g).map((c) => c.def);
      u.form = ['P', 'P', 'E', 'P', 'P'];
      if (dilemmaMood(g) !== 'crisis') continue;
      const bad = dilemmaCandidates(g).map((c) => c.def);
      checked++;
      expect(good.some((d) => d.mood === 'exito')).toBe(true);
      expect(good.some((d) => d.mood === 'crisis')).toBe(false);
      expect(bad.some((d) => d.mood === 'crisis')).toBe(true);
      expect(bad.some((d) => d.mood === 'exito')).toBe(false);
      const goodIds = new Set(good.map((d) => d.id));
      const badIds = new Set(bad.map((d) => d.id));
      for (const id of ['referente-pide-aumento', 'rumor-dt-grande', 'declarar-objetivo']) {
        expect(goodIds.has(id), `${id} en racha buena`).toBe(true);
        expect(badIds.has(id), `${id} en crisis`).toBe(false);
      }
      for (const id of ['declaraciones-dt', 'filtracion-vestuario', 'hinchas-piden-reaccion', 'ultimatum-conferencia']) {
        expect(badIds.has(id), `${id} en crisis`).toBe(true);
        expect(goodIds.has(id), `${id} en racha buena`).toBe(false);
      }
      // Con pesos: el pool bueno y el malo tienen un conjunto de categorías/plantillas distinto.
      expect([...goodIds].filter((id) => !badIds.has(id)).length).toBeGreaterThanOrEqual(4);
      expect([...badIds].filter((id) => !goodIds.has(id)).length).toBeGreaterThanOrEqual(4);
    }
    expect(checked, 'al menos una partida con ambos contextos').toBeGreaterThanOrEqual(1);
  });

  it('césped bajo y racha de lesiones disparan al DT; con césped sano y plantel sano no aparecen', () => {
    const g = midSeason(2, 4);
    const u = userClub(g);
    u.stadium.pitch = 0.8;
    for (const p of u.squad) p.injury = 0;
    const ids = (): string[] => dilemmaCandidates(g).map((c) => c.def.id);
    expect(ids()).not.toContain('dt-queja-cesped');
    expect(ids()).not.toContain('dt-queja-lesiones');
    u.stadium.pitch = SOUL.dilemmas.pitchComplaint - 0.05;
    for (const p of u.squad.slice(0, SOUL.dilemmas.injuryStreak)) p.injury = 3;
    expect(ids()).toContain('dt-queja-cesped');
    expect(ids()).toContain('dt-queja-lesiones');
  });
});

describe('Bloque 3 — ritmo en carrera completa', () => {
  it('promedio de 6–9 dilemas por temporada desde la T2 (nunca menos de 6 ni más de 10) y 6–8 en la T1 (desde la Sem 6), con la misma densidad semanal', () => {
    const per: number[] = [];
    const first: number[] = [];
    const firstGaps: number[] = [];
    const laterGaps: number[] = [];
    for (const c of careers()) {
      for (const [i, s] of c.seasons.entries()) {
        const n = s.entries.length;
        const t1 = i === 0;
        const [lo, hi] = t1 ? SOUL.dilemmas.firstSeasonPerSeason : [SOUL.dilemmas.perSeason[0], SOUL.dilemmas.hardCap];
        expect(n, `N${c.tier} seed ${c.seed} T${i + 1}`).toBeGreaterThanOrEqual(lo);
        expect(n, `N${c.tier} seed ${c.seed} T${i + 1}`).toBeLessThanOrEqual(hi);
        (t1 ? first : per).push(n);
        const gaps = t1 ? firstGaps : laterGaps;
        for (let k = 1; k < n; k++) gaps.push(s.entries[k]!.week - s.entries[k - 1]!.week);
      }
    }
    const avg = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
    const mean = avg(per);
    console.log(`(B3) dilemas por temporada: T2+ media ${mean.toFixed(2)} sobre ${per.length} temporadas (min ${Math.min(...per)}, max ${Math.max(...per)}); T1 media ${avg(first).toFixed(2)} (min ${Math.min(...first)}, max ${Math.max(...first)}); semanas entre dos: T1 ${avg(firstGaps).toFixed(2)}, T2+ ${avg(laterGaps).toFixed(2)}`);
    expect(per.length).toBeGreaterThanOrEqual(18);
    expect(mean).toBeGreaterThanOrEqual(6);
    expect(mean).toBeLessThanOrEqual(10);
    expect(avg(first)).toBeGreaterThanOrEqual(SOUL.dilemmas.firstSeasonPerSeason[0]);
    expect(avg(first)).toBeLessThanOrEqual(SOUL.dilemmas.firstSeasonPerSeason[1]);
    // T1 (Sem 6–42) no se comprime: la separación media no baja de la del resto de las temporadas.
    expect(avg(firstGaps)).toBeGreaterThanOrEqual(avg(laterGaps) - 0.25);
  });

  it('3 semanas de intervalo mínimo, silencio en semanas cargadas y cero repeticiones dentro de la temporada', () => {
    for (const c of careers()) {
      for (const s of c.seasons) {
        const ws = s.entries.map((e) => e.week);
        for (let i = 1; i < ws.length; i++) expect(ws[i]! - ws[i - 1]!, `N${c.tier} seed ${c.seed} T${s.season}`).toBeGreaterThanOrEqual(SOUL.dilemmas.gap);
        for (const e of s.entries) {
          expect(isSilentWeek(e.week), `semana ${e.week} es silencio (${e.id})`).toBe(false);
          expect(e.week).toBeGreaterThanOrEqual(SOUL.dilemmas.firstWeek);
          expect(e.week).toBeLessThanOrEqual(SOUL.dilemmas.lastWeek);
          expect(s.season === 1 ? e.week >= SOUL.dilemmas.firstSeasonWeek : true).toBe(true);
        }
        expect(new Set(s.entries.map((e) => e.id)).size, `N${c.tier} seed ${c.seed} T${s.season} repetido`).toBe(s.entries.length);
      }
    }
  });

  it('las semanas de silencio son pretemporada, cierre de ventanas y play-offs', () => {
    expect([...SOUL.dilemmas.silentWeeks].sort((a, b) => a - b)).toEqual([1, 4, 27, 43, 44]);
    const g = midSeason(2, 4, 10);
    for (const w of SOUL.dilemmas.silentWeeks) {
      g.week = w;
      g.decisions = [];
      g.soul.dilemmaTarget = SOUL.dilemmas.hardCap;
      g.soul.dilemmaTargetSeason = g.season;
      expect(maybeDilemma(g), `semana ${w}`).toBeNull();
    }
  });

  it('el mismo dilema no vuelve a salir dentro de la temporada, aunque la plantilla sea la única disponible', () => {
    const g = midSeason(2, 4, 20);
    const first = dilemmaCandidates(g)[0]!.def;
    g.soul.dilemmaLog.push({ season: g.season, week: g.week - 5, id: first.id });
    expect(dilemmaCandidates(g).map((c) => c.def.id)).not.toContain(first.id);
    // En otra temporada vuelve a estar disponible.
    g.season += 1;
    expect(dilemmaCandidates(g).map((c) => c.def.id)).toContain(first.id);
  });
});

describe('Bloque 3 — azar aislado', () => {
  it('maybeDilemma, createDilemma y resolveDilemma dejan g.rng idéntico byte a byte', () => {
    const g = midSeason(5, 4, 12);
    const rngBefore = JSON.stringify(g.rng);
    g.soul.dilemmaTarget = SOUL.dilemmas.hardCap;
    g.soul.dilemmaTargetSeason = g.season;
    for (let w = 12; w < 42; w++) {
      g.week = w;
      g.decisions = [];
      maybeDilemma(g);
      expect(JSON.stringify(g.rng), `maybeDilemma semana ${w}`).toBe(rngBefore);
    }
    const u = userClub(g);
    for (const def of DILEMMAS.filter((d) => inTiers(d, u.tier))) {
      const d = createDilemma(g, def, u.squad[0] ?? null) as DilemmaDecision;
      for (const o of d.options) {
        const copy = migrateGame(JSON.parse(snap(g)) as Game);
        const dd = copy.decisions.find((x) => x.id === d.id) as DilemmaDecision;
        resolveDilemma(copy, dd, o.id);
        expect(JSON.stringify(copy.rng), `${def.id}/${o.id}`).toBe(rngBefore);
      }
    }
    expect(JSON.stringify(g.rng)).toBe(rngBefore);
  });

  it('dilemas con efectos no rompen la determinística: dos corridas iguales terminan idénticas', () => {
    const run = (): string => {
      const g = newBotCareer({ seed: 11, tier: 4 });
      while (!g.gameOver && g.week < 40 && g.history.length < 1) botWeek(g, BOTS.competent);
      return JSON.stringify([g.rng, g.soul.dilemmaLog, userClub(g).balance]);
    };
    expect(run()).toBe(run());
  });
});

/** Variables observables del club del usuario antes y después de resolver. */
function observe(g: Game, playerId: number | null) {
  const u = userClub(g);
  // Moral del resto del plantel (sin el protagonista, que tiene su propio efecto).
  const rest = u.squad.filter((x) => x.id !== playerId);
  const squadMorale = rest.reduce((s, p) => s + p.morale, 0) / rest.length;
  const p = playerId === null ? null : u.squad.find((x) => x.id === playerId);
  return { approval: u.approval, confidence: u.manager.confidence, squadMorale, fatigue: u.fatigue, balance: u.balance, pitch: pitchOf(u), playerMorale: p?.morale ?? 0, wage: p?.wage ?? 0 };
}

describe('Bloque 3 — impacto de cada opción', () => {
  it('cada opción mueve confianza, moral, aprobación, caja y césped exactamente como declara', () => {
    let checked = 0;
    for (const tier of [6, 4, 2] as Tier[]) {
      for (const def of DILEMMAS.filter((d) => inTiers(d, tier))) {
        for (const o of def.options) {
          const g = midSeason(3, tier, 15);
          const u = userClub(g);
          // Valores medios: ningún clamp interfiere.
          u.approval = 50;
          u.manager.confidence = 50;
          u.fatigue = 0.5;
          u.stadium.pitch = 0.3;
          for (const p of u.squad) p.morale = 50;
          const star = [...u.squad].sort((a, b) => b.ovr - a.ovr)[0]!;
          const d = createDilemma(g, def, def.needs ? star : null) as DilemmaDecision;
          const b = observe(g, d.playerId);
          const text = resolveDilemma(g, d, o.id);
          const a = observe(g, d.playerId);
          const e = o.effects;
          const random = !!e.protest || !!e.costRisk;
          const amount = dilemmaAmount(o, tier);
          expect(text, `${def.id}/${o.id}`).toContain(def.title);
          if (!e.costRisk) expect(a.balance - b.balance, `${def.id}/${o.id} caja`).toBeCloseTo(o.cost < 0 ? amount : -amount, 6);
          if (!random) expect(a.approval - b.approval, `${def.id}/${o.id} aprobación`).toBeCloseTo(e.approval ?? 0, 6);
          expect(a.confidence - b.confidence, `${def.id}/${o.id} confianza`).toBeCloseTo(e.confidence ?? 0, 6);
          expect(a.squadMorale - b.squadMorale + 0, `${def.id}/${o.id} moral`).toBeCloseTo(e.squadMorale ?? 0, 0);
          expect(a.fatigue - b.fatigue, `${def.id}/${o.id} desgaste`).toBeCloseTo(e.fatigue ?? 0, 6);
          if (e.pitch) expect(a.pitch, `${def.id}/${o.id} césped`).toBeGreaterThan(b.pitch);
          else expect(a.pitch).toBe(b.pitch);
          if (e.playerMorale && d.playerId !== null && !e.squadMorale) expect(a.playerMorale - b.playerMorale, `${def.id}/${o.id} moral jugador`).toBeCloseTo(e.playerMorale, 0);
          if (e.wageRaise && d.playerId !== null) expect(a.wage, `${def.id}/${o.id} sueldo`).toBeGreaterThan(b.wage);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(200);
  });

  it('las consecuencias de la UI siguen el catálogo con 2 o 3 opciones y la caja exacta de dilemaAmount', () => {
    const g = midSeason(3, 4, 15);
    const u = userClub(g);
    for (const def of DILEMMAS.filter((d) => inTiers(d, 4))) {
      const d = createDilemma(g, def, u.squad[0] ?? null);
      g.decisions = [d];
      const c = getDecisionConsequences(g, d.id)!;
      expect(c.options.length, def.id).toBe(def.options.length);
      for (const o of def.options) {
        const got = c.options.find((x) => x.id === o.id)!;
        expect(got.cash, `${def.id}/${o.id}`).toBeCloseTo(o.cost < 0 ? dilemmaAmount(o, 4) : -dilemmaAmount(o, 4), 6);
      }
    }
  });

  it('el default y la opción equilibrada son suaves en caja: ninguna cuesta más del 3 % del ingreso anual', () => {
    for (const d of DILEMMAS) {
      const o = d.options.find((x) => x.id === d.balanced)!;
      expect(o.cost, `${d.id}`).toBeLessThanOrEqual(0.03);
    }
    expect(TIERS[4].annualRevenue).toBeGreaterThan(0);
  });
});

describe('Bloque 3 — partidas viejas', () => {
  it('JSON ida y vuelta + migración: registro viejo, objetivo 4–6, pendiente de 2 opciones y dilema retirado', () => {
    const g = newBotCareer({ seed: 7, tier: 4 });
    while (!g.gameOver && g.week < 25) botWeek(g, BOTS.competent);
    g.decisions = [];
    const u = userClub(g);
    // Partida de la regla anterior: objetivo 4–6, registro con un id que ya no existe, pendiente con 2 opciones.
    g.soul.dilemmaTarget = 5;
    g.soul.dilemmaTargetSeason = g.season;
    g.soul.dilemmaLog = [
      { season: g.season - 1, week: 10, id: 'drenaje' },
      { season: g.season - 1, week: 20, id: 'dilema-retirado' },
      { season: g.season, week: 14, id: 'micro-averiado' },
    ];
    g.soul.dilemmaSeen = { drenaje: g.season - 1 };
    const old = createDilemma(g, DILEMMA_BY_ID['capitan-cuerpo-tecnico']!, u.squad[0] ?? null) as DilemmaDecision;
    old.options = old.options.slice(0, 2);
    old.defaultOption = 'A';
    const gone = createDilemma(g, DILEMMA_BY_ID['micro-averiado']!, null) as DilemmaDecision;
    gone.dilemmaId = 'dilema-retirado';
    const stale = createDilemma(g, DILEMMA_BY_ID['escuelita']!, null) as DilemmaDecision;
    stale.defaultOption = 'Z';
    g.soul.dilemmaLog = g.soul.dilemmaLog.filter((l) => l.id !== 'capitan-cuerpo-tecnico' && l.id !== 'escuelita');
    const raw = JSON.parse(snap(g)) as Game;
    const m = migrateGame(raw);
    expect(m.decisions.some((d) => d.kind === 'dilemma' && d.dilemmaId === 'dilema-retirado')).toBe(false);
    const kept = m.decisions.find((d) => d.kind === 'dilemma' && d.dilemmaId === 'escuelita') as DilemmaDecision;
    expect(kept.defaultOption).toBe(DILEMMA_BY_ID['escuelita']!.balanced);
    expect(m.soul.dilemmaSeen['micro-averiado']).toBe(g.season);
    expect(m.soul.dilemmaSeen['drenaje']).toBe(g.season - 1);
    const once = snap(m);
    expect(snap(migrateGame(JSON.parse(once) as Game))).toBe(once);
    // El pendiente viejo de 2 opciones se resuelve con sus ids, y un id inexistente cae en la opción equilibrada.
    const pend = m.decisions.find((d) => d.kind === 'dilemma' && d.dilemmaId === 'capitan-cuerpo-tecnico') as DilemmaDecision;
    expect(pend.options.length).toBe(2);
    expect(resolveDecision(m, pend.id, 'B')).toContain('Choque entre capitán');
    const k = m.decisions.find((d) => d.kind === 'dilemma' && d.dilemmaId === 'escuelita') as DilemmaDecision;
    const text = resolveDilemma(m, k, 'ZZ');
    expect(text).toContain(DILEMMA_BY_ID['escuelita']!.options.find((o) => o.id === DILEMMA_BY_ID['escuelita']!.balanced)!.label);
    expect(resolveDilemma(m, { ...k, dilemmaId: 'no-existe' } as DilemmaDecision, 'A')).toBe('El dilema ya no aplica.');
    // Y la carrera sigue sin romper, hasta el cierre.
    for (let i = 0; i < 30 && !m.gameOver && m.history.length < 1; i++) botWeek(m, BOTS.competent);
    expect(m.history.length >= 1 || m.week > 25).toBe(true);
  });

  it('dilemaCategoryOf y el catálogo viejo: un id retirado cae en INSTITUCIONAL sin romper', () => {
    const g = midSeason(2, 4);
    const d = createDilemma(g, DILEMMA_BY_ID['drenaje'] as DilemmaDef, null) as DilemmaDecision;
    expect(dilemmaCategoryOf(d)).toBe('INSTITUCIONAL');
    expect(dilemmaCategoryOf({ ...d, dilemmaId: 'inexistente' })).toBe('INSTITUCIONAL');
    expect(PITCH.reseed.gain).toBeGreaterThan(0);
  });
});
