/**
 * Repite las mediciones del cansancio (`LOAD`). Desde la raíz:
 *   node_modules/.bin/jiti auditoria/m4-cansancio/medir.ts <metas|rotacion|copa|inv1> <desde> <hasta>
 * Variables: `TIER` (6 por defecto), `OVR='{"matchGain":31}'` para probar valores sin tocar la config y `ROOT` para medir
 * otro árbol (p. ej. un worktree de la base). Unos 3 s por semilla (copa e inv1 algo más): partir en 2 procesos.
 */
const root: string = process.env.ROOT ?? require('path').resolve(__dirname, '../..');
const E = require(root + '/src/engine');
const B = require(root + '/src/tests/bots');
if (process.env.OVR) Object.assign(E.LOAD, JSON.parse(process.env.OVR));
const [mode, from, to] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4])];
const tier = Number(process.env.TIER ?? 6);
const seeds = Array.from({ length: to - from + 1 }, (_, i) => from + i);
const f = (x: number, d = 2): string => x.toFixed(d);
const clubs = (g: any): any[] => Object.values(g.clubs);

/** Juega la semana y devuelve cuántas lesiones nuevas hubo entre los clubes elegidos. */
function week(g: any, who: (c: any) => boolean): number {
  const prev = new Map<number, number>();
  for (const c of clubs(g)) if (who(c)) for (const p of c.squad) prev.set(p.id, p.injury);
  B.botWeek(g, B.BOTS.competent);
  let n = 0;
  for (const c of clubs(g)) if (who(c)) for (const p of c.squad) if (p.injury > Math.max((prev.get(p.id) ?? 0) - 1, 0)) n++;
  return n;
}

/** Jugadores con 5+ partidos, lesiones por plantel y OVR que resta el cansancio al once de liga (2 temporadas). */
function metas(): void {
  let n = 0, five = 0, inj = 0, young = 0, youngN = 0, old = 0, oldN = 0;
  for (const seed of seeds) {
    const g = E.createCareer({ seed });
    for (let s = 0; s < 2 && !g.gameOver; s++) {
      const season = g.season;
      while (!g.gameOver && g.season === season && g.week <= E.CALENDAR.leagueEnd) {
        if (g.week >= E.CALENDAR.leagueStart && E.loadPenalty)
          for (const c of clubs(g))
            for (const x of E.bestXI(c)) {
              const p = x.player;
              if (!p || p.pos === 'POR') continue;
              if (p.age <= 29) { young += E.loadPenalty(p); youngN++; } else if (p.age >= 32) { old += E.loadPenalty(p); oldN++; }
            }
        inj += week(g, () => true);
      }
      for (const c of clubs(g)) { n++; five += c.squad.filter((p: any) => p.apps >= 5).length; }
      while (!g.gameOver && g.season === season) B.botWeek(g, B.BOTS.competent);
    }
  }
  console.log(`5+ ${f(five / n)} · lesiones ${f(inj / n)} · OVR perdido ≤29 ${f(young / youngN, 3)} · 32+ ${f(old / oldN, 3)} (${n} clubes-temporada)`);
}

/** Temporada 1 del usuario con cada pedido al DT: OVR del once, lesiones (reales y esperadas en liga) y puntos. */
function rotacion(): void {
  for (const rotation of Object.keys(E.LOAD.rotation.options)) {
    let xi = 0, w = 0, inj = 0, exp = 0, pts = 0, five = 0;
    for (const seed of seeds) {
      const g = E.createCareer({ seed, tier });
      g.clubs[g.userId].rotation = rotation;
      while (!g.gameOver && g.season === 1 && g.week <= E.CALENDAR.leagueEnd) {
        const u = g.clubs[g.userId];
        if (g.week >= E.CALENDAR.leagueStart) {
          const now = E.bestXI(u);
          xi += E.xiOvr(now);
          w++;
          for (const x of now) if (x.player && x.player.id >= 0) exp += E.injuryChance(u, x.player, u);
        }
        inj += week(g, (c) => c.isUser);
      }
      pts += g.tables[tier][g.userId].pts;
      five += g.clubs[g.userId].squad.filter((p: any) => p.apps >= 5).length;
    }
    const n = seeds.length;
    console.log(`N${tier} ${rotation}: OVR once ${f(xi / w)} · lesiones ${f(inj / n)} (esperadas en liga ${f(exp / n)}) · puntos ${f(pts / n, 1)} · 5+ ${f(five / n, 1)}`);
  }
}

/** En cada semana de Copa del usuario, las 3 alineaciones sobre el mismo estado. */
function copa(): void {
  const acc: Record<string, number[]> = {};
  let n = 0;
  for (const seed of seeds) {
    const g = E.createCareer({ seed, tier });
    while (!g.gameOver && g.season <= 2) {
      const d = g.decisions.find((x: any) => x.kind === 'cupLineup');
      if (d) {
        n++;
        for (const o of d.options) {
          // Al partido de Copa se llega con la carga de la fecha de liga de la misma semana.
          const before = structuredClone(g);
          for (const x of E.bestXI(before.clubs[before.userId])) if (x.player && x.player.id >= 0) E.addMatchLoad(x.player);
          before.cupPlan = { season: before.season, week: before.week, choice: o.id };
          const xiCup = E.xiOvr(E.matchXI(before, before.clubs[before.userId], 'Copa'));
          const h = structuredClone(g);
          E.resolveDecision(h, d.id, o.id);
          B.botWeek(h, B.BOTS.competent);
          const u = h.clubs[h.userId];
          const a = (acc[o.id] ??= [0, 0, 0, 0]);
          a[0]! += xiCup;
          a[1]! += E.xiOvr(E.bestXI(u));
          a[2]! += u.squad.filter((p: any) => p.injury > 0).length;
          a[3]! += h.cup.alive.includes(h.userId) ? 1 : 0;
        }
      }
      B.botWeek(g, B.BOTS.competent);
    }
  }
  for (const [k, a] of Object.entries(acc))
    console.log(`N${tier} ${k}: OVR en la copa ${f(a[0]! / n)} · en la liga siguiente ${f(a[1]! / n)} · lesionados ${f(a[2]! / n)} · sigue vivo ${f((100 * a[3]!) / n, 0)} % (${n} rondas)`);
}

/** Invariante 1 (precios): neto justo − abusivo, sin el premio por ascenso, en N6, N4 y N2. */
function inv1(): void {
  for (const t of [6, 4, 2]) {
    const gaps = seeds.map((seed) => {
      const net = (p: number, d: number): number => {
        const g = E.createCareer({ seed, tier: t });
        B.botSeason(g, B.fairWithPricing(p, d));
        const h = g.history.at(-1);
        return h.net - (h.promoPrize ?? 0);
      };
      return net(1, 0.1) - net(1.5, 0.25);
    });
    console.log(`N${t}: diferencia media ${f(gaps.reduce((a, b) => a + b, 0) / gaps.length, 0)} · gana la justa ${gaps.filter((x) => x > 0).length}/${gaps.length}`);
  }
}

({ metas, rotacion, copa, inv1 })[mode as 'metas']();
