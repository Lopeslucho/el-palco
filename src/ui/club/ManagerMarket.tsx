/**
 * Mercado de DTs (0 scroll a 360×800 y 320×700 con hasta 5 candidatos más el interino): lista compacta de filas
 * elegibles (nivel, nombre, origen, estilo, sueldo y compensación) y, debajo, el detalle del elegido con las
 * consecuencias en libras exactas (compensación, indemnización del DT actual, caja antes → después, sueldo) y sus
 * atributos. Confirmar es solo el botón fijo: nada viene preseleccionado y despedir al DT actual pide un segundo toque.
 */
import { useState, type ReactNode } from 'react';
import { getHirePreview, getManagerMarket, hireManager, userClub, type Game, type HirePreview, type MarketCandidateView } from '../../engine';
import { SelectRow } from '../decisions/DecisionCard';
import { DockButton } from '../shell/ActionDock';
import { COLORS, Pill, Screen, tint, type Act, type Say } from '../kit';
import { fmtExact, fmtExactWeekly, fmtSigned } from '../match/money';
import { Attributes } from '../shell/ManagerPick';
import { Badge, TONE_TEXT, confidenceState, type Tone } from './parts';

/** De dónde viene el candidato: libre (verde), con contrato en otro club (azul) o ídolo del club (ámbar). */
function origin(c: MarketCandidateView): { label: string; hue: string; text: string } {
  if (c.idol) return { label: 'Ídolo del club', hue: COLORS.amber, text: 'text-warn' };
  if (c.clubName) return { label: c.clubName, hue: COLORS.blue, text: 'text-info' };
  return { label: 'Libre', hue: COLORS.green, text: 'text-ok' };
}

/** Fila elegible de 44 px: nivel, nombre y origen · estilo; a la derecha el sueldo semanal y la compensación. */
function MarketRow({ c, selected, disabled, onSelect }: { c: MarketCandidateView; selected: boolean; disabled?: boolean; onSelect: () => void }) {
  const m = c.manager;
  const o = origin(c);
  return (
    <SelectRow compact selected={selected} disabled={disabled} onSelect={onSelect}>
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          role="img"
          aria-label={`Nivel ${c.level}`}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
          style={{ backgroundColor: tint(o.hue, 0.12), boxShadow: `inset 0 0 0 1px ${tint(o.hue, 0.35)}` }}
        >
          <b className="font-display text-[16px] font-extrabold tabular-nums leading-none text-ink">{c.level}</b>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-[17px] font-bold leading-tight text-ink">{m.name}</span>
          <span className="flex min-w-0 items-center gap-1 text-[11px] font-semibold leading-tight">
            <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: o.hue }} />
            <span className={`min-w-0 truncate ${o.text}`}>{o.label}</span>
            <span className="shrink-0 text-mute">· {m.style}</span>
          </span>
        </span>
        <span className="shrink-0 text-right leading-tight tabular-nums">
          <b className="block font-display text-[14px] font-bold text-ink">{fmtExactWeekly(c.wage)}</b>
          <span className={`block text-[11px] font-semibold ${c.fee > 0 ? 'text-warn' : 'text-mute'}`}>{c.fee > 0 ? `Comp. ${fmtExact(c.fee)}` : 'Sin compensación'}</span>
        </span>
      </span>
    </SelectRow>
  );
}

/** Renglón de consecuencia (etiqueta / valor exacto), de 22 px. */
function Line({ label, value, tone }: { label: string; value: string; tone?: Tone }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-2 border-b border-line/70 py-[3px] text-[13px] leading-tight last:border-b-0">
      <span className="min-w-0 truncate text-mute">{label}</span>
      <span className={`shrink-0 text-right font-semibold tabular-nums ${tone ? TONE_TEXT[tone] : 'text-ink'}`}>{value}</span>
    </div>
  );
}

/** Chip chico (11 px) de una consecuencia cualitativa. */
const Chip = ({ tone, children }: { tone: Tone; children: string }) => (
  <span className="[&>span]:px-2 [&>span]:py-0.5 [&>span]:text-[11px]">
    <Badge tone={tone}>{children}</Badge>
  </span>
);

