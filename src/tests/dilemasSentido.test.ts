/**
 * Bloque 5 · Fase 4 — dilemas con sentido: línea `why` en cada opción, regla "algo para ganar", las 14 correcciones de
 * plata y de mecanismo (etiquetas = efectos reales) y el azar aislado (`g.rng` intacto).
 */
import { describe, expect, it } from 'vitest';
import {
  DILEMMAS,
  DILEMMA_BY_ID,
  INCOME_KEYS,
  PITCH,
  TIERS,
  createCareer,
  createDilemma,
  dilemmaAmount,
  maybePoaching,
  migrateGame,
  pitchOf,
  resolveDilemma,
  userClub,
  type Decision,
  type DilemmaDef,
  type DilemmaOptionDef,
  type Game,
  type Tier,
} from '../engine';
import { BOTS, botWeek } from './bots';

type DilemmaDecision = Extract<Decision, { kind: 'dilemma' }>;

const opt = (id: string, o: 'A' | 'B' | 'C'): DilemmaOptionDef => DILEMMA_BY_ID[id]!.options.find((x) => x.id === o)!;

/** Beneficio real de una opción: caja que entra o algo del juego que mejora (moral, aprobación, confianza, césped…). */
export function hasGain(o: DilemmaOptionDef): boolean {
  const e = o.effects;
  return (
    o.cost < 0 ||
    (e.approval ?? 0) > 0 ||
    (e.confidence ?? 0) > 0 ||
    (e.squadMorale ?? 0) > 0 ||
    (e.playerMorale ?? 0) > 0 ||
    (e.fatigue ?? 0) < 0 ||
    (e.pitch ?? 0) > 0 ||
    (e.reputation ?? 0) > 0 ||
    (e.merchBoost ?? 0) > 0 ||
    (e.consumption ?? 0) > 0 ||
    !!e.poachBlock ||
    !!e.extendYear
  );
}

/** Precio real de una opción: gasto o ingreso que se pierde, o algo del juego que empeora. */
export function hasPrice(o: DilemmaOptionDef): boolean {
  const e = o.effects;
  return (
    o.cost > 0 ||
    (e.approval ?? 0) < 0 ||
    (e.confidence ?? 0) < 0 ||
    (e.squadMorale ?? 0) < 0 ||
    (e.playerMorale ?? 0) < 0 ||
    (e.fatigue ?? 0) > 0 ||
    (e.pitch ?? 0) < 0 ||
    (e.reputation ?? 0) < 0 ||
    !!e.playerOut ||
    !!e.injuryRisk ||
    !!e.injuryAfterMatch ||
    !!e.outRisk ||
    !!e.wageRaise ||
    !!e.wantsOutChance ||
    !!e.protest ||
    !!e.costRisk
  );
}

function midSeason(seed: number, tier: Tier, week = 20): Game {
  const g = createCareer({ seed, tier });
  while (g.week < week && !g.gameOver) botWeek(g, BOTS.competent);
  g.decisions = [];
  g.soul.dilemmaLog = [];
  g.soul.dilemmaSeen = {};
  return g;
}

/** Resuelve una opción en una copia de la partida con valores medios (ningún clamp interviene). */
function resolveOn(g: Game, def: DilemmaDef, optionId: string): { game: Game; d: DilemmaDecision; text: string } {
  const game = migrateGame(JSON.parse(JSON.stringify(g)) as Game);
  const u = userClub(game);
  u.approval = 50;
  u.manager.confidence = 50;
  u.fatigue = 0.5;
  u.stadium.pitch = 0.5;
  for (const p of u.squad) p.morale = 50;
  const star = [...u.squad].sort((a, b) => b.ovr - a.ovr)[0]!;
  const d = createDilemma(game, def, def.needs ? star : null) as DilemmaDecision;
  const text = resolveDilemma(game, d, optionId);
  return { game, d, text };
}

