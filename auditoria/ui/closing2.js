const L = require('./lib');
// Auto-resolve the closing wizard like a human, with variety. Returns when closing finished.
let variant = 0;
async function closingAuto(S, log) {
  const p = S.page; const m = p.locator('main[data-view=closing]');
  for (let guard = 0; guard < 60; guard++) {
    const g = await S.game(); if (!g.closing) return 'done';
    const step = g.closing.step;
    const info = async (l) => { const a = await S.audit(l); if (!/: ok$/.test(a)) log(a); };
    const bs = await m.locator('button').evaluateAll(b => b.filter(x => x.getBoundingClientRect().width > 0).map(x => x.innerText.replace(/\s+/g, ' ').trim()));
    log(`  CLOSING S${g.season} ${step} bal=${Math.round(g.clubs[g.userId].balance)} buttons=${JSON.stringify(bs).slice(0, 500)}`);
    await info(`closing ${step}`);
    if (step === 'STEP_1_VERDICT') {
      for (const t of ['Premios', 'Cómo queda', 'FFP', 'Ascenso', 'Descenso']) { const b = m.locator('button', { hasText: t }); if (await b.count()) { await b.first().click(); await L.sleep(300); await info(`closing1 sub ${t}`); await p.locator('[role=dialog] button').first().click(); await L.sleep(250); } }
      await m.locator('button', { hasText: 'Siguiente' }).click(); await L.sleep(500); continue;
    }
    if (step === 'STEP_2_SQUAD') {
      // manager expired?
      if (g.closing.managerExpired) {
        log('  manager expired: ' + (await S.txt()).slice(0, 600));
        await S.shot('closing-manager');
        const mb = m.locator('button', { hasText: /Renovar|Confirmar/ }).first();
        if (await mb.count()) { await mb.click().catch(() => {}); await L.sleep(500); log('  after mgr click: ' + (await p.locator('[role=status]').allInnerTexts()).join('|')); await info('after mgr'); if ((await S.game()).closing?.managerExpired) { const dlg = p.locator('[role=dialog]'); log('  mgr dialogs ' + await dlg.count() + ' ' + (await S.btns()).join(' | ')); } }
      }
      const rows = m.locator('button[aria-label^="Decidir el contrato"]');
      const n = await rows.count();
      if (n > 0) {
        await rows.first().click(); await L.sleep(400); await info('closing2 sheet');
        const dlg = p.locator('[role=dialog]').last();
        const bsd = await dlg.locator('button').evaluateAll(b => b.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
        const before = (await S.game()).clubs[(await S.game()).userId].squad.length;
        variant++;
        const idx = bsd.findIndex((t, i) => i > 0 && (variant % 4 === 3 ? /Dejar libre/.test(t) : /Renovar/.test(t)));
        const pick = idx >= 0 ? idx : bsd.length - 1;
        log(`  renew sheet btns=${JSON.stringify(bsd)} -> picking ${pick}`);
        await dlg.locator('button').nth(pick).click(); await L.sleep(500);
        log('  toast: ' + (await p.locator('[role=status]').allInnerTexts()).join(' | '));
        // years picker?
        if (await p.locator('[role=dialog]').count() && (await p.locator('[role=dialog]').last().getAttribute('aria-label')) !== 'Contratos') {
          const d2 = p.locator('[role=dialog]').last();
          const t2 = await d2.locator('button').evaluateAll(b => b.map(x => x.innerText.replace(/\s+/g, ' ').trim()));
          log('  still dialog: ' + (await d2.getAttribute('aria-label')) + ' ' + JSON.stringify(t2));
          const conf = d2.locator('button', { hasText: /Confirmar|Firmar|años|año/ });
          if (await conf.count()) { await conf.last().click(); await L.sleep(500); }
          else { await d2.locator('button').first().click(); await L.sleep(300); }
        }
        continue;
      }
      await m.locator('button').last().click(); await L.sleep(500); continue;
    }
    if (step === 'STEP_3_YOUTH') {
      const yb = m.locator('button', { hasText: /^(✓ )?(Subir|No)$/ });
      const cnt = await yb.count();
      for (let i = 0; i < cnt / 2; i++) {
        const promote = (i + variant) % 2 === 0;
        const b = m.locator('button', { hasText: /^(✓ )?(Subir|No)$/ }).nth(i * 2 + (promote ? 0 : 1));
        if (promote && await b.isDisabled()) await m.locator('button', { hasText: /^(✓ )?(Subir|No)$/ }).nth(i * 2 + 1).click();
        else await b.click();
        await L.sleep(150);
      }
      variant++;
      await info('closing3 decided');
      await m.locator('button').last().click(); await L.sleep(600); continue;
    }
    if (step === 'STEP_4_SUMMARY') {
      for (const t of ['Trofeos', 'Resultado', 'Copa', 'FFP']) { const b = m.locator('button', { hasText: t }); if (await b.count()) { await b.first().click(); await L.sleep(300); await info(`closing4 sub ${t}`); await p.locator('[role=dialog] button').first().click(); await L.sleep(250); } }
      await m.locator('button', { hasText: /Empezar la temporada|Seguir|Continuar/ }).last().click(); await L.sleep(1000); continue;
    }
  }
  return 'guard';
}
module.exports = { closingAuto };
