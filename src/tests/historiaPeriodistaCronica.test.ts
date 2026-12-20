/**
 * Siguiente paso — historia de la temporada, periodista del club y crónica: generador de textos puro, azar aislado
 * (`g.rng` intacto), 6–8 columnas por temporada, memoria con tope, historia elegida por contexto con efectos una sola
 * vez, crónica en texto plano y partidas viejas que migran y juegan.
 */
import { describe, expect, it } from 'vitest';
import {
  CHRONICLE_GRAMMAR,
  COLUMN_GRAMMAR,
  SOUL,
  advanceWeek,
  buildChronicle,
  buildColumn,
  clubAge,
  clubFoundedYear,
  createCareer,
  createRng,
  fanCeiling,
  expand,
  getSeasonStory,
  migrateGame,
  noteClassic,
  pressJournalist,
  pressWeek,
  remember,
  resolveStory,
  startStory,
  storyCandidates,
  userClub,
  type ClosingMovement,
  type Game,
  type StoryState,
  type Tier,
} from '../engine';
import { BOTS, botSeason, botWeek } from './bots';

const snap = (g: Game): string => JSON.stringify(g);
const clone = (g: Game): Game => migrateGame(JSON.parse(snap(g)) as Game);

function midSeason(seed: number, tier: Tier, week = 20): Game {
  const g = createCareer({ seed, tier });
  while (g.week < week && !g.gameOver) botWeek(g, BOTS.competent);
  g.decisions = [];
  return g;
}

const memoryOf = (g: Game): NonNullable<Game['soul']['memory']> => g.soul.memory ?? [];
const mv = (position: number, promoted = false, relegated = false): ClosingMovement => ({ next: 4, position, promoted, relegated });

