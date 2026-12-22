/**
 * Agenda semanal del presidente (solo el club del usuario). Cada semana de la 1 a la 42 aparecen 3 acciones de un
 * catálogo de 12 y se hace una o ninguna: es opcional, nunca es un pendiente ni frena el avance. Cada una tiene un costo
 * real y su efecto depende del momento (`moment`: bien, mal o neutro); la pista trae el dato de hoy para deducirlo.
 * «Nota optimista» e «Informe del rival» son apuestas: se resuelven al jugarse el partido de liga de la semana.
 * El azar (qué se ofrece) sale de `soulRng`; nunca se consume `g.rng`. Las constantes viven en `AGENDA`.
 */
import { createRng, hashSeed, weighted, next } from './rng';
import { AGENDA, CALENDAR, FAN_MATCH, PLAYERS, TIERS } from './tiers.config';
import { clubFanCeiling, credit, debit, leagueDemand } from './economy';
import { bestXI, teamOvr, xiMorale } from './players';
import { canSpend } from './transfers';
import { remember } from './press';
import { addNews, applyManagerConfidence, clamp, club as getClub, fmtDecimal, fmtExact, fmtMoney, fmtOrdinal, positionOf, userClub, winStreak, winlessRun } from './util';
import type { AgendaId, AgendaState, Club, Game, Player, WeekReport } from './types';
import type { ActionResult } from './seasonActions';

const A = AGENDA;

/** En cuánto cae el momento de hoy para una acción. */
export type AgendaMoment = 'bien' | 'mal' | 'neutro';

export interface AgendaOption {
  id: AgendaId;
  /** Rótulo (≤ 32 caracteres). */
  label: string;
  /** Pista (≤ 90) con el dato de hoy, para deducir si conviene ahora. */
  hint: string;
  /** Costo exacto en libras (0 si no cuesta plata). */
  cost: number;
  /** Otros costos seguros, además de la plata (p. ej. «Confianza del DT»). */
  costs: string[];
  /** Lo que se puede ganar (etiquetas cualitativas). */
  effects: string[];
  /** Lo que se arriesga si el momento no es el indicado. */
  risk: string;
  /** Se resuelve al jugarse el partido de la semana. */
  bet: boolean;
  available: boolean;
  reason: string | null;
}

export interface AgendaEntry {
  id: AgendaId;
  label: string;
  text: string;
}

export interface AgendaView {
  /** ¿Se puede hacer algo esta semana? Si no, `reason` dice por qué. */
  available: boolean;
  reason: string | null;
  /** Las 3 acciones de la semana (vacío fuera de temporada). */
  options: AgendaOption[];
  /** Lo hecho esta semana (`pending`: apuesta que falta resolver). */
  done: (AgendaEntry & { pending: boolean }) | null;
  /** Última apuesta resuelta. */
  last: (AgendaEntry & { season: number; week: number }) | null;
}

/* ------------------------------------------------------------------ */
/* Contexto de la semana                                               */
/* ------------------------------------------------------------------ */
interface Rival {
  name: string;
  home: boolean;
  /** OVR propio menos el del rival, con la localía. */
  gap: number;
}

interface Ctx {
  g: Game;
  u: Club;
  /** Partidos de liga jugados. */
  played: number;
  /** Puesto (null hasta tener 5 partidos: antes la tabla no dice nada). */
  position: number | null;
  winless: number;
  streak: number;
  confidence: number;
  morale: number;
  rival: Rival | null;
  unhappy: Player | null;
  youth: Player[];
}

/** Partido de liga del club del usuario en la semana en curso (null si no hay). */
function leagueRival(g: Game, u: Club): Rival | null {
  if (g.week < CALENDAR.leagueStart || g.week > CALENDAR.leagueEnd) return null;
  const pair = (g.fixtures[u.tier][g.week - CALENDAR.leagueStart] ?? []).find(([h, a]) => h === u.id || a === u.id);
  if (!pair) return null;
  const home = pair[0] === u.id;
  const rival = getClub(g, home ? pair[1] : pair[0]);
  return { name: rival.displayName ?? rival.name, home, gap: teamOvr(u) - teamOvr(rival) + (home ? A.homeEdge : -A.homeEdge) };
}

