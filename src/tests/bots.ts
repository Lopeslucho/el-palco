/**
 * Bots headless para los tests de balance. Solo usan acciones públicas del presidente.
 */
import {
  advanceWeek,
  balancedDilemmaOption,
  idolWantsToStay,
  sustainableWage,
  bestXI,
  courseCost,
  createCareer,
  clubDebtCap,
  positionOf,
  resolveDecision,
  sendManagerToCourse,
  setBudgets,
  setDirective,
  setPricing,
  setWindowBudget,
  confirmPricing,
  getWindowBudgetOptions,
  standardBudgetTier,
  windowBudgetPending,
  type BudgetTier,
  squadValue,
  startWorks,
  upgradeFacility,
  getFacilityQuotes,
  startExpansion,
  getExpansionQuotes,
  improvePlayerContract,
  demandedWage,
  wRef,
  releasePlayer,
  loanOutPlayer,
  loanOutCount,
  severanceCost,
  weeklyWages,
  takeLoan,
  isOversized,
  setTransferListed,
  PLAYERS,
  TIERS,
  CALENDAR,
  userClub,
  valueOf,
  worksQuote,
  type CareerOptions,
  type Club,
  type Decision,
  type Game,
  type Tier,
} from '../engine';

export type BotName = 'competente' | 'cero' | 'arbitraje' | 'lowball' | 'justo';

export interface BotPolicy {
  name: BotName;
  week(g: Game): void;
  decide(g: Game, d: Decision): string;
}

const starters = (c: Club): Set<number> => new Set(bestXI(c).map((x) => x.player?.id ?? -1));

function budgetWage(c: Club, aggressive: number): number {
  // Disciplina de caja: en rojo recorta, con colchón se estira y gasta parte del superávit.
  const rev = TIERS[c.tier].annualRevenue;
  if (c.balance < 0) return sustainableWage(c, 0.8, 0);
  if (c.balance < rev * 0.1) return sustainableWage(c, 0.9, 0);
  return c.balance < rev * 0.3 ? sustainableWage(c, 0.97, 0) : sustainableWage(c, aggressive, 0.3);
}

/** Fija el escalón de presupuesto de la ventana (Sem 1 y 24); si no alcanza la caja, el estándar. */
function chooseWindowBudget(g: Game, tier: BudgetTier | null): void {
  if (tier === null || !windowBudgetPending(g)) return;
  if (!setWindowBudget(g, tier).ok) setWindowBudget(g, standardBudgetTier(g));
}

/**
 * Traduce el dinero que el bot quiere arriesgar en la ventana al escalón más alto disponible que entra en él, contando
 * el techo de traspasos MÁS una temporada del margen de sueldos que habilita (un dueño sensato no firma sueldos que no
 * puede cubrir con su caja).
 */
function budgetTierFor(g: Game, wanted: number): BudgetTier | null {
  // Sin traspasos pagos (N6–N5) el monto es £0 en todos los escalones: el bot no elige y rige el estándar automático.
  const c = userClub(g);
  if (!TIERS[c.tier].paidTransfers) return null;
  const wages = weeklyWages(c);
  const cost = (o: { amount: number; wageCap: number }) => o.amount + Math.max(0, o.wageCap - wages) * CALENDAR.weeks;
  const opts = getWindowBudgetOptions(g).filter((o) => o.available && cost(o) <= Math.max(0, wanted));
  return opts.length ? (opts[opts.length - 1] as { tier: BudgetTier }).tier : 'Austeridad';
}

function preseason(
  g: Game,
  c: Club,
  opts: { course: boolean; works: boolean; aggressive: number; transferShare: number; pricing?: readonly [number, number] },
): void {
  if (g.week !== 1) return;
  const [p, d] = opts.pricing ?? [1, 0.1];
  setPricing(g, p, d);
  if (opts.course && c.balance > courseCost(c) * 3) sendManagerToCourse(g);
  setBudgets(g, Math.max(0, c.balance * opts.transferShare), budgetWage(c, opts.aggressive));
  // Como el humano: primero vende los abonos y recién después elige el presupuesto del DT.
  if (!g.preseason.pricingDone) confirmPricing(g);
  chooseWindowBudget(g, budgetTierFor(g, c.balance * opts.transferShare));
  if (opts.works) {
    const academy = worksQuote(c, 'academy');
    const cushion = TIERS[c.tier].annualRevenue * 0.15;
    if (academy.available && c.balance - academy.cost > cushion * 1.5) startWorks(g, 'academy');
    const comfort = worksQuote(c, 'comfort');
    if (comfort.available && c.balance > Math.max(comfort.cost * 3, TIERS[c.tier].annualRevenue * 0.4)) startWorks(g, 'comfort');
  }
}

