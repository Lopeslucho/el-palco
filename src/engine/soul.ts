/**
 * Fase 3: capa de alma. Clásicos (histórico y deportivo), matagigantes, ídolos (con partido homenaje
 * y ex-ídolos DT), premios de fin de temporada y robo de DT.
 *
 * Todo afecta solo al club del usuario y todo el azar sale de sub-semillas aisladas (`soulRng`).
 */
import { chance, int, range } from './rng';
import { CALENDAR, LOANS, MANAGER, SOUL, TIERS, type Tier } from './tiers.config';
import type {
  AwardKind,
  AwardWinner,
  ClassicKind,
  Club,
  ClosingMovement,
  Decision,
  Game,
  Legend,
  Manager,
  ManagerCandidate,
  Player,
  SeasonAwards,
} from './types';
import { credit, debit, matchIncome } from './economy';
import { makeManager, weeklyWages } from './players';
import { soulRng } from './soulRng';
import { addDecision, addNews, clamp, club as getClub, fmtExact, positionOf, standings, userClub } from './util';
import { roundMoney } from './valuation';

/* ------------------------------------------------------------------ */
/* Clásicos                                                            */
/* ------------------------------------------------------------------ */

/** Tipo de clásico entre dos clubes (solo cuando uno es el del usuario). */
export function classicKind(g: Game, a: string, b: string): ClassicKind | null {
  const u = g.clubs[g.userId];
  if (!u) return null;
  const other = a === u.id ? b : b === u.id ? a : null;
  if (!other) return null;
  if (other === u.rivalClubId) return 'historico';
  if (other === u.sportingRivalId) return 'deportivo';
  return null;
}

export const CLASSIC_LABEL: Record<ClassicKind, string> = { historico: 'CLÁSICO HISTÓRICO', deportivo: 'RIVALIDAD' };

/** Rival del usuario en la semana `week`, si juega un clásico de liga. */
export function upcomingClassic(g: Game, week = g.week): { rivalId: string; kind: ClassicKind; home: boolean } | null {
  if (week < CALENDAR.leagueStart || week > CALENDAR.leagueEnd) return null;
  const u = userClub(g);
  const pairs = g.fixtures[u.tier][week - CALENDAR.leagueStart] ?? [];
  for (const [h, a] of pairs) {
    const kind = classicKind(g, h, a);
    if (kind) return { rivalId: h === u.id ? a : h, kind, home: h === u.id };
  }
  return null;
}

/** Multiplicador de los deltas de aprobación del usuario por un resultado de clásico (los empates no se duplican). */
export function classicMultiplier(g: Game, c: Club, opponentId: string, gf: number, ga: number): number {
  if (!c.isUser || gf === ga) return 1;
  return classicKind(g, c.id, opponentId) ? SOUL.classic.deltaMultiplier : 1;
}

/**
 * Después de un clásico del usuario (liga o copa): moral del plantel ×2, premio prometido y,
 * en copa, delta de aprobación ×2.
 */
export function afterClassic(g: Game, opponentId: string, won: boolean, drawn: boolean, cup: boolean): void {
  const u = userClub(g);
  const kind = classicKind(g, u.id, opponentId);
  if (!kind) return;
  const rival = getClub(g, opponentId);
  const k = SOUL.classic.deltaMultiplier;
  if (!drawn) {
    const dm = (won ? 1 : -1) * SOUL.classic.morale * k;
    for (const p of u.squad) p.morale = clamp(p.morale + dm, 0, 100);
    if (cup) u.approval = clamp(u.approval + (won ? 1 : -1) * SOUL.classic.cupApproval * k, 0, 100);
  }
  const bonus = g.soul.classicBonus;
  if (bonus && bonus.season === g.season && bonus.week === g.week) {
    if (won) {
      debit(u, 'bonuses', bonus.amount);
      addNews(g, `Premio del clásico pagado al plantel: ${fmtExact(bonus.amount)}.`);
    }
    g.soul.classicBonus = null;
  }
  addNews(g, `${CLASSIC_LABEL[kind]} ante ${rival.name}: ${won ? 'triunfo que vale doble en la tribuna' : drawn ? 'empate' : 'derrota que duele el doble'}.`);
}

/** Premio por ganar el clásico: media masa salarial semanal del plantel. */
export function classicBonusAmount(c: Club): number {
  return roundMoney(weeklyWages(c) * SOUL.classic.bonusWageShare);
}

