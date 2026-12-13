import { fmtMoney, getLoanOutStatus, setLoanListed, setTransferListed, valueOf, type Club, type Game, type Player } from '../../engine';
import { clubLabel } from '../clubLabel';
import { Btn, Card, Empty, Pill, type Act, type Say, type Tab } from '../kit';
import { fmtRange, liquidationHint } from '../squad/helpers';
import { OvrBadge, PosChip } from '../squad/chips';

/** Estado de la cesión de un jugador marcado «para ceder»: interesado de la ventana o el motivo corto. */
function loanHint(game: Game, p: Player): string {
  const { block, offer } = getLoanOutStatus(game, p.id);
  if (offer) return `Interesado: ${clubLabel(game.clubs[offer.destId], 'un club')} · confirmá en su ficha`;
  return block ?? 'Sin interesados';
}

/**
 * Salidas marcadas por el presidente: lista de transferibles y disponibles para cesión, con quitado rápido.
 * Marcar no vende ni cede: las ofertas llegan al Mercado y la cesión se confirma desde la ficha (Ceder).
 */
export function TransferListCard({ game, club, act, say, goTo }: { game: Game; club: Club; act: Act; say: Say; goTo: (t: Tab) => void }) {
  const list = club.squad.filter((p) => p.transferListed && !p.loanFrom).sort((a, b) => b.ovr - a.ovr);
  const forLoan = club.squad.filter((p) => p.loanListed && !p.loanFrom).sort((a, b) => b.ovr - a.ovr);
  return (
    <Card title={`Salidas marcadas · ${list.length + forLoan.length}`}>
      {list.length + forLoan.length === 0 ? (
        <>
          <Empty>No hay jugadores en venta ni para ceder. Se marcan desde la ficha de cada jugador, en el Plantel.</Empty>
          <Btn tone="ghost" full onClick={() => goTo('plantel')}>
            Ir al Plantel
          </Btn>
        </>
      ) : (
        <ul>
          {list.map((p) => {
            const liq = liquidationHint(game, club, p);
            return (
              <li key={p.id} className="flex min-h-[56px] min-w-0 items-center gap-2.5 border-b border-line/50 py-2 last:border-b-0">
                <OvrBadge ovr={p.ovr} tier={club.tier} />
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <PosChip pos={p.pos} starter={false} size="sm" />
                    <span className="truncate text-sm font-semibold text-ink">{p.name}</span>
                  </div>
                  <div className="mt-0.5 truncate text-xs tabular-nums text-mute">
                    {p.age} años · valor <b className="font-semibold text-ink">{fmtMoney(valueOf(p, club))}</b>
                  </div>
                  {liq && (
                    <div className="mt-0.5 flex flex-wrap items-center gap-1">
                      <Pill tone="info">Sobre el nivel</Pill>
                      {liq.possible && (
                        <span className="text-[11px] tabular-nums text-info">
                          Liquidación {liq.buyerDivision}: {fmtRange(liq)}
                          {liq.now ? '' : ' (en verano)'}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={`Quitar de la venta a ${p.name}`}
                  onClick={() => say(act((g) => setTransferListed(g, p.id, false).message))}
                  className="min-h-[44px] min-w-[44px] shrink-0 rounded-xl border border-line px-3 text-sm font-bold text-ink active:bg-raised"
                >
                  Quitar
                </button>
              </li>
            );
          })}
          {forLoan.map((p) => (
            <li key={`c${p.id}`} className="flex min-h-[56px] min-w-0 items-center gap-2.5 border-b border-line/50 py-2 last:border-b-0">
              <OvrBadge ovr={p.ovr} tier={club.tier} />
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-1.5">
                  <PosChip pos={p.pos} starter={false} size="sm" />
                  <span className="truncate text-sm font-semibold text-ink">{p.name}</span>
                  <Pill tone="info">Para ceder</Pill>
                </div>
                <div className="mt-0.5 truncate text-xs text-mute">
                  <span className="tabular-nums">{p.age}</span> años · {loanHint(game, p)}
                </div>
              </div>
              <button
                type="button"
                aria-label={`Quitar de cesión a ${p.name}`}
                onClick={() => say(act((g) => setLoanListed(g, p.id, false).message))}
                className="min-h-[44px] min-w-[44px] shrink-0 rounded-xl border border-line px-3 text-sm font-bold text-ink active:bg-raised"
              >
                Quitar
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