describe('Fase 4 · cada opción explica el por qué', () => {
  it('las 120 opciones tienen `why` en texto plano, de hasta 90 caracteres y sin montos', () => {
    let n = 0;
    for (const d of DILEMMAS) {
      const whys = d.options.map((o) => o.why);
      for (const o of d.options) {
        const w = o.why ?? '';
        const where = `${d.id}/${o.id}: "${w}"`;
        expect(w.length, where).toBeGreaterThanOrEqual(20);
        expect(w.length, where).toBeLessThanOrEqual(90);
        expect(w, where).not.toMatch(/[£$%<>{}\n]|\d/);
        expect(w.trim(), where).toBe(w);
        n++;
      }
      expect(new Set(whys).size, `${d.id} sin repetir`).toBe(d.options.length);
    }
    expect(n).toBe(DILEMMAS.reduce((s, d) => s + d.options.length, 0));
    expect(n).toBeGreaterThanOrEqual(120);
  });

  it('el `why` dice qué se gana y qué se pierde: nombra las dos caras con "pero"', () => {
    for (const d of DILEMMAS) for (const o of d.options) if (hasGain(o) && hasPrice(o)) expect(o.why, `${d.id}/${o.id}`).toMatch(/pero|,? a cambio|sin /);
  });
});

describe('Fase 4 · regla "algo para ganar"', () => {
  it('todo dilema tiene al menos una opción con un beneficio real, y ninguno de relleno es de pérdida pura', () => {
    for (const d of DILEMMAS) {
      expect(d.options.some(hasGain), `${d.id} sin nada para ganar`).toBe(true);
      if (!d.strict) {
        // De relleno: ninguna opción es solo pérdida y ninguna es gratis sin motivo.
        expect(d.options.every((o) => !hasGain(o) && hasPrice(o)), `${d.id} todo pérdida`).toBe(false);
      }
    }
  });

  it('los de pérdida pura (todas las opciones solo negativas) no existen en el catálogo actual', () => {
    const pure = DILEMMAS.filter((d) => d.options.every((o) => !hasGain(o)));
    expect(pure.map((d) => d.id)).toEqual([]);
  });

  it('la moral pesa: toda opción que cuida la moral tiene un precio real (nunca es la obvia)', () => {
    for (const d of DILEMMAS) {
      for (const o of d.options) {
        const caresMorale = (o.effects.squadMorale ?? 0) > 0 || (o.effects.playerMorale ?? 0) > 0;
        if (!caresMorale) continue;
        // Precio propio, o el costo de oportunidad de renunciar a un ingreso que ofrece otra opción.
        const price = hasPrice(o) || d.options.some((x) => x.cost < 0);
        expect(price, `${d.id}/${o.id} cuida la moral gratis`).toBe(true);
      }
    }
  });

  it('el alquiler del predio ya no es una encrucijada sin salida: las dos opciones ganan algo y cuestan algo', () => {
    const d = DILEMMA_BY_ID['alquiler-predio']!;
    for (const o of d.options) {
      expect(hasGain(o), `alquiler-predio/${o.id} gana`).toBe(true);
      expect(hasPrice(o), `alquiler-predio/${o.id} cuesta`).toBe(true);
    }
    // Pagar cuesta menos que antes (2 % del ingreso) y la mudanza deja de ser pérdida pura.
    expect(opt('alquiler-predio', 'A').cost).toBeLessThan(0.02);
    expect(opt('alquiler-predio', 'B').effects.approval).toBeGreaterThan(0);
  });

  it('un beneficio de caja siempre entra por un renglón de ingreso (un ingreso en un gasto lo falsearía)', () => {
    for (const d of DILEMMAS) for (const o of d.options) if (o.cost < 0) expect(INCOME_KEYS, `${d.id}/${o.id}`).toContain(o.ledger);
  });
});

