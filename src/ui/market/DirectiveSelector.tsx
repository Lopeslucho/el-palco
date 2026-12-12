import { CALENDAR, MANAGER, confirmDirective, setDirective, type Club, type Directive, type Game } from '../../engine';
import { Pill, type Act, type Say } from '../kit';
import { confidenceQual, toneText } from '../squad/helpers';

const DIRECTIVES: readonly Directive[] = ['Formar y Vender', 'Equilibrado', 'Ganar Ya'];

const DIRECTIVE_TEXT: Record<Directive, string> = {
  'Formar y Vender': 'El DT busca juveniles con potencial para desarrollar y vender. En divisiones con traspasos no pide agentes libres.',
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
  return (
    <section className="min-w-0 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] p-2" aria-label="Directiva de mercado">
      <div className="mb-1.5 flex min-w-0 items-center justify-between gap-2 px-1">
        <h2 className="truncate text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Directiva de mercado</h2>
        {pending ? (
          <Pill tone="warn">Sin confirmar</Pill>
        ) : (
          <span className="shrink-0 text-[11px] text-[#A1A1AA]">
            Confianza <b className={toneText[conf.tone ?? 'none']}>{conf.label.toLowerCase()}</b>
          </span>
        )}
      </div>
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
              aria-label={dis ? `${d} (bloqueada: falta confianza del DT)` : d}
              disabled={dis}
              onClick={() => (pending && on ? say(act((g) => confirmDirective(g).message)) : !on && choose(d))}
              className={`min-h-[44px] rounded-md px-1 text-xs font-semibold leading-tight disabled:opacity-50 ${on ? 'bg-[#F5F5F7] text-[#121212]' : 'text-[#A1A1AA]'}`}
            >
              {dis ? `${d} (bloq.)` : d}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 line-clamp-2 px-1 text-xs text-[#A1A1AA]">{DIRECTIVE_TEXT[club.directive]}</p>
    </section>
  );
}
