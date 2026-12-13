const L = require('./lib'); const fs=require('fs');
(async () => {
  const S = await L.open({ state: 'a' });
  const p = S.page;
  await p.goto(L.URL); await L.sleep(1000);
  const open = async()=>{ await p.locator('button[aria-label="Ajustes"]').click(); await L.sleep(400); };
  await open();
  await S.btn('Guardar ahora'); console.log(await S.audit('guardar', {text:false})); console.log((await p.locator('[role=status]').allInnerTexts()));
  const [dl] = await Promise.all([p.waitForEvent('download'), S.btn('Exportar JSON')]);
  const f = L.OUT + '/export.json'; await dl.saveAs(f); console.log('download', dl.suggestedFilename(), fs.statSync(f).size);
  console.log((await p.locator('[role=status]').allInnerTexts()));
  // roundtrip compare
  const g0 = await S.game();
  const ex = JSON.parse(fs.readFileSync(f,'utf8'));
  console.log('export==saved', JSON.stringify(ex)===JSON.stringify(g0));
  // import bad file
  fs.writeFileSync(L.OUT+'/bad.json','{"foo":1}');
  await p.setInputFiles('input[type=file]', L.OUT+'/bad.json'); await L.sleep(500);
  console.log(await p.locator('[role=alert]').allInnerTexts());
  fs.writeFileSync(L.OUT+'/bad2.json','not json');
  await p.setInputFiles('input[type=file]', L.OUT+'/bad2.json'); await L.sleep(500);
  console.log(await p.locator('[role=alert]').allInnerTexts());
  await p.setInputFiles('input[type=file]', f); await L.sleep(800);
  const g1 = await S.game();
  console.log('import roundtrip identical', JSON.stringify(g1)===JSON.stringify(g0), 'overlay closed', await p.locator('[role=dialog]').count());
  console.log(await p.locator('[role=status]').allInnerTexts());
  // speed
  await open(); await p.locator('[role=radio]', {hasText:'Instantáneo'}).click(); await L.sleep(200);
  console.log(await p.evaluate(()=>localStorage.getItem('chairman-xi:speed:v1')));
  // Gist screen
  await S.btn('Respaldo en GitHub'); await L.sleep(400); console.log(await S.audit('gist', {text:true})); await S.shot('gist');
  await S.btn('Ajustes'); 
  await S.btn('Nueva carrera'); await L.sleep(300); console.log(await S.audit('reset confirm', {text:false}));
  await S.btn('Cancelar'); await L.sleep(300);
  console.log('dialogs', await p.locator('[role=dialog]').count());
  await S.close();
})();
