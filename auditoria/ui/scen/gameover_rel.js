const g = E.createCareer({ seed: 785, squadOvr: 20 });
let n = 0;
while (!g.gameOver && !g.closing && n++ < 60) E.advanceWeek(g, { auto: true });
return g;
