const { chromium } = require('playwright');
const fs = require('fs');
const D = '/tmp/claude-0/s/262312946873/scratchpad/b4-ui/';
const KEY = 'chairman-xi:partida:v1';
async function check(page, label) {
  return page.evaluate(() => {
    const de = document.documentElement;
    const small = [...document.querySelectorAll('button,a,[role=tab]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 43.5 || r.width < 43.5); }).map((e) => (e.textContent || '').trim().slice(0, 20) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
    const vs = [...document.querySelectorAll('*')].filter((e) => { const s = getComputedStyle(e); return (s.overflowY === 'auto' || s.overflowY === 'scroll') && e.scrollHeight > e.clientHeight + 1; }).map((e) => e.tagName + '.' + (e.getAttribute('data-scroll') || e.getAttribute('data-scroll-body') || e.className.toString().slice(0, 30)));
    const clipped = [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && /agotadas|afuera/i.test(e.textContent || '') && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)).map((e) => e.textContent.slice(0, 30));
    return { hscroll: de.scrollWidth > de.clientWidth, vscroll: de.scrollHeight > de.clientHeight, scrollables: vs, small, clipped };
  });
}
(async () => {
  const b = await chromium.launch();
  const mode = process.argv[2];
  const results = [];
  for (const [w, h] of [[360, 800], [320, 700]]) {
    for (const v of ['away', 'exact', 'not']) {
      if (mode !== 'pre') continue;
      const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const errs = []; page.on('console', (m) => m.type() === 'error' && errs.push(m.text())); page.on('pageerror', (e) => errs.push(String(e)));
      await page.addInitScript(([k, d]) => localStorage.setItem(k, d), [KEY, fs.readFileSync(D + 'pre_' + v + '.json', 'utf8')]);
      await page.goto('http://localhost:4360/'); await page.waitForTimeout(800);
      await page.screenshot({ path: D + `club_${v}_${w}.png` });
      const btn = page.getByRole('button', { name: /Jugar|Avanzar/i }).first();
      await btn.click(); await page.waitForTimeout(500);
      const skip = page.getByRole('button', { name: /Saltar|Ver resultado/i }); if (await skip.count()) await skip.first().click();
      await page.waitForTimeout(3600);
      await page.getByRole('tab', { name: /Caja/i }).click(); await page.waitForTimeout(500);
      await page.screenshot({ path: D + `caja_${v}_${w}.png` });
      results.push([`caja ${v} ${w}`, await check(page), errs, (await page.locator('body').innerText()).match(/Asistencia[^\n]*/)?.[0], /ENTRADAS AGOTADAS/i.test(await page.locator('body').innerText()), (await page.locator('body').innerText()).match(/(Quedaron|Quedó)[^\n]*/)?.[0]]);
      await ctx.close();
    }
    for (const v of ['away', 'exact', 'not', 'old', 'big']) {
      if (mode !== 'post') continue;
      const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const errs = []; page.on('console', (m) => m.type() === 'error' && errs.push(m.text())); page.on('pageerror', (e) => errs.push(String(e)));
      await page.addInitScript(([k, d]) => localStorage.setItem(k, d), [KEY, fs.readFileSync(D + 'post_' + v + '.json', 'utf8')]);
      await page.goto('http://localhost:4360/'); await page.waitForTimeout(800);
      await page.getByRole('button', { name: /Noticias/i }).first().click(); await page.waitForTimeout(600);
      await page.screenshot({ path: D + `news_${v}_${w}.png` });
      const t = await page.locator('body').innerText();
      results.push([`news ${v} ${w}`, await check(page), errs, /ENTRADAS AGOTADAS/i.test(t), t.match(/(Quedaron|Quedó)[^\n]*/)?.[0]]);
      await ctx.close();
    }
  }
  console.log(JSON.stringify(results, null, 1));
  await b.close();
})();
