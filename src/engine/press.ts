/**
 * Siguiente paso · periodista del club y crónica de temporada. Solo el club del usuario; sin efectos en el juego
 * (todo es texto en Noticias y en el Resumen). El azar sale de `soulRng` / `createRng(hashSeed(...))`, nunca de `g.rng`.
 *
 * - Periodista: nombre y medio inventados, fijos por carrera (derivados de la semilla).
 * - Columna cada 5–6 fechas de liga (6–7 por temporada), con tono según tabla, racha, aprobación y objetivo.
 * - Memoria (`g.soul.memory`, tope `SOUL.press.memoryMax`): decisiones que el periodista recuerda y cita.
 * - Crónica: 2–4 oraciones armadas al cierre, guardadas en `SeasonSummary.chronicle`.
 */
import { createRng, hashSeed, int, pick, shuffle } from './rng';
import { CALENDAR, SOUL, TIERS } from './tiers.config';
import { soulRng } from './soulRng';
import { expand, type TextVars } from './textgen';
import { CHRONICLE_GRAMMAR, COLUMN_GRAMMAR, PRESS_FIRST_NAMES, PRESS_LAST_NAMES, PRESS_OUTLETS } from './pressTexts';
import { dilemmaMood } from './dilemmaLogic';
import { DILEMMA_BY_ID } from './dilemmas';
import { getSeasonObjective } from './objective';
import type { Game, MemoryEntry, MemoryKind, SeasonLog, SeasonSummary, StoryVerdict, WeekReport } from './types';
import { addNews, club as getClub, fmtOrdinal, positionOf, userClub, winStreak, winlessRun } from './util';
import { storyTitle } from './story';

const P = SOUL.press;

/* ------------------------------------------------------------------ */
/* Periodista                                                          */
/* ------------------------------------------------------------------ */
export interface Journalist {
  name: string;
  outlet: string;
}

/** Periodista del club: nombre y medio inventados, fijos por carrera (solo dependen de la semilla). */
export function pressJournalist(g: Game): Journalist {
  const r = createRng(hashSeed(g.seed, 'periodista'));
  return { name: `${pick(r, PRESS_FIRST_NAMES)} ${pick(r, PRESS_LAST_NAMES)}`, outlet: pick(r, PRESS_OUTLETS) };
}

/* ------------------------------------------------------------------ */
/* Memoria                                                             */
/* ------------------------------------------------------------------ */
/** Guarda un recuerdo del periodista (cláusula que sigue a «que»). Tope `SOUL.press.memoryMax`: se descartan los más viejos. */
export function remember(g: Game, kind: MemoryKind, text: string): void {
  const mem = (g.soul.memory ??= []);
  mem.push({ season: g.season, week: g.week, kind, text: text.slice(0, P.memoryChars) });
  if (mem.length > P.memoryMax) mem.splice(0, mem.length - P.memoryMax);
}

/**
 * Lo que recordaría el periodista de una decisión del usuario, leído ANTES de resolverla (el jugador vendido ya no estará después).
 * Dilemas (opción elegida), vetos de pedidos del DT y ofertas aceptadas. Otras decisiones: `null`.
 */
export function decisionMemo(g: Game, id: number, option: string, expired = false): { kind: MemoryKind; text: string } | null {
  const d = g.decisions.find((x) => x.id === id);
  if (!d) return null;
  if (d.kind === 'dilemma') {
    const def = DILEMMA_BY_ID[d.dilemmaId];
    const o = def?.options.find((x) => x.id === option);
    return def && o ? { kind: 'dilema', text: expired ? `el presidente dejó vencer «${def.title}» y se resolvió solo con «${o.label}»` : `ante «${def.title}» el presidente eligió «${o.label}»` } : null;
  }
  if (d.kind === 'proposal' && option === 'veto') return { kind: 'veto', text: `el presidente vetó el pedido de ${d.proposal.player.name}` };
  if (d.kind === 'bid' && option === 'accept') {
    const p = userClub(g).squad.find((x) => x.id === d.bid.playerId);
    const buyer = g.clubs[d.bid.clubId]?.name;
    return { kind: 'venta', text: `el presidente aceptó vender a ${p?.name ?? 'un jugador'}${buyer ? ` a ${buyer}` : ''}` };
  }
  return null;
}

/** Despido o contratación de DT del usuario. */
export function noteManager(g: Game, hired: boolean, name: string): void {
  remember(g, 'dt', hired ? `se contrató a ${name} como DT` : `el presidente despidió a ${name}`);
}

/* ------------------------------------------------------------------ */
/* Cuaderno de la temporada (racha y clásicos) para la crónica         */
/* ------------------------------------------------------------------ */
function seasonLog(g: Game): SeasonLog {
  const cur = g.soul.seasonLog;
  if (cur && cur.season === g.season) return cur;
  return (g.soul.seasonLog = { season: g.season, run: 0, best: 0, clasicos: [] });
}

