import { useState, type ReactNode } from 'react';
import { PLAYERS, fmtMoney, fmtWeekly, type Club, type Decision, type Game, type Player } from '../../engine';
import { resolveWith } from '../decisions/DecisionCard';
import { Btn, Pill, Screen, Stat, tint, type Act, type Say } from '../kit';
import { DockButton } from '../shell/ActionDock';
import { RenewalAsk, RenewalOptions, renewalDockLabel, renewalNote } from './ContractPreview';
import { ActionScreen, PlayerStrip, actionButtons, type ActionId } from './PlayerActions';
import { EffDelta, MoraleDot, PlayerBadges, type RowFlags } from './PlayerRow';
import { OvrBadge, PosChip } from './chips';
import { contractLabel, moraleQual, toneText } from './helpers';

/** "Dan Fletcher" → ["Dan", "Fletcher"]: nombre chico arriba y apellido grande, como en un zócalo de TV. */
function splitName(name: string): [string, string] {
  const parts = name.trim().split(/\s+/);
  return parts.length < 2 ? ['', name] : [parts[0]!, parts.slice(1).join(' ')];
}

/** Celda de la franja inferior de la cabecera: rótulo y dato. */
function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 px-2.5 first:pl-0 last:pr-0">
      <div className="label truncate">{label}</div>
      <div className="mt-0.5 flex min-w-0 items-baseline gap-1 font-display text-lg font-bold leading-none">{children}</div>
    </div>
  );
}

/** Nombre corto de cada premio (la ficha no tiene scroll). */
const AWARD_SHORT: Record<string, string> = {
  'Goleador de la División': 'Goleador',
  'Mejor Jugador de la División': 'Mejor jugador',
  'Jugador de la Hinchada': 'De la hinchada',
};

const fmtOvr = (n: number): string => n.toLocaleString('es-AR', { maximumFractionDigits: 1 });

