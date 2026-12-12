/**
 * Control FFP 3 años (N2–N1) con getFfpStatus: déficit acumulado exacto, límite permitido, aviso al 80 % y semáforo.
 * En N3 se muestra como vista previa de lo que rige al ascender.
 */
import { FFP, TIERS, ffpLimit, ffpSeasonNet, ffpTransferRoom, getFfpStatus, type Club, type Game, type Tier } from '../../engine';
import { Card, Pill } from '../kit';
import { Line } from './Solvency';
import { fmtExact, pct, signedExact } from './format';

const STATUS = {
  ok: { label: 'En regla', tone: 'good', bar: 'bg-[#10B981]' },
  warning: { label: 'Cerca del límite', tone: 'warn', bar: 'bg-[#F59E0B]' },
  breach: { label: 'Fuera del límite', tone: 'bad', bar: 'bg-[#EF4444]' },
} as const;

/** Primera división (de abajo hacia arriba) donde rige el FFP. */
function firstFfpTier(): Tier {
  return ([6, 5, 4, 3, 2, 1] as const).find((t) => TIERS[t].ffp) ?? 2;
}

function Sanctions() {
  return (
    <p className="mt-2 text-xs text-[#A1A1AA]">
      Leve: multa del {pct(FFP.mild.fine)} del exceso y −{FFP.mild.points} puntos. Grave (exceso de más del {pct(FFP.mildExcess)} del límite): multa del {pct(FFP.severe.fine)}, −
      {FFP.severe.points} puntos y la temporada siguiente gasto neto en traspasos y primas de £0 como máximo. Las obras no cuentan.
    </p>
  );
}

function TrafficLight({ status }: { status: keyof typeof STATUS }) {
  const lights = [
    { k: 'ok', c: '#10B981' },
    { k: 'warning', c: '#F59E0B' },
    { k: 'breach', c: '#EF4444' },
  ] as const;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#121212] px-1.5 py-1" aria-hidden="true">
      {lights.map((l) => (
        <span key={l.k} className="h-2.5 w-2.5 rounded-full" style={{ background: l.c, opacity: l.k === status ? 1 : 0.18 }} />
      ))}
    </span>
  );
}

export function FfpCard({ game, club }: { game: Game; club: Club }) {
  const ffp = getFfpStatus(game);
  if (!ffp.applies && club.tier > 3) return null;

  if (!ffp.applies) {
    const tier = firstFfpTier();
    const perSeason = ffpLimit([{ season: game.season, tier, net: 0 }]);
    const net = ffpSeasonNet(club);
    return (
      <Card title="Control FFP · vista previa" right={<Pill tone="info">Desde {TIERS[tier].code}</Pill>}>
        <p className="text-sm text-[#A1A1AA]">
          Rige desde la {TIERS[tier].name}: se suman las últimas {FFP.window} temporadas jugadas en {TIERS[tier].code}–N1 y el déficit permitido es el {pct(FFP.allowedShare)} del
          ingreso de cada una.
        </p>
        <Line label={`Déficit permitido por temporada en ${TIERS[tier].code}`} value={fmtExact(perSeason)} />
        <Line label="Resultado FFP de esta temporada" sub="A la fecha, sin obras" value={signedExact(net)} tone={net >= 0 ? 'good' : 'bad'} />
        <Sanctions />
      </Card>
    );
  }

  const st = STATUS[ffp.status];
  const used = ffp.allowedLimit > 0 ? ffp.accumulatedDeficit / ffp.allowedLimit : ffp.accumulatedDeficit > 0 ? 2 : 0;
  const scaleMax = Math.max(1.25, used);
  const bar = (Math.min(used, scaleMax) / scaleMax) * 100;
  const warnAt = (FFP.warningShare / scaleMax) * 100;
  const limitAt = (1 / scaleMax) * 100;
  const room = ffpTransferRoom(game, club);
  return (
    <Card
      title="Control FFP 3 años"
      right={
        <span className="flex items-center gap-1.5">
          <TrafficLight status={ffp.status} />
          <Pill tone={st.tone}>{st.label}</Pill>
        </span>
      }
    >
      <Line label="Déficit acumulado" value={fmtExact(ffp.accumulatedDeficit)} />
      <Line label="Límite permitido" value={fmtExact(ffp.allowedLimit)} />
      <Line label="Margen" value={fmtExact(ffp.marginRemaining)} tone={ffp.marginRemaining < 0 ? 'bad' : 'good'} strong />
      <div
        className="mt-2"
        role="meter"
        aria-label="Déficit acumulado sobre el límite permitido"
        aria-valuemin={0}
        aria-valuemax={Math.round(scaleMax * 100)}
        aria-valuenow={Math.round(used * 100)}
        aria-valuetext={`${pct(used)} del límite`}
      >
        <div className="relative h-3 overflow-hidden rounded-md bg-[#121212]">
          <div className={`absolute inset-y-0 left-0 rounded-r ${st.bar}`} style={{ width: `${bar}%` }} />
          <div className="absolute inset-y-0 border-l border-dashed border-[#F59E0B]" style={{ left: `${warnAt}%` }} />
          <div className="absolute inset-y-0 w-0.5 bg-[#EF4444]" style={{ left: `calc(${limitAt}% - 1px)` }} />
        </div>
        <div className="mt-1 flex justify-between gap-2 text-[11px] tabular-nums text-[#A1A1AA]">
          <span>Usado {pct(used)}</span>
          <span>
            <span className="text-[#F59E0B]">Aviso {pct(FFP.warningShare)}</span> · <span className="text-[#EF4444]">límite 100 %</span>
          </span>
        </div>
      </div>
      <div className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Temporadas que cuentan ({ffp.seasons.length})</div>
      <ul className="mt-1 space-y-0.5">
        {ffp.seasons.map((s) => (
          <li key={s.season} className="flex items-baseline justify-between gap-2 text-sm">
            <span className="min-w-0 truncate text-[#A1A1AA]">
              Temporada {s.season} · {TIERS[s.tier].code}
              {s.season === game.season ? ' (en curso)' : ''}
            </span>
            <span className={`shrink-0 tabular-nums ${s.net >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>{signedExact(s.net)}</span>
          </li>
        ))}
      </ul>
      {ffp.transferRestrictionActive ? (
        <div className="mt-2 rounded-lg border border-[#EF4444]/60 bg-[#EF4444]/10 p-2 text-xs text-[#F5F5F7]">
          <b className="text-[#EF4444]">Restricción de mercado activa:</b> esta temporada el gasto neto en traspasos y primas no puede superar £0. Margen para gastar:{' '}
          <span className="tabular-nums">{fmtExact(room)}</span>.
        </div>
      ) : (
        <p className="mt-2 text-xs text-[#A1A1AA]">Sin restricción de mercado vigente.</p>
      )}
      <Sanctions />
    </Card>
  );
}