/**
 * Caja acumulada en N2–N1 (más de 1,2 veces el ingreso anual): en la pretemporada invierte hasta un tercio del excedente
 * en lo que más rinde: museo y accesos si se recuperan, después entrenamiento y médica, y la cantera de élite.
 */
function spendSurplus(g: Game, c: Club): void {
  const rev = TIERS[c.tier].annualRevenue;
  if (g.week !== 1 || c.tier > 2 || c.balance < rev * 1.2) return;
  let room = (c.balance - rev * 0.8) / 3;
  const order = ['museum', 'parking', 'training', 'medical'] as const;
  for (const kind of order) {
    const q = getFacilityQuotes(g).find((x) => x.kind === kind);
    if (!q || !q.available || q.cost > room) continue;
    if (q.sporting ? q.level >= 6 : q.paybackSeasons === null) continue;
    if (upgradeFacility(g, kind).ok) room -= q.cost;
  }
  const academy = worksQuote(c, 'academy');
  if (academy.available && academy.cost <= room && !c.stadium.works.some((w) => w.kind === 'academy')) startWorks(g, 'academy');
}

/**
 * Masa salarial por encima de lo sostenible (típico tras un descenso): rescinde a los más caros que no son clave.
 * Rescindir cuesta el 60 % de lo que resta, así que conviene aunque la caja esté en rojo, mientras no acerque el tope.
 */
function trimWages(g: Game, c: Club): void {
  const target = sustainableWage(c, 1, 0) * 1.1;
  const keep = new Set([...c.squad].sort((a, b) => b.ovr - a.ovr).slice(0, 11).map((p) => p.id));
  const cands = c.squad.filter((p) => !keep.has(p.id) && !p.loanFrom && !idolWantsToStay(p)).sort((a, b) => b.wage - a.wage);
  for (const p of cands) {
    if (weeklyWages(c) <= target || c.squad.length <= 18) break;
    if (c.balance - severanceCost(p, g.week) < -clubDebtCap(c) * 0.6) continue;
    releasePlayer(g, p.id);
  }
}

/**
 * Deja lugar para los pedidos del DT: primero cede juveniles suplentes (no ocupan cupo y siguen creciendo);
 * después rescinde a los suplentes más flojos, sin pagar contratos que vencen esta misma temporada.
 */
function pruneSquad(g: Game, c: Club, keepSize: number): void {
  const xi = starters(c);
  const spare = (): typeof c.squad =>
    c.squad
      .filter((p) => !xi.has(p.id) && !p.loanFrom && !idolWantsToStay(p) && !(p.pos === 'POR' && c.squad.filter((x) => x.pos === 'POR').length <= 2))
      .sort((a, b) => a.ovr - b.ovr || b.age - a.age);
  for (const p of spare()) {
    if (c.squad.length <= keepSize || loanOutCount(c) >= PLAYERS.maxLoansOut) break;
    if (p.age <= PLAYERS.loanOutMaxAge && p.years > 1) loanOutPlayer(g, p.id);
  }
  for (const p of spare()) {
    if (c.squad.length <= keepSize) break;
    if (p.years <= 1) continue;
    if (severanceCost(p, g.week) > Math.max(0, c.balance) * 0.25) continue;
    releasePlayer(g, p.id);
  }
}

/**
 * Tras un descenso con masa salarial alta: pone en venta a los sobredimensionados (los más caros primero)
 * hasta que lo que queda entre en lo sostenible; las ofertas de liquidación garantizada se aceptan.
 */
function liquidate(g: Game, c: Club): void {
  const target = sustainableWage(c, 1, 0) * 1.05;
  let projected = weeklyWages(c) - c.squad.filter((p) => p.transferListed).reduce((s, p) => s + p.wage, 0);
  // Los ídolos que quieren quedarse van últimos: venderlos castiga a la hinchada.
  const over = c.squad
    .filter((p) => !p.loanFrom && !p.transferListed && isOversized(c, p))
    .sort((a, b) => Number(idolWantsToStay(a)) - Number(idolWantsToStay(b)) || b.wage - a.wage);
  for (const p of over) {
    if (projected <= target) break;
    setTransferListed(g, p.id, true);
    projected -= p.wage;
  }
}

