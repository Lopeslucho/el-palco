const g = E.createCareer({ seed: 782, tier: 2 });
const u = E.userClub(g);
g.ffpRestrictionSeason = g.season;
for (let i = 0; i < 5; i++) E.advanceWeek(g, { auto: true });
g.ffpRestrictionSeason = g.season;
return g;
