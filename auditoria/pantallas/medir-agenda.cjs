// Mide la casilla de Club, la agenda semanal y la campaña por tipos con los estados de `estados-agenda.ts`:
// `node auditoria/pantallas/medir-agenda.cjs estados.json 320 700 salida [puerto] [tanda k/n]` (con `vite preview` corriendo).
// Toca cada opción y cuenta: desborde, controles < 44 px y textos cortados (elipsis o `line-clamp`), con fuentes reales.
const { chromium } = require('playwright');
const fs = require('fs');
// Último argumento opcional `k/n`: mide solo esa tanda (cada corrida queda en menos de un minuto).
const [part, parts] = (process.argv[7] ?? '1/1').split('/').map(Number);
const states = JSON.parse(fs.readFileSync(process.argv[2])).filter((_, i) => i % parts === part - 1);
const W = +process.argv[3], H = +process.argv[4], dir = process.argv[5], port = process.argv[6] ?? 4191;
fs.mkdirSync(dir, { recursive: true });

const probe = () => {
  const o = { of: 0, h: 0, small: [], cut: [] };
  const screens = [...document.querySelectorAll('[data-screen]')];
  const root = screens.at(-1) ?? document.body;
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  o.h = Math.max(0, document.documentElement.scrollWidth - innerWidth);
  for (const b of screens.length ? root.querySelectorAll(':scope > [data-scroll-body]') : document.querySelectorAll('main')) {
    o.of = Math.max(o.of, b.scrollHeight - b.clientHeight);
    o.h = Math.max(o.h, b.scrollWidth - b.clientWidth);
  }
  for (const b of root.querySelectorAll('button,[role=radio]'))
    if (vis(b)) { const r = b.getBoundingClientRect(); if (r.width < 43.5 || r.height < 43.5) o.small.push(b.innerText.replace(/\s+/g, ' ').slice(0, 30)); }
  // El botón fijo no puede quedar tapando contenido ni salirse de la pantalla.
  const dock = root.querySelector('[data-dock-button]');
  if (dock && dock.getBoundingClientRect().bottom > innerHeight) o.of = Math.max(o.of, 999);
  // Texto cortado: cada renglón visible de texto tiene que caer dentro de todos sus ancestros que recortan.
  const scope = screens.length ? root : document.querySelector('main');
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const el = t.parentElement;
    if (!t.textContent.trim() || getComputedStyle(el).visibility === 'hidden' || el.closest('.sr-only')) continue;
    const range = document.createRange();
    range.selectNodeContents(t);
    const rects = [...range.getClientRects()];
    for (let a = el; a && a !== scope.parentElement; a = a.parentElement) {
      if (a.matches('[data-scroll-body], main')) break;
      const c = getComputedStyle(a);
      if (c.overflowX === 'visible' && c.overflowY === 'visible') continue;
      const box = a.getBoundingClientRect();
      if (rects.some((r) => r.right > box.right + 1 || r.left < box.left - 1 || r.top + r.height / 2 > box.bottom)) {
        o.cut.push(t.textContent.replace(/\s+/g, ' ').slice(0, 80));
        break;
      }
    }
  }
  return o;
};

