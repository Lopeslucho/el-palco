const g = E.createCareer({ seed: 784 });
for (let i = 0; i < 6; i++) E.advanceWeek(g, { auto: true });
const u = E.userClub(g);
u.balance = -E.TIERS[u.tier].annualRevenue * 0.6;
for (let i = 0; i < 6 && !g.gameOver; i++) E.advanceWeek(g, { auto: true });
return g;
