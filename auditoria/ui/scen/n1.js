const g = E.createCareer({ seed: 783, tier: 1 });
for (let i = 0; i < 14; i++) E.advanceWeek(g, { auto: true });
return g;
