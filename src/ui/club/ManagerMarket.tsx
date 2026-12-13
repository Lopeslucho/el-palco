/**
 * Mercado de DTs (0 scroll a 320×700 con 4 candidatos): cartas compactas con nivel, coaching / grupo / scouting,
 * estilo, paciencia, sueldo semanal exacto y compensación a su club. Un toque abre la confirmación con todas las
 * consecuencias en libras exactas (compensación, indemnización del DT actual, caja antes → después, sueldo).
 */
import { useState } from 'react';
import { getHirePreview, getManagerMarket, hireManager, userClub, type Game, type MarketCandidateView } from '../../engine';
import { Btn, COLORS, Pill, Screen, tint, type Act, type Say } from '../kit';
import { fmtExact, fmtExactWeekly, fmtSigned } from '../match/money';
import { Attributes } from '../shell/ManagerPick';
import { Badge, KV, confidenceState } from './parts';

const PATIENCE_TEXT: Record<MarketCandidateView['patience'], string> = { Paciente: 'text-ok', Normal: 'text-mute', Impaciente: 'text-warn' };

/** De dónde viene el candidato: libre (verde), con contrato en otro club (azul) o ídolo del club (ámbar). */
function origin(c: MarketCandidateView): { label: string; hue: string; text: string } {
  if (c.idol) return { label: 'Ídolo del club', hue: COLORS.amber, text: 'text-warn' };
  if (c.clubName) return { label: c.clubName, hue: COLORS.blue, text: 'text-info' };
  return { label: 'Libre', hue: COLORS.green, text: 'text-ok' };
}

/** Carta compacta de un candidato (≈100 px de alto): entran 4 sin desplazar la pantalla a 320×700. */
function MarketCard({ c, index, onPick, disabled }: { c: MarketCandidateView; index: number; onPick?: () => void; disabled?: boolean }) {
  const m = c.manager;
  const o = origin(c);
  const body = (
    <>
      <span aria-hidden className="pointer-events-none absolute inset-0" style={{ backgroundImage: `radial-gradient(80% 90% at 100% 0%, ${tint(o.hue, 0.1)}, transparent 65%)` }} />
      <span className="relative flex min-w-0 items-start gap-2.5">
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5 text-[10px] font-bold uppercase leading-none tracking-[0.1em]">
            <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: o.hue }} />
            <span className={`min-w-0 truncate ${o.text}`}>{o.label}</span>
            <span className="shrink-0 text-dim">·</span>
            <span className="shrink-0 text-mute">{m.style}</span>
          </span>
          <span className="mt-1 block truncate font-display text-[19px] font-bold leading-[1.2] text-ink">{m.name}</span>
        </span>
        <span
          className="flex h-9 w-10 shrink-0 flex-col items-center justify-center rounded-lg leading-none"
          style={{ backgroundColor: tint(o.hue, 0.12), boxShadow: `inset 0 0 0 1px ${tint(o.hue, 0.35)}` }}
        >
          <b className="font-display text-[18px] font-extrabold tabular-nums text-ink">{c.level}</b>
          <span className="mt-0.5 text-[8px] font-bold uppercase tracking-[0.1em] text-mute">Nivel</span>
        </span>
      </span>
      <span className="relative block">
        <Attributes m={m} delay={80 + index * 50} className="mt-1" />
      </span>
      <span className="relative mt-1 flex min-w-0 items-baseline justify-between gap-2 text-xs">
        <span className="min-w-0 truncate">
          <b className="font-semibold tabular-nums text-ink">{fmtExactWeekly(c.wage)}</b>
          <span className={`ml-1.5 ${PATIENCE_TEXT[c.patience]}`}>{c.patience}</span>
        </span>
        <span className={`shrink-0 font-semibold tabular-nums ${c.fee > 0 ? 'text-warn' : 'text-mute'}`}>{c.fee > 0 ? `Comp. ${fmtExact(c.fee)}` : 'Sin compensación'}</span>
      </span>
    </>
  );
  const cls = 'surface relative block w-full min-w-0 overflow-hidden rounded-2xl px-3 py-2 text-left';
  if (!onPick) return <div className={cls}>{body}</div>;
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={disabled}
      aria-label={`Ver condiciones de ${m.name}, nivel ${c.level}`}
      className={`${cls} min-h-[44px] active:border-accent/50 active:bg-raised disabled:opacity-50`}
    >
      {body}
    </button>
  );
}

