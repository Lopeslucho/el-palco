const L = require('./lib');
(async () => {
  const S = await L.open({ state: 'a' });
  await S.page.goto(L.URL); await L.sleep(1500);
  await S.page.evaluate(() => localStorage.clear()); await S.page.reload(); await L.sleep(1200);
  console.log(await S.shot('portada'));
  console.log(await S.audit('portada', { text: true }));
  console.log(await S.btns());
  await S.close();
})();
