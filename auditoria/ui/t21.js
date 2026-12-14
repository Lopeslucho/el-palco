const L = require('./lib');
(async () => {
  const S = await L.open({ state: 'inj-gk', w:+process.argv[2]||360, h:+process.argv[3]||800 });
  const p = S.page; await p.goto(L.URL); await L.sleep(1000);
  await p.locator('main button', { hasText: 'NOTICIAS' }).click(); await L.sleep(500);
  console.log(await S.audit('gk noticias', {text:true})); await S.shot('gk-news');
  await p.locator('[role=dialog] button').first().click(); await L.sleep(300);
  // resolve flow, then play
  for (let i=0;i<4;i++){ if (await p.locator('button',{hasText:'Resolver pendientes'}).count()) { await p.locator('button',{hasText:'Resolver pendientes'}).click(); await L.sleep(400); const d=p.locator('[role=dialog]').last(); await d.locator('[data-flow-block] button').first().click(); await L.sleep(500);} }
  console.log(await S.btns());
  const g0 = await S.game(); 
  await p.locator('div.shrink-0.border-t button').first().click(); await L.sleep(800);
  const g1 = await S.game(); console.log('week', g0.week,'->',g1.week);
  console.log(await S.audit('gk after play', {text:true}));
  await S.close();
})();
