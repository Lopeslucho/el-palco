const L = require('./lib');
(async () => {
  const S = await L.open({ state: 'a' });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(800);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await L.sleep(800);
  await S.btn('Empezar con'); await L.sleep(500);
  await S.click('EQUILIBRADO',{exact:false}); await L.sleep(1000);
  console.log(await S.audit('club inicial', {text:true})); console.log(await S.btns()); await S.shot('club0');
  const g = await S.game(); console.log(g.week, g.season, g.userId, Object.keys(g.decisions||{}).length);
  await S.close();
})();
