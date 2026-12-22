/**
 * Estados reales (partidas de N6, N4 y N1 con el bot competente) para medir la agenda semanal y la campaña por tipos:
 * `node_modules/.bin/jiti auditoria/pantallas/estados-agenda.ts /tmp/estados-agenda.json` → `medir-agenda.cjs`.
 */
import { writeFileSync } from 'node:fs';
import {
  advanceWeek, createCareer, doAgenda, getAgenda, getCityCampaignQuotes, resolveDecision, startCityCampaign, userClub, winStreak, winlessRun,
  type Game,
} from '../../src/engine/index.ts';
import { botWeek, competent } from '../../src/tests/bots.ts';
import { flowItems } from '../../src/ui/decisions/flow.ts';

const clone = (g: Game): Game => JSON.parse(JSON.stringify(g));
/** Resuelve lo pendiente como el bot, sin avanzar la semana. */
function settle(g: Game): boolean {
  const c = clone(g);
  competent.week(c);
  for (const d of [...c.decisions]) resolveDecision(c, d.id, competent.decide(c, d));
  if (flowItems(c).length > 0) return false;
  Object.assign(g, c);
  return true;
}

type State = { id: string; view: 'agenda' | 'campaign'; score: number; game: Game; meta: string };
const best = new Map<string, State>();
const keep = (key: string, view: State['view'], score: number, game: Game, meta = ''): void => {
  const old = best.get(key);
  if (!old || score > old.score) best.set(key, { id: key, view, score, game: clone(game), meta });
};

for (const tier of [6, 4, 1] as const)
  for (let seed = 1; seed <= 4; seed++) {
    const g = createCareer({ seed: 70 + seed * 13 + tier, tier });
    for (let w = 0; w < 160 && !g.gameOver; w++) {
      const s = clone(g);
      if (!s.closing && s.week <= 42 && settle(s)) {
        const u = userClub(s);
        const run = winlessRun(u) >= 3 ? 'mala' : winStreak(u) >= 3 ? 'buena' : 'sin';
        const v = getAgenda(s);
        if (v.available) {
          const names = v.options.map((o) => o.label + o.hint + o.risk).join('').length;
          keep(`oferta:N${tier}:${run}`, 'agenda', names, s, `sem ${s.week}`);
          for (const o of v.options) {
            if (!o.available) {
              keep(`bloqueada:N${tier}`, 'agenda', o.reason!.length, s, o.id);
              continue;
            }
            keep(`accion:${o.id}`, 'agenda', (o.label + o.hint + o.risk).length, s, `N${tier} sem ${s.week}`);
            const after = clone(s);
            if (!doAgenda(after, o.id).ok) continue;
            keep(`hecha:${o.id}`, 'agenda', getAgenda(after).done!.text.length, after, `N${tier} sem ${after.week}`);
            if (o.bet) {
              advanceWeek(after, { auto: true });
              if (!after.closing && !after.gameOver && settle(after) && getAgenda(after).last) {
                const n = getAgenda(after);
                if (n.available) keep(`ultima:${o.id}`, 'agenda', n.last!.text.length + n.options.map((x) => x.hint + x.risk).join('').length, after, `N${tier}`);
              }
            }
          }
        }
        const q = getCityCampaignQuotes(s);
        {
          const open = q.filter((x) => x.available);
          if (open.length > 0) {
            const pattern = q.map((x) => (x.available ? (x.paybackSeasons === null ? 'n' : 's') : '-')).join('');
            keep(`campana:N${tier}:${pattern}:${q[1]!.emptySeats > 0 ? 'vacios' : 'llena'}`, 'campaign', q.map((x) => x.reason ?? '').join('').length, s, `sem ${s.week}`);
            for (const x of open) {
              const c = clone(s);
              if (startCityCampaign(c, x.kind).ok) {
                keep(`enmarcha:${x.kind}`, 'campaign', 1, c, `N${tier}`);
                userClub(c).campaign!.weeksLeft = 0;
                keep(`terminada:${x.kind}`, 'campaign', 1, c, `N${tier}`);
              }
            }
          } else keep(`apagadas:${q.map((x) => x.reason).join('|')}`, 'campaign', 1, s, `N${tier} sem ${s.week}`);
        }
      }
      botWeek(g, competent);
    }
  }

const out = [...best.values()];
writeFileSync(process.argv[2]!, JSON.stringify(out));
const keys = out.map((x) => x.id);
console.log(out.length, 'estados ·', ['oferta', 'accion', 'hecha', 'ultima', 'bloqueada', 'campana', 'enmarcha', 'terminada', 'apagadas'].map((p) => `${p} ${keys.filter((k) => k.startsWith(p + ':')).length}`).join(' · '));
