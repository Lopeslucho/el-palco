import {
  APPROVAL,
  CALENDAR,
  approvalBand,
  addNews,
  confirmDirective,
  confirmPricing,
  fmtMoney,
  getFfpStatus,
  getPricingSimulation,
  getUrgentDecisions,
  userClub,
  type Game,
  type Urgency,
} from '../../engine';
import { CARD_KINDS, DecisionCard } from '../decisions/DecisionCard';
import { fmtExact } from '../match/money';
import { Btn, Card, Pill, tabForUrgent, type Act, type Say, type Tab } from '../kit';
import { Badge, KV, fmtInt, fmtPrice } from './parts';

const TAB_LABEL: Record<Tab, string> = { club: 'Club', plantel: 'Plantel', mercado: 'Mercado', finanzas: 'Finanzas', tabla: 'Tabla' };
const URGENCY_BAR: Record<Urgency, string> = { alta: 'bg-[#EF4444]', media: 'bg-[#F59E0B]', baja: 'bg-[#A1A1AA]' };
const URGENCY_TONE: Record<Urgency, 'bad' | 'warn' | 'neutral'> = { alta: 'bad', media: 'warn', baja: 'neutral' };

const DIRECTIVE_HINT: Record<string, string> = {
  'Formar y Vender': 'Pide juveniles con margen de crecimiento para desarrollar y revender.',
  Equilibrado: 'Mezcla mejora inmediata y potencial, con jugadores en edad media.',
  'Ganar Ya': 'Prioriza la mejora inmediata del XI con jugadores hechos.',
};

const MOOD_TONE = { Contentos: 'good', Conformes: 'info', Quejas: 'warn', Enojo: 'bad' } as const;

interface Row {
  key: string;
  title: string;
  detail: string;
  urgency: Urgency;
  weeksLeft: number | null;
  tab: Tab;
}

function weeksText(w: number | null): string | null {
  if (w === null) return null;
  return w === 0 ? 'vence esta semana' : `vence en ${w} sem.`;
}

/** Resumen de un pendiente que se resuelve en otra pestaña: toda la fila es el botón. */
function SummaryRow({ row, goTo }: { row: Row; goTo: (t: Tab) => void }) {
  const go = row.tab !== 'club' ? () => goTo(row.tab) : undefined;
  const weeks = weeksText(row.weeksLeft);
  return (
    <li>
      <button
        type="button"
        disabled={!go}
        onClick={go}
        className="flex min-h-[56px] w-full min-w-0 items-stretch gap-2 overflow-hidden rounded-lg border border-[#2C2C2E] bg-[#121212] pr-2 text-left disabled:cursor-default"
      >
        <span aria-hidden className={`w-1 shrink-0 ${URGENCY_BAR[row.urgency]}`} />
        <span className="min-w-0 flex-1 py-1.5">
          <span className="block truncate text-sm font-semibold text-[#F5F5F7]">{row.title}</span>
          <span className="line-clamp-3 text-xs text-[#A1A1AA]">{row.detail}</span>
          <span className="mt-1 flex flex-wrap items-center gap-1.5">
            <Pill tone={URGENCY_TONE[row.urgency]}>Urgencia {row.urgency}</Pill>
            {weeks && <span className="text-[11px] tabular-nums text-[#A1A1AA]">{weeks}</span>}
          </span>
        </span>
        {go && <span className="flex shrink-0 items-center text-xs font-semibold text-[#38BDF8]">{TAB_LABEL[row.tab]} ›</span>}
      </button>
    </li>
  );
}

