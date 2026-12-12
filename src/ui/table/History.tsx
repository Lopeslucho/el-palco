/**
 * Historial: récords del club, vitrina de trofeos, los 10 logros y la línea de temporadas (seasonHistory).
 */
import { ACHIEVEMENTS, TIERS, fmtMoney, userClub, type Game, type TrophyKind } from '../../engine';
import { Card, Empty, Pill } from '../kit';
import { Line } from '../finance/Solvency';
import { num, signedMoney } from '../finance/format';

const TROPHY_COLOR: Record<TrophyKind, string> = {
  Liga: '#F59E0B',
  Ascenso: '#10B981',
  'Play-off': '#10B981',
  'Copa Nacional': '#38BDF8',
  'Copa Continental': '#F59E0B',
};

/** Copa geométrica en SVG (sin íconos externos). */
function Cup({ color, size = 28 }: { color: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M9 4h14v6a7 7 0 0 1-14 0V4Z" fill={color} />
      <path d="M9 6H5v2a4 4 0 0 0 4 4M23 6h4v2a4 4 0 0 1-4 4" fill="none" stroke={color} strokeWidth={2} />
      <rect x={14.5} y={16} width={3} height={6} fill={color} />
      <rect x={10} y={22} width={12} height={4} rx={1} fill={color} />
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

export function ClubRecords({ game }: { game: Game }) {
  const r = userClub(game).records;
  return (
    <Card title="Récords del club">
      <Line label="Goleada histórica" sub={r.biggestWin ? `vs. ${r.biggestWin.opponent} · T${r.biggestWin.season}` : 'Sin registro todavía'} value={r.biggestWin ? `${r.biggestWin.gf}–${r.biggestWin.ga}` : '—'} />
      <Line
        label="Récord de público"
        sub={r.recordAttendance ? `vs. ${r.recordAttendance.opponent} · T${r.recordAttendance.season}` : 'Sin registro todavía'}
        value={r.recordAttendance ? num(r.recordAttendance.attendance) : '—'}
      />
      <Line label="Venta récord" sub={r.recordSale ? `${r.recordSale.player} · T${r.recordSale.season}` : 'Sin registro todavía'} value={r.recordSale ? fmtMoney(r.recordSale.amount) : '—'} />
      <Line label="Compra récord" sub={r.recordSigning ? `${r.recordSigning.player} · T${r.recordSigning.season}` : 'Sin registro todavía'} value={r.recordSigning ? fmtMoney(r.recordSigning.amount) : '—'} />
      <Line label="Máximo goleador" sub={r.allTimeTopScorer?.name ?? 'Sin registro todavía'} value={r.allTimeTopScorer ? `${num(r.allTimeTopScorer.goals)} goles` : '—'} />
      <Line label="Más partidos" sub={r.allTimeTopApps?.name ?? 'Sin registro todavía'} value={r.allTimeTopApps ? `${num(r.allTimeTopApps.apps)} PJ` : '—'} />
    </Card>
  );
}

export function TrophyCase({ game }: { game: Game }) {
  const list = [...game.trophies].sort((a, b) => a.season - b.season);
  return (
    <Card title={`Vitrina de trofeos (${list.length})`}>
      {list.length === 0 ? (
        <Empty>La vitrina está vacía: ascensos, ligas y copas aparecen acá.</Empty>
      ) : (
        <ul className="grid grid-cols-1 gap-1.5">
          {list.map((t, i) => (
            <li key={i} className="flex min-w-0 items-center gap-2 rounded-lg bg-[#121212]/60 px-2 py-1.5">
              <Cup color={TROPHY_COLOR[t.kind]} />
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{t.name}</div>
                <div className="truncate text-[11px] tabular-nums text-[#A1A1AA]">
                  {TIERS[t.tier].code} · {seasonText(game, t.season)}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function AchievementsCard({ game }: { game: Game }) {
  const unlocked = ACHIEVEMENTS.filter((a) => game.achievements[a.id]).length;
  return (
    <Card title="Logros" right={<Pill tone={unlocked > 0 ? 'good' : 'neutral'}>{`${unlocked} de ${ACHIEVEMENTS.length}`}</Pill>}>
      <ul className="grid grid-cols-2 gap-1.5">
        {ACHIEVEMENTS.map((a) => {
          const got = game.achievements[a.id];
          return (
            <li key={a.id} className={`min-w-0 rounded-lg border px-2 py-1.5 ${got ? 'border-[#10B981]/50 bg-[#10B981]/10' : 'border-[#2C2C2E] bg-[#121212]/60 opacity-50 grayscale'}`}>
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-sm font-semibold">{a.name}</span>
                <span aria-hidden="true" className={`shrink-0 text-xs ${got ? 'text-[#10B981]' : 'text-[#A1A1AA]'}`}>
                  {got ? '★' : '○'}
                </span>
              </div>
              <div className="text-[11px] leading-snug text-[#A1A1AA]">{a.description}</div>
              <div className="mt-0.5 text-[11px] font-semibold tabular-nums">{got ? <span className="text-[#10B981]">{seasonText(game, got.season)}</span> : <span className="text-[#A1A1AA]">Bloqueado</span>}</div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function SeasonHistory({ game }: { game: Game }) {
  const list = [...game.seasonHistory].sort((a, b) => a.season - b.season);
  return (
    <Card title="Temporadas">
      {list.length === 0 ? (
        <Empty>La primera temporada todavía no terminó.</Empty>
      ) : (
        <ol className="space-y-1.5">
          {list.map((s) => {
            const sum = game.history.find((h) => h.season === s.season);
            return (
              <li key={s.season} className="rounded-lg bg-[#121212]/60 px-2 py-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-sm font-semibold tabular-nums">
                    {s.year} · {TIERS[s.tier].code} · {s.position}°
                  </span>
                  <span className="flex shrink-0 gap-1">
                    {sum?.promoted && <Pill tone="good">Ascenso</Pill>}
                    {sum?.relegated && <Pill tone="bad">Descenso</Pill>}
                    {s.titles.length > 0 && <Pill tone="warn">{s.titles.length === 1 ? '1 título' : `${s.titles.length} títulos`}</Pill>}
                  </span>
                </div>
                <div className="mt-0.5 grid grid-cols-3 gap-1 text-[11px] tabular-nums text-[#A1A1AA]">
                  <span>{s.points} pts</span>
                  <span>DG {s.goalDiff > 0 ? `+${s.goalDiff}` : s.goalDiff < 0 ? `−${-s.goalDiff}` : '0'}</span>
                  <span className="text-right">Aprob. {Math.round(s.approval)}</span>
                  <span className={s.net >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}>Neto {signedMoney(s.net)}</span>
                  <span className="col-span-2 text-right">Caja {fmtMoney(s.finalBalance)}</span>
                </div>
                <div className="mt-0.5 truncate text-[11px] text-[#A1A1AA]">
                  Copa: {s.cupRound}
                  {s.continentalRound !== '—' ? ` · Continental: ${s.continentalRound}` : ''} · DT {s.manager}
                </div>
                {s.titles.length > 0 && <div className="truncate text-[11px] text-[#F59E0B]">{s.titles.join(' · ')}</div>}
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

export function GiantKillings({ game }: { game: Game }) {
  const list = [...(userClub(game).records.giantKillings ?? [])].sort((a, b) => b.season - a.season);
  return (
    <Card title={`Hazañas de Copa (${list.length})`}>
      {list.length === 0 ? (
        <Empty>Eliminar en copa a un club de dos o más divisiones arriba queda registrado acá.</Empty>
      ) : (
        <ul className="space-y-1.5">
          {list.map((f, i) => (
            <li key={i} className="flex min-w-0 items-center gap-2 rounded-lg bg-[#121212]/60 px-2 py-1.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">vs. {f.opponent}</div>
                <div className="truncate text-[11px] tabular-nums text-[#A1A1AA]">
                  {f.round} · {TIERS[f.ourTier].code} vs. {TIERS[f.opponentTier].code} · {seasonText(game, f.season)}
                </div>
              </div>
              <span className="shrink-0 font-display text-base font-bold tabular-nums">{f.score.split(' ')[0]}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const EXIT_LABEL = { activo: 'En el club', retiro: 'Retirado', venta: 'Vendido', libre: 'Se fue libre' } as const;

export function Legends({ game }: { game: Game }) {
  const list = [...game.soul.legends].sort((a, b) => b.seasons - a.seasons || b.apps - a.apps);
  return (
    <Card title={`Leyendas / Ídolos (${list.length})`}>
      {list.length === 0 ? (
        <Empty>Los jugadores que se ganan a la hinchada aparecen acá.</Empty>
      ) : (
        <ul className="space-y-1.5">
          {list.map((l) => (
            <li key={l.playerId} className="rounded-lg bg-[#121212]/60 px-2 py-1.5">
              <div className="flex min-w-0 items-center justify-between gap-2">
                <span className="min-w-0 truncate text-sm font-semibold">{l.name}</span>
                <span className="flex shrink-0 gap-1">
                  {l.tribute && <Pill tone="warn">Homenaje</Pill>}
                  <Pill tone={l.exit === 'activo' ? 'good' : 'neutral'}>{EXIT_LABEL[l.exit]}</Pill>
                </span>
              </div>
              <div className="truncate text-[11px] tabular-nums text-[#A1A1AA]">
                {l.pos} · {l.seasons} temp. · {num(l.apps)} PJ · {num(l.goals)} goles
              </div>
              {l.awards.length > 0 && <div className="truncate text-[11px] text-[#F59E0B]">{l.awards.map((a) => `${a.kind} (T${a.season})`).join(' · ')}</div>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
