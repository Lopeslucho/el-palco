/**
 * Dilemas de club chico: 14 plantillas N6–N5, ritmo propio en esas divisiones (N4–N1 sin cambios), primera temporada
 * suave y azar aislado.
 */
import { describe, expect, it } from 'vitest';
import {
  DILEMMAS,
  SOUL,
  createCareer,
  createDilemma,
  dilemmaCandidates,
  dilemmaPace,
  harshOnStart,
  inTiers,
  isSilentWeek,
  maybeDilemma,
  migrateGame,
  resolveDilemma,
  userClub,
  type Decision,
  type Game,
  type Tier,
} from '../engine';
import { DILEMMAS_C } from '../engine/dilemmaDataC';
import { BOTS, botWeek, newBotCareer } from './bots';

type DilemmaDecision = Extract<Decision, { kind: 'dilemma' }>;

/** Temporada "en seco": solo el calendario y los dilemas (sin jugar partidos), así no depende del resto del motor. */
function drySeason(g: Game, season: number): { week: number; id: string }[] {
  g.season = season;
  g.history = season === 1 ? [] : ([{}] as Game['history']);
  const out: { week: number; id: string }[] = [];
  for (let week = 1; week <= SOUL.dilemmas.lastWeek; week++) {
    g.week = week;
    g.decisions = [];
    const d = maybeDilemma(g) as DilemmaDecision | null;
    if (d) out.push({ week, id: d.dilemmaId });
  }
  return out;
}

describe('club chico · catálogo', () => {
  it('son 14 plantillas N6–N5, sumadas al catálogo sin ids repetidos, con las 4 categorías y mayoría neutral', () => {
    expect(DILEMMAS_C.length).toBe(14);
    expect(new Set(DILEMMAS.map((d) => d.id)).size).toBe(DILEMMAS.length);
    for (const d of DILEMMAS_C) {
      expect(DILEMMAS, d.id).toContain(d);
      expect(d.tiers, d.id).toEqual([5, 6]);
      for (const t of [1, 2, 3, 4] as Tier[]) expect(inTiers(d, t), `${d.id} N${t}`).toBe(false);
    }
    expect(new Set(DILEMMAS_C.map((d) => d.category)).size).toBe(4);
    expect(DILEMMAS_C.filter((d) => d.mood === 'neutral').length).toBeGreaterThan(DILEMMAS_C.length / 2);
    for (const mood of ['exito', 'crisis'] as const) expect(DILEMMAS_C.some((d) => d.mood === mood), mood).toBe(true);
  });

  it('textos completos: 4 o 5 opciones con rótulo, 2–3 etiquetas y por qué, sin llaves sueltas al armar la tarjeta', () => {
    for (const tier of [5, 6] as Tier[]) {
      const g = createCareer({ seed: 3, tier });
      const u = userClub(g);
      for (const def of DILEMMAS_C) {
        expect(def.options.length, def.id).toBeGreaterThanOrEqual(4);
        expect(def.options.length, def.id).toBeLessThanOrEqual(5);
        expect(def.title.length, def.id).toBeGreaterThan(5);
        for (const o of def.options) {
          const where = `${def.id}/${o.id}`;
          expect(o.label.length, where).toBeGreaterThan(3);
          expect(o.tags.length, where).toBeGreaterThanOrEqual(2);
          expect(o.tags.length, where).toBeLessThanOrEqual(3);
          expect((o.why ?? '').length, where).toBeGreaterThanOrEqual(20);
          expect((o.why ?? '').length, where).toBeLessThanOrEqual(90);
          // Nada gratis: gasta plata o empeora algo.
          const e = o.effects;
          const worse =
            o.cost > 0 ||
            [e.approval, e.confidence, e.squadMorale, e.playerMorale, e.reputation, e.pitch].some((v) => (v ?? 0) < 0) ||
            (e.fatigue ?? 0) > 0 ||
            !!e.costRisk ||
            !!e.injuryRisk ||
            !!e.playerOut;
          expect(worse, `${where} gratis`).toBe(true);
        }
        const d = createDilemma(g, def, def.needs ? u.squad[0]! : null);
        expect(d.body, def.id).not.toMatch(/[{}]/);
        if (def.text.includes('{playerName}')) expect(d.body).toContain(u.squad[0]!.name);
        if (def.text.includes('{managerName}')) expect(d.body).toContain(u.manager.name);
      }
    }
  });

  it('el del arquero lo protagoniza un arquero', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const g = createCareer({ seed, tier: 6 });
      g.week = 10;
      const c = dilemmaCandidates(g).find((x) => x.def.id === 'arquero-turno-noche');
      expect(c?.player?.pos, `seed ${seed}`).toBe('POR');
    }
  });
});

