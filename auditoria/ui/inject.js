// usage: node inject.js <name> <w> <h> ; scenario code is in scen/<name>.js exporting function body string evaluated in page with E (engine)
const L = require('./lib'); const fs = require('fs');
const { crawl } = require('./crawl');
(async () => {
  const [name, w, h] = [process.argv[2], +process.argv[3] || 360, +process.argv[4] || 800];
  const body = fs.readFileSync(`${L.OUT}/scen/${name}.js`, 'utf8');
  const S = await L.open({ w, h });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(800);
  const res = await p.evaluate(async (body) => {
    const E = await import('/src/engine/index.ts');
    const fn = new (Object.getPrototypeOf(async function () {}).constructor)('E', body);
    const g = await fn(E);
    localStorage.setItem('chairman-xi:partida:v1', JSON.stringify(g));
    localStorage.setItem('chairman-xi:speed:v1', 'instant');
    const u = g.clubs[g.userId];
    return { season: g.season, week: g.week, tier: u.tier, bal: u.balance, squad: u.squad.length, appr: u.approval, admin: u.adminWeeksLeft, over: g.gameOver, closing: g.closing && g.closing.step };
  }, body).catch(e => 'ERR ' + e.message.slice(0, 600));
  console.log(JSON.stringify(res));
  if (typeof res === 'string') { await S.close(); return; }
  await p.reload(); await L.sleep(1200);
  console.log(await S.audit(`${name} landing`, { text: true }));
  await S.shot(`inj-${name}`);
  console.log(await S.btns());
  fs.writeFileSync(`${L.OUT}/state-inj-${name}.json`, JSON.stringify(await S.ctx.storageState()));
  await S.close();
})();