/** Sube el sueldo a titulares mal pagos (juveniles que crecieron), solo si entra en el presupuesto. */
function fixUnderpaid(g: Game, c: Club): void {
  const xi = starters(c);
  const cap = budgetWage(c, 1.02);
  const cands = c.squad.filter((p) => !p.loanFrom && xi.has(p.id) && p.wage < wRef(p.ovr) * 0.75).sort((a, b) => b.ovr - a.ovr);
  for (const p of cands) {
    // Solo mejora si el aumento entra en el presupuesto salarial.
    if (weeklyWages(c) + demandedWage(p, c) - p.wage > cap) continue;
    improvePlayerContract(g, p.id);
  }
}

/** Amplía tribunas cuando la demanda roza la capacidad (Fase 2: por tamaño; con préstamo si hace falta). */
function expandIfNeeded(g: Game, c: Club): void {
  if (c.stadium.works.some((w) => w.kind === 'capacity')) return;
  const ratio = c.fanbase / Math.max(1, c.stadium.capacity);
  if (ratio < 0.92) return;
  const size = ratio > 1.4 ? 'grande' : ratio > 1.1 ? 'mediana' : 'chica';
  const q = getExpansionQuotes(g).find((x) => x.size === size);
  if (!q) return;
  const cushion = TIERS[c.tier].annualRevenue * 0.1;
  if (c.balance - q.cost < cushion && c.balance > 0 && TIERS[c.tier].bankLoans) takeLoan(g, q.cost);
  if (c.balance - q.cost > (g.week <= 4 ? cushion : 0)) startExpansion(g, size);
}

function sponsorChoice(d: Extract<Decision, { kind: 'sponsor' }>): string {
  const i = d.offers.findIndex((o) => o.kind === 'high1');
  return String(i < 0 ? 1 : i);
}

/**
 * Plan de renovaciones: ordena a los que vencen por OVR y renueva mientras la masa
 * comprometida para la temporada próxima entre en el presupuesto (deja aire para fichar).
 */
function renewChoice(g: Game, d: Extract<Decision, { kind: 'renewal' }>): string {
  const c = userClub(g);
  const p = c.squad.find((x) => x.id === d.playerId);
  if (!p || p.noRenew) return 'release';
  // Criterio con los ídolos: dejar ir a uno que quiere seguir castiga fuerte a la hinchada. Se lo renueva
  // hasta el retiro (que habilita el homenaje). Si la masa salarial ya ahoga al club, se lo renueva igual y
  // se ajusta con otros: un ídolo perdido cuesta más aprobación (y caja, por boicot) que su sueldo.
  if (idolWantsToStay(p)) return 'renew';
  if (p.age > 32) return 'release';
  const pending = new Set(g.decisions.filter((x) => x.kind === 'renewal').map((x) => (x as Extract<Decision, { kind: 'renewal' }>).playerId));
  pending.add(p.id);
  const committed = c.squad.filter((x) => x.years > 1 && !x.loanFrom).reduce((s2, x) => s2 + x.wage, 0);
  // Si pelea el ascenso, planifica con el presupuesto de la división de arriba.
  const pos = positionOf(g, c.id);
  const budget = sustainableWage(c, 1, 0) * 0.9 * (c.tier > 1 && pos <= 2 ? 1.3 : 1);
  const queue = c.squad
    .filter((x) => pending.has(x.id) && !x.noRenew && x.age <= 32)
    .sort((a, b) => b.ovr - a.ovr);
  let sum = committed;
  for (const x of queue) {
    const ask = x.wage * 1.05;
    if (sum + ask > budget) continue;
    sum += ask;
    // Las opciones de la tarjeta son las nuevas (1/2/3 años, rebaja); el bot sigue eligiendo lo de siempre: renewCut en N4–N1, renew en N6–N5.
    if (x.id === p.id) return TIERS[c.tier].paidTransfers ? 'renewCut' : 'renew';
  }
  return 'release';
}

