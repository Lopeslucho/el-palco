import { fmtMoney, fmtWeekly, type Crest as CrestData, type InitialManagerCandidate, type InitialManagerProfile, type Manager } from '../../engine';
import { useState } from 'react';
import { Crest } from '../Crest';
import { SelectRow } from '../decisions/DecisionCard';
import { DockButton } from './ActionDock';
import { COLORS, tint } from '../kit';
import { useEntered } from '../finance/Bars';

/** Color de cada perfil (solo para estilos en línea): verde el que ahorra, azul el estándar, ámbar el caro. */
const HUE: Partial<Record<InitialManagerProfile, string>> = { Austero: COLORS.green, Equilibrado: COLORS.blue, Exigente: COLORS.amber };
const HUE_TEXT: Partial<Record<InitialManagerProfile, string>> = { Austero: 'text-ok', Equilibrado: 'text-info', Exigente: 'text-warn' };

/** Una línea de trade-off por perfil (paciencia y exigencia), sin números. */
const TRADE_OFF: Partial<Record<InitialManagerProfile, string>> = {
  Austero: 'Paciente: aguanta las malas rachas.',
  Equilibrado: 'Paciencia normal de la división.',
  Exigente: 'Impaciente: pierde la confianza rápido.',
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

/** Color del candidato: el del perfil conocido; si el motor suma perfiles nuevos, por sueldo (ahorra → verde, caro → ámbar). */
function hueOf(c: InitialManagerCandidate): { hue: string; text: string } {
  const known = HUE[c.profile];
  if (known) return { hue: known, text: HUE_TEXT[c.profile] ?? 'text-info' };
  if (Math.abs(c.wageDelta) < 0.5) return { hue: COLORS.blue, text: 'text-info' };
  return c.wageDelta < 0 ? { hue: COLORS.green, text: 'text-ok' } : { hue: COLORS.amber, text: 'text-warn' };
}

/** Fila elegible de 52 px: nivel, nombre, perfil y sueldo semanal. Tocarla elige; confirmar es solo el botón fijo. */
function CandidateRow({ c, selected, onSelect }: { c: InitialManagerCandidate; selected: boolean; onSelect: () => void }) {
  const { hue, text } = hueOf(c);
  return (
    <SelectRow selected={selected} onSelect={onSelect} className="!min-h-[52px] !py-1">
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          role="img"
          aria-label={`Nivel ${c.rating}`}
          className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-lg leading-none"
          style={{ backgroundColor: tint(hue, 0.12), boxShadow: `inset 0 0 0 1px ${tint(hue, 0.35)}` }}
        >
          <b className="font-display text-[18px] font-extrabold tabular-nums text-ink">{c.rating}</b>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-[18px] font-bold leading-tight text-ink">{c.manager.name}</span>
          <span className={`flex items-center gap-1.5 text-[11px] font-bold uppercase leading-tight tracking-[0.1em] ${text}`}>
            <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: hue }} />
            <span className="truncate">{c.profile}</span>
            <span className="min-w-0 shrink-0 font-semibold normal-case tracking-normal text-mute">· {c.manager.style}</span>
          </span>
        </span>
        <span className="shrink-0 text-right font-display text-[15px] font-bold leading-tight tabular-nums text-ink">{fmtWeekly(c.wage)}</span>
      </span>
    </SelectRow>
  );
}

/** Detalle del candidato elegido: estilo, atributos, diferencia de sueldo y paciencia. */
function CandidateDetail({ c }: { c: InitialManagerCandidate }) {
  const m = c.manager;
  const { hue, text } = hueOf(c);
  const impact = wageImpact(c);
  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-card px-3 py-2.5 narrow:py-2">
      <span aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: `radial-gradient(90% 80% at 100% 0%, ${tint(hue, 0.13)}, transparent 65%)` }} />
      <span className={`relative block truncate text-[11px] font-bold uppercase leading-tight tracking-[0.12em] ${text}`}>
        {c.profile} <span className="font-semibold normal-case tracking-normal text-mute">· Nivel {c.rating} · {m.style} · {mainQuality(m)}</span>
      </span>
      <span className="relative block">
        <Attributes m={m} delay={0} className="mt-2" />
      </span>
      <span className="relative mt-2 flex min-w-0 items-baseline gap-2 text-xs">
        <b className="shrink-0 font-display text-base leading-none tabular-nums text-ink">{fmtWeekly(c.wage)}</b>
        <span className={`min-w-0 truncate font-semibold tabular-nums ${impact.tone}`}>{impact.text}</span>
      </span>
      <span className="relative mt-0.5 block truncate text-xs text-mute">{TRADE_OFF[c.profile] ?? ''}</span>
    </div>
  );
}

/**
 * Elegir el primer DT: lista compacta de 3–5 candidatos (la cantidad la da el motor), el detalle del elegido debajo y
 * «Firmar a …» en el botón fijo. Nada preseleccionado: tocar una fila solo elige.
 */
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
  const [sel, setSel] = useState<number | null>(null);
  const chosen = sel !== null ? (candidates[sel] ?? null) : null;
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3 narrow:gap-2">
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
        <p className="mt-1 text-xs text-mute">Sin prima de fichaje. Elegí uno y firmalo abajo.</p>
      </div>
      <div role="radiogroup" aria-label="Candidatos a DT" className="stagger flex flex-col gap-1.5">
        {candidates.map((c, i) => (
          <CandidateRow key={`${c.profile}-${c.manager.name}`} c={c} selected={sel === i} onSelect={() => setSel(i)} />
        ))}
      </div>
      {/* Todos los detalles se apilan en la misma celda: el alto es el del más largo y nada se mueve al elegir. */}
      <div data-candidate-detail className="grid min-w-0">
        {candidates.map((c, i) => (
          <div key={`${c.profile}-${c.manager.name}`} className={`col-start-1 row-start-1 ${sel === i ? '' : 'invisible'}`} aria-hidden={sel !== i}>
            <CandidateDetail c={c} />
          </div>
        ))}
        {chosen === null && (
          <p className="col-start-1 row-start-1 px-1 text-xs text-mute">Tocá un candidato para ver su estilo, sus atributos y cuánto cambia el sueldo.</p>
        )}
      </div>
      <div className="mt-auto min-w-0">
        <DockButton disabled={!chosen} onClick={() => chosen && onPick(chosen)}>
          {chosen ? `Firmar a ${chosen.manager.name}` : 'Elegí un candidato'}
        </DockButton>
      </div>
    </div>
  );
}
