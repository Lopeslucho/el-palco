const L = require('./lib');
(async () => {
  const S = await L.open({ state: 'c', w: 320, h: 700 });
  const p = S.page; await p.goto(L.URL); await L.sleep(800);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await L.sleep(800);
  await p.fill('#club-name', 'Atlético Sporting Deportivo Rovers'); await S.btn('Empezar con'); await L.sleep(500);
  console.log(await S.audit('dt 320'));
  await S.click('EXIGENTE',{exact:false}); await L.sleep(1000);
  console.log(await S.audit('club 320', {text:true})); await S.shot('club320');
  await S.close();
})();
