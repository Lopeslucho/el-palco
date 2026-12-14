import { mkCtx, step, createCareer } from './fuzz_lib';
import { createHash } from 'crypto';
const run=(seed:number,tier:number)=>{const g:any=createCareer({seed,tier} as any);const c=mkCtx(g,seed,tier);let n=0;while(!g.gameOver&&g.season<4&&n++<2000)step(c);return createHash('md5').update(JSON.stringify(g)).digest('hex')+':'+g.season+':'+g.week;};
let bad=0;
for(const t of [6,4,2,1]) for(let s=1;s<=5;s++){const a=run(s,t),b=run(s,t); if(a!==b){bad++;console.log('NONDET',s,t,a,b);}}
console.log('det2 done bad',bad);
