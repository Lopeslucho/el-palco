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
  ffpTransferRoom,
  fmtMoney,
  fmtWeekly,
  getIdolExitWarning,
  valueOf,
  type Club,
  type Decision,
  type Game,
} from '../../engine';
import { Pill } from '../kit';
import { POS_LABEL, toneBox } from '../squad/helpers';

export type ProposalDecision = Extract<Decision, { kind: 'proposal' }>;
export type BidDecision = Extract<Decision, { kind: 'bid' }>;

export const KIND_LABEL = { transfer: 'Pase', free: 'Agente libre + prima', loan: 'Cesión' } as const;

export function Figure({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-[#121212] px-2 py-1.5">
      <div className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">{label}</div>
      <div className="truncate font-display text-base font-bold leading-tight tabular-nums text-[#F5F5F7]">{value}</div>
      {sub && <div className="truncate text-[11px] leading-tight tabular-nums text-[#A1A1AA]">{sub}</div>}
    </div>
  );
}

/** Cabecera de jugador: OVR grande, nombre y una línea de contexto. */
export function PlayerHead({ ovr, pot, name, line }: { ovr: number; pot?: number; name: string; line: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="flex w-12 shrink-0 flex-col items-center rounded-md bg-[#121212] py-1">
        <span className="font-display text-2xl font-bold leading-none tabular-nums">{ovr}</span>
        {pot !== undefined && <span className="mt-0.5 text-[10px] leading-none tabular-nums text-[#A1A1AA]">pot {pot}</span>}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate font-display text-xl font-bold leading-tight text-[#F5F5F7]">{name}</div>
        <div className="truncate text-xs text-[#A1A1AA]">{line}</div>
      </div>
    </div>
  );
}

export function Warn({ tone = 'warn', children }: { tone?: 'warn' | 'info' | 'bad'; children: ReactNode }) {
  return <p className={`mt-2 line-clamp-3 rounded-lg px-2 py-1.5 text-xs leading-snug text-[#F5F5F7] ${toneBox[tone]}`}>{children}</p>;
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

export const PROPOSAL_TONE: Record<string, string> = { approve: 'border-[#10B981]/50', counter: 'border-[#2C2C2E]', veto: 'border-[#EF4444]/40' };
export const BID_TONE: Record<string, string> = { accept: 'border-[#10B981]/50', reject: 'border-[#2C2C2E]' };

export function proposalLabel(d: ProposalDecision, id: string, label: string): string {
  return id === 'counter' ? `${label} · ronda ${d.proposal.round + 1}/${TRANSFERS.maxCounterRounds}` : label;
}

/** Pedido del DT: jugador, mejora del XI y cuatro cifras exactas. */
export function ProposalSummary({ game, club, d }: { game: Game; club: Club; d: ProposalDecision }) {
  const pr = d.proposal;
  const p = pr.player;
  const slots = bestXI(club).filter((x) => x.pos === p.pos);
  const weakest = slots.length > 0 ? Math.min(...slots.map((x) => x.eff)) : null;
  const block = approvalBlock(game, club, d);
  const from = pr.fromClub ? (game.clubs[pr.fromClub]?.name ?? '—') : 'libre';
  return (
    <div className="min-w-0">
      <PlayerHead
        ovr={p.ovr}
        pot={p.pot}
        name={p.name}
        line={
          <>
            {POS_LABEL[p.pos]} · <span className="tabular-nums">{p.age}</span> años · {p.personality} · {pr.kind === 'free' ? 'agente libre' : `de ${from}`}
          </>
        }
      />
      <div className="mt-2 flex flex-wrap gap-1">
        <Pill tone="info">{KIND_LABEL[pr.kind]}</Pill>
        {weakest !== null && <Pill tone={p.ovr > weakest ? 'good' : 'neutral'}>{`${POS_LABEL[p.pos]} del XI: ${weakest} → ${p.ovr}`}</Pill>}
        {pr.round > 0 && <Pill tone="warn">{`Contraoferta ${pr.round}/${TRANSFERS.maxCounterRounds} rechazada`}</Pill>}
        <Pill>{`Plantel ${club.squad.length} → ${club.squad.length + 1}/${PLAYERS.maxSquad}`}</Pill>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Figure label={pr.kind === 'loan' ? 'Cesión' : 'Traspaso'} value={pr.kind === 'transfer' ? fmtMoney(pr.fee) : '£0'} sub={pr.kind === 'loan' ? 'sin cargo' : pr.kind === 'free' ? 'libre' : undefined} />
        <Figure label="Prima de firma" value={fmtMoney(pr.signingBonus)} />
        <Figure label="Sueldo" value={fmtWeekly(pr.wage)} sub={pr.kind === 'loan' ? `pagás el ${Math.round(PLAYERS.loanWageShare * 100)} %` : undefined} />
        <Figure label="Contrato" value={pr.kind === 'loan' ? 'hasta el cierre' : `${pr.years} ${pr.years === 1 ? 'año' : 'años'}`} />
      </div>
      {block && <Warn>Si aprobás hoy no se concreta: {block}</Warn>}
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
      <PlayerHead ovr={p.ovr} name={p.name} line={buyer ? `Oferta de ${buyer.name} (${TIERS[buyer.tier].name})` : 'Club comprador'} />
      <div className="mt-2 flex flex-wrap gap-1">
        {liquidation && <Pill tone="info">Liquidación garantizada</Pill>}
        <Pill tone={starter ? 'warn' : 'neutral'}>{starter ? 'Titular' : 'Suplente'}</Pill>
        {p.isIdol && <Pill tone="warn">ÍDOLO</Pill>}
        {p.transferListed && <Pill tone="warn">En venta</Pill>}
        {p.wantsOut && <Pill tone="bad">Quiere irse</Pill>}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <Figure label="Oferta" value={fmtMoney(d.bid.amount)} />
        <Figure label="Valor" value={fmtMoney(value)} />
        <Figure label="Múltiplo" value={`×${multiple.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} sub="del valor" />
      </div>
      {idol ? <Warn>{idol}</Warn> : band.offers < 1 ? <Warn>Aprobación en {band.name}: las ofertas por tus jugadores llegan rebajadas.</Warn> : null}
    </div>
  );
}
