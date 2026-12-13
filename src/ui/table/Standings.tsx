/**
 * Liga: marcador de ranking salarial vs. posición, tabla de exactamente 5 columnas (#, Club, PJ, DG, PTS) con
 * barra lateral de zona (ascenso, play-off, descenso, continental), cortes entre zonas y la fila del usuario
 * resaltada, y el cuadro de play-offs de la división elegida.
 */
import { clubLabel } from '../clubLabel';
import { CALENDAR, TIERS, positionOf, standings, userClub, type Game, type Result, type Tier } from '../../engine';
import { Crest } from '../Crest';
import { Card, Pill, tint } from '../kit';
import { Meter } from '../finance/Bars';
import { ZONE_BG, matchdaysPlayed, zoneLabel, zoneOf, type Zone } from './zones';

const FORM_BG: Record<Result, string> = { G: 'bg-ok', E: 'bg-mute', P: 'bg-bad' };
const FORM_WORD: Record<Result, string> = { G: 'ganó', E: 'empató', P: 'perdió' };

export function SalaryBanner({ game }: { game: Game }) {
  const u = userClub(game);
  const pos = positionOf(game, u.id);
  const played = matchdaysPlayed(game);
  const started = played > 0;
  const diff = u.expectedRank - pos;
  const verdict = !started
    ? { label: 'Sin fechas jugadas', tone: 'neutral' as const }
    : diff > 0
      ? { label: 'Por encima', tone: 'good' as const }
      : diff < 0
        ? { label: 'Por debajo', tone: 'bad' as const }
        : { label: 'En línea', tone: 'info' as const };
  const nowColor = !started ? 'text-ink' : diff > 0 ? 'text-ok' : diff < 0 ? 'text-bad' : 'text-ink';
  return (
    <section
      aria-label="Ranking salarial vs. posición actual"
      className="surface mb-3 min-w-0 animate-enter-up overflow-hidden rounded-2xl px-3.5 py-2.5"
      style={{ backgroundImage: `linear-gradient(100deg, ${tint(u.primary, 0.22)}, transparent 70%)` }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="label truncate">Masa salarial vs. posición</span>
        <Pill tone={verdict.tone}>{verdict.label}</Pill>
      </div>
      <div className="mt-1 flex items-end gap-4">
        <div className="shrink-0">
          <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-mute">Se espera</div>
          <div className="font-display text-[28px] font-bold leading-none tabular-nums text-mute">{u.expectedRank}°</div>
        </div>
        <span aria-hidden="true" className="pb-1 text-lg leading-none text-dim">
          →
        </span>
        <div className="shrink-0">
          <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-mute">Hoy</div>
          <div className={`font-display text-[28px] font-bold leading-none tabular-nums ${nowColor}`}>{pos}°</div>
        </div>
        <div className="min-w-0 flex-1 pb-1">
          <div className="truncate text-right text-[11px] tabular-nums text-mute">{started ? `Fecha ${played} de ${CALENDAR.matchdays}` : `Arranca en la sem. ${CALENDAR.leagueStart}`}</div>
          <Meter ratio={played / CALENDAR.matchdays} tone="info" height="h-1" className="mt-1 bg-raised" />
        </div>
      </div>
    </section>
  );
}

function FormDots({ form }: { form: Result[] }) {
  if (form.length === 0) return null;
  return (
    <span className="flex shrink-0 items-center gap-[3px]" role="img" aria-label={`Últimos partidos: ${form.map((r) => FORM_WORD[r]).join(', ')}`}>
      {form.slice(-5).map((r, i) => (
        <span key={i} className={`h-1.5 w-1.5 rounded-full ${FORM_BG[r]}`} />
      ))}
    </span>
  );
}

const ZONE_RANGE: Record<Exclude<Zone, null>, string> = { continental: '1°–4°', promo: '1°–2°', playoff: '3°–6°', releg: '18°–20°' };

export function StandingsTable({ game, tier }: { game: Game; tier: Tier }) {
  const rows = standings(game, tier);
  const u = userClub(game);
  const zones: Exclude<Zone, null>[] = tier === 1 ? ['continental', 'releg'] : ['promo', 'playoff', 'releg'];
  return (
    <Card title={`${TIERS[tier].code} · ${TIERS[tier].name}`}>
      <table className="w-full table-fixed border-collapse text-sm tabular-nums">
        <caption className="sr-only">Tabla de posiciones de la {TIERS[tier].name}</caption>
        <colgroup>
          <col className="w-9" />
          <col />
          <col className="w-8" />
          <col className="w-10" />
          <col className="w-10" />
        </colgroup>
        <thead>
          <tr className="border-b border-line text-[10px] uppercase tracking-[0.08em] text-mute">
            <th scope="col" className="py-1.5 pl-3 text-left font-semibold">
              #
            </th>
            <th scope="col" className="py-1.5 text-left font-semibold">
              Club
            </th>
            <th scope="col" className="py-1.5 text-right font-semibold">
              <abbr title="Partidos jugados" className="no-underline">
                PJ
              </abbr>
            </th>
            <th scope="col" className="py-1.5 text-right font-semibold">
              <abbr title="Diferencia de gol" className="no-underline">
                DG
              </abbr>
            </th>
            <th scope="col" className="py-1.5 pr-2 text-right font-semibold">
              <abbr title="Puntos" className="no-underline">
                PTS
              </abbr>
            </th>
          </tr>
        </thead>
        <tbody className="stagger">
          {rows.map((r, i) => {
            const pos = i + 1;
            const c = game.clubs[r.id];
            const zone = zoneOf(tier, pos);
            const nextZone = i + 1 < rows.length ? zoneOf(tier, pos + 1) : zone;
            const cut = zone !== nextZone;
            const mine = r.id === u.id;
            const dg = r.gf - r.ga;
            return (
              <tr
                key={r.id}
                aria-current={mine ? 'true' : undefined}
                className={`${cut ? 'border-b border-dashed border-mute/50' : 'border-b border-line/40'} ${mine ? 'bg-accent/10' : ''}`}
              >
                <td className="relative h-9 pl-3 text-left">
                  {zone && <span aria-hidden="true" className={`absolute inset-y-1 left-0 w-[3px] rounded-full ${ZONE_BG[zone]}`} />}
                  <span className={`font-display text-base font-bold ${mine ? 'text-accent' : zone ? 'text-ink' : 'text-mute'}`}>{pos}</span>
                  {zone && <span className="sr-only"> ({zoneLabel(zone, tier)})</span>}
                </td>
                <td className="min-w-0">
                  <div className="flex min-w-0 items-center gap-1.5 pr-1">
                    {c && (
                      <span className="shrink-0" aria-hidden="true">
                        <Crest crest={c.crest} size={mine ? 22 : 18} />
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className={`block truncate ${mine ? 'font-bold text-ink' : 'text-ink/90'}`}>{clubLabel(c, r.id)}</span>
                      {mine && c && (
                        <span className="flex items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-accent">Tu club</span>
                          <FormDots form={c.form} />
                        </span>
                      )}
                    </span>
                  </div>
                </td>
                <td className="text-right text-[13px] text-mute">{r.p}</td>
                <td className={`text-right text-[13px] ${dg > 0 ? 'text-ok/80' : dg < 0 ? 'text-bad/80' : 'text-mute'}`}>{dg > 0 ? `+${dg}` : dg < 0 ? `−${-dg}` : '0'}</td>
                <td className={`pr-2 text-right font-display text-base font-bold ${mine ? 'text-accent' : 'text-ink'}`}>{r.pts}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <ul className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] text-mute">
        {zones.map((z) => (
          <li key={z} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`inline-block h-3 w-[3px] rounded-full ${ZONE_BG[z]}`} />
            <span className="tabular-nums text-ink/80">{ZONE_RANGE[z]}</span> {zoneLabel(z, tier).toLowerCase()}
          </li>
        ))}
      </ul>
      {tier === 1 && <p className="mt-1.5 text-[11px] text-mute">A la Copa Continental también va el campeón de la Copa Nacional (si ya está en el Top 4, entra el 5°). En la Premier League no hay ascenso.</p>}
      {tier === 6 && <p className="mt-1.5 text-[11px] text-mute">Si tu club termina 18°–20° en la {TIERS[6].name}, queda desafiliado (fin de la partida). Los clubes de la IA quedan re-elegidos.</p>}
    </Card>
  );
}

/** Una línea del cuadro: puesto, escudo y nombre; el que pasa queda en blanco y negrita, el eliminado baja de tono. */
function BracketLine({ game, id, seed, state }: { game: Game; id: string | undefined; seed?: number; state: 'win' | 'lose' | 'open' }) {
  const c = id ? game.clubs[id] : undefined;
  const mine = id !== undefined && id === game.userId;
  return (
    <div className={`flex min-h-[30px] min-w-0 items-center gap-1.5 ${state === 'lose' ? 'opacity-45' : ''}`}>
      {seed !== undefined && <span className="w-5 shrink-0 text-right font-display text-sm font-bold tabular-nums text-mute">{seed}°</span>}
      {c ? (
        <span className="shrink-0" aria-hidden="true">
          <Crest crest={c.crest} size={18} />
        </span>
      ) : (
        <span aria-hidden="true" className="h-[18px] w-[18px] shrink-0 rounded-full border border-dashed border-line" />
      )}
      <span className={`min-w-0 flex-1 truncate text-sm ${state === 'win' ? 'font-bold text-ink' : 'text-ink/90'} ${mine ? 'text-accent' : ''}`}>{clubLabel(c, 'A definir')}</span>
      {state === 'win' && (
        <span aria-hidden="true" className="shrink-0 animate-pop text-xs font-bold text-ok">
          ✓
        </span>
      )}
    </div>
  );
}

export function PlayoffsCard({ game, tier }: { game: Game; tier: Tier }) {
  const po = game.playoffs[tier];
  if (!po || tier === 1) return null;
  const semis: [number, number][] = [
    [0, 3],
    [1, 2],
  ];
  const stateOf = (id: string | undefined, winner: string | undefined | null): 'win' | 'lose' | 'open' => (!winner || !id ? 'open' : winner === id ? 'win' : 'lose');
  const champ = po.winner ? game.clubs[po.winner] : undefined;
  return (
    <Card title={`Play-offs · ${TIERS[tier].code}`} right={po.winner ? <Pill tone="good">Definido</Pill> : <Pill tone="warn">En juego</Pill>}>
      <div className="grid grid-cols-2 gap-2">
        {semis.map(([hi, lo], k) => {
          const winner = po.finalists[k];
          return (
            <div key={k} className="min-w-0 rounded-xl border border-line/60 bg-bg/50 px-2 py-1.5">
              <div className="truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-mute">
                Semi {k + 1} · sem. {CALENDAR.playoffSemis}
              </div>
              <BracketLine game={game} id={po.seeds[hi]} seed={hi + 3} state={stateOf(po.seeds[hi], winner)} />
              <BracketLine game={game} id={po.seeds[lo]} seed={lo + 3} state={stateOf(po.seeds[lo], winner)} />
              <div className="truncate text-[10px] text-mute">En casa del {hi + 3}°</div>
            </div>
          );
        })}
      </div>
      <div className="relative mt-2 rounded-xl border border-line/60 bg-bg/50 px-2 py-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-mute">Final · sem. {CALENDAR.playoffFinal} · neutral</span>
          {champ && <Pill tone="good">Asciende</Pill>}
        </div>
        <BracketLine game={game} id={po.finalists[0]} state={stateOf(po.finalists[0], po.winner)} />
        <BracketLine game={game} id={po.finalists[1]} state={stateOf(po.finalists[1], po.winner)} />
      </div>
    </Card>
  );
}
