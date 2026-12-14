const fs=require('fs');const D='./';const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
for(const tier of [6,4,2]){let all=[];for(const f of fs.readdirSync(D)) if(f.startsWith(`raw_t${tier}_`)&&!f.includes('_1_3')) all=all.concat(JSON.parse(fs.readFileSync(f)));
 for(const [gn,fn] of [['top4',p=>p<=4],['mid',p=>p>=8&&p<=12]]){const rs=all.filter(r=>fn(r.position));
  const eu=rs.map(r=>r.matches.filter(m=>m.approval>=75).length/r.matches.length);
  const maxocc=Math.max(...rs.map(r=>Math.max(...r.matches.map(m=>m.occ))));
  console.log(tier,gn,'share matches euforia',mean(eu).toFixed(3),'seasons with any euforia match',rs.filter(r=>r.matches.some(m=>m.approval>=75)).length,'/',rs.length,'maxocc',maxocc.toFixed(3));
  for(const i of [0,1,2]){const x=rs.filter(r=>r.idx===i);if(x.length)console.log('  idx',i,'n',x.length,'fan/cap',mean(x.map(r=>r.startFan/r.startCap)).toFixed(3),'occ',mean(x.map(r=>mean(r.matches.map(m=>m.occ)))).toFixed(3),'nonclassic',mean(x.map(r=>mean(r.matches.filter(m=>!m.classic).map(m=>m.occ)))).toFixed(3),'rep',mean(x.map(r=>r.startReputation)).toFixed(2));}
  const cl=rs.flatMap(r=>r.matches.filter(m=>m.classic).map(m=>m.occ));console.log('  classic matches',cl.length,'mean occ',cl.length?mean(cl).toFixed(3):'-');
  const pres=rs.map(r=>r.matches.length);}
}