/** Al terminar la semana: si la próxima fecha es un clásico, ofrece la decisión del premio (1 toque, opcional). */
export function offerClassicBonus(g: Game): Decision | null {
  const next = upcomingClassic(g, g.week);
  if (!next || g.decisions.some((d) => d.kind === 'classicBonus')) return null;
  const u = userClub(g);
  const rival = getClub(g, next.rivalId);
  const amount = classicBonusAmount(u);
  return addDecision(g, {
    kind: 'classicBonus',
    rivalId: next.rivalId,
    classic: next.kind,
    week: g.week,
    amount,
    title: `${next.kind === 'historico' ? 'Clásico' : 'Rivalidad'} con ${rival.name}`,
    body: `Esta semana jugamos ${next.home ? 'de local' : 'de visitante'} ante ${rival.name}. El plantel pregunta si hay premio por ganarlo.`,
    options: [
      { id: 'promise', label: 'Prometer premio', consequence: `${fmtExact(amount)} solo si ganan · Plantel motivado` },
      { id: 'discipline', label: 'Disciplina presupuestaria', consequence: '£0 · Sin premio extra · Plantel sin estímulo' },
    ],
    defaultOption: 'discipline',
    expires: g.week,
  });
}

export function resolveClassicBonus(g: Game, d: Extract<Decision, { kind: 'classicBonus' }>, option: string): string {
  const rival = getClub(g, d.rivalId);
  if (option !== 'promise') return `Sin premio extra para el partido con ${rival.name}.`;
  const u = userClub(g);
  g.soul.classicBonus = { season: g.season, week: d.week, amount: d.amount };
  for (const p of u.squad) p.morale = clamp(p.morale + SOUL.classic.bonusMorale, 0, 100);
  return `Prometiste ${fmtExact(d.amount)} si le ganamos a ${rival.name}.`;
}

/* ------------------------------------------------------------------ */
/* Rival deportivo                                                     */
/* ------------------------------------------------------------------ */

/** Al cierre (Paso 1): nace una rivalidad deportiva por un play-off, una pelea de punta o de descenso. */
export function updateSportingRival(g: Game, mv: Record<string, ClosingMovement>): void {
  const u = userClub(g);
  const tier = u.tier;
  const table = standings(g, tier);
  const me = table.find((r) => r.id === u.id);
  const myMv = mv[u.id];
  if (!me || !myMv) return;
  const pos = myMv.position;
  const excluded = new Set([u.id, u.rivalClubId]);
  let rival: string | null = null;
  let why = '';
  // 1) Play-off contra el usuario.
  const po = g.playoffs[tier];
  if (po && po.seeds.includes(u.id)) {
    const i = po.seeds.indexOf(u.id);
    const semiRival = po.seeds[3 - i];
    const finalRival = po.finalists.includes(u.id) ? po.finalists.find((id) => id !== u.id) : undefined;
    const r = finalRival ?? semiRival;
    if (r && !excluded.has(r)) {
      rival = r;
      why = 'el play-off';
    }
  }
  // 2) Pelea por el título o el ascenso, a 3 puntos o menos. 3) Pelea directa por no descender.
  if (!rival) {
    const fight = (zone: (p: number) => boolean, label: string): void => {
      if (rival || !zone(pos)) return;
      const near = table
        .map((r, i) => ({ r, p: i + 1 }))
        .filter(({ r, p }) => !excluded.has(r.id) && zone(p) && Math.abs(r.pts - me.pts) <= SOUL.classic.sportingPoints)
        .sort((a, b) => Math.abs(a.r.pts - me.pts) - Math.abs(b.r.pts - me.pts) || Math.abs(a.p - pos) - Math.abs(b.p - pos))[0];
      if (near) {
        rival = near.r.id;
        why = label;
      }
    };
    fight((p) => p <= (tier === 1 ? 2 : 6), tier === 1 ? 'la pelea por el título' : 'la pelea por el ascenso');
    fight((p) => p >= 16, 'la pelea por no descender');
  }
  if (rival && rival !== u.sportingRivalId) {
    u.sportingRivalId = rival;
    u.sportingRivalSince = g.season;
    u.sportingRivalApart = 0;
    addNews(g, `Nace una rivalidad: ${getClub(g, rival).name}, tras ${why}.`);
  }
}

