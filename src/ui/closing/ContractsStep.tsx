import {
  MANAGER,
  PLAYERS,
  advanceClosing,
  getContractNegotiationPreview,
  getIdolExitWarning,
  organizeTribute,
  tributeIncome,
  releaseExpired,
  releaseManager,
  releaseRemainingExpired,
  renewExpired,
  renewManager,
  userClub,
  type ClosingState,
  type ContractOptionPreview,
  type Game,
  type Player,
  type RetiredIdol,
} from '../../engine';
import { fmtExact } from '../match/money';
import { IdolTag } from '../soulTags';
import { useState } from 'react';
import { Btn, Empty, JumpRow, Pill, Screen, type Act, type Say } from '../kit';
import { Footer, SquadCount, StepBody, StepList, fmtExactWeekly } from './parts';

const RESPONSE_TONE = { Acepta: 'good', 'Lo duda': 'warn', Rechaza: 'bad' } as const;
const RESPONSE_HINT = { Acepta: 'Acepta', 'Lo duda': 'Lo duda: puede irse', Rechaza: 'Rechaza: se va libre' } as const;
const MOOD_TONE = { Contento: 'good', Conforme: 'neutral', Dolido: 'bad' } as const;

function years(o: ContractOptionPreview): string {
  return o.yearsMin === o.yearsMax ? `${o.yearsMin} años` : `${o.yearsMin}–${o.yearsMax} años`;
}

function delta(n: number): string {
  if (n === 0) return 'igual que antes';
  return `${n > 0 ? '+' : '−'}${fmtExactWeekly(Math.abs(n))} vs. antes`;
}

/** Paso 2: contrato del DT y jugadores con el contrato vencido (renovar con vista previa o dejar libre). */
export function ContractsStep({ game, cl, act, say }: { game: Game; cl: ClosingState; act: Act; say: Say }) {
  const u = userClub(game);
  const full = u.squad.length >= PLAYERS.maxSquad;
  const freed = cl.expired.reduce((s, p) => s + p.wage, 0);
  const n = cl.expired.length;

  const footer = cl.managerExpired ? (
    <Footer
      label="Primero: contrato del DT"
      sub="Renovar o cambiar antes de seguir"
      say={say}
      onClick={() => ({ ok: false, message: `Decidí el contrato de ${u.manager.name}: renovar o cambiar de DT.` })}
    />
  ) : n > 0 ? (
    <Footer
      label="Dejar libres restantes y seguir"
      sub={`Se ${n === 1 ? 'va 1 jugador' : `van ${n} jugadores`} · dejás de pagar ${fmtExactWeekly(freed)}`}
      say={say}
      onClick={() =>
        act((g) => {
          releaseRemainingExpired(g);
          return advanceClosing(g);
        })
      }
    />
  ) : (
    <Footer label="Siguiente: Cantera" sub="Llega la camada juvenil" say={say} onClick={() => act((g) => advanceClosing(g))} />
  );

  const [sel, setSel] = useState<number | null>(null);
  const [idols, setIdols] = useState(false);
  const selected = sel === null ? undefined : cl.expired.find((p) => p.id === sel);
  const retired = cl.retiredIdols ?? [];
  const tributesLeft = retired.filter((r) => !r.tribute).length;

  return (
    <>
      <StepBody>
        <section className="shrink-0 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] px-3 py-2">
          <div className="flex min-w-0 items-center justify-between gap-2">
            <h2 className="truncate font-display text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">Contratos vencidos ({n})</h2>
            <SquadCount n={u.squad.length} />
          </div>
          <p className="mt-0.5 line-clamp-2 text-xs text-[#F5F5F7]">
            {n + (cl.managerExpired ? 1 : 0) === 0
              ? 'No quedan contratos por decidir.'
              : full && n > 0
                ? `Plantel completo (${PLAYERS.maxSquad}): no se puede renovar a nadie más.`
                : 'Tocá cada jugador para ver su respuesta antes de ofrecer. Si rechaza, se va libre.'}
          </p>
        </section>

        {cl.managerExpired && <ManagerCard game={game} act={act} say={say} />}

        {retired.length > 0 && (
          <JumpRow
            title="Ídolos que se retiran"
            sub={tributesLeft > 0 ? `${tributesLeft} sin partido homenaje` : 'Homenajes jugados'}
            count={tributesLeft}
            tone={tributesLeft > 0 ? 'warn' : undefined}
            onClick={() => setIdols(true)}
          />
        )}

        {n > 0 && (
          <StepList label="Contratos vencidos">
            {cl.expired.map((p) => (
              <li key={p.id}>
                <ExpiredRow game={game} p={p} onOpen={() => setSel(p.id)} />
              </li>
            ))}
          </StepList>
        )}
      </StepBody>
      {footer}

      {idols && (
        <Screen title="Ídolos que se retiran" onBack={() => setIdols(false)} backLabel="Contratos">
          {retired.map((r) => (
            <TributeRow key={r.playerId} game={game} r={r} act={act} say={say} />
          ))}
        </Screen>
      )}
      {selected && (
        <Screen title={selected.name} onBack={() => setSel(null)} backLabel="Contratos" scroll>
          <ExpiredPlayer game={game} p={selected} full={full} act={act} say={say} />
        </Screen>
      )}
    </>
  );
}

