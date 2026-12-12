/**
 * Liga: banner de ranking salarial vs. posición, tabla de exactamente 5 columnas (#, Club, PJ, DG, PTS) con zonas
 * y fila del usuario resaltada, y play-offs de la división elegida.
 */
import { CALENDAR, TIERS, positionOf, standings, userClub, type Game, type Result, type Tier } from '../../engine';
import { Crest } from '../Crest';
import { Card, Pill, tint } from '../kit';
import { ZONE_COLOR, matchdaysPlayed, zoneLabel, zoneOf, type Zone } from './zones';

const FORM_COLOR: Record<Result, string> = { G: '#10B981', E: '#A1A1AA', P: '#EF4444' };
const FORM_WORD: Record<Result, string> = { G: 'ganó', E: 'empató', P: 'perdió' };

export function SalaryBanner({ game }: { game: Game }) {
  const u = userClub(game);
  const pos = positionOf(game, u.id);
  const started = matchdaysPlayed(game) > 0;
  const diff = u.expectedRank - pos;
  const verdict = !started
    ? { label: 'Sin fechas jugadas', tone: 'neutral' as const }
    : diff > 0
      ? { label: 'Por encima', tone: 'good' as const }
      : diff < 0
        ? { label: 'Por debajo', tone: 'bad' as const }
        : { label: 'En línea', tone: 'info' as const };
  return (
    <section aria-label="Ranking salarial vs. posición actual" className="mb-3 rounded-xl border border-[#2C2C2E] p-3" style={{ background: tint(u.primary, 0.16) }}>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">Ranking salarial vs. posición actual</h2>
        <Pill tone={verdict.tone}>{verdict.label}</Pill>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <div className="rounded-lg bg-[#121212]/60 px-2 py-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Masa salarial</div>
          <div className="font-display text-2xl font-bold leading-tight tabular-nums">{u.expectedRank}°</div>
          <div className="text-[11px] text-[#A1A1AA]">de 20: lo que se espera</div>
        </div>
        <div className="rounded-lg bg-[#121212]/60 px-2 py-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Posición actual</div>
          <div className="font-display text-2xl font-bold leading-tight tabular-nums">{pos}°</div>
          <div className="text-[11px] tabular-nums text-[#A1A1AA]">
            {started ? `tras ${matchdaysPlayed(game)} de ${CALENDAR.matchdays} fechas` : 'la liga empieza en la semana 5'}
          </div>
        </div>
      </div>
    </section>
  );
}

function FormDots({ form, always }: { form: Result[]; always: boolean }) {
  if (form.length === 0) return null;
  return (
    <span className={`ml-auto shrink-0 items-center gap-[3px] ${always ? 'flex' : 'hidden min-[420px]:flex'}`} role="img" aria-label={`Últimos partidos: ${form.map((r) => FORM_WORD[r]).join(', ')}`}>
      {form.slice(-5).map((r, i) => (
        <span key={i} className="h-1.5 w-1.5 rounded-full" style={{ background: FORM_COLOR[r] }} />
      ))}
    </span>
  );
}

