const path = process.argv[2]!;
(async () => {
const E: any = await import(`${path}/src/engine/index`);
for (const seed of [2, 1]) {
  const g = E.createCareer({ seed, tier: 6 });
  const u = E.userClub(g);
  const out: string[] = [];
  for (const d of [0, 0.1, 0.2, 0.25]) {
    const s = E.getPricingSimulation(g, 1, d);
    const season = (approval: number) => { const club = { ...u, pricing: { p: 1, d }, approval, seasonTickets: s.seasonTicketHolders }; const m = E.matchIncome(club, E.leagueAttendance(club)); return Math.round(s.seasonTicketCash + 19 * (m.gate + m.hospitality)); };
    out.push(`d ${d * 100}%: abonados ${s.seasonTicketHolders} caja hoy ${Math.round(s.seasonTicketCash)} temporada mala/media/arriba ${season(30)}/${season(55)}/${season(80)}`);
  }
  console.log(path.split('/').pop(), 'N6 seed', seed, '\n ' + out.join('\n '));
}
})();
