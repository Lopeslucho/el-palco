const L = require('./lib');
(async () => {
  const S = await L.open({ state: 'inj-squad25', w:+process.argv[2]||360, h:+process.argv[3]||800 });
  const p = S.page; await p.goto(L.URL); await L.sleep(1000);
  const g0 = await S.game(); console.log('bal0', g0.clubs[g0.userId].balance);
  await p.locator('main button', { hasText: 'ESTADIO Y OBRAS' }).click(); await L.sleep(400);
  const d = () => p.locator('[role=dialog]').last();
  await d().locator('button', {hasText:'ESTADIO'}).first().click(); await L.sleep(400);
  await d().locator('button', {hasText:'Tribunas'}).first().click(); await L.sleep(500);
  console.log(await S.audit('tribunas', {text:false})); await S.shot('tribunas');
  console.log(await d().innerText()); console.log(await d().locator('button').evaluateAll(b=>b.map(x=>x.innerText.replace(/\s+/g,' '))));
  const g1 = await S.game(); console.log('bal after opening', g1.clubs[g1.userId].balance, JSON.stringify(g1.clubs[g1.userId].stadium.works||null));
  await S.close();
})();
