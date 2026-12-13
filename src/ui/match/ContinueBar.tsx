import type { ReactNode } from 'react';
import { CALENDAR, advanceWeek, managerSearchBlocker, skipToMatchday1, type Game, type SkipStop, type WeekReport } from '../../engine';
import { Btn, type Act, type Say } from '../kit';
import { NextIcon, PlayIcon, PrimaryAction } from '../shell/PrimaryAction';
import { flowItems } from '../decisions/flow';
import { hasUserMatch, nextEventLabel, primaryLabel } from './liveModel';

const STOP_TEXT: Record<Exclude<SkipStop, null>, string> = {
  budget: 'Falta el presupuesto de la ventana',
  proposal: 'El DT pidió refuerzos',
  bid: 'Llegó una oferta',
  admin: 'Alerta de administración',
  manager: 'Hay que elegir DT',
  closing: 'Terminó la temporada',
  gameOver: 'La partida terminó',
};

/** Aviso del salto de pretemporada según dónde se frenó. */
function skipMessage(stop: SkipStop, weeks: number, week: number): string {
  if (stop === null) return 'Llegamos a la fecha 1.';
  const where = weeks > 0 ? ` (avanzamos ${weeks} ${weeks === 1 ? 'semana' : 'semanas'}; estamos en la semana ${week})` : '';
  const todo = stop === 'proposal' || stop === 'bid' || stop === 'budget' || stop === 'manager' ? ': resolvelo en Pendientes para seguir' : '';
  return `${STOP_TEXT[stop]}${where}${todo}.`;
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
  // Elección obligatoria del DT: sin resolverla no hay botón para avanzar.
  const mustDecide = managerSearchBlocker(game);

  const advance = () => {
    const out = act((g) => {
      const report = advanceWeek(g);
      return { report, closing: g.closing !== null, over: g.gameOver !== null };
    });
    if (!out) return;
    if (out.report.blocked) {
      say(out.report.blocked);
      openFlow();
      return;
    }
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
  let variant = items.length > 0 ? 'flow' : 'skip';
  if (items.length > 0) {
    primary = (
      <PrimaryAction onClick={openFlow} sub={mustDecide ? 'Elegí DT para seguir jugando' : dueNow > 0 ? `${dueNow} ${dueNow === 1 ? 'vence' : 'vencen'} esta semana` : items[0]?.category}>
        Resolver pendientes ({items.length})
      </PrimaryAction>
    );
    secondary = mustDecide ? null : (
      <Btn tone="ghost" onClick={advance} ariaLabel={`${dueNow > 0 ? 'Avanzar igual: lo que vence se resuelve solo' : 'Avanzar'}: ${next}`}>
        Avanzar
      </Btn>
    );
  } else if (preseason) {
    primary = (
      <PrimaryAction onClick={skip} sub={`Pretemporada · semana ${game.week} de ${CALENDAR.preseason[1]}`}>
        Saltar a Fecha 1
      </PrimaryAction>
    );
    secondary = (
      <Btn tone="ghost" onClick={advance}>
        Avanzar semana
      </Btn>
    );
  } else {
    const { title, sub } = primaryLabel(game);
    variant = title;
    primary = (
      <PrimaryAction onClick={advance} icon={title.startsWith('Jugar') ? <PlayIcon /> : <NextIcon />} sub={sub} ariaLabel={sub ? `${title}. ${sub}` : title}>
        {title}
      </PrimaryAction>
    );
  }

  return (
    <div className="z-20 shrink-0 border-t border-line/70 bg-bg/90 px-3 py-1.5 backdrop-blur">
      <div className="flex min-w-0 items-center gap-2">
        {/* La clave hace que el botón aparezca suave cuando cambia la acción (pendientes → jugar → avanzar). */}
        <div key={variant} className="min-w-0 flex-1 animate-enter">
          {primary}
        </div>
        {secondary && <div className="shrink-0 [&>button]:min-h-[48px]">{secondary}</div>}
      </div>
    </div>
  );
}