function context(g: Game): Ctx {
  const u = userClub(g);
  const played = g.tables[u.tier]?.[u.id]?.p ?? 0;
  const own = u.squad.filter((p) => !p.loanFrom);
  return {
    g,
    u,
    played,
    position: played >= 5 ? positionOf(g, u.id) : null,
    winless: played >= 2 ? winlessRun(u) : 0,
    streak: played >= 2 ? winStreak(u) : 0,
    confidence: u.manager.confidence,
    morale: xiMorale(bestXI(u)),
    rival: leagueRival(g, u),
    unhappy: [...own].sort((a, b) => a.morale - b.morale || b.ovr - a.ovr || a.id - b.id)[0] ?? null,
    youth: own.filter((p) => p.age <= A.juveniles.maxAge),
  };
}

const rivalClass = (gap: number): string => (gap >= A.gapOvr ? 'accesible' : gap <= -A.gapOvr ? 'difícil' : 'parejo');
const runFact = (c: Ctx): string => (c.winless >= 2 ? `${c.winless} sin ganar` : c.streak >= 2 ? `${c.streak} triunfos seguidos` : 'sin racha');
/** Ocupación que pediría la tribuna hoy (demanda sobre capacidad). */
const occupancy = (u: Club): number => leagueDemand(u) / Math.max(1, u.stadium.capacity);
const fanFill = (u: Club): number => u.fanbase / Math.max(1, clubFanCeiling(u));
const pct = (v: number): string => `${fmtDecimal(v * 100, 0)} %`;
/** Devuelve la primera variante que entra en 90 caracteres (los nombres largos usan la corta). */
const fit = (...lines: string[]): string => lines.find((l) => l.length <= 90) ?? (lines[lines.length - 1] as string);

/** El juvenil con más techo (margen entre potencial y nivel). */
const prospect = (c: Ctx): Player | null =>
  [...c.youth].sort((a, b) => b.pot - b.ovr - (a.pot - a.ovr) || a.age - b.age || a.id - b.id)[0] ?? null;

/** Capitán: el titular con más partidos en el club (después, el más grande). */
const captain = (u: Club): Player | null =>
  bestXI(u)
    .map((x) => x.player)
    .filter((p): p is Player => p !== null && p.id >= 0)
    .sort((a, b) => b.careerApps - a.careerApps || b.age - a.age || a.id - b.id)[0] ?? null;

/** Ahorro posible de «Revisar los gastos» hoy (parte del ingreso anual según cómo esté la caja). */
function savingFor(c: Ctx): number {
  const rev = TIERS[c.u.tier].annualRevenue;
  const G = A.gastos;
  const share = c.u.balance < rev * G.tightBelow ? G.saveTight : c.u.balance > rev * G.richFrom ? G.saveRich : G.save;
  return Math.round(rev * share);
}

/* ------------------------------------------------------------------ */
/* Efectos                                                             */
/* ------------------------------------------------------------------ */
function addMorale(u: Club, delta: number): void {
  if (!delta) return;
  for (const p of u.squad) addPlayerMorale(p, delta);
}

function addPlayerMorale(p: Player, delta: number): void {
  p.morale = clamp(p.morale + delta, 0, 100);
  if (p.underpaid) p.morale = Math.min(p.morale, PLAYERS.morale.underpaidCap);
}

const addApproval = (u: Club, delta: number): void => {
  u.approval = clamp(u.approval + delta, 0, 100);
};

const addConfidence = (u: Club, delta: number): void => {
  applyManagerConfidence(u.manager, delta);
};

/** Suma hinchas (fracción de la hinchada) sin pasar la banda del techo. */
function addFans(u: Club, share: number): void {
  if (share > 0) u.fanbase = Math.min(u.fanbase * (1 + share), Math.max(u.fanbase, clubFanCeiling(u) * FAN_MATCH.cap));
}

/* ------------------------------------------------------------------ */
/* Catálogo                                                            */
/* ------------------------------------------------------------------ */
interface ActionDef {
  id: AgendaId;
  label: string;
  effects: string[];
  risk: string;
  costs: string[];
  bet?: boolean;
  /** Parte del ingreso anual que cuesta (ausente = sin plata). */
  cost?: number;
  /** ¿Tiene sentido hoy? Motivo si no. */
  blocked?: (c: Ctx) => string | null;
  moment: (c: Ctx) => AgendaMoment;
  hint: (c: Ctx) => string;
  /** Paga los costos no monetarios, aplica el efecto y devuelve el resultado en una línea. */
  run: (c: Ctx, m: AgendaMoment, s: AgendaState) => string;
  /** Cláusula para la memoria del periodista (sigue a «que»). */
  memo: string;
}

