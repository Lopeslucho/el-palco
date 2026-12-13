import { useEffect, useMemo, useRef, useState } from 'react';
import type { MatchEvent } from '../../engine';
import { Crest } from '../Crest';
import { Pill, tint } from '../kit';
import { clockLabel, outcome, scoreAt, type LiveGame, type LiveSide, type Side } from './liveModel';
import { needsDarkText, pairColors } from './teamColors';

/** Tiempo real (ms) que el zócalo festeja un gol: cartel "¡GOL!" en el color del club que convirtió. */
const CELEBRATION_MS = 1300;

const isGoal = (e: MatchEvent): boolean => e.type === 'goal' || e.type === 'own_goal';

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Destello corto sobre el marcador (Web Animations API; nada si el usuario pidió menos movimiento). */
function flash(el: HTMLElement | null, color: string): void {
  if (!el || typeof el.animate !== 'function' || prefersReducedMotion()) return;
  el.animate(
    [
      { opacity: 0.55, backgroundColor: color },
      { opacity: 0, backgroundColor: color },
    ],
    { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  );
}

/** Quién hizo el gol, en el texto corto del cartel. */
export function scorerName(lg: LiveGame, e: MatchEvent): string {
  if (e.type === 'own_goal') return `e/c ${e.playerName}`;
  return e.playerId < 0 ? lg[e.side].name : e.playerName;
}

/** Placa de un club en el zócalo: color del club, escudo y código de 3 letras. */
function Plate({ team, side, color, compact }: { team: LiveSide; side: Side; color: string; compact: boolean }) {
  const stripe = color === team.primary ? team.secondary : team.primary;
  const home = side === 'home';
  return (
    <div
      className={`relative flex min-w-0 items-center gap-2 overflow-hidden ${compact ? 'h-10 px-2' : 'h-14 px-2.5'} ${home ? '' : 'flex-row-reverse'}`}
      style={{ backgroundImage: `linear-gradient(${home ? '90deg' : '270deg'}, ${tint(color, 0.95)}, ${tint(color, 0.5)})` }}
    >
      <span aria-hidden className={`absolute inset-y-0 w-1 ${home ? 'left-0' : 'right-0'}`} style={{ background: stripe }} />
      <span className="shrink-0">
        <Crest crest={team.crest} size={compact ? 24 : 32} />
      </span>
      <span
        className={`min-w-0 truncate font-display font-bold uppercase leading-none tracking-wide ${compact ? 'text-lg' : 'text-2xl'} ${needsDarkText(color) ? 'text-bg' : 'text-ink'}`}
      >
        {team.short}
      </span>
    </div>
  );
}

/** Cifra del marcador: rebota (pop) cada vez que cambia. */
function Digit({ value, compact }: { value: string; compact: boolean }) {
  return (
    <span className={`flex items-center justify-center ${compact ? 'w-9' : 'w-11'}`}>
      <span
        key={value}
        className={`inline-block animate-pop font-display font-bold leading-none tabular-nums text-ink ${compact ? 'text-3xl' : 'text-[40px]'}`}
      >
        {value}
      </span>
    </span>
  );
}

/**
 * Marcador tipo zócalo de TV: placas con los colores de ambos clubes y el resultado en el centro.
 * Cada gol dispara un destello y un cartel "¡GOL!" en el color del que convirtió (en tiempo real, no en minutos de juego).
 */
export function Scoreboard({ lg, minute, done, compact = false }: { lg: LiveGame; minute: number; done: boolean; compact?: boolean }) {
  const goals = useMemo(() => (lg.events ?? []).filter(isGoal).sort((x, y) => x.minute - y.minute), [lg]);
  const [homeColor, awayColor] = useMemo(() => pairColors(lg.home, lg.away), [lg]);
  const scored = done ? goals.length : goals.filter((e) => e.minute <= minute).length;
  const [h, a] = scoreAt(lg, minute, done);
  const [party, setParty] = useState<MatchEvent | null>(null);
  const seen = useRef(scored);
  const flashRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = seen.current;
    seen.current = scored;
    if (done) {
      setParty(null);
      return;
    }
    const goal = scored > before ? goals[scored - 1] : undefined;
    if (!goal) return;
    setParty(goal);
    flash(flashRef.current, goal.side === 'home' ? homeColor : awayColor);
    const t = window.setTimeout(() => setParty(null), CELEBRATION_MS);
    return () => window.clearTimeout(t);
  }, [scored, done, goals, homeColor, awayColor]);

  const res = done ? outcome(lg) : null;
  const unknown = !done && !lg.events;
  const partyColor = party ? (party.side === 'home' ? homeColor : awayColor) : '';
  const partyMine = party ? party.side === lg.userSide : false;

  return (
    <section className="surface relative min-w-0 overflow-hidden rounded-2xl" aria-label={`${lg.title}: ${lg.home.name} ${h}, ${lg.away.name} ${a}`}>
      <div ref={flashRef} aria-hidden className="pointer-events-none absolute inset-0 z-10 opacity-0" />
      <div className={`flex min-w-0 items-center justify-between gap-2 px-3 ${compact ? 'min-h-[26px] pt-1' : 'min-h-[30px] pt-1.5'}`}>
        <h2 className="label line-clamp-2 min-w-0 leading-tight">
          {lg.title}
          {lg.neutral ? ' · neutral' : ''}
        </h2>
        {res && (
          <span className="shrink-0 animate-pop">
            <Pill tone={res.tone === 'good' ? 'good' : res.tone === 'bad' ? 'bad' : 'neutral'}>{res.text}</Pill>
          </span>
        )}
      </div>
      <div className="mx-2 mt-1 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] overflow-hidden rounded-xl ring-1 ring-line">
        <Plate team={lg.home} side="home" color={homeColor} compact={compact} />
        <div className="flex items-stretch bg-bg" aria-live="polite">
          <Digit value={unknown ? '–' : String(h)} compact={compact} />
          <span aria-hidden className="my-2 w-px bg-line" />
          <Digit value={unknown ? '–' : String(a)} compact={compact} />
        </div>
        <Plate team={lg.away} side="away" color={awayColor} compact={compact} />
      </div>
      <div
        className={`relative mx-2 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-1 ${compact ? 'mb-1 mt-0.5 min-h-[22px]' : 'mb-1.5 mt-1 min-h-[28px]'}`}
      >
        <span
          className={`${compact ? 'line-clamp-1' : 'line-clamp-2'} break-words text-[11px] font-semibold leading-tight ${lg.home.isUser ? 'text-ink' : 'text-mute'}`}
        >
          {lg.home.name}
        </span>
        <span className="text-center font-display text-sm font-bold tabular-nums text-ink">
          {done && lg.pens ? `Pen. ${lg.pens.home}–${lg.pens.away}` : ''}
        </span>
        <span
          className={`${compact ? 'line-clamp-1' : 'line-clamp-2'} break-words text-right text-[11px] font-semibold leading-tight ${lg.away.isUser ? 'text-ink' : 'text-mute'}`}
        >
          {lg.away.name}
        </span>
        {party && (
          <div
            key={`${party.minute}-${party.side}-${party.playerId}`}
            role="status"
            className={`absolute inset-0 flex min-w-0 animate-pop items-center justify-center gap-2 rounded-lg px-2 ${needsDarkText(partyColor) ? 'text-bg' : 'text-ink'}`}
            style={{ background: partyColor }}
          >
            <span className="shrink-0 font-display text-lg font-extrabold uppercase italic leading-none tracking-wide">{partyMine ? '¡Gol!' : 'Gol'}</span>
            <span className="min-w-0 truncate text-xs font-bold">
              {scorerName(lg, party)} · {clockLabel(party.minute)}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
