const L = require('./lib');
(async () => {
  const S = await L.open({ state: 'a' });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  await p.locator('button[aria-label="Ajustes"]').click(); await L.sleep(500);
  console.log(await S.audit('ajustes', {text:true})); await S.shot('ajustes');
  console.log(await S.btns());
  await S.close();
})();
