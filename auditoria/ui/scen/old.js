const g = E.createCareer({ seed: 787 });
for (let i = 0; i < 8; i++) E.advanceWeek(g, { auto: true });
const u = E.userClub(g);
delete g.soul; delete u.windowBudget; delete u.exitSuggestions; delete u.stadium.pitch; delete u.stadium.venues; delete u.stadium.gastro; delete u.stadium.shop;
delete u.manager.patience; delete u.manager.wage; delete g.dilemmaSeen; delete g.continentalCup; delete u.loanedOut; delete u.records;
for (const p of u.squad) { delete p.injury; delete p.loanCover; delete p.seasonsStarter; delete p.idol; }
for (const c of Object.values(g.clubs)) { delete c.rivalClubId; delete c.sportingRivalId; }
return JSON.parse(JSON.stringify(g));