/** Abonos de la semana 1: caja exacta antes de vender; los precios se ajustan en Finanzas. */
function PricingCard({ game, act, say, goTo }: { game: Game; act: Act; say: Say; goTo: (t: Tab) => void }) {
  const club = userClub(game);
  const sim = getPricingSimulation(game, club.pricing.p, club.pricing.d);
  return (
    <Card title="Precios y abonos" right={<Pill tone="bad">vence esta semana</Pill>}>
      <p className="mb-1 text-xs text-[#A1A1AA]">Los abonos se venden una sola vez, ahora. Se cobran completos en caja.</p>
      <KV label="Entrada" value={fmtPrice(sim.ticketPrice)} />
      <KV label={`Abono por partido (−${Math.round(sim.d * 100)} %)`} value={fmtPrice(sim.seasonTicketPrice)} />
      <KV label="Abonados" value={fmtInt(sim.seasonTicketHolders)} />
      <KV label="Caja por abonos" value={fmtExact(sim.seasonTicketCash)} tone="good" strong />
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-[#A1A1AA]">Hinchada:</span>
        <Badge tone={MOOD_TONE[sim.fanMood]}>{sim.fanMood}</Badge>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Btn tone="ghost" onClick={() => goTo('finanzas')}>
          Ajustar precios ›
        </Btn>
        <Btn
          tone="primary"
          onClick={() =>
            say(
              act((g) => {
                const r = confirmPricing(g);
                if (r.ok) addNews(g, r.message);
                return r.message;
              }),
            )
          }
        >
          Vender · <span className="whitespace-nowrap">{fmtMoney(sim.seasonTicketCash)}</span>
        </Btn>
      </div>
    </Card>
  );
}

/** Directiva de mercado de la pretemporada: se confirma acá y se cambia en Mercado. */
function DirectiveCard({ game, act, say, goTo }: { game: Game; act: Act; say: Say; goTo: (t: Tab) => void }) {
  const club = userClub(game);
  const left = CALENDAR.windows[0][1] - game.week;
  return (
    <Card title="Directiva de mercado" right={<Pill tone={left === 0 ? 'bad' : 'warn'}>{left === 0 ? 'vence esta semana' : `vence en ${left} sem.`}</Pill>}>
      <div className="font-display text-lg font-bold leading-tight text-[#F5F5F7]">{club.directive}</div>
      <p className="mb-2 text-xs text-[#A1A1AA]">
        {DIRECTIVE_HINT[club.directive]} Guía los pedidos del DT en la ventana (semanas {CALENDAR.windows[0][0]}–{CALENDAR.windows[0][1]}).
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="ghost" onClick={() => goTo('mercado')}>
          Cambiar ›
        </Btn>
        <Btn tone="primary" onClick={() => say(act((g) => confirmDirective(g).message))}>
          Confirmar
        </Btn>
      </div>
    </Card>
  );
}

/**
 * Bandeja de decisiones: en pretemporada, tarjetas accionables (sponsor, dilemas, clásico, robo de DT, abonos, directiva);
 * el resto, resúmenes que llevan a la pestaña donde se resuelven. Vacía, se colapsa a una línea.
 */
export function Bandeja({ game, act, say, goTo }: { game: Game; act: Act; say: Say; goTo: (t: Tab) => void }) {
  const club = userClub(game);
  const items = getUrgentDecisions(game);
  const sponsor = game.decisions.filter((d) => CARD_KINDS.has(d.kind));
  const sponsorIds = new Set(sponsor.map((d) => d.id));
  const showPricing = !game.closing && game.week === 1 && !game.preseason.pricingDone;
  const showDirective = !game.closing && game.week <= CALENDAR.windows[0][1] && !game.preseason.directiveDone;

  const rows: Row[] = [];
  items.forEach((it, i) => {
    if (it.kind === 'preseason') return; // tarjetas accionables de abajo
    if (it.kind === 'decision' && it.decisionId !== undefined && sponsorIds.has(it.decisionId)) return; // DecisionCard
    let detail = it.detail;
    if (it.kind === 'ffp') {
      const f = getFfpStatus(game);
      detail = `Déficit de 3 años ${fmtExact(f.accumulatedDeficit)} sobre un límite de ${fmtExact(f.allowedLimit)}.`;
    }
    rows.push({ key: `${it.kind}-${it.decisionId ?? i}`, title: it.title, detail, urgency: it.urgency, weeksLeft: it.weeksLeft, tab: tabForUrgent(game, it) });
  });
  if (approvalBand(club.approval).name === 'Boicot') {
    const left = Math.max(0, APPROVAL.boycottMatches - club.boycottStreak);
    rows.unshift({
      key: 'boicot',
      title: 'Hinchada en boicot',
      detail: `Asistencia, abonos y sponsors se derrumban. Si siguen ${left} fecha${left === 1 ? '' : 's'} así, el DT renuncia y los 2 mejores piden irse.`,
      urgency: 'alta',
      weeksLeft: null,
      tab: 'finanzas',
    });
  }

  const total = rows.length + sponsor.length + (showPricing ? 1 : 0) + (showDirective ? 1 : 0);
  if (total === 0) {
    return (
      <section className="mb-3 flex min-h-[48px] min-w-0 items-center justify-between gap-2 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] px-3">
        <h2 className="truncate font-display text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">Bandeja de decisiones</h2>
        <Pill tone="good">Al día</Pill>
      </section>
    );
  }
  const high = rows.filter((r) => r.urgency === 'alta').length + (showPricing ? 1 : 0);
  return (
    <section className="mb-1 min-w-0" aria-label="Bandeja de decisiones">
      <div className="mb-2 flex min-w-0 items-center justify-between gap-2 px-1">
        <h2 className="truncate font-display text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">Bandeja de decisiones</h2>
        <Pill tone={high > 0 ? 'bad' : 'warn'}>
          {total} pendiente{total === 1 ? '' : 's'}
        </Pill>
      </div>
      {showPricing && <PricingCard game={game} act={act} say={say} goTo={goTo} />}
      {sponsor.map((d) => (
        <DecisionCard key={d.id} game={game} d={d} act={act} say={say} />
      ))}
      {showDirective && <DirectiveCard game={game} act={act} say={say} goTo={goTo} />}
      {rows.length > 0 && (
        <Card>
          <ul className="space-y-1.5">
            {rows.map((r) => (
              <SummaryRow key={r.key} row={r} goTo={goTo} />
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}
