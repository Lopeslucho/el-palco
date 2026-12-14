# NOTAS MOTOR B4 (temporal, se borra antes de main)

## Hecho
- c54a4ac: contrato de UI. `MatchResult.capacity?` / `demand?` (types.ts), `SOLD_OUT.share = 0.98` (tiers.config.ts),
  `soldOutInfo(r)` / `isSoldOut(r)` (selectors.ts). `Attendance.demand` en economy.ts; season.ts llena capacity/demand en
  liga, clásico y copa/play-off de local. soul.ts (homenaje) con demand = capacidad.
- winStreak / winlessRun movidos de dilemmas.ts a util.ts.
- tiers.config.ts: `ATTENDANCE_LIVE` (curva de aprobación [30,0.8],[45,1],[65,1],[80,1.1]; racha +6/+10/+13/+15 % con
  2/3/4/5 victorias; sin ganar −6/−8/−10 % con 3/4/5; recta final 12 fechas, zona N1 top4 / N2–N6 top6, gap max(3, 0.5×quedan),
  pelea +15 %, mitad −7 %, descenso −10 %; topes 0.8–1.35) y `SHOP_MOMENT` (+15 % Top4 / racha 3+, tope +25 %, −10 % abajo/3 sin ganar).
- economy.ts: `interpolate`, `approvalAttendance`, `streakDemand`, `stretchDemand`, `liveDemandFactor`; leagueDemand/leagueAttendance(club, live),
  classicAttendance(club, cup, live) con max(1, live); cupAttendance con la curva; merchAnnual(club, moment) con `shopFactor` y `merchBoost`;
  weeklyRecurring(club, week, weeks, shopMoment). types.ts: `Club.merchBoost?`.
- furor.ts nuevo (sin conectar todavía): leagueMatchday, inFinalStretch, fightZone, fightGap, stretchStatusFrom, stretchStatuses,
  stretchStatusOf, liveDemandOf, shopMomentFrom, shopMoment.

## Calibración
- Línea de base (main 91f2a90, bot competente, semillas 1–150): ocupación Top4/Mid ≈ 61/60 % (N6), 60.7/59.4 (N4), 60.7/60.5 (N2).
  Aprobación en partidos: Top4 ≈ 54, Mid ≈ 50 (la curva casi no separa). IA: 83 % de los partidos con aprobación 45–64.
- Estimación a mano con los rangos pedidos: Top4 ≈ 66–68 % (el 70–78 % parece fuera de alcance) — falta medir.
- Scripts: scratch-b4/ (copias de diag/run.ts, analyze.js, a2.js, tab.js, apprhist.ts). Scratch real en
  /tmp/claude-0/s/262312946873/scratchpad/b4/.

## Próximo paso
1. Conectar furor.ts en season.ts (playLeague: stretchStatuses por división antes de la fecha + liveDemandFactor;
   semana: weeklyRecurring con shopMoment; inicio de temporada: borrar merchBoost). Exportar furor en index.ts.
2. Escenarios de Taquilla (getOccupancyScenarios) con racha/recta final; fanMood con approvalAttendance.
3. Dilema 'camisetas-agotadas' (exito, INSTITUCIONAL, efecto merchBoost) + migración de merchBoost.
4. Sustituto de repetición (registro por partido de local) + grid; confirmar con sims completas (4 procesos, 30–40 semillas; 150 al final).
5. Tests src/tests/asistenciaFuror.test.ts; docs CLAUDE.md/RESUMEN.md; tsc/test/build; commit final.
