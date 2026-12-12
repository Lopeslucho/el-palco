import { fmtMoney, getFfpStatus, type Game } from '../../engine';
import { Pill } from '../kit';
import { toneBox } from '../squad/helpers';

const LABEL = { ok: 'En regla', warning: 'Cerca del límite', breach: 'Fuera del límite' } as const;
const TONE = { ok: 'good', warning: 'warn', breach: 'bad' } as const;

/** Aviso FFP (N2–N1): estado de la ventana de 3 años. La restricción de mercado vigente se muestra en la franja superior. */
export function FfpBanner({ game }: { game: Game }) {
  const f = getFfpStatus(game);
  if (!f.applies) return null;
  return (
    <section className={`mb-3 min-w-0 rounded-xl p-3 ${toneBox[TONE[f.status]]}`} aria-label="Fair Play Financiero">
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 className="truncate font-display text-sm font-semibold uppercase tracking-wider text-[#F5F5F7]">Fair Play Financiero</h2>
        <Pill tone={TONE[f.status]}>{LABEL[f.status]}</Pill>
      </div>
      <div className="grid grid-cols-3 gap-x-2 text-sm tabular-nums">
        <div className="min-w-0">
          <div className="truncate text-[10px] uppercase tracking-wider text-[#A1A1AA]">Déficit 3 años</div>
          <div className="truncate font-semibold text-[#F5F5F7]">{fmtMoney(f.accumulatedDeficit)}</div>
        </div>
        <div className="min-w-0">
          <div className="truncate text-[10px] uppercase tracking-wider text-[#A1A1AA]">Límite</div>
          <div className="truncate font-semibold text-[#F5F5F7]">{fmtMoney(f.allowedLimit)}</div>
        </div>
        <div className="min-w-0">
          <div className="truncate text-[10px] uppercase tracking-wider text-[#A1A1AA]">{f.marginRemaining >= 0 ? 'Margen' : 'Exceso'}</div>
          <div className={`truncate font-semibold ${f.marginRemaining < 0 ? 'text-[#EF4444]' : 'text-[#F5F5F7]'}`}>{fmtMoney(Math.abs(f.marginRemaining))}</div>
        </div>
      </div>
      {f.transferRestrictionActive && <p className="mt-1.5 text-xs font-semibold text-[#EF4444]">Sanción vigente: gasto neto en traspasos y primas &lt;= £0 esta temporada.</p>}
      <p className="mt-1 text-[11px] text-[#A1A1AA]">Se evalúa al cierre: leve, multa y quita de puntos; grave, además, mercado restringido la temporada siguiente.</p>
    </section>
  );
}
