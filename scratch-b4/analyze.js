const fs=require('fs');const D='/tmp/claude-0/s/262312946873/scratchpad/diag/';
const WIS={6:700,5:3200,4:16000,3:65000,2:225000,1:750000};
const mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:NaN;
const mm=a=>a.length?[Math.min(...a),Math.max(...a)]:[NaN,NaN];
const grp={top4:p=>p>=1&&p<=4,mid:p=>p>=8&&p<=12};
const MAP={Taquilla:['gate'],Abonos:['seasonTickets'],Consumo:['hospitality'],Tienda:['merch'],Sponsor:['sponsor','naming'],TVfija:['tv'],TVmerito:['tvMerit'],Premios:['prizes'],Copa:['cup'],Continental:['continental'],managerIn:['managerIn']};
const INC=['tv','tvMerit','sponsor','merch','naming','seasonTickets','gate','hospitality','cup','prizes','transfersIn','continental','managerIn'];
const EXP=['wages','bonuses','infra','interest','transfersOut','signing','severance','loans','fines','works','course','managerOut'];
function metrics(L,tier,wf,bal){
  const g=k=>L[k]||0;const m={};
  for(const [n,ks] of Object.entries(MAP)) m['inc_'+n]=ks.reduce((s,k)=>s+g(k),0);
  m.inc_transfersIn=g('transfersIn');
  m.inc_opTotal=INC.filter(k=>k!=='transfersIn').reduce((s,k)=>s+g(k),0);
  const dt=WIS[tier]*0.2*(wf||1)*52;
  m.exp_wages=g('wages');m.exp_bonuses=g('bonuses');
  m.exp_DT=dt; m.exp_infraSinDT=g('infra')-dt; m.exp_works=g('works');m.exp_course=g('course');
  m.exp_interest=g('interest');m.exp_loans=g('loans');m.exp_fines=g('fines');m.exp_severance=g('severance');m.exp_managerOut=g('managerOut');
  m.exp_transfersOut=g('transfersOut');m.exp_signing=g('signing');
  m.exp_opTotal=EXP.filter(k=>!['transfersOut','signing'].includes(k)).reduce((s,k)=>s+g(k),0);
  m.opNet=m.inc_opTotal-m.exp_opTotal;
  m.opNetExSev=m.opNet+m.exp_severance;
  m.fullNet=INC.reduce((s,k)=>s+g(k),0)-EXP.reduce((s,k)=>s+g(k),0);
  m.balance=bal;
  return m;
}
const res={};
for(const tier of [6,4,2]){
  let all=[];for(const f of fs.readdirSync(D)) if(f.startsWith(`raw_t${tier}_`)&&f.endsWith('.json')&&!f.includes('_1_3')) all=all.concat(JSON.parse(fs.readFileSync(D+f)));
  res[tier]={nSeasons:all.length,seeds:new Set(all.map(r=>r.seed)).size,groups:{},ai:{}};
  const posDist={};for(const r of all) posDist[r.position]=(posDist[r.position]||0)+1;res[tier].posDist=posDist;
  for(const [gn,fn] of Object.entries(grp)){
    const rs=all.filter(r=>fn(r.position));
    const o={n:rs.length,seeds:new Set(rs.map(r=>r.seed)).size,meanPos:mean(rs.map(r=>r.position))};
    const occ=rs.map(r=>mean(r.matches.map(m=>m.occ)));
    const occNC=rs.map(r=>mean(r.matches.filter(m=>!m.classic).map(m=>m.occ)));
    const peak=rs.map(r=>Math.max(...r.matches.map(m=>m.occ)));
    o.occMean=mean(occ);o.occMM=mm(occ);o.occNoClassic=mean(occNC);o.peakMean=mean(peak);o.peakMM=mm(peak);
    o.homeMatches=mean(rs.map(r=>r.matches.length));o.classicMatches=mean(rs.map(r=>r.matches.filter(m=>m.classic).length));
    o.cap=mean(rs.map(r=>r.startCap));o.capMM=mm(rs.map(r=>r.startCap));o.fan=mean(rs.map(r=>r.startFan));o.fanMM=mm(rs.map(r=>r.startFan));
    o.attMean=mean(rs.map(r=>mean(r.matches.map(m=>m.att))));
    o.apprStart=mean(rs.map(r=>r.startApproval));o.apprMatch=mean(rs.map(r=>mean(r.matches.map(m=>m.approval))));o.apprEnd=mean(rs.map(r=>r.endApproval));
    o.rep=mean(rs.map(r=>r.startReputation));
    const ms=rs.map(r=>metrics(r.final.ledger,tier,r.managerWageFactor,r.final.balance));
    o.m={};o.mm={};for(const k of Object.keys(ms[0]||{})){const v=ms.map(x=>x[k]);o.m[k]=mean(v);o.mm[k]=mm(v);}
    const vs=rs.map(r=>metrics(r.verdict.ledger,tier,r.managerWageFactor,r.verdict.balance));
    o.verdictOpNet=mean(vs.map(x=>x.opNet));o.finalMinusVerdictOpNet=o.m.opNet-o.verdictOpNet;
    o.startBalance=mean(rs.map(r=>r.startBalance));
    o.venuesBuilt=rs.filter(r=>r.venues.catering>0||r.venues.shop>0||r.venues.pitchCare!=='estandar').length;
    o.capGrowth=mean(rs.map(r=>r.endCap-r.startCap));o.comfortDelta=mean(rs.map(r=>r.endComfort-r.comfort0));o.academyDelta=mean(rs.map(r=>r.endAcademy-r.academy0));
    o.promoted=rs.filter(r=>r.promoted).length;o.relegated=rs.filter(r=>r.relegated).length;
    o.negBalance=rs.filter(r=>r.final.balance<0).length;
    res[tier].groups[gn]=o;
    // AI
    const rows=[];for(const r of all){for(const [id,v] of Object.entries(r.finalAi)){ if(fn(v.position)) rows.push({v,occ:r.aiOcc[id]});}}
    const am=rows.map(x=>metrics(x.v.ledger,tier,1,x.v.balance));
    const a={n:rows.length,cap:mean(rows.map(x=>x.v.cap)),fan:mean(rows.map(x=>x.v.fan)),occMean:mean(rows.map(x=>x.occ.mean)),peak:mean(rows.map(x=>x.occ.peak)),m:{}};
    for(const k of Object.keys(am[0]||{}))a.m[k]=mean(am.map(x=>x[k]));
    res[tier].ai[gn]=a;
  }
}
fs.writeFileSync(D+'summary.json',JSON.stringify(res,null,1));
const f=x=>Math.round(x).toLocaleString('en-US').replace(/,/g,'.');
const pc=x=>(100*x).toFixed(1)+'%';
for(const tier of [6,4,2]){
  const R=res[tier];console.log(`\n== N${tier} seasons=${R.nSeasons} seeds=${R.seeds} posDist=${JSON.stringify(R.posDist)}`);
  const T=R.groups.top4,M=R.groups.mid;
  const rows=[['n seasons',T.n,M.n],['occ mean',pc(T.occMean)+' '+T.occMM.map(pc).join('-'),pc(M.occMean)+' '+M.occMM.map(pc).join('-')],['occ no-classic',pc(T.occNoClassic),pc(M.occNoClassic)],['peak',pc(T.peakMean)+' '+T.peakMM.map(pc).join('-'),pc(M.peakMean)+' '+M.peakMM.map(pc).join('-')],
  ['cap',f(T.cap),f(M.cap)],['fan',f(T.fan),f(M.fan)],['avg att',f(T.attMean),f(M.attMean)],['appr start/match/end',[T.apprStart,T.apprMatch,T.apprEnd].map(f).join('/'),[M.apprStart,M.apprMatch,M.apprEnd].map(f).join('/')],['rep',T.rep.toFixed(2),M.rep.toFixed(2)]];
  for(const k of Object.keys(T.m)) rows.push([k,f(T.m[k])+' ['+T.mm[k].map(f).join(',')+']',f(M.m[k])+' ['+M.mm[k].map(f).join(',')+']']);
  rows.push(['startBalance',f(T.startBalance),f(M.startBalance)],['final-verdict opNet',f(T.finalMinusVerdictOpNet),f(M.finalMinusVerdictOpNet)],['venuesBuilt',T.venuesBuilt,M.venuesBuilt],['capGrowth',f(T.capGrowth),f(M.capGrowth)],['comfortDelta',T.comfortDelta.toFixed(3),M.comfortDelta.toFixed(3)],['academyDelta',T.academyDelta.toFixed(2),M.academyDelta.toFixed(2)],['promoted/relegated',T.promoted+'/'+T.relegated,M.promoted+'/'+M.relegated],['negBalance',T.negBalance,M.negBalance]);
  for(const r of rows)console.log(r.join(' | '));
  console.log('AI:');for(const gn of ['top4','mid']){const a=R.ai[gn];console.log(gn,'n',a.n,'cap',f(a.cap),'fan',f(a.fan),'occ',pc(a.occMean),'peak',pc(a.peak),Object.entries(a.m).map(([k,v])=>k+'='+f(v)).join(' '));}
}
