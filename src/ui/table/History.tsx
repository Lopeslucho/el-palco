/**
 * Historial: récords del club (mosaicos), vitrina de trofeos con su conteo por tipo, los logros con su avance,
 * la trayectoria por temporadas (seasonHistory), las hazañas de copa y los ídolos. Solo lectura del Game.
 */
import { useState } from 'react';
import { ACHIEVEMENTS, TIERS, fmtMoney, userClub, type Game, type Tier, type TrophyKind } from '../../engine';
import { Card, Empty, Pill } from '../kit';
import { Meter } from '../finance/Bars';
import { num, signedMoney } from '../finance/format';
import { ChronicleScreen } from '../closing/Chronicle';

/** Color de cada trofeo como clase de token (la copa SVG pinta con currentColor). */
const TROPHY_TONE: Record<TrophyKind, string> = {
  Liga: 'text-warn',
  Ascenso: 'text-ok',
  'Play-off': 'text-ok',
  'Copa Nacional': 'text-info',
  'Copa Continental': 'text-warn',
};
const TROPHY_PLURAL: Record<TrophyKind, [string, string]> = {
  Liga: ['Liga', 'Ligas'],
  Ascenso: ['Ascenso', 'Ascensos'],
  'Play-off': ['Play-off', 'Play-offs'],
  'Copa Nacional': ['Copa', 'Copas'],
  'Copa Continental': ['Continental', 'Continentales'],
};
const TROPHY_ORDER: TrophyKind[] = ['Copa Continental', 'Liga', 'Copa Nacional', 'Play-off', 'Ascenso'];

/** Copa geométrica en SVG (sin íconos externos); toma el color del texto. */
function Cup({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={`shrink-0 ${className}`}>
      <path d="M9 4h14v6a7 7 0 0 1-14 0V4Z" fill="currentColor" />
      <path d="M9 6H5v2a4 4 0 0 0 4 4M23 6h4v2a4 4 0 0 1-4 4" fill="none" stroke="currentColor" strokeWidth={2} />
      <rect x={14.5} y={16} width={3} height={6} fill="currentColor" />
      <rect x={10} y={22} width={12} height={4} rx={1} fill="currentColor" />
    </svg>
  );
}

function yearOf(game: Game, season: number): number | null {
  return game.seasonHistory.find((s) => s.season === season)?.year ?? (season === game.season ? game.year : null);
}

function seasonText(game: Game, season: number): string {
  const y = yearOf(game, season);
  return y ? `Temporada ${season} · ${y}` : `Temporada ${season}`;
}

const signedInt = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** Mosaico de un récord: rótulo, cifra grande y de quién o contra quién (puede ocupar dos líneas). */
function RecordTile({ label, value, sub }: { label: string; value: string | null; sub: string | null }) {
  return (
    <div className="flex min-w-0 flex-col rounded-xl border border-line/60 bg-bg/50 px-2.5 py-2">
      <span className="label truncate text-[10px]">{label}</span>
      <span className={`mt-1 truncate font-display text-2xl font-bold leading-none tabular-nums ${value ? 'text-ink' : 'text-dim'}`}>{value ?? '—'}</span>
      <span className={`mt-1 text-[11px] leading-snug [overflow-wrap:anywhere] ${sub ? 'text-mute' : 'text-dim'}`}>{sub ?? 'Sin registro todavía'}</span>
    </div>
  );
}

export function ClubRecords({ game }: { game: Game }) {
  const r = userClub(game).records;
  return (
    <Card title="Récords del club">
      <div className="stagger grid grid-cols-2 gap-2">
        <RecordTile label="Mayor goleada" value={r.biggestWin ? `${r.biggestWin.gf}–${r.biggestWin.ga}` : null} sub={r.biggestWin ? `vs. ${r.biggestWin.opponent} · T${r.biggestWin.season}` : null} />
        <RecordTile
          label="Mayor público"
          value={r.recordAttendance ? num(r.recordAttendance.attendance) : null}
          sub={r.recordAttendance ? `vs. ${r.recordAttendance.opponent} · T${r.recordAttendance.season}` : null}
        />
        <RecordTile label="Venta récord" value={r.recordSale ? fmtMoney(r.recordSale.amount) : null} sub={r.recordSale ? `${r.recordSale.player} · T${r.recordSale.season}` : null} />
        <RecordTile label="Compra récord" value={r.recordSigning ? fmtMoney(r.recordSigning.amount) : null} sub={r.recordSigning ? `${r.recordSigning.player} · T${r.recordSigning.season}` : null} />
        <RecordTile label="Goleador" value={r.allTimeTopScorer ? `${num(r.allTimeTopScorer.goals)} goles` : null} sub={r.allTimeTopScorer?.name ?? null} />
        <RecordTile label="Más partidos" value={r.allTimeTopApps ? `${num(r.allTimeTopApps.apps)} PJ` : null} sub={r.allTimeTopApps?.name ?? null} />
      </div>
    </Card>
  );
}

