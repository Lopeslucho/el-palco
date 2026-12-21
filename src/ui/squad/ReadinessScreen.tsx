/**
 * Bloque 5 · Fase 4: «Estado del equipo». Nivel del plantel (OVR del once frente a todos los clubes), Estado en %
 * (moral, forma, táctica, localía y físico frente a su máximo) y las 3 mejoras más grandes. Todo sale de
 * `getTeamReadiness` (mismas fórmulas del partido); sin scroll a 360×800 ni 320×700.
 */
import { useState } from 'react';
import { fmtDecimal, getTeamReadiness, type Game, type ReadinessFactor } from '../../engine';
import { Screen } from '../kit';
import { fmtPoints } from '../decisions/impact';

const tone = (pct: number): string => (pct >= 66 ? 'bg-ok' : pct >= 40 ? 'bg-warn' : 'bg-bad');
const toneTxt = (pct: number): string => (pct >= 66 ? 'text-ok' : pct >= 40 ? 'text-warn' : 'text-bad');

function Bar({ pct, cls }: { pct: number; cls: string }) {
  return (
    <span aria-hidden className="block h-1.5 w-full overflow-hidden rounded-full bg-raised">
      <span className={`block h-full rounded-full ${cls}`} style={{ width: `${Math.max(2, Math.round(pct))}%` }} />
    </span>
  );
}

function FactorRow({ f, on, onSelect }: { f: ReadinessFactor; on: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onSelect}
      className={`flex min-h-[44px] w-full min-w-0 items-center gap-3 px-3 text-left ${on ? 'bg-accent/10' : 'active:bg-raised'}`}
    >
      <span className="w-[68px] shrink-0 text-sm font-semibold text-ink">{f.label}</span>
      <span className="min-w-0 flex-1">
        <Bar pct={f.pct} cls={tone(f.pct)} />
      </span>
      <span className={`w-[52px] shrink-0 text-right font-display text-base font-bold tabular-nums ${toneTxt(f.pct)}`}>{fmtPoints(f.value)}</span>
    </button>
  );
}

export function ReadinessScreen({ game, onBack }: { game: Game; onBack: () => void }) {
  const r = getTeamReadiness(game);
  const [sel, setSel] = useState<ReadinessFactor['key'] | null>(null);
  const L = r.level;
  const open = r.factors.find((f) => f.key === (sel ?? r.top[0]?.key ?? 'moral')) ?? r.factors[0]!;
  const span = Math.max(1e-6, L.best - L.worst);
  const levelPct = ((L.ovr - L.worst) / span) * 100;
  return (
    <Screen title="Estado del equipo" onBack={onBack} backLabel="Plantel">
      <div className="flex min-w-0 flex-col gap-2 tabular-nums">
        <div className="grid min-w-0 grid-cols-2 gap-2">
          <section className="surface min-w-0 rounded-2xl p-2.5" aria-label="Nivel del plantel">
            <div className="label">Nivel del plantel</div>
            <div className="font-display text-[26px] font-bold leading-none text-ink">{fmtDecimal(L.ovr)}</div>
            <div className="mt-1.5">
              <Bar pct={levelPct} cls="bg-info" />
            </div>
            <div className="mt-1.5 text-xs leading-snug text-mute">
              {L.rank}.º de {L.of} · {L.tierRank}.º de {L.tierOf} en tu división
            </div>
          </section>
          <section className="surface min-w-0 rounded-2xl p-2.5" aria-label="Estado del equipo">
            <div className="label">Estado</div>
            <div className={`font-display text-[26px] font-bold leading-none ${toneTxt(r.pct)}`}>{Math.round(r.pct)} %</div>
            <div className="mt-1.5">
              <Bar pct={r.pct} cls={tone(r.pct)} />
            </div>
            <div className="mt-1.5 text-xs leading-snug text-mute">
              {fmtPoints(r.points)} puntos de rendimiento
            </div>
          </section>
        </div>

        <section className="surface min-w-0 rounded-2xl p-2.5" aria-label="Mejoras">
          <div className="label mb-1">Las mayores mejoras</div>
          {r.top.length === 0 ? (
            <p className="text-sm text-mute">Nada para mejorar: el equipo rinde en su techo.</p>
          ) : (
            <ul className="space-y-1">
              {r.top.map((f) => (
                <li key={f.key} data-improvement={f.key} className="line-clamp-2 text-xs leading-snug text-mute">
                  <span className="font-semibold text-ink">
                    {f.label} {fmtPoints(f.value)}
                  </span>{' '}
                  · {f.action}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="surface min-w-0 divide-y divide-line overflow-hidden rounded-2xl" role="radiogroup" aria-label="Factores">
          {r.factors.map((f) => (
            <FactorRow key={f.key} f={f} on={f.key === open.key} onSelect={() => setSel(f.key)} />
          ))}
          <p className="px-3 py-1.5 text-xs text-mute">1 punto de rendimiento ≈ {fmtPoints(r.winPerPoint)} % de chance de ganar.</p>
        </section>
        <section data-factor-detail={open.key} className="line-clamp-3 min-w-0 rounded-2xl bg-raised px-3 py-2 text-xs leading-snug text-mute">
          <span className="font-semibold text-ink">{open.label}: </span>
          {open.cause} <span className="text-ink">{open.action}</span>
        </section>
      </div>
    </Screen>
  );
}
