const L = require('./lib');
(async () => {
  const S = await L.open({ state: 's1closing', w:+process.argv[2]||360, h:+process.argv[3]||800 });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  const m = p.locator('main[data-view=closing]');
  await m.locator('button',{hasText:'Trofeos y logros'}).click(); await L.sleep(400); console.log(await S.audit('trofeos', {text:true})); await p.locator('[role=dialog] button').first().click(); await L.sleep(300);
  const g00 = await S.game(); 
  await m.locator('button',{hasText:'Empezar la temporada 2'}).click(); await L.sleep(1000);
  const g0 = await S.game(); console.log('bal', g00.clubs[g00.userId].balance, '->', g0.clubs[g0.userId].balance, 'S', g0.season, 'w', g0.week, 'tier', g0.clubs[g0.userId].tier);
  console.log(await S.audit('season2 start', {text:true})); await S.shot('s2start');
  await S.close();
})();
