/**
 * Copa Continental: 16 clubes a partido único (octavos, cuartos, semis y final neutral) en semanas fijas
 * que no chocan con la Copa Nacional. Los clubes de la liga juegan contra rivales continentales generados.
 */
import { int, pick, poisson, range } from './rng';
import { APPROVAL_BANDS, CONTINENTAL, MATCH } from './tiers.config';
import type { Club, ContinentalTie, Game, WeekReport } from './types';
import { credit, pitchWear } from './economy';
import { finishUserMatch, injurySnapshot, rivalSide, timelineSide } from './timeline';
import { aftermath, lambdas, penaltyShootout, sideFactors, toBars } from './match';
import { bestXI, xiMorale } from './players';
import { addNews, clamp, club as getClub, fmtDecimal, fmtMoney, standings } from './util';

const RIVAL_CITIES = ['Valmora', 'Lisbreck', 'Port Antal', 'Kristavik', 'San Orvieto', 'Bréhal', 'Ostrava Nova', 'Mirandel', 'Hallensee', 'Aldervik', 'Castellón Real', 'Noordhaven'];
const RIVAL_SUFFIX = ['FC', 'Athletic', 'Sporting', 'Union', 'Racing', 'Olympique', 'Real'];
const HOME_ADVANTAGE = (APPROVAL_BANDS.find((b) => b.name === 'Estable')?.home ?? 1.8) as number;

/** Clasificados para la temporada próxima: Top 4 de N1 + campeón de Copa (si ya estaba en el Top 4, entra el 5°). */
export function qualifyContinental(g: Game): string[] {
  const table = standings(g, 1).map((r) => r.id);
  const out = table.slice(0, CONTINENTAL.leagueSlots);
  const champ = g.cup.winner;
  if (champ && !out.includes(champ)) out.push(champ);
  else {
    const fifth = table[CONTINENTAL.leagueSlots];
    if (fifth) out.push(fifth);
  }
  return out;
}

/** Arranca la copa de la temporada: cobra la clasificación (semana 1) a cada participante. */
export function startContinental(g: Game): void {
  const entrants = [...g.continental];
  g.continentalCup = entrants.length
    ? { season: g.season, entrants, alive: [...entrants], round: 0, ties: [], reached: {}, winner: null }
    : null;
  for (const id of entrants) credit(getClub(g, id), 'continental', CONTINENTAL.prizeEntry);
}

/** ¿Esta semana hay ronda continental? */
export function continentalRoundAt(week: number): number {
  return (CONTINENTAL.weeks as readonly number[]).indexOf(week);
}

function finishRun(g: Game, c: Club, round: number, champion: boolean): void {
  const cup = g.continentalCup;
  if (!cup) return;
  const label = champion ? 'Campeón' : (CONTINENTAL.rounds[round] as string);
  cup.reached[c.id] = label;
  if (champion) {
    c.approval = clamp(c.approval + CONTINENTAL.approvalChampion, 0, 100);
    c.reputation = clamp(c.reputation + CONTINENTAL.reputationChampion, 0, 1);
  } else if (round >= 2) {
    c.approval = clamp(c.approval + CONTINENTAL.approvalSemis, 0, 100);
    c.reputation = clamp(c.reputation + CONTINENTAL.reputationSemis, 0, 1);
  }
}

