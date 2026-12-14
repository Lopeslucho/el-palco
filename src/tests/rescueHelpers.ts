/** Ayudas de los tests de quiebra y rescates (no es un test). */
import { createCareer, getSolvencyForecast, userClub, type Game, type Result, type Tier } from '../engine';

export type Mood = 'buena' | 'normal' | 'mala';

/** Pone al club del usuario en una posición de la tabla (1 = puntero) con `p` partidos jugados y esa racha. */
export function setStanding(g: Game, position: number, form: Result[]): void {
  const u = userClub(g);
  const rows = Object.values(g.tables[u.tier]);
  const others = rows.filter((r) => r.id !== u.id);
  const order: string[] = others.map((r) => r.id);
  order.splice(position - 1, 0, u.id);
  order.forEach((id, i) => {
    const r = g.tables[u.tier][id]!;
    r.p = 12;
    r.pts = (order.length - i) * 3;
    r.gf = 0;
    r.ga = 0;
  });
  u.form = form;
}

export function setMood(g: Game, mood: Mood): void {
  if (mood === 'buena') setStanding(g, 1, ['G', 'G', 'G', 'G', 'G']);
  else if (mood === 'mala') setStanding(g, 20, ['P', 'P', 'P', 'P', 'P']);
  else setStanding(g, 10, ['G', 'E', 'P', 'E', 'G']);
}

/** Baja la caja desde un valor sano hasta que el aviso pase al nivel pedido. */
export function forceLevel(g: Game, level: 'amarillo' | 'rojo'): void {
  const u = userClub(g);
  const cap = getSolvencyForecast(g).capBalance;
  const rev = Math.abs(cap) / 0.35;
  for (let frac = 1.2; frac >= -0.4; frac -= 0.005) {
    u.balance = cap + frac * rev;
    if (getSolvencyForecast(g).level === level) return;
  }
  throw new Error(`No se pudo forzar el nivel ${level}`);
}

/** Carrera lista para probar rescates: semana intermedia de liga, ánimo normal y aviso amarillo. */
export function rescueGame(seed: number, tier: Tier, week = 12, mood: Mood = 'normal', level: 'amarillo' | 'rojo' = 'amarillo'): Game {
  const g = createCareer({ seed, tier });
  g.week = week;
  g.preseason.pricingDone = true;
  const u = userClub(g);
  u.seasonTickets = u.seasonTickets || Math.round(u.fanbase * 0.3);
  setMood(g, mood);
  forceLevel(g, level);
  return g;
}
