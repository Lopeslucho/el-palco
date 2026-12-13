const L = require('./lib');
(async () => {
  const S = await L.open({ state: process.argv[2]||'s1closing', w:+process.argv[3]||360, h:+process.argv[4]||800 });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  console.log(await S.audit('closing step1', {text:true})); await S.shot('closing1'); console.log(await S.btns());
  await S.close();
})();
