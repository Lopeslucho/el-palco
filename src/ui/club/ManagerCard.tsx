import { useState } from 'react';
import { MANAGER, MATCH, TIERS, courseCost, fireManager, fmtMoney, requestStyleChange, userClub, type Game, type Manager, type Style } from '../../engine';
import { Btn, Card, Pill, Sheet, Stat, type Act, type Say } from '../kit';
import { CourseSheet } from './CourseSheet';
import { Badge, CashAfter, KV, type Tone } from './parts';

const STYLES: Style[] = ['Posesión', 'Mixto', 'Directo'];

/** Margen del DT hasta su potencial, como etiqueta cualitativa. */
function potentialBand(m: Manager): { label: string; tone: Tone } {
  const gap = m.pot - Math.max(m.C, m.M, m.S);
  if (gap >= 15) return { label: 'Mucho margen', tone: 'good' };
  if (gap >= 6) return { label: 'Buen margen', tone: 'info' };
  if (gap > 0) return { label: 'Poco margen', tone: 'warn' };
  return { label: 'En su techo', tone: 'bad' };
}

/** Confianza del DT como señal cualitativa (los umbrales son los del motor). */
function confidenceState(c: number): { label: string; tone: Tone; bar: string } {
  if (c < MATCH.tactic.lowConfidence) return { label: 'En alerta', tone: 'bad', bar: 'bg-[#EF4444]' };
  if (c < MANAGER.ganarYaMin) return { label: 'En duda', tone: 'warn', bar: 'bg-[#F59E0B]' };
  if (c < 70) return { label: 'Firme', tone: 'info', bar: 'bg-[#38BDF8]' };
  return { label: 'Plena', tone: 'good', bar: 'bg-[#10B981]' };
}

function ConfidenceBar({ value }: { value: number }) {
  const st = confidenceState(value);
  const alert = MATCH.tactic.lowConfidence;
  return (
    <div className="mt-3">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Confianza</span>
        <Badge tone={st.tone}>{st.label}</Badge>
      </div>
      <div className="relative h-2 rounded bg-[#2C2C2E]" role="img" aria-label={`Confianza del DT: ${st.label}`}>
        <div className={`h-2 rounded ${st.bar}`} style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
        <span aria-hidden className="absolute -top-1 h-4 w-0.5 bg-[#EF4444]" style={{ left: `${alert}%` }} />
      </div>
      {value < alert ? (
        <p className="mt-1.5 rounded-lg bg-[#EF4444]/15 px-2 py-1.5 text-xs text-[#EF4444]">
          Confianza en alerta: su aporte táctico queda anulado y el equipo rinde menos. Si sigue cayendo, renuncia.
        </p>
      ) : (
        <p className="mt-1 text-[11px] text-[#A1A1AA]">La marca roja es la zona de alerta: debajo, el DT pierde el aporte táctico.</p>
      )}
    </div>
  );
}

