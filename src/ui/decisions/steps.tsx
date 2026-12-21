/**
 * Pasos del flujo de Pendientes (una pantalla por decisión). Cada paso arma su tarjeta (`body`), sus filas
 * seleccionables (`rows`: anillo lima, nunca preseleccionadas) y qué hace el botón fijo al confirmar. Los hosts
 * (SequenceView con el ActionDock, y los flujos filtrados de Mercado / Sponsors / Renovaciones dentro de una Screen)
 * solo guardan la fila elegida: sin elección el botón dice «Elegí una opción» y no confirma nada.
 */
import { useState, type ReactNode } from 'react';
import {
  TIERS,
  addNews,
  confirmPricing,
  dilemmaCategoryOf,
  getInterimStatus,
  getOccupancyScenarios,
  getPricingSimulation,
  getWindowBudgetOptions,
  proposalHeadline,
  setWindowBudget,
  userClub,
  type BudgetTier,
  type Decision,
  type Game,
} from '../../engine';
import { Pill, type Act, type Say } from '../kit';
import { fmtExact, fmtPrice, num, pct } from '../finance/format';
import { OccupancyScenarios, PriceTags, TaquillaScreen, mult } from '../finance/PricingSimulator';
import { BudgetTierList, windowName } from '../market/WindowBudget';
import { BID_TONE, BidSummary, EXIT_TONE, ExitSuggestionSummary, Figure, PROPOSAL_TONE, PlayerHead, ProposalSummary, proposalLabel } from '../market/MarketDecisions';
import { RenewalAsk, RenewalOptions } from '../squad/ContractPreview';
import { ManagerMarketScreen } from '../club/ManagerMarket';
import { COMPACT_FROM, CompactOptions, OptionRow, SelectRow, optionViews, resolveWith, withoutMoneySentences } from './DecisionCard';
import { weeksText, weeksTone, type FlowItem } from './flow';

/** Rótulo del encabezado de la tarjeta: contexto que el título no dice (nunca lo repite). */
const TITLE: Partial<Record<Decision['kind'], string>> = {
  sponsor: 'Camiseta',
  naming: 'Multianual',
  classicBonus: 'Premio de clásico',
  poaching: 'Robo de DT',
  managerPick: 'Cuerpo técnico',
  sponsorPoach: 'Camiseta',
};

const norm = (x: string): string => x.toLocaleLowerCase('es').replace(/\s+/g, ' ').trim();

/**
 * Tarjeta central: rótulo chico, título grande, contexto en tono bajo y el detalle. El aviso de urgencia
 * («vence esta semana») va dentro de su encabezado, a la derecha del rótulo. Con `lead`, el rótulo es una frase
 * (p. ej. «El DT pide comprar a») que puede ocupar dos renglones a 320 px en vez de cortarse.
 */
