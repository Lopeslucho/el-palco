/**
 * Historial de temporadas, trofeos y logros del club del usuario (Paso 4 del cierre).
 * Todo es contable: se calcula con el estado del Game al cerrar la temporada.
 */
import { ACHIEVEMENT_RULES, TIERS, type Tier } from './tiers.config';
import type { ClosingMovement, Game, SeasonRecord, Trophy } from './types';
import { ledgerExpense, ledgerIncome } from './economy';
import { ffpCounted, ffpVerdict } from './ffp';
import { continentalReached } from './continental';
import { addNews, userClub } from './util';

export interface AchievementDef {
  id: string;
  name: string;
  description: string;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: 'primer-ascenso', name: 'Primer ascenso', description: 'Ascender de división.' },
  { id: 'campeon', name: 'Vuelta olímpica', description: 'Salir campeón de liga.' },
  { id: 'copa', name: 'Noche de copa', description: 'Ganar la Copa Nacional.' },
  { id: 'continental', name: 'Rey del continente', description: 'Ganar la Copa Continental.' },
  { id: 'elite', name: 'En la élite', description: 'Llegar a la Premier League.' },
  { id: 'paliza', name: 'Paliza histórica', description: `Ganar un partido por ${ACHIEVEMENT_RULES.bigWinMargin} goles o más.` },
  { id: 'caja-fuerte', name: 'Caja fuerte', description: 'Cerrar una temporada con caja de al menos la mitad del ingreso anual de la división.' },
  { id: 'estadio-en-llamas', name: 'Estadio en llamas', description: `Cerrar una temporada con aprobación de ${ACHIEVEMENT_RULES.approval} o más.` },
  { id: 'idolo', name: 'Ídolo de la casa', description: `Tener un jugador con ${ACHIEVEMENT_RULES.idolSeasons} temporadas o más en el club.` },
  { id: 'cuentas-claras', name: 'Cuentas claras', description: 'Cumplir el FFP con 3 temporadas de N2–N1 en la ventana.' },
];

/** Trofeos ganados en la temporada que cierra. */
export function seasonTrophies(g: Game, playedTier: Tier, m: ClosingMovement | undefined): Trophy[] {
  const u = userClub(g);
  const t: Trophy[] = [];
  const season = g.season;
  if (m?.position === 1) t.push({ kind: 'Liga', season, tier: playedTier, name: `Campeón de la ${TIERS[playedTier].name}` });
  if (m?.promoted) t.push({ kind: 'Ascenso', season, tier: playedTier, name: `Ascenso desde la ${TIERS[playedTier].name}` });
  if (g.playoffs[playedTier]?.winner === u.id) t.push({ kind: 'Play-off', season, tier: playedTier, name: `Play-off de la ${TIERS[playedTier].name}` });
  if (g.cup.winner === u.id) t.push({ kind: 'Copa Nacional', season, tier: playedTier, name: 'Copa Nacional' });
  if (g.continentalCup?.winner === u.id) t.push({ kind: 'Copa Continental', season, tier: playedTier, name: 'Copa Continental' });
  return t;
}

/** Logros que se cumplen con el estado actual (después del cambio de división). */
export function achievementsMet(g: Game, playedTier: Tier, m: ClosingMovement | undefined): string[] {
  const u = userClub(g);
  const R = ACHIEVEMENT_RULES;
  const out: string[] = [];
  if (m?.promoted) out.push('primer-ascenso');
  if (m?.position === 1) out.push('campeon');
  if (g.cup.winner === u.id) out.push('copa');
  if (g.continentalCup?.winner === u.id) out.push('continental');
  if (u.tier === 1) out.push('elite');
  const w = u.records.biggestWin;
  if (w && w.gf - w.ga >= R.bigWinMargin) out.push('paliza');
  if (u.balance >= TIERS[playedTier].annualRevenue * R.cashShare) out.push('caja-fuerte');
  if (u.approval >= R.approval) out.push('estadio-en-llamas');
  if (u.squad.some((p) => p.seasonsAtClub >= R.idolSeasons)) out.push('idolo');
  const counted = ffpCounted(u.ffpHistory);
  if (counted.length >= 3 && ffpVerdict(u.ffpHistory).level === 'ok') out.push('cuentas-claras');
  return out;
}

/** Paso 4: guarda la temporada en el historial, suma trofeos y desbloquea logros (una sola vez cada uno). */
export function recordSeason(g: Game, playedTier: Tier, m: ClosingMovement | undefined): void {
  const u = userClub(g);
  if (g.seasonHistory.some((r) => r.season === g.season)) return;
  const trophies = seasonTrophies(g, playedTier, m);
  g.trophies.push(...trophies);
  const row = g.tables[playedTier][u.id];
  const record: SeasonRecord = {
    season: g.season,
    year: g.year,
    tier: playedTier,
    position: m?.position ?? 0,
    points: row?.pts ?? 0,
    goalDiff: row ? row.gf - row.ga : 0,
    net: ledgerIncome(u.ledger) - ledgerExpense(u.ledger),
    finalBalance: u.balance,
    approval: u.approval,
    manager: u.manager.name,
    cupRound: g.cup.winner === u.id ? 'Campeón' : (g.cup.eliminated[u.id] ?? '—'),
    continentalRound: g.continentalCup?.winner === u.id ? 'Campeón' : continentalReached(g, u.id),
    titles: trophies.map((t) => t.name),
  };
  g.seasonHistory.push(record);
  for (const id of achievementsMet(g, playedTier, m)) {
    if (g.achievements[id]) continue;
    g.achievements[id] = { season: g.season, week: g.week };
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (def) addNews(g, `Logro desbloqueado: ${def.name}. ${def.description}`);
  }
}
