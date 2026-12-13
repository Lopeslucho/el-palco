const L = require('./lib');
(async () => {
  const S = await L.open({ state: 's1closing', w:+process.argv[2]||360, h:+process.argv[3]||800 });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  const m = p.locator('main[data-view=closing]');
  for (let i=0;i<5;i++){ const rowBtns = m.locator('button', {hasText: /^(✓ )?(Subir|No)$/}); 
    await rowBtns.nth(i*2 + (i<3?0:1)).click(); await L.sleep(250); }
  console.log(await m.locator('button').evaluateAll(b=>b.map(x=>x.innerText.replace(/\s+/g,' ')).slice(-2)));
  const g00 = await S.game(); const b00 = g00.clubs[g00.userId].balance;
  await m.locator('button').last().click(); await L.sleep(600);
  console.log(await S.audit('step4', {text:true})); await S.shot('closing4');
  const g0 = await S.game(); console.log('bal', b00, g0.clubs[g0.userId].balance, g0.closing && g0.closing.step);
  console.log(await m.locator('button').evaluateAll(b=>b.map(x=>x.innerText.replace(/\s+/g,' '))));
  await S.close();
})();
