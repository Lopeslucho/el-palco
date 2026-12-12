/**
 * Panel de Solvencia: alerta de administración, caja exacta contra el tope de deuda (clubDebtCap, con paracaídas),
 * balance semanal proyectado con interés activo, y proyección anual (projectAnnual).
 */
import type { ReactNode } from 'react';
import {
  CALENDAR,
  ECONOMY,
  TIERS,
  annualCosts,
  clubDebtCap,
  fmtMoney,
  getPricingSimulation,
  infraWeekly,
  projectAnnual,
  tvFixedPerMatchday,
  weeklyCommercial,
  weeklyWages,
  type Club,
  type Game,
} from '../../engine';
import { Btn, Card, Stat } from '../kit';
import { fmtExact, fmtExactWeekly, pct, signedExact, signedMoney } from './format';

/** Línea de un desglose: concepto a la izquierda, importe a la derecha. */
export function Line({ label, value, sub, tone, strong }: { label: ReactNode; value: string; sub?: string; tone?: 'good' | 'bad' | 'muted'; strong?: boolean }) {
  const color = tone === 'good' ? 'text-[#10B981]' : tone === 'bad' ? 'text-[#EF4444]' : tone === 'muted' ? 'text-[#A1A1AA]' : 'text-[#F5F5F7]';
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1 ${strong ? 'mt-0.5 border-t border-[#2C2C2E] pt-1.5 font-semibold' : ''}`}>
      <div className="min-w-0">
        <div className={`truncate text-sm ${strong ? 'text-[#F5F5F7]' : 'text-[#A1A1AA]'}`}>{label}</div>
        {sub && <div className="truncate text-[11px] tabular-nums text-[#A1A1AA]/80">{sub}</div>}
      </div>
      <div className={`shrink-0 text-sm tabular-nums ${color}`}>{value}</div>
    </div>
  );
}

export function AdminAlert({ club, onLoans, onMarket }: { club: Club; onLoans: (() => void) | null; onMarket: () => void }) {
  if (club.adminWeeksLeft === null) return null;
  const cap = clubDebtCap(club);
  const shortfall = Math.max(0, -cap - club.balance);
  const weeks = club.adminWeeksLeft;
  return (
    <section role="alert" aria-label="Alerta de administración" className="shrink-0 rounded-xl border-2 border-[#EF4444] bg-[#EF4444]/15 p-2.5">
      <div className="flex items-start gap-3">
        <div className="shrink-0 rounded-lg bg-[#EF4444] px-3 py-1.5 text-center text-white">
          <div className="font-display text-2xl font-bold leading-none tabular-nums">{weeks}</div>
          <div className="text-[10px] font-semibold uppercase tracking-wider">{weeks === 1 ? 'semana' : 'semanas'}</div>
        </div>
        <div className="min-w-0">
          <h2 className="font-display text-base font-bold uppercase leading-tight text-[#F5F5F7]">Alerta de administración</h2>
          <p className="mt-0.5 text-xs text-[#F5F5F7]">
            Faltan <span className="font-semibold tabular-nums">{fmtExact(shortfall)}</span> para volver sobre el tope ({fmtExact(-cap)}). Si no, termina la partida.
          </p>
        </div>
      </div>
      <div className={`mt-2 grid gap-2 ${onLoans ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <Btn tone="danger" onClick={onMarket}>
          Vender en el Mercado
        </Btn>
        {onLoans && <Btn onClick={onLoans}>Préstamo bancario</Btn>}
      </div>
    </section>
  );
}