/** Al cierre (Paso 4, con las divisiones nuevas): la rivalidad se enfría tras 3 temporadas sin compartir división. */
export function coolSportingRival(g: Game): void {
  const u = userClub(g);
  if (!u.sportingRivalId) return;
  const r = g.clubs[u.sportingRivalId];
  if (!r) {
    u.sportingRivalId = null;
    return;
  }
  u.sportingRivalApart = r.tier === u.tier ? 0 : u.sportingRivalApart + 1;
  if (u.sportingRivalApart >= SOUL.classic.sportingCooldown) {
    addNews(g, `La rivalidad con ${r.name} se enfrió: ${SOUL.classic.sportingCooldown} temporadas sin cruzarnos en la liga.`);
    u.sportingRivalId = null;
    u.sportingRivalSince = null;
    u.sportingRivalApart = 0;
  }
}

/* ------------------------------------------------------------------ */
/* Matagigantes                                                        */
/* ------------------------------------------------------------------ */
export function checkGiantKilling(g: Game, winnerId: string, loserId: string, round: string, score: string): boolean {
  const u = userClub(g);
  if (winnerId !== u.id) return false;
  const loser = getClub(g, loserId);
  if (u.tier - loser.tier < SOUL.giantKilling.tiers) return false;
  u.approval = clamp(u.approval + SOUL.giantKilling.approval, 0, 100);
  u.reputation = clamp(u.reputation + SOUL.giantKilling.reputation, 0, 1);
  u.records.giantKillings.push({ season: g.season, round, opponent: loser.name, opponentTier: loser.tier, ourTier: u.tier, score });
  addNews(g, `HAZAÑA DE COPA: eliminamos a ${loser.name}, ${u.tier - loser.tier} divisiones arriba.`);
  return true;
}

/* ------------------------------------------------------------------ */
/* Ídolos                                                              */
/* ------------------------------------------------------------------ */
const starterThreshold = (): number => SOUL.idols.starterShare * CALENDAR.matchdays;

function inRecords(c: Club, p: Player): boolean {
  return c.records.allTimeTopApps?.playerId === p.id || c.records.allTimeTopScorer?.playerId === p.id;
}

/** ¿Merece ser ídolo? (con las temporadas que cumple en este cierre). */
export function idolMerit(c: Club, p: Player, seasonsAfter = p.seasonsAtClub): boolean {
  const I = SOUL.idols;
  const starters = p.starterSeasons ?? 0;
  if (seasonsAfter >= I.minSeasons && starters >= I.starterShare * seasonsAfter) return true;
  if ((p.keySuccesses ?? 0) >= I.keySuccesses) return true;
  return p.youth && (inRecords(c, p) || p.careerApps >= I.academyApps || p.careerGoals >= I.academyGoals);
}

function legendOf(g: Game, p: Player): Legend | undefined {
  return g.soul.legends.find((l) => l.playerId === p.id);
}

function upsertLegend(g: Game, p: Player, exit: Legend['exit'], tribute = false): void {
  let l = legendOf(g, p);
  if (!l) {
    l = { playerId: p.id, name: p.name, pos: p.pos, seasons: p.seasonsAtClub, apps: p.careerApps, goals: p.careerGoals, since: g.season, until: null, exit: 'activo', tribute: false, awards: [] };
    g.soul.legends.push(l);
  }
  l.seasons = Math.max(l.seasons, p.seasonsAtClub);
  l.apps = Math.max(l.apps, p.careerApps);
  l.goals = Math.max(l.goals, p.careerGoals);
  l.awards = [...(p.awards ?? [])];
  l.exit = exit;
  if (exit !== 'activo') l.until = g.season;
  if (tribute) l.tribute = true;
}

/**
 * Cierre (Paso 2, antes de evolución y retiros): titularidad de la temporada, éxitos clave y nuevos ídolos
 * del club del usuario. `mv` es el movimiento del usuario (ascenso / título).
 */
export function idolSeasonEnd(g: Game, c: Club, mv: ClosingMovement | undefined): void {
  const success = mv ? mv.promoted || mv.position === 1 : false;
  for (const p of c.squad) {
    if (p.loanFrom) continue;
    const starter = p.apps >= starterThreshold();
    if (starter) p.starterSeasons = (p.starterSeasons ?? 0) + 1;
    if (starter && success) p.keySuccesses = (p.keySuccesses ?? 0) + 1;
    if (!p.isIdol && idolMerit(c, p, p.seasonsAtClub + 1)) {
      p.isIdol = true;
      addNews(g, `${p.name} ya es ídolo del club.`);
    }
    if (p.isIdol) upsertLegend(g, { ...p, seasonsAtClub: p.seasonsAtClub + 1 }, 'activo');
  }
}