const noMatch = (c: Ctx): string | null => (c.rival ? null : 'No hay partido de liga esta semana.');

export const AGENDA_ACTIONS: readonly ActionDef[] = [
  {
    id: 'entreno',
    label: 'Visitar el entrenamiento',
    effects: ['Moral del plantel'],
    risk: 'Distraer al equipo o molestar al DT.',
    costs: ['Confianza del DT'],
    moment: (c) => (c.streak >= A.entreno.streak || c.confidence < A.entreno.shakyBelow ? 'mal' : c.winless >= A.entreno.winless ? 'bien' : 'neutro'),
    hint: (c) => `Anima a un equipo golpeado; ganando o con el DT flojo, molesta. Hoy: ${runFact(c)}, DT ${Math.round(c.confidence)}.`,
    run: (c, m) => {
      const E = A.entreno;
      addConfidence(c.u, -E.confidenceCost);
      if (m === 'bien') {
        addMorale(c.u, E.good);
        return 'El plantel tomó tu visita como un respaldo: sube la moral.';
      }
      if (m === 'neutro') return 'Saludaste, miraste un rato y nada cambió demasiado.';
      if (c.confidence < E.shakyBelow) addConfidence(c.u, E.shakyHit);
      if (c.streak >= E.streak) addMorale(c.u, E.bad);
      return c.streak >= E.streak ? 'La visita distrajo a un equipo que venía embalado: baja la moral.' : 'El DT sintió que lo estabas controlando: pierde confianza.';
    },
    memo: 'el presidente se apareció por el entrenamiento',
  },
  {
    id: 'capitan',
    label: 'Hablar con el capitán',
    effects: ['Moral del plantel'],
    risk: 'El vestuario lo toma como desconfianza.',
    costs: ['Confianza del DT'],
    blocked: (c) => (captain(c.u) ? null : 'No hay capitán disponible.'),
    moment: (c) => (c.morale < A.capitan.lowBelow ? 'bien' : c.morale >= A.capitan.highFrom ? 'mal' : 'neutro'),
    hint: (c) => `Levanta un vestuario caído; si están enteros, suena a desconfianza. Moral hoy: ${Math.round(c.morale)}.`,
    run: (c, m) => {
      const C = A.capitan;
      const name = captain(c.u)?.name ?? 'El capitán';
      addConfidence(c.u, -C.confidenceCost);
      if (m === 'bien') {
        addMorale(c.u, C.good);
        return `${name} llevó tu mensaje al vestuario y el ánimo levanta.`;
      }
      if (m === 'mal') {
        addMorale(c.u, C.bad);
        return `${name} no entendió la charla: el vestuario cree que dudás de ellos.`;
      }
      return `Charla correcta con ${name}, sin grandes cambios.`;
    },
    memo: 'el presidente se reunió a solas con el capitán',
  },
  {
    id: 'dt',
    label: 'Reunirte con el DT',
    effects: ['Confianza del DT'],
    risk: 'Si está seguro, lo siente como una auditoría.',
    costs: [],
    cost: A.dt.cost,
    moment: (c) => (c.confidence < A.dt.lowBelow ? 'bien' : c.confidence >= A.dt.highFrom ? 'mal' : 'neutro'),
    hint: (c) => `Le sirve a un DT golpeado; a uno seguro le suena a control. Confianza hoy: ${Math.round(c.confidence)}.`,
    run: (c, m) => {
      addConfidence(c.u, m === 'bien' ? A.dt.good : m === 'mal' ? A.dt.bad : A.dt.neutral);
      if (m === 'bien') return `${c.u.manager.name} salió de la cena con otro aire: recupera confianza.`;
      if (m === 'mal') return `${c.u.manager.name} sintió que venías a pedirle explicaciones: pierde confianza.`;
      return `Buena cena con ${c.u.manager.name}, sin novedades.`;
    },
    memo: 'el presidente se sentó a cenar con el DT',
  },
  {
    id: 'nota',
    label: 'Dar una nota optimista',
    effects: ['Aprobación', 'Moral del plantel'],
    risk: 'Si no ganan, la gente te lo cobra.',
    costs: ['Tu palabra en público'],
    bet: true,
    blocked: noMatch,
    moment: (c) => (!c.rival ? 'neutro' : c.rival.gap >= A.gapOvr ? 'bien' : c.rival.gap <= 0 ? 'mal' : 'neutro'),
    hint: (c) => {
      const r = c.rival;
      if (!r) return 'Apuesta al próximo partido: si ganan prende, si no te la cobran.';
      const where = r.home ? 'de local' : 'de visitante';
      return fit(
        `Si ganan, prende; si no, te la cobran. ${r.name}, ${where}: rival ${rivalClass(r.gap)}.`,
        `Si ganan, prende; si no, te la cobran. Toca ${where} ante un rival ${rivalClass(r.gap)}.`,
      );
    },
    run: (c, _m, s) => {
      s.pending = { id: 'nota', season: c.g.season, week: c.g.week };
      return 'Declaraste que este partido se gana. Ahora hay que jugarlo.';
    },
    memo: 'el presidente prometió en una nota que se venía un buen resultado',
  },
  {
    id: 'bajar',
    label: 'Bajar las expectativas',
    effects: ['Moral del plantel', 'Confianza del DT'],
    risk: 'Si venían bien, desinfla al equipo.',
    costs: ['Aprobación'],
    moment: (c) =>
      c.streak >= A.bajar.streak || (c.rival && c.rival.gap >= A.gapOvr) ? 'mal' : c.winless >= A.bajar.winless || (c.rival && c.rival.gap <= -A.gapOvr) ? 'bien' : 'neutro',
    hint: (c) => {
      const fact = c.winless >= 2 || c.streak >= 2 ? runFact(c) : c.rival ? `rival ${rivalClass(c.rival.gap)}` : 'sin partido de liga';
      return `Saca presión ante un rival difícil o en mala racha; si no, desinfla. Hoy: ${fact}.`;
    },
    run: (c, m) => {
      const B = A.bajar;
      addApproval(c.u, -B.approvalCost);
      if (m === 'bien') {
        addMorale(c.u, B.morale);
        addConfidence(c.u, B.confidence);
        return 'Sacaste presión en el momento justo: el plantel y el DT respiran.';
      }
      if (m === 'mal') {
        addMorale(c.u, B.badMorale);
        return 'El vestuario leyó resignación cuando venían con ganas: baja la moral.';
      }
      return 'Pediste calma. Pasó sin pena ni gloria y a la tribuna no le gustó.';
    },
    memo: 'el presidente salió a bajar las expectativas',
  },
  {
    id: 'sponsor',
    label: 'Cenar con el sponsor',
    effects: ['Ingreso del sponsor'],
    risk: 'Plata perdida y reproches en mala época.',
    costs: [],
    cost: A.sponsor.cost,
    blocked: (c) => (c.u.sponsor ? null : 'Todavía no hay sponsor principal.'),
    moment: (c) => {
      const S = A.sponsor;
      if ((c.position !== null && c.position >= S.badPosition) || c.winless >= S.winless) return 'mal';
      return (c.position !== null && c.position <= S.goodPosition) || c.streak >= S.streak ? 'bien' : 'neutro';
    },
    hint: (c) =>
      `Paga un extra si el equipo anda arriba; en mala época te lo reprochan. Hoy: ${c.position === null ? (c.winless >= 2 || c.streak >= 2 ? runFact(c) : 'sin tabla') : fmtOrdinal(c.position)}.`,
    run: (c, m) => {
      const S = A.sponsor;
      const rev = TIERS[c.u.tier].annualRevenue;
      const name = c.u.sponsor?.name ?? 'El sponsor';
      if (m === 'mal') {
        addApproval(c.u, S.badApproval);
        return `${name} pasó la noche quejándose de los resultados y la cena cayó mal en la tribuna.`;
      }
      const bonus = Math.round(rev * (m === 'bien' ? S.good : S.neutral));
      credit(c.u, 'sponsor', bonus);
      return `${name} suma ${fmtExact(bonus)} para una acción con el equipo.`;
    },
    memo: 'el presidente cenó con el sponsor',
  },
  {
    id: 'escuela',
    label: 'Visitar una escuela del barrio',
    effects: ['Aprobación', 'Hinchada'],
    risk: 'En mala racha parece circo.',
    costs: ['Moral del plantel'],
    cost: A.escuela.cost,
    moment: (c) => (c.winless >= A.escuela.winless || c.u.approval < A.escuela.lowApproval ? 'mal' : fanFill(c.u) < 1 ? 'bien' : 'neutro'),
    hint: (c) => {
      const bad = c.winless >= 2 ? `${c.winless} sin ganar` : `aprobación ${Math.round(c.u.approval)}`;
      return `Suma gente si falta llegar al techo; en malos momentos parece circo. ${pct(fanFill(c.u))}, ${bad}.`;
    },
    run: (c, m) => {
      const E = A.escuela;
      addMorale(c.u, -E.moraleCost);
      if (m === 'bien') {
        addApproval(c.u, E.approval);
        addFans(c.u, E.fans);
        return 'Los chicos se fueron con la camiseta puesta: hay hinchas nuevos en el barrio.';
      }
      if (m === 'mal') {
        addApproval(c.u, E.badApproval);
        return 'La tribuna lo vio como circo en medio del mal momento.';
      }
      return 'Linda mañana en la escuela; el barrio ya era del club.';
    },
    memo: 'el presidente llevó al plantel a una escuela del barrio',
  },
  {
    id: 'juveniles',
    label: 'Ver a los juveniles',
    effects: ['Moral de los juveniles', 'Potencial de un pibe'],
    risk: 'En mala racha la tribuna lo toma mal.',
    costs: ['Confianza del DT'],
    blocked: (c) => (c.youth.length > 0 ? null : 'No hay juveniles en el plantel.'),
    moment: (c) => (c.winless >= A.juveniles.winless ? 'mal' : c.winless < 2 ? 'bien' : 'neutro'),
    hint: (c) => `Da aire a los pibes si no hay urgencias; en mala racha cae mal. Hoy: ${runFact(c)}.`,
    run: (c, m, s) => {
      const J = A.juveniles;
      addConfidence(c.u, -J.confidenceCost);
      if (m === 'mal') {
        addApproval(c.u, J.badApproval);
        return 'Mientras el primer equipo no gana, ir a ver a los pibes cayó mal.';
      }
      for (const p of c.youth) addPlayerMorale(p, J.youthMorale);
      const kid = prospect(c);
      if (m === 'bien' && kid && s.youthSeason !== c.g.season && kid.pot - kid.ovr >= J.potGap && kid.pot < 99) {
        kid.pot++;
        s.youthSeason = c.g.season;
        return `Los juveniles se sienten mirados y ${kid.name} muestra que tiene todavía más techo.`;
      }
      return 'Los juveniles se sienten mirados: les sube la moral.';
    },
    memo: 'el presidente fue a ver a los juveniles',
  },
  {
    id: 'gastos',
    label: 'Revisar los gastos',
    effects: ['Ahorro en caja'],
    risk: 'Plantel y DT sienten el ajuste.',
    costs: ['Confianza del DT', 'Moral del plantel'],
    blocked: (c) => ((c.u.ledger.infra ?? 0) >= savingFor(c) ? null : 'Todavía no hay gastos que revisar.'),
    moment: (c) => {
      const rev = TIERS[c.u.tier].annualRevenue;
      return c.u.balance < rev * A.gastos.tightBelow ? 'bien' : c.u.balance > rev * A.gastos.richFrom ? 'mal' : 'neutro';
    },
    hint: (c) => `En aprietos se ahorra bastante; con la caja sana parece tacañería. Caja: ${fmtMoney(c.u.balance)}.`,
    run: (c, m) => {
      const G = A.gastos;
      const saving = Math.min(savingFor(c), c.u.ledger.infra ?? 0);
      addConfidence(c.u, -G.confidenceCost);
      addMorale(c.u, -G.moraleCost + (m === 'mal' ? G.badMorale : 0));
      // Es un gasto que no se hace: baja el renglón de infraestructura y queda en caja.
      debit(c.u, 'infra', -saving);
      return m === 'mal' ? `Ahorraste apenas ${fmtExact(saving)} y el plantel lo tomó como tacañería.` : `Recortaste gastos y quedan ${fmtExact(saving)} en la caja.`;
    },
    memo: 'el presidente pasó la tijera por los gastos',
  },
  {
    id: 'entradas',
    label: 'Regalar entradas a los pibes',
    effects: ['Hinchada', 'Aprobación'],
    risk: 'Con la cancha llena, los socios se enojan.',
    costs: [],
    cost: A.entradas.cost,
    blocked: (c) => (c.rival?.home ? null : 'Esta semana no se juega la liga en casa.'),
    moment: (c) => {
      const o = occupancy(c.u);
      return o >= A.entradas.fullFrom ? 'mal' : o < A.entradas.emptyBelow ? 'bien' : 'neutro';
    },
    hint: (c) => `Llena huecos y suma hinchas; con la cancha llena enoja a los socios. Ocupación: ${pct(Math.min(1, occupancy(c.u)))}.`,
    run: (c, m) => {
      const E = A.entradas;
      if (m === 'mal') {
        addApproval(c.u, E.badApproval);
        return 'No había lugar: los de siempre se quedaron afuera y protestan.';
      }
      addFans(c.u, m === 'bien' ? E.fans : E.neutralFans);
      if (m === 'bien') addApproval(c.u, E.approval);
      return m === 'bien' ? 'Las tribunas vacías se llenaron de chicos del barrio: el club suma hinchas.' : 'Entraron algunos chicos más; casi no quedaba lugar.';
    },
    memo: 'el presidente abrió la cancha a los pibes del barrio',
  },
  {
    id: 'descontento',
    label: 'Charlar con el más descontento',
    effects: ['Moral del jugador'],
    risk: 'Si no hay problema, se inventa uno.',
    costs: ['Confianza del DT'],
    blocked: (c) => (c.unhappy ? null : 'No hay plantel.'),
    moment: (c) => {
      const p = c.unhappy;
      return !p ? 'neutro' : p.morale < A.descontento.lowBelow || p.wantsOut ? 'bien' : p.morale >= A.descontento.fineFrom ? 'mal' : 'neutro';
    },
    hint: (c) => {
      const p = c.unhappy;
      if (!p) return 'Calma a quien la está pasando mal; si no hay drama, genera ruido.';
      const fact = `moral ${Math.round(p.morale)}${p.wantsOut ? ', quiere irse' : ''}`;
      return fit(`Calma a quien la pasa mal; sin drama, genera ruido. ${p.name}: ${fact}.`, `Calma a quien la pasa mal; sin drama, genera ruido. El más bajo: ${fact}.`);
    },
    run: (c, m) => {
      const D = A.descontento;
      const p = c.unhappy as Player;
      addConfidence(c.u, -D.confidenceCost);
      if (m === 'mal') {
        addMorale(c.u, D.bad);
        return `${p.name} no tenía ningún problema y en el vestuario se preguntan qué pasa.`;
      }
      addPlayerMorale(p, m === 'bien' ? D.good : D.neutral);
      return m === 'bien' ? `${p.name} necesitaba que lo escucharan: le vuelve el ánimo.` : `${p.name} agradeció la charla; mejora un poco.`;
    },
    memo: 'el presidente se encerró a hablar con un jugador descontento',
  },
  {
    id: 'informe',
    label: 'Pedir un informe del rival',
    effects: ['Moral antes del partido'],
    risk: 'Contra un rival flojo, el DT se ofende.',
    costs: [],
    cost: A.informe.cost,
    bet: true,
    blocked: noMatch,
    moment: (c) => (!c.rival ? 'neutro' : c.rival.gap <= 0 ? 'bien' : c.rival.gap >= A.informe.badGap ? 'mal' : 'neutro'),
    hint: (c) => {
      const r = c.rival;
      if (!r) return 'Ayuda ante un rival parejo o mejor; contra uno flojo, el DT lo toma mal.';
      return fit(
        `Ayuda ante un rival parejo o mejor; con uno flojo ofende al DT. ${r.name}: ${rivalClass(r.gap)}.`,
        `Ayuda ante un rival parejo o mejor; con uno flojo ofende al DT. Hoy: ${rivalClass(r.gap)}.`,
      );
    },
    run: (c, m, s) => {
      const I = A.informe;
      if (m === 'mal') {
        addConfidence(c.u, I.badConfidence);
        return `${c.u.manager.name} no necesitaba un informe de ese rival y lo tomó como desconfianza.`;
      }
      addMorale(c.u, m === 'bien' ? I.morale : I.neutralMorale);
      s.pending = { id: 'informe', season: c.g.season, week: c.g.week };
      return 'El plantel repasó el informe y sale a la cancha sabiendo a qué se enfrenta.';
    },
    memo: 'el presidente encargó un informe del rival',
  },
];