/** Barra desde la caja hasta el tope de deuda (rojo): su largo es el margen que queda. */
export function DebtBar({ balance, cap }: { balance: number; cap: number }) {
  const lo = Math.min(-cap, balance);
  const hi = Math.max(balance, 0);
  const span = hi - lo || 1;
  const x = (v: number) => ((v - lo) / span) * 100;
  const a = x(Math.min(-cap, balance));
  const b = x(Math.max(-cap, balance));
  const color = balance < -cap ? 'bg-[#EF4444]' : balance < 0 ? 'bg-[#F59E0B]' : 'bg-[#10B981]';
  const margin = balance + cap;
  return (
    <div className="mt-2" role="img" aria-label={`Caja ${fmtExact(balance)}; tope de deuda ${fmtExact(-cap)}; margen ${fmtExact(margin)}.`}>
      <div className="relative h-4 overflow-hidden rounded-md bg-[#121212]">
        <div className={`absolute inset-y-0 ${color}`} style={{ left: `${a}%`, width: `${Math.max(b - a, 0.8)}%` }} />
        <div className="absolute inset-y-0 w-px bg-[#F5F5F7]/70" style={{ left: `calc(${x(0)}% - 1px)` }} />
        <div className="absolute inset-y-0 w-1 bg-[#EF4444]" style={{ left: `calc(${x(-cap)}% - ${x(-cap) > 50 ? 4 : 0}px)` }} />
      </div>
      <div className="mt-1 flex justify-between gap-2 text-[11px] tabular-nums">
        <span className="text-[#EF4444]">Tope {fmtExact(-cap)}</span>
        <span className="text-[#A1A1AA]">Margen {fmtExact(margin)}</span>
      </div>
    </div>
  );
}

/** ¿El club del usuario juega de local en la liga esta semana? */
function homeLeagueMatch(game: Game, club: Club): boolean {
  if (game.week < CALENDAR.leagueStart || game.week > CALENDAR.leagueEnd) return false;
  const pairs = game.fixtures[club.tier]?.[game.week - CALENDAR.leagueStart] ?? [];
  return pairs.some(([h]) => h === club.id);
}

/** Balance semanal proyectado (mismas fórmulas que el motor aplica al avanzar la semana). */
export function weeklyProjection(game: Game, club: Club) {
  const cap = clubDebtCap(club);
  const wages = weeklyWages(club);
  const infra = infraWeekly(club);
  const loans = club.loans.reduce((s, l) => s + l.weekly, 0);
  const commercial = weeklyCommercial(club);
  const leagueWeek = game.week >= CALENDAR.leagueStart && game.week <= CALENDAR.leagueEnd;
  const tv = leagueWeek ? tvFixedPerMatchday(club.tier) : 0;
  const home = homeLeagueMatch(game, club);
  const sim = home ? getPricingSimulation(game, club.pricing.p, club.pricing.d) : null;
  const matchday = sim ? sim.gatePerMatch + sim.hospitalityPerMatch : 0;
  const interest = club.balance < 0 ? -club.balance * ECONOMY.weeklyInterest : 0;
  const net = commercial + tv + matchday - wages - infra - loans - interest;
  return { cap, wages, infra, loans, commercial, leagueWeek, tv, home, matchday, interest, net, after: club.balance + net };
}

/** Desglose del balance semanal proyectado (subpantalla Ingresos y egresos). */
export function WeeklyBreakdown({ game, club }: { game: Game; club: Club }) {
  const w = weeklyProjection(game, club);
  return (
    <div>
      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Balance proyectado · semana {game.week}</div>
      <Line label="Sponsor, naming y camisetas" value={`+${fmtExact(w.commercial)}`} tone="good" />
      <Line label="TV (reparto fijo)" sub={w.leagueWeek ? 'Por fecha de liga' : `Solo semanas ${CALENDAR.leagueStart}–${CALENDAR.leagueEnd}`} value={`+${fmtExact(w.tv)}`} tone={w.leagueWeek ? 'good' : 'muted'} />
      {w.home && <Line label="Taquilla y palcos (local)" value={`+${fmtExact(w.matchday)}`} tone="good" />}
      <Line label="Salarios" sub={`Presupuesto ${fmtExactWeekly(club.wageBudget)}`} value={`−${fmtExact(w.wages)}`} tone="bad" />
      <Line label="Infraestructura y staff" value={`−${fmtExact(w.infra)}`} tone="bad" />
      {w.loans > 0 && <Line label={`Cuotas de préstamos (${club.loans.length})`} value={`−${fmtExact(w.loans)}`} tone="bad" />}
      {w.interest > 0 && <Line label={`Intereses (${pct(ECONOMY.weeklyInterest, 2)} semanal)`} value={`−${fmtExact(w.interest)}`} tone="bad" />}
      <Line label="Balance de la semana" value={signedExact(w.net)} tone={w.net >= 0 ? 'good' : 'bad'} strong />
      <Line label="Caja al cierre de la semana" value={fmtExact(w.after)} tone={w.after < -w.cap ? 'bad' : undefined} />
      <p className="mt-1 text-xs text-[#A1A1AA]">Sin copas, primas por triunfo ni traspasos.</p>
    </div>
  );
}

