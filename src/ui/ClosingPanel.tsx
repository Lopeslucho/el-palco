import type { ReactNode } from 'react';
import {
  PLAYERS,
  TIERS,
  advanceClosing,
  dismissYouth,
  fmtMoney,
  fmtWeekly,
  getContractNegotiationPreview,
  promoteYouth,
  releaseExpired,
  releaseManager,
  releaseRemainingExpired,
  renewExpired,
  renewManager,
  userClub,
  type Game,
} from '../engine';

type Act = <T>(fn: (g: Game) => T) => T | undefined;
type Say = (msg: string | undefined) => void;

const STEPS = { STEP_1_VERDICT: 'Veredicto', STEP_2_SQUAD: 'Contratos', STEP_3_YOUTH: 'Cantera', STEP_4_SUMMARY: 'Resumen' } as const;

function Box({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-3 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] p-3">
      <h2 className="mb-2 font-display text-sm font-semibold uppercase tracking-wider text-neutral-400">{title}</h2>
      {children}
    </section>
  );
}

function B({ children, onClick, primary, disabled }: { children: ReactNode; onClick: () => void; primary?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`min-h-[44px] rounded-lg px-3 text-sm font-semibold disabled:opacity-40 ${primary ? 'bg-emerald-600 text-white' : 'bg-[#2C2C2E] text-neutral-100'}`}
    >
      {children}
    </button>
  );
}

/** Cierre de temporada en 4 pasos (versión mínima hasta el asistente de la Fase 2B). */
export function ClosingPanel({ game, act, say }: { game: Game; act: Act; say: Say }) {
  const cl = game.closing;
  if (!cl) return null;
  const u = userClub(game);
  const v = cl.verdict;
  const order = Object.keys(STEPS) as (keyof typeof STEPS)[];
  return (
    <div>
      <div className="mb-3 grid grid-cols-4 gap-1 text-center text-[11px] font-semibold uppercase">
        {order.map((s, i) => (
          <div key={s} className={`rounded-md py-1 ${s === cl.step ? 'bg-emerald-700 text-white' : i < order.indexOf(cl.step) ? 'bg-[#2C2C2E] text-neutral-300' : 'bg-[#1C1C1E] text-neutral-500'}`}>
            {i + 1}. {STEPS[s]}
          </div>
        ))}
      </div>

      {cl.step === 'STEP_1_VERDICT' && v && (
        <Box title={`Temporada ${cl.season}: veredicto`}>
          <p className="text-sm">
            {v.position}° en la {TIERS[v.tier].name} con {v.points} puntos.
            {v.promoted ? ' ¡Ascenso!' : v.relegated ? ' Descenso.' : ''}
          </p>
          <p className="mt-1 text-xs text-neutral-400">
            TV por mérito {fmtMoney(v.tvMerit)} · Receso {fmtMoney(v.recess)}
            {v.ffp && v.ffp.level !== 'ok' ? ` · FFP ${v.ffp.level}: multa ${fmtMoney(v.ffp.fine)} y −${v.ffp.points} pts` : ''}
          </p>
        </Box>
      )}

      {cl.step === 'STEP_2_SQUAD' && (
        <>
          {cl.managerExpired && (
            <Box title="Contrato del DT">
              <p className="mb-2 text-sm">Venció el contrato de {u.manager.name}.</p>
              <div className="grid grid-cols-2 gap-2">
                <B primary onClick={() => say(act((g) => renewManager(g))?.message)}>Renovar</B>
                <B onClick={() => say(act((g) => releaseManager(g))?.message)}>Cambiar DT</B>
              </div>
            </Box>
          )}
          <Box title={`Contratos vencidos (${cl.expired.length})`}>
            {cl.expired.length === 0 && <p className="text-sm text-neutral-400">No queda ninguno por decidir.</p>}
            {cl.expired.map((p) => {
              const prev = getContractNegotiationPreview(game, p.id);
              const renew = prev?.options.find((o) => o.id === 'renew');
              return (
                <div key={p.id} className="mb-2 rounded-lg bg-[#121212]/60 p-2">
                  <div className="text-sm font-semibold">
                    {p.name} · {p.pos} · {p.age} años · OVR {p.ovr}
                  </div>
                  <div className="mb-1 text-xs text-neutral-400">
                    Cobra {fmtWeekly(p.wage)} · pide {fmtWeekly(renew?.wage ?? 0)} · {renew?.response ?? '—'}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <B primary onClick={() => say(act((g) => renewExpired(g, p.id, 'renew'))?.message)}>Renovar</B>
                    <B onClick={() => say(act((g) => releaseExpired(g, p.id))?.message)}>Dejar libre</B>
                  </div>
                </div>
              );
            })}
            {cl.expired.length > 1 && <B onClick={() => say(act((g) => releaseRemainingExpired(g))?.message)}>Dejar libres a todos</B>}
          </Box>
        </>
      )}

      {cl.step === 'STEP_3_YOUTH' && (
        <Box title={`Cantera (${cl.youth.length}) · plantel ${u.squad.length}/${PLAYERS.maxSquad}`}>
          {cl.youth.length === 0 && <p className="text-sm text-neutral-400">No queda ninguno por decidir.</p>}
          {cl.youth.map((p) => (
            <div key={p.id} className="mb-2 rounded-lg bg-[#121212]/60 p-2">
              <div className="mb-1 text-sm font-semibold">
                {p.name} · {p.pos} · {p.age} años · OVR {p.ovr} (pot. {p.pot})
              </div>
              <div className="grid grid-cols-2 gap-2">
                <B primary disabled={u.squad.length >= PLAYERS.maxSquad} onClick={() => say(act((g) => promoteYouth(g, p.id))?.message)}>Promover</B>
                <B onClick={() => say(act((g) => dismissYouth(g, p.id))?.message)}>Descartar</B>
              </div>
            </div>
          ))}
        </Box>
      )}

      {cl.step === 'STEP_4_SUMMARY' && (
        <Box title="Resumen">
          <p className="text-sm">
            La próxima temporada jugamos en la {TIERS[u.tier].name}. Caja {fmtMoney(u.balance)} · plantel {u.squad.length}.
          </p>
          {u.squad.length < PLAYERS.minSquad && (
            <p className="mt-1 text-xs text-amber-300">Plantel corto: completalo en la pretemporada (en la Sem 4 se completa de emergencia).</p>
          )}
        </Box>
      )}

      <B primary onClick={() => say(act((g) => advanceClosing(g))?.message)}>
        {cl.step === 'STEP_4_SUMMARY' ? 'Empezar la temporada nueva' : 'Siguiente paso'}
      </B>
    </div>
  );
}
