import type { ReactNode } from 'react';
import { addNews, contractTerms, dilemmaCategoryOf, getDecisionConsequences, getOptionImpact, resolveDecisionOutcome, type Contract, type Decision, type Game } from '../../engine';
import { Card, Pill, type Act, type Say } from '../kit';
import { fmtExact, fmtExactWeekly } from '../match/money';
import { weeksText, weeksTone } from './flow';
import { impactLine } from './impact';

/** Las reacciones humanas se muestran solo como señal cualitativa: sin deltas numéricos de confianza o moral. */
export function qualitative(reaction: string): string {
  return reaction
    .replace(/\s*\((?:confianza|moral|aprobación)[^)]*\d[^)]*\)/gi, '')
    .replace(/:\s*moral\s*[−-]\s*\d+\s*\./gi, ': baja su moral.')
    .replace(/pierde\s+\d+\s+de\s+confianza/gi, 'pierde confianza')
    .replace(/[:,]?\s*(?:confianza|moral|aprobación)\s*[−+-]\s*\d+(?:[.,]\d+)?/gi, '')
    .trim();
}

/** Montos sueltos que el motor deja sin formato (p. ej. "Premio de 6800") pasan a libras exactas. */
function poundsInText(text: string): string {
  return text.replace(/\bPremio de (\d{3,})\b/g, (_, n: string) => `Premio de ${fmtExact(Number(n))}`);
}

/** El motor abre la consecuencia de un dilema con el monto ("+£4.800 · …"): la tarjeta lo muestra aparte, una sola vez. */
function withoutLeadingMoney(text: string): string {
  return text.replace(/^[+−-]?£[\d.,]+\s*(?:·\s*)?/, '').trim();
}

/**
 * Consecuencia de un dilema: «monto · etiqueta · …» (ver `optionConsequence`). El primer tramo va en la línea de
 * dinero y se saca entero (también "£2.400 + +£50/sem"), salvo un sueldo comprometido que esa línea no muestra:
 * extender un contrato no cambia la masa salarial ("£450/sem un año más").
 */
function dilemmaNote(text: string, wagesShown: boolean): string {
  const [lead = '', ...tags] = text.split(' · ');
  if (!lead.includes('£')) return text.trim();
  if (!wagesShown && lead.includes('/sem')) return text.trim();
  return tags.join(' · ').trim();
}

/** Quita las frases que repiten montos en libras (la tarjeta ya los muestra en la línea de dinero). */
export function withoutMoneySentences(text: string): string {
  return text
    .split(/(?<=\.)\s+/)
    .filter((x) => !x.includes('£'))
    .join(' ')
    .trim();
}

/** Impacto en caja de una opción de dilema, siempre con signo explícito (o £0 si es neutro). */
function cashImpact(n: number): string {
  return n === 0 ? fmtExact(0) : signed(n, fmtExact);
}

function signed(n: number, fmt: (x: number) => string): string {
  if (n === 0) return '';
  return `${n > 0 ? '+' : '−'}${fmt(Math.abs(n))}`;
}

/**
 * Tarjeta de decisión compartida: muestra cada opción con sus consecuencias exactas en dinero
 * (getDecisionConsequences) y la reacción humana como etiqueta, antes de confirmar.
 */
const CARD_TITLE: Partial<Record<Decision['kind'], string>> = {
  classicBonus: 'Premio de clásico',
  cupLineup: 'Alineación',
  poaching: 'Robo de DT',
  managerPick: 'Nuevo DT',
  sponsorPoach: 'Sponsor de camiseta',
};

/** Tipos de decisión que se resuelven con tarjeta propia en la Bandeja. */
export const CARD_KINDS: ReadonlySet<Decision['kind']> = new Set(['sponsor', 'dilemma', 'classicBonus', 'poaching', 'managerPick', 'cupLineup']);

