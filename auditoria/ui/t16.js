const L = require('./lib');
(async () => {
  const S = await L.open({ state: 's1closing', w:+process.argv[2]||360, h:+process.argv[3]||800 });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  const m = p.locator('main[data-view=closing]');
  for (let i=0;i<5;i++){ await m.locator('button',{hasText:/^Subir$/}).first().click({timeout:3000}).catch(e=>console.log('subir fail',i)); await L.sleep(300); console.log(i, (await m.locator('button').last().innerText()).replace(/\s+/g,' ')); }
  console.log(await S.audit('step3 after promote', {text:true})); await S.shot('closing3b');
  console.log(await m.locator('button').evaluateAll(b=>b.map(x=>x.innerText.replace(/\s+/g,' '))));
  await S.close();
})();