/** Un ídolo del usuario se retira en el Paso 2: queda a la espera del partido homenaje. */
export function noteRetiredIdol(g: Game, p: Player): void {
  const cl = g.closing;
  if (!cl) return;
  cl.retiredIdols ??= [];
  cl.retiredIdols.push({ playerId: p.id, name: p.name, personality: p.personality, age: p.age, tribute: false });
  upsertLegend(g, p, 'retiro');
  addNews(g, `Se retira ${p.name}, ídolo del club.`);
}

/** Taquilla completa extra del partido homenaje. */
export function tributeIncome(c: Club): number {
  const att = { attendance: c.stadium.capacity, holdersPresent: 0, walkups: c.stadium.capacity };
  const inc = matchIncome(c, att);
  return Math.round(inc.gate + inc.hospitality);
}

/** Paso 2: organiza el partido homenaje de un ídolo retirado (una vez). */
export function organizeTribute(g: Game, playerId: number): { ok: boolean; message: string } {
  const cl = g.closing;
  if (!cl || cl.step !== 'STEP_2_SQUAD' || g.gameOver) return { ok: false, message: 'El partido homenaje se organiza en el Paso 2 del cierre.' };
  const r = (cl.retiredIdols ?? []).find((x) => x.playerId === playerId);
  if (!r) return { ok: false, message: 'Ese jugador no es un ídolo retirado esta temporada.' };
  if (r.tribute) return { ok: false, message: 'El homenaje ya se jugó.' };
  const u = userClub(g);
  const amount = tributeIncome(u);
  credit(u, 'gate', amount);
  u.approval = clamp(u.approval + SOUL.idols.tributeApproval, 0, 100);
  r.tribute = true;
  const l = g.soul.legends.find((x) => x.playerId === playerId);
  if (l) l.tribute = true;
  let extra = '';
  if (r.personality === 'Profesional' || r.personality === 'Leal') {
    if (!g.soul.formerIdolManagers.some((f) => f.playerId === playerId)) {
      g.soul.formerIdolManagers.push({ playerId, name: r.name, age: r.age, personality: r.personality, season: g.season });
      extra = ` ${r.name} queda como futuro candidato a DT.`;
    }
  }
  const msg = `Partido homenaje a ${r.name}: estadio lleno, ${fmtExact(amount)} de taquilla.${extra}`;
  addNews(g, msg);
  return { ok: true, message: msg };
}

/** ¿Salida de un ídolo que todavía quiere quedarse? */
export function idolWantsToStay(p: Player): boolean {
  return p.isIdol === true && !p.wantsOut && !p.noRenew;
}

/** Registra la salida de un ídolo (sin penalización: retiro, cláusula, venta ya anunciada o salida que él quería). */
export function markLegendExit(g: Game, p: Player, exit: Legend['exit']): void {
  if (p.isIdol) upsertLegend(g, p, exit);
}

/** Penalización por vender, poner en venta, rescindir o dejar libre a un ídolo que quiere quedarse. */
export function idolExitPenalty(g: Game, p: Player, exit: Legend['exit']): number {
  if (!idolWantsToStay(p)) {
    if (p.isIdol && exit !== 'activo') upsertLegend(g, p, exit);
    return 0;
  }
  const u = userClub(g);
  const hit = Math.round(idolExitHit(p));
  u.approval = clamp(u.approval - hit, 0, 100);
  for (const q of u.squad) if (q.id !== p.id) q.morale = clamp(q.morale + SOUL.idols.exitMorale, 0, 100);
  if (exit !== 'activo') upsertLegend(g, p, exit);
  addNews(g, `La salida de ${p.name}, ídolo del club, golpea a la hinchada y tensa el vestuario.`);
  return hit;
}

/** Golpe a la aprobación por la salida de un ídolo que quiere quedarse (sin redondear). */
export function idolExitHit(p: Player): number {
  const [lo, hi] = SOUL.idols.exitApproval;
  return lo + (hi - lo) * clamp(p.seasonsAtClub / 10, 0, 1);
}