/** Lo que muestra cada opción de una decisión: dinero exacto una sola vez (con signo) y señales cualitativas. */
export interface OptionView {
  id: string;
  label: string;
  /** Línea de dinero exacta (caja con signo, sueldos, monto anual); vacía si la opción no mueve plata. */
  money: string;
  /** Consecuencia en palabras, sin montos repetidos ni deltas numéricos de reacciones. */
  note: string;
  /** Reacción humana cualitativa (vacía si repite la nota). */
  reaction: string;
  /** Impacto estimado en rendimiento, moral y club (solo dilemas; vacío si no cambia nada visible). */
  impact: string;
  /** Una línea de «por qué» de la opción (solo dilemas con el dato). */
  why: string;
}

/**
 * Contrato de cada opción de «el sponsor que sigue al éxito»: 'A' cambiar al que ofrece (`offer`), 'B' renovar con el
 * actual que iguala (`counter`) y 'C' seguir igual (sin contrato nuevo). Respaldo: el orden de las opciones.
 */
export function poachContract(d: Extract<Decision, { kind: 'sponsorPoach' }>, optionId: string, index: number): Contract | undefined {
  if (optionId === 'A') return d.offer;
  if (optionId === 'B') return d.counter ?? undefined;
  if (optionId === 'C') return undefined;
  return index === 0 ? d.offer : index === 1 ? (d.counter ?? undefined) : undefined;
}

export function optionViews(game: Game, d: Decision): OptionView[] {
  const cons = getDecisionConsequences(game, d.id);
  const isDilemma = d.kind === 'dilemma';
  // Dilemas y candidatos a DT abren la consecuencia con el monto («£50.000 · Del mercado · …»): va aparte, una vez.
  const leadMoney = isDilemma || d.kind === 'managerPick';
  return d.options.map((o, i) => {
    const c = cons?.options.find((x) => x.id === o.id);
    const wagesShown = !!c && c.weeklyWages !== 0;
    const lead = isDilemma ? dilemmaNote(o.consequence, wagesShown) : leadMoney ? withoutLeadingMoney(o.consequence) : o.consequence;
    const note = poundsInText(qualitative(lead));
    const money = isDilemma
      ? [cashImpact(c?.cash ?? 0), c && c.weeklyWages !== 0 ? `Sueldos ${signed(c.weeklyWages, fmtExactWeekly)}` : ''].filter(Boolean).join(' · ')
      : [
          c && c.cash !== 0 ? `Caja ${signed(c.cash, fmtExact)}` : '',
          c && c.weeklyWages !== 0 ? `Sueldos ${signed(c.weeklyWages, fmtExactWeekly)}` : '',
          c && c.annual !== 0 ? `${fmtExact(c.annual)} por año` : '',
        ]
          .filter(Boolean)
          .join(' · ');
    // Robo de DT: la consecuencia del motor ya dice cómo queda el DT; la reacción repetiría lo mismo (auditoría F6 · U7).
    const reaction = c?.reaction && d.kind !== 'poaching' ? poundsInText(qualitative(c.reaction)) : '';
    // El monto exacto ya va una vez en la línea de dinero: las frases del motor que lo repiten se omiten.
    // Sponsor y naming: la duración y la condición salen siempre del contrato ofrecido (también en partidas
    // guardadas con textos viejos), así ninguna oferta queda mostrando solo el monto anual.
    const terms =
      d.kind === 'sponsor' ? d.offers[Number(o.id)] : d.kind === 'naming' && o.id === 'accept' ? d.offer : d.kind === 'sponsorPoach' ? poachContract(d, o.id, i) : undefined;
    // En los dilemas el monto ya salió con el primer tramo; lo que queda con £ es el sueldo comprometido, que se ve.
    const text = terms ? contractTerms(terms) : money && !isDilemma ? withoutMoneySentences(note) : note;
    const impact = isDilemma ? getOptionImpact(game, d.id, o.id) : null;
    return {
      id: o.id,
      label: o.label,
      money,
      note: text,
      reaction: reaction && !text.includes(reaction) && !reaction.includes(text) ? reaction : '',
      impact: impactLine(impact),
      why: impact?.why ?? '',
    };
  });
}

