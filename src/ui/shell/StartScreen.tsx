import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  LOWEST_TIER,
  TIERS,
  TIER_LIST,
  createCareer,
  fmtMoney,
  initialManagerCandidatesOf,
  teamOvr,
  userClub,
  type ClubCustomIdentity,
  type Game,
  type InitialManagerCandidate,
  type Tier,
} from '../../engine';
import { Crest } from '../Crest';
import { Btn, Stat, tint } from '../kit';
import { ManagerPick } from './ManagerPick';
import { CLUB_PALETTE, NAME_MAX, cleanName, deriveCode, deriveShort } from './clubIdentity';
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
function newCareer(seed: number, tier: Tier, identity?: ClubCustomIdentity, initialManager?: InitialManagerCandidate): Game {
  const base = tier === LOWEST_TIER ? { seed } : { seed, tier };
  return createCareer({ ...base, ...(identity ? { identity } : {}), ...(initialManager ? { initialManager } : {}) });
}

type Slot = 'primary' | 'secondary';
/** Personalización de la portada: cada campo queda fijo solo si el usuario lo tocó. */
interface Custom {
  name?: string;
  primary?: string;
  secondary?: string;
}

const paletteName = (hex: string) => CLUB_PALETTE.find((c) => c.hex === hex)?.name ?? 'Color propio';


function ColorButton({ slot, color, onOpen }: { slot: Slot; color: string; onOpen: (s: Slot) => void }) {
  const label = slot === 'primary' ? 'Primario' : 'Secundario';
  return (
    <button
      type="button"
      onClick={() => onOpen(slot)}
      aria-label={`Color ${label.toLowerCase()}: ${paletteName(color)}. Cambiar`}
      className="flex min-h-[44px] min-w-0 items-center gap-2 rounded-lg border border-white/15 bg-black/25 px-2 text-xs font-semibold text-[#F5F5F7] active:bg-white/10"
    >
      <span aria-hidden className="h-6 w-6 shrink-0 rounded-full border-2 border-white/40" style={{ backgroundColor: color }} />
      <span className="truncate">{label}</span>
    </button>
  );
}

