import type { ReactNode } from 'react';
import {
  CALENDAR,
  PLAYERS,
  TIERS,
  TRANSFERS,
  addNews,
  approvalBand,
  bestXI,
  canSpend,
  ffpTransferRoom,
  fmtMoney,
  fmtWeekly,
  getDecisionConsequences,
  resolveDecision,
  valueOf,
  type Club,
  type Decision,
  type Game,
  type Tier,
} from '../../engine';
import { qualitative } from '../decisions/DecisionCard';
import { Card, Empty, Pill, type Act, type Say } from '../kit';
import { POS_LABEL, WINDOWS_LABEL, toneBox } from '../squad/helpers';
import { windowStatus } from './window';

type ProposalDecision = Extract<Decision, { kind: 'proposal' }>;
type BidDecision = Extract<Decision, { kind: 'bid' }>;

const KIND_LABEL = { transfer: 'Pase', free: 'Agente libre + prima', loan: 'Cesión' } as const;

/** Texto del motor sin deltas numéricos de reacciones humanas (moral, confianza): solo señal cualitativa. */
function humanize(text: string): string {
  return qualitative(text)
    .replace(/:\s*moral\s*[−-]\s*\d+\s*\./gi, ': baja su moral.')
    .replace(/pierde\s+\d+\s+de\s+confianza/gi, 'pierde confianza');
}

function signed(n: number, fmt: (x: number) => string): string {
  return `${n > 0 ? '+' : '−'}${fmt(Math.abs(n))}`;
}

function Expiry({ game, d }: { game: Game; d: Decision }) {
  const left = Math.max(0, d.expires - game.week);
  return <Pill tone={left === 0 ? 'bad' : left <= 2 ? 'warn' : 'neutral'}>{left === 0 ? 'vence esta semana' : `vence en ${left} sem.`}</Pill>;
}

