/**
 * Cesiones salientes a toda edad: ventana y cupo, demanda determinística por ventana, reparto del sueldo
 * por perfil, costos deportivos y humanos, y compatibilidad con partidas guardadas sin reparto.
 */
import { describe, expect, it } from 'vitest';
import {
  LOANS,
  PLAYERS,
  advanceSeason,
  createCareer,
  ffpSeasonNet,
  getLoanOfferPreview,
  getLoanOutStatus,
  idolExitHit,
  loanOutPlayer,
  loansOut,
  makePlayer,
  migrateGame,
  userClub,
  wRef,
  wageRoom,
  weeklyRecurring,
  weeklyWages,
  type Game,
  type LoanOffer,
  type Player,
} from '../engine';

/** Carrera en N5 (un descenso no termina la partida), semana 1: ventana abierta. */
const career = (seed = 21): Game => createCareer({ seed, tier: 5 });

let nextId = 900_000;

/** Suplente propio (fuera del mejor XI) al que se le dan edad y sueldo, para armar cada perfil. */
function benchPlayer(g: Game, age: number, wageRatio: number): Player {
  const u = userClub(g);
  const p = makePlayer(g, { pos: 'MED', ovr: 48, age, tier: u.tier });
  p.ovr = 48;
  p.years = 3;
  p.wage = Math.round(wRef(p.ovr) * wageRatio);
  p.id = nextId++;
  u.squad.push(p);
  return p;
}

/** Primer jugador de un perfil con interesado (la demanda es determinística por jugador y ventana). */
function withOffer(g: Game, age: number, wageRatio: number): { p: Player; offer: LoanOffer } {
  for (let salt = 0; salt < 60; salt++) {
    const p = benchPlayer(g, age, wageRatio);
    const offer = getLoanOfferPreview(g, p.id);
    if (offer) return { p, offer };
    const u = userClub(g);
    u.squad.splice(u.squad.indexOf(p), 1);
  }
  throw new Error('sin interesados en 60 intentos');
}

