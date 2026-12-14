# NOTAS MOTOR B4 (temporal, se borra antes de main)

## Hecho (commits c54a4ac contrato de UI, b25d429 wip)
- Contrato de UI: `MatchResult.capacity?` / `demand?`, `SOLD_OUT.share = 0.98`, `soldOutInfo(r)` / `isSoldOut(r)`; llenados en liga,
  clásico y copa/play-off de local. `Attendance.demand`.
- winStreak / winlessRun en util.ts (antes en dilemmas.ts).
- tiers.config.ts: `ATTENDANCE_LIVE` FINAL: curva [30,0.8],[45,1],[65,1],[80,1.1]; racha +8/+12/+15 % (2/3/4+ victorias), sin ganar
  −6/−8/−10 % (3/4/5); recta final 12 fechas, zona N1 top 4 / N2–N6 top 6, pelea si gap <= max(2, 0.25 × fechas que quedan),
  pelea +18 %, mitad −12 %, descenso −12 %; topes 0.75–1.4. `SHOP_MOMENT` (+15 % Top4 o racha 3+, tope +25 %, −10 %).
  `MERCH_SELLOUT` (top 4 / racha 3, boost 0.2, tope 0.5). `OCCUPANCY_SCENARIOS` con streak/stretch.
- economy.ts: interpolate, approvalAttendance, streakDemand, stretchDemand, liveDemandFactor, leagueDemand/leagueAttendance(club, live),
  classicAttendance(club, cup, live) (max(1, live)), cupAttendance con curva, merchAnnual(club, moment) + shopFactor + merchBoost,
  weeklyRecurring(..., shopMoment).
- furor.ts (exportado): stretchStatuses / stretchStatusOf / liveDemandOf / shopMoment...; conectado en season.ts (playLeague con la tabla
  previa a la fecha; semana con shopMoment; borra merchBoost al empezar temporada).
- selectors: getOccupancyScenarios = promedio temporada (26/38 con racha típica + 12/38 con racha × recta final); fanMood con la curva.
- dilemmas.ts: 'camisetas-agotadas' (exito, INSTITUCIONAL, needs key; A tanda extra 0,4 % + merchBoost 0,2 + aprob +1; B edición
  limitada +0,5 % aprob −4; C esperar (equilibrada) 0,1 % aprob −1). Efecto `merchBoost`. migrate.ts valida merchBoost.
- Suite completa en verde con todo esto: 185/185 (antes de tests nuevos).

## Calibración (sustituto, 40 semillas por división, scratch-b4/sur.js + rec.ts)
- Base reproducida: Top4 61,0/60,4/60,4 %, Mid 59,8/59,9/60,1 % (N6/N4/N2).
- Elegido (dentro de los rangos): Top4 65,9/65,3/65,6 %, pico 93/89/88 %, agotado 2,2/1,3/1,4 % de los partidos; Mid 58,7/59,0/59,1 %;
  asistencia de liga +0,29/+0,35/−0,09 %. El máximo posible dentro de los rangos es ~66 % (grid3.js): Top4 solo tiene racha de 2+ en
  25–29 % de sus partidos de local, 3+ en 14–15 %, y la recta final es 31 % de los partidos. Aprobación media en partidos: Top4 ~54.
- Propuesta mínima extra (medida con el sustituto): tabla viva toda la temporada desde la fecha 6 (Top 4 +20 %, mitad −4 %, descenso
  −10 %) → Top4 ~68,6–70,5 %, Mid ~58,3–59,2 %. Ver grid2.js.

## Scripts
- scratch-b4/run2.ts (plantilla; run_old.ts / run_new.ts salen con sed: __ENGINE__ y __TAG__), rec.ts, sur.js, grid*.js, decomp.js.
- Scratch real: /tmp/claude-0/s/262312946873/scratchpad/b4/.

## Próximo paso
1. Diagnóstico completo 150 semillas viejo vs nuevo (run_old.ts / run_new.ts, 4 procesos) y tabla Antes/Después (analizador nuevo).
2. Medir abonos N6 0/10/20 % y gastronomía/tienda (venueProjection N6/N4 + tienda con momento).
3. Tests src/tests/asistenciaFuror.test.ts.
4. Docs CLAUDE.md / RESUMEN.md; tsc / test / build; commit final; borrar NOTAS y scratch-b4 NO (lo hace el coordinador).