const BY_ID = new Map<AgendaId, ActionDef>(AGENDA_ACTIONS.map((a) => [a.id, a]));
export const isAgendaId = (v: unknown): v is AgendaId => typeof v === 'string' && BY_ID.has(v as AgendaId);

/* ------------------------------------------------------------------ */
/* Semana                                                              */
/* ------------------------------------------------------------------ */
const weekIndex = (season: number, week: number): number => season * CALENDAR.weeks + week;
const inSeason = (g: Game): boolean => !g.gameOver && !g.closing && g.week >= 1 && g.week <= A.lastWeek;

/** Las acciones de la semana: sorteo sin repetición con `soulRng`, con más peso a las que vienen al caso. */
function pickOffer(c: Ctx): AgendaId[] {
  const used = c.g.soul.agenda?.used ?? {};
  const now = weekIndex(c.g.season, c.g.week);
  const pool = AGENDA_ACTIONS.filter((a) => {
    const last = used[a.id];
    return (last === undefined || now - last > A.cooldown) && !a.blocked?.(c);
  }).map((a) => [a, a.moment(c) === 'neutro' ? 1 : A.relevantWeight] as [ActionDef, number]);
  const rng = createRng(hashSeed(c.g.seed, c.g.season, c.g.week, 'agenda'));
  // Primer paso descartado: separa esta secuencia de otras sub-semillas de la semana.
  next(rng);
  const out: AgendaId[] = [];
  while (out.length < A.perWeek && pool.length > 0) {
    const a = weighted(rng, pool);
    out.push(a.id);
    pool.splice(
      pool.findIndex(([x]) => x === a),
      1,
    );
  }
  return out;
}

