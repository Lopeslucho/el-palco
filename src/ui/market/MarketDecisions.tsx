/**
 * Resúmenes compactos de los pedidos del DT y de las ofertas recibidas. Se muestran uno por uno en el flujo
 * de decisiones (sin scroll): jugador, 3–4 cifras exactas y los avisos que cambian la decisión.
 */
import type { ReactNode } from 'react';
import {
  PLAYERS,
  TIERS,
  TRANSFERS,
  approvalBand,
  bestXI,
  canSpend,
  exitOccupancy,
  exitReasonLabel,
  ffpTransferRoom,
  fmtMoney,
  getIdolExitWarning,
  getProposalCostBreakdown,
  valueOf,
  type Club,
  type Decision,
  type Game,
  type Pos,
  type Tier,
} from '../../engine';
import { fmtExact, fmtExactWeekly } from '../match/money';
import { Pill } from '../kit';
import { POS_LABEL, toneBox } from '../squad/helpers';
import { OvrBadge, PosChip } from '../squad/chips';
import { clubLabel } from '../clubLabel';

export type ProposalDecision = Extract<Decision, { kind: 'proposal' }>;
export type BidDecision = Extract<Decision, { kind: 'bid' }>;
export type ExitDecision = Extract<Decision, { kind: 'exitSuggestion' }>;

export function Figure({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-line/60 bg-bg/50 px-2.5 py-1.5">
      <div className="truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-mute">{label}</div>
      <div className="truncate font-display text-base font-bold leading-tight tabular-nums text-ink">{value}</div>
      {sub && <div className="truncate text-[11px] leading-tight tabular-nums text-mute">{sub}</div>}
    </div>
  );
}

/**
 * Cabecera de jugador: OVR grande, nombre y una línea de contexto. Con `tier`, el OVR lleva el metal de su nivel en
 * la división; con `pos`, el chip del puesto va antes de la línea (que entonces no lo repite).
 */