/**
 * Ficha del jugador (0 scroll): cabecera fuerte (OVR con el metal de su nivel, nombre de zócalo, puesto, estado),
 * franja de OVR efectivo, moral y contrato; valor y sueldo; carrera; cláusulas y premios. Acciones fijas abajo
 * (Renovar, venta, cesión, rescisión), cada una con su subpantalla de confirmación.
 */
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
  const [sub, setSub] = useState<ActionId | 'renew' | null>(null);
  if (!p || !flags) return null;
  const moral = moraleQual(p.morale);
  const actions = actionButtons(game, club, p);
  const awards = p.awards ?? [];
  const back = () => setSub(null);
  const blocked = actions.find((a) => a.block && a.id !== 'loan')?.block ?? null;
  const [first, last] = splitName(p.name);
  const lastYear = p.years <= 1 && !p.loanFrom;
  const shownAwards = awards.slice(-3).reverse();
  return (
    <>
      <Screen
        title="Ficha del jugador"
        onBack={onClose}
        backLabel="Plantel"
        footer={
          <div className="space-y-1">
            {p.loanFrom && (
              <p className="truncate text-[11px] text-mute">
                Cedido por {game.clubs[p.loanFrom]?.name ?? 'otro club'}: pagás el {Math.round(p.loanShare * 100)} % y vuelve al cierre.
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              {!p.loanFrom && (
                <Btn full tone={renewal ? 'primary' : 'neutral'} onClick={() => setSub('renew')}>
                  {renewal ? 'Renovar (pendiente)' : 'Renovar'}
                </Btn>
              )}
              {actions.map((a, i) => (
                <div key={a.id} className={`min-w-0 ${i === actions.length - 1 && (actions.length + (p.loanFrom ? 0 : 1)) % 2 === 1 ? 'col-span-2' : ''}`}>
                  <Btn full tone={a.id === 'release' ? 'ghost' : 'neutral'} disabled={a.block !== null} onClick={() => setSub(a.id)}>
                    {a.id === 'release' ? (
                      <span className={`flex flex-col items-center leading-tight ${a.block ? '' : 'text-bad'}`}>
                        <span>{a.label}</span>
                        <span className="text-[11px] font-medium tabular-nums opacity-90">{a.detail}</span>
                      </span>
                    ) : a.id === 'loan' && a.block ? (
                      <span className="flex flex-col items-center leading-tight">
                        <span>{a.label}</span>
                        <span className="text-[11px] font-medium">{a.block}</span>
                      </span>
                    ) : (
                      a.label
                    )}
                  </Btn>
                </div>
              ))}
            </div>
            {blocked && <p className="truncate text-[11px] text-warn">{blocked}</p>}
          </div>
        }
      >
        <div className="stagger space-y-2">
          <section
            aria-label={`${p.name}, ${p.pos === 'POR' ? 'arquero' : p.pos.toLowerCase()}`}
            className="surface relative overflow-hidden rounded-2xl p-3"
            style={{ backgroundImage: `linear-gradient(115deg, ${tint(club.primary, 0.26)} 0%, ${tint(club.primary, 0.07)} 55%, transparent 100%)` }}
          >
            <div className="flex min-w-0 items-center gap-3">
              <OvrBadge ovr={p.ovr} pot={p.pot} tier={club.tier} size="lg" />
              <div className="min-w-0 flex-1">
                {first && <div className="truncate text-xs font-semibold uppercase tracking-[0.16em] text-mute">{first}</div>}
                <h3 className="line-clamp-2 break-words font-display text-[28px] font-extrabold uppercase leading-[0.95] tracking-wide text-ink">{last}</h3>
                <div className="mt-1.5 flex min-w-0 items-center gap-2 text-xs text-mute">
                  <PosChip pos={p.pos} starter={flags.starter} />
                  <span className="shrink-0 font-semibold tabular-nums text-ink">{p.age} años</span>
                  <span className="truncate">{p.personality}</span>
                </div>
              </div>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1">
              {flags.starter ? <Pill tone="good">Titular</Pill> : <Pill>Suplente</Pill>}
              {p.youth && <Pill>Cantera</Pill>}
              <PlayerBadges p={p} flags={flags} />
            </div>
            <div className="mt-2.5 grid grid-cols-3 divide-x divide-line border-t border-line/70 pt-2.5">
              <Cell label="Efectivo">
                <span className="tabular-nums text-ink">{fmtOvr(flags.eff)}</span>
                <EffDelta ovr={p.ovr} eff={flags.eff} className="text-[11px]" />
              </Cell>
              <Cell label="Moral">
                <MoraleDot morale={p.morale} />
                <span className={`truncate ${toneText[moral.tone ?? 'none']}`}>{moral.label}</span>
              </Cell>
              <Cell label="Contrato">
                <span className={`truncate ${p.loanFrom ? 'text-info' : lastYear ? 'text-warn' : 'text-ink'}`}>{p.loanFrom ? 'Cedido' : lastYear ? 'Vence' : contractLabel(p.years)}</span>
              </Cell>
            </div>
          </section>

          <div className="grid grid-cols-2 gap-2">
            <Stat label="Valor de mercado" value={fmtMoney(flags.value)} sub={p.paid > 0 ? `costó ${fmtMoney(p.paid)}` : 'libre o cantera'} />
            <Stat
              label="Sueldo"
              value={fmtWeekly(p.wage)}
              sub={p.loanFrom ? 'cedido' : p.underpaid ? 'mal pago: moral topeada' : undefined}
              tone={p.underpaid ? 'bad' : undefined}
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Stat label="PJ" value={String(p.careerApps)} sub={`${p.apps} esta temp.`} />
            <Stat label="Goles" value={String(p.careerGoals)} sub={`${p.goals} esta temp.`} />
            <Stat label="En el club" value={String(p.seasonsAtClub)} sub={p.seasonsAtClub === 1 ? 'temporada' : 'temporadas'} />
          </div>

          {!p.loanFrom && (
            <dl className="grid grid-cols-3 gap-2 rounded-xl border border-line/60 bg-bg/40 px-2.5 py-2 text-sm">
              <div className="min-w-0">
                <dt className="label truncate">Cláusula</dt>
                <dd className="truncate font-semibold tabular-nums text-ink">{p.clause !== null ? fmtMoney(p.clause) : 'No'}</dd>
              </div>
              <div className="min-w-0">
                <dt className="label truncate">Bonos</dt>
                <dd className="truncate font-semibold text-ink">{p.bonuses ? 'Sí' : 'No'}</dd>
              </div>
              <div className="min-w-0">
                <dt className="label truncate">Si desciende</dt>
                <dd className="truncate font-semibold tabular-nums text-ink">{p.relegationCut ? `−${Math.round(PLAYERS.relegationCut * 100)} %` : 'Sin rebaja'}</dd>
              </div>
            </dl>
          )}
          {shownAwards.length > 0 && (
            <div className="flex min-w-0 flex-wrap items-center gap-1" aria-label="Premios">
              {shownAwards.map((a) => (
                <Pill key={`${a.kind}:${a.season}`} tone="warn">
                  ★ {AWARD_SHORT[a.kind] ?? a.kind} · T{a.season}
                </Pill>
              ))}
              {awards.length > shownAwards.length && <Pill>+{awards.length - shownAwards.length}</Pill>}
            </div>
          )}
        </div>
      </Screen>

      {/* Las subpantallas van fuera de la ficha: dentro de una Screen animada quedarían corridas. */}
      {sub === 'renew' && <RenewScreen game={game} club={club} p={p} starter={flags.starter} renewal={renewal} act={act} say={say} onBack={back} />}
      {sub && sub !== 'renew' && <ActionScreen kind={sub} game={game} club={club} p={p} starter={flags.starter} act={act} say={say} onBack={back} onGone={onClose} />}
    </>
  );
}

/** Subpantalla «Renovar contrato»: elegir una de las 5 opciones y confirmar con el botón fijo (sin decisión pendiente es informativa). */
function RenewScreen({ game, club, p, starter, renewal, act, say, onBack }: { game: Game; club: Club; p: Player; starter: boolean; renewal: Decision | null; act: Act; say: Say; onBack: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const valid = picked !== null && (renewal?.options.some((o) => o.id === picked) ?? false) ? picked : null;
  const confirm = () => {
    if (!renewal || !valid) return;
    resolveWith(act, say, renewal.id, valid);
    onBack();
  };
  return (
    <Screen
      title="Renovar contrato"
      onBack={onBack}
      backLabel="Ficha"
      right={renewal ? <Pill tone="warn">Pendiente</Pill> : undefined}
      dock={renewal ? <DockButton disabled={!valid} onClick={confirm}>{renewalDockLabel(game, p.id, valid, renewal)}</DockButton> : undefined}
    >
      <PlayerStrip p={p} tier={club.tier} starter={starter} />
      <div className="mt-2">
        <RenewalAsk game={game} playerId={p.id} />
      </div>
      <div className="mt-2">
        <RenewalOptions game={game} playerId={p.id} renewal={renewal} selected={picked} onSelect={setPicked} />
      </div>
      {!renewal && <p className="mt-2 text-xs text-mute">{renewalNote(p.years)}</p>}
    </Screen>
  );
}
