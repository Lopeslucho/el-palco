import { fmtMoney, fmtWeekly, type Crest as CrestData, type InitialManagerCandidate, type InitialManagerProfile, type Manager } from '../../engine';
import { Crest } from '../Crest';
import { COLORS, tint } from '../kit';
import { useEntered } from '../finance/Bars';

/** Color de cada perfil (solo para estilos en línea): verde el que ahorra, azul el estándar, ámbar el caro. */
const HUE: Record<InitialManagerProfile, string> = { Austero: COLORS.green, Equilibrado: COLORS.blue, Exigente: COLORS.amber, Formador: COLORS.green, Veterano: COLORS.blue };
const HUE_TEXT: Record<InitialManagerProfile, string> = { Austero: 'text-ok', Equilibrado: 'text-info', Exigente: 'text-warn', Formador: 'text-ok', Veterano: 'text-info' };

/** Una línea de trade-off por perfil (paciencia y exigencia), sin números. */
const TRADE_OFF: Record<InitialManagerProfile, string> = {
  Austero: 'Paciente: aguanta las malas rachas.',
  Equilibrado: 'Paciencia normal de la división.',
  Exigente: 'Impaciente: pierde la confianza rápido.',
  Formador: 'Joven: forma juveniles, ficha poco.',
  Veterano: 'Muy paciente y confiado; sin techo.',
};

/** Cualidad principal en lenguaje claro: el atributo más alto. */
function mainQuality(m: Manager): string {
  const best = Math.max(m.C, m.M, m.S);
  if (best === m.C) return 'buen entrenador';
  if (best === m.M) return 'maneja bien el grupo';
  return 'buen ojo para fichar';
}

/** Impacto del sueldo contra el estándar de la división (lo que cambia en el gasto semanal). */
function wageImpact(c: InitialManagerCandidate): { text: string; tone: string } {
  if (Math.abs(c.wageDelta) < 0.5) return { text: 'sueldo estándar', tone: 'text-mute' };
  return c.wageDelta < 0
    ? { text: `ahorrás ${fmtMoney(-c.wageDelta)}/sem`, tone: 'text-ok' }
    : { text: `+${fmtMoney(c.wageDelta)}/sem de gasto`, tone: 'text-warn' };
}

/**
 * Barras finas de coaching, manejo de grupo y scouting (1–99); la del atributo fuerte va en tinta, el resto en gris.
 * También la usan las cartas compactas del mercado de DTs (`className` ajusta el margen superior).
 */
