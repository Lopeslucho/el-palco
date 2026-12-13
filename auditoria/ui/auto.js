// usage: node auto.js <state> <w> <h> <maxSteps> <stopAtClosing 0/1>
const L = require('./lib'); const { closingAuto } = require('./closing2'); const { walkFlow } = require('./flow'); const fs = require('fs');
const [state, W, H, MAX, STOPCLOSE] = [process.argv[2] || 'a', +process.argv[3] || 360, +process.argv[4] || 800, +process.argv[5] || 100, process.argv[6] === '1'];
const logf = `${L.OUT}/auto-${state}-${W}.log`;
const log = (...a) => { const s = a.join(' '); fs.appendFileSync(logf, s + '\n'); };
const seen = new Set();
function parseHdr(t) { const m = t.match(/£\s*(-|−)?([\d.,]+)\s*(mil|M)?/); if (!m) return null; let v = parseFloat(m[2].replace(/\./g, '').replace(',', '.')); if (m[3] === 'mil') v *= 1000; if (m[3] === 'M') v *= 1e6; if (m[1]) v = -v; return v; }
(async () => {
  const S = await L.open({ state, w: W, h: H });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  await p.evaluate(() => localStorage.setItem('chairman-xi:speed:v1', 'instant')); await p.reload(); await L.sleep(800);
  let flowCount = 0;
  for (let step = 0; step < MAX; step++) {
    const g = await S.game();
    if (!g) { log('NO GAME'); break; }
    const c = g.clubs[g.userId];
    const hdr = await p.locator('header').first().innerText().catch(() => '');
    const hv = parseHdr(hdr);
    log(`step${step} S${g.season} w${g.week} tier${c.tier} bal=${Math.round(c.balance)} hdr="${hdr.replace(/\s+/g, ' ').slice(0, 60)}" closing=${!!g.closing} over=${!!g.gameOver} saveKB=${await p.evaluate(() => Math.round(localStorage.getItem('chairman-xi:partida:v1').length / 1024))}`);
    if (hv !== null && Math.abs(hv - c.balance) > Math.max(1000, Math.abs(c.balance) * 0.03)) log(`  !! HEADER CASH MISMATCH hv=${hv} bal=${c.balance}`);
    if (g.gameOver) { log('GAMEOVER ' + JSON.stringify(g.gameOver)); log(await S.audit('gameover', { text: true })); await S.shot('gameover'); break; }
    if (g.closing) {
      if (STOPCLOSE) { log('closing reached'); break; }
      log('  closing ' + await closingAuto(S, log));
      continue;
    }
    const live = p.locator('[aria-label="Partido en vivo"]');
    if (await live.count()) { await live.locator('button', { hasText: /Continuar|Saltar al final/ }).first().click().catch(() => {}); await L.sleep(300); continue; }
    if (await p.locator('[role=dialog]:not([aria-label^=Pendiente])').count()) { log('  unexpected dialog: ' + await p.locator('[role=dialog]').last().getAttribute('aria-label')); await p.keyboard.press('Escape'); await L.sleep(200); }
    const hasFlow = (await p.locator('button', { hasText: 'Resolver pendientes' }).count()) + (await p.locator('[role=dialog][aria-label^=Pendiente]').count());
    if (hasFlow) {
      const r = await walkFlow(S, { choose: (i) => (flowCount++ + i) % 3, tag: `S${g.season}w${g.week}`, log });
      log('  flow result ' + r);
      if (r === 'paused') break;
      continue;
    }
    const key = `${g.week < 5 ? 'pre' : 'wk'}-${(await p.locator('main').first().getAttribute('data-view'))}`;
    if (!seen.has(key + g.tier)) { seen.add(key + g.tier); log(await S.audit(`auto ${key} S${g.season}w${g.week}`)); }
    const primary = p.locator('div.shrink-0.border-t >> button').first();
    const label = ((await primary.innerText().catch(() => '')) || '').replace(/\s+/g, ' ');
    log(`  primary: "${label}"`);
    if (!label) { log('  !! NO PRIMARY BUTTON ' + (await S.txt()).slice(0, 300)); await S.shot('stuck'); break; }
    await primary.click({ timeout: 4000 }).catch(e => log('  click fail ' + e.message.slice(0, 80)));
    await L.sleep(350);
    const al = await S.audit(`after "${label.slice(0, 30)}" S${g.season}w${g.week}`);
    if (!/: ok$/.test(al)) log(al);
  }
  log('LAST ' + (await S.audit('final', { text: true })));
  await S.close();
})().catch(e => { log('FATAL ' + e.message.slice(0, 500)); process.exit(1); });
