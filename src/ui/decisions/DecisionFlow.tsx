/**
 * Flujo de decisiones uno por uno (0 scroll): «← Pausar» + «Pendiente i de N» + categoría arriba, una tarjeta
 * central con el contexto y el dinero exacto una sola vez, y 2–5 botones grandes fijos abajo. Al elegir salta
 * directo al siguiente (sin popups de OK); tras el último vuelve a donde se abrió.
 */
import { isValidElement, useEffect, useState, type ReactNode } from 'react';
import {
  TIERS,
  addNews,
  dilemmaCategoryOf,
  confirmPricing,
  getInterimStatus,
  getOccupancyScenarios,
  getPricingSimulation,
  proposalHeadline,
  userClub,
  type Decision,
  type Game,
} from '../../engine';
import { Pill, Screen, type Act, type Say } from '../kit';
import { NextIcon, PrimaryAction } from '../shell/PrimaryAction';
import { fmtExact, fmtPrice, num, pct } from '../finance/format';
import { OccupancyScenarios, PriceTags, TaquillaScreen, mult } from '../finance/PricingSimulator';
import { BudgetTierList, windowName } from '../market/WindowBudget';
import { BID_TONE, BidSummary, EXIT_TONE, ExitSuggestionSummary, Figure, PROPOSAL_TONE, PlayerHead, ProposalSummary, proposalLabel } from '../market/MarketDecisions';
import { RenewalAsk, RenewalOptions } from '../squad/ContractPreview';
import { ManagerMarketScreen } from '../club/ManagerMarket';
import { OptionButton, optionViews, resolveWith } from './DecisionCard';
import { flowItems, weeksText, weeksTone, type FlowItem } from './flow';

/** Rótulo del encabezado de la tarjeta: contexto que el título no dice (nunca lo repite). */
const TITLE: Partial<Record<Decision['kind'], string>> = {
  sponsor: 'Camiseta',
  naming: 'Contrato multianual',
  classicBonus: 'Premio de clásico',
  poaching: 'Te quieren robar al DT',
  managerPick: 'Cuerpo técnico',
};

const norm = (x: string): string => x.toLocaleLowerCase('es').replace(/\s+/g, ' ').trim();

/**
 * Tarjeta central del flujo: rótulo chico, título grande, contexto en tono bajo y el detalle. El aviso de urgencia
 * («vence esta semana») va dentro de su encabezado, a la derecha del rótulo. Con `lead`, el rótulo es una frase
 * (p. ej. «El DT pide comprar a») que puede ocupar dos renglones a 320 px en vez de cortarse.
 */
function Panel({
  eyebrow,
  lead,
  title,
  sub,
  badge,
  dense,
  children,
}: {
  eyebrow?: string;
  lead?: string;
  title?: string;
  sub?: ReactNode;
  badge?: ReactNode;
  /** Tres opciones abajo: la tarjeta se compacta (título menor, contexto en menos renglones). */
  dense?: boolean;
  children?: ReactNode;
}) {
  return (
    <section className="surface relative min-w-0 overflow-hidden rounded-2xl p-4">
      {/* Filete de luz arriba: la tarjeta del flujo se lee como el foco de la pantalla. */}
      <span aria-hidden className="absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
      {(eyebrow || lead || badge) && (
        <div className="mb-2 flex min-h-[22px] min-w-0 items-center justify-between gap-2">
          {lead ? (
            <p className="line-clamp-2 min-w-0 text-balance text-sm font-semibold leading-tight text-ink">{lead}</p>
          ) : eyebrow ? (
            <p className="label min-w-0 truncate">{eyebrow}</p>
          ) : (
            <span />
          )}
          {badge && <div className="shrink-0">{badge}</div>}
        </div>
      )}
      {title && <h3 className={`font-display font-bold leading-[1.05] text-ink ${dense ? 'text-2xl' : 'text-[26px]'}`}>{title}</h3>}
      {sub && <div className={`mt-1.5 text-sm leading-snug text-mute ${dense ? 'line-clamp-3' : 'line-clamp-6'}`}>{sub}</div>}
      {children && <div className={title || sub ? 'mt-3' : ''}>{children}</div>}
    </section>
  );
}

/** Botón grande del flujo (≥48 px): el principal es lima con su monto a la derecha; el secundario, una superficie neutra. */
function BigButton({ label, money, onClick, tone = 'primary' }: { label: string; money?: string; onClick: () => void; tone?: 'primary' | 'ghost' }) {
  if (tone === 'primary') return <PrimaryAction onClick={onClick} money={money} icon={money ? undefined : <NextIcon />}>{label}</PrimaryAction>;
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[48px] w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-line bg-raised px-3.5 text-sm font-bold text-ink active:bg-line"
    >
      <span className="min-w-0 text-left leading-tight">{label}</span>
      {money && <span className="shrink-0 tabular-nums">{money}</span>}
    </button>
  );
}

