/**
 * Flujo de decisiones uno por uno (0 scroll): «← Pausar» + «Pendiente i de N» + categoría arriba, una tarjeta
 * central con el contexto y el dinero exacto una sola vez, y 2–5 botones grandes fijos abajo. Al elegir salta
 * directo al siguiente (sin popups de OK); tras el último vuelve a donde se abrió.
 */
import { useEffect, useState, type ReactNode } from 'react';
import {
  CALENDAR,
  MANAGER,
  addNews,
  confirmDirective,
  confirmPricing,
  getPricingSimulation,
  setDirective,
  userClub,
  type Decision,
  type Directive,
  type Game,
} from '../../engine';
import { Pill, Screen, type Act, type Say } from '../kit';
import { fmtExact, fmtPrice, num, pct } from '../finance/format';
import { MOOD_TONE, TaquillaScreen, demandLabel, mult } from '../finance/PricingSimulator';
import { BID_TONE, BidSummary, Figure, PROPOSAL_TONE, PlayerHead, ProposalSummary, proposalLabel } from '../market/MarketDecisions';
import { POS_LABEL, confidenceQual, toneText } from '../squad/helpers';
import { RenewalAsk, RenewalOptions } from '../squad/ContractPreview';
import { OptionButton, optionViews, resolveWith } from './DecisionCard';
import { flowItems, weeksText, type FlowItem } from './flow';

const DIRECTIVES: readonly Directive[] = ['Formar y Vender', 'Equilibrado', 'Ganar Ya'];
export const DIRECTIVE_TEXT: Record<Directive, string> = {
  'Formar y Vender': 'El DT busca juveniles con potencial para desarrollar y vender.',
  Equilibrado: 'El DT equilibra mejora inmediata, potencial y precio.',
  'Ganar Ya': 'El DT busca la mayor mejora inmediata, con jugadores hechos.',
};

/**
 * Tarjeta del pendiente. El aviso de urgencia («vence esta semana») va dentro de su encabezado, a la derecha
 * del título (o arriba a la derecha si la tarjeta no tiene título).
 */
function Panel({ title, sub, badge, children }: { title?: string; sub?: ReactNode; badge?: ReactNode; children?: ReactNode }) {
  return (
    <section className="min-w-0 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] p-3">
      {title ? (
        <div className="flex min-w-0 items-start justify-between gap-2">
          <h3 className="min-w-0 font-display text-xl font-bold leading-tight text-[#F5F5F7]">{title}</h3>
          {badge && <div className="shrink-0 pt-0.5">{badge}</div>}
        </div>
      ) : (
        badge && <div className="mb-1 flex justify-end">{badge}</div>
      )}
      {sub && <div className="mt-1 line-clamp-6 text-sm leading-snug text-[#A1A1AA]">{sub}</div>}
      {children && <div className={title || sub ? 'mt-2' : ''}>{children}</div>}
    </section>
  );
}

