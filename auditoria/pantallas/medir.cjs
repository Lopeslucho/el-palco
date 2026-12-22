const { chromium } = require('playwright'); const fs = require('fs');
const st = JSON.parse(fs.readFileSync(process.argv[2])); const W = +process.argv[3], H = +process.argv[4], dir = process.argv[5]; fs.mkdirSync(dir, { recursive: true });
const probe = () => { const o = { of: 0, h: 0, small: [], cut: [] };
  o.h = Math.max(0, document.documentElement.scrollWidth - innerWidth);
  for (const b of document.querySelectorAll('[data-scroll-body]')) if (b.offsetParent || b.getClientRects().length) { o.of = Math.max(o.of, b.scrollHeight - b.clientHeight); o.h = Math.max(o.h, b.scrollWidth - b.clientWidth); }
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  for (const b of document.querySelectorAll('button,[role=radio]')) if (vis(b)) { const r = b.getBoundingClientRect(); if (r.width < 43.5 || r.height < 43.5) o.small.push(b.innerText.replace(/\s+/g, ' ').slice(0, 24) + ` ${Math.round(r.width)}x${Math.round(r.height)}`); }
  for (const e of document.querySelectorAll('[data-scroll-body] *')) if (vis(e) && e.innerText && !e.querySelector('*:not(br)')) { const c = getComputedStyle(e); if ((c.overflow !== 'visible' && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 10))) o.cut.push(e.innerText.replace(/\s+/g, ' ').slice(0, 90)); }
  return o; };
(async () => { const b = await chromium.launch(); const q = [...st]; const res = [];
  const work = async () => { const ctx = await b.newContext({ viewport: { width: W, height: H } }); while (q.length) { const e = q.shift(); const p = await ctx.newPage(); const errs = []; p.on('pageerror', (x) => errs.push(String(x).slice(0, 120)));
    const r = { id: e.id, n: e.n, of: 0, h: 0, small: new Set(), cut: new Set(), radios: 0, errs };
    try { await p.addInitScript(([k, v]) => localStorage.setItem(k, v), ['chairman-xi:partida:v1', JSON.stringify(e.game)]); await p.goto('http://localhost:4180/'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(250); r.font = await p.evaluate(() => document.fonts.check('700 16px "Saira Condensed"') && [...document.fonts].some((f) => f.status === 'loaded'));
      await p.locator('button:visible', { hasText: /^Resolver|Ver pendiente|pendientes \(/i }).last().click({ timeout: 4000 }); await p.waitForTimeout(350);
      for (let i = 0; i < 5; i++) { if (await p.locator('[role=radio]:visible').count()) break; const k = p.locator('button:visible', { hasText: /^(Entendido|Continuar)$/ }); if (await k.count()) { await k.first().click(); await p.waitForTimeout(350); } else break; }
      r.txt = []; const add = async () => { r.txt.push(await p.evaluate(() => [...document.querySelectorAll('[data-scroll-body]')].map((x) => x.innerText).join('\n'))); const m = await p.evaluate(probe); r.of = Math.max(r.of, m.of); r.h = Math.max(r.h, m.h); m.small.forEach((x) => r.small.add(x)); m.cut.forEach((x) => r.cut.add(x)); };
      await add(); const rad = p.locator('[role=radio]:visible'); r.radios = await rad.count();
      for (let i = 0; i < r.radios; i++) { await rad.nth(i).click({ timeout: 3000 }); await p.waitForTimeout(60); await add(); }
      if (r.of > 1 || r.h > 1 || r.radios !== e.n) await p.screenshot({ path: `${dir}/${e.id.replace(/[^\w-]/g, '_')}.png` });
    } catch (x) { r.errs.push('PRUEBA: ' + String(x).split('\n')[0].slice(0, 140)); await p.screenshot({ path: `${dir}/ERR_${e.id.replace(/[^\w-]/g, '_')}.png` }).catch(() => 0); }
    res.push(r); await p.close(); } await ctx.close(); };
  await Promise.all([work(), work()]); await b.close();
  fs.writeFileSync(`${dir}/res.json`, JSON.stringify(res.map((r) => ({ ...r, small: [...r.small], cut: [...r.cut] }))));
  const bad = (f) => res.filter(f); console.log('fuentes reales:', res.filter((r) => r.font).length); console.log(`${W}x${H}: ${res.length} estados · desborde vertical ${bad((r) => r.of > 1).length} · horizontal ${bad((r) => r.h > 1).length} · controles <44: ${bad((r) => r.small.size).length} · texto recortado ${bad((r) => r.cut.size).length} · radios≠opciones ${bad((r) => r.radios !== r.n).length} · errores ${bad((r) => r.errs.length).length}`);
  for (const r of bad((r) => r.of > 1 || r.h > 1 || r.errs.length)) console.log(`  ${r.id} n=${r.n} radios=${r.radios} +${r.of}px h${r.h} ${r.errs.join('|')}`);
})();
