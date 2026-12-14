const L = require('./lib'); const { crawl } = require('./crawl');
(async () => {
  const S = await L.open({ state: process.env.ST||'a', w: +process.argv[2] || 360, h: +process.argv[3] || 800 });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  for (const tab of process.argv[4].split(',')) {
    await p.locator('nav button', { hasText: tab }).first().click(); await L.sleep(500);
    await crawl(S, tab, 3);
  }
  await S.close();
})();