/** Fila compacta de un vencido: abre la pantalla de renovación con la respuesta de cada oferta. */
function ExpiredRow({ game, p, onOpen }: { game: Game; p: Player; onOpen: () => void }) {
  const prev = getContractNegotiationPreview(game, p.id);
  const best = prev?.options.find((o) => o.response === 'Acepta') ?? prev?.options[0];
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Decidir el contrato de ${p.name}`}
      className="flex min-h-[56px] w-full min-w-0 items-center gap-2 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] px-2.5 text-left active:bg-[#2C2C2E]"
    >
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-sm font-semibold">{p.name}</span>
          {p.isIdol && <IdolTag />}
        </span>
        <span className="block truncate text-[11px] tabular-nums text-[#A1A1AA]">
          {p.pos} · {p.age} años · OVR {p.ovr}
          {prev ? ` · pide ${fmtExactWeekly(prev.ask)}` : ''}
        </span>
      </span>
      {best && <Pill tone={RESPONSE_TONE[best.response]}>{prev?.starter ? 'Titular' : best.response}</Pill>}
      <span aria-hidden className="shrink-0 text-lg text-[#A1A1AA]">›</span>
    </button>
  );
}

function TributeRow({ game, r, act, say }: { game: Game; r: RetiredIdol; act: Act; say: Say }) {
  const amount = tributeIncome(userClub(game));
  return (
    <div className="mb-2 rounded-lg border border-[#2C2C2E] bg-[#121212]/60 p-2 last:mb-0">
      <div className="flex min-w-0 items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{r.name}</span>
        <IdolTag />
      </div>
      <div className="mb-2 text-xs tabular-nums text-[#A1A1AA]">
        {r.age} años · {r.personality}
      </div>
      {r.tribute ? (
        <Pill tone="good">Homenaje jugado</Pill>
      ) : (
        <>
          <Btn tone="primary" full onClick={() => say(act((g) => organizeTribute(g, r.playerId))?.message)}>
            Organizar Partido Homenaje
          </Btn>
          <p className="mt-1 text-[11px] leading-snug text-[#A1A1AA]">
            Estadio lleno: <span className="tabular-nums text-[#F5F5F7]">{fmtExact(amount)}</span> de taquilla y hospitalidad. La hinchada lo agradece.
            {r.personality === 'Profesional' || r.personality === 'Leal' ? ' Queda como candidato a DT en el futuro.' : ''}
          </p>
        </>
      )}
    </div>
  );
}

function ManagerCard({ game, act, say }: { game: Game; act: Act; say: Say }) {
  const m = userClub(game).manager;
  const blocked = game.soul.managerRenewBlocked;
  return (
    <section className="shrink-0 min-w-0 rounded-xl border border-[#F59E0B]/50 bg-[#1C1C1E] px-3 py-2">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 className="truncate font-display text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">Contrato del DT</h2>
        <Pill tone="warn">Vencido</Pill>
      </div>
      <p className="text-sm">
        <span className="font-semibold">{m.name}</span> · <span className="tabular-nums">{m.age}</span> años · {m.style}
      </p>
      <p className="mb-1.5 text-xs tabular-nums text-[#A1A1AA]">
        C {m.C} · M {m.M} · S {m.S} · potencial {m.pot}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <div className="min-w-0">
          <Btn tone="primary" full disabled={blocked} onClick={() => say(act((g) => renewManager(g))?.message)}>
            Renovar
          </Btn>
          {blocked ? (
            <p className="mt-1 text-[11px] leading-snug text-[#F59E0B]">No quiere renovar: le negaste el permiso para irse y la relación sigue rota.</p>
          ) : (
            <p className="mt-1 text-[11px] leading-snug text-[#A1A1AA]">
              Sigue <span className="tabular-nums">{MANAGER.renewYears}</span> años, mismos atributos.
            </p>
          )}
        </div>
        <div className="min-w-0">
          <Btn tone="ghost" full onClick={() => say(act((g) => releaseManager(g))?.message)}>
            Cambiar DT
          </Btn>
          <p className="mt-1 text-[11px] leading-snug text-[#A1A1AA]">
            Sin costo. Llega uno nuevo por <span className="tabular-nums">{MANAGER.contractYears}</span> años.
          </p>
        </div>
      </div>
    </section>
  );
}

function ExpiredPlayer({ game, p, full, act, say }: { game: Game; p: Player; full: boolean; act: Act; say: Say }) {
  const prev = getContractNegotiationPreview(game, p.id);
  const idolWarn = getIdolExitWarning(game, p.id);
  return (
    <div className="min-w-0">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{p.name}</div>
          <div className="text-xs tabular-nums text-[#A1A1AA]">
            {p.pos} · {p.age} años · OVR {p.ovr} · pot. {p.pot} · {p.personality}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1">
          {p.isIdol && <IdolTag />}
          {prev?.starter && <Pill tone="info">Titular</Pill>}
        </div>
      </div>
      <div className="mb-2 mt-1 text-xs text-[#A1A1AA]">
        {prev ? (prev.ask > p.wage * 1.005 ? 'Pide una suba' : prev.ask < p.wage * 0.995 ? 'Aceptaría cobrar menos' : 'Pide seguir con el mismo sueldo') : ''}
        {' · cada oferta muestra la diferencia con lo que cobraba.'}
      </div>
      {prev ? (
        <ul className="space-y-1.5">
          {prev.options.map((o) => (
            <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md bg-[#1C1C1E] p-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{o.label}</div>
                <div className="text-xs tabular-nums text-[#F5F5F7]">
                  {fmtExactWeekly(o.wage)} · {years(o)}
                </div>
                <div className="text-[11px] tabular-nums text-[#A1A1AA]">{delta(o.weeklyDelta)}</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  <Pill tone={RESPONSE_TONE[o.response]}>{RESPONSE_HINT[o.response]}</Pill>
                  <Pill tone={MOOD_TONE[o.mood]}>{o.mood}</Pill>
                </div>
                {o.note && <div className="mt-1 text-[11px] leading-snug text-[#F59E0B]">{o.note}</div>}
              </div>
              <Btn
                tone={o.response === 'Acepta' ? 'primary' : 'neutral'}
                disabled={full}
                ariaLabel={`${o.label}: ofrecer a ${p.name}`}
                onClick={() => say(act((g) => renewExpired(g, p.id, o.id))?.message)}
              >
                Renovar
              </Btn>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>Sin vista previa de renovación.</Empty>
      )}
      <div className="mt-2">
        {idolWarn && <p className="mb-1 text-[11px] font-semibold leading-snug text-[#F59E0B]">{idolWarn}</p>}
        <Btn tone="ghost" full onClick={() => say(act((g) => releaseExpired(g, p.id))?.message)}>
          Dejar libre · dejás de pagar <span className="whitespace-nowrap">{fmtExactWeekly(p.wage)}</span>
        </Btn>
      </div>
    </div>
  );
}
