const g = E.createCareer({ seed: 781 });
const u = E.userClub(g);
u.squad = u.squad.slice(0, 16);
if (!u.squad.some(p => p.pos === 'POR')) u.squad[0].pos = 'POR';
return g;
