import { CALENDAR, MANAGER, confirmDirective, setDirective, type Club, type Directive, type Game } from '../../engine';
import { Btn, Card, Pill, type Act, type Say } from '../kit';
import { confidenceQual, toneText } from '../squad/helpers';

const DIRECTIVES: readonly Directive[] = ['Formar y Vender', 'Equilibrado', 'Ganar Ya'];

const DIRECTIVE_TEXT: Record<Directive, string> = {
  'Formar y Vender': 'El DT busca juveniles con potencial para desarrollar y vender. En divisiones con traspasos no pide agentes libres.',
  Equilibrado: 'El DT equilibra mejora inmediata, potencial y precio.',
  'Ganar Ya': 'El DT busca la mayor mejora inmediata, con jugadores hechos.',
};

/**
 * Selector segmentado de la Directiva de Mercado (setDirective). En la pretemporada elegirla también la confirma
 * (confirmDirective). «Ganar Ya» queda bloqueada si la confianza del DT no alcanza.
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
    <Card title="Directiva de mercado" right={pending ? <Pill tone="warn">Sin confirmar</Pill> : <Pill tone="good">Vigente</Pill>}>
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
              onClick={() => !on && choose(d)}
              className={`min-h-[44px] rounded-md px-1 text-xs font-semibold leading-tight disabled:opacity-50 ${on ? 'bg-[#F5F5F7] text-[#121212]' : 'text-[#A1A1AA]'}`}
            >
              {dis && (
                <span aria-hidden="true" className="mr-0.5">
                  🔒
                </span>
              )}
              {d}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-sm text-[#F5F5F7]">{DIRECTIVE_TEXT[club.directive]}</p>
      <p className="mt-1 text-xs text-[#A1A1AA]">
        Confianza del DT: <b className={toneText[conf.tone ?? 'none']}>{conf.label}</b>
        {locked ? ' · «Ganar Ya» bloqueada hasta que confíe más en el proyecto.' : ''} El DT arma sus pedidos al abrir cada ventana (semanas{' '}
        {CALENDAR.windows.map((w) => w[0]).join(' y ')}).
      </p>
      {pending && (
        <div className="mt-2">
          <Btn full tone="primary" onClick={() => say(act((g) => confirmDirective(g).message))}>
            Confirmar directiva: {club.directive}
          </Btn>
        </div>
      )}
    </Card>
  );
}