/** Panel de solvencia compacto de Finanzas: caja exacta, balance semanal, barra del tope de deuda y paracaídas. */
export function SolvencyCompact({ game, club, right }: { game: Game; club: Club; right?: ReactNode }) {
  const w = weeklyProjection(game, club);
  const cap = w.cap;
  return (
    <section className="min-w-0 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Caja</div>
          <div className={`truncate font-display text-2xl min-[360px]:text-3xl font-bold leading-none tabular-nums ${club.balance < -cap ? 'text-[#EF4444]' : club.balance < 0 ? 'text-[#F59E0B]' : ''}`}>
            {fmtExact(club.balance)}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Balance semanal</div>
          <div className={`font-display text-lg font-bold leading-tight tabular-nums ${w.net >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>{signedExact(w.net)}</div>
        </div>
      </div>
      <DebtBar balance={club.balance} cap={cap} />
      <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1.5 text-[11px]">
        <span className={`rounded-full px-2 py-0.5 font-semibold ${club.parachute ? 'bg-[#F59E0B]/15 text-[#F59E0B]' : 'bg-[#2C2C2E] text-[#A1A1AA]'}`}>
          {club.parachute ? `Paracaídas: tope ${pct(ECONOMY.parachuteDebtRatio)}` : `Tope ${pct(ECONOMY.debtCapRatio)} del ingreso`}
        </span>
        {w.interest > 0 && <span className="rounded-full bg-[#F59E0B]/15 px-2 py-0.5 font-semibold tabular-nums text-[#F59E0B]">Interés −{fmtExactWeekly(w.interest)}</span>}
        {right}
      </div>
    </section>
  );
}

export function SolvencyPanel({ game, club }: { game: Game; club: Club }) {
  const cap = clubDebtCap(club);
  const wages = weeklyWages(club);
  const infra = infraWeekly(club);
  const loans = club.loans.reduce((s, l) => s + l.weekly, 0);
  const commercial = weeklyCommercial(club);
  const leagueWeek = game.week >= CALENDAR.leagueStart && game.week <= CALENDAR.leagueEnd;
  const tv = leagueWeek ? tvFixedPerMatchday(club.tier) : 0;
  const home = homeLeagueMatch(game, club);
  const sim = home ? getPricingSimulation(game, club.pricing.p, club.pricing.d) : null;
  const matchday = sim ? sim.gatePerMatch + sim.hospitalityPerMatch : 0;
  const interest = club.balance < 0 ? -club.balance * ECONOMY.weeklyInterest : 0;
  const net = commercial + tv + matchday - wages - infra - loans - interest;
  const after = club.balance + net;
  return (
    <Card title="Solvencia">
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Caja</div>
          <div className={`truncate font-display text-2xl min-[360px]:text-3xl font-bold leading-none tabular-nums ${club.balance < -cap ? 'text-[#EF4444]' : club.balance < 0 ? 'text-[#F59E0B]' : ''}`}>
            {fmtExact(club.balance)}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Tope de deuda</div>
          <div className="font-display text-lg font-bold tabular-nums text-[#EF4444]">{fmtExact(-cap)}</div>
          <div className="text-[11px] tabular-nums text-[#A1A1AA]">
            {pct(club.parachute ? ECONOMY.parachuteDebtRatio : ECONOMY.debtCapRatio)} del ingreso anual
          </div>
        </div>
      </div>
      <DebtBar balance={club.balance} cap={cap} />
      {club.parachute && (
        <div className="mt-2 rounded-lg border border-[#F59E0B]/60 bg-[#F59E0B]/10 p-2 text-xs text-[#F5F5F7]">
          <b className="text-[#F59E0B]">Paracaídas:</b> temporada siguiente al descenso desde la {TIERS[club.parachute].name}. El tope es el {pct(ECONOMY.parachuteDebtRatio)} del ingreso de la{' '}
          {TIERS[club.tier].name}; desde la próxima temporada vuelve al {pct(ECONOMY.debtCapRatio)}.
        </div>
      )}
      {club.balance < 0 && (
        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-[#F59E0B]/50 bg-[#F59E0B]/10 px-2 py-1.5">
          <span className="min-w-0 text-sm text-[#F5F5F7]">Interés activo ({pct(ECONOMY.weeklyInterest, 2)} semanal)</span>
          <span className="shrink-0 text-sm font-semibold tabular-nums text-[#F59E0B]">−{fmtExactWeekly(interest)}</span>
        </div>
      )}

      <div className="mt-3 text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">Balance semanal proyectado · semana {game.week}</div>
      <Line label="Sponsor, naming y camisetas" value={`+${fmtExact(commercial)}`} tone="good" />
      <Line label="TV (reparto fijo)" sub={leagueWeek ? 'Por fecha de liga' : `Solo semanas ${CALENDAR.leagueStart}–${CALENDAR.leagueEnd}`} value={`+${fmtExact(tv)}`} tone={leagueWeek ? 'good' : 'muted'} />
      {sim && <Line label="Taquilla y palcos (local)" sub="Con los precios aplicados" value={`+${fmtExact(matchday)}`} tone="good" />}
      <Line label="Salarios" sub={`Presupuesto ${fmtExactWeekly(club.wageBudget)}`} value={`−${fmtExact(wages)}`} tone="bad" />
      <Line label="Infraestructura y staff" value={`−${fmtExact(infra)}`} tone="bad" />
      {loans > 0 && <Line label={`Cuotas de préstamos (${club.loans.length})`} value={`−${fmtExact(loans)}`} tone="bad" />}
      {interest > 0 && <Line label="Intereses del descubierto" value={`−${fmtExact(interest)}`} tone="bad" />}
      <Line label="Balance de la semana" value={signedExact(net)} tone={net >= 0 ? 'good' : 'bad'} strong />
      <Line label="Caja al cierre de la semana" value={fmtExact(after)} tone={after < -cap ? 'bad' : undefined} />
      <p className="mt-1 text-xs text-[#A1A1AA]">Sin copas, primas por triunfo ni traspasos. Si la caja cae bajo el tope, se activa la alerta de administración ({ECONOMY.adminAlertWeeks} semanas).</p>
    </Card>
  );
}

export function AnnualProjection({ club }: { club: Club }) {
  const a = projectAnnual(club);
  const costs = annualCosts(club);
  const margin = a.total - costs;
  return (
    <Card title="Proyección anual">
      <div className="grid grid-cols-2 gap-1.5">
        <Stat label="Ingreso proyectado" value={fmtMoney(a.total)} sub={`Ancla ${fmtMoney(TIERS[club.tier].annualRevenue)}`} />
        <Stat label="Margen operativo" value={signedMoney(margin)} tone={margin >= 0 ? 'good' : 'bad'} sub="sin traspasos ni copas" />
      </div>
      <div className="mt-1">
        <Line label="TV (fija + mérito medio)" value={fmtMoney(a.tv)} />
        <Line label="Sponsor principal" value={fmtMoney(a.sponsor)} sub={club.sponsor ? undefined : 'Sin contrato: valor de referencia'} />
        <Line label="Camisetas" value={fmtMoney(a.merch)} />
        {TIERS[club.tier].namingEnabled && <Line label="Naming del estadio" value={fmtMoney(a.naming)} />}
        <Line label="Abonos" value={fmtMoney(a.seasonTickets)} />
        <Line label="Taquilla (entrada suelta)" value={fmtMoney(a.gate)} />
        <Line label="Palcos y consumo" value={fmtMoney(a.hospitality)} />
        <Line label={`Salarios + infraestructura (${CALENDAR.weeks} sem.)`} value={`−${fmtMoney(costs)}`} tone="bad" strong />
      </div>
    </Card>
  );
}
