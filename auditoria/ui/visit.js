const L = require('./lib'); const { crawl } = require('./crawl'); const { walkFlow } = require('./flow');
(async () => {
  const [name, w, h] = [process.argv[2], +process.argv[3] || 360, +process.argv[4] || 800];
  const S = await L.open({ state: 'inj-' + name, w, h });
  const p = S.page; await p.goto(L.URL); await L.sleep(1000);
  const quiet = (l) => { if (!/: ok$/.test(l)) console.log(l); };
  for (const tab of ['CLUB', 'PLANTEL', 'MERCADO', 'FINANZAS', 'TABLA']) {
    await p.locator('nav button', { hasText: tab }).first().click(); await L.sleep(400);
    quiet(await S.audit(`${name} TAB ${tab}`));
    await crawl(S, `${name}:${tab}`, 3, new Set(), (l) => { if (!/: ok$/.test(l) && !/\(closed dialog/.test(l)) console.log(l); });
  }
  await p.locator('nav button', { hasText: 'CLUB' }).first().click(); await L.sleep(300);
  console.log(await walkFlow(S, { choose: (i) => i % 2, tag: name, log: (l) => { if (/!!|FATAL|CLICK|TOAST|Pendiente \d|BUTTONS|\[3|\[3/.test(l) && !/: ok$/.test(l)) console.log(l.slice(0, 450)); } }));
  await S.close();
})();
