import type { SolvencyForecast } from '../../engine';

/**
 * Tarjeta de riesgo de caja en Club (solo con aviso amarillo o rojo de `getSolvencyForecast`): una fila entera que
 * lleva a «Medidas de rescate». Ámbar con aviso amarillo, roja con aviso rojo o alerta de administración.
 */
export function RiskCard({ forecast, onClick }: { forecast: SolvencyForecast; onClick: () => void }) {
  const red = forecast.level === 'rojo';
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${red ? 'Riesgo de quiebra' : 'Caja en riesgo'}. Ver medidas de rescate`}
      className={`surface flex min-h-[56px] w-full min-w-0 shrink-0 animate-enter-up items-center gap-2.5 rounded-2xl px-3.5 py-2 text-left active:bg-raised ${red ? 'border-bad/60 bg-bad/10' : 'border-warn/50 bg-warn/10'}`}
    >
      <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${red ? 'bg-bad' : 'bg-warn'}`} />
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-sm font-bold leading-tight ${red ? 'text-bad' : 'text-warn'}`}>{red ? 'Riesgo de quiebra' : 'Caja en riesgo'}</span>
        <span className="line-clamp-1 block text-xs leading-snug text-mute">{forecast.summary || 'Al ritmo actual la caja se acerca al tope de deuda.'}</span>
      </span>
      <span className="shrink-0 text-xs font-semibold text-ink">
        Medidas <span aria-hidden>›</span>
      </span>
    </button>
  );
}
