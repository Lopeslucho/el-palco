const L = require('./lib'); const { closingWalk } = require('./closing');
(async () => {
  const S = await L.open({ state: 's1closing', w:+process.argv[2]||360, h:+process.argv[3]||800 });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  console.log(await closingWalk(S, console.log));
  await S.shot('closing-stop');
  await S.close();
})();
