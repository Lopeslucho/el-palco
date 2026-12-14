const g = E.createCareer({ seed: 782, tier: 2 });
const u = E.userClub(g);
u.ffpRestrictionSeason = g.season;
for (let i = 0; i < 5; i++) E.advanceWeek(g, { auto: true });
u.ffpRestrictionSeason = g.season;
return g;