/** Juega la ronda continental de la semana (antes de la liga: el desgaste pesa en la fecha de liga). */
export function playContinentalRound(g: Game, report: WeekReport): void {
  const cup = g.continentalCup;
  const r = continentalRoundAt(g.week);
  if (!cup || r < 0 || cup.round !== r || cup.alive.length === 0) return;
  const [lo, hi] = CONTINENTAL.rivalOvr[r] as readonly [number, number];
  const neutral = r === CONTINENTAL.rounds.length - 1;
  const survivors: string[] = [];
  for (const id of cup.alive) {
    const c = getClub(g, id);
    const rivalOvr = Math.round(range(g.rng, lo, hi) * 10) / 10;
    const rival = `${pick(g.rng, RIVAL_SUFFIX)} ${pick(g.rng, RIVAL_CITIES)}`;
    const home = !neutral && int(g.rng, 0, 1) === 1;
    const xi = bestXI(c);
    const mine = toBars(sideFactors(c, xi, { home, neutral, opponent: null }));
    // El rival generado juega a su OVR, más la localía si nos recibe.
    const theirs = rivalOvr + (!home && !neutral ? HOME_ADVANTAGE : 0);
    // λ desde la perspectiva del local de la planilla (nuestro club figura como local si juega en casa).
    const dR = home || neutral ? mine.total - theirs : theirs - mine.total;
    const [lh, la] = lambdas(dR);
    const g1 = poisson(g.rng, lh);
    const g2 = poisson(g.rng, la);
    const gf = home || neutral ? g1 : g2;
    const ga = home || neutral ? g2 : g1;
    let pens: ContinentalTie['pens'] = null;
    let won = gf > ga;
    if (gf === ga) {
      const so = penaltyShootout(
        g.rng,
        { base: mine.base, morale: xiMorale(xi), keeper: xi.find((x) => x.pos === 'POR')?.eff ?? MATCH.missingPlayer, total: mine.total },
        { base: rivalOvr, morale: MATCH.moral.center, keeper: rivalOvr, total: theirs },
      );
      pens = { for: so.home, against: so.away };
      won = so.homeWins;
    }
    const tie: ContinentalTie = { clubId: id, rival, rivalOvr, home, neutral, gf, ga, pens, won };
    cup.ties.push(tie);
    // Jugar suma desgaste: −0,5 de físico en la fecha de liga de esta misma semana.
    c.fatigue = Math.min(-MATCH.physical.min, c.fatigue + CONTINENTAL.fatigue);
    const before = c.isUser ? injurySnapshot(xi) : null;
    // Césped: solo cuenta (y se gasta) el propio estadio cuando se juega de local; en cancha ajena o neutral, factor 1.
    const venue = home && !neutral ? c : null;
    const scorers = aftermath(g, c, xi, gf, ga, 'Continental', venue);
    if (venue) pitchWear(venue);
    if (before) {
      // Línea de tiempo (sub-semilla aislada) y estadísticas de carrera del usuario.
      const me = timelineSide(c, xi, scorers, before);
      const them = rivalSide(rival);
      tie.events = home || neutral ? finishUserMatch(g, { hg: gf, ag: ga, attendance: null }, me, them) : finishUserMatch(g, { hg: ga, ag: gf, attendance: null }, them, me);
    }
    // Cada ronda ganada paga su escalón (sin premio por solo participar).
    if (won) credit(c, 'continental', CONTINENTAL.prizes[r] as number);
    if (won && r === CONTINENTAL.rounds.length - 1) {
      cup.winner = id;
      finishRun(g, c, r, true);
    } else if (!won) finishRun(g, c, r, false);
    if (won) survivors.push(id);
    if (c.isUser) {
      report.continental = tie;
      const score = pens ? `${gf}–${ga} (${pens.for}–${pens.against} pen.)` : `${gf}–${ga}`;
      const where = neutral ? 'en cancha neutral' : home ? 'de local' : 'de visitante';
      addNews(
        g,
        `Copa Continental · ${CONTINENTAL.rounds[r]}: ${c.name} ${score} ${rival} (OVR ${fmtDecimal(rivalOvr)}, ${where}). ${
          won ? (r === 3 ? `¡Campeones continentales! Premio ${fmtMoney(CONTINENTAL.prizes[3])}.` : `Pasamos de ronda: ${fmtMoney(CONTINENTAL.prizes[r] as number)}.`) : 'Quedamos eliminados.'
        }`,
      );
    }
  }
  cup.alive = survivors;
  cup.round = r + 1;
}

/** Ronda alcanzada por un club en la copa continental de la temporada (o '—'). */
export function continentalReached(g: Game, id: string): string {
  const cup = g.continentalCup;
  if (!cup || !cup.entrants.includes(id)) return '—';
  return cup.reached[id] ?? (cup.alive.includes(id) ? (CONTINENTAL.rounds[cup.round] ?? 'En carrera') : '—');
}