export function Panel({
  eyebrow,
  lead,
  title,
  sub,
  badge,
  dense,
  compact,
  roomy,
  children,
}: {
  eyebrow?: string;
  lead?: string;
  title?: string;
  sub?: ReactNode;
  badge?: ReactNode;
  /** Tres opciones abajo: la tarjeta se compacta (título menor, contexto en menos renglones). */
  dense?: boolean;
  /** Cuatro o cinco opciones (modo compacto): aún más apretada. */
  compact?: boolean;
  /** Con `compact`: el detalle de las opciones es corto (sin línea de impacto), el contexto puede tener 3 renglones. */
  roomy?: boolean;
  children?: ReactNode;
}) {
  return (
    <section className={`surface relative min-w-0 overflow-hidden rounded-2xl ${compact ? 'p-3 [@media(max-height:720px)]:p-2.5' : dense ? 'p-3.5' : 'p-4'}`}>
      {/* Filete de luz arriba: la tarjeta se lee como el foco de la pantalla. */}
      <span aria-hidden className="absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
      {(eyebrow || lead || badge) && (
        <div className={`${compact ? 'mb-1' : 'mb-2'} flex min-h-[22px] min-w-0 items-center justify-between gap-2`}>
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
      {title && <h3 className={`font-display font-bold leading-[1.05] text-ink ${compact ? 'line-clamp-2 text-xl [@media(max-height:720px)]:text-lg' : dense ? 'text-[22px] [@media(max-height:720px)]:text-xl' : 'text-[26px]'}`}>{title}</h3>}
      {sub && <div className={`${compact ? 'mt-1 text-[13px]' : 'mt-1.5 text-sm'} leading-snug text-mute ${compact ? (roomy ? 'line-clamp-3' : 'line-clamp-2 [@media(min-height:760px)]:line-clamp-3') : dense ? 'line-clamp-3 [@media(max-height:720px)]:line-clamp-2' : 'line-clamp-6'}`}>{sub}</div>}
      {children && <div className={title || sub ? 'mt-3' : ''}>{children}</div>}
    </section>
  );
}

/** Una fila elegible: id, cómo se llama en «Confirmar · …», el monto opcional del botón fijo y si se puede elegir. */
export interface StepChoice {
  id: string;
  /** Texto del botón fijo: «Confirmar · {confirmLabel}». */
  confirmLabel: string;
  /** Texto completo del botón fijo si no es «Confirmar · …» (p. ej. abrir el mercado de DTs). */
  dockLabel?: string;
  /** Monto del botón fijo (variante con dinero): solo si las filas no lo muestran ya. */
  money?: string;
  disabled?: boolean;
}

export interface StepSpec {
  body: ReactNode;
  choices?: StepChoice[];
  rows?: (selected: string | null, select: (id: string) => void) => ReactNode;
  /** Se ejecuta al confirmar (con la fila elegida, o null en las tarjetas informativas). */
  confirm: (choice: string | null) => void;
}

export interface DockSpec {
  label: string;
  money?: string;
  disabled?: boolean;
}

/** Qué dice el botón fijo: «Elegí una opción» (deshabilitado), «Confirmar · {opción}» o «Continuar». */
export function dockFor(spec: StepSpec, selected: string | null): DockSpec {
  if (!spec.choices || spec.choices.length === 0) return { label: 'Continuar' };
  const c = spec.choices.find((x) => x.id === selected && !x.disabled);
  if (!c) return { label: 'Elegí una opción', disabled: true };
  return { label: c.dockLabel ?? `Confirmar · ${c.confirmLabel}`, money: c.money };
}

/** Filas de opciones en columna (con su entrada escalonada: cada fila en su propio div). */
function Rows({ children }: { children: ReactNode }) {
  return (
    <div role="radiogroup" className="stagger space-y-1.5">
      {children}
    </div>
  );
}

/** Arma el paso de un pendiente. `adjust` abre la subpantalla de ajuste (precios o mercado de DTs). */
export function buildStep(game: Game, item: FlowItem, act: Act, say: Say, next: () => void, adjust: () => void, badge: ReactNode): StepSpec {
  const club = userClub(game);

  if (item.kind === 'pricing') {
    const sim = getPricingSimulation(game, club.pricing.p, club.pricing.d);
    return {
      body: (
        <Panel eyebrow="Taquilla" title="Precios y abonos" badge={badge}>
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
      choices: [
        { id: 'fix', confirmLabel: 'Fijar precios', money: `+${fmtExact(sim.seasonTicketCash)}` },
        { id: 'adjust', confirmLabel: 'Ajustar precios', dockLabel: 'Ajustar precios' },
      ],
      rows: (sel, pick) => (
        <Rows>
          <div>
            <SelectRow selected={sel === 'fix'} onSelect={() => pick('fix')}>
              <span className="block text-[15px] font-semibold leading-tight text-ink">Fijar estos precios y vender abonos</span>
              <span className="block text-xs text-mute">Quedan fijos hasta la próxima pretemporada; los abonos entran a caja ahora.</span>
            </SelectRow>
          </div>
          <div>
            <SelectRow selected={sel === 'adjust'} onSelect={() => pick('adjust')}>
              <span className="block text-[15px] font-semibold leading-tight text-ink">Ajustar los precios antes</span>
              <span className="block text-xs text-mute">Abre el simulador de taquilla.</span>
            </SelectRow>
          </div>
        </Rows>
      ),
      confirm: (c) => {
        if (c === 'adjust') return adjust();
        say(
          act((g) => {
            const r = confirmPricing(g);
            if (r.ok) addNews(g, r.message);
            return r.message;
          }),
        );
        next();
      },
    };
  }

  if (item.kind === 'budget') {
    // «Ventana de verano» arriba (entra junto al aviso de vencimiento a 320 px) y las semanas al frente del contexto.
    const [win, weeks] = windowName(game.week).split(' · ');
    const opts = getWindowBudgetOptions(game);
    return {
      body: (
        <Panel
          eyebrow={win}
          title="Presupuesto de la ventana"
          badge={badge}
          sub={`${weeks}. ${TIERS[club.tier].paidTransfers ? 'Con este techo el DT arma sus pedidos ahora.' : 'Sin traspasos pagos: el escalón fija cuántos refuerzos pide el DT y hasta qué masa salarial.'}`}
        />
      ),
      choices: opts.map((o) => ({ id: o.tier, confirmLabel: o.tier, disabled: !o.available })),
      rows: (sel, pick) => <BudgetTierList game={game} selected={sel} onSelect={(t: BudgetTier) => pick(t)} />,
      confirm: (c) => {
        if (!c) return;
        say(act((g) => setWindowBudget(g, c as BudgetTier).message));
        next();
      },
    };
  }

  const d = game.decisions.find((x) => x.id === item.decisionId);
  if (!d) return { body: null, confirm: next };
  const views = optionViews(game, d);
  const dense = views.length > 2;
  const compact = views.length >= COMPACT_FROM;
  const resolve = (id: string | null) => {
    if (!id) return;
    // Auditoría 2.1: si el pedido del DT no se pudo concretar, sigue en pantalla con el aviso y el flujo no avanza.
    if (resolveWith(act, say, d.id, id)) next();
  };
  const optionRows =
    (tone: Record<string, string> | undefined, labelOf?: (id: string, label: string) => string, idolIds?: Set<string>, noMoney?: (id: string) => boolean) =>
    (sel: string | null, pick: (id: string) => void) =>
      compact ? (
        <CompactOptions views={views} selected={sel} onSelect={pick} idolIds={idolIds} tone={tone} labelOf={labelOf} noMoney={noMoney} />
      ) : (
      <Rows>
        {views.map((o) => (
          <div key={o.id}>
            <OptionRow
              o={noMoney?.(o.id) ? { ...o, money: '' } : o}
              label={labelOf ? labelOf(o.id, o.label) : undefined}
              idol={idolIds?.has(o.id)}
              dense={dense}
              tone={tone?.[o.id]}
              selected={sel === o.id}
              onSelect={() => pick(o.id)}
            />
          </div>
        ))}
      </Rows>
      );
  const plain = (labelOf?: (id: string, label: string) => string): StepChoice[] => views.map((o) => ({ id: o.id, confirmLabel: labelOf ? labelOf(o.id, o.label) : o.label }));

  if (d.kind === 'proposal') {
    const label = (id: string, l: string) => proposalLabel(d, id, l);
    return {
      body: (
        <Panel lead={proposalHeadline(d.proposal.kind)} badge={badge}>
          <ProposalSummary game={game} club={club} d={d} />
        </Panel>
      ),
      choices: plain((id, l) => proposalLabel(d, id, l).split(' · ')[0] ?? l),
      // Cesión: el sueldo real ya figura en el desglose de la tarjeta; «Aprobar» no repite el mismo monto.
      rows: optionRows(PROPOSAL_TONE, label, undefined, (id) => d.proposal.kind === 'loan' && id === 'approve'),
      confirm: resolve,
    };
  }

  if (d.kind === 'exitSuggestion')
    return {
      body: (
        <Panel lead="El DT sugiere una salida" badge={badge} compact={compact}>
          <ExitSuggestionSummary game={game} club={club} d={d} compact={compact} />
        </Panel>
      ),
      choices: plain(),
      rows: optionRows(EXIT_TONE),
      confirm: resolve,
    };

  if (d.kind === 'bid')
    return {
      body: (
        <Panel eyebrow="Oferta recibida" badge={badge} compact={compact}>
          <BidSummary game={game} club={club} d={d} compact={compact} />
        </Panel>
      ),
      choices: plain(),
      rows: optionRows(BID_TONE),
      confirm: resolve,
    };

  if (d.kind === 'renewal') {
    const p = club.squad.find((x) => x.id === d.playerId);
    return {
      body: (
        <Panel eyebrow="Termina contrato" badge={badge} compact={compact}>
          {p && (
            <PlayerHead
              ovr={p.ovr}
              pot={compact ? undefined : p.pot}
              name={p.name}
              tier={club.tier}
              pos={p.pos}
              line={
                <>
                  <span className="tabular-nums">{p.age}</span> años · {p.personality}
                  {compact && <span className="tabular-nums"> · pot {p.pot}</span>}
                </>
              }
            />
          )}
          <div className={`${compact ? 'mt-1.5 py-1' : 'mt-2.5 py-1.5'} rounded-xl bg-bg/50 px-2.5 ring-1 ring-inset ring-line/60`}>
            <RenewalAsk game={game} playerId={d.playerId} wrap tight={compact} />
          </div>
          {!compact && <p className="mt-1 text-[11px] text-mute">«Lo duda» depende del azar. Los años se definen al firmar.</p>}
        </Panel>
      ),
      choices: d.options.map((o) => ({ id: o.id, confirmLabel: o.label })),
      rows: (sel, pick) => <RenewalOptions game={game} playerId={d.playerId} renewal={d} act={act} say={say} selected={sel} onSelect={pick} />,
      confirm: resolve,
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
      choices: [
        { id: 'market', confirmLabel: 'Ver candidatos', dockLabel: `Ver los ${n} candidatos` },
        { id: 'interino', confirmLabel: `${club.manager.name} (interino)` },
      ],
      rows: (sel, pick) => (
        <Rows>
          <div>
            <SelectRow selected={sel === 'market'} onSelect={() => pick('market')}>
              <span className="block text-[15px] font-semibold leading-tight text-ink">Elegir en el mercado de DTs</span>
              <span className="block text-xs text-mute">{n} candidatos con sueldo y estilo a la vista.</span>
            </SelectRow>
          </div>
          <div>
            <SelectRow selected={sel === 'interino'} onSelect={() => pick('interino')}>
              <span className="flex min-w-0 items-baseline justify-between gap-2">
                <span className="min-w-0 truncate text-[15px] font-semibold leading-tight text-ink">Confirmar a {club.manager.name} (interino)</span>
                <span className="shrink-0 font-display text-base font-bold tabular-nums text-ink">£0</span>
              </span>
            </SelectRow>
          </div>
        </Rows>
      ),
      confirm: (c) => (c === 'market' ? adjust() : resolve(c)),
    };
  }

  const idolIds = new Set(d.kind === 'managerPick' ? d.candidates.filter((c) => c.kind === 'exIdolo').map((c) => c.id) : []);
  return {
    // Dilema: el rótulo del encabezado es su contexto (VESTUARIO, PRENSA…), con el aviso de vencimiento al lado.
    body: (
      <Panel
        eyebrow={d.kind === 'dilemma' ? dilemmaCategoryOf(d) : TITLE[d.kind] && norm(d.title) !== norm(TITLE[d.kind] ?? '') ? TITLE[d.kind] : undefined}
        title={d.title}
        // El monto anual de cada oferta va una sola vez, en su fila: la frase del motor que lo repite se omite.
        sub={d.kind === 'sponsorPoach' ? withoutMoneySentences(d.body) || d.body : d.body}
        badge={badge}
        dense={dense}
        compact={compact}
        roomy={d.kind !== 'dilemma'}
      />
    ),
    choices: plain(),
    rows: optionRows(undefined, undefined, idolIds),
    confirm: resolve,
  };
}

/**
 * Estado de un paso (fila elegida y subpantalla de ajuste) más su botón fijo. Se monta con `key` = el pendiente, así
 * cada pantalla nueva arranca sin nada elegido. `children` recibe el contenido, el botón y las subpantallas hermanas.
 */
export function PendingStep({
  game,
  item,
  act,
  say,
  next,
  children,
}: {
  game: Game;
  item: FlowItem;
  act: Act;
  say: Say;
  next: () => void;
  children: (v: { content: ReactNode; dock: DockSpec; confirm: () => void; screens: ReactNode; category: string; weeks: ReactNode }) => ReactNode;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState(false);
  const w = weeksText(item.weeksLeft);
  const badge = w ? <Pill tone={weeksTone(item.weeksLeft)}>{w}</Pill> : null;
  const spec = buildStep(game, item, act, say, next, () => setAdjusting(true), badge);
  // Una fila deshabilitada o que ya no existe (cambió el estado del juego) no cuenta como elegida.
  const valid = selected !== null && (spec.choices?.some((c) => c.id === selected && !c.disabled) ?? false) ? selected : null;
  const dock = dockFor(spec, valid);
  const d = item.kind === 'decision' ? game.decisions.find((x) => x.id === item.decisionId) : undefined;
  const content = (
    <>
      {spec.body}
      {spec.rows?.(valid, setSelected)}
    </>
  );
  let screens: ReactNode = null;
  if (adjusting && item.kind === 'pricing') screens = <TaquillaScreen game={game} act={act} say={say} backLabel="Pendiente" onBack={() => setAdjusting(false)} />;
  if (adjusting && d && d.kind === 'managerPick' && d.search)
    screens = (
      <ManagerMarketScreen
        game={game}
        act={act}
        say={say}
        backLabel="Pendiente"
        onBack={() => setAdjusting(false)}
        onHired={() => {
          setAdjusting(false);
          next();
        }}
      />
    );
  const confirm = () => {
    // Defensa: sin una elección válida, una decisión con opciones nunca se confirma (ni con toques en ráfaga).
    if (dock.disabled) return;
    spec.confirm(valid);
  };
  return <>{children({ content, dock, confirm, screens, category: item.category, weeks: badge })}</>;
}
