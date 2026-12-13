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
import { NextIcon, PrimaryAction } from '../shell/PrimaryAction';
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

const TITLE: Partial<Record<Decision['kind'], string>> = {
  sponsor: 'Sponsor principal',
  naming: 'Naming del estadio',
  classicBonus: 'Premio de clásico',
  poaching: 'Te quieren robar al DT',
  managerPick: 'Elegí al nuevo DT',
};

/** Tarjeta central del flujo: rótulo chico, título grande, contexto en tono bajo y el detalle. */
function Panel({ eyebrow, title, sub, children }: { eyebrow?: string; title?: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <section className="surface min-w-0 rounded-2xl p-4">
      {eyebrow && <p className="label mb-1.5">{eyebrow}</p>}
      {title && <h3 className="font-display text-[26px] font-bold leading-[1.05] text-ink">{title}</h3>}
      {sub && <div className="mt-1.5 line-clamp-6 text-sm leading-snug text-mute">{sub}</div>}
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
      <span className="truncate">{label}</span>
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

  const { body, footer } = renderItem(game, item, act, say, next, () => setAdjust(true));
  const weeks = weeksText(item.weeksLeft);
  const total = done + items.length;
  return (
    <Screen
      title={`${label} ${done + 1}/${total}`}
      backLabel={backLabel}
      onBack={onClose}
      right={<Pill tone="info">{item.category}</Pill>}
      footer={
        // La clave reinicia la entrada escalonada de las opciones con cada pendiente nuevo.
        <div key={item.key} className="stagger space-y-1.5">
          {footer}
        </div>
      }
    >
      <div className="mb-3 flex min-h-[22px] items-center gap-3">
        <Progress done={done} total={total} />
        {weeks && <Pill tone={item.weeksLeft === 0 ? 'bad' : (item.weeksLeft ?? 9) <= 2 ? 'warn' : 'neutral'}>{weeks}</Pill>}
      </div>
      <div key={item.key} data-flow-item={item.key} className="min-w-0 animate-enter-up">
        {body}
      </div>
    </Screen>
  );
}

function renderItem(game: Game, item: FlowItem, act: Act, say: Say, next: () => void, adjust: () => void): { body: ReactNode; footer: ReactNode } {
  const club = userClub(game);
  if (item.kind === 'pricing') {
    const sim = getPricingSimulation(game, club.pricing.p, club.pricing.d);
    const demand = demandLabel(sim.occupancy);
    return {
      body: (
        <Panel title="Precios y abonos" sub="Los abonos se venden una sola vez, ahora, y se cobran completos en caja.">
          <div className="grid grid-cols-3 gap-1.5">
            <Figure label="Entrada" value={fmtPrice(sim.ticketPrice)} sub={mult(sim.p)} />
            <Figure label="Abono/partido" value={fmtPrice(sim.seasonTicketPrice)} sub={`−${pct(sim.d)}`} />
            <Figure label="Abonados" value={num(sim.seasonTicketHolders)} />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-mute">Demanda</span>
            <Pill tone={demand.tone}>{demand.label}</Pill>
            <span className="ml-1 text-xs text-mute">Hinchada</span>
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
        <Panel title="Directiva de mercado" sub={`Guía los pedidos del DT en la ventana (semanas ${CALENDAR.windows[0][0]}–${CALENDAR.windows[0][1]}).`}>
          <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-bg/60 p-1" role="radiogroup" aria-label="Directiva de mercado">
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
                  className={`min-h-[44px] min-w-0 rounded-lg px-1 text-xs font-semibold leading-tight disabled:opacity-50 ${on ? 'bg-accent/15 text-accent ring-1 ring-inset ring-accent/50' : 'text-mute active:bg-raised'}`}
                >
                  {dis && <span aria-hidden="true">🔒 </span>}
                  {d}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-sm text-ink">{DIRECTIVE_TEXT[club.directive]}</p>
          <p className="mt-1 text-xs text-mute">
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
        <Panel>
          <ProposalSummary game={game} club={club} d={d} />
        </Panel>
      ),
      footer: views.map((o) => <OptionButton key={o.id} o={o} label={proposalLabel(d, o.id, o.label)} tone={PROPOSAL_TONE[o.id]} onClick={() => pick(o.id)} />),
    };

  if (d.kind === 'bid')
    return {
      body: (
        <Panel>
          <BidSummary game={game} club={club} d={d} />
        </Panel>
      ),
      footer: views.map((o) => <OptionButton key={o.id} o={o} tone={BID_TONE[o.id]} onClick={() => pick(o.id)} />),
    };

  if (d.kind === 'renewal') {
    const p = club.squad.find((x) => x.id === d.playerId);
    return {
      body: (
        <Panel>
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
          <p className="mt-1 text-[11px] text-mute">«Lo duda» depende del azar. Los años se definen al firmar.</p>
        </Panel>
      ),
      footer: <RenewalOptions game={game} playerId={d.playerId} renewal={d} act={act} say={say} onDone={next} />,
    };
  }

  const idolIds = new Set(d.kind === 'managerPick' ? d.candidates.filter((c) => c.kind === 'exIdolo').map((c) => c.id) : []);
  return {
    body: <Panel eyebrow={TITLE[d.kind]} title={d.title} sub={d.body} />,
    footer: views.map((o) => <OptionButton key={o.id} o={o} idol={idolIds.has(o.id)} onClick={() => pick(o.id)} />),
  };
}