export const competent: BotPolicy = {
  name: 'competente',
  week(g) {
    const c = userClub(g);
    if (g.week === 1 || g.week === 24) fixUnderpaid(g, c);
    if (g.week === 1 || g.week === 24) trimWages(g, c);
    if (g.week === 1 || g.week === 24) pruneSquad(g, c, 22);
    if (g.week === 1) {
      // Recién llegado a una división con bancos y sin caja: préstamo para reforzarse.
      const rev = TIERS[c.tier].annualRevenue;
      const justPromoted = g.history.at(-1)?.promoted === true;
      if (justPromoted && TIERS[c.tier].bankLoans && c.loans.length === 0 && c.balance < rev * 0.2 && c.balance > 0) takeLoan(g, rev * 0.15);
    }
    if (g.week <= 4 && g.history.at(-1)?.relegated === true && TIERS[Math.max(1, c.tier - 1) as Tier].paidTransfers) liquidate(g, c);
    // Cerrada la ventana de verano, nada queda en venta (si no, las ofertas normales se llevarían titulares).
    if (g.week === 5) for (const p of c.squad) if (p.transferListed) setTransferListed(g, p.id, false);
    preseason(g, c, { course: true, works: true, aggressive: 1.02, transferShare: c.balance > 0 ? 0.8 : 0 });
    spendSurplus(g, c);
    expandIfNeeded(g, c);
    // Cantera en el ascenso amateur; en el profesionalismo, perfil equilibrado (los veteranos se deprecian rápido).
    setDirective(g, TIERS[c.tier].paidTransfers ? 'Equilibrado' : 'Formar y Vender');
    if (g.week === 24) {
      // Con descensos duros, peleando abajo no se compromete más masa salarial: se cuida la caja para sobrevivir.
      if (positionOf(g, c.id) >= 15) setBudgets(g, 0, Math.min(budgetWage(c, 1.02), weeklyWages(c)));
      else setBudgets(g, Math.max(0, c.balance * 0.7), budgetWage(c, 1.02));
      chooseWindowBudget(g, positionOf(g, c.id) >= 15 ? 'Austeridad' : budgetTierFor(g, c.balance * 0.7));
    }
  },
  decide(g, d) {
    const c = userClub(g);
    switch (d.kind) {
      case 'sponsor':
        return sponsorChoice(d);
      case 'naming':
        return 'accept';
      case 'proposal':
        return 'approve';
      case 'bid': {
        const p = c.squad.find((x) => x.id === d.bid.playerId);
        if (!p) return 'reject';
        // Liquidación de un jugador puesto en venta.
        if (p.transferListed && isOversized(c, p)) return 'accept';
        // A un ídolo que quiere quedarse no se lo vende (la hinchada no lo perdona), salvo que la masa salarial ahogue.
        const choked = weeklyWages(c) > sustainableWage(c, 1, 0) * 1.3;
        if (idolWantsToStay(p) && !choked) return 'reject';
        // Venta de emergencia: si la masa salarial ahoga al club, se vende al precio de mercado.
        const choking = weeklyWages(c) > sustainableWage(c, 1, 0) * 1.15;
        if (choking && d.bid.amount >= valueOf(p, c) * 0.85) return 'accept';
        // Vende a precio de mercado todo lo que no sea de los 5 mejores.
        const top5 = new Set([...c.squad].sort((a, b) => b.ovr - a.ovr).slice(0, 5).map((x) => x.id));
        if (!top5.has(p.id) && d.bid.amount >= valueOf(p, c)) return 'accept';
        return d.bid.amount >= valueOf(p, c) * 1.25 && !starters(c).has(p.id) ? 'accept' : 'reject';
      }
      case 'renewal':
        return renewChoice(g, d);
      case 'dilemma':
        return balancedDilemmaOption(d);
      default:
        // Clásico, robo de DT y elección de DT: la opción por defecto (equilibrada).
        return d.defaultOption;
    }
  },
};

/** Igual que el competente pero sin cursos ni obras: referencia de sueldos justos. */
/** Bot justo con un precio de entrada y descuento de abono propios (los fija antes de vender los abonos). */
export function fairWithPricing(p: number, d: number): BotPolicy {
  return {
    ...fair,
    week(g) {
      preseason(g, userClub(g), { course: false, works: false, aggressive: 1, transferShare: 0.5, pricing: [p, d] });
      setDirective(g, 'Equilibrado');
    },
  };
}

export const fair: BotPolicy = {
  name: 'justo',
  week(g) {
    const c = userClub(g);
    preseason(g, c, { course: false, works: false, aggressive: 1, transferShare: 0.5 });
    setDirective(g, 'Equilibrado');
  },
  decide(g, d) {
    if (d.kind === 'sponsor') return '1';
    if (d.kind === 'naming') return 'accept';
    if (d.kind === 'proposal') return 'approve';
    if (d.kind === 'bid') return 'reject';
    if (d.kind === 'renewal') return renewChoice(g, d);
    if (d.kind === 'dilemma') return balancedDilemmaOption(d);
    return d.defaultOption;
  },
};

