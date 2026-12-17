import { MANAGER, MANAGER_MARKET, courseBlocker, courseCost, fmtMoney, getCourseImpact, sendManagerToCourse, userClub, type Game } from '../../engine';
import { Btn, Sheet, type Act, type Say } from '../kit';
import { fmtExact } from '../match/money';
import { fmtPoints } from '../decisions/impact';
import { CashAfter, KV } from './parts';

/** Capacitación del DT (diferida, una por temporada): costo exacto, duración y efecto antes de pagar. */
export function CourseSheet({ open, onClose, game, act, say }: { open: boolean; onClose: () => void; game: Game; act: Act; say: Say }) {
  const club = userClub(game);
  const m = club.manager;
  const cost = courseCost(club);
  const [a, b] = MANAGER.courseGain;
  const [w1, w2] = MANAGER_MARKET.course.weeks;
  const blocked = courseBlocker(game);
  const perf = getCourseImpact(game).performance;
  const capped = m.C >= m.pot && m.M >= m.pot && m.S >= m.pot;
  return (
    <Sheet open={open} onClose={onClose} title="Capacitación del DT">
      <div className="mb-3">
        <KV label="Costo (se paga ahora)" value={fmtExact(-cost)} tone="bad" strong />
        <CashAfter club={club} cost={cost} />
        <KV label="Duración" value={`${w1} a ${w2} semanas`} />
        <KV label="Efecto al terminar" value={`+${a} a +${b} en C, M y S`} tone="good" strong />
        <KV label="Rendimiento estimado" value={`≈ ${fmtPoints(perf.points)} (permanente)`} tone={perf.points > 0 ? 'good' : undefined} />
        <KV label="Tope" value="su potencial" />
        <KV label="Límite" value="1 a la vez · 1 por temporada" />
      </div>
      <p className="mb-3 text-xs text-warn">Si el DT se va antes de terminarla (despido, renuncia o robo), se pierde lo pagado y no mejora.</p>
      {m.course && <p className="mb-3 text-sm text-info">Capacitación en curso · {m.course.weeksLeft} sem.</p>}
      {blocked && !m.course && <p className="mb-3 text-sm text-warn">{blocked}</p>}
      {!blocked && capped && <p className="mb-3 text-sm text-warn">{m.name} ya está en su techo: la capacitación no le suma nada.</p>}
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="ghost" onClick={onClose}>
          Cancelar
        </Btn>
        <Btn
          tone="primary"
          disabled={blocked !== null}
          onClick={() => {
            say(act((g) => sendManagerToCourse(g).message));
            onClose();
          }}
        >
          Pagar <span className="whitespace-nowrap">{fmtMoney(cost)}</span>
        </Btn>
      </div>
    </Sheet>
  );
}
