const L = require('./lib');
(async () => {
  const S = await L.open({ state: 'a' });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  await p.locator('nav button', { hasText: 'PLANTEL' }).click(); await L.sleep(500);
  await S.click('Alertas', {exact:false});
  console.log(await S.audit('alertas', {text:true}));
  await S.shot('plantel-alertas');
  await S.click('Alertas', {exact:false});
  await p.getByText('Z. Booth').first().click(); await L.sleep(500);
  console.log(await S.audit('ficha', {text:true})); console.log(await S.btns()); await S.shot('ficha');
  await S.close();
})();