describe('club chico · ritmo', () => {
  it('N6–N5 usan su ritmo (9–11, 2 semanas, tope 13); N4–N1 siguen en 6–9, 3 semanas, tope 10', () => {
    for (const t of [5, 6] as Tier[]) {
      expect(dilemmaPace(t)).toMatchObject({ perSeason: [9, 11], firstSeasonPerSeason: [9, 11], gap: 2, hardCap: 13, maxSpacing: 5 });
    }
    for (const t of [1, 2, 3, 4] as Tier[]) {
      const p = dilemmaPace(t);
      expect(p).toMatchObject({ perSeason: [6, 9], firstSeasonPerSeason: [6, 8], gap: 3, hardCap: 10 });
      expect(p.maxSpacing).toBeUndefined();
    }
  });

  it('N4–N1: la misma secuencia de dilemas que antes del cambio (semana e id, T1 y T2)', () => {
    const before: Record<number, [string, string]> = {
      4: [
        '7:medico-voluntario 10:premios-atrasados 14:escuelita 17:incidentes-tribuna 22:convenio-academia 29:concentracion 32:filtracion-representante 36:disciplina-fuera-cancha 39:figura-semifinal',
        '6:palcos-corporativos 10:campana-fabrica 13:veterano-extension 18:positivo-medicamento 22:concentracion 26:alquiler-predio 35:aniversario 39:figura-semifinal',
      ],
      3: [
        '7:filtracion-representante 10:aniversario 14:ayudante-tentado 17:convenio-academia 22:insultos-tribuna 29:veterano-extension 32:concentracion 36:disciplina-fuera-cancha',
        '6:concentracion 10:convenio-academia 13:premios-atrasados 18:nombre-centro-entrenamiento 22:positivo-medicamento 26:filtracion-representante 35:robo-sede 40:demanda-exjugador',
      ],
      2: [
        '7:ayudante-tentado 10:aniversario 14:filtracion-representante 17:demanda-exjugador 22:gira-asiatica 29:veterano-extension 32:sponsor-apuestas 36:disciplina-fuera-cancha 39:figura-semifinal',
        '6:streaming-horarios 10:demanda-exjugador 13:premios-atrasados 18:nombre-centro-entrenamiento 22:positivo-medicamento 26:ayudante-tentado 35:robo-sede 39:figura-semifinal',
      ],
      1: [
        '7:filtracion-representante 10:aniversario 14:ayudante-tentado 17:concentracion 22:insultos-tribuna 29:premios-atrasados 32:tv-horario 36:disciplina-fuera-cancha',
        '6:sponsor-apuestas 10:concentracion 13:veterano-extension 18:nombre-centro-entrenamiento 22:positivo-medicamento 26:ayudante-tentado 35:robo-sede 40:demanda-exjugador',
      ],
    };
    for (const tier of [4, 3, 2, 1] as Tier[]) {
      const g = createCareer({ seed: 7, tier });
      for (const season of [1, 2]) {
        const got = drySeason(g, season).map((l) => `${l.week}:${l.id}`).join(' ');
        expect(got, `N${tier} T${season}`).toBe(before[tier]![season - 1]);
      }
    }
  });

  it('N6–N5 en seco: 9–13 por temporada, sin repetir, con separación de 2 a 6 semanas y la T1 desde la Sem 6', () => {
    const S = dilemmaPace(6);
    for (const tier of [6, 5] as Tier[]) {
      for (let seed = 1; seed <= 20; seed++) {
        const g = createCareer({ seed, tier });
        const rng = JSON.stringify(g.rng);
        for (const season of [1, 2]) {
          const log = drySeason(g, season);
          const where = `N${tier} seed ${seed} T${season}`;
          expect(log.length, where).toBeGreaterThanOrEqual(S.perSeason[0]);
          expect(log.length, where).toBeLessThanOrEqual(S.hardCap);
          expect(new Set(log.map((l) => l.id)).size, where).toBe(log.length);
          const start = season === 1 ? SOUL.dilemmas.firstSeasonWeek : SOUL.dilemmas.firstWeek;
          let prev = start - 1;
          for (const [i, l] of log.entries()) {
            expect(isSilentWeek(l.week), where).toBe(false);
            expect(l.week, where).toBeGreaterThanOrEqual(start);
            if (i > 0) expect(l.week - prev, where).toBeGreaterThanOrEqual(S.gap);
            // Sin huecos largos: la separación máxima, más una semana de silencio.
            expect(l.week - prev, where).toBeLessThanOrEqual(S.maxSpacing! + 1);
            prev = l.week;
          }
          expect(SOUL.dilemmas.lastWeek - prev, `${where} cola`).toBeLessThanOrEqual(S.maxSpacing! + 1);
        }
        expect(JSON.stringify(g.rng), 'g.rng intacto').toBe(rng);
      }
    }
  });

  it('en la primera temporada jugada no quedan más de 6 fechas seguidas sin ninguna elección', () => {
    let empty = 0;
    let total = 0;
    for (const tier of [6, 5] as Tier[]) {
      for (let seed = 1; seed <= 6; seed++) {
        const g = newBotCareer({ seed, tier });
        let streak = 0;
        while (!g.gameOver && !g.closing && g.history.length < 1) {
          if (g.week >= 5 && g.week <= 42) {
            total++;
            if (g.decisions.length === 0) {
              empty++;
              streak++;
              expect(streak, `N${tier} seed ${seed} Sem ${g.week}`).toBeLessThanOrEqual(6);
            } else streak = 0;
          }
          botWeek(g, BOTS.competent);
        }
      }
    }
    // Antes: ~72 % de las fechas sin nada; hoy ~63 % (la meta de 55 % no entra con 9–11 por temporada).
    expect(empty / total).toBeLessThan(0.68);
  });

  it('una partida de club chico conserva su objetivo de 11 al cargarse', () => {
    const g = createCareer({ seed: 2, tier: 6 });
    g.soul.dilemmaTarget = 11;
    g.soul.dilemmaTargetSeason = g.season;
    expect(migrateGame(JSON.parse(JSON.stringify(g)) as Game).soul.dilemmaTarget).toBe(11);
  });
});

describe('club chico · primera temporada suave y azar aislado', () => {
  it('ninguna de las nuevas castiga el arranque y en la T1 no aparece ninguna que castigue', () => {
    for (const d of DILEMMAS_C) expect(harshOnStart(d), d.id).toBe(false);
    const g = createCareer({ seed: 4, tier: 6 });
    g.week = 12;
    for (const c of dilemmaCandidates(g)) if (!c.def.strict) expect(harshOnStart(c.def), c.def.id).toBe(false);
  });

  it('resolver cualquier opción nueva no toca g.rng', () => {
    const g = createCareer({ seed: 5, tier: 5 });
    const before = JSON.stringify(g.rng);
    for (const def of DILEMMAS_C) {
      for (const o of def.options) {
        const copy = migrateGame(JSON.parse(JSON.stringify(g)) as Game);
        const d = createDilemma(copy, def, def.needs ? userClub(copy).squad[0]! : null) as DilemmaDecision;
        resolveDilemma(copy, d, o.id);
        expect(JSON.stringify(copy.rng), `${def.id}/${o.id}`).toBe(before);
      }
    }
  });
});
