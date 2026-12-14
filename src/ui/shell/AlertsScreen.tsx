/**
 * Subpantalla «Alertas»: las alertas vigentes de la más grave a la más leve (riesgo de quiebra, administración, FFP,
 * boicot, plantel incompleto, lesionados) y, al pie, la fila del historial de noticias. Sin scroll: cada alerta ocupa
 * un renglón de título y dos de detalle; las que no entran se resumen en «y N más».
 */
import type { Game } from '../../engine';
import { Btn, JumpRow, Screen } from '../kit';
import { alertsOf, type AlertTone } from './alerts';

const DOT: Record<AlertTone, string> = { bad: 'bg-bad', warn: 'bg-warn', info: 'bg-info' };
const MAX_SHOWN = 4;

export function AlertsScreen({ game, onClose, onRescue, onNews, unread }: { game: Game; onClose: () => void; onRescue: () => void; onNews: () => void; unread: number }) {
  const all = alertsOf(game);
  const shown = all.slice(0, MAX_SHOWN);
  return (
    <Screen title="Alertas" backLabel="Club" onBack={onClose}>
      <div className="flex min-h-full min-w-0 flex-col gap-3">
        {all.length === 0 ? (
          <section className="surface flex items-center gap-3 rounded-2xl px-3.5 py-4" aria-label="Todo en orden">
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-ok" />
            <div className="min-w-0">
              <div className="font-display text-xl font-bold leading-tight text-ink">Todo en orden</div>
              <p className="text-sm text-mute">Sin riesgo de quiebra, sanciones ni plantel incompleto.</p>
            </div>
          </section>
        ) : (
          <ul className="surface divide-y divide-line overflow-hidden rounded-2xl" aria-label="Alertas vigentes">
            {shown.map((a) => (
              <li key={a.key} className="px-3 py-2.5">
                <div className="flex gap-2.5">
                  <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[a.tone]}`} />
                  <div className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-ink">{a.title}</span>
                    <p className="line-clamp-3 break-words text-[13px] leading-snug text-mute tabular-nums">{a.detail}</p>
                  </div>
                </div>
                {a.rescue && (
                  <div className="mt-2 pl-[18px]">
                    <Btn tone="ghost" full onClick={onRescue}>
                      Ver medidas de rescate
                    </Btn>
                  </div>
                )}
              </li>
            ))}
            {all.length > shown.length && <li className="px-3 py-2 text-xs text-mute">y {all.length - shown.length} más.</li>}
          </ul>
        )}
        <div className="mt-auto">
          <JumpRow title="Historial de noticias" sub={unread > 0 ? `${unread} sin leer` : 'Resultados y avisos'} count={unread} onClick={onNews} />
        </div>
      </div>
    </Screen>
  );
}
