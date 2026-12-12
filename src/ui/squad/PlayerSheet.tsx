import type { ReactNode } from 'react';
import { PLAYERS, contractWeeksLeft, fmtMoney, fmtWeekly, playerValue, type Club, type Decision, type Game, type Player } from '../../engine';
import { Pill, Sheet, Stat, type Act, type Say } from '../kit';
import { ContractPreview } from './ContractPreview';
import { PlayerActions } from './PlayerActions';
import { MoraleDot, OvrEff, PlayerBadges, type RowFlags } from './PlayerRow';
import { POS_LABEL, contractLabel, moraleQual, toneText } from './helpers';

function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="mt-4 min-w-0">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h3 className="truncate font-display text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">{title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}

function Row({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="flex min-h-[32px] min-w-0 items-baseline justify-between gap-3 border-b border-[#2C2C2E]/60 py-1 text-sm last:border-b-0">
      <span className="shrink-0 text-[#A1A1AA]">{label}</span>
      <span className={`min-w-0 text-right font-semibold tabular-nums ${tone ?? 'text-[#F5F5F7]'}`}>{value}</span>
    </div>
  );
}

/** Ficha del jugador: carrera, valor y proyección, contrato, renovación y acciones del presidente. */
export function PlayerSheet({
  game,
  club,
  p,
  flags,
  renewal,
  act,
  say,
  onClose,
}: {
  game: Game;
  club: Club;
  p: Player | null;
  flags: RowFlags | null;
  renewal: Decision | null;
  act: Act;
  say: Say;
  onClose: () => void;
}) {
  if (!p || !flags) return null;
  const weeksLeft = contractWeeksLeft(p, game.week);
  const moral = moraleQual(p.morale);
  // Proyección del motor: el mismo OVR con un año más de edad y uno menos de contrato.
  const projected = p.years > 1 ? playerValue({ ovr: p.ovr, pot: p.pot, age: p.age + 1, years: p.years - 1 }, club.tier) : null;
  const projDelta = projected !== null ? projected - flags.value : 0;
  return (
    <Sheet open onClose={onClose} title={p.name}>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#A1A1AA]">
        <span className="font-semibold text-[#F5F5F7]">{POS_LABEL[p.pos]}</span>
        <span className="tabular-nums">{p.age} años</span>
        <span>{p.personality}</span>
        {flags.starter ? <Pill tone="good">Titular</Pill> : <Pill>Suplente</Pill>}
        {p.youth && <Pill>Cantera</Pill>}
        {p.underpaid && <Pill tone="bad">Mal pago</Pill>}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        <PlayerBadges p={p} flags={flags} />
      </div>

      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <div className="min-w-0 rounded-lg bg-[#121212]/60 px-2 py-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">OVR efectivo · potencial</div>
          <div className="flex items-baseline gap-2">
            <OvrEff ovr={p.ovr} eff={flags.eff} big />
            <span className="text-sm tabular-nums text-[#A1A1AA]">pot {p.pot}</span>
          </div>
        </div>
        <div className="min-w-0 rounded-lg bg-[#121212]/60 px-2 py-1.5">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Moral</div>
          <div className="flex items-center gap-2">
            <MoraleDot morale={p.morale} />
            <span className={`font-display text-lg font-bold ${toneText[moral.tone ?? 'none']}`}>{moral.label}</span>
          </div>
          {p.underpaid && <div className="text-[11px] text-[#A1A1AA]">topeada por mal pago</div>}
        </div>
      </div>

      <Section title="Carrera en el club">
        <div className="grid grid-cols-3 gap-1.5">
          <Stat label="PJ" value={String(p.careerApps)} sub={`${p.apps} esta temp.`} />
          <Stat label="Goles" value={String(p.careerGoals)} sub={`${p.goals} esta temp.`} />
          <Stat label="Temporadas" value={String(p.seasonsAtClub)} sub="completas" />
        </div>
      </Section>

      {(p.awards?.length ?? 0) > 0 && (
        <Section title="Premios">
          <ul>
            {p.awards!.map((a, i) => (
              <li key={i} className="flex min-h-[32px] min-w-0 items-baseline justify-between gap-3 border-b border-[#2C2C2E]/60 py-1 text-sm last:border-b-0">
                <span className="min-w-0 truncate text-[#F5F5F7]">{a.kind}</span>
                <span className="shrink-0 tabular-nums text-[#A1A1AA]">Temp. {a.season}</span>
              </li>
            ))}
          </ul>
          {(p.valueBoost ?? 1) > 1 && <p className="mt-1 text-[11px] text-[#A1A1AA]">El premio sube su valor de mercado un {Math.round(((p.valueBoost ?? 1) - 1) * 100)} % esta temporada.</p>}
        </Section>
      )}

      <Section title="Valor de mercado">
        <div className="grid grid-cols-2 gap-1.5">
          <Stat label="Hoy" value={fmtMoney(flags.value)} sub={p.paid > 0 ? `costó ${fmtMoney(p.paid)}` : 'libre o cantera'} />
          {projected !== null ? (
            <Stat
              label="Próxima temporada"
              value={fmtMoney(projected)}
              sub={projDelta === 0 ? 'mismo OVR' : `${projDelta > 0 ? '+' : '−'}${fmtMoney(Math.abs(projDelta))} · mismo OVR`}
              tone={projDelta < 0 ? 'warn' : projDelta > 0 ? 'good' : undefined}
            />
          ) : (
            <Stat label="Próxima temporada" value={p.loanFrom ? 'Vuelve' : 'Libre'} sub={p.loanFrom ? 'a su club' : 'si no renueva'} tone="warn" />
          )}
        </div>
        <p className="mt-1 text-[11px] text-[#A1A1AA]">Proyección del motor con un año más de edad y uno menos de contrato; no incluye su evolución.</p>
      </Section>

      <Section title="Contrato">
        {p.loanFrom ? (
          <div>
            <Row label="Cedido por" value={game.clubs[p.loanFrom]?.name ?? '—'} />
            <Row label="Sueldo" value={fmtWeekly(p.wage)} />
            <Row label="Pagás" value={`${Math.round(p.loanShare * 100)} % del sueldo`} />
            <Row label="Vuelve" value="al cierre de la temporada" />
          </div>
        ) : (
          <div>
            <Row label="Sueldo" value={fmtWeekly(p.wage)} tone={p.underpaid ? toneText.bad : undefined} />
            <Row label="Duración" value={p.years <= 1 ? 'vence al cierre' : `${contractLabel(p.years)} (incluye esta)`} tone={p.years <= 1 ? toneText.warn : undefined} />
            <Row label="Semanas restantes" value={weeksLeft} />
            <Row label="Cláusula" value={p.clause !== null ? fmtMoney(p.clause) : 'sin cláusula'} />
            <Row label="Bonos por triunfo" value={p.bonuses ? 'sí' : 'no (sueldo fijo)'} />
            <Row label="Rebaja por descenso" value={p.relegationCut ? `sí (−${Math.round(PLAYERS.relegationCut * 100)} %)` : 'no'} />
          </div>
        )}
      </Section>

      {!p.loanFrom && (
        <Section title="Renovar contrato" right={renewal ? <Pill tone="warn">Decisión pendiente</Pill> : undefined}>
          <ContractPreview game={game} playerId={p.id} renewal={renewal} act={act} say={say} />
        </Section>
      )}

      <Section title="Acciones">
        <PlayerActions key={p.id} game={game} club={club} p={p} act={act} say={say} onGone={onClose} />
      </Section>
    </Sheet>
  );
}
