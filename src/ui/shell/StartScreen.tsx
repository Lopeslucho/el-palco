import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  LOWEST_TIER,
  TIERS,
  TIER_LIST,
  createCareer,
  fmtDecimal,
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
import { FitText } from '../FitText';
import { tierVariants } from '../clubLabel';
import { Btn, Stat, tint } from '../kit';
import { ManagerPick } from './ManagerPick';
import { PrimaryAction } from './PrimaryAction';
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
      className="flex min-h-[44px] min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-bg/40 px-2 text-xs font-semibold text-ink backdrop-blur active:bg-white/10"
    >
      <span aria-hidden className="h-6 w-6 shrink-0 rounded-full border-2 border-white/40 shadow-md" style={{ backgroundColor: color }} />
      <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      <span aria-hidden className="shrink-0 pr-0.5 text-[10px] text-mute">▾</span>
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
    <div className="fixed inset-0 z-40 flex animate-enter items-end justify-center bg-bg/70 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="surface w-full max-w-[480px] animate-enter-up rounded-t-3xl border-b-0 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-2.5"
      >
        <span aria-hidden className="mx-auto mb-2.5 block h-1 w-10 rounded-full bg-line" />
        <div className="mb-3">
          <h2 className="font-display text-xl font-bold uppercase leading-tight tracking-wide">{title}</h2>
          <p className="text-xs text-mute">Si elegís el color del otro lado, se intercambian.</p>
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
                className={`flex aspect-square min-h-[44px] min-w-0 items-center justify-center rounded-xl border-2 ${active ? 'border-accent bg-accent/10' : 'border-line bg-bg/40 active:bg-raised'}`}
              >
                <span
                  aria-hidden
                  className={`flex h-7 w-7 items-center justify-center rounded-full border border-white/40 text-[11px] font-bold shadow-md ${active ? 'animate-pop' : ''}`}
                  style={{ backgroundColor: c.hex, color: c.hex === '#FFFFFF' || c.hex === '#FFD200' || c.hex === '#6CC24A' || c.hex === '#6CABDD' ? '#0A0E14' : '#F3F6FA' }}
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

  // Si el nombre completo no entra en el botón, va el corto (el que usan tablas y marcador).
  const startLabel = identity?.shortName ?? club.displayName ?? club.name;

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

  const shell = 'mx-auto flex min-h-[100vh] supports-[height:100dvh]:min-h-dvh w-full max-w-[480px] flex-col justify-center gap-3 overflow-x-hidden bg-bg px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-[max(16px,env(safe-area-inset-top))] text-ink tabular-nums';
  // Luz de estadio teñida con el color elegido: cambia en vivo al tocar la paleta.
  const bg = { backgroundImage: `radial-gradient(130% 55% at 50% 0%, ${tint(primary, 0.24)}, transparent 70%)` };

  if (pickingDt)
    return (
      <main className={shell} style={bg}>
        <ManagerPick
          candidates={candidates}
          club={{ name, crest }}
          onBack={() => setPickingDt(false)}
          onPick={(c) => onStart(newCareer(seed, tier, identity, c))}
        />
      </main>
    );

  return (
    <>
      <main className={`stagger ${shell}`} style={bg}>
        <div>
          <p className="label tracking-[0.24em]">Simulador de presidencia</p>
          <h1 className="whitespace-nowrap bg-gradient-to-b from-ink to-mute bg-clip-text pb-1 font-display text-[clamp(2.5rem,13vw,3.25rem)] font-extrabold uppercase leading-[0.9] tracking-tight text-transparent">
            Chairman XI
          </h1>
        </div>

        <section aria-label="Tu club" className="surface overflow-hidden rounded-2xl">
          <div className="p-3.5" style={{ background: `linear-gradient(135deg, ${tint(primary, 0.26)}, ${tint(secondary, 0.06)} 70%)` }}>
            <div className="flex items-start gap-3">
              <div key={`${primary}${secondary}${code}${seed}`} className="shrink-0 animate-pop" style={{ filter: `drop-shadow(0 8px 18px ${tint(primary, 0.45)})` }}>
                <Crest crest={crest} size={72} />
              </div>
              <div className="min-w-0 flex-1">
                <label htmlFor="club-name" className="sr-only">
                  Tu club
                </label>
                {/* «Tu club · N6 · National League North/South» si entra; si no, la división abreviada sin cortes. */}
                <FitText className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute" variants={tierVariants(club.tier, 'Tu club')} />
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
                    className={`block min-h-[44px] w-full min-w-0 resize-none overflow-hidden border-b border-dashed border-white/30 bg-transparent py-1 pr-7 font-display font-bold uppercase leading-tight text-ink outline-none [overflow-wrap:anywhere] placeholder:text-mute focus:border-solid focus:border-accent ${nameSize}`}
                  />
                  <svg aria-hidden viewBox="0 0 20 20" className="pointer-events-none absolute right-1 top-1/2 h-4 w-4 -translate-y-1/2 fill-mute">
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
          <div className="grid grid-cols-2 gap-1.5 p-3.5 pt-2.5">
            <Stat label="OVR del equipo" value={fmtDecimal(teamOvr(club))} sub={`Rango ${TIERS[club.tier].ovrMin}–${TIERS[club.tier].ovrMax}`} />
            <Stat label="Hinchada" value={fmtInt(club.fanbase)} sub="socios e hinchas" />
            <Stat label="Caja inicial" value={fmtMoney(club.balance)} />
            <Stat label="Estadio" value={fmtInt(club.stadium.capacity)} sub="lugares" />
          </div>
        </section>

        <Btn full onClick={() => setSeed(randomSeed())}>
          ↻ Otro club
        </Btn>

        <fieldset className="min-w-0">
          <legend className="label mb-1.5">División inicial</legend>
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
                  className={`min-h-[44px] min-w-0 rounded-xl border font-display text-base font-bold tracking-wide tabular-nums ${
                    active ? 'border-accent/60 bg-accent/15 text-accent' : 'border-line bg-card text-mute active:bg-raised'
                  }`}
                >
                  {TIERS[t].code}
                </button>
              );
            })}
          </div>
        </fieldset>

        <PrimaryAction tall onClick={() => setPickingDt(true)} ariaLabel={`Empezar con ${name}`}>
          <FitText variants={[{ text: `Empezar con ${name}` }, { text: `Empezar con ${startLabel}` }]} />
        </PrimaryAction>

        <p className="text-center text-[11px] text-dim tabular-nums">Semilla {seed}</p>
      </main>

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
        <div role="status" className="fixed inset-x-0 top-3 z-50 mx-auto w-[calc(100%-24px)] max-w-[456px] animate-enter-up rounded-xl border border-warn/40 bg-raised/95 px-3 py-2.5 text-sm text-warn shadow-xl shadow-black/40 backdrop-blur">
          {toast}
        </div>
      )}
    </>
  );
}
