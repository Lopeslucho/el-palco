/**
 * Plantel → Descanso y rotación: el pedido al DT (`getRotationInfo` / `setRotation`, 3 opciones con el OVR del once de
 * hoy) y los más cansados. Se elige y confirma solo el botón fijo; el pedido vigente se marca «Actual» y no se puede
 * volver a confirmar. Solo lee el selector: ningún número se calcula acá. Sin scroll a 360×800 ni 320×700.
 */
import { useState } from 'react';
import { fmtDecimal, getRotationInfo, setRotation, type Game, type Rotation, type RotationInfo, type RotationOption, type TiredPlayer } from '../../engine';
import { Pill, Screen, type Act, type Say } from '../kit';
import { CompactList, type CompactItem } from '../decisions/DecisionCard';
import { DockButton } from '../shell/ActionDock';
import { PosChip } from './chips';
import { shortName } from './PlayerRow';

/** «A, B y 2 más»: hasta dos nombres, para que entre a 320 px. */
export function restedText(names: readonly string[]): string {
  if (names.length === 0) return 'nadie';
  if (names.length <= 2) return names.join(' y ');
  return `${names.slice(0, 2).join(', ')} y ${names.length - 2} más`;
}

/** Renglón de la fila «Descanso y rotación» en Plantel. */
export function rotationSummary(info: RotationInfo): string {
  const label = info.options.find((o) => o.current)?.label ?? '';
  const n = info.tiredCount;
  return n === 0 ? `${label} · nadie llega cansado` : `${label} · ${n === 1 ? '1 jugador cansado' : `${n} jugadores cansados`}`;
}

function Row({ o }: { o: RotationOption }) {
  return (
    <span className="flex min-w-0 items-center justify-between gap-2">
      <span className="flex min-w-0 items-center gap-2">
        <span className="min-w-0 text-sm font-semibold leading-tight text-ink">{o.label}</span>
        {o.current && <Pill tone="info">Actual</Pill>}
      </span>
      <span className="shrink-0 text-xs text-mute">
        OVR <b className="font-display text-[15px] font-bold tabular-nums text-ink">{fmtDecimal(o.xiOvr)}</b>
      </span>
    </span>
  );
}

function Detail({ o, info }: { o: RotationOption; info: RotationInfo }) {
  return (
    <div className="space-y-1 py-1 text-xs leading-snug">
      <p className="text-ink">{o.description}</p>
      <p className="text-mute">
        Hoy descansaría{o.rested.length > 1 ? 'n' : ''}: <span className="font-semibold text-ink">{restedText(o.rested.map(shortName))}</span>
      </p>
      {!o.current && info.canChange && (
        <p className="text-mute">
          Cuesta: <span className="font-semibold text-ink">confianza del DT</span>
        </p>
      )}
    </div>
  );
}

/** De verde a rojo según lo que ya le resta en la cancha (el umbral lo pone el motor: `penalty`). */
const barTone = (t: TiredPlayer): string => (t.penalty >= 1.5 ? 'bg-bad' : t.penalty > 0 ? 'bg-warn' : 'bg-ok');
const textTone = (t: TiredPlayer): string => (t.penalty >= 1.5 ? 'text-bad' : t.penalty > 0 ? 'text-warn' : 'text-mute');

function TiredRow({ t }: { t: TiredPlayer }) {
  return (
    <li className="flex min-h-[28px] min-w-0 items-center gap-2 [@media(max-height:720px)]:last:hidden">
      <PosChip pos={t.pos} starter={t.starter} size="sm" />
      <span className="min-w-0 flex-1 truncate text-sm text-ink">
        {shortName(t.name)} <span className="text-xs tabular-nums text-dim">{t.age}</span>
      </span>
      <span aria-hidden className="h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-raised">
        <span className={`block h-full rounded-full ${barTone(t)}`} style={{ width: `${Math.max(4, Math.round(t.load))}%` }} />
      </span>
      <span className={`w-[62px] shrink-0 text-right text-xs font-semibold tabular-nums ${textTone(t)}`}>
        {t.penalty >= 0.05 ? `−${fmtDecimal(t.penalty)} OVR` : 'Entero'}
      </span>
    </li>
  );
}

/** Cuerpo de la pantalla (presentacional: recibe el selector y la fila marcada). */
export function RotationBody({ info, selected, onSelect }: { info: RotationInfo; selected: Rotation | null; onSelect: (id: Rotation) => void }) {
  const items = info.options.map((o): CompactItem => ({ id: o.id, row: <Row o={o} />, detail: <Detail o={o} info={info} /> }));
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-sm leading-snug text-mute">Le pedís al DT cuánto cuidar las piernas.</p>
      <div className="mt-1">
        <CompactList items={items} selected={selected} onSelect={(id) => onSelect(id as Rotation)} />
      </div>
      {info.reason && <p className="text-xs leading-snug text-warn">{info.reason}</p>}
      <section className="surface min-w-0 rounded-2xl px-3.5 py-2.5">
        <p className="label mb-1">Los más cargados</p>
        {info.tired.length === 0 ? <p className="text-xs leading-snug text-mute">Todos descansados.</p> : <ul>{info.tired.map((t) => <TiredRow key={t.id} t={t} />)}</ul>}
      </section>
    </div>
  );
}

export function RotationScreen({ game, act, say, onBack }: { game: Game; act: Act; say: Say; onBack: () => void }) {
  const info = getRotationInfo(game);
  const [picked, setPicked] = useState<Rotation | null>(null);
  const opt = info.options.find((o) => o.id === picked) ?? null;
  const confirm = () => {
    if (!opt) return;
    const r = act((g) => setRotation(g, opt.id));
    if (r) say(r.message);
    if (r?.ok) setPicked(null);
  };
  return (
    <Screen
      title="Descanso y rotación"
      backLabel="Plantel"
      onBack={onBack}
      dock={
        info.canChange ? (
          <DockButton disabled={!opt || opt.current} onClick={confirm}>
            {!opt ? 'Elegí una opción' : opt.current ? 'El DT ya trabaja así' : `Pedir · ${opt.label}`}
          </DockButton>
        ) : undefined
      }
    >
      <RotationBody info={info} selected={picked} onSelect={setPicked} />
    </Screen>
  );
}