export function Attributes({ m, delay, className = 'mt-2.5' }: { m: Pick<Manager, 'C' | 'M' | 'S'>; delay: number; className?: string }) {
  const on = useEntered();
  const best = Math.max(m.C, m.M, m.S);
  const rows: [string, number][] = [
    ['Coaching', m.C],
    ['Grupo', m.M],
    ['Scouting', m.S],
  ];
  return (
    <span className={`grid grid-cols-3 gap-2.5 ${className}`}>
      {rows.map(([label, v], i) => (
        <span key={label} className="block min-w-0">
          <span className="flex items-baseline justify-between gap-1 text-[10px] font-semibold uppercase leading-none tracking-[0.06em] text-mute">
            <span className="truncate">{label}</span>
            <b className={`shrink-0 font-display text-[13px] tabular-nums ${v === best ? 'text-ink' : 'text-mute'}`}>{v}</b>
          </span>
          <span className="relative mt-1 block h-1 overflow-hidden rounded-full bg-bg">
            <span
              className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 ease-out-soft ${v === best ? 'bg-ink' : 'bg-dim'}`}
              style={{ width: on ? `${Math.min(100, Math.max(2, v))}%` : 0, transitionDelay: `${delay + i * 50}ms` }}
            />
          </span>
        </span>
      ))}
    </span>
  );
}

/** Carta de un candidato: perfil, nombre, nivel como insignia, atributos, sueldo y su trade-off. Un toque lo firma. */
function CandidateCard({ c, index, onPick }: { c: InitialManagerCandidate; index: number; onPick: () => void }) {
  const m = c.manager;
  const hue = HUE[c.profile];
  const impact = wageImpact(c);
  return (
    <button
      type="button"
      onClick={onPick}
      aria-label={`Firmar a ${m.name}, ${c.profile}`}
      className="surface relative block min-h-[44px] w-full min-w-0 overflow-hidden rounded-2xl p-3 text-left narrow:py-2 active:border-accent/50 active:bg-raised"
    >
      {/* Luz del perfil en la esquina y filete superior: cada carta tiene su color sin pintar el fondo entero. */}
      <span aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: `radial-gradient(90% 80% at 100% 0%, ${tint(hue, 0.13)}, transparent 65%)` }} />
      <span aria-hidden className="absolute inset-x-4 top-0 h-px" style={{ backgroundImage: `linear-gradient(90deg, transparent, ${tint(hue, 0.7)}, transparent)` }} />
      <span className="relative flex min-w-0 items-start gap-3">
        <span className="min-w-0 flex-1">
          <span className={`flex items-center gap-1.5 text-[11px] font-bold uppercase leading-none tracking-[0.14em] ${HUE_TEXT[c.profile]}`}>
            <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: hue }} />
            {c.profile}
          </span>
          <span className="mt-1 block truncate font-display text-[22px] font-bold narrow:text-[19px] leading-tight text-ink">{m.name}</span>
          <span className="block truncate text-xs leading-tight text-mute">
            {m.style} · {mainQuality(m)}
          </span>
        </span>
        <span
          className="flex h-[52px] w-12 shrink-0 narrow:h-[46px] animate-pop flex-col items-center justify-center rounded-xl leading-none"
          style={{ backgroundColor: tint(hue, 0.12), boxShadow: `inset 0 0 0 1px ${tint(hue, 0.35)}`, animationDelay: `${120 + index * 60}ms` }}
        >
          <b className="font-display text-[26px] font-extrabold tabular-nums text-ink">{c.rating}</b>
          <span className="mt-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-mute">Nivel</span>
        </span>
      </span>
      <span className="relative block">
        <Attributes m={m} delay={160 + index * 60} />
      </span>
      <span className="relative mt-2.5 flex min-w-0 items-center gap-2 border-t border-line/70 pt-2 narrow:mt-2 narrow:pt-1.5">
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <b className="shrink-0 font-display text-lg leading-none tabular-nums text-ink">{fmtWeekly(c.wage)}</b>
          <span className={`min-w-0 truncate text-xs font-semibold tabular-nums ${impact.tone}`}>{impact.text}</span>
        </span>
        <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-raised text-mute ring-1 ring-inset ring-line">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="m9 5 7 7-7 7" />
          </svg>
        </span>
      </span>
      <span className="relative mt-1 block truncate text-xs text-mute">{TRADE_OFF[c.profile]}</span>
    </button>
  );
}

/** Elegir el primer DT: 3 cartas de candidatos; un toque firma al candidato y empieza la carrera. */
export function ManagerPick({
  candidates,
  onBack,
  onPick,
  club,
}: {
  candidates: InitialManagerCandidate[];
  onBack: () => void;
  onPick: (c: InitialManagerCandidate) => void;
  /** Club que se está creando (escudo y nombre en la cabecera). */
  club?: { name: string; crest: CrestData };
}) {
  return (
    <>
      <div className="flex min-w-0 animate-enter items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="-ml-2 flex min-h-[44px] min-w-[44px] shrink-0 items-center gap-1 rounded-xl px-2 text-sm font-semibold text-accent active:bg-white/10"
        >
          <span aria-hidden>←</span>
          <span>Volver</span>
        </button>
        {club && (
          <span className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 truncate text-right text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">{club.name}</span>
            <Crest crest={club.crest} size={28} />
          </span>
        )}
      </div>
      <div className="min-w-0 animate-enter-up">
        <h1 className="font-display text-[28px] font-extrabold uppercase leading-none tracking-tight text-ink narrow:text-[24px]">Elegí tu primer DT</h1>
        <p className="mt-1 text-xs text-mute">Sin prima de fichaje. Tocá uno para firmarlo y empezar.</p>
      </div>
      <ul className="stagger flex flex-col gap-2.5 narrow:gap-2">
        {candidates.map((c, i) => (
          <li key={c.profile}>
            <CandidateCard c={c} index={i} onPick={() => onPick(c)} />
          </li>
        ))}
      </ul>
    </>
  );
}
