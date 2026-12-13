import { useState } from 'react';
import { PLAYERS, advanceClosing, dismissYouth, promoteYouth, userClub, type ClosingState, type Game } from '../../engine';
import { Empty, Pill, type Act, type Say } from '../kit';
import { Footer, SquadCount, StepBody, StepCard, StepList, fmtExactWeekly } from './parts';

type Choice = 'promote' | 'dismiss';

function Toggle({
  active,
  tone,
  disabled,
  onClick,
  children,
  label,
}: {
  active: boolean;
  tone: 'good' | 'neutral';
  disabled?: boolean;
  onClick: () => void;
  children: string;
  label: string;
}) {
  const on = tone === 'good' ? 'border-accent bg-accent/15 text-accent' : 'border-mute/60 bg-raised text-ink';
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[44px] min-w-[56px] rounded-xl border px-2 text-xs font-bold disabled:opacity-40 ${active ? on : 'border-line bg-transparent text-mute active:bg-raised'}`}
    >
      {active ? (
        <span key="on" className="inline-block animate-pop">
          ✓ {children}
        </span>
      ) : (
        children
      )}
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
        <StepCard title={`Camada juvenil (${cl.youth.length})`} right={<SquadCount n={total} />}>
          <p className="mt-0.5 line-clamp-2 text-xs text-ink">
            {cl.youth.length === 0
              ? 'Esta temporada no hay juveniles para decidir.'
              : full
                ? `Plantel completo (${PLAYERS.maxSquad}) con los que elegiste: el resto vuelve a las inferiores.`
                : 'Subir suma su sueldo a la masa salarial; descartar no cuesta nada.'}
          </p>
        </StepCard>
        {cl.youth.length === 0 ? (
          <Empty>Seguí al resumen de la temporada.</Empty>
        ) : (
          <StepList label="Juveniles">
            {cl.youth.map((p) => {
              const c = choice[p.id];
              const blocked = full && c !== 'promote';
              return (
                <li
                  key={p.id}
                  className={`surface flex min-w-0 items-center gap-2 rounded-2xl py-1.5 pl-3 pr-2 transition-[box-shadow,border-color] duration-200 ${c === 'promote' ? 'border-accent/60' : ''} ${c === 'dismiss' ? 'opacity-70' : ''}`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <Pill tone="info">{p.pos}</Pill>
                      <span className="truncate text-sm font-semibold">{p.name}</span>
                    </div>
                    <div className="truncate text-[11px] tabular-nums text-mute">
                      OVR <span className="font-semibold text-ink">{p.ovr}</span> · pot. <span className="font-semibold text-info">{p.pot}</span> · {p.age} años
                    </div>
                    <div className="truncate text-[11px] tabular-nums text-mute">{fmtExactWeekly(p.wage)}</div>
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
