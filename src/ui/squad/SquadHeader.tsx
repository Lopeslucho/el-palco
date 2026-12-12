import { PLAYERS, TIERS, fmtMoney, loanOutCount, loansInCount, teamOvr, weeklyWages, type Club, type Game } from '../../engine';
import { Stat } from '../kit';
import { contagionRisk, divisionAvgWages, lowMoraleStarters, moraleQual, toneBox } from './helpers';

function Quota({ label, value, tone }: { label: string; value: string; tone?: 'bad' | 'warn' }) {
  const color = tone === 'bad' ? 'text-[#EF4444]' : tone === 'warn' ? 'text-[#F59E0B]' : 'text-[#F5F5F7]';
  return (
    <span className="whitespace-nowrap">
      <span className="text-[#A1A1AA]">{label} </span>
      <b className={`tabular-nums ${color}`}>{value}</b>
    </span>
  );
}

/** Franja de resumen del plantel: OVR del XI, moral media (cualitativa), masa salarial contra la división y cupos. */
export function SquadHeader({ game, club }: { game: Game; club: Club }) {
  const n = club.squad.length;
  const gk = club.squad.some((p) => p.pos === 'POR' && !p.loanFrom);
  const loansIn = club.squad.filter((p) => p.loanFrom).length;
  const pendingLoans = loansInCount(game, club) - loansIn;
  const out = loanOutCount(club);
  const ovr = teamOvr(club);
  const t = TIERS[club.tier];
  const wages = weeklyWages(club);
  const avg = divisionAvgWages(game, club);
  const moral = moraleQual(club.squad.reduce((s, p) => s + p.morale, 0) / Math.max(1, n));
  const risk = contagionRisk(club);
  return (
    <section className="mb-3 min-w-0 rounded-xl border border-[#2C2C2E] bg-[#1C1C1E] p-2" aria-label="Resumen del plantel">
      <div className="grid grid-cols-3 gap-1.5">
        <Stat label="OVR del XI" value={ovr.toFixed(1)} sub={`división ${t.ovrMin}–${t.ovrMax}`} tone={ovr < t.ovrMin ? 'bad' : ovr > t.ovrMax ? 'good' : undefined} />
        <Stat label="Moral media" value={risk ? 'Riesgo' : moral.label} sub={risk ? 'de contagio' : 'del plantel'} tone={risk ? 'bad' : moral.tone === 'info' ? undefined : moral.tone} />
        <Stat
          label="Sueldos/sem"
          value={fmtMoney(wages)}
          sub={`media div. ${fmtMoney(avg)}`}
          tone={wages > club.wageBudget ? 'bad' : wages > avg ? 'warn' : undefined}
        />
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 px-1 text-xs">
        <Quota label="Plantel" value={`${n}/${PLAYERS.maxSquad}`} tone={n < PLAYERS.minSquad ? 'bad' : n >= PLAYERS.maxSquad ? 'warn' : undefined} />
        <Quota label="Mín." value={String(PLAYERS.minSquad)} />
        <Quota label="Cesiones in" value={`${loansIn}/${PLAYERS.maxLoansIn}${pendingLoans > 0 ? ` +${pendingLoans}` : ''}`} tone={loansIn >= PLAYERS.maxLoansIn ? 'warn' : undefined} />
        <Quota label="out" value={`${out}/${PLAYERS.maxLoansOut}`} tone={out >= PLAYERS.maxLoansOut ? 'warn' : undefined} />
      </div>
      {risk && (
        <p className={`mt-2 rounded-lg px-2 py-1.5 text-xs text-[#F5F5F7] ${toneBox.bad}`}>
          <b className="text-[#EF4444]">Riesgo de contagio:</b> {lowMoraleStarters(club)} titulares con la moral por el piso. Si siguen así, baja la moral de todo el
          plantel.
        </p>
      )}
      {(n < PLAYERS.minSquad || !gk) && (
        <p className={`mt-2 rounded-lg px-2 py-1.5 text-xs text-[#F5F5F7] ${toneBox.bad}`}>
          <b className="text-[#EF4444]">Plantel incompleto:</b> {n} jugadores{gk ? '' : ' y ningún arquero propio'}. Hacen falta {PLAYERS.minSquad} con arquero; si no, al
          cierre de la ventana se completa de emergencia.
        </p>
      )}
    </section>
  );
}