/** La oferta guardada de esta semana, si la hay. */
const storedOffer = (g: Game): AgendaId[] | null => {
  const s = g.soul.agenda;
  return s && s.season === g.season && s.week === g.week && s.offer.length > 0 ? s.offer : null;
};

const doneThisWeek = (g: Game): AgendaState['done'] | null => {
  const d = g.soul.agenda?.done;
  return d && d.season === g.season && d.week === g.week ? d : null;
};

function costOf(a: ActionDef, u: Club): number {
  return a.cost ? Math.round(TIERS[u.tier].annualRevenue * a.cost) : 0;
}

/** Motivo por el que una acción ofrecida no se puede hacer ahora (null si se puede). */
function optionBlock(a: ActionDef, c: Ctx): string | null {
  const last = c.g.soul.agenda?.used[a.id];
  if (last !== undefined && weekIndex(c.g.season, c.g.week) - last <= A.cooldown) return 'Ya lo hiciste hace poco.';
  const why = a.blocked?.(c);
  if (why) return why;
  const cost = costOf(a, c.u);
  return cost > 0 && !canSpend(c.u, cost) ? 'No hay caja: superaría el piso de gasto.' : null;
}

/** Selector de la agenda (puro). */
export function getAgenda(g: Game): AgendaView {
  const s = g.soul.agenda;
  const d = doneThisWeek(g);
  const done = d ? { id: d.id, label: BY_ID.get(d.id)?.label ?? '', text: d.text, pending: s?.pending?.id === d.id && s.pending.week === d.week && s.pending.season === d.season } : null;
  const last = s?.last ? { ...s.last, label: BY_ID.get(s.last.id)?.label ?? '' } : null;
  if (!inSeason(g)) {
    const reason = g.gameOver ? 'La partida terminó.' : g.closing ? 'La temporada está cerrando.' : 'La agenda vuelve la temporada que viene.';
    return { available: false, reason, options: [], done, last };
  }
  const c = context(g);
  const offer = storedOffer(g) ?? pickOffer(c);
  const options = offer.map((id) => {
    const a = BY_ID.get(id) as ActionDef;
    const reason = d ? 'Ya hiciste tu jugada de la semana.' : optionBlock(a, c);
    return {
      id,
      label: a.label,
      hint: a.hint(c),
      cost: costOf(a, c.u),
      costs: [...a.costs],
      effects: [...a.effects],
      risk: a.risk,
      bet: a.bet === true,
      available: reason === null,
      reason,
    };
  });
  const usable = options.some((o) => o.available);
  const reason = d ? 'Ya hiciste tu jugada de la semana.' : usable ? null : 'Nada para hacer esta semana.';
  return { available: usable, reason, options, done, last };
}

