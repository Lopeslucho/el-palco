const L = require('./lib');
(async () => {
  const S = await L.open({ state: 'inj-squad16' });
  const p = S.page; await p.goto(L.URL); await L.sleep(1000);
  const bal = async()=>{const g=await S.game();const u=g.clubs[g.userId];return `${Math.round(u.balance)} works=${(u.stadium.works||[]).length}`};
  const d = () => p.locator('[role=dialog]').last();
  await p.locator('main button', { hasText: 'ESTADIO Y OBRAS' }).click(); await L.sleep(400);
  await d().locator('button',{hasText:'ESTADIO'}).click(); await L.sleep(400);
  await d().locator('button',{hasText:'Tribunas'}).click(); await L.sleep(400);
  console.log('dialogs', await p.locator('[role=dialog]').evaluateAll(x=>x.map(y=>y.getAttribute('aria-label'))), await bal());
  await p.keyboard.press('Escape'); await L.sleep(400);
  console.log('after esc dialogs', await p.locator('[role=dialog]').evaluateAll(x=>x.map(y=>y.getAttribute('aria-label'))), await bal());
  await S.close();
})();
