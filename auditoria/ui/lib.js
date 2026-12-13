const { chromium } = require('playwright');
const fs = require('fs');
const OUT = '/tmp/claude-0/s/262312946873/scratchpad/audit/ui';
const URL = 'http://localhost:4340/';
const logs = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
let shotN = fs.existsSync(OUT + '/shotn') ? +fs.readFileSync(OUT + '/shotn', 'utf8') : 0;
async function open({ w = 360, h = 800, state } = {}) {
  const browser = await chromium.launch();
  const sf = state ? `${OUT}/state-${state}.json` : null;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, acceptDownloads: true, ...(sf && fs.existsSync(sf) ? { storageState: sf } : {}) });
  const page = await ctx.newPage();
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) logs.push(`[console.${m.type()}] ${m.text().slice(0, 400)}`); });
  page.on('pageerror', e => logs.push(`[pageerror] ${String(e).slice(0, 400)}`));
  const S = { browser, ctx, page, w, h, sf, async close() { if (sf) await ctx.storageState({ path: sf }); await browser.close(); fs.writeFileSync(OUT + '/shotn', String(shotN)); } };
  S.audit = (l, o) => audit(S, l, o);
  S.shot = async n => { const f = `${OUT}/shots/${String(++shotN).padStart(3, '0')}-${w}-${n}.png`; await page.screenshot({ path: f }); return f; };
  S.txt = async () => (await page.evaluate(() => document.body.innerText)).replace(/\n+/g, ' / ');
  S.game = () => page.evaluate(() => JSON.parse(localStorage.getItem('chairman-xi:partida:v1')));
  S.click = async (sel, o = {}) => {
    const loc = /^(text=|css=|role=|[.#\[])/.test(sel) ? page.locator(sel) : page.getByText(sel, { exact: o.exact !== false });
    await loc.first().click({ timeout: o.timeout || 4000 });
    await sleep(o.wait ?? 250);
  };
  S.btn = async (name, o = {}) => { // button by accessible text (substring)
    const loc = page.locator('button', { hasText: name });
    await loc.first().click({ timeout: o.timeout || 4000 });
    await sleep(o.wait ?? 250);
  };
  S.btns = () => page.evaluate(() => [...document.querySelectorAll('button, [role=button]')].filter(b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map(b => (b.innerText || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 50)));
  S.sleep = sleep;
  return S;
}
async function audit(S, label, opts = {}) {
  const { page, w } = S;
  const r = await page.evaluate(() => {
    const out = { smallCtl: [], scroll: [], hscroll: [], trunc: [], bad: [], hexcls: [] };
    const vw = innerWidth, vh = innerHeight;
    const de = document.documentElement;
    out.doc = { sw: de.scrollWidth, sh: de.scrollHeight, vw, vh };
    const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw; };
    const desc = el => { const t = (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').slice(0, 40); return `${el.tagName.toLowerCase()}${el.dataset && (el.dataset.view || el.dataset.screen || el.dataset.scrollBody) ? '[' + (el.dataset.view || el.dataset.screen || el.dataset.scrollBody) + ']' : ''}"${t}"`; };
    document.querySelectorAll('button, a, [role=button], [role=tab], input, select, textarea, [role=switch], [role=radio]').forEach(el => {
      if (!vis(el)) return;
      const r = el.getBoundingClientRect();
      if (r.width < 43.5 || r.height < 43.5) { if (el.tagName === 'INPUT' && el.type === 'file') return; out.smallCtl.push(`${desc(el)} ${Math.round(r.width)}x${Math.round(r.height)}`); }
    });
    document.querySelectorAll('*').forEach(el => {
      if (!vis(el)) return;
      const cs = getComputedStyle(el);
      if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 1) out.scroll.push(`${desc(el)} sh=${el.scrollHeight} ch=${el.clientHeight}`);
      if (el.clientWidth > 2 && el.scrollWidth > el.clientWidth + 1 && ['hidden', 'auto', 'scroll', 'clip'].includes(cs.overflowX) && el.tagName !== 'HTML') out.hscroll.push(`${desc(el)} sw=${el.scrollWidth} cw=${el.clientWidth}`);
      if (el.clientWidth > 2 && cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1 && el.children.length < 3) out.trunc.push(`${desc(el)} => "${(el.textContent || '').replace(/\s+/g, ' ').slice(0, 70)}"`);
      if (cs.webkitLineClamp && cs.webkitLineClamp !== 'none' && el.scrollHeight > el.clientHeight + 4 && (el.textContent||'').length > 25) out.trunc.push(`CLAMP ${desc(el)} => "${(el.textContent||'').replace(/\s+/g,' ').slice(0,90)}"`);
      const r = el.getBoundingClientRect();
      if (el.children.length === 0 && el.textContent.trim() && (r.right > vw + 1 || r.left < -1)) out.hscroll.push(`offscreen ${desc(el)} l=${Math.round(r.left)} r=${Math.round(r.right)}`);
    });
    const txt = document.body.innerText;
    for (const re of [/undefined/i, /\bNaN\b/, /\[object Object\]/, /POR DEFECTO/i, /\bnull\b/, /Infinity/, /£-/, /\b(the|and|you|your|click|loading|error|success)\b/i]) { const m = txt.match(re); if (m) out.bad.push(m[0] + ' ... ' + txt.slice(Math.max(0, m.index - 30), m.index + 40).replace(/\s+/g, ' ')); }
    document.querySelectorAll('[class]').forEach(el => { const c = el.getAttribute('class'); if (typeof c === 'string' && /#[0-9A-Fa-f]{6}/.test(c)) out.hexcls.push(c.slice(0, 80)); });
    out.text = txt.replace(/\s+/g, ' ').slice(0, 1500);
    return out;
  });
  const flags = [];
  if (r.doc.sw > r.doc.vw) flags.push(`DOC-HSCROLL sw=${r.doc.sw}`);
  if (r.doc.sh > r.doc.vh) flags.push(`DOC-VSCROLL sh=${r.doc.sh}`);
  if (r.smallCtl.length) flags.push('SMALL: ' + r.smallCtl.slice(0, 8).join(' | '));
  if (r.scroll.length) flags.push('SCROLL: ' + r.scroll.slice(0, 6).join(' | '));
  if (r.hscroll.length) flags.push('HSCROLL: ' + r.hscroll.slice(0, 6).join(' | '));
  if (r.trunc.length) flags.push('TRUNC: ' + r.trunc.slice(0, 6).join(' | '));
  if (r.bad.length) flags.push('BADTEXT: ' + r.bad.slice(0, 4).join(' | '));
  if (r.hexcls.length) flags.push('HEXCLASS: ' + r.hexcls.slice(0, 3).join(' | '));
  const nl = logs.splice(0);
  if (nl.length) flags.push('LOGS: ' + nl.join(' || '));
  const line = `[${w}] ${label}: ${flags.length ? flags.join('\n    ') : 'ok'}`;
  fs.appendFileSync(`${OUT}/audit.log`, line + '\n');
  return opts.text ? line + '\n    TEXT: ' + r.text : line;
}
module.exports = { open, sleep, OUT, URL };