/** Ceder a un ídolo que quiere quedarse: la mitad del golpe a la hinchada que venderlo; sigue siendo del club. */
export function idolLoanPenalty(g: Game, p: Player): number {
  if (!idolWantsToStay(p)) return 0;
  const u = userClub(g);
  const hit = Math.round(idolExitHit(p) * LOANS.idolApprovalShare);
  u.approval = clamp(u.approval - hit, 0, 100);
  addNews(g, `La hinchada no entiende la cesión de ${p.name}, ídolo del club.`);
  return hit;
}

/** Aviso cualitativo antes de confirmar la salida de un ídolo (o null si no corresponde). */
export function getIdolExitWarning(g: Game, playerId: number): string | null {
  const u = userClub(g);
  const p = u.squad.find((x) => x.id === playerId) ?? g.closing?.expired.find((x) => x.id === playerId);
  if (!p || !idolWantsToStay(p)) return null;
  return `${p.name} es ídolo del club y quiere quedarse: su salida golpea fuerte a la hinchada y tensa el vestuario.`;
}

/** Factor de amortiguación de caídas de moral colectiva en malas rachas (1 si no hay ídolos). */
export function idolMoraleDamping(c: Club): number {
  return c.squad.some((p) => p.isIdol) ? 1 - SOUL.idols.moraleDamping : 1;
}

/* ------------------------------------------------------------------ */
/* Premios de fin de temporada                                         */
/* ------------------------------------------------------------------ */
function winner(p: Player, clubId: string): AwardWinner {
  return { playerId: p.id, name: p.name, clubId, goals: p.goals, apps: p.apps };
}

/** Paso 1: Goleador y Mejor Jugador de la división del usuario, y Jugador de la Hinchada del club. */
export function computeAwards(g: Game, tier: Tier): SeasonAwards {
  const u = userClub(g);
  for (const p of u.squad) delete p.valueBoost;
  const all: { p: Player; c: Club; pos: number }[] = [];
  for (const id of g.divisions[tier]) {
    const c = getClub(g, id);
    const pos = positionOf(g, id);
    for (const p of c.squad) all.push({ p, c, pos });
  }
  const byScore = (score: (x: { p: Player; pos: number }) => number) =>
    [...all].sort((a, b) => score(b) - score(a) || a.p.apps - b.p.apps || a.p.id - b.p.id)[0];
  const top = byScore((x) => x.p.goals);
  const best = byScore((x) => (x.p.apps >= starterThreshold() * 0.6 ? x.p.ovr + 0.4 * x.p.goals + 0.05 * x.p.apps + 0.3 * (21 - x.pos) : -1));
  const fansPick = [...u.squad]
    .filter((p) => !p.loanFrom)
    .sort(
      (a, b) =>
        b.apps * 0.1 + b.goals * 0.5 + (b.isIdol ? 3 : 0) + b.seasonsAtClub * 0.5 + (b.youth ? 1 : 0) -
          (a.apps * 0.1 + a.goals * 0.5 + (a.isIdol ? 3 : 0) + a.seasonsAtClub * 0.5 + (a.youth ? 1 : 0)) || a.id - b.id,
    )[0];
  const awards: SeasonAwards = {
    season: g.season,
    tier,
    topScorer: top && top.p.goals > 0 ? winner(top.p, top.c.id) : null,
    best: best ? winner(best.p, best.c.id) : null,
    fans: fansPick ? winner(fansPick, u.id) : null,
  };
  const give = (w: AwardWinner | null, kind: AwardKind, boost: boolean): void => {
    if (!w || w.clubId !== u.id) return;
    const p = u.squad.find((x) => x.id === w.playerId);
    if (!p) return;
    p.awards = [...(p.awards ?? []), { kind, season: g.season }];
    if (boost) p.valueBoost = SOUL.awards.valueBoost;
    if (p.isIdol) upsertLegend(g, p, 'activo');
  };
  give(awards.topScorer, 'Goleador de la División', true);
  give(awards.best, 'Mejor Jugador de la División', true);
  give(awards.fans, 'Jugador de la Hinchada', false);
  g.soul.awardsHistory.push(awards);
  if (g.soul.awardsHistory.length > 40) g.soul.awardsHistory.shift();
  return awards;
}

