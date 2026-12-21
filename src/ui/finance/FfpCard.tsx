/**
 * Control FFP 3 años (N2–N1) con getFfpStatus: déficit acumulado exacto, límite permitido, aviso al 80 % y semáforo.
 * En N3 se muestra como vista previa de lo que rige al ascender.
 */
import { FFP, TIERS, ffpLimit, ffpSeasonNet, ffpTransferRoom, getFfpStatus, type Club, type Game, type Tier } from '../../engine';
import { Pill } from '../kit';
import { HeroFigure, useEntered } from './Bars';
import { Line } from './Solvency';
import { fmtExact, pct, signedExact } from './format';

const STATUS = {
  ok: { label: 'En regla', tone: 'good', bar: 'bg-ok' },
  warning: { label: 'Cerca del límite', tone: 'warn', bar: 'bg-warn' },
  breach: { label: 'Fuera del límite', tone: 'bad', bar: 'bg-bad' },
} as const;

/** Primera división (de abajo hacia arriba) donde rige el FFP. */
function firstFfpTier(): Tier {
  return ([6, 5, 4, 3, 2, 1] as const).find((t) => TIERS[t].ffp) ?? 2;
}

function Sanctions() {
  return (
    <p className="mt-2 text-[11px] leading-snug text-mute">
      Leve: multa del {pct(FFP.mild.fine)} del exceso y −{FFP.mild.points} puntos. Grave (exceso de más del {pct(FFP.mildExcess)} del límite): multa del {pct(FFP.severe.fine)}, −
      {FFP.severe.points} puntos y la temporada siguiente gasto neto en traspasos y primas de £0 como máximo. No cuentan las obras ni el capital de los
      préstamos (los intereses sí).
    </p>
  );
}

function TrafficLight({ status }: { status: keyof typeof STATUS }) {
  const lights = [
    { k: 'ok', c: 'bg-ok' },
    { k: 'warning', c: 'bg-warn' },
    { k: 'breach', c: 'bg-bad' },
  ] as const;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-bg px-1.5 py-1" aria-hidden="true">
      {lights.map((l) => (
        <span key={l.k} className={`h-2.5 w-2.5 rounded-full ${l.c} ${l.k === status ? 'animate-pop' : 'opacity-20'}`} />
      ))}
    </span>
  );
}

