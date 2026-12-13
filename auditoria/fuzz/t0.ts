import { createCareer, advanceWeek, userClub } from '/home/user/w-audit-fuzz/src/engine';
import { BOTS, botSeason } from '/home/user/w-audit-fuzz/src/tests/bots';
const t=Date.now();
const g=createCareer({seed:1,tier:4});
for(let i=0;i<3;i++) botSeason(g,BOTS.competent);
console.log(g.season, userClub(g).tier, userClub(g).balance, Date.now()-t,'ms');
