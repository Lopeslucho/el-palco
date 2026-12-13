const L = require('./lib');
(async () => {
  const S = await L.open({ state: 's1closing', w:+process.argv[2]||360, h:+process.argv[3]||800 });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  await p.locator('main[data-view=closing] button', { hasText: 'Siguiente' }).click(); await L.sleep(500);
  await S.shot('closing2'); console.log(await S.audit('step2', {text:true}));
  await p.locator('main[data-view=closing] button', { hasText: 'Calloway' }).click(); await L.sleep(500);
  console.log(await S.audit('step2 sheet', {text:true})); await S.shot('closing2-sheet');
  const dlg = p.locator('[role=dialog]').last();
  console.log(await dlg.locator('button').evaluateAll(b=>b.map(x=>x.innerText.replace(/\s+/g,' '))));
  await S.close();
})();
