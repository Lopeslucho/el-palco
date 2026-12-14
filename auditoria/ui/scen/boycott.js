const g = E.createCareer({ seed: 778 });
for (let i = 0; i < 8; i++) E.advanceWeek(g, { auto: true });
const u = E.userClub(g); u.approval = 8;
return g;
