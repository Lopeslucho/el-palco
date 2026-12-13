const L = require('./lib');
(async () => {
  const S = await L.open({ state: 's1closing', w:+process.argv[2]||360, h:+process.argv[3]||800 });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  await p.locator('main[data-view=closing] button', { hasText: 'Siguiente' }).click(); await L.sleep(600);
  console.log(await S.audit('step3', {text:true})); await S.shot('closing3');
  console.log(await p.locator('main[data-view=closing] button').evaluateAll(b=>b.map(x=>x.innerText.replace(/\s+/g,' '))));
  await S.close();
})();