/** Avance del flujo: un segmento por pendiente (los resueltos en lima tenue, el actual en lima). */
function Progress({ done, total }: { done: number; total: number }) {
  if (total <= 1) return <span className="flex-1" />;
  if (total > 12)
    return (
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" aria-hidden>
        <span className="block h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${((done + 1) / total) * 100}%` }} />
      </span>
    );
  return (
    <span className="flex flex-1 gap-1" aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i < done ? 'bg-accent/45' : i === done ? 'bg-accent shadow-[0_0_8px_var(--color-accent)]' : 'bg-line'}`}
        />
      ))}
    </span>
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
  // Elegir DT con interino: el mercado de DTs se abre como subpantalla y, al contratar, sigue el flujo.
  if (item.kind === 'decision' && adjust && game.decisions.some((x) => x.id === item.decisionId && x.kind === 'managerPick' && x.search))
    return (
      <ManagerMarketScreen
        game={game}
        act={act}
        say={say}
        backLabel="Pendiente"
        onBack={() => setAdjust(false)}
        onHired={() => {
          setAdjust(false);
          next();
        }}
      />
    );

  const weeks = weeksText(item.weeksLeft);
  const total = done + items.length;
  const badge = weeks ? <Pill tone={weeksTone(item.weeksLeft)}>{weeks}</Pill> : null;
  const { body, footer } = renderItem(game, item, act, say, next, () => setAdjust(true), badge);
  // Tarjeta y botones forman un solo bloque (16 px entre ambos), apoyado en el centro-bajo de la pantalla:
  // sin pie separado ni hueco negro entre el contexto y la decisión. La clave reinicia la entrada escalonada.
  return (
    <Screen title={`${label} ${done + 1}/${total}`} backLabel={backLabel} onBack={onClose} right={<Pill tone="info">{item.category}</Pill>}>
      <div className="flex min-h-full min-w-0 flex-col">
        <div className="flex min-h-[6px] items-center">
          <Progress done={done} total={total} />
        </div>
        <div aria-hidden className="flex-[3]" />
        <div key={item.key} data-flow-item={item.key} data-flow-block className="flex min-w-0 animate-enter-up flex-col gap-4">
          {body}
          {/* Cada botón va en su propio div: la entrada escalonada anima el envoltorio y no pisa el «active» del botón. */}
          {Array.isArray(footer) ? (
            <div className="stagger space-y-1.5">
              {footer.map((f, i) => (
                <div key={isValidElement(f) && f.key !== null ? f.key : i}>{f}</div>
              ))}
            </div>
          ) : (
            footer
          )}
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
): { body: ReactNode; footer: ReactNode | ReactNode[] } {
  const club = userClub(game);
  if (item.kind === 'pricing') {
    const sim = getPricingSimulation(game, club.pricing.p, club.pricing.d);
    return {
      body: (
        <Panel eyebrow="Taquilla" title="Precios y abonos" badge={badge} sub="Se eligen una sola vez: los precios quedan fijos hasta la próxima pretemporada.">
          <div className="grid grid-cols-3 gap-1.5">
            <Figure label="Entrada" value={fmtPrice(sim.ticketPrice)} sub={mult(sim.p)} />
            <Figure label="Abono" value={fmtPrice(sim.seasonTicketPrice)} sub={`${pct(sim.d)} desc.`} />
            <Figure label="Abonados" value={num(sim.seasonTicketHolders)} />
          </div>
          <div className="mt-2 space-y-2">
            <PriceTags p={sim.p} />
            <OccupancyScenarios scenarios={getOccupancyScenarios(game)} />
          </div>
        </Panel>
      ),
      footer: [
        <BigButton
          key="sell"
          label="Fijar precios y vender abonos"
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
        />,
        <BigButton key="adjust" tone="ghost" label="Ajustar precios ›" onClick={adjust} />,
      ],
    };
  }

  if (item.kind === 'budget') {
    // «Ventana de verano» arriba (entra junto al aviso de vencimiento a 320 px) y las semanas al frente del contexto.
    const [win, weeks] = windowName(game.week).split(' · ');
    return {
      body: (
        <Panel
          eyebrow={win}
          title="Presupuesto de la ventana"
          badge={badge}
          sub={`${weeks}. ${TIERS[club.tier].paidTransfers ? 'Con este techo el DT arma sus pedidos ahora.' : 'Sin traspasos pagos: el escalón fija cuántos refuerzos pide el DT y hasta qué masa salarial.'}`}
        />
      ),
      footer: <BudgetTierList game={game} act={act} say={say} onPicked={next} />,
    };
  }

  const d = game.decisions.find((x) => x.id === item.decisionId);
  if (!d) return { body: null, footer: null };
  const pick = (id: string) => {
    // Si el pedido no se pudo concretar sigue en pantalla con el aviso (toast): el flujo no avanza.
    if (resolveWith(act, say, d.id, id)) next();
  };
  const views = optionViews(game, d);

  if (d.kind === 'proposal')
    return {
      body: (
        <Panel lead={proposalHeadline(d.proposal.kind)} badge={badge}>
          <ProposalSummary game={game} club={club} d={d} />
        </Panel>
      ),
      // Cesión: el sueldo real ya figura en el desglose de la tarjeta; «Aprobar» no repite el mismo monto.
      footer: views
        .map((o) => (d.proposal.kind === 'loan' && o.id === 'approve' ? { ...o, money: '' } : o))
        .map((o) => <OptionButton key={o.id} o={o} label={proposalLabel(d, o.id, o.label)} tone={PROPOSAL_TONE[o.id]} onClick={() => pick(o.id)} />),
    };

  if (d.kind === 'exitSuggestion')
    return {
      body: (
        <Panel lead="El DT sugiere una salida" badge={badge}>
          <ExitSuggestionSummary game={game} club={club} d={d} />
        </Panel>
      ),
      footer: views.map((o) => <OptionButton key={o.id} o={o} tone={EXIT_TONE[o.id]} onClick={() => pick(o.id)} />),
    };

  if (d.kind === 'bid')
    return {
      body: (
        <Panel eyebrow="Oferta recibida" badge={badge}>
          <BidSummary game={game} club={club} d={d} />
        </Panel>
      ),
      footer: views.map((o) => <OptionButton key={o.id} o={o} tone={BID_TONE[o.id]} onClick={() => pick(o.id)} />),
    };

  if (d.kind === 'renewal') {
    const p = club.squad.find((x) => x.id === d.playerId);
    return {
      body: (
        <Panel eyebrow="Termina contrato" badge={badge}>
          {p && (
            <PlayerHead
              ovr={p.ovr}
              pot={p.pot}
              name={p.name}
              tier={club.tier}
              pos={p.pos}
              line={
                <>
                  <span className="tabular-nums">{p.age}</span> años · {p.personality}
                </>
              }
            />
          )}
          <div className="mt-2.5 rounded-xl bg-bg/50 px-2.5 py-1.5 ring-1 ring-inset ring-line/60">
            <RenewalAsk game={game} playerId={d.playerId} wrap />
          </div>
          <p className="mt-1 text-[11px] text-mute">«Lo duda» depende del azar. Los años se definen al firmar.</p>
        </Panel>
      ),
      footer: <RenewalOptions game={game} playerId={d.playerId} renewal={d} act={act} say={say} onDone={next} />,
    };
  }

  if (d.kind === 'managerPick' && d.search) {
    const it = getInterimStatus(game);
    const n = d.candidates.filter((c) => c.kind !== 'interino').length;
    const status = it
      ? it.penalized
        ? 'La hinchada y el plantel ya se impacientan.'
        : `Sin castigo hasta la semana ${it.graceWeeks} con el interino.`
      : '';
    return {
      body: (
        <Panel eyebrow="Cuerpo técnico" title={d.title} badge={badge} sub={`Elegí al reemplazo en el mercado o confirmá al interino con su nivel. ${status}`}>
          {it && (
            <div className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-bg/50 px-2.5 py-1.5 text-xs ring-1 ring-inset ring-line/60">
              <span className="min-w-0 text-mute">
                Interino <span className="font-semibold text-ink">{it.name}</span> · nivel {it.level}
              </span>
              {!it.nextSeason && (
                <Pill tone={it.penalized ? 'bad' : 'warn'}>
                  Sem {Math.max(1, it.week)} de {it.maxWeeks}
                </Pill>
              )}
            </div>
          )}
        </Panel>
      ),
      footer: [
        <BigButton key="market" label={`Ver los ${n} candidatos`} onClick={adjust} />,
        <BigButton key="interim" tone="ghost" label={`Confirmar a ${club.manager.name} (interino)`} money="£0" onClick={() => pick('interino')} />,
      ],
    };
  }

  const idolIds = new Set(d.kind === 'managerPick' ? d.candidates.filter((c) => c.kind === 'exIdolo').map((c) => c.id) : []);
  return {
    // Dilema: el rótulo del encabezado es su contexto (VESTUARIO, PRENSA…), con el aviso de vencimiento al lado.
    body: (
      <Panel
        eyebrow={d.kind === 'dilemma' ? dilemmaCategoryOf(d) : TITLE[d.kind] && norm(d.title) !== norm(TITLE[d.kind] ?? '') ? TITLE[d.kind] : undefined}
        title={d.title}
        sub={d.body}
        badge={badge}
        dense={views.length > 2}
      />
    ),
    footer: views.map((o) => <OptionButton key={o.id} o={o} idol={idolIds.has(o.id)} dense={views.length > 2} onClick={() => pick(o.id)} />),
  };
}
