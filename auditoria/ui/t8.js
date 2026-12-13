const L = require('./lib');
(async () => {
  const S = await L.open({ state: 'a' });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  const g0 = await S.game(); const b0 = g0.clubs[g0.userId].balance; console.log('bal before', b0, 'week', g0.week);
  await S.btn('Jugar Fecha'); await L.sleep(1500);
  console.log(await S.audit('live start', {text:true})); await S.shot('live1');
  console.log(await S.btns());
  for (const t of ['Tabla','Desglose','Caja','Relato']) {
    const b = p.locator('[role=tab], button', { hasText: t }).first();
    if (await b.count()) { await b.click(); await L.sleep(500); console.log(await S.audit('live tab '+t, {text:true})); }
  }
  await L.sleep(4000);
  console.log(await S.audit('live +6s', {text:true}));
  // wait for end up to 60s
  for (let i=0;i<40;i++){ await L.sleep(2000); const bs = await S.btns(); if (bs.some(b=>/Continuar|Cerrar|Listo|Volver/i.test(b)) ) {console.log(bs); break;} }
  console.log(await S.audit('live end', {text:true})); await S.shot('live-end');
  await S.close();
})();