/** Resultado de un clásico del usuario (liga o copa): lo recuerda el periodista y alimenta la crónica y la historia de revancha. */
export function noteClassic(g: Game, rivalId: string, won: boolean, drawn: boolean, cup: boolean): void {
  const rival = getClub(g, rivalId);
  const result = won ? 'G' : drawn ? 'E' : 'P';
  seasonLog(g).clasicos.push({ rival: rival.name, result, cup });
  if (result === 'P') g.soul.lastClassicLoss = { season: g.season, rivalId };
  remember(g, 'clasico', `el club ${won ? 'ganó' : drawn ? 'empató' : 'perdió'} el clásico ${cup ? 'de copa ' : ''}ante ${rival.name}`);
}

/* ------------------------------------------------------------------ */
/* Columna                                                             */
/* ------------------------------------------------------------------ */
type Tone = 'exito' | 'neutral' | 'crisis';

/** Tono de la columna: ánimo del club (tabla y racha) y objetivo; la aprobación matiza la frase de la tribuna. */
export function pressTone(g: Game): Tone {
  const mood = dilemmaMood(g);
  const status = getSeasonObjective(g).status;
  if (mood === 'crisis' || (status === 'below' && mood !== 'exito')) return 'crisis';
  if (mood === 'exito' || status === 'above') return 'exito';
  return 'neutral';
}

/** Frase de la tribuna según la aprobación y el tono (así nunca contradice al resto de la columna). */
function crowdPhrase(approval: number, tone: Tone): string {
  if (approval <= P.lowApproval) return tone === 'crisis' ? 'la tribuna ya no perdona' : tone === 'neutral' ? 'la tribuna está inquieta' : 'la tribuna sigue desconfiada';
  if (approval >= P.highApproval) return tone === 'crisis' ? 'la tribuna todavía acompaña' : 'la tribuna acompaña';
  return tone === 'crisis' ? 'la tribuna se impacienta' : tone === 'neutral' ? 'la tribuna está dividida' : 'la tribuna se ilusiona';
}

function formPhrase(winless: number, streak: number): string {
  if (winless >= 2) return `${winless} partidos sin ganar`;
  if (streak >= 2) return `${streak} victorias al hilo`;
  return 'resultados parejos';
}

/** Un recuerdo reciente que todavía no se citó (o, si ya se citaron todos, el último). */
function pickMemory(g: Game): MemoryEntry | null {
  const recent = (g.soul.memory ?? []).slice(-P.recallWindow);
  if (recent.length === 0) return null;
  const fresh = recent.filter((m) => !m.seen);
  const pool = fresh.length > 0 ? fresh : recent.slice(-1);
  return pick(soulRng(g, 'recuerdo'), pool);
}

/** Texto de la columna de esta fecha (sin encabezado). Puro respecto de `g.rng`; marca el recuerdo citado. */
export function buildColumn(g: Game): string {
  const u = userClub(g);
  const obj = getSeasonObjective(g);
  const tone = pressTone(g);
  const memo = pickMemory(g);
  const vars: TextVars = {
    club: u.name,
    dt: u.manager.name,
    pos: fmtOrdinal(positionOf(g, u.id)),
    tier: TIERS[u.tier].name,
    pj: g.tables[u.tier]?.[u.id]?.p ?? 0,
    meta: obj.short,
    tribuna: crowdPhrase(u.approval, tone),
    forma: formPhrase(winlessRun(u), winStreak(u)),
    memo: memo?.text ?? '',
  };
  const useMemo = memo !== null && int(soulRng(g, 'columna-recuerdo'), 0, 99) < 60;
  if (useMemo && memo) memo.seen = true;
  return expand(COLUMN_GRAMMAR, `columna_${tone}${useMemo ? '_memo' : ''}`, soulRng(g, 'columna'), vars);
}

/** Hook de `advanceWeek` tras los partidos: cuaderno de la temporada y, cada 5–6 fechas de liga, la columna del periodista en Noticias. */
export function pressWeek(g: Game, report: WeekReport): void {
  if (g.closing || g.gameOver) return;
  const u = userClub(g);
  const log = seasonLog(g);
  for (const m of report.matches) {
    if (m.comp !== 'Liga') continue;
    const won = m.home === u.id ? m.hg > m.ag : m.ag > m.hg;
    log.run = won ? log.run + 1 : 0;
    log.best = Math.max(log.best, log.run);
  }
  if (g.week < CALENDAR.leagueStart || g.week > CALENDAR.leagueEnd) return;
  const md = g.week - CALENDAR.leagueStart + 1;
  const cur = g.soul.press;
  const state = cur && cur.season === g.season ? cur : (g.soul.press = { season: g.season, last: 0 });
  const gap = int(createRng(hashSeed(g.seed, g.season, state.last, 'prensa-gap')), P.gap[0], P.gap[1]);
  if (md - state.last < gap) return;
  state.last = md;
  const j = pressJournalist(g);
  addNews(g, `Columna de ${j.name} en ${j.outlet}: «${buildColumn(g)}»`);
}

