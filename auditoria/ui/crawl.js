const L = require('./lib');
const AVOID = /Confirmar|Firmar|Rescindir|Vender|Construir|Contratar|Despedir|Reiniciar|Aprobar|Vetar|Contraofert|Fijar|Renovar|Resembrar|Pedir|Solicitar|Cobrar|Blindar|Negar|Elegir|Ceder|Aceptar|Rechazar|Importar|Exportar|Descargar|Subir|Bajar|Guardar|Cerrar|Avanzar|Jugar|Saltar|Iniciar|Resolver|Ajustes|Poner|Quitar|Sí,|Sí |Mejorar|Ampliar|Invertir|Cambiar|Curso|Liquidar|Pedir|Tomar|Cancelar|Abandonar|Pagar|Devolver|Continuar|Empezar|Nueva|Terminar/;
async function visibleButtons(S, root) {
  return S.page.evaluate((root) => {
    const rs = root ? document.querySelectorAll(root) : [document.body]; const r = rs[rs.length - 1];
    if (!r) return [];
    return [...r.querySelectorAll('button, [role=tab]')].map((b, i) => ({ i, t: (b.innerText || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 60), v: (() => { const x = b.getBoundingClientRect(); return x.width > 0 && x.height > 0 && x.top < innerHeight && x.bottom > 0; })(), dis: b.disabled }));
  }, root);
}
async function crawl(S, label, depth = 2, seen = new Set(), log = console.log) {
  const p = S.page;
  const dlgSel = '[role=dialog]';
  const topScope = async () => (await p.locator(dlgSel).count()) ? `${dlgSel}:last-of-type` : 'main';
  const scope = (await p.locator(dlgSel).count()) ? dlgSel : 'main';
  const bs = (await visibleButtons(S, scope)).filter(b => b.v && !b.dis && b.t && !AVOID.test(b.t) && !/^(←|‹)/.test(b.t) && !/^Pausar/.test(b.t));
  for (const b of bs) {
    const key = `${label}>${b.t}`;
    if (seen.has(key)) continue; seen.add(key);
    if (process.env.TRACE) log('  >> click ' + key + ' scope=' + scope);
    const before = await p.locator(dlgSel).count();
    const txtBefore = await p.evaluate(() => document.body.innerText.length);
    try {
      const loc = p.locator(scope).last().locator('button, [role=tab]').nth(b.i);
      await loc.click({ timeout: 2500 });
    } catch (e) { log(`  ?? click fail ${key}: ${e.message.slice(0, 80)}`); continue; }
    await L.sleep(350);
    const after = await p.locator(dlgSel).count();
    if (after > before) {
      const title = await p.locator(dlgSel).last().getAttribute('aria-label');
      log(await S.audit(`${label} > ${b.t} => [${title}]`));
      if (depth > 1) await crawl(S, `${label} > ${title}`, depth - 1, seen, log);
      // back: close everything above the original level
      for (let k = 0; k < 6 && (await p.locator(dlgSel).count()) > before; k++) { await p.keyboard.press('Escape'); await L.sleep(250); }
      if ((await p.locator(dlgSel).count()) > before) { const bk = p.locator(dlgSel).last().locator('button').first(); await bk.click().catch(() => {}); await L.sleep(250); }
    } else if (after < before) { log(`  (closed dialog by ${key})`); return; }
    else {
      const changed = (await p.evaluate(() => document.body.innerText.length)) !== txtBefore;
      if (changed) log(await S.audit(`${label} > ${b.t} (inline)`));
    }
  }
}
module.exports = { crawl };
