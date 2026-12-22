// Mide Plantel, «Descanso y rotación» y la decisión de Copa con los estados de `estados-rotacion.ts`:
// `node auditoria/pantallas/medir-rotacion.cjs estados.json 320 700 salida [puerto]` (con `vite preview` corriendo).
const { chromium } = require('playwright');
const fs = require('fs');
const states = JSON.parse(fs.readFileSync(process.argv[2]));
const W = +process.argv[3], H = +process.argv[4], dir = process.argv[5], port = process.argv[6] ?? 4182;
fs.mkdirSync(dir, { recursive: true });
const probe = () => {
  const o = { of: 0, h: Math.max(0, document.documentElement.scrollWidth - innerWidth), small: [], cut: [] };
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const root = [...document.querySelectorAll('[data-screen]')].at(-1) ?? document.querySelector('main') ?? document.body;
  for (const b of [root, ...root.querySelectorAll('*')]) if (/auto|scroll/.test(getComputedStyle(b).overflowY) && !b.querySelector('[data-scroll="allowed"]')) o.of = Math.max(o.of, b.scrollHeight - b.clientHeight);
  for (const b of root.querySelectorAll('button,[role=radio]')) if (vis(b)) { const r = b.getBoundingClientRect(); if (r.width < 43.5 || r.height < 43.5) o.small.push(b.innerText.slice(0, 30)); }
  for (const e of root.querySelectorAll('*')) if (vis(e) && e.children.length === 0 && e.textContent.trim() && (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).textOverflow === 'ellipsis' || (getComputedStyle(e).webkitLineClamp !== 'none' && e.scrollHeight > e.clientHeight + 1))) o.cut.push(e.textContent.slice(0, 60));
  return o;
};
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: H } });
  for (const s of states) {
    const p = await ctx.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript((v) => localStorage.setItem('chairman-xi:partida:v1', v), JSON.stringify(s.game));
    await p.goto(`http://localhost:${port}/`);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(400);
    const say = async (what) => { await p.waitForTimeout(350); const r = await p.evaluate(probe); await p.screenshot({ path: `${dir}/${s.id}-${what}.png` }); console.log(`${s.id} ${what} desborde ${r.of}/${r.h} chicos ${JSON.stringify(r.small)} cortado ${JSON.stringify(r.cut)}`); };
    if (s.id.startsWith('copa')) {
      await say('club');
      await p.getByText('por resolver').first().click();
      await say('consejo');
      const ok = p.getByRole('button', { name: 'Entendido' });
      if (await ok.count()) await ok.click();
      await say('copa');
      const n = await p.getByRole('radio').count();
      for (let i = 0; i < n; i++) { await p.getByRole('radio').nth(i).click(); await say(`copa-op${i}`); }
    } else {
      await p.getByRole('button', { name: /^plantel$/i }).last().click();
      await say('plantel');
      await p.getByText('Descanso y rotación').first().click();
      const n = await p.getByRole('radio').count();
      for (let i = 0; i < n; i++) { await p.getByRole('radio').nth(i).click(); await say(`rot-op${i}`); }
    }
    if (errs.length) console.log(s.id, 'ERRORES', errs);
    await p.close();
  }
  await b.close();
})();