/** Medidor del déficit acumulado sobre el límite, con marcas de aviso y límite; crece al entrar. */
function FfpMeter({ used, status }: { used: number; status: keyof typeof STATUS }) {
  const on = useEntered();
  const scaleMax = Math.max(1.25, used);
  const bar = (Math.min(used, scaleMax) / scaleMax) * 100;
  const warnAt = (FFP.warningShare / scaleMax) * 100;
  const limitAt = (1 / scaleMax) * 100;
  return (
    <div
      className="mt-3"
      role="meter"
      aria-label="Déficit acumulado sobre el límite permitido"
      aria-valuemin={0}
      aria-valuemax={Math.round(scaleMax * 100)}
      aria-valuenow={Math.round(used * 100)}
      aria-valuetext={`${pct(used)} del límite`}
    >
      <div className="relative h-3">
        <div className="absolute inset-0 overflow-hidden rounded-full bg-bg">
          <div className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 ease-out-soft ${STATUS[status].bar}`} style={{ width: on ? `${bar}%` : 0 }} />
        </div>
        <div className="absolute -inset-y-1 border-l-2 border-dotted border-warn" style={{ left: `${warnAt}%` }} />
        <div className="absolute -inset-y-1 w-1 rounded-full bg-bad" style={{ left: `calc(${limitAt}% - 2px)` }} />
      </div>
      <div className="mt-1.5 flex justify-between gap-2 text-[11px] tabular-nums text-mute">
        <span>
          Usado <span className="font-semibold text-ink">{pct(used)}</span>
        </span>
        <span>
          <span className="text-warn">Aviso {pct(FFP.warningShare)}</span> · <span className="text-bad">límite 100 %</span>
        </span>
      </div>
    </div>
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
      <section className="surface animate-enter-up rounded-2xl p-3.5">
        <HeroFigure
          label="Resultado FFP"
          value={signedExact(net)}
          tone={net >= 0 ? 'ok' : 'bad'}
          right={<Pill tone="info">Vista previa</Pill>}
          sub="Esta temporada, a la fecha y sin obras"
        />
        <div className="mt-2 border-t border-line pt-1">
          <Line label={`Déficit permitido en ${TIERS[tier].code}`} sub="Por temporada" value={fmtExact(perSeason)} />
        </div>
        <p className="mt-2 text-sm text-mute">
          Rige desde la {TIERS[tier].name}: se suman las últimas {FFP.window} temporadas jugadas en {TIERS[tier].code}–N1 y el déficit permitido es el {pct(FFP.allowedShare)} del
          ingreso de cada una.
        </p>
        <Sanctions />
      </section>
    );
  }

  const st = STATUS[ffp.status];
  const used = ffp.allowedLimit > 0 ? ffp.accumulatedDeficit / ffp.allowedLimit : ffp.accumulatedDeficit > 0 ? 2 : 0;
  const room = ffpTransferRoom(game, club);
  // Con una sola temporada su resultado es el mismo déficit: no se repite el importe.
  const only = ffp.seasons.length === 1 ? ffp.seasons[0] : undefined;
  const redundant = only !== undefined && Math.round(-only.net) === Math.round(ffp.accumulatedDeficit);
  return (
    <section className="surface animate-enter-up rounded-2xl p-3.5">
      <HeroFigure
        label="Margen FFP · 3 años"
        value={fmtExact(ffp.marginRemaining)}
        tone={ffp.marginRemaining < 0 ? 'bad' : ffp.status === 'warning' ? 'warn' : 'ok'}
        right={
          <span className="flex shrink-0 items-center gap-1.5">
            <TrafficLight status={ffp.status} />
            <Pill tone={st.tone}>{st.label}</Pill>
          </span>
        }
      />
      <FfpMeter used={used} status={ffp.status} />
      <div className="mt-2 border-t border-line pt-1">
        <Line label="Déficit acumulado" value={fmtExact(ffp.accumulatedDeficit)} />
        <Line label="Límite permitido" value={fmtExact(ffp.allowedLimit)} />
      </div>
      {redundant && only ? (
        <p className="mt-1 text-xs text-mute">
          Cuenta una sola temporada: la {only.season} en la {TIERS[only.tier].code}
          {only.season === game.season ? ' (en curso)' : ''}.
        </p>
      ) : (
        <>
          <div className="label mt-2">Temporadas que cuentan ({ffp.seasons.length})</div>
          <ul className="mt-1 space-y-0.5">
            {ffp.seasons.map((s) => (
              <li key={s.season} className="flex items-baseline justify-between gap-2 text-sm">
                <span className="min-w-0 truncate text-mute">
                  Temporada {s.season} · {TIERS[s.tier].code}
                  {s.season === game.season ? ' (en curso)' : ''}
                </span>
                <span className={`shrink-0 tabular-nums ${s.net >= 0 ? 'text-ok' : 'text-bad'}`}>{signedExact(s.net)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {ffp.transferRestrictionActive ? (
        <div className="mt-2 rounded-lg border border-bad/60 bg-bad/10 p-2 text-xs text-ink">
          <b className="text-bad">Restricción de mercado activa:</b> esta temporada el gasto neto en traspasos y primas no puede superar £0. Margen para gastar:{' '}
          <span className="tabular-nums">{fmtExact(room)}</span>.
        </div>
      ) : (
        <p className="mt-2 text-xs text-mute">Sin restricción de mercado vigente.</p>
      )}
      <Sanctions />
    </section>
  );
}
