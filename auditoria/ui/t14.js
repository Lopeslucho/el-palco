const L = require('./lib');
(async () => {
  const S = await L.open({ state: 's1closing', w:+process.argv[2]||360, h:+process.argv[3]||800 });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  await p.locator('main[data-view=closing] button', { hasText: 'Calloway' }).click(); await L.sleep(500);
  const dlg = p.locator('[role=dialog]').last();
  await dlg.locator('button', {hasText:'Renovar'}).first().click(); await L.sleep(600);
  console.log(await S.audit('after renew click', {text:true})); await S.shot('renew-click');
  console.log(await p.locator('[role=status]').allInnerTexts());
  console.log(await S.btns());
  await S.close();
})();
