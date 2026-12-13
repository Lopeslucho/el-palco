const L = require('./lib');
(async () => {
  const S = await L.open({ state: 'a' });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  await S.btn('Jugar Fecha'); await L.sleep(300);
  const live = p.locator('[aria-label="Partido en vivo"]');
  console.log(await live.locator('button').evaluateAll(bs=>bs.map(b=>b.innerText.replace(/\s+/g,' ')+'|'+b.getAttribute('role'))));
  console.log(await S.audit('live start', {text:true})); await S.shot('live1');
  for (const t of ['Tabla','Desglose','Caja','Relato']) {
    const b = live.getByRole('tab', { name: new RegExp(t) }).first();
    if (await b.count()) { await b.click(); await L.sleep(400); console.log(await S.audit('live tab '+t)); }
    else console.log('no tab', t);
  }
  for (let i=0;i<30;i++){ await L.sleep(1000); const bs = await live.locator('button').allInnerTexts().catch(()=>[]); if (bs.some(b=>/Continuar/i.test(b))) break; }
  console.log(await S.audit('live end', {text:true})); await S.shot('live-end');
  console.log(await live.locator('button').evaluateAll(bs=>bs.map(b=>b.innerText.replace(/\s+/g,' ')+'|'+b.getAttribute('role'))));
  for (const t of ['Tabla','Desglose','Caja','Relato']) {
    const b = live.getByRole('tab', { name: new RegExp(t) }).first();
    if (await b.count()) { await b.click(); await L.sleep(400); console.log(await S.audit('end tab '+t, {text:true})); }
  }
  await live.locator('button', {hasText:'Continuar'}).click(); await L.sleep(500);
  console.log(await S.audit('after match', {text:true}));
  const g = await S.game(); console.log(g.week, g.clubs[g.userId].balance);
  await S.close();
})();