/* ------------------------------------------------------------------ */
/* Crónica de temporada                                                */
/* ------------------------------------------------------------------ */
const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

/**
 * Crónica de la temporada: 2–4 oraciones en texto plano. Primera: el resultado frente al objetivo. Después, según haya
 * material: la historia del año, los complementos que pasan (`extra`, p. ej. la promesa del presidente) y, mezclados
 * con el azar de `soulRng`, clásicos, copa, goleador y mejor racha. Solo el club del usuario.
 */
export function buildChronicle(g: Game, summary: SeasonSummary, story?: StoryVerdict, extra: string[] = []): string {
  const u = userClub(g);
  const rng = soulRng(g, 'cronica');
  const [minS, maxS] = P.chronicleSentences;
  const log = seasonLog(g);
  const tier = TIERS[summary.tier].name;
  const base: TextVars = { club: u.name, pos: fmtOrdinal(summary.position), tier, pts: summary.points, esperado: fmtOrdinal(u.expectedRank), season: summary.season };

  const resultRule = summary.position === 1 ? 'res_campeon' : summary.promoted ? 'res_ascenso' : summary.relegated ? 'res_descenso' : u.expectedRank - summary.position > P.chronicleLineBand ? 'res_encima' : summary.position - u.expectedRank > P.chronicleLineBand ? 'res_debajo' : 'res_linea';
  const sentences: string[] = [expand(CHRONICLE_GRAMMAR, resultRule, rng, base)];

  const optional: string[] = [];
  const clasicos = log.clasicos;
  if (clasicos.length > 0) {
    const n = (r: 'G' | 'E' | 'P'): number => clasicos.filter((c) => c.result === r).length;
    optional.push(expand(CHRONICLE_GRAMMAR, 'clasicos', rng, { g: n('G'), e: n('E'), p: n('P') }));
  }
  if (summary.cup === 'Campeón') optional.push(expand(CHRONICLE_GRAMMAR, 'copa_campeon', rng));
  else if (summary.cup !== '—') optional.push(expand(CHRONICLE_GRAMMAR, 'copa_cayo', rng, { copa: summary.cup }));
  const scorer = [...u.squad].sort((a, b) => (b.leagueGoals ?? b.goals) - (a.leagueGoals ?? a.goals) || a.id - b.id)[0];
  const goals = scorer ? (scorer.leagueGoals ?? scorer.goals) : 0;
  if (scorer && goals > 0) optional.push(expand(CHRONICLE_GRAMMAR, 'goleador', rng, { jugador: scorer.name, goles: goals, golesPalabra: plural(goals, 'gol', 'goles') }));
  if (log.best >= P.chronicleStreak) optional.push(expand(CHRONICLE_GRAMMAR, 'racha', rng, { n: log.best }));
  shuffle(rng, optional);

  const priority: string[] = [];
  if (story && g.soul.story) {
    const st = g.soul.story;
    priority.push(expand(CHRONICLE_GRAMMAR, story.met ? 'historia_ok' : 'historia_no', rng, { titulo: storyTitle(g, st), goal: storyGoalText(g) }));
  }
  priority.push(...extra.map((e) => e.trim()).filter((e) => e.length > 0));
  for (const s of [...priority, ...optional]) if (sentences.length < maxS) sentences.push(s);
  // Mínimo de oraciones: si no hubo material, se cuenta que no hubo rachas largas.
  if (sentences.length < minS) sentences.push(expand(CHRONICLE_GRAMMAR, 'racha_corta', rng));
  return sentences.join(' ').replace(/[<>#{}*_]/g, '');
}

/** Meta de la historia en minúscula para la oración de la crónica. */
function storyGoalText(g: Game): string {
  const st = g.soul.story;
  if (!st) return '';
  const goals: Record<string, string> = {
    ascendido: `sostenerse ${fmtOrdinal(st.target)} o mejor`,
    descendido: 'volver a ascender',
    idolo: `despedir al ídolo con ${st.target} partidos de liga`,
    revancha: 'cobrarse la revancha en la liga',
    cantera: `consolidar a la joya de la cantera con ${st.target} partidos`,
    aniversario: `festejar con un puesto ${fmtOrdinal(st.target)} o mejor`,
    copa: 'llegar a cuartos de la Copa Nacional',
    lleno: `agotar las entradas ${st.target} veces`,
    objetivo: st.target === 1 ? 'salir campeón' : `terminar ${fmtOrdinal(st.target)} o mejor`,
  };
  return goals[st.id] ?? '';
}