/** Confirmación de una contratación: consecuencias exactas antes de pagar. */
function HireScreen({ game, act, say, id, onBack, onHired }: { game: Game; act: Act; say: Say; id: string; onBack: () => void; onHired: () => void }) {
  const pv = getHirePreview(game, id);
  const old = userClub(game).manager;
  const [armed, setArmed] = useState(false);
  if (!pv) {
    return (
      <Screen title="Mercado de DTs" onBack={onBack}>
        <p className="text-sm text-mute">Ese candidato ya no está en el mercado: la lista se renovó.</p>
      </Screen>
    );
  }
  const c = pv.candidate;
  const firing = pv.fireCost > 0;
  const conf = confidenceState(c.manager.confidence);
  const go = () => {
    const r = act((g) => hireManager(g, id));
    say(r?.message);
    if (r?.ok) onHired();
  };
  return (
    <Screen
      title={`Contratar a ${c.manager.name}`}
      onBack={onBack}
      backLabel="Mercado"
      footer={
        <div className="grid grid-cols-2 gap-2">
          <Btn tone="ghost" onClick={armed ? () => setArmed(false) : onBack}>
            Cancelar
          </Btn>
          <Btn tone={firing ? 'danger' : 'primary'} disabled={!pv.affordable} onClick={firing && !armed ? () => setArmed(true) : go}>
            {!pv.affordable ? 'No alcanza la caja' : firing && !armed ? 'Despedir y contratar' : pv.total > 0 ? <>Confirmar · <span className="whitespace-nowrap">{fmtExact(pv.total)}</span></> : 'Confirmar'}
          </Btn>
        </div>
      }
    >
      <div className="space-y-2.5">
        <MarketCard c={c} index={0} />
        <section className="surface rounded-2xl px-3 py-1.5">
          <KV label={c.clubName ? `Compensación a ${c.clubName}` : 'Compensación'} value={c.fee > 0 ? fmtExact(-c.fee) : '£0 · libre'} tone={c.fee > 0 ? 'bad' : undefined} strong />
          {firing && <KV label={`Indemnización a ${old.name}`} value={fmtExact(-pv.fireCost)} tone="bad" strong />}
          <KV label="Caja" value={`${fmtExact(pv.cashBefore)} → ${fmtExact(pv.cashAfter)}`} tone={pv.belowCap ? 'bad' : undefined} strong />
          <KV
            label="Sueldo del DT"
            value={`${fmtExactWeekly(pv.wageAfter)} (${fmtSigned(pv.wageAfter - pv.wageBefore)})`}
            tone={pv.wageAfter > pv.wageBefore ? 'warn' : pv.wageAfter < pv.wageBefore ? 'good' : undefined}
          />
          <KV label="Contrato" value={`${pv.contractYears} años`} />
        </section>
        <div className="flex flex-wrap gap-1.5">
          {c.idol && <Badge tone="good">La hinchada lo recibe con aplausos</Badge>}
          {pv.endsInterim && <Badge tone="good">Termina el interinato</Badge>}
          <Badge tone={conf.tone}>Confianza inicial: {conf.label.toLowerCase()}</Badge>
          <Badge tone={c.patience === 'Impaciente' ? 'warn' : c.patience === 'Paciente' ? 'good' : 'info'}>{c.patience}</Badge>
          {firing && <Badge tone="warn">Se va {old.name}</Badge>}
          {pv.courseLost && <Badge tone="bad">Se pierde la capacitación en curso</Badge>}
        </div>
        {pv.belowCap && <p className="text-xs text-bad">La caja quedaría debajo del tope de deuda: se activa la alerta de administración.</p>}
        {armed && <p className="text-xs text-warn">Segundo paso: confirmá el despido y la contratación. No se puede deshacer.</p>}
      </div>
    </Screen>
  );
}

/**
 * Mercado de DTs: 3–4 candidatos con atributos visibles. La lista se renueva cada 2 semanas (entrar y salir no la
 * cambia). Con interino, el pie ofrece confirmarlo con su nivel real.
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
  const v = getManagerMarket(game);
  const done = onHired ?? onBack;
  if (pick) return <HireScreen game={game} act={act} say={say} id={pick} onBack={() => setPick(null)} onHired={done} />;
  const it = v.interim;
  const closing = game.closing !== null;
  const confirmInterim = () => {
    const r = act((g) => hireManager(g, 'interino'));
    say(r?.message);
    if (r?.ok) done();
  };
  const renew = v.renewsIn <= 1 ? 'Se renueva la semana que viene' : `Se renueva en ${v.renewsIn} sem.`;
  return (
    <Screen
      title="Mercado de DTs"
      onBack={onBack}
      backLabel={backLabel}
      footer={
        it && !closing ? (
          <Btn full onClick={confirmInterim}>
            Confirmar al interino (nivel {it.level})
          </Btn>
        ) : undefined
      }
    >
      <div className="space-y-1.5">
        <div className="flex min-h-[28px] min-w-0 items-center justify-between gap-2 px-0.5 text-xs">
          {it ? (
            <span className="min-w-0 truncate text-mute">
              Interino <span className="font-semibold text-ink">{it.name}</span> · nivel {it.level}
            </span>
          ) : (
            <span className="min-w-0 truncate text-mute">
              Tu DT <span className="font-semibold text-ink">{v.current.name}</span> · nivel {v.current.level}
            </span>
          )}
          {it && !it.nextSeason ? (
            <Pill tone={it.penalized ? 'bad' : it.week >= it.graceWeeks ? 'warn' : 'info'}>
              Sem {Math.max(1, it.week)} de {it.maxWeeks}
            </Pill>
          ) : (
            <span className="shrink-0 text-mute">{renew}</span>
          )}
        </div>
        <ul className="stagger flex flex-col gap-1.5">
          {v.candidates.map((c, i) => (
            <li key={c.id}>
              <MarketCard c={c} index={i} disabled={closing} onPick={() => setPick(c.id)} />
            </li>
          ))}
        </ul>
        <p className="px-0.5 text-[11px] leading-snug text-mute">
          {closing
            ? 'Durante el cierre no se contrata: el mercado se abre en la pretemporada.'
            : it
              ? it.nextSeason
                ? 'El interino arranca la temporada: elegís DT en la pretemporada.'
                : `Si no elegís, al cerrar la Sem ${it.deadline} se contrata al mejor que la caja permite. ${renew}.`
              : `Contratar implica despedir a ${v.current.name} (${fmtExact(v.fireCost)}). ${renew}.`}
        </p>
      </div>
    </Screen>
  );
}
