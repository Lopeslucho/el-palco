/**
 * Promesa pública del presidente (solo el usuario): en pretemporada, una vez vendidos los abonos, promete un resultado
 * sobre la escalera del objetivo (`objective.ts`: salvarse < mitad de tabla < play-off o Continental < ascenso < título).
 * Al prometer sube la aprobación; al cierre (una sola vez, `settlePromise` desde `beginClosing`) se evalúa: cumplida
 * suma aprobación y confianza del DT, incumplida resta mucho más. Nada consume `g.rng`. Números en `PROMISE`.
 */
import { CALENDAR, OBJECTIVE, PROMISE } from './tiers.config';
import { getSeasonObjective, objectiveKind, type ObjectiveKind } from './objective';
import { addNews, applyManagerConfidence, clamp, userClub } from './util';
import type { Club, Game, PromiseLevel, Tier } from './types';
import type { ActionResult } from './seasonActions';
import { remember } from './press';

export interface PromiseOption {
  level: PromiseLevel;
  /** Escalón de la escalera que se promete. */
  target: ObjectiveKind;
  /** Frase para la tarjeta («Cumplir el objetivo: play-off»). */
  label: string;
  /** Aprobación que suma al prometer. */
  approvalNow: number;
  /** Aprobación que suma al cierre si se cumple. */
  approvalKept: number;
  /** Aprobación que resta al cierre si no se cumple (positivo). */
  approvalBroken: number;
  /** Confianza del DT que suma al cierre si se cumple. */
  trustKept: number;
}

export interface PromiseOptions {
  /** ¿Se puede prometer hoy? Si no, `reason` dice por qué. */
  available: boolean;
  reason: string | null;
  /** Promesa ya hecha esta temporada (null si no hay). */
  made: PromiseLevel | null;
  options: PromiseOption[];
}

/** Escalera del objetivo de menor a mayor exigencia, según la división. */
const ladder = (tier: Tier): ObjectiveKind[] => (tier === 1 ? ['survive', 'mid', 'continental', 'title'] : ['survive', 'mid', 'playoff', 'promotion', 'title']);

/** ¿Se logra ese escalón con este final de temporada? (`promoted` incluye el ascenso por play-off.) */
function rungMet(kind: ObjectiveKind, position: number, promoted: boolean): boolean {
  switch (kind) {
    case 'survive':
      return position < OBJECTIVE.relegationFrom;
    case 'mid':
      return position <= OBJECTIVE.relegationFrom / 2 + 1;
    case 'playoff':
      return position <= OBJECTIVE.playoff || promoted;
    case 'continental':
      return position <= OBJECTIVE.continental;
    case 'promotion':
      return promoted;
    case 'title':
      return position === 1;
  }
}

/** Escalones que se prometen en cada nivel: el objetivo actual, uno más arriba y el máximo (ascenso en N2–N6, título en N1). */
function targets(tier: Tier, expectedRank: number): { level: PromiseLevel; target: ObjectiveKind }[] {
  const steps = ladder(tier);
  const cur = objectiveKind(tier, expectedRank);
  const out: { level: PromiseLevel; target: ObjectiveKind }[] = [{ level: 'cumplir', target: cur }];
  const up = steps[steps.indexOf(cur) + 1];
  if (up) out.push({ level: 'superar', target: up });
  const top: ObjectiveKind = tier === 1 ? 'title' : 'promotion';
  // El máximo solo se ofrece si es un escalón más alto que el último ofrecido (sin niveles repetidos).
  const last = out[out.length - 1]?.target ?? cur;
  if (steps.indexOf(top) > steps.indexOf(last)) out.push({ level: 'maxima', target: top });
  return out;
}

function blocker(g: Game, u: Club): string | null {
  if (g.gameOver) return 'La partida terminó.';
  if (u.promise && u.promise.season === g.season) return 'Ya hiciste una promesa esta temporada.';
  if (g.closing || g.week < PROMISE.weeks.from || g.week > PROMISE.weeks.to || g.week > CALENDAR.leagueStart - 1) return 'Solo se puede prometer en la pretemporada.';
  if (!g.preseason.pricingDone) return 'Primero vendé los abonos: la promesa se hace con las entradas ya fijadas.';
  return null;
}

