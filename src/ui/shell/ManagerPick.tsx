import { fmtMoney, fmtWeekly, type InitialManagerCandidate, type InitialManagerProfile, type Manager } from '../../engine';
import { Pill } from '../kit';

const TONE: Record<InitialManagerProfile, 'good' | 'info' | 'warn'> = { Austero: 'good', Equilibrado: 'info', Exigente: 'warn' };

/** Una línea de trade-off por perfil (paciencia y exigencia), sin números. */
const TRADE_OFF: Record<InitialManagerProfile, string> = {
  Austero: 'Paciente: aguanta las malas rachas.',
  Equilibrado: 'Paciencia normal de la división.',
  Exigente: 'Impaciente: pierde la confianza rápido.',
};

/** Cualidad principal en lenguaje claro: el atributo más alto. */
function mainQuality(m: Manager): string {
  const best = Math.max(m.C, m.M, m.S);
  if (best === m.C) return 'buen entrenador';
  if (best === m.M) return 'maneja bien el grupo';
  return 'buen ojo para fichar';
}

/** Impacto del sueldo contra el estándar de la división (lo que cambia en el gasto semanal). */
function wageImpact(c: InitialManagerCandidate): { text: string; tone: string } {
  if (Math.abs(c.wageDelta) < 0.5) return { text: 'sueldo estándar', tone: 'text-mute' };
  return c.wageDelta < 0
    ? { text: `ahorrás ${fmtMoney(-c.wageDelta)}/sem`, tone: 'text-ok' }
    : { text: `+${fmtMoney(c.wageDelta)}/sem de gasto`, tone: 'text-warn' };
}

/** Elegir el primer DT: 3 tarjetas; un toque firma al candidato y empieza la carrera. */
export function ManagerPick({ candidates, onBack, onPick }: { candidates: InitialManagerCandidate[]; onBack: () => void; onPick: (c: InitialManagerCandidate) => void }) {
  return (
    <>
      <div className="flex min-w-0 flex-col items-start">
        <button
          type="button"
          onClick={onBack}
          className="-ml-2 flex min-h-[44px] min-w-[44px] shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-info active:bg-white/10"
        >
          <span aria-hidden>←</span>
          <span>Volver</span>
        </button>
        <h1 className="w-full min-w-0 font-display text-[22px] font-bold uppercase leading-none">Elegí tu primer DT</h1>
      </div>
      <p className="-mt-1 text-xs text-mute">Sin prima de fichaje. Tocá uno para firmarlo y empezar.</p>
      <ul className="flex flex-col gap-2">
        {candidates.map((c) => {
          const m = c.manager;
          const impact = wageImpact(c);
          return (
            <li key={c.profile}>
              <button
                type="button"
                onClick={() => onPick(c)}
                aria-label={`Firmar a ${m.name}, ${c.profile}`}
                className="block min-h-[44px] w-full min-w-0 rounded-xl border border-line bg-card px-3 py-2.5 text-left active:border-ok active:bg-ok/10"
              >
                <span className="flex min-w-0 items-center justify-between gap-2">
                  <span className="min-w-0 truncate font-display text-lg font-bold leading-tight text-ink">{m.name}</span>
                  <Pill tone={TONE[c.profile]}>{c.profile}</Pill>
                </span>
                <span className="mt-0.5 block truncate text-xs text-mute">
                  Nivel <b className="tabular-nums text-ink">{c.rating}</b> · {m.style} · {mainQuality(m)}
                </span>
                <span className="mt-1 flex min-w-0 items-baseline justify-between gap-2 text-sm">
                  <b className="shrink-0 tabular-nums text-ink">{fmtWeekly(c.wage)}</b>
                  <span className={`min-w-0 truncate text-right text-xs tabular-nums ${impact.tone}`}>{impact.text}</span>
                </span>
                <span className="mt-0.5 line-clamp-2 block text-xs text-mute">{TRADE_OFF[c.profile]}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
