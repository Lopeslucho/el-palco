const L = require('./lib'); const { crawl } = require('./crawl');
(async () => {
  const S = await L.open({ state: 'inj-squad16' });
  const p = S.page; await p.goto(L.URL); await L.sleep(1000);
  await crawl(S, 'CLUB', 3, new Set(), (l)=>console.log(l.slice(0,160)));
  const g=await S.game();const u=g.clubs[g.userId];console.log('FINAL', Math.round(u.balance), (u.stadium.works||[]).length);
  await S.close();
})();
