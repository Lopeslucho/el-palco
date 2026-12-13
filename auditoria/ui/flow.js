const L = require('./lib');
// Walk the decision flow, one item at a time. choose(i, info) returns index of button to click (or -1 for 'Pausar').
async function walkFlow(S, { choose = (i) => i % 2, maxItems = 40, tag = 'flow', shotEvery = 0, log = console.log } = {}) {
  const p = S.page;
  const already = await p.locator('[role=dialog][aria-label^=Pendiente]').count();
  const open = await p.locator('button', { hasText: 'Resolver pendientes' }).count();
  if (!open && !already) return 'no-flow';
  if (!already) { await p.locator('button', { hasText: 'Resolver pendientes' }).first().click(); await L.sleep(500); }
  let n = 0;
  while (n < maxItems) {
    const dlg = p.locator('[role=dialog]').last();
    if (!(await dlg.count())) break;
    const title = await dlg.getAttribute('aria-label');
    if (!/^(Pendiente|Renovación)/.test(title || '')) { log(`  non-flow dialog: ${title}`); log('  ' + (await S.audit('subscreen ' + title, { text: true }))); await S.shot('sub-' + title.replace(/\W+/g, '_')); await dlg.locator('button').first().click(); await L.sleep(400); continue; }
    const flowBlock = p.locator('[data-flow-block]');
    const body = ((await flowBlock.innerText().catch(() => '')) || '').replace(/\n+/g, ' / ');
    const bs = await dlg.locator('[data-flow-block] button').evaluateAll(bs => bs.map(b => (b.innerText || '').replace(/\s+/g, ' ').trim()));
    const g0 = await S.game();
    const bal0 = g0.clubs[g0.userId].balance;
    log(`\n#${n} ${title} :: ${body.slice(0, 420)}\n   BUTTONS: ${JSON.stringify(bs)}`);
    log('  ' + (await S.audit(`${tag} ${title} w${g0.week}`)));
    if (shotEvery && n % shotEvery === 0) await S.shot(`${tag}-${n}`);
    const k = choose(n, { body, bs, title, g: g0 });
    if (k < 0) { await dlg.locator('button', { hasText: 'Pausar' }).click(); await L.sleep(300); return 'paused'; }
    const idx = Math.min(k, bs.length - 1);
    const target = dlg.locator('[data-flow-block] button').nth(idx);
    await target.click({ timeout: 4000 }); await L.sleep(500);
    // possible sub screens (renewal years, budget etc.)
    const g1 = await S.game();
    const bal1 = g1.clubs[g1.userId].balance;
    log(`   CLICK "${bs[idx]}" -> balance ${bal0} -> ${bal1} (diff ${bal1 - bal0})`);
    const toast = await p.locator('[role=status]').allInnerTexts().catch(() => []);
    if (toast.length) log(`   TOAST: ${toast.join(' | ')}`);
    n++;
    if (await p.locator('[role=dialog]').count() === 0) break;
  }
  return `done ${n}`;
}
module.exports = { walkFlow };
