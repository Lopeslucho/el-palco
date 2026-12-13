import { createCareer, advanceWeek, userClub, ledgerIncome, ledgerExpense } from '/home/user/w-audit-fuzz/src/engine';
const g:any=createCareer({seed:1,tier:4});
let found=0;
while(g.season<3 && found<6){
  const pre:any={}; for(const c of Object.values(g.clubs) as any[]) pre[c.id]={b:c.balance,l:{...c.ledger},sq:c.squad.length,t:c.tier};
  const w=g.week, s=g.season;
  advanceWeek(g,{auto:true});
  if(g.season!==s) continue;
  for(const c of Object.values(g.clubs) as any[]){
    const dB=c.balance-pre[c.id].b; const dL=(ledgerIncome(c.ledger)-ledgerExpense(c.ledger))-(ledgerIncome({...pre[c.id].l} as any)-ledgerExpense({...pre[c.id].l} as any));
    if(Math.abs(dB-dL)>1){found++; const keys:any={}; for(const k of Object.keys(c.ledger)) { const d=(c.ledger[k]??0)-(pre[c.id].l[k]??0); if(d) keys[k]=Math.round(d);} console.log('S',s,'W',w,c.id,'dB',Math.round(dB),'dL',Math.round(dL),'sq',pre[c.id].sq,'->',c.squad.length,keys);}
  }
}