/**
 * Resuelve una decisión del motor sobre la copia del estado y deja la noticia. Devuelve `true` si la decisión se
 * cerró y el flujo puede pasar a la siguiente; `false` si el pedido del DT quedó pendiente (no se pudo concretar o
 * rechazaron la contraoferta): la tarjeta sigue en pantalla y el motivo sale en el aviso.
 */
export function resolveWith(act: Act, say: Say, decisionId: number, optionId: string): boolean {
  const out = act((g) => {
    const r = resolveDecisionOutcome(g, decisionId, optionId);
    // Un pedido bloqueado no se anota en Noticias en cada intento: el aviso alcanza y el pedido sigue pendiente.
    if (r.status !== 'blocked') addNews(g, r.message);
    return r;
  });
  say(out?.message);
  return out === undefined || out.status === 'closed';
}

/** Rótulo de contexto del encabezado de la tarjeta: el de la categoría en los dilemas, el del tipo en el resto. */
export function cardLabel(d: Decision): string {
  return d.kind === 'dilemma' ? dilemmaCategoryOf(d) : (CARD_TITLE[d.kind] ?? 'Decisión');
}

export function DecisionCard({ game, d, act, say }: { game: Game; d: Decision; act: Act; say: Say }) {
  const left = Math.max(0, d.expires - game.week);
  const views = optionViews(game, d);
  const idolIds = new Set(d.kind === 'managerPick' ? d.candidates.filter((c) => c.kind === 'exIdolo').map((c) => c.id) : []);
  return (
    <Card title={cardLabel(d)} right={<Pill tone={weeksTone(left)}>{weeksText(left)}</Pill>}>
      <div className="font-display text-lg font-bold leading-tight">{d.title}</div>
      <p className="mb-2 mt-1 text-sm text-mute">{d.body}</p>
      <div className="space-y-2">
        {views.map((o) => (
          <OptionButton key={o.id} o={o} idol={idolIds.has(o.id)} dense={views.length > 2} onClick={() => void resolveWith(act, say, d.id, o.id)} />
        ))}
      </div>
    </Card>
  );
}

/** Contenido de una opción: rótulo, dinero exacto una sola vez y la señal cualitativa. Con `dense` (tres opciones) se compacta. */
function OptionContent({ o, idol, label, dense }: { o: OptionView; idol?: boolean; label?: string; dense?: boolean }) {
  const inline = o.money.length <= 16;
  return (
    <>
      <span className="flex min-w-0 items-baseline justify-between gap-2">
        <span className="line-clamp-2 min-w-0 text-[15px] font-semibold leading-tight text-ink">
          {label ?? o.label}
          {idol && <span className="ml-2 rounded bg-warn/15 px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase text-warn">Ídolo del club</span>}
        </span>
        {o.money && inline && <span className="shrink-0 font-display text-base font-bold leading-tight tabular-nums text-ink">{o.money}</span>}
      </span>
      {o.money && !inline && (
        <span className="block font-display text-[15px] font-bold leading-tight tabular-nums text-ink">
          {/* Cada tramo («Caja −£X», «Sueldos +£Y/sem») queda entero: el corte de línea solo cae en el separador. */}
          {o.money.split(' · ').map((part, i) => (
            <span key={i}>
              {i > 0 && ' · '}
              <span className="whitespace-nowrap">{part}</span>
            </span>
          ))}
        </span>
      )}
      {o.note && !(dense && o.why) && <span className={`mt-0.5 block text-xs leading-snug text-mute ${dense ? 'line-clamp-1' : 'line-clamp-2'}`}>{o.note}</span>}
      {o.reaction && <span className={`mt-0.5 block text-xs leading-snug text-info ${dense ? 'line-clamp-1' : 'line-clamp-2'}`}>{o.reaction}</span>}
      {o.impact && <span data-impact className="mt-0.5 block text-xs font-semibold leading-snug tabular-nums text-ink">{o.impact}</span>}
      {o.why && <span data-why className="mt-0.5 block line-clamp-2 text-xs leading-snug text-dim">{o.why}</span>}
    </>
  );
}

