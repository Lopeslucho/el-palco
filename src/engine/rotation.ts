/**
 * Cansancio y rotación: el pedido del presidente al DT y la alineación de la Copa Nacional (solo el usuario; el
 * cansancio en sí rige para todos los clubes, ver `load.ts`). Nada usa azar.
 */
import { loadOf, loadPenalty } from './load';
import { bestXI, usualXI, xiOvr, type XISlot } from './players';
import type { ActionResult } from './seasonActions';
import { CALENDAR, LOAD, SQUAD } from './tiers.config';
import type { Club, CupLineup, Decision, Game, Player, Pos, Rotation } from './types';
import { addDecision, applyManagerConfidence, clamp, club as getClub, userClub } from './util';

export const CUP_ROUNDS = ['Primera ronda', 'Segunda ronda', 'Tercera ronda', 'Octavos de final', 'Cuartos de final', 'Semifinal', 'Final'];

export const ROTATION_LABEL: Record<Rotation, string> = { titulares: 'Siempre los mejores', equilibrado: 'Equilibrado', cuidar: 'Cuidar a los titulares' };

const ROTATION_TEXT: Record<Rotation, string> = {
  titulares: 'Juega el que más rinde hoy: el once más fuerte, con bastantes más lesiones.',
  equilibrado: 'El DT da descanso cuando el suplente está cerca del nivel del titular.',
  cuidar: 'Más descansos y prácticas livianas: menos lesiones, a cambio de un once algo más débil.',
};

const ROTATIONS = Object.keys(LOAD.rotation.options) as Rotation[];

/* ------------------------------------------------------------------ */
/* Once de cada partido                                                */
/* ------------------------------------------------------------------ */
/** Equipo de suplentes y juveniles: los habituales solo entran si no hay nadie más en el puesto. */
export function benchXI(c: Club): XISlot[] {
  const usual = new Set(usualXI(c).map((x) => x.player?.id));
  return bestXI(c, { bias: (p) => (usual.has(p.id) ? -1000 : p.youth ? LOAD.cup.youthBias : 0) });
}

/** Alineación de Copa que rige esta semana para el usuario (null si no hay elección). */
export function cupChoice(g: Game): CupLineup | null {
  const plan = g.cupPlan;
  return plan && plan.season === g.season && plan.week === g.week ? plan.choice : null;
}

/** El once que sale a la cancha en un partido. Solo la Copa del usuario mira la alineación elegida. */
export function matchXI(g: Game, c: Club, comp: string): XISlot[] {
  const choice = comp === 'Copa' && c.isUser ? cupChoice(g) : null;
  if (choice === 'titulares') return bestXI(c, { rotation: 'usual' });
  if (choice === 'suplentes') return benchXI(c);
  return bestXI(c);
}

/** Después de un partido de Copa del usuario con suplentes: ilusión en el vestuario y, si quedan afuera, enojo. */
export function afterCupMatch(g: Game, xi: XISlot[], won: boolean): void {
  if (cupChoice(g) !== 'suplentes') return;
  const u = userClub(g);
  const usual = new Set(usualXI(u).map((x) => x.player?.id));
  for (const x of xi) {
    const p = x.player;
    if (!p || p.id < 0 || usual.has(p.id)) continue;
    p.morale = clamp(p.morale + LOAD.cup.benchMorale, 0, 100);
    if (p.idleWeeks) p.idleWeeks = Math.max(0, p.idleWeeks - SQUAD.idle.recover);
  }
  if (!won) u.approval = clamp(u.approval - LOAD.cup.exitApproval, 0, 100);
}

/* ------------------------------------------------------------------ */
/* Decisión de la Copa                                                 */
/* ------------------------------------------------------------------ */
/** ¿El usuario pasa la primera ronda sin jugar? (mismo criterio que el sorteo de exentos). */
function hasBye(g: Game): boolean {
  const alive = g.cup.alive;
  const byes = alive.length - 2 * (alive.length - Math.pow(2, Math.floor(Math.log2(alive.length))));
  const u = userClub(g);
  const ahead = alive.filter((id) => {
    if (id === u.id) return false;
    const c = getClub(g, id);
    return c.tier < u.tier || (c.tier === u.tier && c.reputation >= u.reputation);
  }).length;
  return ahead < byes;
}

/** Al empezar una semana de Copa con el club vivo: quién juega (1 toque; si vence, equipo mixto). */
export function offerCupLineup(g: Game): Decision | null {
  if (!(CALENDAR.cupWeeks as readonly number[]).includes(g.week)) return null;
  const cup = g.cup;
  if (cup.winner || cup.alive.length < 2 || !cup.alive.includes(g.userId)) return null;
  if ((cup.round === 0 && hasBye(g)) || g.decisions.some((d) => d.kind === 'cupLineup')) return null;
  const round = cup.round >= 5 ? 'Semifinal y final' : (CUP_ROUNDS[cup.round] as string);
  return addDecision(g, {
    kind: 'cupLineup',
    week: g.week,
    round,
    title: `Copa Nacional: ${round}`,
    body: 'Esta semana hay copa además de la liga. El DT pregunta quién juega.',
    options: [
      { id: 'titulares', label: 'Titulares', consequence: 'El mejor equipo, aunque estén cansados · Llegan peor a la liga y se lesionan más' },
      { id: 'mixto', label: 'Equipo mixto', consequence: 'El DT rota según tu pedido · Cansancio repartido' },
      { id: 'suplentes', label: 'Suplentes y juveniles', consequence: 'Descansan los titulares y se animan los que juegan · Si quedan afuera, la gente se enoja' },
    ],
    defaultOption: 'mixto',
    expires: g.week,
  });
}