function Figure({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-[#121212]/60 px-2 py-1.5">
      <div className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">{label}</div>
      <div className="truncate font-display text-base font-bold tabular-nums text-[#F5F5F7]">{value}</div>
      {sub && <div className="truncate text-[11px] tabular-nums text-[#A1A1AA]">{sub}</div>}
    </div>
  );
}

/** Botones de opción de una decisión: dinero exacto (getDecisionConsequences) y reacción cualitativa, antes de tocar. */
function OptionButtons({ game, d, act, say, labelFor, toneFor }: { game: Game; d: Decision; act: Act; say: Say; labelFor?: (id: string, label: string) => string; toneFor: (id: string) => string }) {
  const cons = getDecisionConsequences(game, d.id);
  return (
    <div className="mt-2 space-y-1.5">
      {d.options.map((o) => {
        const c = cons?.options.find((x) => x.id === o.id);
        const money = [c && c.cash !== 0 ? `Caja ${signed(c.cash, fmtMoney)}` : '', c && c.weeklyWages !== 0 ? `Sueldos ${signed(c.weeklyWages, fmtWeekly)}` : ''].filter(Boolean);
        const reaction = c?.reaction ? humanize(c.reaction) : '';
        return (
          <button
            key={o.id}
            type="button"
            onClick={() =>
              say(
                act((g) => {
                  const msg = resolveDecision(g, d.id, o.id);
                  addNews(g, msg);
                  return msg;
                }),
              )
            }
            className={`block min-h-[44px] w-full rounded-lg border bg-[#121212] px-3 py-2 text-left ${toneFor(o.id)}`}
          >
            <div className="flex min-w-0 items-center justify-between gap-2">
              <span className="min-w-0 truncate text-sm font-semibold text-[#F5F5F7]">{labelFor ? labelFor(o.id, o.label) : o.label}</span>
              {o.id === d.defaultOption && <span className="shrink-0 text-[10px] uppercase text-[#A1A1AA]">por defecto</span>}
            </div>
            {money.length > 0 && <div className="mt-0.5 text-xs font-semibold tabular-nums text-[#F5F5F7]">{money.join(' · ')}</div>}
            <div className="text-xs text-[#A1A1AA]">{humanize(o.consequence)}</div>
            {reaction && (
              <div className="mt-1">
                <Pill tone="info">{reaction}</Pill>
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pedidos del DT                                                      */
/* ------------------------------------------------------------------ */
/** Motivo por el que aprobar hoy no se concretaría (mismas condiciones que executeSigning). */
function approvalBlock(game: Game, club: Club, d: ProposalDecision): string | null {
  const pr = d.proposal;
  const cost = pr.fee + pr.signingBonus;
  if (club.squad.length >= PLAYERS.maxSquad) return `El plantel está completo (${PLAYERS.maxSquad}): liberá un lugar antes de aprobar.`;
  if (pr.kind === 'loan' && club.squad.filter((p) => p.loanFrom).length >= PLAYERS.maxLoansIn) return `Ya hay ${PLAYERS.maxLoansIn} cedidos en el plantel: no entra otra cesión.`;
  if (cost > ffpTransferRoom(game, club)) return `Sanción FFP: el gasto supera el margen de ${fmtMoney(ffpTransferRoom(game, club))}.`;
  if (!canSpend(club, cost)) return 'No alcanza la caja: el pago pasaría el tope de deuda.';
  return null;
}

const PROPOSAL_TONE: Record<string, string> = { approve: 'border-[#10B981]/50', counter: 'border-[#2C2C2E]', veto: 'border-[#EF4444]/40' };

function ProposalCard({ game, club, d, act, say }: { game: Game; club: Club; d: ProposalDecision; act: Act; say: Say }) {
  const pr = d.proposal;
  const p = pr.player;
  const slots = bestXI(club).filter((x) => x.pos === p.pos);
  const weakest = slots.length > 0 ? Math.min(...slots.map((x) => x.eff)) : null;
  const block = approvalBlock(game, club, d);
  const from = pr.fromClub ? (game.clubs[pr.fromClub]?.name ?? '—') : 'libre';
  return (
    <Card title={KIND_LABEL[pr.kind]} right={<Expiry game={game} d={d} />}>
      <div className="flex min-w-0 items-center gap-2">
        <span className="flex w-11 shrink-0 flex-col items-center rounded-md bg-[#121212] py-1">
          <span className="font-display text-2xl font-bold leading-none tabular-nums">{p.ovr}</span>
          <span className="mt-0.5 text-[10px] leading-none tabular-nums text-[#A1A1AA]">pot {p.pot}</span>
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-lg font-bold leading-tight text-[#F5F5F7]">{p.name}</div>
          <div className="truncate text-xs text-[#A1A1AA]">
            {POS_LABEL[p.pos]} · <span className="tabular-nums">{p.age}</span> años · {p.personality} · {pr.kind === 'free' ? 'agente libre' : `de ${from}`}
          </div>
        </div>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {weakest !== null && (
          <Pill tone={p.ovr > weakest ? 'good' : 'neutral'}>
            {`${POS_LABEL[p.pos]} del XI: ${weakest} → ${p.ovr}`}
          </Pill>
        )}
        {pr.round > 0 && (
          <Pill tone="warn">
            {`Contraoferta ${pr.round}/${TRANSFERS.maxCounterRounds} rechazada`}
          </Pill>
        )}
        <Pill>
          {`Plantel ${club.squad.length} → ${club.squad.length + 1}/${PLAYERS.maxSquad}`}
        </Pill>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <Figure label={pr.kind === 'loan' ? 'Cesión' : 'Traspaso'} value={pr.kind === 'transfer' ? fmtMoney(pr.fee) : '£0'} sub={pr.kind === 'loan' ? 'sin cargo' : pr.kind === 'free' ? 'libre' : undefined} />
        <Figure label="Prima de firma" value={fmtMoney(pr.signingBonus)} />
        <Figure label="Sueldo" value={fmtWeekly(pr.wage)} sub={pr.kind === 'loan' ? `pagás el ${Math.round(PLAYERS.loanWageShare * 100)} %` : undefined} />
        <Figure label="Contrato" value={pr.kind === 'loan' ? 'hasta el cierre' : `${pr.years} ${pr.years === 1 ? 'año' : 'años'}`} />
      </div>
      {block && <p className={`mt-2 rounded-lg px-2 py-1.5 text-xs text-[#F5F5F7] ${toneBox.warn}`}>Si aprobás hoy no se concreta: {block}</p>}
      <OptionButtons
        game={game}
        d={d}
        act={act}
        say={say}
        toneFor={(id) => PROPOSAL_TONE[id] ?? 'border-[#2C2C2E]'}
        labelFor={(id, label) => (id === 'counter' ? `${label} · ronda ${pr.round + 1}/${TRANSFERS.maxCounterRounds}` : label)}
      />
    </Card>
  );
}

export function ProposalsSection({ game, club, act, say }: { game: Game; club: Club; act: Act; say: Say }) {
  const list = game.decisions.filter((d): d is ProposalDecision => d.kind === 'proposal');
  const w = windowStatus(game.week);
  const [a, b] = TRANSFERS.proposalsPerWindow;
  const starts = CALENDAR.windows.map((x) => x[0]).join(' y ');
  return (
    <div className="mb-3">
      <h2 className="mb-2 px-1 font-display text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
        Pedidos del DT{list.length > 0 ? ` · ${list.length}` : ''}
      </h2>
      {!TIERS[club.tier].paidTransfers && (
        <p className={`mb-2 rounded-lg px-3 py-2 text-xs text-[#F5F5F7] ${toneBox.info}`}>
          <b className="text-[#38BDF8]">Traspasos pagos habilitados desde League Three (N4).</b> En la {TIERS[club.tier].name} el DT pide agentes libres y cesiones (sueldo
          compartido al {Math.round(PLAYERS.loanWageShare * 100)} %).
        </p>
      )}
      {list.length === 0 ? (
        <Card>
          <Empty>
            {w.open ? 'No hay pedidos pendientes en esta ventana. ' : ''}
            {club.squad.length >= PLAYERS.maxSquad ? `El plantel está completo (${PLAYERS.maxSquad}): el DT no pide refuerzos hasta que liberes lugares. ` : ''}
            El DT presenta de {a} a {b} pedidos al abrir cada ventana (semanas {starts}), uno por puesto flojo del XI y según la directiva. Vos aprobás, contraofertás
            (hasta {TRANSFERS.maxCounterRounds} rondas) o vetás.
          </Empty>
        </Card>
      ) : (
        list.map((d) => <ProposalCard key={d.id} game={game} club={club} d={d} act={act} say={say} />)
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Ofertas recibidas                                                   */
/* ------------------------------------------------------------------ */
const BID_TONE: Record<string, string> = { accept: 'border-[#10B981]/50', reject: 'border-[#2C2C2E]' };

function BidCard({ game, club, d, act, say }: { game: Game; club: Club; d: BidDecision; act: Act; say: Say }): ReactNode {
  const p = club.squad.find((x) => x.id === d.bid.playerId);
  const buyer = game.clubs[d.bid.clubId];
  const liquidation = d.title.startsWith('Liquidación:');
  const band = approvalBand(club.approval);
  if (!p) return null;
  const value = valueOf(p, club);
  const multiple = value > 0 ? d.bid.amount / value : 0;
  const starter = bestXI(club).some((x) => x.player?.id === p.id);
  return (
    <Card title={liquidation ? 'Liquidación garantizada' : 'Oferta recibida'} right={<Expiry game={game} d={d} />}>
      {liquidation && (
        <p className={`mb-2 rounded-lg px-2 py-1.5 text-xs text-[#F5F5F7] ${toneBox.info}`}>
          <b className="text-[#38BDF8]">Liquidación:</b> supera el nivel de la división y está en venta. Un club de arriba lo compra a precio de su mercado.
        </p>
      )}
      <div className="flex min-w-0 items-center gap-2">
        <span className="w-11 shrink-0 rounded-md bg-[#121212] py-1 text-center font-display text-2xl font-bold tabular-nums">{p.ovr}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-lg font-bold leading-tight text-[#F5F5F7]">{p.name}</div>
          <div className="truncate text-xs text-[#A1A1AA]">
            {buyer ? `${buyer.name} (${TIERS[buyer.tier].name})` : 'Club comprador'}
          </div>
        </div>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        <Pill tone={starter ? 'warn' : 'neutral'}>{starter ? 'Titular' : 'Suplente'}</Pill>
        {p.transferListed && <Pill tone="warn">En venta</Pill>}
        {p.wantsOut && <Pill tone="bad">Quiere irse</Pill>}
        {p.clause !== null && (
          <Pill>
            {`Cláusula ${fmtMoney(p.clause)}`}
          </Pill>
        )}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <Figure label="Oferta" value={fmtMoney(d.bid.amount)} />
        <Figure label="Valor" value={fmtMoney(value)} />
        <Figure label="Múltiplo" value={`×${multiple.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} sub="del valor" />
      </div>
      {band.offers < 1 && (
        <p className={`mt-2 rounded-lg px-2 py-1.5 text-xs text-[#F5F5F7] ${toneBox.warn}`}>
          <b className="text-[#F59E0B]">Aprobación en {band.name}:</b> las ofertas por tus jugadores llegan rebajadas.
        </p>
      )}
      <OptionButtons game={game} d={d} act={act} say={say} toneFor={(id) => BID_TONE[id] ?? 'border-[#2C2C2E]'} />
    </Card>
  );
}

function bidsEmptyText(club: Club): string {
  const t = TIERS[club.tier];
  const buyer = TIERS[Math.max(1, club.tier - 1) as Tier];
  if (t.paidTransfers)
    return `Las ofertas de otros clubes llegan durante las ventanas (${WINDOWS_LABEL}). Los jugadores en venta son los candidatos preferidos; uno por encima del nivel de la división, en venta, recibe una oferta garantizada en la ventana de verano.`;
  if (buyer.paidTransfers)
    return `En la ${t.name} no hay traspasos pagos. Solo llega una oferta de liquidación de un club de la ${buyer.name} por un jugador por encima del nivel de la división que pongas en venta (ventana de verano).`;
  return `En la ${t.name} no hay traspasos pagos: no llegan ofertas por tus jugadores.`;
}

export function BidsSection({ game, club, act, say }: { game: Game; club: Club; act: Act; say: Say }) {
  const list = game.decisions.filter((d): d is BidDecision => d.kind === 'bid');
  return (
    <div className="mb-3">
      <h2 className="mb-2 px-1 font-display text-sm font-semibold uppercase tracking-wider text-[#A1A1AA]">
        Ofertas recibidas{list.length > 0 ? ` · ${list.length}` : ''}
      </h2>
      {list.length === 0 ? (
        <Card>
          <Empty>{bidsEmptyText(club)}</Empty>
        </Card>
      ) : (
        list.map((d) => <BidCard key={d.id} game={game} club={club} d={d} act={act} say={say} />)
      )}
    </div>
  );
}
