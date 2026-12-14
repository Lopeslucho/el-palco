const L = require('./lib');
(async () => {
  for (const nm of ['gameover_admin','gameover_rel']) {
  const S = await L.open({ state: 'inj-'+nm, w:+process.argv[2]||360, h:+process.argv[3]||800 });
  const p = S.page; await p.goto(L.URL); await L.sleep(1000);
  console.log(await S.audit(nm, {text:false})); 
  console.log(await S.btns());
  const sub = p.locator('main[data-view=gameover] button');
  const n = await sub.count(); console.log('gameover buttons', await sub.allInnerTexts());
  for (let i=0;i<n;i++){ const t=(await sub.nth(i).innerText()).replace(/\s+/g,' '); if(/Nueva carrera/.test(t)) continue; await sub.nth(i).click(); await L.sleep(400); console.log(await S.audit(nm+' > '+t.slice(0,30), {text:false})); await p.keyboard.press('Escape'); await L.sleep(300);}
  await p.locator('main[data-view=gameover] button',{hasText:'Nueva carrera'}).click(); await L.sleep(500);
  console.log('after restart', (await S.txt()).slice(0,120), await p.evaluate(()=>localStorage.getItem('chairman-xi:partida:v1')));
  await S.close();
  }
})();