export function PlayerHead({ ovr, pot, name, line, tier, pos }: { ovr: number; pot?: number; name: string; line: ReactNode; tier?: Tier; pos?: Pos }) {
  return (
    <div className="flex min-w-0 animate-enter items-center gap-2.5">
      {tier !== undefined ? (
        <OvrBadge ovr={ovr} pot={pot} tier={tier} size="head" />
      ) : (
        <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-raised ring-1 ring-inset ring-line">
          <span className="font-display text-2xl font-bold leading-none tabular-nums">{ovr}</span>
          {pot !== undefined && <span className="mt-0.5 text-[10px] leading-none tabular-nums text-mute">pot {pot}</span>}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate font-display text-xl font-bold uppercase leading-tight tracking-wide text-ink">{name}</div>
        {/* La línea de contexto puede ocupar 2 renglones a 320 px (club de origen largo) en vez de cortarse. */}
        <div className="flex min-w-0 items-start gap-1.5">
          {pos && <PosChip pos={pos} starter={false} size="sm" />}
          <span className="line-clamp-2 min-w-0 text-xs leading-5 text-mute">{line}</span>
        </div>
      </div>
    </div>
  );
}

export function Warn({ tone = 'warn', children }: { tone?: 'warn' | 'info' | 'bad'; children: ReactNode }) {
  return <p className={`mt-2 line-clamp-3 rounded-xl px-2.5 py-1.5 text-xs leading-snug text-ink ${toneBox[tone]}`}>{children}</p>;
}

/** Motivo por el que aprobar hoy no se concretaría (mismas condiciones que executeSigning). */
export function approvalBlock(game: Game, club: Club, d: ProposalDecision): string | null {
  const pr = d.proposal;
  const cost = pr.fee + pr.signingBonus;
  if (club.squad.length >= PLAYERS.maxSquad) return `El plantel está completo (${PLAYERS.maxSquad}): liberá un lugar antes de aprobar.`;
  if (pr.kind === 'loan' && club.squad.filter((p) => p.loanFrom).length >= PLAYERS.maxLoansIn) return `Ya hay ${PLAYERS.maxLoansIn} cedidos en el plantel: no entra otra cesión.`;
  if (cost > ffpTransferRoom(game, club)) return `Sanción FFP: el gasto supera el margen de ${fmtMoney(ffpTransferRoom(game, club))}.`;
  if (!canSpend(club, cost)) return 'No alcanza la caja: el pago pasaría el tope de deuda.';
  return null;
}

export const PROPOSAL_TONE: Record<string, string> = { approve: 'border-ok/50', counter: 'border-line', veto: 'border-bad/40' };
export const BID_TONE: Record<string, string> = { accept: 'border-ok/50', reject: 'border-line' };
export const EXIT_TONE: Record<string, string> = { list: 'border-warn/50', loan: 'border-info/50', keep: 'border-line' };

export function proposalLabel(d: ProposalDecision, id: string, label: string): string {
  return id === 'counter' ? `${label} · ronda ${d.proposal.round + 1}/${TRANSFERS.maxCounterRounds}` : label;
}

/**
 * Pedido del DT: jugador, mejora del XI y el costo directo (`getProposalCostBreakdown`). Lo que propone el DT
 * («El DT pide comprar a…») va en la cabecera de la tarjeta; acá no se repite el tipo como insignia.
 * Cesión: cargo £0 y el sueldo semanal real que paga el club. Agente libre: «+ prima» solo si hay prima.
 */
export function ProposalSummary({ game, club, d }: { game: Game; club: Club; d: ProposalDecision }) {
  const pr = d.proposal;
  const p = pr.player;
  const slots = bestXI(club).filter((x) => x.pos === p.pos);
  const weakest = slots.length > 0 ? Math.min(...slots.map((x) => x.eff)) : null;
  const block = approvalBlock(game, club, d);
  // Nombre corto del club de origen: la línea comparte renglón con edad y personalidad.
  const from = pr.fromClub ? clubLabel(game.clubs[pr.fromClub], '—') : 'libre';
  return (
    <div className="min-w-0">
      <PlayerHead
        ovr={p.ovr}
        pot={p.pot}
        name={p.name}
        tier={club.tier}
        pos={p.pos}
        line={
          <>
            <span className="tabular-nums">{p.age}</span> años · {p.personality}
            {pr.kind === 'free' ? '' : ` · de ${from}`}
          </>
        }
      />
      <div className="mt-2 flex flex-wrap gap-1">
        {weakest !== null && <Pill tone={p.ovr > weakest ? 'good' : 'neutral'}>{`${POS_LABEL[p.pos]} del XI: ${weakest} → ${p.ovr}`}</Pill>}
        {pr.round > 0 && <Pill tone="warn">{`Contraoferta ${pr.round}/${TRANSFERS.maxCounterRounds} rechazada`}</Pill>}
        <Pill>{`Plantel ${club.squad.length} → ${club.squad.length + 1}/${PLAYERS.maxSquad}`}</Pill>
      </div>
      {/* Costo directo del pedido. El total de caja y el sueldo van en la línea de dinero de cada opción (abajo);
          en una cesión el sueldo real va acá y «Aprobar» no lo repite. */}
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        {getProposalCostBreakdown(pr).map((f) => (
          <div key={f.label} className={`min-w-0 ${f.wide ? 'col-span-2' : ''}`}>
            <Figure label={f.label} value={f.weekly ? fmtExactWeekly(f.amount) : f.amount === 0 ? fmtExact(0) : fmtMoney(f.amount)} sub={f.sub || undefined} />
          </div>
        ))}
        <Figure
          label="Contrato"
          value={pr.kind === 'loan' ? 'Cierre' : `${pr.years} ${pr.years === 1 ? 'año' : 'años'}`}
          sub={pr.kind === 'loan' ? 'de temporada' : undefined}
        />
      </div>
      {block && <Warn>Si aprobás hoy no se concreta: {block}</Warn>}
    </div>
  );
}

/**
 * Sugerencia de salida del DT: jugador, motivo real del motor y tres cifras exactas. Las opciones solo marcan
 * (transferibles o disponible para cesión): nada se vende ni se cede sin pasar por Mercado o la ficha.
 */
export function ExitSuggestionSummary({ game, club, d }: { game: Game; club: Club; d: ExitDecision }) {
  const p = club.squad.find((x) => x.id === d.playerId);
  if (!p) return null;
  const occ = exitOccupancy(game, club);
  return (
    <div className="min-w-0">
      <PlayerHead
        ovr={p.ovr}
        pot={p.pot}
        name={p.name}
        tier={club.tier}
        pos={p.pos}
        line={
          <>
            <span className="tabular-nums">{p.age}</span> años · {p.personality}
          </>
        }
      />
      <div className="mt-2 flex flex-wrap gap-1">
        <Pill tone="warn">{exitReasonLabel(d.reason)}</Pill>
        <Pill tone={occ >= PLAYERS.maxSquad ? 'warn' : 'neutral'}>{`Plantel ${occ}/${PLAYERS.maxSquad}`}</Pill>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <Figure label="Sueldo" value={fmtExactWeekly(p.wage)} />
        <Figure label="Valor" value={fmtMoney(valueOf(p, club))} />
        <Figure label="Contrato" value={`${p.years} ${p.years === 1 ? 'año' : 'años'}`} />
      </div>
      <p className="mt-2 line-clamp-3 text-xs leading-snug text-mute">{d.body}</p>
    </div>
  );
}

/** Oferta recibida: jugador, comprador, oferta contra valor y avisos (ídolo, Crisis/Boicot, liquidación). */
export function BidSummary({ game, club, d }: { game: Game; club: Club; d: BidDecision }) {
  const p = club.squad.find((x) => x.id === d.bid.playerId);
  const buyer = game.clubs[d.bid.clubId];
  if (!p) return null;
  const liquidation = d.title.startsWith('Liquidación:');
  const band = approvalBand(club.approval);
  const value = valueOf(p, club);
  const multiple = value > 0 ? d.bid.amount / value : 0;
  const starter = bestXI(club).some((x) => x.player?.id === p.id);
  const idol = getIdolExitWarning(game, p.id);
  return (
    <div className="min-w-0">
      <PlayerHead ovr={p.ovr} name={p.name} tier={club.tier} pos={p.pos} line={buyer ? `Oferta de ${clubLabel(buyer)} (${TIERS[buyer.tier].code})` : 'Club comprador'} />
      <div className="mt-2 flex flex-wrap gap-1">
        {liquidation && <Pill tone="info">Liquidación garantizada</Pill>}
        <Pill tone={starter ? 'warn' : 'neutral'}>{starter ? 'Titular' : 'Suplente'}</Pill>
        {p.isIdol && <Pill tone="warn">ÍDOLO</Pill>}
        {p.transferListed && <Pill tone="warn">En venta</Pill>}
        {p.wantsOut && <Pill tone="bad">Quiere irse</Pill>}
      </div>
      {/* El monto de la oferta va una sola vez, en la línea de dinero de «Aceptar» (abajo). */}
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Figure label="Valor de mercado" value={fmtMoney(value)} />
        <Figure
          label="Oferta / valor"
          value={`×${multiple.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          sub={multiple >= 1.05 ? 'por encima' : multiple <= 0.95 ? 'por debajo' : 'en línea'}
        />
      </div>
      {idol ? <Warn>{idol}</Warn> : band.offers < 1 ? <Warn>Aprobación en {band.name}: las ofertas por tus jugadores llegan rebajadas.</Warn> : null}
    </div>
  );
}
