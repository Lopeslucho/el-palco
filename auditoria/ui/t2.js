const L = require('./lib');
(async () => {
  for (const [w,h] of [[360,800],[320,700]]) {
  const S = await L.open({ w, h });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  console.log(await S.audit('portada'));
  // edit name long
  await p.fill('#club-name', 'Manchester Wanderers Athletic FC Reserves');
  await L.sleep(300); console.log(await S.audit('portada nombre largo')); await S.shot('portada-larga');
  console.log((await p.inputValue('#club-name')).length);
  await p.fill('#club-name', ''); await L.sleep(300); console.log('empty->', await p.inputValue('#club-name'), await S.txt());
  await p.fill('#club-name', 'Los Pibes'); await S.click('Primario',{exact:false});
  console.log(await S.audit('hoja color primario')); await S.shot('hoja-color');
  const swatches = await p.locator('[role=dialog] button[aria-pressed]').count(); console.log('swatches',swatches);
  await p.locator('[role=dialog] button[aria-pressed]').nth(3).click(); await L.sleep(300);
  await S.click('Secundario',{exact:false});
  // choose same as primary => swap
  await p.locator('[role=dialog] button[aria-label*="intercambia"]').click(); await L.sleep(300);
  console.log(await S.audit('tras swap'));
  await S.click('↻ Otro club'); await L.sleep(400);
  console.log('after otro club', await p.inputValue('#club-name'), await S.txt());
  await S.click('N1'); await L.sleep(300); console.log(await S.audit('N1'));
  await S.click('N6'); 
  await S.btn('Empezar con'); await L.sleep(600);
  console.log(await S.audit('elegi DT', {text:true})); await S.shot('dt');
  await S.btn('Volver'); await L.sleep(300);
  console.log('back:', await p.inputValue('#club-name'));
  await S.close();
  }
})();