/* ------------------------------------------------------------------ */
/* Robo de DT                                                          */
/* ------------------------------------------------------------------ */
/** Sueldo anual de referencia del DT (el costo del cuerpo técnico vive dentro de Infra y staff). */
export function managerSalary(c: Club): number {
  return TIERS[c.tier].annualRevenue * SOUL.poaching.salaryShare;
}

export function managerRemainingSalary(c: Club, week: number): number {
  const years = Math.max(1, c.manager.years);
  return managerSalary(c) * (years - 1 + (CALENDAR.weeks - week + 1) / CALENDAR.weeks);
}

export function isLoyalManager(m: Manager): boolean {
  return (m.seasonsAtClub ?? 0) >= SOUL.poaching.loyalSeasons || m.exIdol === true;
}

export function shieldCost(c: Club): number {
  const P = SOUL.poaching;
  return roundMoney(managerSalary(c) * P.shieldRaise * (isLoyalManager(c.manager) ? P.loyalDiscount : 1));
}

/** Semana a semana: ¿un club de arriba quiere llevarse al DT? Máximo una vez por temporada. */
export function maybePoaching(g: Game): Decision | null {
  const P = SOUL.poaching;
  const u = userClub(g);
  if (u.tier <= 1 || g.soul.poachingSeason === g.season) return null;
  if (g.decisions.some((d) => d.kind === 'poaching' || d.kind === 'managerPick')) return null;
  const rng = soulRng(g, 'poaching');
  const w = g.week;
  const promoted = g.history.at(-1)?.promoted === true && g.history.at(-1)?.season === g.season - 1;
  let go = false;
  if (w === 2 && promoted) go = chance(rng, P.promotedChance);
  else if (w >= P.weeks[0] && w <= P.weeks[1] && u.expectedRank - positionOf(g, u.id) >= P.overperform) go = chance(rng, P.weeklyChance);
  if (!go) return null;
  const suitors = Object.values(g.clubs)
    .filter((c) => !c.isUser && c.tier < u.tier && c.tier >= u.tier - 2)
    .sort((a, b) => b.reputation - a.reputation)
    .slice(0, 5);
  if (suitors.length === 0) return null;
  const suitor = suitors[int(rng, 0, suitors.length - 1)] as Club;
  const clause = roundMoney(managerRemainingSalary(u, w) * range(rng, P.clause[0], P.clause[1]));
  const shield = shieldCost(u);
  g.soul.poachingSeason = g.season;
  const m = u.manager;
  return addDecision(g, {
    kind: 'poaching',
    suitorId: suitor.id,
    clause,
    shield,
    title: `${suitor.name} quiere a ${m.name}`,
    body: `${suitor.name}, de la ${TIERS[suitor.tier].name}, pidió permiso para negociar con nuestro DT.`,
    options: [
      { id: 'block', label: 'Negar el permiso', consequence: '£0 · DT muy dolido · No renueva hasta recomponer la relación' },
      {
        id: 'shield',
        label: 'Blindar el proyecto',
        consequence: `${fmtExact(shield)} de aumento · Promesa de aprobar un pedido en la próxima ventana · DT más leal${isLoyalManager(m) ? ' · Pide condiciones razonables' : ''}`,
      },
      { id: 'release', label: 'Cobrar la cláusula y dejarlo ir', consequence: `+${fmtExact(clause)} · Elegís al reemplazo ya · Proyecto en pausa` },
    ],
    defaultOption: 'shield',
    expires: Math.min(CALENDAR.playoffFinal, w + 2),
  });
}

/** Candidatos al banco tras el robo (o al despedir, si hay un ex-ídolo disponible). */
export function managerCandidates(g: Game, includeInterim: boolean): ManagerCandidate[] {
  const u = userClub(g);
  const rng = soulRng(g, 'manager-candidates');
  const rev = TIERS[u.tier].annualRevenue;
  const out: ManagerCandidate[] = [];
  const market = makeManager(rng, u.tier, 0);
  out.push({ id: 'mercado', kind: 'mercado', manager: market, fee: roundMoney(rev * SOUL.poaching.hireFee), approval: 0 });
  if (includeInterim) {
    const interim = makeManager(rng, u.tier, -6);
    interim.confidence = SOUL.poaching.interimConfidence;
    out.push({ id: 'interino', kind: 'interino', manager: interim, fee: 0, approval: 0 });
  }
  const ex = [...g.soul.formerIdolManagers].sort((a, b) => b.season - a.season)[0];
  if (ex) {
    const m = makeManager(rng, u.tier, -2);
    m.name = ex.name;
    m.age = Math.max(36, ex.age + (g.season - ex.season));
    m.confidence = SOUL.idols.exManagerConfidence;
    m.exIdol = true;
    out.push({
      id: `exidolo-${ex.playerId}`,
      kind: 'exIdolo',
      manager: m,
      fee: roundMoney(rev * SOUL.poaching.hireFee * SOUL.poaching.exIdolFeeShare),
      approval: SOUL.idols.exManagerApproval,
    });
  }
  return out;
}

