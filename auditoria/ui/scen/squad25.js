const g = E.createCareer({ seed: 780 });
for (let i = 0; i < 4; i++) E.advanceWeek(g, { auto: true });
const u = E.userClub(g);
while (u.squad.length < 25) { const c = structuredClone(u.squad[u.squad.length - 1]); c.id = 90000 + u.squad.length; c.name = 'X. Extra' + u.squad.length; u.squad.push(c); }
return g;
