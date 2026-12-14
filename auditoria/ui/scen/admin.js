const g = E.createCareer({ seed: 777 });
for (let i = 0; i < 4; i++) E.advanceWeek(g, { auto: true });
const u = E.userClub(g);
u.balance = -E.TIERS[u.tier].annualRevenue * 0.45;
E.advanceWeek(g, { auto: true });
return g;
