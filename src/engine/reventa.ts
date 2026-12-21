/**
 * Más opciones · «Vender con % de reventa» (oferta por un jugador del usuario).
 *
 * Se cobra `1 − discount` del monto de la oferta ahora y el club se guarda en el jugador (`Player.resale`) un acuerdo:
 * si ese club lo vende dentro de `seasons` temporadas, el club del usuario cobra `profitShare` de la ganancia (precio de
 * la reventa − lo que pagó el comprador), con tope `capShare` × lo que pagó. Si no lo vende, al cierre de la última
 * temporada se tasa a su valor de mercado de entonces (en la división del vendedor de aquel día, para que subir de
 * división del comprador no infle nada): cobra solo quien creció. Si el jugador vuelve al club del usuario, el acuerdo
 * se anula; si lo sueltan libre, no hay venta y no hay cobro. Va al renglón `transfersIn` (cuenta en el FFP).
 * Sin azar: nunca toca `g.rng`.
 */
import { MAS_OPCIONES } from './tiers.config';
import type { Club, Game, Player, ResaleDeal } from './types';
import { credit } from './economy';
import { addNews, club as getClub, fmtExact } from './util';
import { playerValue, roundMoney } from './valuation';

const R = MAS_OPCIONES.resale;

export interface ResaleTerms {
  /** Lo que se cobra ahora. */
  now: number;
  /** Fracción de la ganancia que se cobra después. */
  share: number;
  /** Lo máximo que se puede cobrar después. */
  cap: number;
  seasons: number;
}

/** Números exactos de «Vender con % de reventa» para una oferta de `amount`. */
export function resaleTerms(amount: number): ResaleTerms {
  const now = roundMoney(amount * (1 - R.discount));
  return { now, share: R.profitShare, cap: roundMoney(now * R.capShare), seasons: R.seasons };
}

/** Anota el acuerdo en el jugador ya vendido (después de `sellPlayer`). `now` = lo que pagó el comprador. */
export function startResale(g: Game, seller: Club, player: Player, now: number): void {
  player.resale = {
    to: seller.id,
    share: R.profitShare,
    base: now,
    ref: playerValue(player, seller.tier),
    tier: seller.tier,
    cap: roundMoney(now * R.capShare),
    until: g.season + R.seasons,
  };
}

function pay(g: Game, deal: ResaleDeal, p: Player, amount: number, why: string): number {
  const to = getClub(g, deal.to);
  const x = Math.min(deal.cap, roundMoney(amount * deal.share));
  if (x > 0) {
    credit(to, 'transfersIn', x);
    if (to.isUser) addNews(g, `Reventa de ${p.name}: ${why}. Cobrás ${fmtExact(x)}.`);
  }
  delete p.resale;
  return x;
}

/**
 * Un club IA vendió a `player` por `price` (0 si lo cambió sin plata): cobra el club del acuerdo sobre la ganancia (o la
 * tasación de hoy, si es mayor) y el acuerdo se cierra. Devuelve lo cobrado. Llamarlo antes de sacarlo del plantel no importa: no toca el plantel.
 */
export function settleResaleOnSale(g: Game, player: Player, price: number): number {
  const deal = player.resale;
  if (!deal) return 0;
  // Las ventas de la IA no siguen el mercado (compensaciones, descartes): nunca paga menos que la tasación de hoy.
  const growth = deal.ref > 0 ? playerValue(player, deal.tier) / deal.ref - 1 : 0;
  return pay(g, deal, player, Math.max(0, price - deal.base, deal.base * growth), `lo vendieron por ${fmtExact(price)}`);
}

/**
 * Al cierre de temporada: anula los acuerdos de jugadores que volvieron al club del usuario y tasa los que cumplieron su
 * plazo (cobra `share` × lo que valoriza respecto de `ref`, sobre lo que pagó el comprador). Devuelve cuánto se cobró.
 */
export function settleExpiredResales(g: Game): number {
  let total = 0;
  for (const c of Object.values(g.clubs)) {
    for (const p of c.squad) {
      const deal = p.resale;
      if (!deal) continue;
      if (c.id === deal.to) {
        delete p.resale;
        continue;
      }
      if (g.season < deal.until) continue;
      const growth = deal.ref > 0 ? playerValue(p, deal.tier) / deal.ref - 1 : 0;
      total += pay(g, deal, p, Math.max(0, deal.base * growth), `cumplió el plazo y su valor de mercado subió ${Math.round(Math.max(0, growth) * 100)} %`);
    }
  }
  return total;
}
