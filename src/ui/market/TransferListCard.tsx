import { fmtMoney, setTransferListed, valueOf, type Club, type Game } from '../../engine';
import { Btn, Card, Empty, Pill, type Act, type Say, type Tab } from '../kit';
import { fmtRange, liquidationHint } from '../squad/helpers';

/** Jugadores en la lista de transferibles, con quitado rápido. */
export function TransferListCard({ game, club, act, say, goTo }: { game: Game; club: Club; act: Act; say: Say; goTo: (t: Tab) => void }) {
  const list = club.squad.filter((p) => p.transferListed && !p.loanFrom).sort((a, b) => b.ovr - a.ovr);
  return (
    <Card title={`En venta · ${list.length}`}>
      {list.length === 0 ? (
        <>
          <Empty>No hay jugadores en venta. Se ponen en venta desde la ficha de cada jugador, en el Plantel.</Empty>
          <Btn tone="ghost" full onClick={() => goTo('plantel')}>
            Ir al Plantel
          </Btn>
        </>
      ) : (
        <ul>
          {list.map((p) => {
            const liq = liquidationHint(game, club, p);
            return (
              <li key={p.id} className="flex min-h-[52px] min-w-0 items-center gap-2 border-b border-[#2C2C2E]/60 py-1.5 last:border-b-0">
                <span className="w-10 shrink-0 rounded-md bg-[#121212] py-1 text-center font-display text-xl font-bold tabular-nums">{p.ovr}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{p.name}</div>
                  <div className="truncate text-xs tabular-nums text-neutral-400">
                    {p.pos} · {p.age} años · valor {fmtMoney(valueOf(p, club))}
                  </div>
                  {liq && (
                    <div className="mt-0.5 flex flex-wrap items-center gap-1">
                      <Pill tone="info">Sobre el nivel</Pill>
                      {liq.possible && (
                        <span className="text-[11px] tabular-nums text-sky-200">
                          Liquidación {liq.buyerDivision}: {fmtRange(liq)}
                          {liq.now ? '' : ' (en verano)'}
                        </span>
                      )}
                    </div>
                  )}
                </div>
                <div className="shrink-0">
                  <Btn tone="ghost" ariaLabel={`Quitar de la venta a ${p.name}`} onClick={() => say(act((g) => setTransferListed(g, p.id, false).message))}>
                    Quitar
                  </Btn>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
