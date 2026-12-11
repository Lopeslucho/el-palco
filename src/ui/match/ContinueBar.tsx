import { advanceWeek, type Game, type WeekReport } from '../../engine';
import { Btn, type Act, type Say, type Tab } from '../kit';

/**
 * STUB (agente Partido): barra fija sobre la navegación. "Continuar" avanza una semana (modo manual)
 * y devuelve el informe para mostrar el partido en vivo; en pretemporada ofrece "Saltar a la fecha 1".
 */
export function ContinueBar({ game, act, onReport }: { game: Game; act: Act; say: Say; onReport: (r: WeekReport) => void; goTo: (t: Tab) => void }) {
  return (
    <div className="fixed bottom-[calc(52px+env(safe-area-inset-bottom))] left-1/2 z-20 w-full max-w-[480px] -translate-x-1/2 border-t border-[#2C2C2E] bg-[#121212]/95 px-3 py-2">
      <Btn
        tone="primary"
        full
        onClick={() => {
          const r = act((g) => advanceWeek(g));
          if (r) onReport(r);
        }}
      >
        Continuar · semana {game.week}
      </Btn>
    </div>
  );
}
