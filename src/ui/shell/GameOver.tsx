import { ACHIEVEMENTS, LOWEST_TIER, TIERS, clubDebtCap, fmtMoney, positionOf, standings, userClub, type Game, type Tier } from '../../engine';
import { useState } from 'react';
import { Btn, Empty, JumpRow, Pill, Screen, Stat } from '../kit';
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
    byYear.set(h.season, { season: h.season, year: h.year, tier: h.tier, position: h.position, points: h.points, titles: [], move: moves.get(h.season) ?? null, unfinished: false });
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
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z" />
      <path d="M17 6h3v1a4 4 0 0 1-4 4M7 6H4v1a4 4 0 0 0 4 4" />
    </svg>
  );
}

function RecordRow({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="shrink-0 text-sm text-[#A1A1AA]">{label}</dt>
      <dd className="min-w-0 text-right">
        <div className="truncate text-sm font-semibold tabular-nums">{value}</div>
        {sub && <div className="truncate text-[11px] text-[#A1A1AA]">{sub}</div>}
      </dd>
    </div>
  );
}

type Sub = 'career' | 'trophies' | 'achievements' | 'records' | null;

/** Game Over a pantalla fija: motivo, resumen y saltos a carrera, vitrina, logros y récords. */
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

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col text-[#F5F5F7] tabular-nums">
      <div className="min-h-0 flex-1 space-y-2 overflow-hidden">
        <section className="rounded-xl border border-[#EF4444]/40 bg-gradient-to-b from-[#EF4444]/15 to-[#1C1C1E] p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#EF4444]">
            Fin de la gestión{over ? ` · ${seasonName(over.season)} · semana ${over.week}` : ''}
          </p>
          <h2 className="font-display text-3xl font-bold uppercase leading-tight text-[#EF4444]">Game Over</h2>
          <p className="font-display text-base font-bold uppercase leading-tight text-[#F5F5F7]">{cause.title}</p>
          <p className="mt-1 line-clamp-2 text-sm text-[#F5F5F7]">{over?.reason ?? 'La gestión terminó.'}</p>
          {cause.kind === 'admin' && (
            <p className="mt-1 text-xs text-[#A1A1AA] tabular-nums">
              Caja final <span className="font-semibold text-[#EF4444]">{fmtExact(club.balance)}</span> · tope {fmtExact(-clubDebtCap(club))}
            </p>
          )}
        </section>
        <div className="grid grid-cols-2 gap-1.5">
          <Stat label="Temporadas" value={String(rows.length)} />
          <Stat label="Trofeos" value={String(game.trophies.length)} tone={game.trophies.length > 0 ? 'good' : undefined} />
          <Stat label="Ascensos · descensos" value={`${club.stats.promotions} · ${club.stats.relegations}`} />
          <Stat label="Mejor división" value={TIERS[bestTier].code} sub={TIERS[bestTier].name} />
        </div>
        <JumpRow title="Tu carrera" sub={last ? `Última: ${seasonYears(last.year)} · ${TIERS[last.tier].code} · ${last.position > 0 ? `${last.position}°` : 'sin terminar'}` : undefined} onClick={() => setSub('career')} />
        <JumpRow title="Vitrina" sub={game.trophies.length === 0 ? 'Sin trofeos esta vez' : `${game.trophies.length} trofeo${game.trophies.length === 1 ? '' : 's'}`} onClick={() => setSub('trophies')} />
        <JumpRow title="Logros" sub={`${unlocked} de ${ACHIEVEMENTS.length} desbloqueados`} onClick={() => setSub('achievements')} />
        <JumpRow title="Récords del club" sub="Goleadas, público, ventas y fichajes" onClick={() => setSub('records')} />
      </div>
      <div className="shrink-0 border-t border-[#2C2C2E] pb-[max(8px,env(safe-area-inset-bottom))] pt-2">
        <Btn tone="primary" full onClick={onRestart}>
          Nueva Carrera
        </Btn>
        <p className="mt-1 text-center text-[11px] text-[#A1A1AA]">Antes podés exportar esta partida desde Ajustes.</p>
      </div>

      {sub === 'career' && (
        <Screen title="Tu carrera" onBack={back} backLabel="Resumen" scroll>
          <ol className="divide-y divide-[#2C2C2E]">
            {rows.map((r) => (
              <li key={r.season} className="py-2">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold tabular-nums">
                      {seasonYears(r.year)} · {TIERS[r.tier].code}
                    </div>
                    <div className="truncate text-[11px] text-[#A1A1AA]">{TIERS[r.tier].name}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-display text-lg font-bold leading-tight tabular-nums">
                      {r.position > 0 ? `${r.position}°` : '—'}
                      {r.move === 'up' && <span className="ml-1 text-[#10B981]" aria-label="ascenso">▲</span>}
                      {r.move === 'down' && <span className="ml-1 text-[#EF4444]" aria-label="descenso">▼</span>}
                    </div>
                    <div className="text-[11px] text-[#A1A1AA] tabular-nums">{r.unfinished ? 'sin terminar' : `${r.points} pts`}</div>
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
            <ul className="space-y-1.5">
              {game.trophies.map((t, i) => (
                <li key={`${t.season}:${t.kind}:${i}`} className="flex items-center gap-2 rounded-lg bg-[#1C1C1E] px-2 py-1.5">
                  <TrophyIcon className="shrink-0 text-[#F59E0B]" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{t.name}</div>
                    <div className="truncate text-[11px] text-[#A1A1AA] tabular-nums">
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
          <ul className="space-y-1.5">
            {ACHIEVEMENTS.map((a) => {
              const u = game.achievements[a.id];
              return (
                <li key={a.id} className={`flex items-start gap-2 rounded-lg px-2 py-1.5 ${u ? 'bg-[#10B981]/10' : 'bg-[#1C1C1E] opacity-60'}`}>
                  <span aria-hidden className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${u ? 'bg-[#10B981] text-[#121212]' : 'bg-[#2C2C2E] text-[#A1A1AA]'}`}>
                    {u ? '✓' : '·'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold">
                      {a.name}
                      <span className="sr-only">{u ? ' (desbloqueado)' : ' (bloqueado)'}</span>
                    </div>
                    <div className="text-[11px] leading-snug text-[#A1A1AA]">{a.description}</div>
                    {u && <div className="text-[11px] text-[#10B981] tabular-nums">{seasonName(u.season)}</div>}
                  </div>
                </li>
              );
            })}
          </ul>
        </Screen>
      )}
      {sub === 'records' && (
        <Screen title="Récords del club" onBack={back} backLabel="Resumen">
          <dl className="divide-y divide-[#2C2C2E]">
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
