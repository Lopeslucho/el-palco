const L = require('./lib'); const { crawl } = require('./crawl');
(async () => {
  const S = await L.open({ state: 'inj-squad16' });
  const p = S.page; await p.goto(L.URL); await L.sleep(1000);
  const bal = async()=>{const g=await S.game();const u=g.clubs[g.userId];return [Math.round(u.balance), (u.stadium.works||[]).length, u.stadium.pitchCare]};
  console.log(await bal());
  const orig = p.locator.bind(p);
  p.on('console', ()=>{});
  let last = (await bal()).join();
  setInterval(async()=>{ const b=(await bal()).join(); if(b!==last){ console.log('CHANGE', last,'->',b, 'dialogs', await p.locator('[role=dialog]').evaluateAll(d=>d.map(x=>x.getAttribute('aria-label')))); last=b;} }, 100).unref();
  await crawl(S, 'CLUB', 3, new Set(), (l)=>console.log(l.slice(0,200)));
  console.log(await bal());
  await S.close();
})();
