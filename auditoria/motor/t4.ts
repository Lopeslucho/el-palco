import { advanceWeek, createCareer, userClub, clubDebtCap, ledgerIncome, ledgerExpense } from '/home/user/w-audit-motor/src/engine';
for (const tier of [4, 6] as const) for (const seed of [11, 3]) {
  const g = createCareer({ seed, tier });
  const u = userClub(g);
  const rows: string[] = [];
  let n = 0;
  while (!g.closing && !g.gameOver && n++ < 60) {
    advanceWeek(g, { auto: false });
    if (g.week % 6 === 0) rows.push(`w${g.week}:${Math.round(u.balance / 1000)}k`);
  }
  console.log(`tier${tier} seed${seed}`, rows.join(' '), 'cap', Math.round(clubDebtCap(u) / 1000), 'k gameOver', g.gameOver?.week ?? '-', 'inc', Math.round(ledgerIncome(u.ledger)/1000), 'exp', Math.round(ledgerExpense(u.ledger)/1000), JSON.stringify(Object.fromEntries(Object.entries(u.ledger).map(([k,v]) => [k, Math.round((v as number)/1000)]))));
}
