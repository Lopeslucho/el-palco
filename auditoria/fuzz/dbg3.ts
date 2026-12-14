import { createCareer, userClub, advanceWeek } from '/home/user/w-audit-fuzz/src/engine';
import { BOTS, botWeek } from '/home/user/w-audit-fuzz/src/tests/bots';
const g:any=createCareer({seed:1,tier:6});
let shown=0;
while(!g.gameOver && g.season<8 && shown<14){
  const u=userClub(g);
  if(u.squad.length>25){ shown++; console.log('S',g.season,'W',g.week,'squad',u.squad.length,'loanIn',u.squad.filter((p:any)=>p.loanFrom).length,'loanedOut',(u.loanedOut??[]).length,'youth',u.squad.filter((p:any)=>p.youth).length); }
  botWeek(g,BOTS.competent);
}
