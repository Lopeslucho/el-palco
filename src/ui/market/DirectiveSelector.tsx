import { CALENDAR, MANAGER, confirmDirective, setDirective, type Club, type Directive, type Game } from '../../engine';
import { Pill, type Act, type Say } from '../kit';
import { confidenceQual, toneText } from '../squad/helpers';

const DIRECTIVES: readonly Directive[] = ['Formar y Vender', 'Equilibrado', 'Ganar Ya'];

const DIRECTIVE_TEXT: Record<Directive, string> = {
  'Formar y Vender': 'El DT busca juveniles para desarrollar y vender. Con traspasos pagos, no pide libres.',
  Equilibrado: 'El DT equilibra mejora inmediata, potencial y precio.',
  'Ganar Ya': 'El DT busca la mayor mejora inmediata, con jugadores hechos.',
};

/**
 * Selector segmentado compacto de la Directiva de Mercado (setDirective). En la pretemporada elegirla también la
 * confirma (confirmDirective). «Ganar Ya» queda bloqueada si la confianza del DT no alcanza.
 */
export function DirectiveSelector({ game, club, act, say }: { game: Game; club: Club; act: Act; say: Say }) {
  const locked = club.manager.confidence < MANAGER.ganarYaMin;
  const preseason = !game.closing && game.week <= CALENDAR.windows[0][1];
  const pending = preseason && !game.preseason.directiveDone;
  const conf = confidenceQual(club.manager.confidence);
  const choose = (d: Directive) =>
    say(
      act((g) => {
        const r = setDirective(g, d);
        if (r.ok && g.week <= CALENDAR.windows[0][1] && !g.preseason.directiveDone) confirmDirective(g);
        return r.message;
      }),
    );
  const idx = Math.max(0, DIRECTIVES.indexOf(club.directive));
  return (
    <section className="surface min-w-0 animate-enter-up rounded-2xl p-3 [animation-delay:60ms]" aria-label="Directiva de mercado">
      <div className="mb-2 flex min-w-0 items-center justify-between gap-2">
        <h2 className="label truncate">Directiva de mercado</h2>
        {pending ? (
          <Pill tone="warn">Sin confirmar</Pill>
        ) : (
          <span className="shrink-0 text-[11px] text-mute">
            Confianza del DT <b className={toneText[conf.tone ?? 'none']}>{conf.label.toLowerCase()}</b>
          </span>
        )}
      </div>
      <div className="relative grid grid-cols-3 gap-1 rounded-xl bg-bg/70 p-1 ring-1 ring-inset ring-line/70" role="radiogroup" aria-label="Directiva de mercado">
        {/* Indicador que se desliza a la opción activa. */}
        <span
          aria-hidden
          className="absolute inset-y-1 left-1 rounded-lg bg-accent/15 ring-1 ring-inset ring-accent/55 transition-transform duration-300 ease-out-soft"
          style={{ width: 'calc((100% - 1rem) / 3)', transform: `translateX(calc(${idx} * (100% + 0.25rem)))` }}
        />
        {DIRECTIVES.map((d) => {
          const on = club.directive === d;
          const dis = d === 'Ganar Ya' && locked && !on;
          return (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={dis ? `${d} (bloqueada: falta confianza del DT)` : d}
              disabled={dis}
              onClick={() => (pending && on ? say(act((g) => confirmDirective(g).message)) : !on && choose(d))}
              className={`relative min-h-[44px] rounded-lg px-1 text-xs font-bold leading-tight disabled:opacity-45 ${on ? 'text-accent' : 'text-mute active:text-ink'}`}
            >
              <span className="inline-flex items-center justify-center gap-1">
                {dis && <LockIcon />}
                {d}
              </span>
            </button>
          );
        })}
      </div>
      <p key={club.directive} className="mt-2 line-clamp-2 animate-enter text-xs leading-snug text-mute">
        {DIRECTIVE_TEXT[club.directive]}
      </p>
    </section>
  );
}

function LockIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}
