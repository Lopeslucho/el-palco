const L = require('./lib');
(async () => {
  const S = await L.open({ state: 'a' });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  await S.btn('Saltar a Fecha 1'); await L.sleep(800);
  console.log((await S.txt()).slice(0, 400));
  let g = await S.game(); console.log('week', g.week);
  console.log(await S.btns());
  // advance until week 5 (match day) 
  for (let i = 0; i < 6 && g.week < 5; i++) { if (await p.locator('button',{hasText:'Resolver pendientes'}).count()) { console.log('pending flow present', await S.txt()); break; } await S.btn('Saltar a Fecha 1').catch(()=>{}); g = await S.game(); }
  console.log('week', g.week); console.log(await S.btns());
  console.log(await S.audit('pre-match club', {text:true}));
  await S.close();
})();