/** Paga 65 % de W_ref: renovaciones a la baja, presupuesto salarial al 65 % y contraoferta todo. */
export const lowball: BotPolicy = {
  name: 'lowball',
  week(g) {
    fair.week(g);
    const c = userClub(g);
    if (g.week === 1 || g.week === 24) setBudgets(g, c.transferBudget, budgetWage(c, 1) * 0.65);
  },
  decide(g, d) {
    if (d.kind === 'renewal') {
      const c = userClub(g);
      const p = c.squad.find((x) => x.id === d.playerId);
      return p && !p.noRenew ? 'lowball' : 'release';
    }
    if (d.kind === 'proposal') return d.proposal.round < 2 ? 'counter' : 'veto';
    return fair.decide(g, d);
  },
};

/** Presupuesto £0: no gasta en fichajes, solo libres sin prima. */
export const zero: BotPolicy = {
  name: 'cero',
  week(g) {
    const c = userClub(g);
    if (g.week === 1) {
      setPricing(g, 1, 0.1);
      setBudgets(g, 0, budgetWage(c, 1));
      if (!g.preseason.pricingDone) confirmPricing(g);
    }
    chooseWindowBudget(g, 'Austeridad');
    setDirective(g, 'Equilibrado');
  },
  decide(g, d) {
    // Solo agentes libres sin prima (las cesiones de Austeridad tampoco: el bot £0 no suma sueldos de afuera).
    if (d.kind === 'proposal') return d.proposal.kind === 'free' && d.proposal.fee === 0 && d.proposal.signingBonus === 0 ? 'approve' : 'veto';
    if (d.kind === 'bid') return 'reject';
    return fair.decide(g, d);
  },
};

/** Arbitraje: compra jóvenes con potencial y los revende con ganancia. */
export const arbitrage: BotPolicy = {
  name: 'arbitraje',
  week(g) {
    const c = userClub(g);
    preseason(g, c, { course: true, works: false, aggressive: 1, transferShare: 0.8 });
    if (g.week === 24) {
      setBudgets(g, Math.max(0, c.balance * 0.7), budgetWage(c, 1));
      chooseWindowBudget(g, budgetTierFor(g, c.balance * 0.7));
    }
    setDirective(g, 'Formar y Vender');
  },
  decide(g, d) {
    const c = userClub(g);
    if (d.kind === 'proposal') return 'approve';
    if (d.kind === 'bid') {
      const p = c.squad.find((x) => x.id === d.bid.playerId);
      if (!p) return 'reject';
      const profit = p.paid > 0 && d.bid.amount >= p.paid * 1.3;
      const peak = p.age >= 25 && d.bid.amount >= valueOf(p, c) * 1.1;
      return profit || peak ? 'accept' : 'reject';
    }
    return competent.decide(g, d);
  },
};

export const BOTS = { competent, fair, lowball, zero, arbitrage };

/** Juega una semana con el bot: decide todo lo pendiente y avanza. */
export function botWeek(g: Game, bot: BotPolicy): void {
  bot.week(g);
  // Un pedido del DT que no se pudo concretar queda pendiente: se intenta una sola vez por semana (y por ronda de
  // negociación), así un 25/25 o un tope de sueldos no genera un bucle ni traba el resto de las decisiones.
  const tried = new Set<string>();
  const keyOf = (d: Decision): string => `${d.id}:${d.kind === 'proposal' ? d.proposal.round : 0}`;
  for (let guard = 0; guard < 50; guard++) {
    const d = g.decisions.find((x) => !tried.has(keyOf(x)));
    if (!d) break;
    tried.add(keyOf(d));
    resolveDecision(g, d.id, bot.decide(g, d));
  }
  advanceWeek(g, { auto: true });
}

export function botSeason(g: Game, bot: BotPolicy): void {
  const s = g.season;
  while (!g.gameOver && g.season === s) botWeek(g, bot);
}

export function netWorth(g: Game): number {
  const c = userClub(g);
  return c.balance + squadValue(c) - c.loans.reduce((s, l) => s + l.weekly * l.weeksLeft, 0);
}

export function newBotCareer(opts: CareerOptions): Game {
  return createCareer(opts);
}

export const solvent = (c: Club): boolean => c.balance >= -clubDebtCap(c) && c.adminWeeksLeft === null;

export { positionOf };