/** Selector de la promesa: disponibilidad, motivo y las opciones con lo que mueven (mismas constantes que el cierre). */
export function getPromiseOptions(g: Game): PromiseOptions {
  const u = userClub(g);
  const reason = blocker(g, u);
  const options = targets(u.tier, u.expectedRank).map(({ level, target }): PromiseOption => {
    const L = PROMISE.levels[level];
    return {
      level,
      target,
      label: `${level === 'cumplir' ? 'Cumplir el objetivo' : level === 'superar' ? 'Superar el objetivo' : 'Ir por el máximo'}: ${OBJECTIVE.phrases[target].short}`,
      approvalNow: L.now,
      approvalKept: L.kept,
      approvalBroken: L.broken,
      trustKept: PROMISE.keptTrust,
    };
  });
  return { available: reason === null, reason, made: u.promise && u.promise.season === g.season ? u.promise.level : null, options };
}

export interface PromiseProgress {
  level: PromiseLevel;
  /** Frase de la promesa («Superar el objetivo: play-off»). */
  label: string;
  /** Puesto actual (null antes de la fecha 1). */
  position: number | null;
  /** ¿Va camino a cumplirse con la tabla de hoy? Null antes de la fecha 1 o en el cierre. */
  onTrack: boolean | null;
  /** Veredicto ya dado al cierre (ausente mientras la temporada sigue). */
  kept?: boolean;
}

/** Selector: cómo va la promesa de esta temporada (null sin promesa). Usa las mismas reglas del cierre con el puesto de hoy. */
export function getPromiseProgress(g: Game): PromiseProgress | null {
  const u = userClub(g);
  const p = u.promise;
  if (!p || p.season !== g.season) return null;
  const opt = getPromiseOptions(g).options.find((o) => o.level === p.level);
  const target = opt?.target ?? targets(u.tier, u.expectedRank).find((x) => x.level === p.level)?.target ?? 'mid';
  const label = opt?.label ?? `${OBJECTIVE.phrases[target].short}`;
  const o = getSeasonObjective(g);
  const pos = o.position;
  const onTrack =
    pos === null || g.closing
      ? null
      : p.level === 'cumplir'
        ? o.met === true
        : rungMet(target, pos, target === 'promotion' && pos <= OBJECTIVE.direct);
  return { level: p.level, label, position: pos, onTrack, kept: p.kept };
}

/** Hace la promesa pública: sube la aprobación ya; el veredicto llega al cierre. */
export function makePromise(g: Game, level: PromiseLevel): ActionResult {
  const u = userClub(g);
  const why = blocker(g, u);
  if (why) return { ok: false, message: why };
  const opt = getPromiseOptions(g).options.find((o) => o.level === level);
  if (!opt) return { ok: false, message: 'Esa promesa no está disponible.' };
  u.approval = clamp(u.approval + opt.approvalNow, 0, 100);
  u.promise = { season: g.season, level };
  addNews(g, `Promesa pública: ${opt.label}. La hinchada la va a recordar al cierre.`);
  remember(g, 'promesa', `el presidente prometió en público «${opt.label}»`);
  return { ok: true, message: `Prometiste: ${opt.label}. Aprobación +${opt.approvalNow}.` };
}

/**
 * Evalúa la promesa al cierre (una sola vez) con el puesto final. Cumplir el objetivo usa el mismo «cumplido» de
 * `getSeasonObjective` (a lo sumo `onLine` puestos del esperado y sin descender); los otros niveles piden el escalón exacto.
 */
export function settlePromise(g: Game, c: Club, position: number, promoted: boolean): { level: PromiseLevel; kept: boolean; approval: number; confidence: number } | undefined {
  const p = c.promise;
  if (!p || p.season !== g.season || p.kept !== undefined) return undefined;
  const t = targets(c.tier, c.expectedRank).find((x) => x.level === p.level);
  if (!t) return undefined;
  const kept =
    p.level === 'cumplir'
      ? c.expectedRank - position >= -OBJECTIVE.onLine && position < OBJECTIVE.relegationFrom
      : rungMet(t.target, position, promoted);
  const L = PROMISE.levels[p.level];
  const approval = kept ? L.kept : -L.broken;
  const confidence = kept ? PROMISE.keptTrust : 0;
  c.approval = clamp(c.approval + approval, 0, 100);
  if (confidence) applyManagerConfidence(c.manager, confidence);
  p.kept = kept;
  addNews(g, kept ? `Promesa cumplida (${OBJECTIVE.phrases[t.target].short}): la hinchada lo reconoce.` : `Promesa incumplida (${OBJECTIVE.phrases[t.target].short}): la hinchada se siente defraudada.`);
  return { level: p.level, kept, approval, confidence };
}