describe('Fase 4 · las 14 correcciones', () => {
  it('plata que faltaba: refuerzos del DT, premios atrasados, entradas para la barra, tv y prima de renovación', () => {
    const cantera = opt('cantera-vs-refuerzos', 'B');
    expect(cantera.cost).toBeCloseTo(0.012, 6);
    expect(cantera.ledger).toBe('signing');
    const premios = opt('premios-atrasados', 'B');
    expect(premios.cost).toBe(0);
    expect(premios.effects.costRisk).toEqual([0.35, 0.01]);
    expect(premios.ledger).toBe('severance');
    expect(premios.tags.join(' ')).not.toMatch(/Caja intacta/);
    const barra = opt('hinchas-piden-reaccion', 'A');
    expect(barra.cost).toBeCloseTo(0.002, 6);
    expect(barra.ledger).toBe('gate');
    expect(barra.tags.join(' ')).toMatch(/Entradas para la barra/);
    expect(opt('tv-horario', 'A').cost).toBeCloseTo(-0.02, 6);
    // La prima de renovación del veterano es de ~4 semanas de un sueldo medio (≈ 22 jugadores por plantel).
    const prima = opt('veterano-extension', 'A');
    expect(prima.ledger).toBe('signing');
    for (const t of [6, 4, 2] as Tier[]) {
      const weeks = (dilemmaAmount(prima, t) * 22) / TIERS[t].weeklyWageBill;
      expect(weeks, `N${t}`).toBeGreaterThan(3);
      expect(weeks, `N${t}`).toBeLessThan(6);
    }
  });

  it('plata que sobraba: la reunión y la investigación interna no cobran caja, y los palcos rinden menos', () => {
    expect(opt('capitan-cuerpo-tecnico', 'C').cost).toBe(0);
    expect(opt('filtracion-vestuario', 'A').cost).toBe(0);
    expect(opt('palcos-corporativos', 'A').cost).toBeCloseTo(-0.03, 6);
    // Siguen sin ser gratis: tienen un costo real en confianza o moral.
    expect(hasPrice(opt('capitan-cuerpo-tecnico', 'C'))).toBe(true);
    expect(hasPrice(opt('filtracion-vestuario', 'A'))).toBe(true);
  });

  it('los renglones de caja son los de su concepto', () => {
    expect(opt('gira-pretemporada', 'A').ledger).toBe('gate');
    expect(opt('gira-asiatica', 'A').ledger).toBe('gate');
    expect(opt('nombre-centro-entrenamiento', 'A').ledger).toBe('naming');
    expect(opt('robo-sede', 'B').ledger).toBe('hospitality');
  });

  it('la escuelita gasta el césped de verdad (no el físico) y el piso del césped se respeta', () => {
    const a = opt('escuelita', 'A');
    expect(a.effects.pitch).toBeLessThan(0);
    expect(a.effects.fatigue).toBeUndefined();
    const g = midSeason(3, 4, 15);
    const def = DILEMMA_BY_ID['escuelita']!;
    const before = 0.5;
    const r = resolveOn(g, def, 'A');
    expect(pitchOf(userClub(r.game))).toBeCloseTo(before + (a.effects.pitch ?? 0), 6);
    expect(userClub(r.game).fatigue).toBeCloseTo(0.5, 6);
    // Con el campo en el piso no baja más.
    const h = migrateGame(JSON.parse(JSON.stringify(g)) as Game);
    userClub(h).stadium.pitch = PITCH.min + 0.01;
    const d = createDilemma(h, def, null) as DilemmaDecision;
    resolveDilemma(h, d, 'A');
    expect(pitchOf(userClub(h))).toBe(PITCH.min);
  });

  it('negarse al representante puede terminar en un pedido de salida (25 %), como dice la etiqueta', () => {
    const b = opt('filtracion-representante', 'B');
    expect(b.effects.wantsOutChance).toBe(0.25);
    expect(b.tags.join(' ')).toMatch(/Puede pedir irse/);
    const def = DILEMMA_BY_ID['filtracion-representante']!;
    let outs = 0;
    const total = 60;
    for (let w = 1; w <= total; w++) {
      const g = midSeason(3, 4, 12);
      g.week = 12 + (w % 20);
      g.season += Math.floor(w / 20);
      const r = resolveOn(g, def, 'B');
      if (userClub(r.game).squad.some((p) => p.id === r.d.playerId && p.wantsOut)) outs++;
    }
    expect(outs).toBeGreaterThan(total * 0.1);
    expect(outs).toBeLessThan(total * 0.45);
  });

  it('ultimátum y premio por el objetivo: la etiqueta ya no promete lo que el motor no hace', () => {
    const c = opt('ultimatum-conferencia', 'C');
    expect(c.label).not.toMatch(/plazo|tres fechas/i);
    expect(c.tags.join(' ')).not.toMatch(/plazo|tres fechas/i);
    const prize = opt('declarar-objetivo', 'C');
    expect(prize.label).toMatch(/Adelantar/);
    expect(prize.tags.join(' ')).toMatch(/pagado ya/);
    expect(prize.label + prize.tags.join(' ')).not.toMatch(/al cierre|si cumple/i);
  });

  it('blindar al DT frena el robo de la temporada; dejar pasar o recordar el contrato, no', () => {
    expect(DILEMMA_BY_ID['rumor-dt-grande']!.tiers[0]).toBeGreaterThanOrEqual(2);
    const def = DILEMMA_BY_ID['rumor-dt-grande']!;
    expect(opt('rumor-dt-grande', 'A').effects.poachBlock).toBe(true);
    expect(opt('rumor-dt-grande', 'A').tags.join(' ')).toMatch(/Sin robo este año/);
    const g = midSeason(3, 3, 20);
    const a = resolveOn(g, def, 'A');
    expect(a.game.soul.poachingSeason).toBe(a.game.season);
    // Aunque se cumplan todas las condiciones del robo, no sale.
    for (let w = 14; w <= 36; w++) {
      a.game.week = w;
      a.game.decisions = [];
      expect(maybePoaching(a.game), `Sem ${w}`).toBeNull();
    }
    for (const o of ['B', 'C'] as const) expect(resolveOn(g, def, o).game.soul.poachingSeason).toBeNull();
  });

  it('racha de lesiones: el refuerzo médico promete lo que hace (menos desgaste), nada de "recuperaciones más rápidas"', () => {
    const a = opt('dt-queja-lesiones', 'A');
    expect(a.effects.fatigue).toBeLessThan(0);
    expect(a.tags.join(' ')).toMatch(/Menos desgaste/);
    expect(a.tags.join(' ')).not.toMatch(/Recuperaciones/);
    expect(a.cost).toBeGreaterThan(0);
  });

  it('las etiquetas de riesgo y de caja coinciden con los efectos del catálogo', () => {
    for (const d of DILEMMAS) {
      for (const o of d.options) {
        const tags = o.tags.join(' | ');
        const where = `${d.id}/${o.id}`;
        if (/Caja intacta/.test(tags)) expect(o.cost === 0 && !o.effects.costRisk, where).toBe(true);
        if (/Puede pedir irse/.test(tags)) expect(o.effects.wantsOutChance, where).toBeGreaterThan(0);
        if (/Sin robo este año/.test(tags)) expect(o.effects.poachBlock, where).toBe(true);
      }
    }
  });
});