function candidateText(c: ManagerCandidate): string {
  const m = c.manager;
  const who = c.kind === 'exIdolo' ? 'Ídolo del club' : c.kind === 'interino' ? 'Interino de la casa' : 'Del mercado';
  return `${c.fee > 0 ? fmtExact(c.fee) : '£0'} · ${who} · ${m.age} años · C ${m.C} · M ${m.M} · S ${m.S}`;
}

function pickDecision(g: Game, candidates: ManagerCandidate[], body: string, defaultId: string): Decision {
  return addDecision(g, {
    kind: 'managerPick',
    candidates,
    title: 'Elegí al nuevo DT',
    body,
    options: candidates.map((c) => ({ id: c.id, label: c.manager.name, consequence: candidateText(c) })),
    defaultOption: defaultId,
    expires: Math.min(CALENDAR.playoffFinal, g.week + 1),
  });
}

/** Al despedir al DT: si hay un ex-ídolo disponible, se ofrece contratarlo en lugar del reemplazo asignado. */
export function offerExIdolManager(g: Game): Decision | null {
  if (g.soul.formerIdolManagers.length === 0 || g.decisions.some((d) => d.kind === 'managerPick')) return null;
  const u = userClub(g);
  const cands = managerCandidates(g, false).filter((c) => c.kind === 'exIdolo');
  const keep: ManagerCandidate = { id: 'actual', kind: 'interino', manager: { ...u.manager }, fee: 0, approval: 0 };
  return pickDecision(g, [keep, ...cands], `Asumió ${u.manager.name}, pero hay un ídolo del club disponible para el banco.`, 'actual');
}

export function resolvePoaching(g: Game, d: Extract<Decision, { kind: 'poaching' }>, option: string): string {
  const u = userClub(g);
  const m = u.manager;
  const suitor = getClub(g, d.suitorId);
  const P = SOUL.poaching;
  if (option === 'block') {
    m.confidence = clamp(m.confidence + P.blockConfidence, 0, 100);
    g.soul.managerRenewBlocked = true;
    return `Le negaste el permiso a ${suitor.name}. ${m.name} quedó dolido y no renovará hasta recomponer la relación.`;
  }
  if (option === 'release') {
    credit(u, 'managerIn', d.clause);
    const old = m.name;
    const cands = managerCandidates(g, true);
    const interim = cands.find((c) => c.kind === 'interino') as ManagerCandidate;
    u.manager = { ...interim.manager };
    g.soul.backedManager = null;
    pickDecision(g, cands, `${old} se fue a ${suitor.name}. Asume como interino ${interim.manager.name} hasta que elijas.`, 'interino');
    return `${old} se va a ${suitor.name}: cobraste ${fmtExact(d.clause)} de cláusula.`;
  }
  // Blindaje: aumento único y promesa para la próxima ventana.
  debit(u, 'managerOut', d.shield);
  m.confidence = clamp(m.confidence + P.shieldConfidence, 0, 100);
  m.years += 1;
  const [w1, w2] = CALENDAR.windows;
  const nextWin = g.week < w2[0] ? { season: g.season, from: w2[0], to: w2[1] } : { season: g.season + 1, from: w1[0], to: w1[1] };
  g.soul.shieldPromise = { ...nextWin, kept: false, proposals: 0 };
  return `Blindaste a ${m.name}: ${fmtExact(d.shield)} de aumento y la promesa de aprobar un pedido en la próxima ventana.`;
}