const state = (g: Game): AgendaState => (g.soul.agenda ??= { season: g.season, week: g.week, offer: [], used: {} });

/** Hook de `advanceWeek` al empezar la semana: fija la oferta para que no cambie con lo que se decida durante la semana. */
export function agendaOffer(g: Game): void {
  if (!inSeason(g)) return;
  const offer = pickOffer(context(g));
  const s = state(g);
  s.season = g.season;
  s.week = g.week;
  s.offer = offer;
}

/** Guarda el recuerdo para el periodista, sin que la agenda tape lo demás (`AGENDA.memoryKeep`). */
function note(g: Game, text: string): void {
  remember(g, 'agenda', text);
  const mem = g.soul.memory ?? [];
  const mine = mem.filter((m) => m.kind === 'agenda');
  for (const old of mine.slice(0, Math.max(0, mine.length - A.memoryKeep))) mem.splice(mem.indexOf(old), 1);
}

/** Hace una de las acciones de la semana. Una por semana. */
export function doAgenda(g: Game, id: AgendaId): ActionResult {
  const view = getAgenda(g);
  if (view.done) return { ok: false, message: 'Ya hiciste tu jugada de la semana.' };
  const o = view.options.find((x) => x.id === id);
  if (!o) return { ok: false, message: view.reason ?? 'Esa acción no está en la agenda de esta semana.' };
  if (!o.available) return { ok: false, message: o.reason ?? 'No disponible ahora.' };
  const a = BY_ID.get(id) as ActionDef;
  const c = context(g);
  const moment = a.moment(c);
  const s = state(g);
  s.season = g.season;
  s.week = g.week;
  s.offer = view.options.map((x) => x.id);
  if (o.cost > 0) debit(c.u, id === 'entradas' ? 'campaign' : 'infra', o.cost);
  const text = a.run(c, moment, s);
  s.used[id] = weekIndex(g.season, g.week);
  s.done = { season: g.season, week: g.week, id, text };
  note(g, a.memo);
  return { ok: true, message: text };
}

