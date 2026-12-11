import { useEffect, useState } from 'react';
import { userClub, type Game, type WeekReport } from '../engine';
import { clearGame, loadGame, saveGame } from './storage';
import { tint, type Act, type Say, type Tab } from './kit';
import { Header } from './shell/Header';
import { BottomNav } from './shell/BottomNav';
import { NewsDrawer } from './shell/NewsDrawer';
import { SettingsSheet } from './shell/SettingsSheet';
import { StartScreen } from './shell/StartScreen';
import { GameOver } from './shell/GameOver';
import { ClubTab } from './tabs/ClubTab';
import { SquadTab } from './tabs/SquadTab';
import { MarketTab } from './tabs/MarketTab';
import { FinanceTab } from './tabs/FinanceTab';
import { TableTab } from './tabs/TableTab';
import { ContinueBar } from './match/ContinueBar';
import { MatchTicker } from './match/MatchTicker';
import { ClosingWizard } from './closing/ClosingWizard';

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
  if (!seenKey) return g.news.length;
  const i = g.news.findIndex((n) => `${n.season}:${n.week}:${n.text}` === seenKey);
  return i < 0 ? g.news.length : g.news.length - 1 - i;
}

/** Pendientes por pestaña (insignias de la barra inferior). */
function badgesFor(g: Game): Partial<Record<Tab, number>> {
  const count = (kinds: string[]) => g.decisions.filter((d) => kinds.includes(d.kind)).length;
  return {
    plantel: count(['renewal']),
    mercado: count(['proposal', 'bid']),
    finanzas: count(['sponsor', 'naming']) + (g.week === 1 && !g.preseason.pricingDone ? 1 : 0),
  };
}

export default function App() {
  const { game, setGame, act } = useGameState();
  const [tab, setTab] = useState<Tab>('club');
  const [toast, setToast] = useState<string | null>(null);
  const [newsOpen, setNewsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [seenNews, setSeenNews] = useState('');
  const [live, setLive] = useState<WeekReport | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  if (!game) return <StartScreen onStart={(g) => setGame(g)} onError={setToast} toast={toast} />;

  const say: Say = (msg) => {
    if (msg) setToast(msg);
  };
  const reset = () => {
    clearGame();
    setSettingsOpen(false);
    setGame(null);
  };
  const club = userClub(game);
  const tabProps = { game, act, say, goTo: setTab };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col overflow-x-hidden bg-[#121212] text-neutral-100" style={{ backgroundImage: `linear-gradient(180deg, ${tint(club.primary, 0.08)}, transparent 240px)` }}>
      <Header
        game={game}
        unread={unreadCount(game, seenNews)}
        onBell={() => {
          setNewsOpen(true);
          setSeenNews(newsKey(game));
        }}
        onSettings={() => setSettingsOpen(true)}
      />
      {game.gameOver ? (
        <GameOver game={game} onRestart={reset} />
      ) : game.closing ? (
        <main className="min-w-0 flex-1 px-3 pb-8 pt-3">
          <ClosingWizard game={game} act={act} say={say} />
        </main>
      ) : (
        <main className="min-w-0 flex-1 px-3 pb-40 pt-3">
          {tab === 'club' && <ClubTab {...tabProps} />}
          {tab === 'plantel' && <SquadTab {...tabProps} />}
          {tab === 'mercado' && <MarketTab {...tabProps} />}
          {tab === 'finanzas' && <FinanceTab {...tabProps} />}
          {tab === 'tabla' && <TableTab {...tabProps} />}
        </main>
      )}
      {!game.gameOver && !game.closing && (
        <>
          <ContinueBar game={game} act={act} say={say} onReport={setLive} />
          <BottomNav tab={tab} onTab={setTab} badges={badgesFor(game)} />
        </>
      )}
      {live && <MatchTicker game={game} report={live} onClose={() => setLive(null)} />}
      <NewsDrawer game={game} open={newsOpen} onClose={() => setNewsOpen(false)} />
      <SettingsSheet
        game={game}
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onImport={(g) => {
          setGame(g);
          setSettingsOpen(false);
          say('Partida importada.');
        }}
        onReset={reset}
      />
      {toast && (
        <div role="status" className="fixed left-1/2 top-3 z-50 w-[calc(100%-24px)] max-w-[456px] -translate-x-1/2 rounded-lg border border-[#2C2C2E] bg-[#1C1C1E] px-3 py-2 text-sm shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
