const L = require('./lib');
(async () => {
  const S = await L.open({ state: 'inj-ffp', w:+process.argv[2]||360, h:+process.argv[3]||800 });
  const p = S.page; await p.goto(L.URL); await L.sleep(1000);
  await p.locator('nav button', { hasText: 'FINANZAS' }).first().click(); await L.sleep(500);
  console.log(await S.audit('ffp finanzas', {text:true})); await S.shot('ffp-fin');
  console.log(await p.locator('main button').evaluateAll(b=>b.map(x=>x.innerText.replace(/\s+/g,' '))));
  for (const t of ['Fair Play','FFP','Sponsors','Préstamos','Contratos']) {
    const b = p.locator('main button', {hasText:t}); if (await b.count()) { await b.first().click(); await L.sleep(400); console.log(await S.audit('fin '+t, {text:true})); console.log(await p.locator('[role=dialog]').last().locator('button').evaluateAll(b=>b.map(x=>x.innerText.replace(/\s+/g,' ')))); await S.shot('ffp-'+t); await p.keyboard.press('Escape'); await L.sleep(300);}
  }
  await S.close();
})();