/** Hook de `advanceWeek` tras los partidos: resuelve la apuesta de la semana con el partido de liga del usuario. */
export function agendaMatch(g: Game, report: WeekReport): void {
  const s = g.soul.agenda;
  const bet = s?.pending;
  if (!s || !bet) return;
  delete s.pending;
  if (bet.season !== g.season || bet.week !== g.week) return;
  const u = userClub(g);
  const m = report.matches.find((x) => x.comp === 'Liga' && (x.home === u.id || x.away === u.id));
  if (!m) return;
  const home = m.home === u.id;
  const rival = getClub(g, home ? m.away : m.home);
  const gf = home ? m.hg : m.ag;
  const ga = home ? m.ag : m.hg;
  const name = rival.displayName ?? rival.name;
  const score = `${gf}–${ga} ante ${name}`;
  let text: string;
  if (bet.id === 'nota') {
    const out = gf > ga ? A.nota.win : gf === ga ? A.nota.draw : A.nota.loss;
    addApproval(u, out.approval);
    addMorale(u, out.morale);
    text =
      gf > ga
        ? `Tu nota optimista salió bien: ${score}. La tribuna y el vestuario se prenden.`
        : gf === ga
          ? `Prometiste un buen resultado y fue empate ${score}: la gente te lo recuerda.`
          : `Tu nota optimista envejeció mal: derrota ${score}. La tribuna te lo cobra.`;
  } else {
    if (gf >= ga) addConfidence(u, A.informe.confidence);
    text =
      gf >= ga
        ? `El informe sirvió: ${score} y el DT agradece la ayuda.`
        : `El informe no alcanzó: derrota ${score}.`;
  }
  s.last = { season: bet.season, week: bet.week, id: bet.id, text };
  if (s.done && s.done.season === bet.season && s.done.week === bet.week) s.done.text = text;
  addNews(g, text);
}