describe('Fase 4 · azar aislado', () => {
  it('resolver cualquier opción (con los efectos nuevos) deja g.rng idéntico byte a byte', () => {
    const g = midSeason(5, 4, 15);
    const before = JSON.stringify(g.rng);
    for (const id of ['escuelita', 'rumor-dt-grande', 'premios-atrasados', 'filtracion-representante', 'veterano-extension', 'drenaje', 'alquiler-predio']) {
      const def = DILEMMA_BY_ID[id]!;
      for (const o of def.options) {
        const r = resolveOn(g, def, o.id);
        expect(JSON.stringify(r.game.rng), `${id}/${o.id}`).toBe(before);
      }
    }
  });
});

/** Eje por eje, "más es mejor": caja, probabilidad de sobrecosto, moral, aprobación, confianza, desgaste, césped, lesiones, etc. */
function axes(o: DilemmaOptionDef): number[] {
  const e = o.effects;
  const risk = (r?: readonly [number, number]) => (r ? r[0] * r[1] : 0);
  return [
    -o.cost,
    -(e.costRisk ? e.costRisk[0] : 0), // una apuesta de caja no es comparable con un gasto seguro: se mide aparte
    e.approval ?? 0,
    e.confidence ?? 0,
    e.squadMorale ?? 0,
    e.playerMorale ?? 0,
    -(e.fatigue ?? 0),
    e.pitch ?? 0,
    (e.reputation ?? 0) * 100,
    (e.merchBoost ?? 0) * 10,
    (e.consumption ?? 0) * 10,
    e.poachBlock ? 1 : 0,
    e.extendYear ? 1 : 0,
    -(e.playerOut ?? 0),
    -risk(e.injuryRisk),
    -risk(e.injuryAfterMatch),
    -risk(e.outRisk),
    -(e.wageRaise ?? 0) * 10,
    -(e.wantsOutChance ?? 0),
    e.protest ? e.protest[0] * e.protest[1] * 0.1 : 0,
  ];
}

