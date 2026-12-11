import type { Game } from '../../engine';

/** STUB (agente Shell): pantalla de Game Over con resumen de la carrera. */
export function GameOver({ game, onRestart }: { game: Game; onRestart: () => void }) {
  return (
    <main className="p-4">
      <h1 className="font-display text-2xl font-bold uppercase">Game Over</h1>
      <p>{game.gameOver?.reason}</p>
      <button type="button" className="min-h-[44px]" onClick={onRestart}>
        Nueva partida
      </button>
    </main>
  );
}
