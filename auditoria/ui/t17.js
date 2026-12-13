const L = require('./lib');
(async () => {
  const S = await L.open({ state: 's1closing', w:+process.argv[2]||360, h:+process.argv[3]||800 });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  const m = p.locator('main[data-view=closing]');
  await m.locator('button',{hasText:/^No$/}).last().click(); await L.sleep(300);
  console.log(await m.locator('button').evaluateAll(b=>b.map(x=>x.innerText.replace(/\s+/g,' ')).slice(-2)));
  await m.locator('button').last().click(); await L.sleep(600);
  console.log(await S.audit('step4', {text:true})); await S.shot('closing4');
  const g0 = await S.game(); console.log('bal', g0.clubs[g0.userId].balance, g0.closing && g0.closing.step);
  console.log(await m.locator('button').evaluateAll(b=>b.map(x=>x.innerText.replace(/\s+/g,' '))));
  await S.close();
})();
