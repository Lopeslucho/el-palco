const L = require('./lib'); const { crawl } = require('./crawl'); const { walkFlow } = require('./flow');
(async () => {
  const [name, w, h] = [process.argv[2], +process.argv[3] || 360, +process.argv[4] || 800];
  const S = await L.open({ state: 'inj-' + name, w, h });
  const p = S.page; await p.goto(L.URL); await L.sleep(1000);
  const noisy = (l) => /: ok$/.test(l) || /closed dialog/.test(l) || /click fail/.test(l) && !/Estadio|Césped|Ver como/.test(l);
  const strip = (l) => l.split('\n').filter(x => !/^\s+TRUNC: CLAMP/.test(x)).join('\n').replace(/SCROLL: (main\[(plantel|tabla)\]|div\[allowed\])[^|\n]*(\| )?/g, '').replace(/HSCROLL: section"[A-Z]{1,3} (TEMPORADA|NATIONAL|N[1-6]|[A-Z ]+)[^\n]*/g,'').replace(/\[3\d0\] [^:]*: *$/,'');
  const quiet = (l) => { l = strip(l); if (!noisy(l) && /\S/.test(l.replace(/^\[\d+\][^:]*:\s*/, ''))) console.log(l); };
  for (const tab of ['CLUB', 'PLANTEL', 'MERCADO', 'FINANZAS', 'TABLA']) {
    await p.locator('nav button', { hasText: tab }).first().click(); await L.sleep(400);
    quiet(await S.audit(`${name} TAB ${tab}`));
    await crawl(S, `${name}:${tab}`, 3, new Set(), quiet);
  }
  await p.locator('nav button', { hasText: 'CLUB' }).first().click(); await L.sleep(300);
  console.log(await walkFlow(S, { choose: (i) => i % 2, tag: name, log: (l) => { if (/!!|FATAL|CLICK|TOAST|Pendiente \d|BUTTONS|\[3|\[3/.test(l) && !/: ok$/.test(l)) console.log(l.slice(0, 450)); } }));
  await S.close();
})();