export function StandingsTable({ game, tier }: { game: Game; tier: Tier }) {
  const rows = standings(game, tier);
  const u = userClub(game);
  const zones: Exclude<Zone, null>[] = tier === 1 ? ['continental', 'releg'] : ['promo', 'playoff', 'releg'];
  return (
    <Card title={`${TIERS[tier].code} · ${TIERS[tier].name}`}>
      <table className="w-full table-fixed border-collapse text-sm tabular-nums">
        <caption className="sr-only">Tabla de posiciones de la {TIERS[tier].name}</caption>
        <colgroup>
          <col className="w-8" />
          <col />
          <col className="w-8" />
          <col className="w-10" />
          <col className="w-9" />
        </colgroup>
        <thead>
          <tr className="border-b border-[#2C2C2E] text-[11px] uppercase tracking-wider text-[#A1A1AA]">
            <th scope="col" className="py-1 pl-2 text-left font-semibold">
              #
            </th>
            <th scope="col" className="py-1 text-left font-semibold">
              Club
            </th>
            <th scope="col" className="py-1 text-right font-semibold">
              <abbr title="Partidos jugados" className="no-underline">
                PJ
              </abbr>
            </th>
            <th scope="col" className="py-1 text-right font-semibold">
              <abbr title="Diferencia de gol" className="no-underline">
                DG
              </abbr>
            </th>
            <th scope="col" className="py-1 pr-1 text-right font-semibold">
              <abbr title="Puntos" className="no-underline">
                PTS
              </abbr>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const pos = i + 1;
            const c = game.clubs[r.id];
            const zone = zoneOf(tier, pos);
            const mine = r.id === u.id;
            const dg = r.gf - r.ga;
            return (
              <tr key={r.id} aria-current={mine ? 'true' : undefined} className={`border-b border-[#2C2C2E]/50 ${mine ? 'font-semibold' : ''}`} style={mine ? { background: tint(u.primary, 0.2) } : undefined}>
                <td className="h-9 pl-2 text-left" style={{ boxShadow: `inset 3px 0 0 ${zone ? ZONE_COLOR[zone] : 'transparent'}` }}>
                  {pos}
                  {zone && <span className="sr-only"> ({zoneLabel(zone, tier)})</span>}
                </td>
                <td className="min-w-0">
                  <div className="flex min-w-0 items-center gap-1.5 pr-1">
                    {c && (
                      <span className="shrink-0" aria-hidden="true">
                        <Crest crest={c.crest} size={18} />
                      </span>
                    )}
                    <span className="min-w-0 truncate">{c?.name ?? r.id}</span>
                    {c && <FormDots form={c.form} always={mine} />}
                  </div>
                </td>
                <td className="text-right">{r.p}</td>
                <td className={`text-right ${dg > 0 ? 'text-[#10B981]' : dg < 0 ? 'text-[#EF4444]' : 'text-[#A1A1AA]'}`}>{dg > 0 ? `+${dg}` : dg < 0 ? `−${-dg}` : '0'}</td>
                <td className="pr-1 text-right font-bold">{r.pts}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#A1A1AA]">
        {zones.map((z) => (
          <li key={z} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-block h-3 w-1 rounded-sm" style={{ background: ZONE_COLOR[z] }} />
            {z === 'continental' ? '1°–4°' : z === 'promo' ? '1°–2°' : z === 'playoff' ? '3°–6°' : '18°–20°'} {zoneLabel(z, tier).toLowerCase()}
          </li>
        ))}
      </ul>
      {tier === 1 && <p className="mt-1 text-[11px] text-[#A1A1AA]">A la Copa Continental también va el campeón de la Copa Nacional (si ya está en el Top 4, entra el 5°). En la Premier League no hay ascenso.</p>}
      {tier === 6 && <p className="mt-1 text-[11px] text-[#A1A1AA]">Si tu club termina 18°–20° en la Regional Amateur, queda desafiliado (fin de la partida). Los clubes de la IA quedan re-elegidos.</p>}
    </Card>
  );
}

function ClubLine({ game, id, note, strong }: { game: Game; id: string | undefined; note?: string; strong?: boolean }) {
  const c = id ? game.clubs[id] : undefined;
  return (
    <div className={`flex min-h-[32px] min-w-0 items-center gap-1.5 ${strong ? 'font-semibold' : ''} ${id === game.userId ? 'text-[#38BDF8]' : ''}`}>
      {c ? (
        <span className="shrink-0" aria-hidden="true">
          <Crest crest={c.crest} size={18} />
        </span>
      ) : null}
      <span className="min-w-0 truncate text-sm">{c?.name ?? 'A definir'}</span>
      {note && <span className="ml-auto shrink-0 text-[11px] tabular-nums text-[#A1A1AA]">{note}</span>}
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
  return (
    <Card title={`Play-offs · ${TIERS[tier].code}`} right={po.winner ? <Pill tone="good">Definido</Pill> : <Pill tone="warn">En juego</Pill>}>
      {semis.map(([hi, lo], k) => {
        const winner = po.finalists[k];
        return (
          <div key={k} className="mb-2 rounded-lg bg-[#121212]/60 px-2 py-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
              Semifinal {k + 1} · semana {CALENDAR.playoffSemis} · en casa del {hi + 3}°
            </div>
            <ClubLine game={game} id={po.seeds[hi]} note={`${hi + 3}°${winner === po.seeds[hi] ? ' · pasa' : ''}`} strong={winner === po.seeds[hi]} />
            <ClubLine game={game} id={po.seeds[lo]} note={`${lo + 3}°${winner === po.seeds[lo] ? ' · pasa' : ''}`} strong={winner === po.seeds[lo]} />
          </div>
        );
      })}
      <div className="rounded-lg bg-[#121212]/60 px-2 py-1">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Final · semana {CALENDAR.playoffFinal} · cancha neutral</div>
        <ClubLine game={game} id={po.finalists[0]} note={po.winner === po.finalists[0] ? 'asciende' : undefined} strong={po.winner === po.finalists[0]} />
        <ClubLine game={game} id={po.finalists[1]} note={po.winner === po.finalists[1] ? 'asciende' : undefined} strong={po.winner === po.finalists[1]} />
      </div>
    </Card>
  );
}