describe('Cesiones salientes a toda edad', () => {
  it('un mayor de 22 se cede con la ventana abierta y cupo; con la ventana cerrada o el cupo 6/6, no', () => {
    const g = career();
    const u = userClub(g);
    const { p, offer } = withOffer(g, 27, 1);
    expect(p.age).toBeGreaterThan(PLAYERS.loanOutMaxAge);
    expect(offer.profile).toBe('adulto');
    expect(loanOutPlayer(g, p.id).ok).toBe(true);
    expect(loansOut(u).some((x) => x.id === p.id)).toBe(true);
    expect(getLoanOutStatus(g, p.id).block).toBe('Ya cedido');

    // Ventana cerrada.
    const closed = career();
    const q = withOffer(closed, 27, 1).p;
    closed.week = 10;
    expect(getLoanOutStatus(closed, q.id).block).toBe('Mercado cerrado');
    expect(loanOutPlayer(closed, q.id).ok).toBe(false);

    // Cupo lleno: 6 cedidos ya afuera.
    const full = career();
    const fu = userClub(full);
    const r = withOffer(full, 27, 1).p;
    fu.loanedOut = Array.from({ length: PLAYERS.maxLoansOut }, (_, i) => ({ ...r, id: 800_000 + i }));
    expect(getLoanOutStatus(full, r.id).block).toBe(`Cupo ${PLAYERS.maxLoansOut}/${PLAYERS.maxLoansOut}`);
    expect(loanOutPlayer(full, r.id).ok).toBe(false);
  });

  it('determinismo anti-spam: la misma ventana da siempre la misma respuesta y no toca el azar de la partida', () => {
    const g = career(33);
    const u = userClub(g);
    const rngBefore = g.rng.s;
    for (const p of u.squad) {
      const a = getLoanOfferPreview(g, p.id);
      const b = getLoanOfferPreview(g, p.id);
      const c = getLoanOfferPreview(JSON.parse(JSON.stringify(g)) as Game, p.id);
      expect(b).toEqual(a);
      expect(c).toEqual(a);
    }
    expect(g.rng.s).toBe(rngBefore);
    // Dentro de la misma ventana, otra semana no cambia la respuesta.
    const p = u.squad[0] as Player;
    const w1 = getLoanOfferPreview(g, p.id);
    g.week = 3;
    expect(getLoanOfferPreview(g, p.id)).toEqual(w1);
  });

  it('reparto exacto del sueldo en los 3 perfiles y residuo real en la masa salarial semanal', () => {
    const cases: { age: number; ratio: number; profile: LoanOffer['profile'] }[] = [
      { age: 20, ratio: 0.8, profile: 'juvenil' },
      { age: 26, ratio: 1, profile: 'adulto' },
      { age: 27, ratio: 1.45, profile: 'carga' },
      { age: 32, ratio: 1.1, profile: 'carga' },
    ];
    for (const c of cases) {
      const g = career(44);
      const u = userClub(g);
      const { p, offer } = withOffer(g, c.age, c.ratio);
      expect(offer.profile).toBe(c.profile);
      const [lo, hi] = LOANS.cover[c.profile];
      expect(offer.share).toBeGreaterThanOrEqual(lo);
      expect(offer.share).toBeLessThanOrEqual(hi);
      expect(offer.coverWeekly + offer.userWeekly).toBeCloseTo(p.wage, 6);
      const before = weeklyWages(u);
      const withoutHim = weeklyWages({ ...u, squad: u.squad.filter((x) => x.id !== p.id) });
      expect(loanOutPlayer(g, p.id).ok).toBe(true);
      // Ahorra lo que cubre el destino y sigue pagando el resto cada semana (nunca gratis).
      expect(before - weeklyWages(u)).toBeCloseTo(offer.coverWeekly, 6);
      expect(weeklyWages(u) - withoutHim).toBeCloseTo(offer.userWeekly, 6);
      expect(offer.userWeekly).toBeGreaterThan(0);
    }
  });

  it('veteranos caros o en fuerte declive no tienen interesados', () => {
    const g = career(55);
    for (let salt = 0; salt < 20; salt++) {
      const old = benchPlayer(g, LOANS.strongDeclineAge, 1);
      expect(getLoanOfferPreview(g, old.id)).toBeNull();
      const toxic = benchPlayer(g, LOANS.declineAge + 1, LOANS.veteranToxicRatio + 0.3);
      expect(getLoanOfferPreview(g, toxic.id)).toBeNull();
      expect(getLoanOutStatus(g, toxic.id).block).toBe('Sin interesados');
    }
  });

  it('costos: titular → confianza del DT, mayor de 22 → moral, ídolo → mitad del golpe de venderlo', () => {
    // Titular habitual (el mejor del plantel, sin lesiones): baja la confianza del DT.
    const g = career(66);
    const u = userClub(g);
    let starterOffer: LoanOffer | null = null;
    for (const p of [...u.squad].sort((a, b) => b.ovr - a.ovr)) {
      const o = getLoanOfferPreview(g, p.id);
      if (o?.starter) {
        starterOffer = o;
        break;
      }
    }
    expect(starterOffer).not.toBeNull();
    const conf = u.manager.confidence;
    expect(loanOutPlayer(g, (starterOffer as LoanOffer).playerId).ok).toBe(true);
    expect(u.manager.confidence).toBe(Math.max(0, conf - LOANS.starterConfidenceHit));

    // Mayor de 22: baja su moral; un juvenil no.
    const g2 = career(67);
    const adult = withOffer(g2, 25, 1);
    adult.p.morale = 70;
    expect(adult.offer.moraleDrop).toBe(true);
    loanOutPlayer(g2, adult.p.id);
    expect(adult.p.morale).toBe(70 - LOANS.adultMoraleHit);
    const kid = withOffer(g2, 19, 0.8);
    kid.p.morale = 70;
    expect(kid.offer.moraleDrop).toBe(false);
    loanOutPlayer(g2, kid.p.id);
    expect(kid.p.morale).toBe(70);

    // Ídolo que quiere quedarse: la mitad del golpe a la aprobación que venderlo.
    const g3 = career(68);
    const u3 = userClub(g3);
    const idol = withOffer(g3, 26, 1).p;
    idol.isIdol = true;
    idol.seasonsAtClub = 6;
    u3.approval = 60;
    const offer = getLoanOfferPreview(g3, idol.id) as LoanOffer;
    expect(offer.idol).toBe(true);
    expect(loanOutPlayer(g3, idol.id).ok).toBe(true);
    const saleHit = Math.round(idolExitHit(idol));
    expect(60 - u3.approval).toBe(Math.round(idolExitHit(idol) * LOANS.idolApprovalShare));
    expect(60 - u3.approval).toBeLessThan(saleHit);
  });

  it('el contrato corre afuera: con 1 año restante, vence al cierre de la cesión y se va libre', () => {
    const g = career(77);
    const u = userClub(g);
    const ending = withOffer(g, 24, 1);
    ending.p.years = 1;
    const staying = withOffer(g, 21, 0.8);
    expect((getLoanOfferPreview(g, ending.p.id) as LoanOffer).contractEnds).toBe(true);
    expect(staying.offer.contractEnds).toBe(false);
    expect(loanOutPlayer(g, ending.p.id).ok).toBe(true);
    expect(loanOutPlayer(g, staying.p.id).ok).toBe(true);
    advanceSeason(g);
    expect(g.gameOver).toBeNull();
    expect(loansOut(u)).toHaveLength(0);
    expect(u.squad.some((x) => x.id === ending.p.id)).toBe(false);
    const back = u.squad.find((x) => x.id === staying.p.id) as Player;
    expect(back).toBeDefined();
    expect(back.loanCover).toBeUndefined();
  });

  it('partida vieja con cedidos sin reparto: carga y paga la mitad de siempre', () => {
    const g = career(88);
    const u = userClub(g);
    const kid = withOffer(g, 19, 0.8).p;
    // Formato anterior: cedido sin `loanCover`.
    u.squad.splice(u.squad.indexOf(kid), 1);
    kid.loanTo = g.divisions[5].find((id) => id !== u.id) as string;
    u.loanedOut = [kid];
    const raw = JSON.parse(JSON.stringify(g)) as Game;
    const loaded = migrateGame(raw);
    const lu = userClub(loaded);
    const lk = loansOut(lu)[0] as Player;
    expect(lk.loanCover).toBeUndefined();
    const withoutHim = weeklyWages({ ...lu, loanedOut: [] });
    expect(weeklyWages(lu) - withoutHim).toBeCloseTo(lk.wage * (1 - PLAYERS.loanWageShare), 6);
    expect(getLoanOutStatus(loaded, lk.id).block).toBe('Ya cedido');
    advanceSeason(loaded);
    expect(loansOut(lu)).toHaveLength(0);
    expect(lu.squad.some((x) => x.id === lk.id)).toBe(true);
  });

  it('candados: nunca deja el plantel bajo el mínimo ni al club sin arquero', () => {
    // Único arquero: bloqueado aunque haya interesados por su perfil.
    const g = career(91);
    const u = userClub(g);
    const gks = u.squad.filter((x) => x.pos === 'POR');
    for (const extra of gks.slice(1)) u.squad.splice(u.squad.indexOf(extra), 1);
    const gk = gks[0] as Player;
    expect(getLoanOutStatus(g, gk.id).block).toBe('Último arquero');
    expect(loanOutPlayer(g, gk.id).ok).toBe(false);
    expect(u.squad.some((x) => x.id === gk.id)).toBe(true);
    // Con un segundo arquero, el bloqueo desaparece.
    const second = makePlayer(g, { pos: 'POR', ovr: 45, age: 25, tier: u.tier });
    second.id = nextId++;
    u.squad.push(second);
    expect(getLoanOutStatus(g, gk.id).block).not.toBe('Último arquero');

    // Plantel en el mínimo: nadie sale cedido.
    const m = career(92);
    const mu = userClub(m);
    const keep = withOffer(m, 24, 1).p;
    while (mu.squad.length > PLAYERS.minSquad) {
      const out = mu.squad.find((x) => x.id !== keep.id && x.pos !== 'POR') as Player;
      mu.squad.splice(mu.squad.indexOf(out), 1);
    }
    expect(getLoanOutStatus(m, keep.id).block).toBe('Plantel mínimo');
    expect(loanOutPlayer(m, keep.id).ok).toBe(false);
    expect(mu.squad).toHaveLength(PLAYERS.minSquad);
  });

  it('sanidad: el destino nunca es tu club y el residuo pesa en el gasto semanal, el margen y el FFP', () => {
    for (const seed of [101, 102, 103]) {
      for (const week of [1, 4, 24, 27]) {
        const g = career(seed);
        g.week = week;
        const u = userClub(g);
        for (const p of u.squad) {
          const o = getLoanOfferPreview(g, p.id);
          if (o) expect(o.destId).not.toBe(u.id);
        }
      }
    }
    const g = career(104);
    const u = userClub(g);
    const { p, offer } = withOffer(g, 26, 1);
    const room = wageRoom(u);
    loanOutPlayer(g, p.id);
    expect(wageRoom(u) - room).toBeCloseTo(offer.coverWeekly, 6);
    // El débito semanal de sueldos (caja y FFP) incluye lo que se sigue pagando del cedido.
    const wagesBefore = u.ledger.wages ?? 0;
    const netBefore = ffpSeasonNet(u);
    const withoutHim = weeklyWages({ ...u, loanedOut: loansOut(u).filter((x) => x.id !== p.id) });
    weeklyRecurring(u, 10);
    expect((u.ledger.wages ?? 0) - wagesBefore).toBeCloseTo(withoutHim + offer.userWeekly, 6);
    const residualOff = { ...u, ledger: { ...u.ledger, wages: (u.ledger.wages ?? 0) - offer.userWeekly } };
    expect(ffpSeasonNet(residualOff) - ffpSeasonNet(u)).toBeCloseTo(offer.userWeekly, 6);
    expect(ffpSeasonNet(u)).toBeLessThan(netBefore);
  });
});