function StyleSheet({ open, onClose, game, act, say }: { open: boolean; onClose: () => void; game: Game; act: Act; say: Say }) {
  const m = userClub(game).manager;
  const [pick, setPick] = useState<Style | null>(null);
  const close = () => {
    setPick(null);
    onClose();
  };
  const next = m.confidence + MANAGER.styleChangeConfidence;
  return (
    <Sheet open={open} onClose={close} title="Cambiar estilo">
      <p className="mb-2 text-sm text-[#A1A1AA]">
        Hoy juega <span className="font-semibold text-[#F5F5F7]">{m.style}</span>. Elegí el nuevo estilo:
      </p>
      <div className="mb-3 grid grid-cols-2 gap-2">
        {STYLES.filter((s) => s !== m.style).map((s) => (
          <Btn key={s} tone={pick === s ? 'primary' : 'neutral'} onClick={() => setPick(s)}>
            {s}
          </Btn>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        <Badge tone="bad">Confianza del DT: baja</Badge>
        <Badge tone="warn">Adaptación: rinde menos unos partidos</Badge>
        {next < MANAGER.resignBelow ? (
          <Badge tone="bad">Riesgo de renuncia</Badge>
        ) : next < MATCH.tactic.lowConfidence && m.confidence >= MATCH.tactic.lowConfidence ? (
          <Badge tone="bad">Entra en zona de alerta</Badge>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="ghost" onClick={close}>
          Cancelar
        </Btn>
        <Btn
          tone="primary"
          disabled={!pick}
          onClick={() => {
            if (pick) say(act((g) => requestStyleChange(g, pick).message));
            close();
          }}
        >
          {pick ? `Pasar a ${pick}` : 'Elegí un estilo'}
        </Btn>
      </div>
    </Sheet>
  );
}

function FireSheet({ open, onClose, game, act, say }: { open: boolean; onClose: () => void; game: Game; act: Act; say: Say }) {
  const club = userClub(game);
  const cost = TIERS[club.tier].annualRevenue * MANAGER.fireCost;
  const [armed, setArmed] = useState(false);
  const close = () => {
    setArmed(false);
    onClose();
  };
  return (
    <Sheet open={open} onClose={close} title={`Despedir a ${club.manager.name}`}>
      <div className="mb-3">
        <KV label="Indemnización (se paga ahora)" value={fmtMoney(-cost)} tone="bad" strong />
        <CashAfter club={club} cost={cost} />
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        <Badge tone="warn">El reemplazo suele ser más modesto</Badge>
        <Badge tone="info">El nuevo DT llega con confianza media</Badge>
        <Badge tone="warn">Estilo y perfil: a sortear</Badge>
      </div>
      {armed ? (
        <div className="grid grid-cols-2 gap-2">
          <Btn tone="ghost" onClick={close}>
            Cancelar
          </Btn>
          <Btn
            tone="danger"
            onClick={() => {
              say(act((g) => fireManager(g).message));
              close();
            }}
          >
            Confirmar · {fmtMoney(cost)}
          </Btn>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Btn tone="ghost" onClick={close}>
            Cancelar
          </Btn>
          <Btn tone="danger" onClick={() => setArmed(true)}>
            Despedir
          </Btn>
        </div>
      )}
      {armed && <p className="mt-2 text-xs text-[#F59E0B]">Segundo paso: confirmá el despido. No se puede deshacer.</p>}
    </Sheet>
  );
}

/** DT: perfil, potencial cualitativo, confianza con alerta, curso, estilo, despido y contrato. */
export function ManagerCard({ game, act, say }: { game: Game; act: Act; say: Say }) {
  const club = userClub(game);
  const m = club.manager;
  const [sheet, setSheet] = useState<'course' | 'style' | 'fire' | null>(null);
  const courseDone = m.lastCourseSeason === game.season;
  const pot = potentialBand(m);
  const fireCost = TIERS[club.tier].annualRevenue * MANAGER.fireCost;
  const contract = m.years <= 0 ? 'vence al cierre' : m.years === 1 ? 'último año' : `${m.years} años`;
  return (
    <Card title="Director técnico" right={<Pill tone={m.years <= 1 ? 'warn' : 'neutral'}>Contrato: {contract}</Pill>}>
      <div className="flex min-w-0 items-baseline justify-between gap-2">
        <div className="min-w-0 truncate font-display text-xl font-bold leading-tight text-[#F5F5F7]">{m.name}</div>
        <div className="shrink-0 text-xs tabular-nums text-[#A1A1AA]">{m.age} años</div>
      </div>
      <div className="mb-2 mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#A1A1AA]">
        <span>
          Estilo <span className="font-semibold text-[#F5F5F7]">{m.style}</span>
        </span>
        <span aria-hidden>·</span>
        <span>Potencial</span>
        <Badge tone={pot.tone}>{pot.label}</Badge>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <Stat label="Coaching (C)" value={`${m.C}`} />
        <Stat label="Grupo (M)" value={`${m.M}`} />
        <Stat label="Scouting (S)" value={`${m.S}`} />
      </div>
      <ConfidenceBar value={m.confidence} />
      {m.styleAdaptLeft > 0 && (
        <p className="mt-2 rounded-lg bg-[#F59E0B]/15 px-2 py-1.5 text-xs text-[#F59E0B]">
          Adaptándose al estilo {m.style}: el equipo rinde menos {m.styleAdaptLeft === 1 ? 'un partido más' : `${m.styleAdaptLeft} partidos más`}.
        </p>
      )}

      <div className="mt-3 grid grid-cols-1 gap-2">
        <Btn full disabled={courseDone} onClick={() => setSheet('course')}>
          {courseDone ? 'Curso hecho esta temporada' : `Curso de capacitación · ${fmtMoney(courseCost(club))}`}
        </Btn>
        <div className="grid grid-cols-2 gap-2">
          <Btn full onClick={() => setSheet('style')}>
            Cambiar estilo
          </Btn>
          <Btn full tone="ghost" onClick={() => setSheet('fire')}>
            <span className="text-[#EF4444]">Despedir · {fmtMoney(fireCost)}</span>
          </Btn>
        </div>
      </div>
      <p className="mt-2 text-xs text-[#A1A1AA]">
        Contrato: {contract}. La renovación se decide en el asistente de cierre de temporada, cuando vence.
      </p>

      <CourseSheet open={sheet === 'course'} onClose={() => setSheet(null)} game={game} act={act} say={say} />
      <StyleSheet open={sheet === 'style'} onClose={() => setSheet(null)} game={game} act={act} say={say} />
      <FireSheet open={sheet === 'fire'} onClose={() => setSheet(null)} game={game} act={act} say={say} />
    </Card>
  );
}