export function TrophyCase({ game }: { game: Game }) {
  const list = [...game.trophies].sort((a, b) => b.season - a.season);
  const counts = TROPHY_ORDER.map((k) => ({ kind: k, n: list.filter((t) => t.kind === k).length })).filter((c) => c.n > 0);
  return (
    <Card title="Vitrina de trofeos" right={<Pill tone={list.length > 0 ? 'warn' : 'neutral'}>{list.length === 1 ? '1 trofeo' : `${list.length} trofeos`}</Pill>}>
      {list.length === 0 ? (
        <Empty>La vitrina está vacía: ascensos, ligas y copas aparecen acá.</Empty>
      ) : (
        <>
          <ul className="stagger mb-2.5 flex flex-wrap gap-2">
            {counts.map((c) => (
              <li key={c.kind} className="flex min-w-0 items-center gap-1.5 rounded-xl border border-line/60 bg-bg/50 py-1.5 pl-2 pr-2.5">
                <Cup size={22} className={TROPHY_TONE[c.kind]} />
                <span className="font-display text-xl font-bold leading-none tabular-nums">{c.n}</span>
                <span className="text-xs text-mute">{TROPHY_PLURAL[c.kind][c.n === 1 ? 0 : 1]}</span>
              </li>
            ))}
          </ul>
          <ol className="stagger divide-y divide-line/50">
            {list.map((t, i) => (
              <li key={i} className="flex min-w-0 items-center gap-2.5 py-2">
                <Cup size={26} className={TROPHY_TONE[t.kind]} />
                <div className="min-w-0">
                  <div className="text-sm font-semibold leading-snug">{t.name}</div>
                  <div className="truncate text-[11px] tabular-nums text-mute">
                    {TIERS[t.tier].code} · {seasonText(game, t.season)}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </Card>
  );
}

export function AchievementsCard({ game }: { game: Game }) {
  const unlocked = ACHIEVEMENTS.filter((a) => game.achievements[a.id]).length;
  return (
    <Card title="Logros" right={<span className="font-display text-base font-bold tabular-nums text-ink">{`${unlocked}/${ACHIEVEMENTS.length}`}</span>}>
      <Meter ratio={unlocked / ACHIEVEMENTS.length} tone="ok" height="h-1" className="mb-2.5 bg-raised" />
      <ul className="stagger grid grid-cols-2 gap-1.5">
        {ACHIEVEMENTS.map((a) => {
          const got = game.achievements[a.id];
          return (
            <li key={a.id} className={`relative min-w-0 overflow-hidden rounded-xl border px-2.5 py-2 ${got ? 'border-ok/40 bg-ok/10' : 'border-line/60 bg-bg/50'}`}>
              <div className="flex items-start justify-between gap-1">
                <span className={`text-sm font-semibold leading-tight ${got ? 'text-ink' : 'text-mute'}`}>{a.name}</span>
                <span aria-hidden="true" className={`shrink-0 text-xs leading-tight ${got ? 'text-ok' : 'text-dim'}`}>
                  {got ? '★' : '○'}
                </span>
              </div>
              <div className={`mt-0.5 text-[11px] leading-snug ${got ? 'text-mute' : 'text-dim'}`}>{a.description}</div>
              <div className="mt-1 text-[11px] font-semibold tabular-nums">{got ? <span className="text-ok">{seasonText(game, got.season)}</span> : <span className="text-dim">Bloqueado</span>}</div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Chip de división en la trayectoria: verde si ascendió esa temporada, rojo si descendió. */
function TierChip({ tier, up, down }: { tier: Tier; up: boolean; down: boolean }) {
  const tone = up ? 'bg-ok/15 text-ok ring-ok/30' : down ? 'bg-bad/15 text-bad ring-bad/30' : 'bg-raised text-ink ring-line';
  return <span className={`inline-flex h-6 items-center rounded-md px-1.5 font-display text-sm font-bold ring-1 ring-inset ${tone}`}>{TIERS[tier].code}</span>;
}

export function SeasonHistory({ game }: { game: Game }) {
  const asc = [...game.seasonHistory].sort((a, b) => a.season - b.season);
  const list = [...asc].reverse();
  const sumOf = (season: number) => game.history.find((h) => h.season === season);
  const [chron, setChron] = useState<number | null>(null);
  const open = chron !== null ? asc.find((s) => s.season === chron) : undefined;
  const openText = chron !== null ? sumOf(chron)?.chronicle : undefined;
  return (
    <>
      <Card title="Temporadas" right={asc.length > 0 ? <Pill>{asc.length === 1 ? '1 jugada' : `${asc.length} jugadas`}</Pill> : undefined}>
        {list.length === 0 ? (
          <Empty>La primera temporada todavía no terminó.</Empty>
        ) : (
          <>
            <div className="mb-3">
              <div className="label mb-1.5">Trayectoria</div>
              <ol className="flex flex-wrap items-center gap-1" aria-label="División de cada temporada, de la primera a la última">
                {asc.map((s, i) => {
                  const sum = sumOf(s.season);
                  return (
                    <li key={s.season} className="flex items-center gap-1">
                      {i > 0 && (
                        <span aria-hidden="true" className="text-xs text-dim">
                          ›
                        </span>
                      )}
                      <TierChip tier={s.tier} up={!!sum?.promoted} down={!!sum?.relegated} />
                    </li>
                  );
                })}
              </ol>
            </div>
            <ol className="stagger space-y-2">
              {list.map((s) => {
                const sum = sumOf(s.season);
                const posTone = sum?.promoted ? 'text-ok' : sum?.relegated ? 'text-bad' : 'text-ink';
                const chronicle = sum?.chronicle;
                return (
                  <li key={s.season}>
                    <div className="flex min-w-0 gap-2.5 rounded-xl border border-line/60 bg-bg/50 p-2.5">
                      <div className="w-11 shrink-0 border-r border-line/60 pr-2 text-center">
                        <div className="font-display text-base font-bold leading-none tabular-nums text-mute">{s.year}</div>
                        <div className={`mt-1 font-display text-[26px] font-bold leading-none tabular-nums ${posTone}`}>{s.position}°</div>
                        <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-dim">{TIERS[s.tier].code}</div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 flex-wrap items-center justify-between gap-1">
                          <span className="min-w-0 text-sm font-semibold leading-tight">{TIERS[s.tier].name}</span>
                          <span className="flex shrink-0 gap-1">
                            {sum?.promoted && <Pill tone="good">Ascenso</Pill>}
                            {sum?.relegated && <Pill tone="bad">Descenso</Pill>}
                          </span>
                        </div>
                        <dl className="mt-1 grid grid-cols-3 gap-x-2 text-[11px] tabular-nums">
                          <div>
                            <dt className="text-dim">Pts</dt>
                            <dd className="font-semibold text-ink">{s.points}</dd>
                          </div>
                          <div>
                            <dt className="text-dim">DG</dt>
                            <dd className="font-semibold text-ink">{signedInt(s.goalDiff)}</dd>
                          </div>
                          <div>
                            <dt className="text-dim">Aprob.</dt>
                            <dd className="font-semibold text-ink">{Math.round(s.approval)}</dd>
                          </div>
                        </dl>
                        <div className="mt-1 flex flex-wrap justify-between gap-x-2 text-[11px] tabular-nums">
                          <span>
                            <span className="text-dim">Neto </span>
                            <span className={`font-semibold ${s.net >= 0 ? 'text-ok' : 'text-bad'}`}>{signedMoney(s.net)}</span>
                          </span>
                          <span>
                            <span className="text-dim">Caja </span>
                            <span className="font-semibold text-ink">{fmtMoney(s.finalBalance)}</span>
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] leading-snug text-mute">
                          Copa: {s.cupRound}
                          {s.continentalRound !== '—' ? ` · Continental: ${s.continentalRound}` : ''} · DT {s.manager}
                        </div>
                        {s.titles.length > 0 && (
                          <ul className="mt-1 space-y-0.5">
                            {s.titles.map((t) => (
                              <li key={t} className="flex items-start gap-1 text-[11px] font-semibold leading-snug text-warn">
                                <Cup size={12} className="mt-px" />
                                <span className="min-w-0">{t}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                        {chronicle && (
                          <button
                            type="button"
                            data-chronicle-open={s.season}
                            onClick={() => setChron(s.season)}
                            aria-label={`Leer la crónica de la temporada ${s.season}`}
                            className="mt-1.5 flex min-h-[44px] w-full min-w-0 items-center justify-between gap-2 rounded-lg bg-raised px-2.5 text-left text-xs font-semibold text-ink active:bg-line"
                          >
                            <span className="min-w-0 truncate">Crónica de la temporada</span>
                            <span aria-hidden className="shrink-0 text-lg text-dim">
                              ›
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </>
        )}
      </Card>
      {open && openText && <ChronicleScreen season={open.season} year={open.year} text={openText} backLabel="Años" onBack={() => setChron(null)} />}
    </>
  );
}

export function GiantKillings({ game }: { game: Game }) {
  const list = [...(userClub(game).records.giantKillings ?? [])].sort((a, b) => b.season - a.season);
  return (
    <Card title="Hazañas de Copa" right={<Pill tone={list.length > 0 ? 'good' : 'neutral'}>{list.length}</Pill>}>
      {list.length === 0 ? (
        <Empty>Eliminar en copa a un club de dos o más divisiones arriba queda registrado acá.</Empty>
      ) : (
        <ol className="stagger space-y-1.5">
          {list.map((f, i) => {
            const [score, ...rest] = f.score.split(' ');
            return (
              <li key={i} className="flex min-w-0 items-center gap-2.5 rounded-xl border border-line/60 bg-bg/50 px-2.5 py-2">
                <div className="flex shrink-0 flex-col items-center gap-0.5">
                  <span className="font-display text-sm font-bold leading-none text-ok">{TIERS[f.opponentTier].code}</span>
                  <span aria-hidden="true" className="text-[10px] leading-none text-ok">
                    ▲
                  </span>
                  <span className="font-display text-sm font-bold leading-none text-mute">{TIERS[f.ourTier].code}</span>
                  <span className="sr-only">
                    Desde la {TIERS[f.ourTier].code} contra un club de la {TIERS[f.opponentTier].code}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold leading-snug">vs. {f.opponent}</div>
                  <div className="truncate text-[11px] tabular-nums text-mute">
                    {f.round} · {seasonText(game, f.season)}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-display text-xl font-bold leading-tight tabular-nums text-ok">{score}</div>
                  {rest.length > 0 && <div className="text-[11px] leading-tight tabular-nums text-mute">{rest.join(' ').replace(/[()]/g, '')}</div>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

const EXIT_LABEL = { activo: 'En el club', retiro: 'Retirado', venta: 'Vendido', libre: 'Se fue libre' } as const;

export function Legends({ game }: { game: Game }) {
  const list = [...game.soul.legends].sort((a, b) => b.seasons - a.seasons || b.apps - a.apps);
  return (
    <Card title="Leyendas e ídolos" right={<Pill tone={list.length > 0 ? 'warn' : 'neutral'}>{list.length}</Pill>}>
      {list.length === 0 ? (
        <Empty>Los jugadores que se ganan a la hinchada aparecen acá.</Empty>
      ) : (
        <ol className="stagger divide-y divide-line/50">
          {list.map((l) => (
            <li key={l.playerId} className="flex min-w-0 gap-2.5 py-2">
              <div className="w-10 shrink-0 text-center">
                <div className="font-display text-2xl font-bold leading-none tabular-nums text-ink">{l.seasons}</div>
                <div className="text-[9px] font-semibold uppercase tracking-[0.08em] text-dim">{l.seasons === 1 ? 'temp.' : 'temps.'}</div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-1">
                  <span className="min-w-0 truncate text-sm font-semibold">{l.name}</span>
                  <span className="flex shrink-0 gap-1">
                    {l.tribute && <Pill tone="warn">Homenaje</Pill>}
                    <Pill tone={l.exit === 'activo' ? 'good' : 'neutral'}>{EXIT_LABEL[l.exit]}</Pill>
                  </span>
                </div>
                <div className="truncate text-[11px] tabular-nums text-mute">
                  {l.pos} · {num(l.apps)} PJ · {num(l.goals)} {l.goals === 1 ? 'gol' : 'goles'}
                </div>
                {l.awards.length > 0 && <div className="mt-0.5 text-[11px] leading-snug text-warn">{l.awards.map((a) => `${a.kind} (T${a.season})`).join(' · ')}</div>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
