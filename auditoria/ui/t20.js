const L = require('./lib');
(async () => {
  const S = await L.open({ state: 'inj-admin', w:+process.argv[2]||360, h:+process.argv[3]||800 });
  const p = S.page; await p.goto(L.URL); await L.sleep(1000);
  await p.locator('nav button', { hasText: 'FINANZAS' }).first().click(); await L.sleep(500);
  console.log(await S.audit('admin finanzas', {text:true})); await S.shot('admin-fin');
  await p.locator('nav button', { hasText: 'CLUB' }).first().click(); await L.sleep(300);
  await p.locator('main button', { hasText: 'ESTADIO Y OBRAS' }).click(); await L.sleep(500);
  console.log(await S.audit('estadio', {text:true})); await S.shot('estadio');
  console.log(await p.locator('[role=dialog]').last().locator('button').evaluateAll(b=>b.map(x=>x.innerText.replace(/\s+/g,' '))));
  await p.locator('[role=dialog]').last().locator('button', {hasText:'Estadio'}).first().click(); await L.sleep(500);
  console.log(await S.audit('estadio>tribunas', {text:true})); await S.shot('estadio2');
  console.log(await p.locator('[role=dialog]').last().locator('button').evaluateAll(b=>b.map(x=>x.innerText.replace(/\s+/g,' '))));
  await S.close();
})();
