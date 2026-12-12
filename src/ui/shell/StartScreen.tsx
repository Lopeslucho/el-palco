import { useMemo, useRef, useState } from 'react';
import { LOWEST_TIER, TIERS, TIER_LIST, createCareer, fmtMoney, teamOvr, userClub, type Game, type Tier } from '../../engine';
import { Crest } from '../Crest';
import { Btn, Stat, tint } from '../kit';
import { importGame } from '../storage';
import { fmtInt } from './format';

/** Semilla nueva para sortear el mundo (el azar del juego vive en el motor; esto solo elige la semilla). */
function randomSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

/** De abajo hacia arriba: N6 → N1. */
const TIER_CHOICES: readonly Tier[] = [...TIER_LIST].sort((a, b) => b - a);

/**
 * Crea la carrera. En la división más baja no se pasa `tier`, para respetar el plantel propio del club
 * sorteado (con `tier`, el motor le da el plantel promedio de esa división).
 */
function newCareer(seed: number, tier: Tier): Game {
  return createCareer(tier === LOWEST_TIER ? { seed } : { seed, tier });
}

function Swatch({ color, label }: { color: string; label: string }) {
  return <span aria-label={label} title={label} className="inline-block h-4 w-4 rounded-full border border-white/30" style={{ backgroundColor: color }} />;
}

/** Pantalla de inicio: sorteo del club, división inicial, empezar o importar una partida. */
export function StartScreen({ onStart, onError, toast }: { onStart: (g: Game) => void; onError: (m: string) => void; toast: string | null }) {
  const [seed, setSeed] = useState(randomSeed);
  const [tier, setTier] = useState<Tier>(LOWEST_TIER);
  const preview = useMemo(() => newCareer(seed, tier), [seed, tier]);
  const club = userClub(preview);
  const file = useRef<HTMLInputElement>(null);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    try {
      onStart(await importGame(f));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'No se pudo importar el archivo.');
    } finally {
      if (file.current) file.current.value = '';
    }
  };

  return (
    <main
      className="mx-auto flex min-h-[100vh] supports-[height:100dvh]:min-h-dvh w-full max-w-[480px] flex-col justify-center gap-4 overflow-x-hidden bg-[#121212] px-4 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(24px,env(safe-area-inset-top))] text-[#F5F5F7] tabular-nums"
      style={{ backgroundImage: `linear-gradient(180deg, ${tint(club.primary, 0.18)}, transparent 320px)` }}
    >
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#10B981]">Simulador de presidencia</p>
        <h1 className="font-display text-5xl font-bold uppercase leading-none tracking-tight">Chairman XI</h1>
        <p className="mt-2 text-sm text-[#A1A1AA]">Sos el presidente. El DT ficha, vos decidís. Del amateurismo a la Premier League.</p>
      </div>

      <section aria-label="Tu club" className="overflow-hidden rounded-xl border border-[#2C2C2E] bg-[#1C1C1E]">
        <div className="flex items-center gap-3 p-3" style={{ background: `linear-gradient(135deg, ${tint(club.primary, 0.2)}, ${tint(club.secondary, 0.06)})` }}>
          <div className="shrink-0">
            <Crest crest={club.crest} size={72} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Tu club</div>
            <h2 className="font-display text-2xl font-bold uppercase leading-tight [overflow-wrap:anywhere]">{club.name}</h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#A1A1AA]">
              <span className="truncate">
                {TIERS[club.tier].code} · {TIERS[club.tier].name}
              </span>
              <span className="flex items-center gap-1">
                <Swatch color={club.primary} label="Color principal" />
                <Swatch color={club.secondary} label="Color secundario" />
              </span>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1.5 p-3 pt-2">
          <Stat label="OVR del equipo" value={teamOvr(club).toFixed(1)} sub={`Rango ${TIERS[club.tier].ovrMin}–${TIERS[club.tier].ovrMax}`} />
          <Stat label="Hinchada" value={fmtInt(club.fanbase)} sub="socios e hinchas" />
          <Stat label="Caja inicial" value={fmtMoney(club.balance)} />
          <Stat label="Estadio" value={fmtInt(club.stadium.capacity)} sub="lugares" />
        </div>
      </section>

      <Btn full onClick={() => setSeed(randomSeed())}>
        ↻ Otro club
      </Btn>

      <fieldset className="min-w-0">
        <legend className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">División inicial</legend>
        <div className="grid grid-cols-6 gap-1">
          {TIER_CHOICES.map((t) => {
            const active = tier === t;
            return (
              <button
                key={t}
                type="button"
                aria-pressed={active}
                aria-label={TIERS[t].name}
                onClick={() => setTier(t)}
                className={`min-h-[44px] min-w-0 rounded-lg border font-display text-sm font-bold tabular-nums ${
                  active ? 'border-[#10B981] bg-[#10B981]/15 text-[#F5F5F7]' : 'border-[#2C2C2E] bg-[#1C1C1E] text-[#A1A1AA]'
                }`}
              >
                {TIERS[t].code}
              </button>
            );
          })}
        </div>
        <p className="mt-1 text-xs text-[#A1A1AA]">
          {tier === LOWEST_TIER
            ? 'Carrera clásica: arrancás desde abajo. Si descendés de la Regional Amateur, el club queda desafiliado.'
            : `Arranque rápido en la ${TIERS[tier].name}: plantel promedio de la división.`}
        </p>
      </fieldset>

      <div className="space-y-2">
        <Btn tone="primary" full onClick={() => onStart(newCareer(seed, tier))}>
          <span className="block truncate">Empezar con {club.name}</span>
        </Btn>
        <Btn tone="ghost" full onClick={() => file.current?.click()}>
          Importar partida (JSON)
        </Btn>
        <input ref={file} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
      </div>

      <p className="text-center text-[11px] text-[#A1A1AA] tabular-nums">Semilla {seed}</p>

      {toast && (
        <div role="status" className="fixed inset-x-0 top-3 z-50 mx-auto w-[calc(100%-24px)] max-w-[456px] rounded-lg border border-[#2C2C2E] bg-[#1C1C1E] px-3 py-2 text-sm text-[#F59E0B] shadow-lg">
          {toast}
        </div>
      )}
    </main>
  );
}