describe('Generador de textos', () => {
  const G = { origen: ['Hola #nombre#, #saludo.cap#, {x}.'], nombre: ['Ana', 'Beto'], saludo: ['buen día', 'qué tal #nombre#'] };

  it('es determinístico: misma semilla y mismas variables dan el mismo texto', () => {
    for (let s = 1; s <= 20; s++) expect(expand(G, 'origen', createRng(s), { x: 'ok' })).toBe(expand(G, 'origen', createRng(s), { x: 'ok' }));
    const set = new Set(Array.from({ length: 30 }, (_, s) => expand(G, 'origen', createRng(s + 1), { x: 'ok' })));
    expect(set.size).toBeGreaterThan(1);
  });

  it('reemplaza #regla#, #regla.cap# y {var} sin dejar restos de # ni {', () => {
    const out = expand(G, 'origen', createRng(3), { x: 'ok' });
    expect(out).toMatch(/^Hola (Ana|Beto), (Buen día|Qué tal (Ana|Beto)), ok\.$/);
    expect(out).not.toMatch(/[#{}]/);
    // Regla desconocida, variable que falta y llaves sueltas: se descartan.
    const rough = expand({ o: ['a #nada# b {falta} c { d } e # f'] }, 'o', createRng(1));
    expect(rough).not.toMatch(/[#{}]/);
    expect(rough).toBe('a b c d e f');
    expect(expand(G, 'noExiste', createRng(1))).toBe('');
  });

  it('tiene tope de recursión: una regla que se llama a sí misma termina', () => {
    const out = expand({ o: ['x #o# y'] }, 'o', createRng(1));
    expect(typeof out).toBe('string');
    expect(out.length).toBeLessThan(200);
    expect(out).not.toMatch(/[#{}]/);
  });

  it('un valor de variable con # o { no se vuelve a interpretar', () => {
    expect(expand({ o: ['Club {n}'] }, 'o', createRng(1), { n: 'FC #1 {x}' })).toBe('Club FC #1 {x}');
  });

  it('las gramáticas del periodista y de la crónica salen limpias para cualquier semilla', () => {
    const vars = { club: 'Corringdale Rovers', dt: 'Pat Lowry', pos: '4.º', tier: 'League Two', pj: 12, meta: 'mitad de tabla', tribuna: 'la tribuna acompaña', forma: '3 victorias al hilo', memo: 'el presidente vetó el pedido de X', pts: 70, esperado: '9.º', season: 3, n: 4, jugador: 'Ana Pérez', goles: 12, golesPalabra: 'goles', g: 1, e: 0, p: 1, copa: 'Octavos de final', titulo: 'La casa llena', goal: 'agotar las entradas 5 veces' };
    for (const grammar of [COLUMN_GRAMMAR, CHRONICLE_GRAMMAR])
      for (const origin of Object.keys(grammar).filter((k) => k.startsWith('columna_') || k.startsWith('res_') || ['racha', 'racha_corta', 'goleador', 'clasicos', 'copa_campeon', 'copa_cayo', 'historia_ok', 'historia_no'].includes(k)))
        for (let s = 1; s <= 25; s++) {
          const t = expand(grammar, origin, createRng(s), vars);
          expect(t.length, origin).toBeGreaterThan(10);
          expect(t, origin).not.toMatch(/[#{}<>]/);
          expect(t, origin).not.toMatch(/\s{2}|\s[,.]/);
        }
  });
});

describe('Azar aislado: nada de esto mueve g.rng', () => {
  it('startStory, remember, noteClassic, buildColumn, pressWeek, resolveStory y buildChronicle dejan g.rng idéntico byte a byte', () => {
    const g = midSeason(5, 4, 20);
    const u = userClub(g);
    const before = JSON.stringify(g.rng);
    startStory(g);
    remember(g, 'veto', 'el presidente vetó el pedido de Fulano');
    noteClassic(g, Object.keys(g.clubs).find((id) => id !== u.id) as string, false, false, false);
    buildColumn(g);
    pressWeek(g, { season: g.season, week: g.week, matches: [], news: [], income: 0, expense: 0 });
    const verdict = resolveStory(g, u, mv(5));
    buildChronicle(g, { season: g.season, year: g.year, tier: u.tier, position: 5, points: 50, promoted: false, relegated: false, cup: 'Octavos de final', net: 0, balance: 0, approval: 50 }, verdict, ['Extra.']);
    expect(JSON.stringify(g.rng)).toBe(before);
  });

  it('con otra memoria y otro relato, la trayectoria del azar de la temporada es la misma (semana por semana)', () => {
    const a = midSeason(9, 4, 8);
    const b = clone(a);
    b.soul.memory = Array.from({ length: SOUL.press.memoryMax }, (_, i) => ({ season: 1, week: 1, kind: 'veto' as const, text: `el presidente vetó el pedido de Jugador ${i}` }));
    b.soul.story = { id: 'lleno', season: b.season, target: 5, progress: 0, status: 'active' };
    for (let w = a.week; w < 40; w++) {
      advanceWeek(a, { auto: true });
      advanceWeek(b, { auto: true });
      expect(JSON.stringify(b.rng), `semana ${w}`).toBe(JSON.stringify(a.rng));
    }
  });

  it('dos corridas iguales terminan idénticas (historia, columnas y crónica son determinísticas)', () => {
    const run = (): string => {
      const g = createCareer({ seed: 21, tier: 4 });
      botSeason(g, BOTS.competent);
      return JSON.stringify([g.rng, g.soul, g.history, g.news]);
    };
    expect(run()).toBe(run());
  });
});

describe('Periodista y columnas', () => {
  it('el periodista y su medio salen de la semilla y no cambian durante la carrera', () => {
    const g = createCareer({ seed: 33, tier: 4 });
    const j = pressJournalist(g);
    expect(j.name.length).toBeGreaterThan(5);
    expect(j.outlet.length).toBeGreaterThan(5);
    botSeason(g, BOTS.competent);
    expect(pressJournalist(g)).toEqual(j);
    const names = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => pressJournalist(createCareer({ seed: s, tier: 4 })).name));
    expect(names.size).toBeGreaterThan(1);
  });

  it('hay 6–8 columnas por temporada, firmadas por el periodista y en texto plano', () => {
    for (const seed of [1, 2, 3]) {
      const g = createCareer({ seed, tier: 4 });
      const j = pressJournalist(g);
      for (let s = 1; s <= 2; s++) {
        const season = g.season;
        let columns = 0;
        let lastSeen = g.soul.press?.season === season ? g.soul.press.last : 0;
        while (!g.gameOver && g.season === season) {
          const newsBefore = g.news.length;
          botWeek(g, BOTS.competent);
          const last = g.soul.press?.season === season ? g.soul.press.last : 0;
          if (last !== lastSeen && last > 0) {
            columns++;
            const col = g.news.slice(Math.max(0, newsBefore - 1)).find((n) => n.text.startsWith('Columna de '));
            expect(col, `semilla ${seed} temporada ${season}`).toBeDefined();
            expect(col?.text).toContain(j.name);
            expect(col?.text).toContain(j.outlet);
            expect(col?.text).not.toMatch(/[#{}<>]/);
          }
          lastSeen = last;
        }
        expect(columns, `semilla ${seed} temporada ${season}`).toBeGreaterThanOrEqual(6);
        expect(columns, `semilla ${seed} temporada ${season}`).toBeLessThanOrEqual(8);
      }
    }
  });

  it('el tono sigue la tabla: arriba suena a éxito y abajo a crisis (sin contradecirse con la tribuna)', () => {
    const g = midSeason(4, 4, 20);
    const u = userClub(g);
    const rows = Object.values(g.tables[u.tier]);
    // Arriba de todo, con aprobación alta.
    for (const r of rows) { r.p = 15; r.pts = 20; }
    (g.tables[u.tier][u.id] as { pts: number }).pts = 40;
    u.approval = 80;
    u.form = ['G', 'G', 'G', 'G', 'G'];
    const good = buildColumn(g);
    expect(good).not.toMatch(/ya no perdona|no deja nada para festejar|dejó de ser un susto/);
    (g.tables[u.tier][u.id] as { pts: number }).pts = 1;
    u.approval = 20;
    u.form = ['P', 'P', 'P', 'E', 'P'];
    const bad = buildColumn(g);
    expect(bad).not.toMatch(/se ilusiona|empieza a ilusionarse|sin complejos|la tribuna acompaña/);
  });
});

describe('Memoria del periodista', () => {
  it('guarda decisiones con tope de 30: descarta las más viejas', () => {
    const g = midSeason(2, 4, 10);
    g.soul.memory = undefined;
    for (let i = 0; i < 50; i++) remember(g, 'dilema', `ante «Caso ${i}» el presidente eligió «A»`);
    const mem = memoryOf(g);
    expect(mem.length).toBe(SOUL.press.memoryMax);
    expect(mem[0]?.text).toContain('Caso 20');
    expect(mem[mem.length - 1]?.text).toContain('Caso 49');
  });

  it('recuerda dilemas, vetos, ofertas aceptadas, despidos de DT y clásicos jugando una carrera, y respeta el tope', () => {
    const g = createCareer({ seed: 6, tier: 4 });
    for (let s = 0; s < 3; s++) botSeason(g, BOTS.competent);
    const mem = g.soul.memory ?? [];
    expect(mem.length).toBeGreaterThan(0);
    expect(mem.length).toBeLessThanOrEqual(SOUL.press.memoryMax);
    const kinds = new Set(mem.map((m) => m.kind));
    expect(kinds.has('dilema')).toBe(true);
    for (const m of mem) expect(m.text).not.toMatch(/[#{}<>]/);
  });

  it('una columna con recuerdo lo cita y lo marca como visto', () => {
    const g = midSeason(8, 4, 20);
    g.soul.memory = [{ season: g.season, week: 10, kind: 'veto', text: 'el presidente vetó el pedido de Zeta Quintana' }];
    let found = false;
    for (let w = 0; w < 40 && !found; w++) {
      g.week = 10 + w;
      found = buildColumn(g).includes('Zeta Quintana');
      g.soul.memory[0] = { season: g.season, week: 10, kind: 'veto', text: 'el presidente vetó el pedido de Zeta Quintana' };
    }
    expect(found).toBe(true);
  });
});

describe('Historia de la temporada', () => {
  const ids = (g: Game): string[] => storyCandidates(g, userClub(g)).map((c) => c.id);

  it('se elige al empezar la temporada, queda en el alma y el selector la describe', () => {
    const g = createCareer({ seed: 12, tier: 4 });
    const st = g.soul.story as StoryState;
    expect(st).toBeDefined();
    expect(st.season).toBe(g.season);
    const v = getSeasonStory(g);
    expect(v?.title.length).toBeGreaterThan(3);
    expect(v?.goal.length).toBeGreaterThan(3);
    expect(v?.status).toBe('active');
    expect(v?.reward).toContain(`+${SOUL.story.metApproval}`);
  });

  it('aplica según el contexto: recién ascendido, recién descendido, último año del ídolo, revancha, cantera, aniversario, copa y estadio lleno', () => {
    const g = midSeason(3, 4, 5);
    const u = userClub(g);
    u.fanbase = 1;
    g.options.userInCup = false;
    u.lastSeason = { position: 5, expected: 8, promoted: false, relegated: false, cup: 'Campeón' };
    expect(ids(g)).not.toContain('ascendido');
    u.lastSeason = { position: 2, expected: 8, promoted: true, relegated: false, cup: 'Octavos de final' };
    expect(ids(g)).toContain('ascendido');
    u.lastSeason = { position: 19, expected: 8, promoted: false, relegated: true, cup: 'Octavos de final' };
    expect(ids(g)).toContain('descendido');
    expect(ids(g)).not.toContain('ascendido');

    const old = u.squad.find((p) => !p.loanFrom) as (typeof u.squad)[number];
    old.isIdol = true;
    old.age = 30;
    expect(ids(g)).not.toContain('idolo');
    old.age = SOUL.story.idolAge + 1;
    expect(ids(g)).toContain('idolo');

    const rival = g.divisions[u.tier].find((id) => id !== u.id) as string;
    g.soul.lastClassicLoss = { season: g.season - 1, rivalId: rival };
    expect(ids(g)).toContain('revancha');
    g.soul.lastClassicLoss = { season: g.season - 3, rivalId: rival };
    expect(ids(g)).not.toContain('revancha');

    const kid = u.squad.find((p) => !p.loanFrom && p.id !== old.id) as (typeof u.squad)[number];
    kid.youth = true;
    kid.age = 18;
    expect(ids(g)).toContain('cantera');
    kid.age = 28;
    expect(ids(g)).not.toContain('cantera');

    g.options.userInCup = true;
    u.lastSeason = { position: 5, expected: 8, promoted: false, relegated: false, cup: 'Primera ronda' };
    expect(ids(g)).toContain('copa');
    u.lastSeason = { position: 5, expected: 8, promoted: false, relegated: false, cup: 'Semifinal' };
    expect(ids(g)).not.toContain('copa');

    u.fanbase = u.stadium.capacity;
    expect(ids(g)).toContain('lleno');
  });

  it('el aniversario redondo cae entre las temporadas 3 y 10 y se repite cada 25 años; el año de fundación sale de la semilla', () => {
    const g = createCareer({ seed: 14, tier: 4 });
    const startYear = g.year - (g.season - 1);
    const hits: number[] = [];
    for (let k = 1; k <= 60; k++) {
      g.season = k;
      g.year = startYear + k - 1;
      if (storyCandidates(g, userClub(g)).some((c) => c.id === 'aniversario')) hits.push(k);
    }
    expect(hits[0]).toBeGreaterThanOrEqual(SOUL.story.anniversaryFirstSeason[0]);
    expect(hits[0]).toBeLessThanOrEqual(SOUL.story.anniversaryFirstSeason[1]);
    expect(hits[1]).toBe((hits[0] as number) + SOUL.story.anniversaryEvery);
    g.season = hits[0] as number;
    g.year = startYear + g.season - 1;
    expect(clubFoundedYear(g)).toBe(g.year - clubAge(g));
    expect(clubFoundedYear(g)).toBeLessThan(g.year - 99);
    expect(clubAge(g) % SOUL.story.anniversaryEvery).toBe(0);
    expect(SOUL.story.anniversaryAges as readonly number[]).toContain(clubAge(g));
  });

  it('si no aplica ninguno, el relato es superar el objetivo; si aplica uno solo, es ese', () => {
    const g = midSeason(3, 4, 5);
    const u = userClub(g);
    g.options.userInCup = false;
    u.fanbase = 1;
    u.lastSeason = { position: 5, expected: 8, promoted: false, relegated: false, cup: 'Campeón' };
    for (const p of u.squad) { p.isIdol = false; p.youth = false; }
    g.soul.lastClassicLoss = undefined;
    g.season = 2;
    g.year = g.year + 1;
    if (ids(g).includes('aniversario')) g.year += 1;
    expect(ids(g)).toEqual([]);
    startStory(g);
    expect(g.soul.story?.id).toBe('objetivo');
    expect(g.soul.story?.target).toBe(Math.max(1, u.expectedRank - 1));
    u.lastSeason = { position: 2, expected: 8, promoted: true, relegated: false, cup: 'Campeón' };
    startStory(g);
    expect(g.soul.story?.id).toBe('ascendido');
  });

  it('el progreso semanal cuenta partidos de liga, victorias ante el rival y estadio lleno', () => {
    const g = createCareer({ seed: 17, tier: 4 });
    const u = userClub(g);
    // Un titular de campo (el de más OVR fuera del arco): juega seguro; el primero del plantel podía ser un suplente.
    const star = [...u.squad].filter((p) => !p.loanFrom && p.pos !== 'POR').sort((a, b) => b.ovr - a.ovr)[0] as (typeof u.squad)[number];
    g.soul.story = { id: 'cantera', season: g.season, target: 3, progress: 0, status: 'active', playerId: star.id, playerName: star.name, playerAge: 18 };
    const season = g.season;
    let met = false;
    while (g.season === season && g.week < 40) {
      botWeek(g, BOTS.competent);
      if (g.soul.story?.status === 'met') { met = true; break; }
    }
    expect(met).toBe(true);
    expect(g.soul.story?.progress).toBeGreaterThanOrEqual(3);
    expect(g.soul.story?.progress).toBe(star.leagueApps);
  });

  it('cumplida: +4 de aprobación y +1,5 % de hinchada; incumplida: −3; los efectos se aplican UNA sola vez', () => {
    const g = midSeason(3, 4, 30);
    const u = userClub(g);
    // Cumplida (la hinchada parte a mitad de camino del techo de la división)
    const base = Math.round(fanCeiling(4, u.reputation, u.stadium.comfort) * 0.5);
    u.approval = 50;
    u.fanbase = base;
    g.soul.story = { id: 'objetivo', season: g.season, target: 20, progress: 0, status: 'active' };
    const ok = resolveStory(g, u, mv(7));
    expect(ok?.met).toBe(true);
    expect(u.approval).toBeCloseTo(50 + SOUL.story.metApproval, 6);
    expect(u.fanbase).toBe(Math.round(base * (1 + SOUL.story.metFanbase)));
    expect(g.soul.story?.status).toBe('met');
    expect(g.soul.story?.applied).toBe(true);
    const after = [u.approval, u.fanbase];
    expect(resolveStory(g, u, mv(7))).toBeUndefined();
    expect([u.approval, u.fanbase]).toEqual(after);
    // Con la hinchada ya en el techo, cumplir no la pasa de ahí.
    u.fanbase = Math.round(fanCeiling(4, u.reputation, u.stadium.comfort));
    g.soul.story = { id: 'objetivo', season: g.season, target: 20, progress: 0, status: 'active' };
    const atCeiling = u.fanbase;
    resolveStory(g, u, mv(7));
    expect(u.fanbase).toBe(atCeiling);
    // Incumplida
    u.approval = 50;
    u.fanbase = base;
    g.soul.story = { id: 'objetivo', season: g.season, target: 3, progress: 0, status: 'active' };
    const no = resolveStory(g, u, mv(12));
    expect(no?.met).toBe(false);
    expect(u.approval).toBeCloseTo(50 + SOUL.story.missedApproval, 6);
    expect(u.fanbase).toBe(base);
    // Una historia de otra temporada no se resuelve.
    g.soul.story = { id: 'objetivo', season: g.season - 1, target: 20, progress: 0, status: 'active' };
    expect(resolveStory(g, u, mv(1))).toBeUndefined();
  });

  it('el cierre real la resuelve una sola vez: el veredicto trae la historia y la crónica la menciona', () => {
    const g = createCareer({ seed: 5, tier: 4 });
    const season = g.season;
    // Sin `auto`: el cierre queda abierto en el Paso 1 (con `auto` se resuelve entero y la historia ya es la de la temporada siguiente).
    for (let guard = 0; !g.closing && !g.gameOver && guard < 60; guard++) if (advanceWeek(g).blocked) break;
    expect(g.closing?.season).toBe(season);
    const st = g.soul.story as StoryState;
    expect(st.applied).toBe(true);
    expect(g.closing?.verdict?.story?.id).toBe(st.id);
    expect(g.closing?.verdict?.story?.met).toBe(st.status === 'met');
    const u = userClub(g);
    const approval = u.approval;
    const rngBefore = snap(g);
    expect(resolveStory(g, u, g.closing?.movements[u.id])).toBeUndefined();
    expect(u.approval).toBe(approval);
    expect(snap(g)).toBe(rngBefore);
    expect(g.history[0]?.chronicle).toContain(g.closing?.verdict?.story?.title ?? 'sin título');
  });

  it('cada relato se resuelve bien según su meta', () => {
    const g = midSeason(3, 4, 30);
    const u = userClub(g);
    const run = (st: Omit<StoryState, 'season' | 'status'>, m: ClosingMovement): boolean | undefined => {
      g.soul.story = { ...st, season: g.season, status: 'active' };
      return resolveStory(g, u, m)?.met;
    };
    expect(run({ id: 'ascendido', target: 16, progress: 0 }, mv(16))).toBe(true);
    expect(run({ id: 'ascendido', target: 16, progress: 0 }, mv(17))).toBe(false);
    expect(run({ id: 'descendido', target: 6, progress: 0 }, mv(2, true))).toBe(true);
    expect(run({ id: 'descendido', target: 6, progress: 0 }, mv(4))).toBe(false);
    expect(run({ id: 'aniversario', target: 10, progress: 0 }, mv(10))).toBe(true);
    expect(run({ id: 'idolo', target: 20, progress: 20 }, mv(9))).toBe(true);
    expect(run({ id: 'idolo', target: 20, progress: 19 }, mv(9))).toBe(false);
    expect(run({ id: 'revancha', target: 1, progress: 1 }, mv(9))).toBe(true);
    expect(run({ id: 'lleno', target: 5, progress: 4 }, mv(9))).toBe(false);
    expect(run({ id: 'copa', target: 2, progress: 2 }, mv(9))).toBe(true);
    expect(run({ id: 'copa', target: 2, progress: 1 }, mv(9))).toBe(false);
  });
});

describe('Crónica de temporada', () => {
  it('cada temporada cerrada trae una crónica de 2–4 oraciones en texto plano', () => {
    const g = createCareer({ seed: 19, tier: 4 });
    for (let s = 0; s < 3; s++) botSeason(g, BOTS.competent);
    expect(g.history.length).toBeGreaterThanOrEqual(3);
    for (const h of g.history) {
      const c = h.chronicle as string;
      expect(typeof c).toBe('string');
      expect(c).not.toMatch(/[<>#{}*_]/);
      const sentences = c.split(/(?<=[.!?»])\s+(?=[A-ZÁÉÍÓÚ«])/);
      expect(sentences.length, c).toBeGreaterThanOrEqual(2);
      expect(sentences.length, c).toBeLessThanOrEqual(4);
      expect(c).toContain(h.position === 1 ? 'campeón' : `${h.position}.º`);
    }
  });

  it('el parámetro extra suma oraciones (hasta el tope de 4) sin perder la del resultado', () => {
    const g = midSeason(3, 4, 30);
    const u = userClub(g);
    const summary = { season: g.season, year: g.year, tier: u.tier, position: 6, points: 55, promoted: false, relegated: false, cup: 'Semifinal', net: 0, balance: 0, approval: 50 };
    const plain = buildChronicle(g, summary);
    const withExtra = buildChronicle(g, summary, undefined, ['El presidente cumplió su promesa de no vender al capitán.']);
    expect(withExtra).toContain('cumplió su promesa');
    expect(withExtra).toContain('6.º');
    expect(plain).not.toContain('promesa');
    const many = buildChronicle(g, summary, undefined, ['Uno.', 'Dos.', 'Tres.', 'Cuatro.', 'Cinco.']);
    expect(many).toContain('6.º');
    expect(many).not.toContain('Cuatro.');
  });

  it('con el primer puesto o un descenso, la primera oración lo dice', () => {
    const g = midSeason(3, 4, 30);
    const u = userClub(g);
    const base = { season: g.season, year: g.year, tier: u.tier, points: 55, cup: '—', net: 0, balance: 0, approval: 50 };
    expect(buildChronicle(g, { ...base, position: 1, promoted: true, relegated: false })).toMatch(/campe/);
    expect(buildChronicle(g, { ...base, position: 19, promoted: false, relegated: true })).toMatch(/descenso|baja de categoría/);
  });
});

describe('Partidas viejas', () => {
  it('sin los campos nuevos migra y juega: sin relato, sin columna previa y sin crónica en el historial', () => {
    const g = createCareer({ seed: 23, tier: 4 });
    botSeason(g, BOTS.competent);
    const raw = JSON.parse(snap(g)) as Game;
    delete raw.soul.story;
    delete raw.soul.memory;
    delete raw.soul.press;
    delete raw.soul.seasonLog;
    delete raw.soul.lastClassicLoss;
    for (const h of raw.history) delete h.chronicle;
    const old = migrateGame(raw);
    expect(old.soul.story).toBeUndefined();
    expect(getSeasonStory(old)).toBeNull();
    // Juega: una temporada completa sin errores; la mitad de temporada sin relato no rompe el cierre.
    botSeason(old, BOTS.competent);
    expect(old.history.length).toBe(2);
    expect(old.history[0]?.chronicle).toBeUndefined();
    expect(typeof old.history[1]?.chronicle).toBe('string');
    expect(old.soul.story?.season).toBe(old.season);
  });

  it('una partida a mitad de temporada sin relato juega hasta el cierre y la historia llega en la temporada siguiente', () => {
    const g = midSeason(24, 4, 15);
    const raw = JSON.parse(snap(g)) as Game;
    delete raw.soul.story;
    delete raw.soul.press;
    delete raw.soul.seasonLog;
    const old = migrateGame(raw);
    const season = old.season;
    botSeason(old, BOTS.competent);
    expect(old.history.at(-1)?.chronicle).toBeDefined();
    expect(old.season).toBe(season + 1);
    expect(old.soul.story?.season).toBe(old.season);
  });

  it('campos nuevos con forma rota se descartan sin romper nada', () => {
    const g = midSeason(25, 4, 10);
    const raw = JSON.parse(snap(g)) as Game;
    (raw.soul as unknown as Record<string, unknown>).story = { id: 'inventado' };
    (raw.soul as unknown as Record<string, unknown>).memory = 'texto';
    (raw.soul as unknown as Record<string, unknown>).press = { season: 'x' };
    (raw.soul as unknown as Record<string, unknown>).seasonLog = 7;
    (raw.soul as unknown as Record<string, unknown>).lastClassicLoss = { season: 1 };
    const fixed = migrateGame(raw);
    expect(fixed.soul.story).toBeUndefined();
    expect(fixed.soul.memory).toBeUndefined();
    expect(fixed.soul.press).toBeUndefined();
    expect(fixed.soul.seasonLog).toBeUndefined();
    expect(fixed.soul.lastClassicLoss).toBeUndefined();
    botSeason(fixed, BOTS.competent);
    expect(fixed.history.at(-1)?.chronicle).toBeDefined();
  });

  it('una memoria de más de 30 entradas se recorta al migrar y el ida y vuelta por JSON queda idéntico', () => {
    const g = midSeason(26, 4, 12);
    g.soul.memory = Array.from({ length: 45 }, (_, i) => ({ season: 1, week: 1, kind: 'dilema' as const, text: `ante «Caso ${i}» el presidente eligió «A»` }));
    const fixed = migrateGame(JSON.parse(snap(g)) as Game);
    expect(fixed.soul.memory?.length).toBe(SOUL.press.memoryMax);
    expect(snap(migrateGame(JSON.parse(snap(fixed)) as Game))).toBe(snap(fixed));
  });
});
