const L = require('./lib');
(async () => {
  const S = await L.open({ state: 'inj-squad16' });
  const p = S.page; await p.goto(L.URL); await L.sleep(1000);
  const bal = async()=>{const g=await S.game();const u=g.clubs[g.userId];return `${Math.round(u.balance)} works=${(u.stadium.works||[]).length} care=${u.stadium.pitchCare} cantera=${u.youthLevel??''}`};
  const d = () => p.locator('[role=dialog]').last();
  console.log('start', await bal());
  await p.locator('main button', { hasText: 'ESTADIO Y OBRAS' }).click(); await L.sleep(400);
  for (const t of ['CANTERA','ENTRENAMIENTO']) { await d().locator('button',{hasText:t}).click(); await L.sleep(400); console.log(t, '->', (await d().getAttribute('aria-label')), (await d().locator('button').allInnerTexts()).join(' | ').replace(/\n/g,' '), await bal()); await d().locator('button').first().click(); await L.sleep(300);}
  await d().locator('button',{hasText:'COMERCIAL'}).click(); await L.sleep(400);
  console.log('COMERCIAL', (await d().locator('button').allInnerTexts()).join(' | ').replace(/\n/g,' '), await bal());
  for (const t of ['Comodidad','Gastronom','Tienda']) { const b=d().locator('button',{hasText:t}); if(!(await b.count())) {console.log('no',t);continue;} await b.first().click(); await L.sleep(400); console.log(t,'->',(await d().locator('button').allInnerTexts()).join(' | ').replace(/\n/g,' '), await bal()); await d().locator('button').first().click(); await L.sleep(300);}
  await S.shot('comercial');
  await S.close();
})();
