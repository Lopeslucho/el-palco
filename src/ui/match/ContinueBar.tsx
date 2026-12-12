import type { ReactNode } from 'react';
import { CALENDAR, advanceWeek, getUrgentDecisions, skipToMatchday1, type Game, type SkipStop, type WeekReport } from '../../engine';
import { Btn, tabForUrgent, type Act, type Say, type Tab } from '../kit';
import { hasUserMatch, nextEventLabel, primaryLabel } from './liveModel';

const STOP_TEXT: Record<Exclude<SkipStop, null>, string> = {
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
  const todo = stop === 'proposal' || stop === 'bid' ? ': resolvelo en Mercado para seguir' : '';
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
 * Barra fija sobre la navegación con un botón principal contextual. Avanza siempre en modo manual
 * (el humano decide el cierre) y, si hubo partido del usuario, entrega el informe para el partido en vivo.
 */
export function ContinueBar({
  game,
  act,
  say,
  onReport,
  goTo,
}: {
  game: Game;
  act: Act;
  say: Say;
  onReport: (r: WeekReport) => void;
  goTo: (t: Tab) => void;
}) {
  const urgent = getUrgentDecisions(game).filter((i) => i.urgency === 'alta');
  const preseason = game.week < CALENDAR.leagueStart;
  // Pedidos del DT y ofertas frenan skipToMatchday1 aunque no venzan esta semana: el botón lleva a resolverlos.
  const blockers = preseason ? game.decisions.filter((d) => d.kind === 'proposal' || d.kind === 'bid') : [];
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
  if (urgent.length > 0) {
    const first = urgent[0];
    primary = (
      <Primary onClick={() => first && goTo(tabForUrgent(game, first))} sub={first?.title}>
        Resolver {urgent.length} {urgent.length === 1 ? 'pendiente' : 'pendientes'}
      </Primary>
    );
    secondary = (
      <Btn tone="ghost" onClick={advance} ariaLabel={`Avanzar igual: ${next}`}>
        Avanzar igual
      </Btn>
    );
  } else if (blockers.length > 0) {
    const first = blockers[0];
    primary = (
      <Primary onClick={() => goTo('mercado')} sub={first ? `${first.title} · frena el salto a la Fecha 1` : undefined}>
        Resolver {blockers.length} {blockers.length === 1 ? 'pendiente' : 'pendientes'}
      </Primary>
    );
    secondary = (
      <Btn tone="ghost" onClick={advance}>
        Avanzar semana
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
    <div className="fixed bottom-[calc(56px+env(safe-area-inset-bottom))] left-1/2 z-20 w-full max-w-[480px] -translate-x-1/2 border-t border-[#2C2C2E] bg-[#121212]/95 px-3 pb-2 pt-1.5 backdrop-blur">
      {urgent.length > 0 && (
        <p className="mb-1.5 line-clamp-2 text-[11px] leading-snug text-[#F59E0B]" role="note">
          Si avanzás, lo que vence se resuelve con la opción por defecto.
        </p>
      )}
      <div className="flex min-w-0 items-center gap-2">
        <div className="min-w-0 flex-1">{primary}</div>
        {secondary && <div className="shrink-0">{secondary}</div>}
      </div>
    </div>
  );
}
