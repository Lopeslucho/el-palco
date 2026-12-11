import { useState } from 'react';
import { PLAYERS, advanceClosing, dismissYouth, promoteYouth, userClub, type ClosingState, type Game } from '../../engine';
import { Card, Empty, Pill, type Act, type Say } from '../kit';
import { Footer, SquadCount, fmtExactWeekly } from './parts';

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
      className={`min-h-[44px] min-w-[44px] rounded-lg border px-3 text-sm font-semibold disabled:opacity-40 ${active ? on : 'border-[#2C2C2E] bg-transparent text-[#A1A1AA]'}`}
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
      <Card title={`Cantera (${cl.youth.length})`} right={<SquadCount n={total} />}>
        <p className="text-sm text-[#F5F5F7]">
          {cl.youth.length === 0
            ? 'Esta temporada no hay juveniles para decidir.'
            : full
              ? `Plantel completo (${PLAYERS.maxSquad}) con los que elegiste: el resto vuelve a las inferiores.`
              : 'Elegí Promover o Descartar para cada uno. Promover suma su sueldo a la masa salarial; descartar no cuesta nada.'}
        </p>
        <p className="mt-1 text-xs tabular-nums text-[#A1A1AA]">
          Plantel con los promovidos: {total}/{PLAYERS.maxSquad}
        </p>
      </Card>
      {cl.youth.length === 0 && <Empty>Seguí al resumen de la temporada.</Empty>}
      {cl.youth.map((p) => {
        const c = choice[p.id];
        const blocked = full && c !== 'promote';
        return (
          <section key={p.id} className={`mb-3 min-w-0 rounded-xl border bg-[#1C1C1E] p-3 ${c === 'promote' ? 'border-[#10B981]/60' : 'border-[#2C2C2E]'}`}>
            <div className="flex min-w-0 items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{p.name}</div>
                <div className="text-xs tabular-nums text-[#A1A1AA]">
                  {p.age} años · {p.personality} · {fmtExactWeekly(p.wage)}
                </div>
              </div>
              <Pill tone="info">{p.pos}</Pill>
            </div>
            <div className="my-2 grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-[#121212]/60 px-2 py-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">OVR</div>
                <div className="font-display text-lg font-bold tabular-nums">{p.ovr}</div>
              </div>
              <div className="rounded-lg bg-[#121212]/60 px-2 py-1.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Potencial</div>
                <div className="font-display text-lg font-bold tabular-nums text-[#10B981]">{p.pot}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Toggle active={c === 'promote'} tone="good" disabled={blocked} onClick={() => pick(p.id, 'promote')} label={`Promover a ${p.name}`}>
                Promover
              </Toggle>
              <Toggle active={c === 'dismiss'} tone="neutral" onClick={() => pick(p.id, 'dismiss')} label={`Descartar a ${p.name}`}>
                Descartar
              </Toggle>
            </div>
            {blocked && c === undefined && <p className="mt-1 text-[11px] text-[#F59E0B]">No hay lugar: el plantel llega a {PLAYERS.maxSquad} con los que ya elegiste.</p>}
          </section>
        );
      })}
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
