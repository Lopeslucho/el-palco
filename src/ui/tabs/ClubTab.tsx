import { useState } from 'react';
import { getSolvencyForecast, userClub } from '../../engine';
import { JumpTile, tint, type TabProps } from '../kit';
import { NextMatch } from '../club/NextMatch';
import { ManagerScreen, managerSummary } from '../club/ManagerCard';
import { WorksScreen, facilityLevelsOf, stadiumLevel, worksSummary } from '../club/StadiumCard';
import { StadiumVisual } from '../StadiumVisual';
import { thirdTile } from '../club/agendaView';
import { AgendaScreen } from '../club/Agenda';
import { RiskCard } from '../club/RiskCard';
import { topAlert } from '../shell/alerts';
import { Crest } from '../Crest';
import { FitText } from '../FitText';
import { tierVariants } from '../clubLabel';
import { ObjectiveLine, ObjectiveScreen } from '../guide/Objective';

/**
 * Pestaña Club (centro de mando, 0 scroll): escenario del estadio de noche con el nombre del club, próximo partido
 * como cartel de transmisión y grilla 2×2 de saltos (DT, Estadio y obras, Pendientes o Agenda, Alertas). El escenario
 * absorbe el alto que sobra, así la pantalla queda llena en cualquier celular sin desplazarse. Con riesgo de caja, en
 * pantallas bajas (≤ 720 px) el escenario le deja su lugar al aviso.
 */
export function ClubTab({ game, act, say, openFlow, openAlerts, openRescue }: TabProps) {
  const club = userClub(game);
  const [screen, setScreen] = useState<'dt' | 'works' | 'objective' | 'agenda' | null>(null);
  const dt = managerSummary(game);
  const works = worksSummary(club);
  const third = thirdTile(game);
  const forecast = getSolvencyForecast(game);
  const alert = topAlert(game);
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 tabular-nums">
      <section aria-label={`${club.name}, estadio`} className={`surface relative min-h-[96px] max-h-[240px] flex-1 animate-enter overflow-hidden rounded-2xl ${forecast.level !== 'ok' ? '[@media(max-height:720px)]:hidden' : ''}`}>
        <StadiumVisual level={stadiumLevel(club)} primary={club.primary} facilities={facilityLevelsOf(club)} fit="slice" framed={false} pad={28} className="absolute inset-0 h-full" />
        {/* Viñeta: oscurece los bordes y deja el césped iluminado en el centro. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{ backgroundImage: 'radial-gradient(120% 90% at 50% 35%, transparent 45%, var(--color-bg) 100%)' }}
        />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-bg/95 via-bg/60 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 flex min-w-0 items-end gap-3 px-3.5 pb-3">
          <span className="shrink-0 animate-pop drop-shadow-lg">
            <Crest crest={club.crest} size={44} />
          </span>
          <div className="min-w-0 flex-1 pb-0.5">
            {/* Nombres largos: baja el cuerpo antes que cortar, y como último recurso pasa a dos renglones. */}
            <FitText
              wrapLast
              className="font-display font-bold uppercase leading-none tracking-wide text-ink"
              variants={[
                { text: club.name, className: 'text-[26px]' },
                { text: club.name, className: 'text-[22px]' },
                { text: club.name, className: 'text-[19px] leading-[1.05]' },
              ]}
            />
            <FitText className="mt-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-mute" variants={tierVariants(club.tier)} />
          </div>
        </div>
        {/* Filete con los colores del club al pie del escenario. */}
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-[3px]"
          style={{ backgroundImage: `linear-gradient(90deg, ${club.primary}, ${tint(club.secondary, 0.85)} 50%, transparent)` }}
        />
      </section>
      {forecast.level !== 'ok' && <RiskCard forecast={forecast} onClick={openRescue} />}
      <ObjectiveLine game={game} onClick={() => setScreen('objective')} />
      <NextMatch game={game} />
      {/* Cada salto va envuelto: la animación escalonada no pisa la opacidad del botón deshabilitado. */}
      <div className="stagger grid shrink-0 grid-cols-2 gap-2 [&>div]:grid">
        <div>
          <JumpTile title="Director técnico" value={dt.name} sub={dt.sub} tone={dt.tone} onClick={() => setScreen('dt')} />
        </div>
        <div>
          <JumpTile title="Estadio y obras" value={works.value} sub={works.sub} tone={works.tone} onClick={() => setScreen('works')} />
        </div>
        <div>
          <JumpTile
            title={third.title}
            // Lo hecho en la agenda se lee entero: baja el cuerpo y pasa a dos renglones en vez de cortarse.
            value={third.title === 'Agenda' ? <span className={`block whitespace-normal leading-[1.05] ${third.sub ? 'text-[15px]' : 'text-[17px]'}`}>{third.value}</span> : third.value}
            sub={third.sub}
            tone={third.tone}
            badge={third.badge}
            onClick={() => (third.opens === 'agenda' ? setScreen('agenda') : openFlow())}
            disabled={third.opens === null}
          />
        </div>
        <div>
          <JumpTile
            title="Alertas"
            value={alert ? alert.item.label : 'Todo en orden'}
            sub={alert ? (alert.more > 0 ? `+${alert.more} más` : alert.item.sub) : 'Sin alertas'}
            tone={alert ? alert.item.tone : 'good'}
            onClick={openAlerts}
          />
        </div>
      </div>
      {screen === 'agenda' && <AgendaScreen game={game} act={act} say={say} onBack={() => setScreen(null)} />}
      {screen === 'dt' && <ManagerScreen game={game} act={act} say={say} onBack={() => setScreen(null)} />}
      {screen === 'objective' && <ObjectiveScreen game={game} act={act} say={say} onBack={() => setScreen(null)} />}
      {screen === 'works' && <WorksScreen game={game} act={act} say={say} onBack={() => setScreen(null)} />}
    </div>
  );
}