describe('Más opciones · 4 o 5 por dilema, cada una con su costo y ninguna dominante', () => {
  it('todos los dilemas tienen 4 o 5 opciones, con ids únicos y en orden, y la equilibrada existe', () => {
    for (const d of DILEMMAS) {
      expect(d.options.length, d.id).toBeGreaterThanOrEqual(4);
      expect(d.options.length, d.id).toBeLessThanOrEqual(5);
      expect(d.options.map((o) => o.id), d.id).toEqual(['A', 'B', 'C', 'D', 'E'].slice(0, d.options.length));
      expect(d.options.some((o) => o.id === d.balanced), d.id).toBe(true);
      expect(new Set(d.options.map((o) => o.label)).size, `${d.id} rótulos`).toBe(d.options.length);
    }
    expect(DILEMMAS.filter((d) => d.options.length === 5).length).toBeGreaterThanOrEqual(5);
  });

  it('cada opción tiene un costo real (caja o efecto que empeora) y un "por qué"', () => {
    for (const d of DILEMMAS) {
      for (const o of d.options) {
        // Precio propio, o renuncia a un ingreso que ofrece otra opción del mismo dilema (nunca gratis).
        expect(hasPrice(o) || d.options.some((x) => x.cost < 0), `${d.id}/${o.id} sin costo`).toBe(true);
        expect((o.why ?? '').length, `${d.id}/${o.id} sin why`).toBeGreaterThanOrEqual(20);
      }
    }
  });

  it('ninguna opción domina a otra del mismo dilema en todos los ejes', () => {
    // Dos pares heredados de antes de las opciones nuevas (sus efectos no se tocaron para no alterar partidas guardadas).
    const legacy = new Set<string>(); // sin excepciones: bandera-dt y dt-queja-lesiones rebalanceados (2026-12-21)
    for (const d of DILEMMAS) {
      for (const a of d.options) {
        for (const b of d.options) {
          if (a === b || legacy.has(`${d.id}:${a.id}>${b.id}`)) continue;
          const x = axes(a);
          const y = axes(b);
          const dominates = x.every((v, i) => v >= y[i]! - 1e-9) && x.some((v, i) => v > y[i]! + 1e-9);
          expect(dominates, `${d.id}: ${a.id} domina a ${b.id}`).toBe(false);
        }
      }
    }
  });

  it('las opciones nuevas se resuelven sin tocar g.rng y sin efectos fuera de rango', () => {
    const g = midSeason(5, 4, 20);
    const before = JSON.stringify(g.rng);
    for (const def of DILEMMAS) {
      for (const o of def.options) {
        const r = resolveOn(g, def, o.id);
        expect(JSON.stringify(r.game.rng), `${def.id}/${o.id} movió g.rng`).toBe(before);
        expect(r.text, `${def.id}/${o.id}`).toContain(o.label);
        const u = userClub(r.game);
        expect(u.approval).toBeGreaterThanOrEqual(0);
        expect(u.approval).toBeLessThanOrEqual(100);
      }
    }
  });
});
