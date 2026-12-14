/**
 * Copa Continental: 16 clubes a partido único (octavos, cuartos, semis y final neutral) en semanas fijas
 * que no chocan con la Copa Nacional. Los clubes de la liga juegan contra rivales continentales generados.
 */
import { int, pick, poisson, range, shuffle } from './rng';
import { APPROVAL_BANDS, CONTINENTAL, MATCH } from './tiers.config';
import type { Club, ContinentalState, ContinentalTie, Game, WeekReport } from './types';
import { credit, pitchWear } from './economy';
import { finishUserMatch, injurySnapshot, rivalSide, timelineSide } from './timeline';
import { aftermath, lambdas, penaltyShootout, sideFactors, simulateMatch, toBars } from './match';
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

/** Cruces que tiene el cuadro de 16 en la ronda `r` (8, 4, 2 y 1): tope de ingleses que juegan contra rivales generados. */
export function bracketTiesAt(r: number): number {
  return CONTINENTAL.bracketTies[r] ?? 1;
}

/** Cierra el recorrido del perdedor o del campeón. El campeón se asigna una sola vez por edición. */
function crownOrEliminate(g: Game, cup: ContinentalState, c: Club, r: number, won: boolean): void {
  const last = r === CONTINENTAL.rounds.length - 1;
  if (won && last && !cup.winner) {
    cup.winner = c.id;
    finishRun(g, c, r, true);
  } else if (!won || last) finishRun(g, c, r, false);
}

/** Cruce de un club inglés contra un rival generado (el comportamiento original de la copa). */
function playGeneratedTie(g: Game, cup: ContinentalState, report: WeekReport, id: string, r: number): boolean {
  const [lo, hi] = CONTINENTAL.rivalOvr[r] as readonly [number, number];
  const neutral = r === CONTINENTAL.rounds.length - 1;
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
  // Defensa para partidas viejas: si la final ya tiene campeón, nadie más la gana.
  if (won && r === CONTINENTAL.rounds.length - 1 && cup.winner) won = false;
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
  crownOrEliminate(g, cup, c, r, won);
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
  return won;
}

/**
 * Cruce entre dos clubes ingleses (derbi): un partido real de dos equipos. Localía sorteada con `g.rng` antes de la
 * final y cancha neutral en la final. Deja un cruce por club en `cup.ties` (cada uno desde su punto de vista).
 * Devuelve el ganador.
 */
