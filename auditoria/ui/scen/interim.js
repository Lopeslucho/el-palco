const g = E.createCareer({ seed: 786 });
for (let i = 0; i < 6; i++) E.advanceWeek(g, { auto: true });
const r = E.fireManager(g);
let n = 0; let last;
while (n++ < 10) { last = E.advanceWeek(g); if (last.blocked) break; }
return g;
