const L = require('./lib'); const fs = require('fs');
async function closingWalk(S, log, { releaseEvery = 2 } = {}) {
  const p = S.page;
  const info = async (l, t = false) => log(await S.audit(l, { text: t }));
  for (let guard = 0; guard < 80; guard++) {
    const g = await S.game(); if (!g.closing) { log('closing done, week ' + g.week + ' season ' + g.season); return; }
    const step = g.closing.step; const bal = g.clubs[g.userId].balance;
    const view = await p.locator('main[data-view=closing]').count();
    if (!view) { log('!! closing but no closing view'); return; }
    const bs = await p.locator('main[data-view=closing] button').evaluateAll(b => b.filter(x => x.getBoundingClientRect().width > 0).map(x => x.innerText.replace(/\s+/g, ' ').trim()));
    log(`CLOSING ${step} bal=${Math.round(bal)} buttons=${JSON.stringify(bs).slice(0, 700)}`);
    log((await S.txt()).slice(0, 900));
    await info(`closing ${step}`);
    // open every sub row (JumpRow with ›)
    const dlgBefore = await p.locator('[role=dialog]').count();
    if (step === 'STEP_1_VERDICT') {
      for (const t of ['Premios', 'Cómo queda']) {
        const b = p.locator('main[data-view=closing] button', { hasText: t });
        if (await b.count()) { await b.first().click(); await L.sleep(400); await info(`closing sub ${t}`, true); await p.locator('[role=dialog] button').first().click(); await L.sleep(300); }
      }
      await p.locator('main[data-view=closing] button', { hasText: 'Siguiente' }).click(); await L.sleep(500); continue;
    }
    if (step === 'STEP_2_SQUAD') {
      // list rows: find renew/release buttons
      const txt = await S.txt(); 
      // handle each pending item
      const rows = p.locator('main[data-view=closing] [data-scroll-body=list] button');
      const n = await rows.count();
      log(`  step2 list buttons: ${n}`);
      const nxt = p.locator('main[data-view=closing] button', { hasText: /Siguiente|Continuar|Cantera/ });
      // try next first
      await nxt.first().click({ timeout: 3000 }).catch(() => {}); await L.sleep(500);
      const g2 = await S.game();
      if (g2.closing && g2.closing.step === 'STEP_2_SQUAD') {
        log('  next blocked: ' + (await p.locator('[role=status],[role=alert]').allInnerTexts()).join(' | '));
        return 'needs-manual-step2';
      }
      continue;
    }
    if (step === 'STEP_3_YOUTH') return 'needs-manual-step3';
    if (step === 'STEP_4_SUMMARY') return 'needs-manual-step4';
  }
}
module.exports = { closingWalk };