function playDerby(g: Game, cup: ContinentalState, report: WeekReport, idA: string, idB: string, r: number): string {
  const neutral = r === CONTINENTAL.rounds.length - 1;
  let a = getClub(g, idA);
  let b = getClub(g, idB);
  // Localía al azar; en cancha neutral el usuario figura como "local" de la planilla (convención de la UI).
  if (!neutral) {
    if (int(g.rng, 0, 1) === 1) [a, b] = [b, a];
  } else if (b.isUser) [a, b] = [b, a];
  const round = CONTINENTAL.rounds[r] as string;
  const { result, homeXI, awayXI } = simulateMatch(g, a, b, { comp: 'Continental', round, neutral, knockout: true });
  const winnerId = result.winner as string;
  const loser = winnerId === a.id ? b : a;
  const winner = winnerId === a.id ? a : b;
  const ovrA = Math.round(result.bars.home.base * 10) / 10;
  const ovrB = Math.round(result.bars.away.base * 10) / 10;
  const tieOf = (me: Club, rival: Club, mine: boolean): ContinentalTie => {
    const home = !neutral && mine;
    const pens = result.pens ? (mine ? { for: result.pens.home, against: result.pens.away } : { for: result.pens.away, against: result.pens.home }) : null;
    return {
      clubId: me.id,
      rival: rival.displayName ?? rival.name,
      rivalClubId: rival.id,
      rivalOvr: mine ? ovrB : ovrA,
      home,
      neutral,
      gf: mine ? result.hg : result.ag,
      ga: mine ? result.ag : result.hg,
      pens,
      won: winnerId === me.id,
    };
  };
  const tieA = tieOf(a, b, true);
  const tieB = tieOf(b, a, false);
  cup.ties.push(tieA, tieB);
  // Desgaste a los dos, después de armar las barras (la fecha de liga de esta semana ya lo siente).
  for (const c of [a, b]) c.fatigue = Math.min(-MATCH.physical.min, c.fatigue + CONTINENTAL.fatigue);
  const before = a.isUser || b.isUser ? injurySnapshot(homeXI, awayXI) : null;
  const venue = neutral ? null : a;
  const scorersA = aftermath(g, a, homeXI, result.hg, result.ag, 'Continental', venue);
  const scorersB = aftermath(g, b, awayXI, result.ag, result.hg, 'Continental', venue);
  if (venue) pitchWear(venue);
  if (before) {
    const events = finishUserMatch(g, { hg: result.hg, ag: result.ag, attendance: null }, timelineSide(a, homeXI, scorersA, before), timelineSide(b, awayXI, scorersB, before));
    (a.isUser ? tieA : tieB).events = events;
  }
  if (!(neutral && cup.winner)) credit(winner, 'continental', CONTINENTAL.prizes[r] as number);
  crownOrEliminate(g, cup, winner, r, true);
  crownOrEliminate(g, cup, loser, r, false);
  for (const [c, tie, rival] of [[a, tieA, b], [b, tieB, a]] as const) {
    if (!c.isUser) continue;
    report.continental = tie;
    const pens = tie.pens ? ` (${tie.pens.for}–${tie.pens.against} pen.)` : '';
    const where = neutral ? 'en cancha neutral' : tie.home ? 'de local' : 'de visitante';
    const rname = rival.displayName ?? rival.name;
    addNews(
      g,
      `Copa Continental · ${round}: derbi inglés, ${c.name} ${tie.gf}–${tie.ga}${pens} ${rname} (${where}). ${
        tie.won ? (r === CONTINENTAL.rounds.length - 1 ? `¡Campeones continentales! Premio ${fmtMoney(CONTINENTAL.prizes[r] as number)}.` : `Pasamos de ronda: ${fmtMoney(CONTINENTAL.prizes[r] as number)}.`) : 'Quedamos eliminados.'
      }`,
    );
  }
  return winnerId;
}

/**
 * Juega la ronda continental de la semana (antes de la liga: el desgaste pesa en la fecha de liga).
 * Cuadro de 16: la ronda `r` tiene 8, 4, 2 o 1 cruces. Con `n` ingleses vivos y n <= cruces, cada uno juega contra un
 * rival generado (comportamiento original, mismo orden de azar). Con n > cruces hacen falta n − cruces derbis entre
 * ingleses: se sortean con `g.rng` y el resto juega contra rivales generados. Así hay un único campeón por edición.
 */
export function playContinentalRound(g: Game, report: WeekReport): void {
  const cup = g.continentalCup;
  const r = continentalRoundAt(g.week);
  if (!cup || r < 0 || cup.round !== r || cup.alive.length === 0) return;
  const winners = new Set<string>();
  const solos = [...cup.alive];
  // Tope n/2 por si una partida vieja llega con más ingleses vivos de los que admite el cuadro.
  const derbies = Math.min(Math.max(0, cup.alive.length - bracketTiesAt(r)), Math.floor(cup.alive.length / 2));
  if (derbies > 0) {
    // Sorteo del cuadro (solo en el caso de choque): los primeros 2k forman k derbis, el resto juega contra generados.
    const order = shuffle(g.rng, [...cup.alive]);
    for (let i = 0; i < derbies; i++) winners.add(playDerby(g, cup, report, order[2 * i] as string, order[2 * i + 1] as string, r));
    const paired = new Set(order.slice(0, 2 * derbies));
    solos.splice(0, solos.length, ...cup.alive.filter((id) => !paired.has(id)));
  }
  for (const id of solos) if (playGeneratedTie(g, cup, report, id, r)) winners.add(id);
  cup.alive = cup.alive.filter((id) => winners.has(id));
  cup.round = r + 1;
}

/** Ronda alcanzada por un club en la copa continental de la temporada (o '—'). */
export function continentalReached(g: Game, id: string): string {
  const cup = g.continentalCup;
  if (!cup || !cup.entrants.includes(id)) return '—';
  return cup.reached[id] ?? (cup.alive.includes(id) ? (CONTINENTAL.rounds[cup.round] ?? 'En carrera') : '—');
}
