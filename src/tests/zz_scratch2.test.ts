import { it } from 'vitest';
import { CALENDAR, userClub } from '../engine';
import { BOTS, botWeek, newBotCareer } from './bots';
it('apps', () => {
  for (const seed of [1221, 1, 2, 3]) {
    const g = newBotCareer({ seed });
    const initial = new Set(userClub(g).squad.map((p) => p.id));
    while (!g.gameOver && g.week !== CALENDAR.playoffFinal) botWeek(g, BOTS.competent);
    const pres = userClub(g).squad.filter((p) => initial.has(p.id) && !p.loanFrom);
    console.log('APPS', seed, pres.length, pres.reduce((s, p) => s + p.careerApps, 0), userClub(g).squad.length);
  }
});
