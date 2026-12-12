import { useState } from 'react';
import { PLAYERS, advanceClosing, dismissYouth, promoteYouth, userClub, type ClosingState, type Game } from '../../engine';
import { Empty, Pill, type Act, type Say } from '../kit';
import { Footer, SquadCount, StepBody, StepList, fmtExactWeekly } from './parts';

type Choice = 'promote' | 'dismiss';

function Toggle({ active, tone, disabled, onClick, children, label }: { active: boolean; tone: 'good' | 'neutral'; disabled?: boolean; onClick: () => void; children: string; label: string }) {
  const on = tone === 'good' ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]' : 'border-[#A1A1AA] bg-[#2C2C2E] text-[#F5F5F7]';
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[44px] min-w-[56px] rounded-lg border px-2 text-xs font-semibold disabled:opacity-40 ${active ? on : 'border-[#2C2C2E] bg-transparent text-[#A1A1AA]'}`}
    >
      {active ? `✓ ${children}` : children}
    </button>
  );
}

/** Paso 3: camada juvenil. Se elige Promover o Descartar para cada uno y se confirma todo junto (tope de 25). */
export function YouthStep({ game, cl, act, say }: { game: Game; cl: ClosingState; act: Act; say: Say }) {
  const u = userClub(game);
  const [choice, setChoice] = useState<Record<number, Choice>>({});
  const promoted = cl.youth.filter((p) => choice[p.id] === 'promote').length;
  const dismissed = cl.youth.filter((p) => choice[p.id] === 'dismiss').length;
  const pending = cl.youth.length - promoted - dismissed;
  const total = u.squad.length + promoted;
  const full = total >= PLAYERS.maxSquad;
  const pick = (id: number, c: Choice) => setChoice((prev) => ({ ...prev, [id]: c }));

  const confirm = () =>
    act((g) => {
      const youth = [...(g.closing?.youth ?? [])];
      for (const p of youth) {
        if (choice[p.id] === 'promote') promoteYouth(g, p.id);
        else dismissYouth(g, p.id);
      }
      return advanceClosing(g);
    });

  return (
    <>
      <StepBody>
        <section className="shrink-0 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] px-3 py-2">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <h2 className="truncate font-display text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">Camada juvenil ({cl.youth.length})</h2>
            <SquadCount n={total} />
          </div>
          <p className="mt-0.5 line-clamp-2 text-xs text-[#F5F5F7]">
            {cl.youth.length === 0
              ? 'Esta temporada no hay juveniles para decidir.'
              : full
                ? `Plantel completo (${PLAYERS.maxSquad}) con los que elegiste: el resto vuelve a las inferiores.`
                : 'Subir suma su sueldo a la masa salarial; descartar no cuesta nada.'}
          </p>
        </section>
        {cl.youth.length === 0 ? (
          <Empty>Seguí al resumen de la temporada.</Empty>
        ) : (
          <StepList label="Juveniles">
            {cl.youth.map((p) => {
              const c = choice[p.id];
              const blocked = full && c !== 'promote';
              return (
                <li key={p.id} className={`flex min-w-0 items-center gap-2 rounded-xl border bg-[#1C1C1E] px-2.5 py-1.5 ${c === 'promote' ? 'border-[#10B981]/60' : 'border-[#2C2C2E]'}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <Pill tone="info">{p.pos}</Pill>
                      <span className="truncate text-sm font-semibold">{p.name}</span>
                    </div>
                    <div className="truncate text-[11px] tabular-nums text-[#A1A1AA]">
                      OVR <span className="font-semibold text-[#F5F5F7]">{p.ovr}</span> · pot. <span className="font-semibold text-[#10B981]">{p.pot}</span> · {fmtExactWeekly(p.wage)} · {p.age} años
                    </div>
                  </div>
                  <Toggle active={c === 'promote'} tone="good" disabled={blocked} onClick={() => pick(p.id, 'promote')} label={`Subir a ${p.name} al plantel`}>
                    Subir
                  </Toggle>
                  <Toggle active={c === 'dismiss'} tone="neutral" onClick={() => pick(p.id, 'dismiss')} label={`Descartar a ${p.name}`}>
                    No
                  </Toggle>
                </li>
              );
            })}
          </StepList>
        )}
      </StepBody>
      <Footer
        label={pending > 0 ? `Faltan ${pending} por decidir` : 'Confirmar y seguir'}
        sub={cl.youth.length > 0 ? `Suben ${promoted} · vuelven a inferiores ${dismissed} · plantel ${total}/${PLAYERS.maxSquad}` : 'Resumen de la temporada'}
        disabled={pending > 0}
        say={say}
        onClick={confirm}
      />
    </>
  );
}
