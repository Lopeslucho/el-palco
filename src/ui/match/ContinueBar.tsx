import type { ReactNode } from 'react';
import { CALENDAR, advanceWeek, skipToMatchday1, type Game, type SkipStop, type WeekReport } from '../../engine';
import { Btn, type Act, type Say } from '../kit';
import { flowItems } from '../decisions/flow';
import { hasUserMatch, nextEventLabel, primaryLabel } from './liveModel';

const STOP_TEXT: Record<Exclude<SkipStop, null>, string> = {
  budget: 'Falta el presupuesto de la ventana',
  proposal: 'El DT pidió refuerzos',
  bid: 'Llegó una oferta',
  admin: 'Alerta de administración',
  closing: 'Terminó la temporada',
  gameOver: 'La partida terminó',
};

/** Aviso del salto de pretemporada según dónde se frenó. */
function skipMessage(stop: SkipStop, weeks: number, week: number): string {
  if (stop === null) return 'Llegamos a la fecha 1.';
  const where = weeks > 0 ? ` (avanzamos ${weeks} ${weeks === 1 ? 'semana' : 'semanas'}; estamos en la semana ${week})` : '';
  const todo = stop === 'proposal' || stop === 'bid' || stop === 'budget' ? ': resolvelo en Pendientes para seguir' : '';
  return `${STOP_TEXT[stop]}${where}${todo}.`;
}

/** Botón principal de 48 px con etiqueta de dos líneas. */
function Primary({ onClick, children, sub, ariaLabel }: { onClick: () => void; children: ReactNode; sub?: string; ariaLabel?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="flex min-h-[48px] w-full min-w-0 flex-col items-center justify-center rounded-lg bg-[#10B981] px-3 text-[#121212]"
    >
      <span className="block max-w-full truncate text-sm font-bold">{children}</span>
      {sub && <span className="block max-w-full truncate text-[11px] font-medium tabular-nums">{sub}</span>}
    </button>
  );
}

/**
 * Zona inferior: botón principal contextual de 48 px. Con pendientes, «Resolver pendientes (N)» abre el flujo uno
 * por uno; si no, «Jugar Fecha X vs. Rival», «Avanzar semana», «Saltar a Fecha 1» o «Iniciar cierre de temporada».
 * Avanza siempre en modo manual (el humano decide el cierre) y entrega el informe para el partido en vivo.
 */
export function ContinueBar({ game, act, say, onReport, openFlow }: { game: Game; act: Act; say: Say; onReport: (r: WeekReport) => void; openFlow: () => void }) {
  const items = flowItems(game);
  const dueNow = items.filter((i) => i.weeksLeft === 0).length;
  const preseason = game.week < CALENDAR.leagueStart;
  const next = nextEventLabel(game);

  const advance = () => {
    const out = act((g) => {
      const report = advanceWeek(g);
      return { report, closing: g.closing !== null, over: g.gameOver !== null };
    });
    if (!out) return;
    if (hasUserMatch(out.report, game.userId)) onReport(out.report);
    else if (out.closing) say('Terminó la temporada: arranca el cierre en 4 pasos.');
    else if (!out.over) say(`Semana ${out.report.week} sin partido${out.report.news.length ? ` · ${out.report.news.length} novedades` : ''}.`);
  };

  const skip = () => {
    const out = act((g) => {
      const r = skipToMatchday1(g);
      return { weeks: r.reports.length, stop: r.stoppedBy, week: g.week };
    });
    if (out) say(skipMessage(out.stop, out.weeks, out.week));
  };

  let primary: ReactNode;
  let secondary: ReactNode = null;
  if (items.length > 0) {
    primary = (
      <Primary onClick={openFlow} sub={dueNow > 0 ? `${dueNow} ${dueNow === 1 ? 'vence' : 'vencen'} esta semana` : items[0]?.category}>
        Resolver pendientes ({items.length})
      </Primary>
    );
    secondary = (
      <Btn tone="ghost" onClick={advance} ariaLabel={`${dueNow > 0 ? 'Avanzar igual: lo que vence se resuelve solo' : 'Avanzar'}: ${next}`}>
        Avanzar
      </Btn>
    );
  } else if (preseason) {
    primary = (
      <Primary onClick={skip} sub={`Pretemporada · semana ${game.week} de ${CALENDAR.preseason[1]}`}>
        Saltar a Fecha 1
      </Primary>
    );
    secondary = (
      <Btn tone="ghost" onClick={advance}>
        Avanzar semana
      </Btn>
    );
  } else {
    const { title, sub } = primaryLabel(game);
    primary = (
      <Primary onClick={advance} sub={sub} ariaLabel={sub ? `${title}. ${sub}` : title}>
        {title}
      </Primary>
    );
  }

  return (
    <div className="z-20 shrink-0 border-t border-[#2C2C2E] bg-[#121212] px-3 py-1.5">
      <div className="flex min-w-0 items-center gap-2">
        <div className="min-w-0 flex-1">{primary}</div>
        {secondary && <div className="shrink-0">{secondary}</div>}
      </div>
    </div>
  );
}
