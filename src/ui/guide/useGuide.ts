import { useCallback, useEffect, useState } from 'react';
import type { Game } from '../../engine';
import { loadGuide, onGuideChange, saveGuide } from '../storage';
import { markSeen, resetTips, type GuideState } from './tips';

/** Estado de la guía de esta carrera (lo visto y el interruptor), sincronizado entre pantallas. */
export function useGuide(game: Pick<Game, 'seed' | 'userId'>) {
  const [state, setState] = useState<GuideState>(() => loadGuide(game));
  useEffect(() => {
    const sync = () => setState(loadGuide(game));
    sync();
    return onGuideChange(sync);
  }, [game.seed, game.userId]); // eslint-disable-line react-hooks/exhaustive-deps
  const update = useCallback(
    (fn: (s: GuideState) => GuideState) => {
      const next = fn(loadGuide(game));
      setState(next);
      saveGuide(game, next);
    },
    [game.seed, game.userId], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return {
    state,
    see: (key: string) => update((s) => markSeen(s, key)),
    setEnabled: (enabled: boolean) => update((s) => ({ ...s, enabled })),
    reset: () => update(resetTips),
  };
}
