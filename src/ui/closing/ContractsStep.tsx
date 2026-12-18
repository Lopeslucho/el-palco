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
  type Game,
  type Player,
  type RetiredIdol,
} from '../../engine';
import { fmtExact } from '../match/money';
import { IdolTag } from '../soulTags';
import { OfferMoney, RenewalAsk, cutLine } from '../squad/ContractPreview';
import { useState } from 'react';
import { Btn, Empty, JumpRow, Pill, Screen, type Act, type Say } from '../kit';
import { Footer, SquadCount, StepBody, StepCard, StepList, fmtExactWeekly } from './parts';

const RESPONSE_TONE = { Acepta: 'good', 'Lo duda': 'warn', Rechaza: 'bad' } as const;
const RESPONSE_HINT = { Acepta: 'Acepta', 'Lo duda': 'Lo duda: puede irse', Rechaza: 'Rechaza: se va libre' } as const;
const MOOD_TONE = { Contento: 'good', Conforme: 'neutral', Dolido: 'bad' } as const;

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
        <StepCard title={`Contratos vencidos (${n})`} right={<SquadCount n={u.squad.length} />}>
          <p className="mt-0.5 line-clamp-2 text-xs text-ink">
            {n + (cl.managerExpired ? 1 : 0) === 0
              ? 'No quedan contratos por decidir.'
              : full && n > 0
                ? `Plantel en el máximo técnico (${PLAYERS.maxSquad}): no se puede renovar a nadie más.`
                : 'Tocá cada jugador para ver su respuesta antes de ofrecer. Si rechaza, se va libre.'}
          </p>
        </StepCard>

        {cl.managerExpired && <ManagerCard game={game} act={act} say={say} />}

        {retired.length > 0 && (
          <div className="shrink-0 animate-enter-up">
            <JumpRow
              title="Ídolos que se retiran"
              sub={tributesLeft > 0 ? `${tributesLeft} sin partido homenaje` : 'Homenajes jugados'}
              count={tributesLeft}
              tone={tributesLeft > 0 ? 'warn' : undefined}
              onClick={() => setIdols(true)}
            />
          </div>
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
      className="surface flex min-h-[56px] w-full min-w-0 items-center gap-2 rounded-2xl px-3 py-1.5 text-left active:bg-raised"
    >
      <span className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-bg/60 ring-1 ring-inset ring-line">
        <span className="font-display text-lg font-bold leading-none tabular-nums text-ink">{p.ovr}</span>
        <span className="text-[10px] font-semibold uppercase leading-none text-mute">OVR</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-sm font-semibold">{p.name}</span>
          {p.isIdol && <IdolTag />}
        </span>
        <span className="block truncate text-[11px] tabular-nums text-mute">
          {p.pos} · {p.age} años
        </span>
        {prev && (
          <span className="block truncate text-[11px] tabular-nums text-mute">
            pide <span className="font-semibold text-ink">{fmtExactWeekly(prev.ask)}</span>
          </span>
        )}
      </span>
      {best && <Pill tone={RESPONSE_TONE[best.response]}>{prev?.starter ? 'Titular' : best.response}</Pill>}
      <span aria-hidden className="shrink-0 text-xl text-dim">
        ›
      </span>
    </button>
  );
}

function TributeRow({ game, r, act, say }: { game: Game; r: RetiredIdol; act: Act; say: Say }) {
  const amount = tributeIncome(userClub(game));
  return (
    <div className="surface mb-2 rounded-2xl p-3 last:mb-0">
      <div className="flex min-w-0 items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{r.name}</span>
        <IdolTag />
      </div>
      <div className="mb-2 text-xs tabular-nums text-mute">
        {r.age} años · {r.personality}
      </div>
      {r.tribute ? (
        <Pill tone="good">Homenaje jugado</Pill>
      ) : (
        <>
          <Btn tone="primary" full onClick={() => say(act((g) => organizeTribute(g, r.playerId))?.message)}>
            Organizar Partido Homenaje
          </Btn>
          <p className="mt-1 text-[11px] leading-snug text-mute">
            Estadio lleno: <span className="tabular-nums text-ink">{fmtExact(amount)}</span> de taquilla y hospitalidad. La hinchada lo agradece.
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
    <section className="surface min-w-0 shrink-0 animate-enter-up rounded-2xl px-3.5 py-2.5 ring-1 ring-inset ring-warn/40">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 className="label truncate">Contrato del DT</h2>
        <Pill tone="warn">Vencido</Pill>
      </div>
      <p className="text-sm">
        <span className="font-semibold">{m.name}</span> · <span className="tabular-nums">{m.age}</span> años · {m.style}
      </p>
      <p className="mb-1.5 text-xs tabular-nums text-mute">
        C {m.C} · M {m.M} · S {m.S} · potencial {m.pot}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <div className="min-w-0">
          <Btn tone="primary" full disabled={blocked} onClick={() => say(act((g) => renewManager(g))?.message)}>
            Renovar
          </Btn>
          {blocked ? (
            <p className="mt-1 text-[11px] leading-snug text-warn">No quiere renovar: le negaste el permiso para irse y la relación sigue rota.</p>
          ) : (
            <p className="mt-1 text-[11px] leading-snug text-mute">
              Sigue <span className="tabular-nums">{MANAGER.renewYears}</span> años, mismos atributos.
            </p>
          )}
        </div>
        <div className="min-w-0">
          <Btn tone="ghost" full onClick={() => say(act((g) => releaseManager(g))?.message)}>
            Cambiar DT
          </Btn>
          <p className="mt-1 text-[11px] leading-snug text-mute">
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
  // Una sola acción principal en lima: la primera oferta que acepta.
  const bestId = prev?.options.find((o) => o.response === 'Acepta')?.id;
  return (
    <div className="min-w-0">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{p.name}</div>
          <div className="text-xs tabular-nums text-mute">
            {p.pos} · {p.age} años · OVR {p.ovr} · pot. {p.pot} · {p.personality}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1">
          {p.isIdol && <IdolTag />}
          {prev?.starter && <Pill tone="info">Titular</Pill>}
        </div>
      </div>
      <div className="mb-2 mt-1">
        <RenewalAsk game={game} playerId={p.id} past />
      </div>
      {prev ? (
        <ul className="stagger space-y-1.5">
          {prev.options.map((o) => (
            <li key={o.id} className="surface grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-2xl p-2.5">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold">{o.label}</div>
                <OfferMoney game={game} playerId={p.id} wage={o.wage} weeklyDelta={o.weeklyDelta} />
                <div className="mt-1 flex flex-wrap gap-1">
                  <Pill tone={RESPONSE_TONE[o.response]}>{RESPONSE_HINT[o.response]}</Pill>
                  <Pill tone={MOOD_TONE[o.mood]}>{o.mood}</Pill>
                </div>
                {o.id === 'renewCut' && <div className="mt-1 text-[11px] tabular-nums leading-snug text-warn">{cutLine(o.wage)}</div>}
                {o.note && !(o.id === 'renewCut' && o.note.startsWith('Cobra')) && <div className="mt-1 text-[11px] leading-snug text-warn">{o.note}</div>}
              </div>
              <Btn
                tone={o.id === bestId ? 'primary' : 'neutral'}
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
        {idolWarn && <p className="mb-1 text-[11px] font-semibold leading-snug text-warn">{idolWarn}</p>}
        <Btn tone="ghost" full onClick={() => say(act((g) => releaseExpired(g, p.id))?.message)}>
          Dejar libre · libera su sueldo
        </Btn>
      </div>
    </div>
  );
}
