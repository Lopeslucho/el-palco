import { createCareer, userClub, type Game } from '../../engine';

/** STUB (agente Shell): pantalla de inicio (elegir club/semilla, importar partida). */
export function StartScreen({ onStart }: { onStart: (g: Game) => void; onError: (m: string) => void; toast: string | null }) {
  const seed = Math.floor(Math.random() * 2 ** 31);
  return (
    <main className="mx-auto flex min-h-dvh max-w-[480px] flex-col justify-center gap-3 bg-[#121212] p-4 text-neutral-100">
      <h1 className="font-display text-3xl font-bold uppercase">Chairman XI</h1>
      <button type="button" className="min-h-[44px] rounded-lg bg-emerald-600" onClick={() => onStart(createCareer({ seed }))}>
        Empezar con {userClub(createCareer({ seed })).name}
      </button>
    </main>
  );
}