export function resolveCupLineup(g: Game, d: Extract<Decision, { kind: 'cupLineup' }>, option: string): string {
  const choice: CupLineup = option === 'titulares' || option === 'suplentes' ? option : 'mixto';
  g.cupPlan = { season: g.season, week: d.week, choice };
  const who = choice === 'titulares' ? 'juegan los titulares' : choice === 'suplentes' ? 'juegan suplentes y juveniles' : 'va un equipo mixto';
  return `Copa Nacional (${d.round}): ${who}.`;
}

/* ------------------------------------------------------------------ */
/* Pedido al DT                                                        */
/* ------------------------------------------------------------------ */
export interface TiredPlayer {
  id: number;
  name: string;
  pos: Pos;
  age: number;
  ovr: number;
  /** Cansancio 0–100. */
  load: number;
  /** OVR que le resta hoy (0 si todavía no se nota). */
  penalty: number;
  /** Titular habitual / sale en el once de hoy. */
  starter: boolean;
  playsToday: boolean;
}

export interface RotationOption {
  id: Rotation;
  label: string;
  description: string;
  current: boolean;
  /** OVR del once de hoy con este pedido. */
  xiOvr: number;
  /** Habituales que hoy descansarían. */
  rested: string[];
}

export interface RotationInfo {
  current: Rotation;
  options: RotationOption[];
  /** Confianza del DT que cuesta cambiar el pedido (ya escalada por su paciencia). */
  confidenceCost: number;
  canChange: boolean;
  /** Desde cuándo se puede volver a cambiar (null = ya). */
  nextChange: { season: number; week: number } | null;
  /** Por qué no se puede cambiar. */
  reason: string | null;
  /** Los más cansados del plantel (solo los que tienen algo de cansancio; hasta `LOAD.rotation.tiredShown`). */
  tired: TiredPlayer[];
  /** Cuántos del plantel ya rinden menos por cansancio (sin tope de lista ni lesionados). */
  tiredCount: number;
}

const rotationOf = (c: Club): Rotation => c.rotation ?? LOAD.rotation.default;

function nextChange(g: Game, c: Club): { season: number; week: number } | null {
  const last = c.rotationChange;
  if (!last) return null;
  let season = last.season;
  let week = last.week + LOAD.rotation.cooldownWeeks;
  // Después de la final de play-offs viene el receso: la espera termina al empezar la temporada siguiente.
  if (week > CALENDAR.playoffFinal) {
    season++;
    week = 1;
  }
  return g.season < season || (g.season === season && g.week < week) ? { season, week } : null;
}

const confidenceCost = (c: Club): number => Math.round(LOAD.rotation.confidenceCost * (c.manager.patience ?? 1) * 10) / 10;

export function getRotationInfo(g: Game): RotationInfo {
  const u = userClub(g);
  const current = rotationOf(u);
  const usual = new Set(usualXI(u).map((x) => x.player?.id));
  const today = new Set(bestXI(u).map((x) => x.player?.id));
  const next = nextChange(g, u);
  const nameOf = (id: number | undefined): Player | undefined => u.squad.find((p) => p.id === id);
  return {
    current,
    tiredCount: u.squad.filter((p) => p.injury === 0 && loadPenalty(p) > 0).length,
    options: ROTATIONS.map((id) => {
      const xi = bestXI(u, { rotation: id });
      const ids = new Set(xi.map((x) => x.player?.id));
      return {
        id,
        label: ROTATION_LABEL[id],
        description: ROTATION_TEXT[id],
        current: id === current,
        xiOvr: xiOvr(xi),
        rested: [...usual].filter((x) => !ids.has(x)).flatMap((x) => nameOf(x)?.name ?? []),
      };
    }),
    confidenceCost: confidenceCost(u),
    canChange: !next && !g.gameOver,
    nextChange: next,
    reason: next ? `Recién se puede cambiar en la semana ${next.week}${next.season > g.season ? ' de la próxima temporada' : ''}.` : null,
    tired: u.squad
      .filter((p) => loadOf(p) > 0)
      .sort((a, b) => loadOf(b) - loadOf(a) || a.id - b.id)
      .slice(0, LOAD.rotation.tiredShown)
      .map((p) => ({ id: p.id, name: p.name, pos: p.pos, age: p.age, ovr: p.ovr, load: loadOf(p), penalty: loadPenalty(p), starter: usual.has(p.id), playsToday: today.has(p.id) })),
  };
}

/** Pedido al DT sobre la rotación: cambia cuánto pesa el cansancio al elegir el once. Cuesta confianza. */
export function setRotation(g: Game, rotation: Rotation): ActionResult {
  const u = userClub(g);
  if (!ROTATIONS.includes(rotation)) return { ok: false, message: 'Ese pedido no existe.' };
  if (g.gameOver) return { ok: false, message: 'La partida terminó.' };
  if (rotation === rotationOf(u)) return { ok: false, message: 'El DT ya trabaja así.' };
  const info = getRotationInfo(g);
  if (info.reason) return { ok: false, message: info.reason };
  applyManagerConfidence(u.manager, -LOAD.rotation.confidenceCost);
  u.rotation = rotation;
  u.rotationChange = { season: g.season, week: g.week };
  return { ok: true, message: `El DT acepta: «${ROTATION_LABEL[rotation]}», aunque no le gusta que te metas.` };
}
