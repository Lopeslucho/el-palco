/**
 * Club → Agenda de la semana: las acciones de `getAgenda` en lista compacta (rótulo y costo; en el detalle la pista, lo
 * que se puede ganar, lo que se arriesga y los otros costos), se elige una y confirma solo el botón fijo (`doAgenda` vía
 * `act`). Hecha la jugada, la pantalla cuenta qué pasó; debajo, la última apuesta resuelta. La primera vez muestra su
 * consejo «Cómo funciona». Solo lee el selector: ningún número se calcula acá.
 */
import { useState } from 'react';
import { doAgenda, getAgenda, type AgendaId, type AgendaOption, type AgendaView, type Game } from '../../engine';
import { Screen, type Act, type Say } from '../kit';
import { CompactList, type CompactItem } from '../decisions/DecisionCard';
import { Panel } from '../decisions/steps';
import { TipCard } from '../guide/TipCard';
import { dueTip } from '../guide/tips';
import { useGuide } from '../guide/useGuide';
import { DockButton } from '../shell/ActionDock';
import { fmtExact } from '../match/money';

function Row({ o }: { o: AgendaOption }) {
  return (
    <>
      <span className="flex min-w-0 items-center justify-between gap-2">
        <span className="min-w-0 text-sm font-semibold leading-tight text-ink">{o.label}</span>
        {o.cost > 0 && <span className="shrink-0 font-display text-[15px] font-bold leading-tight tabular-nums text-ink">{fmtExact(-o.cost)}</span>}
      </span>
      {!o.available && o.reason && <span className="block text-xs leading-snug text-warn">{o.reason}</span>}
    </>
  );
}

/** Enumeración dentro de una frase: «moral del plantel y confianza del DT». */
const inline = (items: readonly string[]): string => items.map((x) => x.charAt(0).toLocaleLowerCase('es') + x.slice(1)).join(' y ');

function Detail({ o }: { o: AgendaOption }) {
  return (
    <div className="space-y-1 py-1 text-xs leading-snug">
      <p className="text-ink">{o.hint}</p>
      <p className="text-mute">
        Podés ganar: <span className="font-semibold text-ok">{inline(o.effects)}</span>
      </p>
      <p className="text-mute">
        Arriesgás: <span className="font-semibold text-warn">{o.risk}</span>
      </p>
      {o.costs.length > 0 && (
        <p className="text-mute">
          {o.cost > 0 ? 'Además cuesta' : 'Cuesta'}: <span className="font-semibold text-ink">{inline(o.costs)}</span>
        </p>
      )}
      {o.bet && <p className="text-info">Es una apuesta: se define con el partido de esta semana.</p>}
    </div>
  );
}

/** Cuerpo de la agenda (presentacional: recibe el selector y la fila marcada). */
export function AgendaBody({ view, selected, onSelect }: { view: AgendaView; selected: AgendaId | null; onSelect: (id: AgendaId) => void }) {
  const { done, last, options } = view;
  const items = options.map((o): CompactItem => ({ id: o.id, disabled: !o.available, row: <Row o={o} />, detail: <Detail o={o} /> }));
  return (
    <div className="flex min-w-0 flex-col gap-3">
      {done ? (
        <div data-agenda-done>
          <Panel eyebrow="Hecho esta semana" title={done.label}>
            <p className="text-sm leading-snug text-ink">{done.text}</p>
            {done.pending && <p className="mt-2 text-sm font-semibold leading-snug text-info">Se define en el partido de esta semana.</p>}
            <p className="mt-2 text-xs leading-snug text-dim">Es una sola jugada por semana.</p>
          </Panel>
        </div>
      ) : options.length > 0 ? (
        <>
          <p className="text-sm leading-snug text-mute">Una jugada opcional por semana: hacés una o ninguna.</p>
          <div className="mt-1">
            <CompactList items={items} selected={selected} onSelect={(id) => onSelect(id as AgendaId)} />
          </div>
        </>
      ) : (
        <p data-agenda-reason className="surface rounded-2xl px-3.5 py-3 text-sm leading-snug text-mute">
          {view.reason}
        </p>
      )}
      {last && (
        <section data-agenda-last className="surface min-w-0 rounded-2xl px-3.5 py-2.5">
          <p className="label">Tu última apuesta</p>
          <p className="mt-1 text-xs leading-snug text-ink">{last.text}</p>
        </section>
      )}
    </div>
  );
}

export function AgendaScreen({ game, act, say, onBack }: { game: Game; act: Act; say: Say; onBack: () => void }) {
  const view = getAgenda(game);
  const [picked, setPicked] = useState<AgendaId | null>(null);
  const guide = useGuide(game);
  const tip = dueTip(guide.state, 'agenda');
  const opt = view.options.find((o) => o.id === picked && o.available) ?? null;
  const confirm = () => {
    if (!opt) return;
    const r = act((g) => doAgenda(g, opt.id));
    // Si salió bien, la pantalla ya cuenta qué pasó: el aviso breve queda solo para un rechazo.
    if (r && !r.ok) say(r.message);
  };
  return (
    <Screen
      title="Agenda de la semana"
      backLabel="Club"
      onBack={onBack}
      dock={
        tip ? (
          <DockButton onClick={() => guide.see(tip.id)}>Entendido</DockButton>
        ) : !view.done && view.available ? (
          <DockButton disabled={!opt} onClick={confirm}>
            {opt ? `Confirmar · ${opt.label}` : 'Elegí una opción'}
          </DockButton>
        ) : undefined
      }
    >
      {tip ? <TipCard tip={tip} /> : <AgendaBody view={view} selected={picked} onSelect={setPicked} />}
    </Screen>
  );
}
