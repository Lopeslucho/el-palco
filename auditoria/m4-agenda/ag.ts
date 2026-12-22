import { advanceWeek, bestXI, createCareer, doAgenda, getAgenda, ledgerIncome, resolveDecision, userClub, xiMorale, TIERS, lambdas, type Game, type Tier, sideFactors, toBars, AGENDA } from '/home/user/w-m4-age/src/engine';
import { BOTS } from '/home/user/w-m4-age/src/tests/bots';

const bot = BOTS.competent;
const fact = [1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800];
const pois = (l: number, k: number) => Math.exp(-l) * l ** k / (fact[k] as number);
function xpts(lh: number, la: number, home: boolean): number {
  let w = 0, d = 0, l = 0;
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) { const p = pois(lh, i) * pois(la, j); if (i > j) w += p; else if (i === j) d += p; else l += p; }
  return 3 * (home ? w : l) + d;
}
function prep(g: Game): void {
  bot.week(g);
  const tried = new Set<string>();
  const key = (d: any) => `${d.id}:${d.kind === 'proposal' ? d.proposal.round : 0}`;
  for (let i = 0; i < 50; i++) {
    const d = g.decisions.find((x) => !tried.has(key(x)));
    if (!d) break;
    tried.add(key(d));
    resolveDecision(g, d.id, bot.decide(g, d));
  }
}
const fork = (g: Game): Game => structuredClone({ ...g, news: [...g.news] }) as Game;
function snap(g: Game) {
  const u = userClub(g);
  const squad = u.squad.filter((p) => !p.loanFrom);
  return { xi: xiMorale(bestXI(u)), sq: squad.reduce((s, p) => s + p.morale, 0) / squad.length, ap: u.approval, conf: u.manager.confidence, bal: (100 * u.balance) / TIERS[u.tier].annualRevenue, fan: Math.log(u.fanbase), pot: u.squad.reduce((s, p) => s + p.pot, 0) };
}
/** Valor de lo que cambia al instante, en «puntos»; las apuestas, por su esperanza con las probabilidades del partido. */
function value(g: Game, c: Game, id: string): number {
  const a = snap(g), b = snap(c);
  let ap = b.ap - a.ap, conf = b.conf - a.conf, mo = b.xi - a.xi;
  if (id === 'nota' || id === 'informe') {
    const u = userClub(c);
    const pair = c.fixtures[u.tier][c.week - 5]!.find(([h, x]) => h === u.id || x === u.id)!;
    const home = c.clubs[pair[0]]!, away = c.clubs[pair[1]]!;
    const fh = sideFactors(home, bestXI(home), { home: true, neutral: false, opponent: away });
    const fa = sideFactors(away, bestXI(away), { home: false, neutral: false, opponent: home });
    const [lh, la] = lambdas(toBars(fh).total - toBars(fa).total);
    let w = 0, d = 0, l = 0;
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) { const p = pois(lh, i) * pois(la, j); if (i > j) w += p; else if (i === j) d += p; else l += p; }
    if (pair[0] !== u.id) [w, l] = [l, w];
    if (id === 'nota') {
      const N = AGENDA.nota;
      ap += w * N.win.approval + d * N.draw.approval + l * N.loss.approval;
      mo += w * N.win.morale + d * N.draw.morale + l * N.loss.morale;
    } else conf += (w + d) * AGENDA.informe.confidence;
  }
  return 0.03 * mo + 0.01 * (b.sq - a.sq) + 0.12 * ap + (a.conf < 45 ? 0.06 : 0.015) * conf + (b.bal - a.bal) + 50 * (b.fan - a.fan) + 0.2 * (b.pot - a.pot);
}
export interface Row { tier: number; seed: number; season: number; pts: number; xpts: number; inc: number; approval: number; net: number; conf: number; mor: number }
const [tierS, seed0S, nS, mode, seasonsS] = process.argv.slice(2);
const tier = Number(tierS) as Tier;
const bestCount: Record<string, number> = {}, seen: Record<string, number> = {};
let weeks = 0, weeksNone = 0;
let seedX = 12345;
const rnd = () => ((seedX = (seedX * 1103515245 + 12345) % 2147483648) / 2147483648);
for (let seed = Number(seed0S); seed < Number(seed0S) + Number(nS); seed++) {
  const g = createCareer({ seed, tier });
  for (let s = 0; s < Number(seasonsS ?? 2) && !g.gameOver; s++) {
    const s0 = g.season;
    let xp = 0, inc = 0, approval = 0, net = 0, conf = 0, mor = 0, n = 0;
    while (!g.gameOver && g.season === s0) {
      prep(g);
      if (mode !== 'none' && !g.closing) {
        const v = getAgenda(g);
        const opts = v.options.filter((o) => o.available);
        if (opts.length) {
          if (mode === 'random') doAgenda(g, opts[Math.floor(rnd() * opts.length)]!.id);
          else {
            let best: string | null = null, bv = 1e-9;
            for (const o of opts) {
              const c = fork(g);
              doAgenda(c, o.id);
              const val = value(g, c, o.id);
              if (val > bv) { bv = val; best = o.id; }
            }
            weeks++;
            for (const o of opts) seen[o.id] = (seen[o.id] ?? 0) + 1;
            if (best) { bestCount[best] = (bestCount[best] ?? 0) + 1; doAgenda(g, best as any); } else weeksNone++;
          }
        }
      }
      if (g.week === 44) { const u = userClub(g); inc = ledgerIncome(u.ledger); approval = u.approval; net = u.balance / TIERS[u.tier].annualRevenue; }
      if (g.week <= 42) { const u = userClub(g); conf += u.manager.confidence; mor += xiMorale(bestXI(u)); n++; }
      const t = userClub(g).tier;
      const rep = advanceWeek(g, { auto: true });
      const m = rep.matches.find((x) => x.comp === 'Liga');
      if (m) xp += xpts(m.lambdas[0], m.lambdas[1], m.home === g.userId);
    }
    const h = g.history.at(-1);
    if (h && h.season === s0) console.log(JSON.stringify({ tier, seed, season: s, pts: h.points, xpts: xp, inc: inc / TIERS[h.tier].annualRevenue, approval, net, conf: conf / n, mor: mor / n }));
  }
}
if (mode === 'best') console.log(JSON.stringify({ bestCount, seen, weeks, weeksNone }));
