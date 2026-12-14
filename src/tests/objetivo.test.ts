/** Objetivo de la temporada (`getSeasonObjective`): puro, frases por división, estado y números desde las constantes. */
import { describe, expect, it } from 'vitest';
import { APPROVAL, CONTINENTAL, LOWEST_TIER, MANAGER, OBJECTIVE, createCareer, fmtDecimal, getSeasonObjective, positionOf, userClub, type Game, type Tier } from '../engine';

/** Deja al club del usuario en el puesto `pos` de su tabla, con todos los clubes con 1 partido jugado. */
function place(g: Game, pos: number): void {
  const u = userClub(g);
  const rows = Object.values(g.tables[u.tier]);
  const others = rows.filter((r) => r.id !== u.id);
  const order = [...others.slice(0, pos - 1), rows.find((r) => r.id === u.id)!, ...others.slice(pos - 1)];
  order.forEach((r, i) => {
    r.p = 1;
    r.pts = (order.length - i) * 3;
    r.gf = 0;
    r.ga = 0;
  });
}

const career = (tier: Tier, expected: number): Game => {
  const g = createCareer({ seed: 11, tier });
  userClub(g).expectedRank = expected;
  return g;
};

describe('getSeasonObjective', () => {
  it('es puro: no muta la partida ni consume g.rng', () => {
    const g = career(3, 9);
    place(g, 5);
    const before = JSON.stringify(g);
    const rng = JSON.stringify(g.rng);
    const a = getSeasonObjective(g);
    const b = getSeasonObjective(g);
    expect(a).toEqual(b);
    expect(JSON.stringify(g.rng)).toBe(rng);
    expect(JSON.stringify(g)).toBe(before);
  });

  it('frases por división: N2–N6 ascenso directo, play-off, mitad de tabla y salvarse', () => {
    for (const tier of [2, 3, 4, 5, 6] as Tier[]) {
      expect(getSeasonObjective(career(tier, 1)).kind).toBe('promotion');
      expect(getSeasonObjective(career(tier, OBJECTIVE.direct)).short).toBe('ascenso directo');
      expect(getSeasonObjective(career(tier, 3)).kind).toBe('playoff');
      expect(getSeasonObjective(career(tier, OBJECTIVE.playoff)).short).toBe('play-off');
      const mid = getSeasonObjective(career(tier, 9));
      expect(mid.kind).toBe('mid');
      expect(mid.text).toBe('Mitad de tabla, cerca del 9°');
      expect(getSeasonObjective(career(tier, OBJECTIVE.survive - 1)).kind).toBe('mid');
      expect(getSeasonObjective(career(tier, OBJECTIVE.survive)).text).toBe('Salvarse del descenso');
      expect(getSeasonObjective(career(tier, 20)).kind).toBe('survive');
    }
  });

  it('N1: título, Copa Continental (Top 4), mitad de tabla y salvarse; nunca habla de ascenso ni play-off', () => {
    expect(getSeasonObjective(career(1, 1)).text).toBe('Pelear el título');
    expect(getSeasonObjective(career(1, 2)).kind).toBe('title');
    const c = getSeasonObjective(career(1, 3));
    expect(c.kind).toBe('continental');
    expect(c.text).toBe(`Clasificar a la Copa Continental (Top ${CONTINENTAL.leagueSlots})`);
    expect(getSeasonObjective(career(1, CONTINENTAL.leagueSlots)).kind).toBe('continental');
    expect(getSeasonObjective(career(1, CONTINENTAL.leagueSlots + 1)).kind).toBe('mid');
    expect(getSeasonObjective(career(1, 16)).kind).toBe('survive');
    for (let r = 1; r <= 20; r++) {
      const o = getSeasonObjective(career(1, r));
      expect(['promotion', 'playoff']).not.toContain(o.kind);
      expect(o.stakes.join(' ')).not.toMatch(/Ascender/);
    }
  });

  it('antes de la fecha 1 no hay puesto ni estado; después, por encima / en línea / por debajo con margen de ±2', () => {
    const g = career(3, 10);
    const pre = getSeasonObjective(g);
    expect(pre.position).toBeNull();
    expect(pre.status).toBeNull();
    expect(pre.gap).toBeNull();
    expect(pre.met).toBeNull();
    expect(pre.ifEndedToday).toBeNull();

    const cases: [number, string][] = [
      [10 - OBJECTIVE.onLine - 1, 'above'],
      [10 - OBJECTIVE.onLine, 'on'],
      [10, 'on'],
      [10 + OBJECTIVE.onLine, 'on'],
      [10 + OBJECTIVE.onLine + 1, 'below'],
    ];
    for (const [pos, status] of cases) {
      place(g, pos);
      const o = getSeasonObjective(g);
      expect(o.position).toBe(pos);
      expect(positionOf(g, userClub(g).id)).toBe(pos);
      expect(o.status, `puesto ${pos}`).toBe(status);
      expect(o.gap).toBe(10 - pos);
    }
  });

  it('cumplido: en línea o mejor y sin descender (aunque el descenso esté «en línea»)', () => {
    const g = career(4, 9);
    place(g, 9);
    expect(getSeasonObjective(g).met).toBe(true);
    place(g, 9 + OBJECTIVE.onLine + 1);
    expect(getSeasonObjective(g).met).toBe(false);
    const h = career(4, 18);
    place(h, 18);
    expect(getSeasonObjective(h).status).toBe('on');
    expect(getSeasonObjective(h).met).toBe(false);
    place(h, OBJECTIVE.relegationFrom - 1);
    expect(getSeasonObjective(h).met).toBe(true);
  });

  it('lo que está en juego usa las constantes del cierre (nada hardcodeado)', () => {
    const g = career(3, 9);
    place(g, 5);
    const o = getSeasonObjective(g);
    expect(o.stakes[0]).toContain(fmtDecimal(APPROVAL.positionK));
    expect(o.stakes[0]).toContain(fmtDecimal(MANAGER.seasonConfidenceK));
    expect(o.stakes[0]).toContain('9°');
    const text = o.stakes.join('\n');
    expect(text).toContain(`+${APPROVAL.promotion} de aprobación y +${MANAGER.promotionConfidence} de confianza`);
    expect(text).toContain(`${String(APPROVAL.relegation).replace('-', '−')} de aprobación y −${MANAGER.relegationConfidence} de confianza`);
    expect(text).toContain(`+${APPROVAL.title}`);
    expect(o.ifEndedToday?.approval).toBeCloseTo(APPROVAL.positionK * 4);
    expect(o.ifEndedToday?.confidence).toBeCloseTo(MANAGER.seasonConfidenceK * 4);
  });

  it('N6: descender es el fin de la carrera; N1 no tiene ascenso', () => {
    expect(getSeasonObjective(career(LOWEST_TIER, 12)).stakes.join(' ')).toMatch(/Game Over/);
    expect(getSeasonObjective(career(3, 12)).stakes.join(' ')).not.toMatch(/Game Over/);
    expect(getSeasonObjective(career(1, 12)).stakes.join(' ')).not.toMatch(/Ascender/);
  });

  it('con sponsor por objetivos suma su premio y el puesto', () => {
    const g = career(3, 9);
    const u = userClub(g);
    u.sponsor = { name: 'Test', kind: 'objective', annual: 1000, yearsLeft: 1, bonus: 5000, target: 9 };
    expect(getSeasonObjective(g).stakes.join(' ')).toContain('£5.000 si terminás 9° o mejor');
    u.sponsor = { name: 'Test', kind: 'fixed3', annual: 1000, yearsLeft: 3, bonus: 0, target: null };
    expect(getSeasonObjective(g).stakes.join(' ')).not.toContain('sponsor por objetivos');
  });
});
