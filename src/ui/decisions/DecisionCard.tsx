import { addNews, getDecisionConsequences, resolveDecision, type Decision, type Game } from '../../engine';
import { Card, Pill, type Act, type Say } from '../kit';
import { fmtExact, fmtExactWeekly } from '../match/money';

/** Las reacciones humanas se muestran solo como señal cualitativa: sin deltas numéricos de confianza o moral. */
export function qualitative(reaction: string): string {
  return reaction
    .replace(/\s*\((?:confianza|moral|aprobación)[^)]*\d[^)]*\)/gi, '')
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
  dilemma: 'Dilema',
  classicBonus: 'Premio de clásico',
  poaching: 'Robo de DT',
  managerPick: 'Nuevo DT',
};

/** Tipos de decisión que se resuelven con tarjeta propia en la Bandeja. */
export const CARD_KINDS: ReadonlySet<Decision['kind']> = new Set(['sponsor', 'dilemma', 'classicBonus', 'poaching', 'managerPick']);

export function DecisionCard({ game, d, act, say }: { game: Game; d: Decision; act: Act; say: Say }) {
  const cons = getDecisionConsequences(game, d.id);
  const left = Math.max(0, d.expires - game.week);
  const idolIds = new Set(d.kind === 'managerPick' ? d.candidates.filter((c) => c.kind === 'exIdolo').map((c) => c.id) : []);
  return (
    <Card title={CARD_TITLE[d.kind] ?? 'Decisión'} right={<Pill tone={left === 0 ? 'bad' : left <= 2 ? 'warn' : 'neutral'}>{left === 0 ? 'vence esta semana' : `vence en ${left} sem.`}</Pill>}>
      <div className="font-display text-lg font-bold leading-tight">{d.title}</div>
      <p className="mb-2 mt-1 text-sm text-[#A1A1AA]">{d.body}</p>
      <div className="space-y-2">
        {d.options.map((o) => {
          const c = cons?.options.find((x) => x.id === o.id);
          const isDilemma = d.kind === 'dilemma';
          const tags = qualitative(isDilemma ? withoutLeadingMoney(o.consequence) : o.consequence);
          const summary = isDilemma ? [cashImpact(c?.cash ?? 0), tags].filter(Boolean).join(' · ') : tags;
          const reaction = c?.reaction ? poundsInText(qualitative(c.reaction)) : '';
          const money = [
            !isDilemma && c && c.cash !== 0 ? `Caja ${signed(c.cash, fmtExact)}` : '',
            c && c.weeklyWages !== 0 ? `Sueldos ${signed(c.weeklyWages, fmtExactWeekly)}` : '',
            c && c.annual !== 0 ? `${fmtExact(c.annual)} por año` : '',
          ].filter(Boolean);
          return (
            <button
              key={o.id}
              type="button"
              onClick={() =>
                say(
                  act((g) => {
                    const msg = resolveDecision(g, d.id, o.id);
                    addNews(g, msg);
                    return msg;
                  }),
                )
              }
              className="block min-h-[44px] w-full rounded-lg border border-[#2C2C2E] bg-[#121212] px-3 py-2 text-left"
            >
              <div className="text-sm font-semibold">
                {o.label}
                {idolIds.has(o.id) && <span className="ml-2 rounded bg-[#F59E0B]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#F59E0B]">Ídolo del club</span>}
              </div>
              <div className="text-xs tabular-nums text-[#A1A1AA]">{summary}</div>
              {money.length > 0 && <div className="mt-0.5 text-xs font-semibold tabular-nums text-[#F5F5F7]">{money.join(' · ')}</div>}
              {reaction && reaction !== tags && <div className="mt-0.5 text-xs tabular-nums text-[#38BDF8]">{reaction}</div>}
            </button>
          );
        })}
      </div>
    </Card>
  );
}