export function resolveManagerPick(g: Game, d: Extract<Decision, { kind: 'managerPick' }>, option: string): string {
  const u = userClub(g);
  const c = d.candidates.find((x) => x.id === option) ?? d.candidates.find((x) => x.id === d.defaultOption) ?? d.candidates[0];
  if (!c) return 'Sin cambios en el banco.';
  if (c.id === 'actual' || (c.kind === 'interino' && u.manager.name === c.manager.name)) return `${u.manager.name} sigue en el banco.`;
  if (c.fee > 0) debit(u, 'managerOut', c.fee);
  u.manager = { ...c.manager, years: MANAGER.contractYears, seasonsAtClub: 0 };
  if (c.approval) u.approval = clamp(u.approval + c.approval, 0, 100);
  g.soul.backedManager = null;
  g.soul.managerRenewBlocked = false;
  if (c.kind === 'exIdolo') {
    g.soul.formerIdolManagers = g.soul.formerIdolManagers.filter((f) => f.name !== c.manager.name);
    return `${c.manager.name}, ídolo del club, asume como DT. La hinchada lo recibe con los brazos abiertos.`;
  }
  return `${c.manager.name} es el nuevo DT${c.fee > 0 ? ` (${fmtExact(c.fee)})` : ''}.`;
}

/** Promesa de blindaje: aprobar un pedido la cumple; vetar en la ventana duplica la penalización. */
export function noteProposalForPromise(g: Game, approved: boolean): number {
  const sp = g.soul.shieldPromise;
  if (!sp || sp.season !== g.season || g.week < sp.from || g.week > sp.to) return 0;
  sp.proposals++;
  const m = userClub(g).manager;
  if (approved && !sp.kept) {
    sp.kept = true;
    m.confidence = clamp(m.confidence + SOUL.poaching.promiseKeptConfidence, 0, 100);
    addNews(g, `Cumpliste la promesa a ${m.name}: su lealtad crece.`);
    return 0;
  }
  // Veto con la promesa vigente: penalización doble (se suma otra vez la del veto).
  if (!approved && !sp.kept) {
    m.confidence = clamp(m.confidence + MANAGER.vetoConfidence, 0, 100);
    return MANAGER.vetoConfidence;
  }
  return 0;
}

/* ------------------------------------------------------------------ */
/* Ganchos semanales y de cierre                                       */
/* ------------------------------------------------------------------ */

/** Fin de semana (solo el usuario): infiltración, promesa vencida y relación con el DT. */
export function soulWeekEnd(g: Game): void {
  const u = userClub(g);
  const di = g.soul.delayedInjury;
  if (di && di.season === g.season && di.week <= g.week) {
    const p = u.squad.find((x) => x.id === di.playerId);
    if (p && chance(soulRng(g, 'infiltracion'), di.chance)) {
      p.injury = Math.max(p.injury, di.weeks);
      addNews(g, `La infiltración salió mal: ${p.name} afuera ${di.weeks} semanas.`);
    }
    g.soul.delayedInjury = null;
  }
  const sp = g.soul.shieldPromise;
  if (sp && sp.season === g.season && g.week >= sp.to) {
    if (!sp.kept && sp.proposals > 0) {
      u.manager.confidence = clamp(u.manager.confidence + SOUL.poaching.promiseBrokenConfidence, 0, 100);
      addNews(g, `No cumpliste la promesa a ${u.manager.name}: la relación se resiente.`);
    }
    g.soul.shieldPromise = null;
  }
  if (g.soul.managerRenewBlocked && u.manager.confidence >= SOUL.poaching.rebuildConfidence) {
    g.soul.managerRenewBlocked = false;
    addNews(g, `${u.manager.name} recompuso la relación con la directiva: vuelve a estar dispuesto a renovar.`);
  }
}

/** Despido del DT: si se lo había respaldado en el ultimátum hace poco, la hinchada lo vive como contradicción. */
export function contradictionPenalty(g: Game): number {
  const b = g.soul.backedManager;
  const u = userClub(g);
  g.soul.backedManager = null;
  if (!b || b.name !== u.manager.name || b.season !== g.season || g.week - b.week > SOUL.dilemmas.contradictionWeeks) return 0;
  u.approval = clamp(u.approval + SOUL.dilemmas.contradictionApproval, 0, 100);
  addNews(g, `Contradicción: hace ${g.week - b.week} semanas respaldaste a ${b.name} en público.`);
  return SOUL.dilemmas.contradictionApproval;
}

/** Ídolos activos del club. */
export const activeIdols = (c: Club): Player[] => c.squad.filter((p) => p.isIdol);