/** Botón principal grande del flujo (≥48 px) con su monto a la derecha. */
function BigButton({ label, money, onClick, tone = 'primary' }: { label: string; money?: string; onClick: () => void; tone?: 'primary' | 'ghost' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-[48px] w-full min-w-0 items-center justify-between gap-2 rounded-lg px-3 text-sm font-bold ${
        tone === 'primary' ? 'bg-[#10B981] text-[#121212]' : 'border border-[#2C2C2E] bg-[#1C1C1E] text-[#F5F5F7]'
      }`}
    >
      <span className="truncate">{label}</span>
      {money && <span className="shrink-0 tabular-nums">{money}</span>}
    </button>
  );
}

export function DecisionFlow({
  game,
  act,
  say,
  onClose,
  kinds,
  label = 'Pendiente',
  backLabel = 'Pausar',
}: {
  game: Game;
  act: Act;
  say: Say;
  onClose: () => void;
  kinds?: ReadonlySet<Decision['kind']>;
  label?: string;
  backLabel?: string;
}) {
  const [done, setDone] = useState(0);
  const [adjust, setAdjust] = useState(false);
  const items = flowItems(game, kinds);
  const empty = items.length === 0;
  useEffect(() => {
    if (empty) onClose();
  }, [empty, onClose]);
  if (empty) return null;
  const item = items[0]!;
  const next = () => setDone((n) => n + 1);

  if (item.kind === 'pricing' && adjust) return <TaquillaScreen game={game} act={act} say={say} backLabel="Pendiente" onBack={() => setAdjust(false)} />;

  const weeks = weeksText(item.weeksLeft);
  const badge = weeks ? <Pill tone={item.weeksLeft === 0 ? 'bad' : (item.weeksLeft ?? 9) <= 2 ? 'warn' : 'neutral'}>{weeks}</Pill> : null;
  const { body, footer } = renderItem(game, item, act, say, next, () => setAdjust(true), badge);
  // Tarjeta y botones forman un solo bloque (16 px entre ambos), apoyado en el centro-bajo de la pantalla:
  // sin pie separado ni hueco negro entre el contexto y la decisión.
  return (
    <Screen title={`${label} ${done + 1}/${done + items.length}`} backLabel={backLabel} onBack={onClose} right={<Pill tone="info">{item.category}</Pill>}>
      <div className="flex min-h-full min-w-0 flex-col">
        <div aria-hidden className="flex-[3]" />
        <div data-flow-item={item.key} data-flow-block className="flex min-w-0 flex-col gap-4">
          {body}
          <div className="space-y-1.5">{footer}</div>
        </div>
        <div aria-hidden className="flex-[2]" />
      </div>
    </Screen>
  );
}

function renderItem(
  game: Game,
  item: FlowItem,
  act: Act,
  say: Say,
  next: () => void,
  adjust: () => void,
  badge: ReactNode,
): { body: ReactNode; footer: ReactNode } {
  const club = userClub(game);
  if (item.kind === 'pricing') {
    const sim = getPricingSimulation(game, club.pricing.p, club.pricing.d);
    const demand = demandLabel(sim.occupancy);
    return {
      body: (
        <Panel title="Precios y abonos" badge={badge} sub="Los abonos se venden una sola vez, ahora, y se cobran completos en caja.">
          <div className="grid grid-cols-3 gap-1.5">
            <Figure label="Entrada" value={fmtPrice(sim.ticketPrice)} sub={mult(sim.p)} />
            <Figure label="Abono/partido" value={fmtPrice(sim.seasonTicketPrice)} sub={`−${pct(sim.d)}`} />
            <Figure label="Abonados" value={num(sim.seasonTicketHolders)} />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-[#A1A1AA]">Demanda</span>
            <Pill tone={demand.tone}>{demand.label}</Pill>
            <span className="ml-1 text-xs text-[#A1A1AA]">Hinchada</span>
            <Pill tone={MOOD_TONE[sim.fanMood]}>{sim.fanMood}</Pill>
          </div>
        </Panel>
      ),
      footer: (
        <>
          <BigButton
            label="Vender abonos"
            money={`+${fmtExact(sim.seasonTicketCash)}`}
            onClick={() => {
              say(
                act((g) => {
                  const r = confirmPricing(g);
                  if (r.ok) addNews(g, r.message);
                  return r.message;
                }),
              );
              next();
            }}
          />
          <BigButton tone="ghost" label="Ajustar precios ›" onClick={adjust} />
        </>
      ),
    };
  }

  if (item.kind === 'directive') {
    const locked = club.manager.confidence < MANAGER.ganarYaMin;
    const conf = confidenceQual(club.manager.confidence);
    return {
      body: (
        <Panel title="Directiva de mercado" badge={badge} sub={`Guía los pedidos del DT en la ventana (semanas ${CALENDAR.windows[0][0]}–${CALENDAR.windows[0][1]}).`}>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#121212] p-1" role="radiogroup" aria-label="Directiva de mercado">
            {DIRECTIVES.map((d) => {
              const on = club.directive === d;
              const dis = d === 'Ganar Ya' && locked && !on;
              return (
                <button
                  key={d}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={dis}
                  onClick={() => !on && say(act((g) => setDirective(g, d).message))}
                  className={`min-h-[44px] min-w-0 rounded-md px-1 text-xs font-semibold leading-tight disabled:opacity-50 ${on ? 'bg-[#F5F5F7] text-[#121212]' : 'text-[#A1A1AA]'}`}
                >
                  {dis && <span aria-hidden="true">🔒 </span>}
                  {d}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-sm text-[#F5F5F7]">{DIRECTIVE_TEXT[club.directive]}</p>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            Confianza del DT: <b className={toneText[conf.tone ?? 'none']}>{conf.label}</b>
            {locked ? ' · «Ganar Ya» bloqueada.' : ''}
          </p>
        </Panel>
      ),
      footer: (
        <BigButton
          label={`Confirmar: ${club.directive}`}
          onClick={() => {
            say(act((g) => confirmDirective(g).message));
            next();
          }}
        />
      ),
    };
  }

  const d = game.decisions.find((x) => x.id === item.decisionId);
  if (!d) return { body: null, footer: null };
  const pick = (id: string) => {
    resolveWith(act, say, d.id, id);
    next();
  };
  const views = optionViews(game, d);

  if (d.kind === 'proposal')
    return {
      body: (
        <Panel badge={badge}>
          <ProposalSummary game={game} club={club} d={d} />
        </Panel>
      ),
      footer: views.map((o) => <OptionButton key={o.id} o={o} label={proposalLabel(d, o.id, o.label)} tone={PROPOSAL_TONE[o.id]} onClick={() => pick(o.id)} />),
    };

  if (d.kind === 'bid')
    return {
      body: (
        <Panel badge={badge}>
          <BidSummary game={game} club={club} d={d} />
        </Panel>
      ),
      footer: views.map((o) => <OptionButton key={o.id} o={o} tone={BID_TONE[o.id]} onClick={() => pick(o.id)} />),
    };

  if (d.kind === 'renewal') {
    const p = club.squad.find((x) => x.id === d.playerId);
    return {
      body: (
        <Panel badge={badge}>
          {p && (
            <PlayerHead
              ovr={p.ovr}
              pot={p.pot}
              name={p.name}
              line={
                <>
                  {POS_LABEL[p.pos]} · <span className="tabular-nums">{p.age}</span> años · {p.personality}
                </>
              }
            />
          )}
          <div className="mt-2">
            <RenewalAsk game={game} playerId={d.playerId} />
          </div>
          <p className="mt-1 text-[11px] text-[#A1A1AA]">«Lo duda» depende del azar. Los años se definen al firmar.</p>
        </Panel>
      ),
      footer: <RenewalOptions game={game} playerId={d.playerId} renewal={d} act={act} say={say} onDone={next} />,
    };
  }

  const idolIds = new Set(d.kind === 'managerPick' ? d.candidates.filter((c) => c.kind === 'exIdolo').map((c) => c.id) : []);
  return {
    body: <Panel title={d.title} sub={d.body} badge={badge} />,
    footer: views.map((o) => <OptionButton key={o.id} o={o} idol={idolIds.has(o.id)} onClick={() => pick(o.id)} />),
  };
}
