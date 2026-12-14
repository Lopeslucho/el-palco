import { addNews, contractTerms, dilemmaCategoryOf, getDecisionConsequences, resolveDecisionOutcome, type Decision, type Game } from '../../engine';
import { Card, Pill, type Act, type Say } from '../kit';
import { fmtExact, fmtExactWeekly } from '../match/money';
import { weeksText, weeksTone } from './flow';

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

/** Quita las frases que repiten montos en libras (la tarjeta ya los muestra en la línea de dinero). */
function withoutMoneySentences(text: string): string {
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
  poaching: 'Robo de DT',
  managerPick: 'Nuevo DT',
};

/** Tipos de decisión que se resuelven con tarjeta propia en la Bandeja. */
export const CARD_KINDS: ReadonlySet<Decision['kind']> = new Set(['sponsor', 'dilemma', 'classicBonus', 'poaching', 'managerPick']);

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
}

export function optionViews(game: Game, d: Decision): OptionView[] {
  const cons = getDecisionConsequences(game, d.id);
  const isDilemma = d.kind === 'dilemma';
  // Dilemas y candidatos a DT abren la consecuencia con el monto («£50.000 · Del mercado · …»): va aparte, una vez.
  const leadMoney = isDilemma || d.kind === 'managerPick';
  return d.options.map((o) => {
    const c = cons?.options.find((x) => x.id === o.id);
    const note = poundsInText(qualitative(leadMoney ? withoutLeadingMoney(o.consequence) : o.consequence));
    const money = isDilemma
      ? [cashImpact(c?.cash ?? 0), c && c.weeklyWages !== 0 ? `Sueldos ${signed(c.weeklyWages, fmtExactWeekly)}` : ''].filter(Boolean).join(' · ')
      : [
          c && c.cash !== 0 ? `Caja ${signed(c.cash, fmtExact)}` : '',
          c && c.weeklyWages !== 0 ? `Sueldos ${signed(c.weeklyWages, fmtExactWeekly)}` : '',
          c && c.annual !== 0 ? `${fmtExact(c.annual)} por año` : '',
        ]
          .filter(Boolean)
          .join(' · ');
    const reaction = c?.reaction ? poundsInText(qualitative(c.reaction)) : '';
    // El monto exacto ya va una vez en la línea de dinero: las frases del motor que lo repiten se omiten.
    // Sponsor y naming: la duración y la condición salen siempre del contrato ofrecido (también en partidas
    // guardadas con textos viejos), así ninguna oferta queda mostrando solo el monto anual.
    const terms = d.kind === 'sponsor' ? d.offers[Number(o.id)] : d.kind === 'naming' && o.id === 'accept' ? d.offer : undefined;
    const text = terms ? contractTerms(terms) : money ? withoutMoneySentences(note) : note;
    return { id: o.id, label: o.label, money, note: text, reaction: reaction && !text.includes(reaction) && !reaction.includes(text) ? reaction : '' };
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

/**
 * Botón grande (≥48 px) de una opción: rótulo, dinero exacto una sola vez y la señal cualitativa en una línea.
 * Con `dense` (tres opciones) la señal cualitativa se corta en un renglón para que todo entre sin scroll.
 */
export function OptionButton({ o, idol, onClick, tone, label, dense }: { o: OptionView; idol?: boolean; onClick: () => void; tone?: string; label?: string; dense?: boolean }) {
  const inline = o.money.length <= 16;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`surface block min-h-[48px] w-full min-w-0 rounded-xl px-3.5 py-1.5 text-left active:bg-raised ${tone ?? ''}`}
    >
      <span className="flex min-w-0 items-baseline justify-between gap-2">
        <span className="line-clamp-2 min-w-0 text-[15px] font-semibold leading-tight text-ink">
          {label ?? o.label}
          {idol && <span className="ml-2 rounded bg-warn/15 px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase text-warn">Ídolo del club</span>}
        </span>
        {o.money && inline && <span className="shrink-0 font-display text-base font-bold leading-tight tabular-nums text-ink">{o.money}</span>}
      </span>
      {o.money && !inline && <span className="block font-display text-[15px] font-bold leading-tight tabular-nums text-ink">
          {/* Cada tramo («Caja −£X», «Sueldos +£Y/sem») queda entero: el corte de línea solo cae en el separador. */}
          {o.money.split(' · ').map((part, i) => (
            <span key={i}>
              {i > 0 && ' · '}
              <span className="whitespace-nowrap">{part}</span>
            </span>
          ))}
        </span>}
      {o.note && <span className="mt-0.5 line-clamp-2 block text-xs leading-snug text-mute">{o.note}</span>}
      {o.reaction && <span className={`mt-0.5 block text-xs leading-snug text-info ${dense ? 'line-clamp-1' : 'line-clamp-2'}`}>{o.reaction}</span>}
    </button>
  );
}
