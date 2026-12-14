const L = require('./lib');
(async () => {
  const S = await L.open({ state: 'inj-interim', w:+process.argv[2]||360, h:+process.argv[3]||800 });
  const p = S.page; await p.goto(L.URL); await L.sleep(1000);
  console.log(await S.btns());
  await p.locator('button',{hasText:'Resolver pendientes'}).click(); await L.sleep(500);
  console.log(await S.audit('interim flow', {text:true})); await S.shot('interim-flow');
  const d = p.locator('[role=dialog]').last();
  console.log(await d.locator('button').allInnerTexts());
  await d.locator('button',{hasText:'Ver los'}).click(); await L.sleep(600);
  console.log(await S.audit('mercado DT', {text:true})); await S.shot('mdt');
  console.log(await p.locator('[role=dialog]').last().locator('button').allInnerTexts());
  await S.close();
})();