/** Detalle del elegido: atributos y consecuencias exactas antes de pagar. */
function HireDetail({ pv, oldName, armed }: { pv: HirePreview; oldName: string; armed: boolean }) {
  const c = pv.candidate;
  const firing = pv.fireCost > 0;
  const conf = confidenceState(c.manager.confidence);
  const wageDiff = pv.wageAfter - pv.wageBefore;
  return (
    <div className="surface rounded-2xl px-3 py-1.5">
      <Attributes m={c.manager} delay={0} className="mb-1 mt-0.5" />
      <Line label={c.clubName ? `Compensación a ${c.clubName}` : 'Compensación'} value={c.fee > 0 ? fmtExact(-c.fee) : '£0 · libre'} tone={c.fee > 0 ? 'bad' : undefined} />
      {firing && <Line label={`Indemnización a ${oldName}`} value={fmtExact(-pv.fireCost)} tone="bad" />}
      <Line label="Caja" value={`${fmtExact(pv.cashBefore)} → ${fmtExact(pv.cashAfter)}`} tone={pv.belowCap ? 'bad' : undefined} />
      <Line
        label={`Sueldo · ${pv.contractYears} años`}
        value={`${fmtExactWeekly(pv.wageAfter)} (${fmtSigned(wageDiff)})`}
        tone={wageDiff > 0 ? 'warn' : wageDiff < 0 ? 'good' : undefined}
      />
      {armed ? (
        <p className="mt-1 text-[11px] leading-tight text-warn">Segundo paso: confirmá el despido de {oldName} y la contratación. No se puede deshacer. Tocá otro candidato para cancelar.</p>
      ) : (
        <div className="mt-1 flex flex-wrap gap-1">
          {c.idol && <Chip tone="good">La hinchada lo recibe con aplausos</Chip>}
          {pv.endsInterim && <Chip tone="good">Termina el interinato</Chip>}
          <Chip tone={conf.tone}>{`Confianza inicial: ${conf.label.toLowerCase()}`}</Chip>
          <Chip tone={c.patience === 'Impaciente' ? 'warn' : c.patience === 'Paciente' ? 'good' : 'info'}>{c.patience}</Chip>
          {pv.courseLost && <Chip tone="bad">Se pierde la capacitación en curso</Chip>}
          {pv.belowCap && <Chip tone="bad">Caja bajo el tope de deuda: alerta de administración</Chip>}
        </div>
      )}
    </div>
  );
}

/**
 * Mercado de DTs: hasta 5 candidatos con atributos visibles (la cantidad la da el motor). La lista se renueva cada 2
 * semanas (entrar y salir no la cambia). Con interino, una fila más permite confirmarlo con su nivel real.
 */
