import * as E from '/home/user/w-audit-fuzz/src/engine';
import { mkCtx, step, createCareer, userClub } from './fuzz_lib';
const seed=Number(process.argv[3]), tier=Number(process.argv[4]); 
const g:any=createCareer({seed,tier} as any); const ctx=mkCtx(g,seed,tier); ctx.tame = seed%3!==0; (ctx as any).hybrid = seed%2===0||seed%3!==0;
let n=0;
while(!g.gameOver && n++<4000){
  const before = g.decisions.filter((d:any)=>d.kind==='bid').map((d:any)=>d.bid.playerId);
  const u=userClub(g);
  const inSquadBefore = new Set(u.squad.map((p:any)=>p.id));
  const trailLen=ctx.trail.length;
  step(ctx);
  const u2=userClub(g);
  for(const d of g.decisions) if(d.kind==='bid' && !u2.squad.some((p:any)=>p.id===d.bid.playerId)){
    const id=d.bid.playerId; 
    const where=Object.values(g.clubs).filter((c:any)=>c.squad.some((p:any)=>p.id===id)||(c.loanedOut??[]).some((p:any)=>p.id===id)).map((c:any)=>c.id+(c.squad.some((p:any)=>p.id===id)?'.squad':'.loanedOut'));
    console.log('STALE BID', 'S',g.season,'W',g.week,'id',id,'where',where,'bid id',d.id,'expires',d.expires,'wasInSquadBefore',inSquadBefore.has(id), 'trail', ctx.trail.slice(-8).join(' ; '));
    process.exit(0);
  }
}
console.log('none');
