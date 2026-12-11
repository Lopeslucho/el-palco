/**
 * Mundo y migración de partidas: rivales clásicos (Fase 3) y carga de partidas de Fase 1 sin los campos nuevos.
 */
import { TIER_LIST } from './tiers.config';
import type { Club, ClubRecords, Game, Player, SeasonRecord, Trophy } from './types';
import { TIERS } from './tiers.config';

export function emptyRecords(): ClubRecords {
  return { biggestWin: null, recordAttendance: null, recordSale: null, recordSigning: null, allTimeTopScorer: null, allTimeTopApps: null };
}

/**
 * Rivales clásicos simétricos y determinísticos: en cada división, los clubes ordenados por estatura
 * se emparejan de a dos con su vecino más cercano (si el rival de A es B, el de B es A).
 */
export function assignRivals(g: Game): void {
  for (const t of TIER_LIST) {
    const clubs = g.divisions[t]
      .map((id) => g.clubs[id])
      .filter((c): c is Club => c !== undefined)
      .sort((a, b) => b.stature - a.stature || a.id.localeCompare(b.id));
    for (let i = 0; i + 1 < clubs.length; i += 2) {
      const a = clubs[i] as Club;
      const b = clubs[i + 1] as Club;
      a.rivalClubId = b.id;
      b.rivalClubId = a.id;
    }
    // División impar (no ocurre con 20 clubes): el último queda con el anterior.
    if (clubs.length % 2 === 1 && clubs.length > 1) (clubs[clubs.length - 1] as Club).rivalClubId = (clubs[clubs.length - 2] as Club).id;
  }
}

function migratePlayer(p: Player): void {
  const q = p as Partial<Player> & Player;
  q.careerApps ??= 0;
  q.careerGoals ??= 0;
  q.seasonsAtClub ??= 0;
}

/**
 * Carga una partida (Fase 1 o actual) e inicializa con valores válidos todo campo nuevo que falte.
 * Idempotente: aplicada a una partida actual no cambia nada.
 */
export function migrateGame(raw: Game): Game {
  const g = raw as Game & { version: number };
  let missingRival = false;
  for (const c of Object.values(g.clubs)) {
    const k = c as Partial<Club> & Club;
    if (!k.rivalClubId || !g.clubs[k.rivalClubId]) missingRival = true;
    k.ffpHistory ??= [];
    k.ffpRestrictionSeason ??= null;
    k.records ??= emptyRecords();
    k.manager.years ??= 3;
    for (const p of k.squad) migratePlayer(p);
    for (const p of k.loanedOut ?? []) migratePlayer(p);
  }
  if (missingRival) assignRivals(g);
  const h = g as Partial<Game> & Game;
  h.closing ??= null;
  h.continentalCup ??= null;
  h.preseason ??= {
    season: g.season,
    sponsorDone: g.week > 1 || g.clubs[g.userId]?.sponsor != null,
    pricingDone: g.week > 1,
    directiveDone: g.week > 1,
  };
  if (!h.seasonHistory) {
    h.seasonHistory = g.history.map(
      (s): SeasonRecord => ({
        season: s.season,
        year: s.year,
        tier: s.tier,
        position: s.position,
        points: s.points,
        goalDiff: 0,
        net: s.net,
        finalBalance: s.balance,
        approval: s.approval,
        manager: '',
        cupRound: s.cup,
        continentalRound: '—',
        titles: [],
      }),
    );
  }
  if (!h.trophies) {
    const t: Trophy[] = [];
    for (const s of g.history) {
      if (s.position === 1) t.push({ kind: 'Liga', season: s.season, tier: s.tier, name: `Campeón de la ${TIERS[s.tier].name}` });
      if (s.promoted) t.push({ kind: 'Ascenso', season: s.season, tier: s.tier, name: `Ascenso desde la ${TIERS[s.tier].name}` });
      if (s.cup === 'Campeón') t.push({ kind: 'Copa Nacional', season: s.season, tier: s.tier, name: 'Copa Nacional' });
    }
    h.trophies = t;
  }
  h.achievements ??= {};
  g.version = 2;
  return g;
}