(async () => {
  const browser = await chromium.launch();
  const queue = states.map((s, i) => ({ ...s, i }));
  const res = [];
  const tipSeen = new Set();
  const work = async () => {
    const ctx = await browser.newContext({ viewport: { width: W, height: H } });
    while (queue.length) {
      const e = queue.shift();
      const page = await ctx.newPage();
      const r = { id: e.id, of: 0, h: 0, small: new Set(), cut: new Set(), errs: [], shots: 0, radios: 0, font: false, texts: '' };
      page.on('pageerror', (x) => r.errs.push(String(x).slice(0, 140)));
      const file = e.id.replace(/[^\w-]+/g, '_').slice(0, 60);
      const check = async (tag) => {
        const m = await page.evaluate(probe);
        r.of = Math.max(r.of, m.of); r.h = Math.max(r.h, m.h);
        m.small.forEach((x) => r.small.add(`${tag}: ${x}`));
        m.cut.forEach((x) => r.cut.add(`${tag}: ${x}`));
      };
      const shot = (tag) => page.screenshot({ path: `${dir}/${file}-${tag}.png` });
      const tap = async (loc) => { await loc.click({ timeout: 4000 }); await page.waitForTimeout(320); };
      try {
        // La primera agenda de la corrida va sin guía guardada, para medir también el consejo.
        const withTip = e.view === 'agenda' && tipSeen.size === 0;
        if (withTip) tipSeen.add(e.id);
        await page.addInitScript(([game, guide]) => {
          localStorage.clear();
          localStorage.setItem('chairman-xi:partida:v1', game);
          if (guide) { const g = JSON.parse(game); localStorage.setItem(`chairman-xi:guia:v1:${g.seed}:${g.userId}`, guide); }
        }, [JSON.stringify(e.game), withTip ? null : JSON.stringify({ enabled: true, seen: ['agenda'] })]);
        await page.goto(`http://localhost:${port}/`);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(300);
        r.font = await page.evaluate(() => [...document.fonts].some((f) => f.family.includes('Saira') && f.status === 'loaded'));
        await check('club');
        if (e.view === 'agenda') {
          await shot('club');
          await tap(page.locator('main button', { hasText: /^Agenda/i }));
          if (withTip) { await check('consejo'); await shot('consejo'); await tap(page.locator('[data-screen] [data-dock-button]').last()); }
        } else {
          await tap(page.locator('main button', { hasText: /Estadio y obras/i }));
          await tap(page.locator('[data-screen] button', { hasText: /^Comercial/i }).last());
          await check('comercial');
          await shot('comercial');
          await tap(page.locator('[data-screen] button', { hasText: /Campaña en la ciudad/i }).last());
        }
        await check('pantalla');
        const radios = page.locator('[data-screen] [role=radio]:visible');
        r.radios = await radios.count();
        await shot('pantalla');
        let last = -1;
        for (let i = 0; i < r.radios; i++) {
          if (await radios.nth(i).isDisabled()) continue;
          await tap(radios.nth(i));
          await check(`opcion${i}`);
          await shot(`opcion${i}`);
          last = i;
        }
        // Confirmar de verdad (botón fijo) en los estados de oferta: se mide lo que queda después.
        if (last >= 0 && e.id.startsWith('oferta:')) {
          await tap(page.locator('[data-screen] [data-dock-button]').last());
          if (e.view === 'agenda') { await check('confirmada'); await shot('confirmada'); await tap(page.locator('[data-screen] button', { hasText: /Club/ }).first()); await check('club-despues'); await shot('club-despues'); }
        }
        r.texts = await page.evaluate(() => document.body.innerText);
      } catch (x) {
        r.errs.push('PRUEBA: ' + String(x).split('\n')[0].slice(0, 160));
        await shot('ERROR').catch(() => 0);
      }
      res.push(r);
      await page.close();
    }
    await ctx.close();
  };
  await Promise.all([work(), work(), work(), work()]);
  await browser.close();
  fs.writeFileSync(`${dir}/res-${part}.json`, JSON.stringify(res.map((r) => ({ ...r, small: [...r.small], cut: [...r.cut] })), null, 1));
  const n = (f) => res.filter(f).length;
  console.log(`${W}x${H}: ${res.length} estados · fuentes reales ${n((r) => r.font)} · desborde vertical ${n((r) => r.of > 1)} · horizontal ${n((r) => r.h > 1)} · controles <44 ${n((r) => r.small.size)} · texto cortado ${n((r) => r.cut.size)} · errores ${n((r) => r.errs.length)}`);
  for (const r of res.filter((r) => r.of > 1 || r.h > 1 || r.small.size || r.cut.size || r.errs.length))
    console.log(`  ${r.id} +${r.of}px h${r.h} ${[...r.small].slice(0, 2).join(' | ')} ${[...r.cut].slice(0, 3).join(' | ')} ${r.errs.join('|')}`);
})();
