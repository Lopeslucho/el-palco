/**
 * Cola de pantallas de a una (Bloque 5 · Fase 1). Reemplaza al contenido principal (es hermana del <main>, nunca una
 * `Screen` dentro de un ancestro con transform) y deja a la vista el botón fijo y las 5 pestañas. La cola son los
 * pendientes (en vivo, desde `flowItems`) y después los titulares de la semana. «← Pausar» y «X/N» arriba; el enlace
 * «Avanzar igual» (ghost, 44 px, lejos del pulgar) deja que lo que vence se resuelva solo.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CALENDAR, type Game } from '../../engine';
import { flowItems } from '../decisions/flow';
import { ObjectiveCard } from '../guide/Objective';
import { TipCard } from '../guide/TipCard';
import { dueTip, objectiveDue, objectiveSeenKey, tipIdForHeadline, tipIdForItem } from '../guide/tips';
import { useGuide } from '../guide/useGuide';
import { PendingStep } from '../decisions/steps';
import type { Act, Say } from '../kit';
import { RescueScreen } from '../rescue/RescueScreen';
import { ActionDock } from '../shell/ActionDock';
import { HeadlineCard } from './HeadlineCard';
import type { Headline } from './headlines';

const KIND_TAG: Record<Headline['kind'], string> = { caja: 'Alerta', resultado: 'Resultado', hito: 'Hito', lesion: 'Lesión', fichaje: 'Fichaje', otras: 'Novedades' };

/** Marco de cada pantalla: el contenido va apoyado en el centro-bajo (ni pegado arriba ni con un hueco en el medio). */
function Stage({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div data-scroll-body="fixed" className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden pb-3 tabular-nums [@media(max-height:720px)]:pb-1.5">
      <div aria-hidden className="flex-[3]" />
      <div key={k} data-seq-card={k} className="flex min-w-0 shrink-0 animate-enter-up flex-col gap-4 [@media(max-height:720px)]:gap-3">
        {children}
      </div>
      <div aria-hidden className="flex-[2]" />
    </div>
  );
}

export function SequenceView({
  game,
  act,
  say,
  extras,
  onClose,
  onAdvanceAnyway,
  mustDecide,
}: {
  game: Game;
  act: Act;
  say: Say;
  /** Titulares que entran detrás de los pendientes. */
  extras: Headline[];
  onClose: () => void;
  /** Avanzar la semana dejando que lo que vence se resuelva solo; undefined si no se puede (elección obligatoria del DT). */
  onAdvanceAnyway?: () => void;
  mustDecide: boolean;
}) {
  const pending = flowItems(game);
  const seen = useRef(new Set<string>());
  for (const p of pending) seen.current.add(p.key);
  const [xi, setXi] = useState(0);
  const [rescueOpen, setRescueOpen] = useState(false);
  const [rescueSeen, setRescueSeen] = useState(false);
  const guide = useGuide(game);
  const head = pending[0];
  const headline = head ? undefined : extras[xi];
  // Pantallas de enseñanza que van antes: el objetivo (una vez por temporada) y el consejo del sistema (una vez por carrera).
  const showObjective = objectiveDue(guide.state, game, CALENDAR.preseason[1]);
  const tip = showObjective ? null : dueTip(guide.state, head ? tipIdForItem(game, head) : headline ? tipIdForHeadline(headline) : null);
  const lead = showObjective ? 'objective' : tip ? 'tip' : null;
  const empty = !head && !headline && !showObjective;
  useEffect(() => {
    if (empty) onClose();
  }, [empty, onClose]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !rescueOpen && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, rescueOpen]);
  if (empty) return null;

  const resolved = seen.current.size - pending.length;
  const total = seen.current.size + extras.length;
  const index = resolved + (head ? 1 : xi + 1);
  const nextHeadline = () => setXi((n) => n + 1);
  const canAdvance = head && !lead && !mustDecide && onAdvanceAnyway;
  const skipRescue = headline?.rescue && !rescueSeen && !lead;

  const tag = head ? head.category : (headline ? KIND_TAG[headline.kind] : '');
  const center =
    lead === 'objective' ? (
      <span className="label">Objetivo</span>
    ) : lead === 'tip' ? (
      <span className="label">Cómo funciona</span>
    ) : (
      <>
        {index}/{total} <span className="text-dim">·</span> <span className="text-mute">{tag}</span>
      </>
    );
  const header = (
    <div className="grid h-12 shrink-0 grid-cols-[1fr_auto_1fr] items-center">
      <button type="button" onClick={onClose} className="-ml-2 flex min-h-[44px] min-w-[44px] items-center gap-1 justify-self-start rounded-xl px-2 text-sm font-semibold text-accent active:bg-white/10">
        <span aria-hidden>←</span>
        <span>Pausar</span>
      </button>
      <span className="label tabular-nums" aria-label={lead ? undefined : `Pantalla ${index} de ${total}`}>
        {center}
      </span>
      <span className="justify-self-end">
        {canAdvance ? (
          <button
            type="button"
            onClick={onAdvanceAnyway}
            aria-label="Avanzar igual: lo que vence se resuelve solo"
            className="-mr-1.5 min-h-[44px] rounded-xl px-2.5 text-xs font-semibold text-mute active:bg-white/10 active:text-ink"
          >
            Avanzar igual
          </button>
        ) : skipRescue ? (
          <button type="button" onClick={nextHeadline} className="-mr-1.5 min-h-[44px] rounded-xl px-2.5 text-xs font-semibold text-mute active:bg-white/10 active:text-ink">
            Omitir
          </button>
        ) : null}
      </span>
    </div>
  );
  const bar = (
    <div aria-hidden className="mb-1 h-[3px] shrink-0 overflow-hidden rounded-full bg-line">
      <span className="block h-full rounded-full bg-accent transition-[width] duration-300 ease-out" style={{ width: `${(index / total) * 100}%` }} />
    </div>
  );

  if (lead)
    return (
      <>
        <main data-view="sequence" data-lead={lead} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-3">
          {header}
          {bar}
          <Stage k={lead === 'objective' ? 'objective' : `tip-${tip?.id}`}>{lead === 'objective' ? <ObjectiveCard game={game} /> : tip && <TipCard tip={tip} />}</Stage>
        </main>
        <ActionDock label={lead === 'objective' ? 'Continuar' : 'Entendido'} onClick={() => guide.see(lead === 'objective' ? objectiveSeenKey(game.season) : (tip?.id ?? ''))} />
      </>
    );

  if (head)
    return (
      <PendingStep key={head.key} game={game} item={head} act={act} say={say} next={() => undefined}>
        {({ content, dock, confirm, screens }) => (
          <>
            <main data-view="sequence" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-3">
              {header}
              {bar}
              <Stage k={head.key}>
                {content}
              </Stage>
            </main>
            <ActionDock label={dock.label} money={dock.money} disabled={dock.disabled} onClick={confirm} />
            {screens}
          </>
        )}
      </PendingStep>
    );

  const h = headline as Headline;
  return (
    <>
      <main data-view="sequence" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-3">
        {header}
        {bar}
        <Stage k={h.key}>
          <HeadlineCard h={h} />
        </Stage>
      </main>
      <ActionDock label={skipRescue ? 'Ver medidas de rescate' : 'Continuar'} onClick={() => (skipRescue ? setRescueOpen(true) : nextHeadline())} />
      {rescueOpen && (
        <RescueScreen
          game={game}
          act={act}
          say={say}
          backLabel="Alerta"
          onBack={() => {
            setRescueOpen(false);
            setRescueSeen(true);
          }}
        />
      )}
    </>
  );
}
