import { ACHIEVEMENTS, LOWEST_TIER, TIERS, clubDebtCap, fmtMoney, positionOf, standings, userClub, type Game, type Tier } from '../../engine';
import { useState, type ReactNode } from 'react';
import { Btn, COLORS, Empty, JumpTile, Pill, Screen, tint } from '../kit';
import { Crest } from '../Crest';
import { fmtExact } from '../match/money';
import { fmtInt, seasonYears } from './format';

interface CareerRow {
  season: number;
  year: number;
  tier: Tier;
  position: number;
  points: number;
  titles: string[];
  move: 'up' | 'down' | null;
  unfinished: boolean;
}

/**
 * Carrera temporada por temporada. El historial completo (`seasonHistory`) se graba en el Paso 4 del cierre;
 * si la partida terminó antes (descenso de N6 en el veredicto o administración a mitad de temporada),
 * se completa con el resumen del Paso 1 (`history`) o con la tabla en curso.
 */
function careerRows(g: Game): CareerRow[] {
  const byYear = new Map<number, CareerRow>();
  const moves = new Map(g.history.map((h) => [h.season, h.promoted ? ('up' as const) : h.relegated ? ('down' as const) : null]));
  for (const r of g.seasonHistory) {
    byYear.set(r.season, {
      season: r.season,
      year: r.year,
      tier: r.tier,
      position: r.position,
      points: r.points,
      titles: r.titles,
      move: moves.get(r.season) ?? null,
      unfinished: false,
    });
  }
  for (const h of g.history) {
    if (byYear.has(h.season)) continue;
    byYear.set(h.season, {
      season: h.season,
      year: h.year,
      tier: h.tier,
      position: h.position,
      points: h.points,
      titles: [],
      move: moves.get(h.season) ?? null,
      unfinished: false,
    });
  }
  if (!byYear.has(g.season)) {
    const u = userClub(g);
    const row = g.tables[u.tier][u.id];
    const played = standings(g, u.tier).some((r) => r.p > 0);
    byYear.set(g.season, {
      season: g.season,
      year: g.year,
      tier: u.tier,
      position: played ? positionOf(g, u.id) : 0,
      points: row?.pts ?? 0,
      titles: [],
      move: null,
      unfinished: true,
    });
  }
  return [...byYear.values()].sort((a, b) => a.season - b.season);
}

/** Causa del Game Over a partir del motivo que deja el motor (texto plano). */
function causeOf(reason: string): { title: string; kind: 'admin' | 'descenso' | 'otro' } {
  if (/administraci/i.test(reason)) return { title: 'Administración: 4 semanas bajo el tope de deuda', kind: 'admin' };
  if (/descend/i.test(reason)) return { title: `Descenso de ${TIERS[LOWEST_TIER].code}: club desafiliado`, kind: 'descenso' };
  return { title: 'Fin de la gestión', kind: 'otro' };
}

function TrophyIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z" />
      <path d="M17 6h3v1a4 4 0 0 1-4 4M7 6H4v1a4 4 0 0 0 4 4" />
    </svg>
  );
}

function RecordRow({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="shrink-0 text-sm text-mute">{label}</dt>
      <dd className="min-w-0 text-right">
        <div className="truncate text-sm font-semibold tabular-nums">{value}</div>
        {sub && <div className="truncate text-[11px] text-mute">{sub}</div>}
      </dd>
    </div>
  );
}

type Sub = 'career' | 'trophies' | 'achievements' | 'records' | null;

/** Cifra protagonista del veredicto final según la causa. */
function heroFigure(
  game: Game,
  kind: 'admin' | 'descenso' | 'otro',
  last: CareerRow | undefined,
  seasons: number,
): { label: string; value: string; sub: ReactNode; bad: boolean } {
  const club = userClub(game);
  if (kind === 'admin') {
    const cap = <span className="whitespace-nowrap font-semibold text-ink">{fmtExact(-clubDebtCap(club))}</span>;
    return { label: 'Caja final', value: fmtExact(club.balance), sub: <>Tope de deuda {cap}</>, bad: true };
  }
  if (kind === 'descenso' && last && last.position > 0) {
    const clubs = Object.keys(game.tables[last.tier] ?? {}).length || 20;
    return { label: 'Puesto final', value: `${last.position}°`, sub: `de ${clubs} · ${TIERS[last.tier].name}`, bad: true };
  }
  return { label: 'Temporadas al mando', value: String(seasons), sub: club.name, bad: false };
}