export function ManagerMarketScreen({
  game,
  act,
  say,
  onBack,
  backLabel = 'DT',
  onHired,
}: {
  game: Game;
  act: Act;
  say: Say;
  onBack: () => void;
  backLabel?: string;
  /** Tras contratar o confirmar al interino (por defecto, vuelve). */
  onHired?: () => void;
}) {
  const [pick, setPick] = useState<string | null>(null);
  const [armed, setArmed] = useState(false);
  const v = getManagerMarket(game);
  const done = onHired ?? onBack;
  const it = v.interim;
  const closing = game.closing !== null;
  const old = userClub(game).manager;
  const select = (id: string) => {
    setPick(id);
    setArmed(false);
  };
  // Una elección que ya no existe (la lista se renovó) no cuenta como elegida.
  const picked = pick === 'interino' ? (it && !closing ? 'interino' : null) : (v.candidates.find((c) => c.id === pick)?.id ?? null);
  const pv = picked && picked !== 'interino' ? getHirePreview(game, picked) : null;
  const firing = (pv?.fireCost ?? 0) > 0;
  const renew = v.renewsIn <= 1 ? 'Se renueva la semana que viene' : `Se renueva en ${v.renewsIn} sem`;
  const go = () => {
    const r = act((g) => hireManager(g, picked === 'interino' ? 'interino' : (pv?.candidate.id ?? '')));
    say(r?.message);
    if (r?.ok) done();
  };
  const confirm = () => {
    if (closing || !picked) return;
    if (picked === 'interino') return go();
    if (!pv || !pv.affordable) return;
    if (firing && !armed) return setArmed(true);
    go();
  };
  let label: ReactNode = closing ? 'Cerrado durante el cierre' : 'Elegí un candidato';
  let disabled = closing || !picked;
  if (picked === 'interino' && it) label = `Confirmar al interino (nivel ${it.level})`;
  else if (pv) {
    disabled = closing || !pv.affordable;
    label = !pv.affordable
      ? 'No alcanza la caja'
      : firing && !armed
        ? 'Despedir y contratar'
        : pv.total > 0
          ? <>Confirmar · <span className="whitespace-nowrap">{fmtExact(pv.total)}</span></>
          : 'Confirmar';
  }
  const note = closing
    ? 'Durante el cierre no se contrata: el mercado se abre en la pretemporada.'
    : it
      ? it.nextSeason
        ? 'El interino arranca la temporada: elegís DT en la pretemporada.'
        : `Desde la Sem ${it.deadline} no se juega sin DT: contratá del mercado o confirmá al interino. ${renew}.`
      : `Contratar implica despedir a ${v.current.name} (${fmtExact(v.fireCost)}). ${renew}.`;
  return (
    <Screen title="Mercado de DTs" onBack={onBack} backLabel={backLabel} dock={<DockButton disabled={disabled} onClick={confirm}>{label}</DockButton>}>
      <div className="space-y-1.5">
        {!it && (
          <div className="flex min-h-[24px] min-w-0 items-center justify-between gap-2 px-0.5 text-xs">
            <span className="min-w-0 truncate text-mute">
              Tu DT <span className="font-semibold text-ink">{v.current.name}</span> · nivel {v.current.level}
            </span>
            <span className="shrink-0 text-mute">{renew}</span>
          </div>
        )}
        <div role="radiogroup" aria-label="Candidatos a DT" className="stagger flex flex-col gap-1">
          {it && (
            <SelectRow compact selected={picked === 'interino'} disabled={closing} onSelect={() => select('interino')}>
              <span className="flex min-w-0 items-center justify-between gap-2">
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold leading-tight text-ink">Confirmar al interino {it.name}</span>
                  <span className="block truncate text-[11px] leading-tight text-mute">Nivel {it.level} · sin compensación</span>
                </span>
                {!it.nextSeason && (
                  <Pill tone={it.penalized ? 'bad' : it.week >= it.graceWeeks ? 'warn' : 'info'}>
                    Sem {Math.max(1, it.week)} de {it.maxWeeks}
                  </Pill>
                )}
              </span>
            </SelectRow>
          )}
          {v.candidates.map((c) => (
            <MarketRow key={c.id} c={c} selected={picked === c.id} disabled={closing} onSelect={() => select(c.id)} />
          ))}
        </div>
        {/* Los detalles se apilan en la misma celda: el alto es el del más largo y nada se mueve al elegir. */}
        <div data-candidate-detail className="grid min-w-0">
          {v.candidates.map((c) => {
            const p = getHirePreview(game, c.id);
            return p ? (
              <div key={c.id} className={`col-start-1 row-start-1 ${picked === c.id ? '' : 'invisible'}`} aria-hidden={picked !== c.id}>
                <HireDetail pv={p} oldName={old.name} armed={armed && picked === c.id} />
              </div>
            ) : null;
          })}
          {it && (
            <p className={`surface col-start-1 row-start-1 rounded-2xl px-3 py-2 text-xs text-mute ${picked === 'interino' ? '' : 'invisible'}`} aria-hidden={picked !== 'interino'}>
              {it.name} sigue como DT con su nivel real ({it.level}): sin compensación ni indemnización.
            </p>
          )}
          {!picked && <p className="col-start-1 row-start-1 px-0.5 text-[11px] leading-snug text-mute">{note}</p>}
        </div>
      </div>
    </Screen>
  );
}
