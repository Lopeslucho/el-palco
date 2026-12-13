const L = require('./lib'); const { walkFlow } = require('./flow');
(async () => {
  const S = await L.open({ state: 'a' });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  console.log(await walkFlow(S, { choose: (i, info) => 0, tag: 'w1', shotEvery: 1 }));
  console.log(await S.audit('club after flow', { text: true }));
  const g = await S.game(); console.log(g.week, g.clubs[g.userId].balance);
  await S.close();
})();
