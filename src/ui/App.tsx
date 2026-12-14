import { useCallback, useEffect, useState } from 'react';
import { CALENDAR, approvalBand, getUrgentDecisions, managerSearchBlocker, userClub, type Game, type WeekReport } from '../engine';
import { clearGame, loadGame, saveGame } from './storage';
import { tabForUrgent, tint, type Act, type Say, type Tab } from './kit';
import { Header } from './shell/Header';
import { BottomNav } from './shell/BottomNav';
import { NewsScreen } from './shell/NewsDrawer';
import { AlertsScreen } from './shell/AlertsScreen';
import { SettingsScreen } from './shell/SettingsSheet';
import { StartScreen } from './shell/StartScreen';
import { GameOver } from './shell/GameOver';
import { ClubTab } from './tabs/ClubTab';
import { SquadTab } from './tabs/SquadTab';
import { MarketTab } from './tabs/MarketTab';
import { FinanceTab } from './tabs/FinanceTab';
import { TableTab } from './tabs/TableTab';
import { MatchTicker } from './match/MatchTicker';
import { primaryLabel } from './match/liveModel';
import { ClosingWizard } from './closing/ClosingWizard';
import { flowItems } from './decisions/flow';
import { ActionDock } from './shell/ActionDock';
import { runAdvance, runSkip, skipMessage, type AdvanceOutcome } from './shell/advance';
import { SequenceView } from './sequence/SequenceView';
import type { Headline } from './sequence/headlines';
import { RescueScreen } from './rescue/RescueScreen';

/** Aplica una acción del motor sobre una copia: el estado de React nunca se muta. */
function useGameState() {
  const [game, setGame] = useState<Game | null>(() => loadGame());
  useEffect(() => {
    if (game) saveGame(game);
  }, [game]);
  const act: Act = (fn) => {
    if (!game) return undefined;
    const next = structuredClone(game);
    const out = fn(next);
    setGame(next);
    return out;
  };
  return { game, setGame, act };
}

const newsKey = (g: Game): string => {
  const n = g.news[g.news.length - 1];
  return n ? `${n.season}:${n.week}:${n.text}` : '';
};

function unreadCount(g: Game, seenKey: string): number {
  const boycott = approvalBand(userClub(g).approval).name === 'Boicot' ? 1 : 0;
  if (!seenKey) return g.news.length + boycott;
  const i = g.news.findIndex((n) => `${n.season}:${n.week}:${n.text}` === seenKey);
  return (i < 0 ? g.news.length : g.news.length - 1 - i) + boycott;
}

/** Insignias de la barra inferior: solo acciones pendientes reales según getUrgentDecisions. */
function badgesFor(g: Game): Partial<Record<Tab, number>> {
  const out: Partial<Record<Tab, number>> = {};
  for (const it of getUrgentDecisions(g)) {
    const t = tabForUrgent(g, it);
    out[t] = (out[t] ?? 0) + 1;
  }
  return out;
}

type Overlay = 'alerts' | 'news' | 'rescue' | 'settings' | null;

/**
 * Shell de pantallas fijas: barra superior de 48 px, área central que entra entera en el celular (0 scroll salvo
 * las listas), el botón principal único de 56 px (ActionDock, siempre en el mismo lugar) y 5 pestañas de 56 px que
 * nunca se ocultan en las secuencias. Las subpantallas sí tapan la zona inferior.
 */