/** Botón grande (≥48 px) de una opción que se resuelve al tocarla (tarjeta de la bandeja). */
export function OptionButton({ o, idol, onClick, tone, label, dense }: { o: OptionView; idol?: boolean; onClick: () => void; tone?: string; label?: string; dense?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={`surface block min-h-[48px] w-full min-w-0 rounded-xl px-3.5 py-1.5 text-left active:bg-raised ${tone ?? ''}`}>
      <OptionContent o={o} idol={idol} label={label} dense={dense} />
    </button>
  );
}

/**
 * Fila seleccionable de una opción (flujo de Pendientes): tocarla solo la marca (anillo lima); la decisión se confirma
 * con el botón fijo de abajo. Nunca llega preseleccionada.
 */
export function OptionRow({
  o,
  selected,
  onSelect,
  idol,
  label,
  dense,
  tone,
}: {
  o: OptionView;
  selected: boolean;
  onSelect: () => void;
  idol?: boolean;
  label?: string;
  dense?: boolean;
  tone?: string;
}) {
  return <SelectRow selected={selected} onSelect={onSelect} tone={tone} dense={dense}><OptionContent o={o} idol={idol} label={label} dense={dense} /></SelectRow>;
}

/** Desde cuántas opciones la elección pasa al modo compacto (lista de filas de un renglón + detalle de la elegida). */
export const COMPACT_FROM = 4;

/** Elecciones que llegan a 4–5 opciones según el caso: van siempre en lista, así no cambian de forma ni desbordan a 320×700. */
export const ALWAYS_COMPACT: ReadonlySet<string> = new Set(['bid', 'exitSuggestion', 'sponsorPoach']);

/**
 * Dinero de una fila compacta: el primer tramo («Caja +£180.000» → «+£180.000», «£295.500 por año» → «£295.500/año»);
 * los demás tramos («Sueldos −£1.802/sem») van al detalle, así cada monto sigue apareciendo una sola vez.
 */
export function compactMoney(money: string): { row: string; rest: string } {
  const [first = '', ...rest] = money.split(' · ');
  return { row: first.replace(/^Caja /, '').replace(/ por año$/, '/año'), rest: rest.join(' · ') };
}

/** Fila compacta (≥44 px): rótulo (hasta 2 renglones) y dinero exacto a la derecha; el detalle va en `OptionDetails`. */
function CompactContent({ o, idol, label }: { o: OptionView; idol?: boolean; label?: string }) {
  const money = compactMoney(o.money).row;
  const inline = money.length <= 18;
  return (
    <>
      <span className="flex min-w-0 items-center justify-between gap-2">
        <span className="line-clamp-2 min-w-0 text-sm font-semibold leading-tight text-ink">
          {label ?? o.label}
          {idol && <span className="ml-1.5 rounded bg-warn/15 px-1 py-0.5 align-middle text-[10px] font-bold uppercase text-warn">Ídolo</span>}
        </span>
        {money && inline && <span className="shrink-0 text-right font-display text-[15px] font-bold leading-tight tabular-nums text-ink">{money}</span>}
      </span>
      {money && !inline && <span className="block whitespace-nowrap font-display text-sm font-bold leading-tight tabular-nums text-ink">{money}</span>}
    </>
  );
}

/** Detalle de una opción en el modo compacto: lo que las filas densas dejan afuera, en el mismo orden que `OptionContent`. */
export function DetailLines({ o }: { o: OptionView }) {
  const lines = [
    compactMoney(o.money).rest ? { k: 'money', cls: 'font-semibold tabular-nums text-ink', t: compactMoney(o.money).rest } : null,
    o.note && !o.why ? { k: 'note', cls: 'text-mute', t: o.note } : null,
    o.reaction ? { k: 'reaction', cls: 'text-info', t: o.reaction } : null,
    o.impact ? { k: 'impact', cls: 'font-semibold tabular-nums text-ink', t: o.impact } : null,
    o.why ? { k: 'why', cls: 'text-dim', t: o.why } : null,
  ].filter((x): x is { k: string; cls: string; t: string } => x !== null);
  if (lines.length === 0) return <span className="block text-xs leading-snug text-dim">Sin más consecuencias.</span>;
  return (
    <>
      {lines.map((l) => (
        <p key={l.k} {...(l.k === 'impact' ? { 'data-impact': true } : l.k === 'why' ? { 'data-why': true } : {})} className={`text-xs leading-[1.3] ${l.k === 'impact' ? '' : 'line-clamp-4'} ${l.cls}`}>
          {l.t}
        </p>
      ))}
    </>
  );
}

