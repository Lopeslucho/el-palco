const g = E.createCareer({ seed: 779 });
for (let i = 0; i < 6; i++) E.advanceWeek(g, { auto: true });
const u = E.userClub(g);
for (const p of u.squad) if (p.pos === 'POR') p.injury = 6;
return g;