function ColorSheet({ slot, current, other, onPick, onClose }: { slot: Slot; current: string; other: string; onPick: (hex: string) => void; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const title = slot === 'primary' ? 'Color primario' : 'Color secundario';
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[480px] rounded-t-2xl border-t border-[#2C2C2E] bg-[#1C1C1E] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3"
      >
        <div className="mb-2">
          <h2 className="font-display text-lg font-bold uppercase leading-tight">{title}</h2>
          <p className="text-xs text-[#A1A1AA]">Si elegís el color del otro lado, se intercambian.</p>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {CLUB_PALETTE.map((c) => {
            const active = c.hex === current;
            const isOther = c.hex === other;
            return (
              <button
                key={c.hex}
                type="button"
                aria-pressed={active}
                aria-label={isOther ? `${c.name} (intercambia con el otro color)` : c.name}
                title={c.name}
                onClick={() => onPick(c.hex)}
                className={`flex aspect-square min-h-[44px] min-w-0 items-center justify-center rounded-lg border-2 ${active ? 'border-[#10B981]' : 'border-[#2C2C2E]'}`}
              >
                <span
                  aria-hidden
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-white/40 text-[11px] font-bold"
                  style={{ backgroundColor: c.hex, color: c.hex === '#FFFFFF' || c.hex === '#FFD200' || c.hex === '#6CC24A' || c.hex === '#6CABDD' ? '#121212' : '#F5F5F7' }}
                >
                  {active ? '✓' : isOther ? '⇄' : ''}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-3">
          <Btn full tone="ghost" onClick={onClose}>
            Cancelar
          </Btn>
        </div>
      </div>
    </div>
  );
}

/** Pantalla de inicio: sorteo del club, nombre y colores propios, división inicial y empezar. */
export function StartScreen({ onStart, toast }: { onStart: (g: Game) => void; toast: string | null }) {
  const [seed, setSeed] = useState(randomSeed);
  const [tier, setTier] = useState<Tier>(LOWEST_TIER);
  const [custom, setCustom] = useState<Custom>({});
  const [sheet, setSheet] = useState<Slot | null>(null);
  const [pickingDt, setPickingDt] = useState(false);
  const preview = useMemo(() => newCareer(seed, tier), [seed, tier]);
  const candidates = useMemo(() => initialManagerCandidatesOf(preview), [preview]);
  const club = userClub(preview);

  const nameEdited = custom.name !== undefined;
  const name = (nameEdited ? cleanName(custom.name ?? '') : '') || club.name;
  const primary = custom.primary ?? club.primary;
  const secondary = custom.secondary ?? club.secondary;
  const code = nameEdited ? deriveCode(name) || club.crest.initials : club.crest.initials;
  const crest = { ...club.crest, primary, secondary, initials: code };
  const edited = nameEdited || custom.primary !== undefined || custom.secondary !== undefined;
  const identity: ClubCustomIdentity | undefined = edited
    ? {
        clubName: name,
        shortName: nameEdited ? deriveShort(name) : (club.displayName ?? club.name),
        code,
        primaryColor: primary,
        secondaryColor: secondary,
      }
    : undefined;

  const pick = (hex: string) => {
    if (!sheet) return;
    const mine = sheet === 'primary' ? primary : secondary;
    const other = sheet === 'primary' ? secondary : primary;
    const swapOther = hex === other ? mine : other;
    setCustom((c) => (sheet === 'primary' ? { ...c, primary: hex, secondary: swapOther } : { ...c, secondary: hex, primary: swapOther }));
    setSheet(null);
  };

  const nameValue = custom.name ?? club.name;
  const nameSize = nameValue.length <= 14 ? 'text-2xl' : nameValue.length <= 19 ? 'text-xl' : 'text-lg';
  const nameRef = useRef<HTMLTextAreaElement>(null);
  // El campo crece a 2 líneas con nombres largos, sin scroll interno ni horizontal.
  useLayoutEffect(() => {
    const el = nameRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [nameValue, nameSize]);

  const shell = 'mx-auto flex min-h-[100vh] supports-[height:100dvh]:min-h-dvh w-full max-w-[480px] flex-col justify-center gap-3 overflow-x-hidden bg-[#121212] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-[max(16px,env(safe-area-inset-top))] text-[#F5F5F7] tabular-nums';
  const bg = { backgroundImage: `linear-gradient(180deg, ${tint(primary, 0.18)}, transparent 320px)` };

  if (pickingDt)
    return (
      <main className={shell} style={bg}>
        <ManagerPick candidates={candidates} onBack={() => setPickingDt(false)} onPick={(c) => onStart(newCareer(seed, tier, identity, c))} />
      </main>
    );

  return (
    <main
      className="mx-auto flex min-h-[100vh] supports-[height:100dvh]:min-h-dvh w-full max-w-[480px] flex-col justify-center gap-3 overflow-x-hidden bg-[#121212] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-[max(16px,env(safe-area-inset-top))] text-[#F5F5F7] tabular-nums"
      style={{ backgroundImage: `linear-gradient(180deg, ${tint(primary, 0.18)}, transparent 320px)` }}
    >
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#10B981]">Simulador de presidencia</p>
        <h1 className="whitespace-nowrap font-display text-[clamp(2.25rem,12vw,3rem)] font-bold uppercase leading-none tracking-tight">Chairman XI</h1>
      </div>

      <section aria-label="Tu club" className="overflow-hidden rounded-xl border border-[#2C2C2E] bg-[#1C1C1E]">
        <div className="p-3" style={{ background: `linear-gradient(135deg, ${tint(primary, 0.2)}, ${tint(secondary, 0.06)})` }}>
          <div className="flex items-start gap-3">
            <div className="shrink-0">
              <Crest crest={crest} size={72} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-baseline gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                <label htmlFor="club-name" className="shrink-0">
                  Tu club
                </label>
                <span className="truncate">
                  · {TIERS[club.tier].code} · {TIERS[club.tier].name}
                </span>
              </div>
              <div className="relative">
                <textarea
                  ref={nameRef}
                  id="club-name"
                  rows={1}
                  value={nameValue}
                  maxLength={NAME_MAX}
                  placeholder={club.name}
                  autoComplete="off"
                  spellCheck={false}
                  enterKeyHint="done"
                  onChange={(e) => setCustom((c) => ({ ...c, name: e.target.value.replace(/\n/g, ' ') }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.currentTarget.blur();
                    }
                  }}
                  className={`block min-h-[44px] w-full min-w-0 resize-none overflow-hidden border-b border-dashed border-white/30 bg-transparent py-1 pr-7 font-display font-bold uppercase leading-tight text-[#F5F5F7] outline-none [overflow-wrap:anywhere] placeholder:text-[#A1A1AA] focus:border-solid focus:border-[#10B981] ${nameSize}`}
                />
                <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute right-1 top-1/2 h-4 w-4 -translate-y-1/2 fill-[#A1A1AA]">
                  <path d="M13.6 2.6a2 2 0 0 1 2.8 0l1 1a2 2 0 0 1 0 2.8l-9.7 9.7-4.2 1.1 1.1-4.2 9-9.4Zm-8 10.6-.5 1.7 1.7-.5 8.6-8.6-1.2-1.2-8.6 8.6Z" />
                </svg>
              </div>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <ColorButton slot="primary" color={primary} onOpen={setSheet} />
            <ColorButton slot="secondary" color={secondary} onOpen={setSheet} />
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
      </fieldset>

      <Btn tone="primary" full onClick={() => setPickingDt(true)}>
        <span className="block truncate">Empezar con {name}</span>
      </Btn>

      <p className="text-center text-[11px] text-[#A1A1AA] tabular-nums">Semilla {seed}</p>

      {sheet && (
        <ColorSheet
          slot={sheet}
          current={sheet === 'primary' ? primary : secondary}
          other={sheet === 'primary' ? secondary : primary}
          onPick={pick}
          onClose={() => setSheet(null)}
        />
      )}

      {toast && (
        <div role="status" className="fixed inset-x-0 top-3 z-50 mx-auto w-[calc(100%-24px)] max-w-[456px] rounded-lg border border-[#2C2C2E] bg-[#1C1C1E] px-3 py-2 text-sm text-[#F59E0B] shadow-lg">
          {toast}
        </div>
      )}
    </main>
  );
}
