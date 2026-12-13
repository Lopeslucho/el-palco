import { advanceWeek, advanceClosing, createCareer, userClub, hireManager, managerSearchBlocker, skipToMatchday1, confirmPricing, resolveDecision, renewManager, releaseExpired, promoteYouth, dismissYouth } from '/home/user/w-audit-motor/src/engine';
function go(startWeek: number) {
  const g = createCareer({ seed: 50, tier: 4 });
  let n = 0;
  while (g.week < startWeek && n++ < 100) { for (const d of [...g.decisions]) if (d.kind !== 'managerPick') resolveDecision(g, d.id, d.defaultOption); advanceWeek(g); }
  const u = userClub(g);
  u.manager.confidence = 5;
  const log: string[] = [];
  for (let i = 0; i < 14; i++) {
    for (const d of [...g.decisions]) if (d.kind !== 'managerPick') resolveDecision(g, d.id, d.defaultOption);
    const r = advanceWeek(g);
    log.push(`w${g.week}${g.closing ? 'C' : ''}${r.blocked ? 'B' : ''}${u.manager.interim ? 'i' : ''}`);
    if (r.blocked) { const res = hireManager(g, 'interino'); log.push(res.ok ? 'hired-int' : 'FAIL:' + res.message); }
    if (g.closing) {
      log.push(`step=${g.closing.step} search=${JSON.stringify(g.managerSearch)} int=${!!u.manager.interim}`);
      break;
    }
  }
  console.log('start', startWeek, log.join(' '), '| interim', !!u.manager.interim, 'search', JSON.stringify(g.managerSearch), 'mgrPick', g.decisions.filter(d => d.kind === 'managerPick').length);
  return g;
}
go(10); go(40); go(43);
// finish closing for week 43 case with human steps and look at next season state
const g = go(43);
if (g.closing) {
  let guard = 0;
  while (g.closing && guard++ < 10) {
    const cl = g.closing;
    for (const p of [...cl.expired]) releaseExpired(g, p.id);
    if (cl.managerExpired) renewManager(g);
    for (const p of [...cl.youth]) { const r = promoteYouth(g, p.id); if (!r.ok) dismissYouth(g, p.id); }
    const r = advanceClosing(g);
    if (!r.ok) console.log('closing stuck', r.message);
  }
  const u = userClub(g);
  console.log('after closing season', g.season, 'week', g.week, 'interim', !!u.manager.interim, 'search', JSON.stringify(g.managerSearch), 'pick decisions', g.decisions.filter(d => d.kind === 'managerPick').length, 'blocker', managerSearchBlocker(g));
}