export default function App() {
  const { game, setGame, act } = useGameState();
  const [tab, setTab] = useState<Tab>('club');
  const [toast, setToast] = useState<string | null>(null);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [seenNews, setSeenNews] = useState('');
  const [live, setLive] = useState<WeekReport | null>(null);
  /** Cola de pantallas de a una (pendientes + titulares de la semana); null = se ve la pestaña. */
  const [seq, setSeq] = useState<{ extras: Headline[] } | null>(null);
  /** Titulares que entran a la cola cuando termina el partido en vivo. */
  const [afterLive, setAfterLive] = useState<{ extras: Headline[] } | null>(null);
  const closeOverlay = useCallback(() => setOverlay(null), []);
  const closeSeq = useCallback(() => {
    setSeq(null);
    setTab('club');
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  if (!game) return <StartScreen onStart={(g) => setGame(g)} toast={toast} />;

  const say: Say = (msg) => {
    if (msg) setToast(msg);
  };
  const reset = () => {
    clearGame();
    setOverlay(null);
    setGame(null);
  };
  const club = userClub(game);
  const openFlow = () => setSeq({ extras: [] });
  const openAlerts = () => setOverlay('alerts');
  const openRescue = () => setOverlay('rescue');
  const openNews = () => {
    setOverlay('news');
    setSeenNews(newsKey(game));
  };
  const tabProps = { game, act, say, goTo: setTab, openFlow, openAlerts, openRescue, unread: unreadCount(game, seenNews) };
  const playing = !game.gameOver && !game.closing;

  /** Reparte el resultado de avanzar: partido en vivo primero, después la cola (pendientes nuevos + titulares). */
  const afterAdvance = (out: AdvanceOutcome | undefined, quiet: string) => {
    if (!out) return;
    if (out.blocked) {
      say(out.blocked);
      setSeq({ extras: [] });
      return;
    }
    const others = out.headlines.filter((h) => h.kind !== 'resultado');
    // Con partido en vivo, la pantalla del partido ya es el resultado: el titular suelto no suma un toque.
    const extras = out.match && out.pending === 0 && others.length === 0 ? [] : out.headlines;
    const opens = !out.closing && !out.over && (out.pending > 0 || extras.length > 0);
    setSeq(null);
    if (out.match && out.report) {
      setAfterLive(opens ? { extras } : null);
      setLive(out.report);
    } else if (opens) setSeq({ extras });
    else if (out.closing) say('Terminó la temporada: arranca el cierre en 4 pasos.');
    else if (!out.over) say(quiet);
  };
  const advance = () => afterAdvance(runAdvance(game, act), `Semana ${game.week} sin novedades.`);
  const skip = () => {
    const out = runSkip(game, act);
    if (!out) return;
    if (!out.closing && !out.over && (out.pending > 0 || out.headlines.length > 0)) setSeq({ extras: out.headlines });
    else say(skipMessage(out.stop ?? null, out.weeks ?? 0, out.week ?? 0));
  };
  const closeLive = () => {
    setLive(null);
    if (afterLive) setSeq(afterLive);
    setAfterLive(null);
  };
  const pendingCount = flowItems(game).length;
  const dock =
    pendingCount > 0
      ? { label: `Resolver pendientes (${pendingCount})`, onClick: openFlow }
      : game.week < CALENDAR.leagueStart
        ? { label: 'Saltar a Fecha 1', onClick: skip }
        : { label: primaryLabel(game).title, onClick: advance };

  return (
    <div
      className="mx-auto flex h-[100vh] w-full supports-[height:100dvh]:h-dvh max-w-[480px] flex-col overflow-hidden bg-bg text-ink"
      style={{
        // Luz de estadio con el color del club arriba y un halo azul noche que cae hacia el centro.
        backgroundImage: `radial-gradient(140% 50% at 50% 0%, ${tint(club.primary, 0.12)}, transparent 70%), radial-gradient(90% 40% at 50% 30%, color-mix(in srgb, var(--color-info) 6%, transparent), transparent 70%)`,
      }}
    >
      <Header game={game} onSettings={() => setOverlay('settings')} />
      {game.gameOver ? (
        <main data-view="gameover" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-3 pt-3">
          <GameOver game={game} onRestart={reset} />
        </main>
      ) : game.closing ? (
        <main data-view="closing" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-3 pt-3">
          <ClosingWizard game={game} act={act} say={say} />
        </main>
      ) : seq ? (
        <SequenceView
          game={game}
          act={act}
          say={say}
          extras={seq.extras}
          onClose={closeSeq}
          mustDecide={!!managerSearchBlocker(game)}
          onAdvanceAnyway={advance}
        />
      ) : (
        <>
          <main key={tab} data-view={tab} className="relative flex min-h-0 min-w-0 flex-1 animate-enter flex-col overflow-y-auto overflow-x-hidden px-3 pb-3 pt-3">
            {tab === 'club' && <ClubTab {...tabProps} />}
            {tab === 'plantel' && <SquadTab {...tabProps} />}
            {tab === 'mercado' && <MarketTab {...tabProps} />}
            {tab === 'finanzas' && <FinanceTab {...tabProps} />}
            {tab === 'tabla' && <TableTab {...tabProps} />}
          </main>
          <ActionDock label={dock.label} onClick={dock.onClick} />
        </>
      )}
      {playing && (
        <div className="shrink-0" inert={live ? true : undefined}>
          <BottomNav tab={tab} onTab={setTab} badges={badgesFor(game)} />
        </div>
      )}
      {overlay === 'alerts' && <AlertsScreen game={game} onClose={closeOverlay} onRescue={openRescue} onNews={openNews} unread={unreadCount(game, seenNews)} />}
      {overlay === 'rescue' && <RescueScreen game={game} act={act} say={say} onBack={() => setOverlay(null)} />}
      {overlay === 'news' && <NewsScreen game={game} onClose={() => setOverlay('alerts')} />}
      {overlay === 'settings' && (
        <SettingsScreen
          game={game}
          onClose={closeOverlay}
          onImport={(g) => {
            setGame(g);
            setOverlay(null);
            say('Partida importada.');
          }}
          onReset={reset}
        />
      )}
      {live && <MatchTicker game={game} report={live} onClose={closeLive} />}
      {toast && (
        <div
          key={toast}
          role="status"
          className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+8px)] z-[60] mx-auto flex w-[calc(100%-24px)] max-w-[456px] animate-enter-up items-start gap-2.5 rounded-xl border border-line bg-raised/95 px-3 py-2.5 text-sm leading-snug text-ink shadow-xl shadow-black/40 backdrop-blur"
        >
          <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-info" />
          <span className="min-w-0">{toast}</span>
        </div>
      )}
    </div>
  );
}