/** Game Over a pantalla fija: veredicto con la cifra protagonista y saltos a carrera, vitrina, logros y récords. */
export function GameOver({ game, onRestart }: { game: Game; onRestart: () => void }) {
  const [sub, setSub] = useState<Sub>(null);
  const club = userClub(game);
  const rows = careerRows(game);
  const yearOf = new Map(rows.map((r) => [r.season, r.year]));
  const seasonName = (s: number) => {
    const y = yearOf.get(s);
    return y !== undefined ? `Temporada ${s} (${seasonYears(y)})` : `Temporada ${s}`;
  };
  const bestTier = rows.reduce<Tier>((best, r) => (r.tier < best ? r.tier : best), club.tier);
  const unlocked = ACHIEVEMENTS.filter((a) => game.achievements[a.id]).length;
  const rec = club.records;
  const over = game.gameOver;
  const cause = causeOf(over?.reason ?? '');
  const back = () => setSub(null);
  const last = rows[rows.length - 1];
  const first = rows[0];
  const fig = heroFigure(game, cause.kind, last, rows.length);
  const trophies = game.trophies.length;
  const span = first && last ? (first.year === last.year ? seasonYears(first.year) : `${seasonYears(first.year)} – ${seasonYears(last.year)}`) : '';

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col text-ink tabular-nums">
      <div data-scroll-body="fixed" className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden pb-2">
        <section
          className="surface relative flex flex-[1_0_auto] flex-col overflow-hidden rounded-2xl px-4 pb-3.5 pt-3"
          style={{
            backgroundImage: `radial-gradient(130% 90% at 0% 0%, ${tint(COLORS.red, 0.24)}, transparent 62%), linear-gradient(160deg, ${tint(club.primary, 0.14)}, transparent 70%)`,
          }}
          aria-label={`Game Over. ${cause.title}`}
        >
          <span aria-hidden className="pointer-events-none absolute -right-10 top-1/2 -translate-y-1/2 opacity-[0.08] grayscale">
            <Crest crest={club.crest} size={200} />
          </span>
          <p className="label relative truncate text-bad">{over ? `Temporada ${over.season} · semana ${over.week}` : 'Fin de la gestión'}</p>
          <h2 className="relative mt-0.5 animate-pop font-display text-[60px] font-extrabold uppercase leading-[0.9] tracking-tight text-bad">Game Over</h2>
          <p className="relative mt-1 animate-enter-up font-display text-lg font-bold uppercase leading-tight text-ink" style={{ animationDelay: '220ms' }}>
            {cause.title}
          </p>
          {cause.kind === 'otro' && over && <p className="relative mt-0.5 line-clamp-2 text-sm text-ink/90">{over.reason}</p>}
          {/* La cifra va abajo, en su propio renglón: con montos de N1 (−£46.787.141) no hay lugar para el tope al costado. */}
          <div className="relative mt-auto min-w-0 border-t border-line/70 pt-2.5">
            <div className="label animate-enter" style={{ animationDelay: '320ms' }}>
              {fig.label}
            </div>
            <div
              className={`animate-pop whitespace-nowrap font-display text-[44px] font-extrabold leading-none tabular-nums ${fig.bad ? 'text-bad' : 'text-ink'}`}
              style={{ animationDelay: '380ms' }}
            >
              {fig.value}
            </div>
            <p className="mt-1 animate-enter-up text-xs leading-snug text-mute" style={{ animationDelay: '480ms' }}>
              {fig.sub}
            </p>
            {span && (
              <p className="mt-1.5 truncate animate-enter text-xs text-mute" style={{ animationDelay: '560ms' }}>
                {club.name} · {span}
              </p>
            )}
          </div>
        </section>
        <div className="stagger grid shrink-0 grid-cols-2 gap-2">
          <JumpTile
            title="Tu carrera"
            value={`${rows.length} ${rows.length === 1 ? 'temporada' : 'temporadas'}`}
            sub={`Mejor: ${TIERS[bestTier].code} · ▲${club.stats.promotions} ▼${club.stats.relegations}`}
            onClick={() => setSub('career')}
          />
          <JumpTile
            title="Vitrina"
            value={`${trophies} ${trophies === 1 ? 'trofeo' : 'trofeos'}`}
            sub={trophies === 0 ? 'Sin títulos esta vez' : (game.trophies[trophies - 1]?.name ?? '')}
            tone={trophies > 0 ? 'good' : undefined}
            onClick={() => setSub('trophies')}
          />
          <JumpTile
            title="Logros"
            value={`${unlocked}/${ACHIEVEMENTS.length}`}
            sub={unlocked === 0 ? 'Sin logros' : 'Desbloqueados'}
            tone={unlocked > 0 ? 'good' : undefined}
            onClick={() => setSub('achievements')}
          />
          <JumpTile
            title="Récords"
            value={rec.biggestWin ? `${rec.biggestWin.gf}–${rec.biggestWin.ga}` : '—'}
            sub={rec.biggestWin ? 'Mayor goleada' : 'Goleadas, público y ventas'}
            onClick={() => setSub('records')}
          />
        </div>
      </div>
      <div className="shrink-0 border-t border-line pb-[max(8px,env(safe-area-inset-bottom))] pt-2">
        <span className="block animate-enter-up" style={{ animationDelay: '300ms' }}>
          <Btn tone="primary" full onClick={onRestart}>
            Nueva carrera
          </Btn>
        </span>
        <p className="mt-1 text-center text-[11px] text-mute">Antes podés exportar esta partida desde Ajustes.</p>
      </div>

      {sub === 'career' && (
        <Screen title="Tu carrera" onBack={back} backLabel="Resumen" scroll>
          <ol className="stagger space-y-1.5">
            {rows.map((r) => (
              <li key={r.season} className="surface rounded-2xl px-3 py-2">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold tabular-nums">
                      {seasonYears(r.year)} · {TIERS[r.tier].code}
                    </div>
                    <div className="truncate text-[11px] text-mute">{TIERS[r.tier].name}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-display text-lg font-bold leading-tight tabular-nums">
                      {r.position > 0 ? `${r.position}°` : '—'}
                      {r.move === 'up' && (
                        <span className="ml-1 text-ok" aria-label="ascenso">
                          ▲
                        </span>
                      )}
                      {r.move === 'down' && (
                        <span className="ml-1 text-bad" aria-label="descenso">
                          ▼
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-mute tabular-nums">{r.unfinished ? 'sin terminar' : `${r.points} pts`}</div>
                  </div>
                </div>
                {r.titles.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {r.titles.map((t) => (
                      <Pill key={t} tone="good">
                        {t}
                      </Pill>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ol>
        </Screen>
      )}
      {sub === 'trophies' && (
        <Screen title="Vitrina" onBack={back} backLabel="Resumen" scroll>
          {game.trophies.length === 0 ? (
            <Empty>Sin trofeos esta vez.</Empty>
          ) : (
            <ul className="stagger space-y-1.5">
              {game.trophies.map((t, i) => (
                <li key={`${t.season}:${t.kind}:${i}`} className="surface flex min-h-[52px] items-center gap-2.5 rounded-2xl px-3 py-2">
                  <TrophyIcon className="shrink-0 text-warn" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{t.name}</div>
                    <div className="truncate text-[11px] text-mute tabular-nums">
                      {seasonName(t.season)} · {TIERS[t.tier].code}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Screen>
      )}
      {sub === 'achievements' && (
        <Screen title={`Logros · ${unlocked}/${ACHIEVEMENTS.length}`} onBack={back} backLabel="Resumen" scroll>
          <ul className="stagger space-y-1.5">
            {ACHIEVEMENTS.map((a) => {
              const u = game.achievements[a.id];
              return (
                <li key={a.id} className={`surface flex items-start gap-2.5 rounded-2xl px-3 py-2 ${u ? 'ring-1 ring-inset ring-ok/30' : 'opacity-60'}`}>
                  <span
                    aria-hidden
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${u ? 'bg-ok text-bg' : 'bg-line text-mute'}`}
                  >
                    {u ? '✓' : '·'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold">
                      {a.name}
                      <span className="sr-only">{u ? ' (desbloqueado)' : ' (bloqueado)'}</span>
                    </div>
                    <div className="text-[11px] leading-snug text-mute">{a.description}</div>
                    {u && <div className="text-[11px] text-ok tabular-nums">{seasonName(u.season)}</div>}
                  </div>
                </li>
              );
            })}
          </ul>
        </Screen>
      )}
      {sub === 'records' && (
        <Screen title="Récords del club" onBack={back} backLabel="Resumen">
          <dl className="surface animate-enter-up divide-y divide-line rounded-2xl px-3.5">
            <RecordRow
              label="Mayor goleada"
              value={rec.biggestWin ? `${rec.biggestWin.gf}–${rec.biggestWin.ga}` : '—'}
              sub={rec.biggestWin ? `vs ${rec.biggestWin.opponent} · temp. ${rec.biggestWin.season}` : undefined}
            />
            <RecordRow
              label="Récord de público"
              value={rec.recordAttendance ? fmtInt(rec.recordAttendance.attendance) : '—'}
              sub={rec.recordAttendance ? `vs ${rec.recordAttendance.opponent} · temp. ${rec.recordAttendance.season}` : undefined}
            />
            <RecordRow
              label="Venta récord"
              value={rec.recordSale ? fmtMoney(rec.recordSale.amount) : '—'}
              sub={rec.recordSale ? `${rec.recordSale.player} · temp. ${rec.recordSale.season}` : undefined}
            />
            <RecordRow
              label="Fichaje récord"
              value={rec.recordSigning ? fmtMoney(rec.recordSigning.amount) : '—'}
              sub={rec.recordSigning ? `${rec.recordSigning.player} · temp. ${rec.recordSigning.season}` : undefined}
            />
            <RecordRow label="Goleador histórico" value={rec.allTimeTopScorer ? `${rec.allTimeTopScorer.goals} goles` : '—'} sub={rec.allTimeTopScorer?.name} />
            <RecordRow label="Más partidos" value={rec.allTimeTopApps ? `${rec.allTimeTopApps.apps} PJ` : '—'} sub={rec.allTimeTopApps?.name} />
          </dl>
        </Screen>
      )}
    </div>
  );
}
