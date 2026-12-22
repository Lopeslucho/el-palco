# Progreso M4 · agenda (punto 1) y campaña por tipos (punto 4) — pausa 2026-12-22

Rama `claude/m4-agenda`, worktree `/home/user/w-m4-age`.

## Hecho
- `src/engine/agenda.ts` (12 acciones, `getAgenda`, `doAgenda`, `agendaOffer`, `agendaMatch`), ganchos en `seasonWeek.ts` (2 líneas + import) y `seasonSetup.ts` (oferta de la Sem 1), renglón `agenda`, `MemoryKind 'agenda'`, `migrate.ts`, `index.ts`.
- `cityCampaign.ts` con `barrios` / `cancha` / `marca`: `getCityCampaignQuotes`, `getCityCampaignQuote` (barrios), `startCityCampaign(g, kind)`; `campaignDemand`, `campaign.merch` y `Club.brandPull` en `economy.ts`.
- UI: solo la etiqueta `agenda` en `ui/finance/format.ts`.
- Tests `agenda.test.ts` y `campanaTipos.test.ts`; notas en `reglas-alma`, `reglas-economia` y `mapa-del-codigo`.

## Falta (nada más de diseño ni calibración)
1. Verificación final completa: `npm run test:q` (se cortó por la pausa, sin resultado) y `npm run build` (no corrido). `npx tsc --noEmit` pasaba.
2. Commit final en español e informe (≤ 350 palabras) al coordinador.
3. `RETOMAR.md` sin tocar (lo lleva el coordinador). Pantallas: otro agente (`claude/m4-ui`).

## Tests
- `agenda`, `campanaTipos`, `hinchasCampanaPromesa`: 35/35 en la última corrida. No se cambió ningún test existente. Sin fallas conocidas.

## Valores actuales
- `AGENDA`: perWeek 3, lastWeek 42, cooldown 4, relevantWeight 3, memoryKeep 3, homeEdge 2, gapOvr 2,5. Efectos: ver `tiers.config.ts` (bloque final).
- `CITY_CAMPAIGN` (N1→N6): barrios costShare 3 / 3,4 / 3,8 / 4,2 / 5 / 4,7 %, pull 0,02, maxFill 0,95, demandSwing [0,6 0,8 0,95 1,15 1,45]; cancha 0,85 / 0,95 / 1,2 / 1,48 / 1,7 / 1,55 %, pull 0,15; marca 1,75 / 1,45 / 1,28 / 1,05 / 0,85 / 1,18 %, camisetas 0,25, sponsor 0,08, mood [[3,1],[6,0,8],[10,0,5],[14,0,25]], ascenso 0,8, nuevo 0,25, racha 3 = +0,25, pesos 0,7 momento + 0,4 cancha, fillFrom 0,6, fillSpan 0,35.

## Medido (no repetir)
- Agenda, 125 temporadas pareadas (N6/N4/N2, semillas 1–21, 2 temporadas) contra no usarla:
  - siempre lo mejor (valor esperado sobre clon): puntos +1,42 ± 1,01; ingreso +1,20 ± 1,52 %; aprobación +2,43 ± 0,85. Metas cumplidas.
  - al azar: puntos +0,23 ± 1,06; ingreso −0,33 ± 1,40 %; aprobación −2,32 ± 0,83; confianza DT −8,5.
  - mejor acción: máximo 10,7 % de las semanas (juveniles); «nada» 37 %. Por apariciones: informe 46 %, juveniles 44 %, nota 38 %; casi nunca capitán, gastos y entradas (< 9 %).
- Probado antes: elegir con «oráculo» (ver el partido) y efectos más grandes daba +10,7 de aprobación y al azar −13 de confianza; de ahí los valores actuales.
- Campaña (6 divisiones × 10 semillas × 5 temporadas), Sem 5 / Sem 14: hay uno que se paga en ≤ 3: 84 % / 90 % (N5 Sem 5: 77 %, único < 80 %); mejor: cancha 48 / 39 %, marca 30 / 36 %, barrios 22 / 25 %; máximo por división 56–60 %; ninguno en menos de 1.
- Cotizado vs jugado (con y sin campaña): cancha 1,01; marca camisetas 1,02, sponsor +% exacto; barrios 1,14 (antes de butacas en obra + demandSwing: 2,5).

## Dudas
- «Ninguno se paga en menos de 1» con `cancha` (efecto de 8 semanas): se tomó recupero = 1 («en la temporada»), devuelve ≈ 1,2× el costo.
- «Mejor» = más ingreso por libra (barrios ×4 porque se repite y se desgasta).
- `barrios` sigue sin estar disponible al empezar la carrera (hinchada en el techo); ahí pagan `cancha` o `marca`.
- La otra rama toca `types.ts`, `tiers.config.ts`, `seasonWeek.ts`, `migrate.ts`, `index.ts`: lo de acá va en bloques propios.

Scripts de medición: `auditoria/m4-agenda/` (usan rutas del scratchpad en `run.sh` / `camprun.sh`; ejecutar con `node_modules/.bin/jiti`).