/** Una opción del modo compacto: la fila (`row`, rótulo y lo que va a su derecha) y el `detail` de la elegida. */
export interface CompactItem {
  id: string;
  row: ReactNode;
  detail: ReactNode;
  tone?: string;
  disabled?: boolean;
}

/**
 * Elección con 4 o 5 opciones: filas de un renglón (rótulo + dinero o etiqueta) y, debajo, el detalle de la elegida.
 * Todos los detalles se apilan en la misma celda y los no elegidos quedan invisibles: el alto del panel es el del
 * detalle más largo y nada se mueve al elegir. Sin elección el panel invita a tocar una fila; confirmar es solo el
 * botón fijo.
 */
export function CompactList({ items, selected, onSelect }: { items: CompactItem[]; selected: string | null; onSelect: (id: string) => void }) {
  return (
    <div className="-mt-1 min-w-0">
      <div role="radiogroup" className="stagger space-y-[3px]">
        {items.map((it) => (
          <div key={it.id}>
            <SelectRow selected={selected === it.id} onSelect={() => onSelect(it.id)} tone={it.tone} disabled={it.disabled} compact>
              {it.row}
            </SelectRow>
          </div>
        ))}
      </div>
      <div data-option-detail className={`mt-1 grid min-w-0 rounded-xl bg-bg/50 px-3 py-1 ring-1 ring-inset ${selected ? 'ring-accent/40' : 'ring-line/60'}`} aria-live="polite">
        <p className={`col-start-1 row-start-1 text-xs leading-snug text-dim ${selected ? 'invisible' : ''}`}>Tocá una opción para ver su detalle.</p>
        {items.map((it) => (
          <div key={it.id} className={`col-start-1 row-start-1 min-w-0 ${selected === it.id ? '' : 'invisible'}`} aria-hidden={selected !== it.id}>
            {it.detail}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Opciones genéricas de una decisión (`optionViews`) en el modo compacto. */
export function CompactOptions({
  views,
  selected,
  onSelect,
  idolIds,
  tone,
  labelOf,
  noMoney,
}: {
  views: OptionView[];
  selected: string | null;
  onSelect: (id: string) => void;
  idolIds?: ReadonlySet<string>;
  tone?: Record<string, string>;
  labelOf?: (id: string, label: string) => string;
  noMoney?: (id: string) => boolean;
}) {
  const items = views.map((v): CompactItem => {
    const o = noMoney?.(v.id) ? { ...v, money: '' } : v;
    return { id: o.id, tone: tone?.[o.id], row: <CompactContent o={o} idol={idolIds?.has(o.id)} label={labelOf?.(o.id, o.label)} />, detail: <DetailLines o={o} /> };
  });
  return <CompactList items={items} selected={selected} onSelect={onSelect} />;
}

/** Caja seleccionable común (radio): anillo lima y fondo tenue al elegirla. */
export function SelectRow({
  selected,
  onSelect,
  children,
  tone,
  disabled,
  dense,
  compact,
  className = '',
}: {
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
  tone?: string;
  disabled?: boolean;
  dense?: boolean;
  /** Fila de 44 px del modo compacto (4–5 opciones). */
  compact?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={`surface ${compact ? 'flex min-h-[44px] flex-col justify-center px-3 py-0.5' : `block min-h-[48px] px-3.5 ${dense ? 'py-1' : 'py-1.5'}`} w-full min-w-0 rounded-xl text-left transition-[background-color,box-shadow] duration-150 disabled:opacity-55 ${
        selected ? 'bg-accent/10 ring-2 ring-inset ring-accent' : `active:bg-raised ${tone ?? ''}`
      } ${className}`}
    >
      {children}
    </button>
  );
}
