import { MANAGER, courseCost, fmtMoney, sendManagerToCourse, userClub, type Game } from '../../engine';
import { Btn, Sheet, type Act, type Say } from '../kit';
import { fmtExact } from '../match/money';
import { CashAfter, KV } from './parts';

/** Curso de capacitación del DT (uno por temporada): costo exacto y efecto antes de pagar. */
export function CourseSheet({ open, onClose, game, act, say }: { open: boolean; onClose: () => void; game: Game; act: Act; say: Say }) {
  const club = userClub(game);
  const m = club.manager;
  const cost = courseCost(club);
  const [a, b] = MANAGER.courseGain;
  const done = m.lastCourseSeason === game.season;
  const capped = m.C >= m.pot && m.M >= m.pot && m.S >= m.pot;
  return (
    <Sheet open={open} onClose={onClose} title="Curso de capacitación">
      <div className="mb-3">
        <KV label="Costo (se paga ahora)" value={fmtExact(-cost)} tone="bad" strong />
        <CashAfter club={club} cost={cost} />
        <KV label="Efecto" value={`+${a} a +${b} en C, M y S`} tone="good" strong />
        <KV label="Tope" value="su potencial" />
        <KV label="Límite" value="1 por temporada" />
      </div>
      {done && <p className="mb-3 text-sm text-[#F59E0B]">{m.name} ya hizo el curso esta temporada.</p>}
      {!done && capped && <p className="mb-3 text-sm text-[#F59E0B]">{m.name} ya está en su techo: el curso no le suma nada.</p>}
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="ghost" onClick={onClose}>
          Cancelar
        </Btn>
        <Btn
          tone="primary"
          disabled={done}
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
