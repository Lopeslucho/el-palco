import { createCareer, takeLoan, userClub, advanceWeek } from '/home/user/w-audit-motor/src/engine';
const g = createCareer({ seed: 3, tier: 4 });
console.log(takeLoan(g, NaN).message, 'balance', userClub(g).balance, 'loans', JSON.stringify(userClub(g).loans));
advanceWeek(g, { auto: true });
console.log('after week balance', userClub(g).balance, 'adminWeeksLeft', userClub(g).adminWeeksLeft);
