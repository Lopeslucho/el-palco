/**
 * Panel de Solvencia: caja exacta como cifra protagonista, medidor contra el tope de deuda (clubDebtCap, con
 * paracaídas), alerta de administración integrada, balance semanal proyectado con interés activo y proyección
 * anual (projectAnnual).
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
  getSolvencyForecast,
  infraWeekly,
  loanInterestAhead,
  loansWeekly,
  projectAnnual,
  tvFixedPerMatchday,
  weeklyCommercial,
  weeklyWages,
  type Club,
  type Game,
} from '../../engine';
import { Btn, COLORS, Pill, tint } from '../kit';
import { FlowRow, HeroFigure, useEntered, type Tone } from './Bars';
import { fmtExact, fmtExactWeekly, pct, signedExact, signedMoney } from './format';

/** Línea de un desglose: concepto a la izquierda, importe a la derecha. */
export function Line({ label, value, sub, tone, strong }: { label: ReactNode; value: string; sub?: string; tone?: 'good' | 'bad' | 'muted'; strong?: boolean }) {
  const color = tone === 'good' ? 'text-ok' : tone === 'bad' ? 'text-bad' : tone === 'muted' ? 'text-mute' : 'text-ink';
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1 ${strong ? 'mt-0.5 border-t border-line pt-1.5 font-semibold' : ''}`}>
      <div className="min-w-0">
        <div className={`truncate text-sm ${strong ? 'text-ink' : 'text-mute'}`}>{label}</div>
        {sub && <div className="truncate text-[11px] tabular-nums text-mute/80">{sub}</div>}
      </div>
      <div className={`shrink-0 text-sm tabular-nums ${color}`}>{value}</div>
    </div>
  );
}

type Health = { tone: Exclude<Tone, 'info' | 'mute'>; label: string };

/** Estado de la caja frente al tope (solo presentación). */
function healthOf(club: Club, cap: number): Health {
  if (club.adminWeeksLeft !== null) return { tone: 'bad', label: 'Administración' };
  if (club.balance < -cap) return { tone: 'bad', label: 'Bajo el tope' };
  if (club.balance < 0) return { tone: 'warn', label: 'En descubierto' };
  return { tone: 'ok', label: 'Solvente' };
}

const GLOW: Record<Health['tone'], string> = { ok: COLORS.green, warn: COLORS.amber, bad: COLORS.red };

/**
 * Medidor de solvencia: va del tope de deuda (izquierda) a la caja o a £0. El tramo claro es el descubierto que
 * todavía se puede usar, el sólido es caja propia; bajo el tope, el tramo rojo es lo que falta. Se revela al entrar.
 */
export function DebtMeter({ balance, cap }: { balance: number; cap: number }) {
  const on = useEntered();
  const lo = Math.min(-cap, balance);
  const hi = Math.max(balance, 0);
  const span = hi - lo || 1;
  const x = (v: number) => ((v - lo) / span) * 100;
  const margin = balance + cap;
  const below = balance < -cap;
  const zero = x(0);
  const capAt = x(-cap);
  return (
    <div role="img" aria-label={`Caja ${fmtExact(balance)}; tope de deuda ${fmtExact(-cap)}; ${below ? `faltan ${fmtExact(-margin)}` : `margen ${fmtExact(margin)}`}.`}>
      <div className="relative mt-3 h-3">
        <div className="absolute inset-0 overflow-hidden rounded-full bg-bg">
          <div className="absolute inset-0 transition-[clip-path] duration-[400ms] ease-out-soft" style={{ clipPath: on ? 'inset(0 0 0 0)' : 'inset(0 100% 0 0)' }}>
            {below ? (
              <div className="absolute inset-y-0 left-0 bg-bad" style={{ width: `${capAt}%` }} />
            ) : balance >= 0 ? (
              <>
                <div className="absolute inset-y-0 left-0 bg-ok/30" style={{ width: `${zero}%` }} />
                <div className="absolute inset-y-0 right-0 bg-ok" style={{ left: `${zero}%` }} />
              </>
            ) : (
              <div className="absolute inset-y-0 left-0 bg-warn" style={{ width: `${x(balance)}%` }} />
            )}
          </div>
        </div>
        {/* £0 y tope: marcas finas que sobresalen de la pista. */}
        {zero > 2 && zero < 98 && <div className="absolute -inset-y-1 w-0.5 rounded-full bg-ink/70" style={{ left: `calc(${zero}% - 1px)` }} />}
        <div className="absolute -inset-y-1 w-1 rounded-full bg-bad" style={{ left: `calc(${capAt}% - ${capAt > 50 ? 4 : 0}px)` }} />
      </div>
      <div className="mt-1.5 flex items-baseline justify-between gap-2 text-[11px] tabular-nums">
        <span className="min-w-0 truncate text-mute">
          Tope <span className="font-semibold text-bad">{fmtExact(-cap)}</span>
        </span>
        <span className="shrink-0 text-mute">
          {below ? 'Faltan' : 'Margen'} <span className={`font-semibold ${below ? 'text-bad' : 'text-ink'}`}>{fmtExact(below ? -margin : margin)}</span>
        </span>
      </div>
    </div>
  );
}

/** Bloque de la alerta de administración dentro del panel: cuenta regresiva y salidas (Mercado y préstamo). */
function AdminBlock({ club, cap, onLoans, onMarket }: { club: Club; cap: number; onLoans: (() => void) | null; onMarket: () => void }) {
  const weeks = club.adminWeeksLeft ?? 0;
  const recovered = club.balance >= -cap;
  return (
    <div role="alert" aria-label="Alerta de administración" className="mt-3 rounded-xl border border-bad/50 bg-bad/10 p-2.5">
      <div className="flex items-center gap-2.5">
        <div className="shrink-0 rounded-lg bg-bad px-2.5 py-1 text-center text-bg">
          <div className="font-display text-2xl font-bold leading-none tabular-nums">{weeks}</div>
          <div className="text-[9px] font-bold uppercase tracking-wider">{weeks === 1 ? 'semana' : 'semanas'}</div>
        </div>
        <p className="min-w-0 text-xs leading-snug text-ink">
          {recovered ? (
            <>La caja ya volvió sobre el tope: la alerta se levanta al cerrar la semana.</>
          ) : (
            <>
              <b className="font-semibold">Alerta de administración.</b> Si la caja no vuelve sobre el tope en este plazo, termina la partida.
            </>
          )}
        </p>
      </div>
      <div className={`mt-2 grid gap-2 ${onLoans ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <Btn tone="danger" onClick={onMarket}>
          Vender en el Mercado
        </Btn>
        {onLoans && <Btn onClick={onLoans}>Préstamo bancario</Btn>}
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
  // La caja paga la cuota completa; se muestra separada en intereses (resultado y FFP) y capital (financiación).
  const loan = loansWeekly(club);
  const loans = loan.total;
  const commercial = weeklyCommercial(club);
  const leagueWeek = game.week >= CALENDAR.leagueStart && game.week <= CALENDAR.leagueEnd;
  const tv = leagueWeek ? tvFixedPerMatchday(club.tier) : 0;
  const home = homeLeagueMatch(game, club);
  const sim = home ? getPricingSimulation(game, club.pricing.p, club.pricing.d) : null;
  const matchday = sim ? sim.gatePerMatch + sim.hospitalityPerMatch : 0;
  const interest = club.balance < 0 ? -club.balance * ECONOMY.weeklyInterest : 0;
  const net = commercial + tv + matchday - wages - infra - loans - interest;
  return { cap, wages, infra, loans, loanInterest: loan.interest, loanCapital: loan.capital, commercial, leagueWeek, tv, home, matchday, interest, net, after: club.balance + net };
}

/** Desglose del balance semanal proyectado (subpantalla Ingresos y egresos). */
export function WeeklyBreakdown({ game, club }: { game: Game; club: Club }) {
  const w = weeklyProjection(game, club);
  const rows: { label: string; sub?: string; value: number; tone: Tone }[] = [
    { label: 'Sponsor, naming y camisetas', value: w.commercial, tone: 'ok' },
    { label: 'TV (reparto fijo)', sub: w.leagueWeek ? 'Por fecha de liga' : `Solo semanas ${CALENDAR.leagueStart}–${CALENDAR.leagueEnd}`, value: w.tv, tone: w.leagueWeek ? 'ok' : 'mute' },
    ...(w.home ? [{ label: 'Taquilla y palcos (local)', value: w.matchday, tone: 'ok' as const }] : []),
    { label: 'Salarios', sub: `Presupuesto ${fmtExactWeekly(club.wageBudget)}`, value: -w.wages, tone: 'bad' },
    { label: 'Infraestructura y staff', value: -w.infra, tone: 'bad' },
    ...(w.loans > 0
      ? [
          { label: 'Intereses del préstamo', value: -w.loanInterest, tone: 'bad' as const },
          { label: 'Devolución de capital', sub: 'Sale de la caja; no es gasto ni cuenta en el FFP', value: -w.loanCapital, tone: 'bad' as const },
        ]
      : []),
    ...(w.interest > 0 ? [{ label: `Intereses (${pct(ECONOMY.weeklyInterest, 2)} semanal)`, value: -w.interest, tone: 'bad' as const }] : []),
  ];
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return (
    <section className="surface animate-enter-up rounded-2xl p-3.5">
      <HeroFigure
        label={`Balance proyectado · semana ${game.week}`}
        value={signedExact(w.net)}
        tone={w.net >= 0 ? 'ok' : 'bad'}
        sub={
          <>
            Caja al cierre de la semana <span className={`font-semibold ${w.after < -w.cap ? 'text-bad' : 'text-ink'}`}>{fmtExact(w.after)}</span>
          </>
        }
      />
      <ul className="mt-3 border-t border-line pt-1.5">
        {rows.map((r, i) => (
          <FlowRow key={r.label} label={r.label} sub={r.sub} value={r.value > 0 ? `+${fmtExact(r.value)}` : r.value < 0 ? fmtExact(r.value) : '£0'} ratio={Math.abs(r.value) / max} tone={r.tone} index={i} />
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-mute">Sin copas, primas por triunfo ni traspasos.</p>
    </section>
  );
}

/**
 * Panel de solvencia de Finanzas: caja exacta grande con su estado, balance de la semana, medidor contra el tope
 * de deuda y, si corre, la alerta de administración con sus salidas.
 */
export function SolvencyHero({ game, club, onLoans, onMarket, onRescue }: { game: Game; club: Club; onLoans: (() => void) | null; onMarket: () => void; onRescue: () => void }) {
  const w = weeklyProjection(game, club);
  const cap = w.cap;
  const h = healthOf(club, cap);
  const admin = club.adminWeeksLeft !== null;
  const forecast = getSolvencyForecast(game);
  const warned = forecast.level !== 'ok';
  return (
    <section
      aria-label="Solvencia"
      className={`surface relative shrink-0 animate-enter-up overflow-hidden rounded-2xl p-3.5 ${admin ? 'border-bad/70' : ''}`}
      style={{ backgroundImage: `radial-gradient(120% 90% at 100% 0%, ${tint(GLOW[h.tone], 0.12)}, transparent 62%)` }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="label">Caja</span>
        <Pill tone={h.tone === 'ok' ? 'good' : h.tone}>{h.label}</Pill>
      </div>
      <div
        className={`mt-0.5 truncate font-display text-[40px] font-bold leading-none tracking-tight tabular-nums min-[360px]:text-[46px] ${h.tone === 'ok' ? 'text-ink' : h.tone === 'warn' ? 'text-warn' : 'text-bad'}`}
      >
        {fmtExact(club.balance)}
      </div>
      <div className="mt-1.5 flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs tabular-nums">
        <span className="text-mute">
          Esta semana <span className={`text-sm font-bold ${w.net >= 0 ? 'text-ok' : 'text-bad'}`}>{signedExact(w.net)}</span>
        </span>
        {w.interest > 0 && (
          <span className="text-mute">
            · interés <span className="font-semibold text-warn">−{fmtExactWeekly(w.interest)}</span>
          </span>
        )}
      </div>
      <DebtMeter balance={club.balance} cap={cap} />
      {!admin && warned && (
        <button
          type="button"
          onClick={onRescue}
          aria-label={`${forecast.summary || 'Aviso de caja'} Ver medidas de rescate`}
          className={`mt-2 flex min-h-[44px] w-full min-w-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-left active:bg-raised ${forecast.level === 'rojo' ? 'border-bad/60 bg-bad/10' : 'border-warn/50 bg-warn/10'}`}
        >
          <span className={`line-clamp-2 min-w-0 flex-1 text-xs font-semibold leading-snug ${forecast.level === 'rojo' ? 'text-bad' : 'text-warn'}`}>
            {forecast.summary || 'Al ritmo actual la caja se acerca al tope de deuda.'}
          </span>
          <span className="shrink-0 text-xs font-semibold text-ink">
            Medidas <span aria-hidden>›</span>
          </span>
        </button>
      )}
      {!admin && !warned && (
        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5">
          <Pill tone={club.parachute ? 'warn' : 'neutral'}>
            {club.parachute ? `Paracaídas: tope ${pct(ECONOMY.parachuteDebtRatio)} del ingreso` : `Tope: ${pct(ECONOMY.debtCapRatio)} del ingreso anual`}
          </Pill>
        </div>
      )}
      {admin && <AdminBlock club={club} cap={cap} onLoans={onLoans} onMarket={onMarket} />}
    </section>
  );
}

export function AnnualProjection({ club }: { club: Club }) {
  const a = projectAnnual(club);
  const costs = annualCosts(club);
  // Solo los intereses del préstamo son costo operativo; la devolución de capital es financiación.
  const loanInterest = loanInterestAhead(club);
  const margin = a.total - costs - loanInterest;
  const rows: { label: string; sub?: string; value: number }[] = [
    { label: 'TV (fija + mérito medio)', value: a.tv },
    { label: 'Sponsor principal', value: a.sponsor, sub: club.sponsor ? undefined : 'Sin contrato: valor de referencia' },
    { label: 'Camisetas', value: a.merch },
    ...(TIERS[club.tier].namingEnabled ? [{ label: 'Naming del estadio', value: a.naming }] : []),
    { label: 'Abonos', value: a.seasonTickets },
    { label: 'Taquilla (entrada suelta)', value: a.gate },
    { label: 'Gastronomía y palcos', value: a.hospitality },
  ];
  const max = Math.max(1, costs, loanInterest, ...rows.map((r) => r.value));
  return (
    <section className="surface animate-enter-up rounded-2xl p-3.5">
      <HeroFigure
        label="Margen operativo del año"
        value={signedMoney(margin)}
        tone={margin >= 0 ? 'ok' : 'bad'}
        sub={
          <>
            Ingreso proyectado <span className="font-semibold text-ink">{fmtMoney(a.total)}</span> · ancla {fmtMoney(TIERS[club.tier].annualRevenue)}
          </>
        }
      />
      <ul className="mt-3 border-t border-line pt-1.5">
        {rows.map((r, i) => (
          <FlowRow key={r.label} label={r.label} sub={r.sub} value={fmtMoney(r.value)} ratio={r.value / max} tone="ok" index={i} />
        ))}
        <FlowRow label="Salarios e infraestructura" sub={`${CALENDAR.weeks} semanas`} value={`−${fmtMoney(costs)}`} ratio={costs / max} tone="bad" index={rows.length} />
        {loanInterest > 0 && (
          <FlowRow label="Intereses del préstamo" sub={`Próximas ${CALENDAR.weeks} semanas`} value={`−${fmtExact(loanInterest)}`} ratio={loanInterest / max} tone="bad" index={rows.length + 1} />
        )}
      </ul>
      <p className="mt-2 text-[11px] text-mute">{loanInterest > 0 ? 'Sin traspasos, copas ni devolución de capital.' : 'Sin traspasos ni copas.'}</p>
    </section>
  );
}
