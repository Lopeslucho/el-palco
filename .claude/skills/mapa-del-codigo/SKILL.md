---
name: mapa-del-codigo
description: Mapa de archivos y funciones de Chairman XI (motor, UI y tests), con herramientas y atajos de trabajo. Usar al empezar una tarea de código para ubicar dónde tocar sin explorar el repo a ciegas.
---

# Mapa del código (Chairman XI)

Si un archivo nuevo no figura acá, agregalo al cerrar la tarea (una línea).

## Motor (`src/engine/`, TypeScript puro)

- `types.ts`: tipos de `Game`, `Club`, `Player`, `Manager`, decisiones, contrato de quiebra y rescates (`SolvencyForecast`, `RescueOption`).
- `tiers.config.ts`: TODAS las constantes de balance (`TIERS`, `ECONOMY`, `CALENDAR`, `FFP`, `CONTINENTAL`, `APPROVAL`, `INJURIES`, `PITCH`, `VENUES`, `ATTENDANCE_LIVE`, `RESCUE`, `SOLVENCY`…).
- `season.ts`: punto de entrada que re-exporta los módulos `season*.ts` (los imports externos no cambian).
- `seasonSetup.ts`: `createCareer`, `assignAiProfiles`, `startSeason`, `contractTerms`, preparación de pretemporada.
- `seasonWeek.ts`: `advanceWeek` y la simulación semanal (liga, copa, playoffs, administración, `replaceManager`).
- `seasonClosing.ts`: cierre de temporada (`advanceClosing`, `transition`, `applyFfp`, `convergeFanbase`, `confirmPricing`, `confirmDirective`).
- `seasonActions.ts`: acciones del presidente (`takeLoan`, `setPricing`, `fireManager`, `applyRescue`…; devuelven `ActionResult`), `skipToMatchday1`, `resolveDecision`, `advanceSeason`.
- `economy.ts`: demanda, precios, abonos, hinchada, consumo, `clubDebtCap`, ingresos por partido.
- `expansion.ts`: ampliaciones de tribunas (cotización, inicio, fin, tribuna temporal, IA; `EXPANSION`).
- `sponsorPoach.ts`: oferta de otro sponsor al ir bien (A/B/C), consecuencias y cláusula de descenso (`SPONSOR_POACH`).
- `furor.ts`: recta final, zona de pelea, furor y momento de la tienda.
- `rescue.ts`: `getSolvencyForecast`, ánimo, opciones y aplicación de rescates.
- `readiness.ts`: Fase 4 (Estado del equipo, impacto de opciones, curso y estilo; constantes `READINESS`).
- `selectors.ts`: lo que lee la UI (`getUrgentDecisions`, `getFanCapBreakdown`, `getPricingSimulation`, `getOccupancyScenarios`…). La UI nunca recalcula fórmulas.
- `match.ts`: `simulateMatch`, deltas de moral/forma/táctica/físico, penales, lesiones.
- `transfers.ts`: valuación de mercado, pedidos del DT (`buildProposal`), ofertas (`generateBid`), `windowEnd`.
- `pedidoDt.ts`: textos y costos de pedidos, sugerencia de salida. `loans.ts`: cesiones salientes. `managerMarket.ts`: mercado de DTs e interino. `initialManager.ts`: primer DT.
- `facilities.ts`: Bloque 5 · instalaciones (centro de entrenamiento, área médica, museo, estacionamiento): `getFacilityQuotes`, `upgradeFacility`, `developmentCoachOf`; constantes `FACILITIES`, helpers de efecto en `economy.ts` (`museumWeekly`, `parkingFactor`, `medicalWeeks`…). UI: `club/Facilities.tsx`. Test: `instalaciones`.
- `cityCampaign.ts`: campaña en la ciudad con 3 tipos (`startCityCampaign`, `getCityCampaignQuotes`, avance semanal `cityCampaignWeek`; constantes `CITY_CAMPAIGN`, renglón `campaign`; test `campanaTipos`). `promise.ts`: promesa pública (`makePromise`, `getPromiseOptions`, `settlePromise` desde `beginClosing`; constantes `PROMISE`). Hinchas por partido: `applyFanMatch` en `economy.ts` (`FAN_MATCH`), llamado desde `playLeague`. Test: `hinchasCampanaPromesa`.
- `promotion.ts`: premio por ascenso, euforia, bono del sponsor, moral y descuento de sueldo de los ascendidos (`PROMOTION_PRIZE`, `PROMOTION_BENEFITS`).
- `exigencias.ts`: exigencias del recién ascendido (expectativa de la hinchada, brecha salarial contra la división nueva, moral y aumentos al renovar; `EXIGENCIAS`). `sponsorForma.ts`: sponsor de camiseta según la temporada anterior (`SPONSOR_FORM`, `Club.lastSeason`).
- `renewalOptions.ts` (5 opciones de renovación y `getRenewalOptions`) y `reventa.ts` (reventa de ventas del usuario). Test: `masOpcionesMercado`.
- `mercadoVivo.ts`: Fase 3 del Bloque 5 (tandas del DT, ofertas por necesidad, contraoferta, tope de titulares, compensaciones IA en N6–N5; `MERCADO_VIVO`).
- `agenda.ts`: agenda semanal del presidente (`getAgenda`, `doAgenda`, ganchos `agendaOffer` y `agendaMatch`; constantes `AGENDA`, renglón `agenda`; test `agenda`).
- `objective.ts`: `getSeasonObjective` (meta, puesto, estado y qué está en juego al cierre; puro).
- `load.ts` (cuentas del cansancio por jugador: penalidad, suma, recuperación, riesgo) y `rotation.ts` (`matchXI`, `benchXI`, pedido al DT `setRotation`/`getRotationInfo`, decisión de Copa `offerCupLineup`; constantes `LOAD`). `usualXI` (`players.ts`) = titular habitual sin cansancio. Test: `cansancio`. Medición: `auditoria/m4-cansancio/medir.ts`.
- `lateGame.ts`: contrapesos del juego tardío (racha de títulos `titleHeat`, rivales que reaccionan `rivalBoost`/`rivalWageFactor`, `lateRaise`, `managerAsk`, `titleMissPenalty`, cantera de élite `academyMax`, `relegationBleed`; constantes `LATE_GAME`). Test: `contrapesos`. Se engancha con una línea en `transfers.ts` (`renewalWage`), `economy.ts` (`repriceManagerWage`, `worksQuote`), `players.ts` (`youthPlayer`), `ai.ts`, `exigencias.ts` (`lateMoraleDrag`) y `seasonClosing.ts`.
- `ai.ts`: gestión de los clubes IA (`aiBuild`: obras de comercio e instalaciones con excedente, `aiManageSquad`/`trimSquad`: plantel sin tamaño fijo; constantes `AI_BUILD` y `AI_SQUAD`). `closing.ts`: renovaciones, cantera. `ffp.ts`, `continental.ts`.
- `dilemmas.ts`: punto de entrada que re-exporta `dilemma*.ts`.
- `dilemmaTypes.ts`: tipos, `opt`, `inLeague`, `semifinalAhead`; `dilemmaDataA.ts` y `dilemmaDataB.ts`: las 50 plantillas generales; `dilemmaDataC.ts`: las 14 de club chico (N6–N5); `dilemmaLogic.ts`: `DILEMMAS`, ritmo por división (`dilemmaPace`), selección, creación y resolución. Test: `dilemasClubChico`.
- `soul.ts` (clásicos, ídolos, premios, robo de DT), `soulRng.ts`.
- `textgen.ts`: `expand(grammar, origin, rng, vars)`, generador de textos con `#regla#` y `{var}` (puro, con tope de recursión). `pressTexts.ts`: gramáticas de las columnas y la crónica, nombres y medios inventados.
- `story.ts`: historia de la temporada (`startStory` en `startSeason`, `storyWeek`, `resolveStory` en `beginClosing`, selector `getSeasonStory`, `clubFoundedYear`; constantes `SOUL.story`).
- `press.ts`: periodista (`pressJournalist`, `pressWeek` cada 5–6 fechas), memoria `g.soul.memory` (`remember`, `decisionMemo`, `noteClassic`, `noteManager`) y `buildChronicle` (crónica con `extra?: string[]`; constantes `SOUL.press`).
- `players.ts` (generación, XI, `effectiveOvr`), `valuation.ts`, `timeline.ts` (partido en vivo), `achievements.ts`, `clubs.catalog.ts` (120 clubes reales), `migrate.ts` (partidas viejas), `rng.ts`, `util.ts` (`fmtMoney`, `userClub`, `addNews`, `addDecision`, rachas).

## UI (`src/ui/`, React)

- `App.tsx` arma el shell; `kit.tsx` componentes base y `COLORS`; `storage.ts` guardado/JSON/Gist.
- `club/Campaign.tsx` (campaña en la ciudad, 3 tipos), `club/Agenda.tsx` (subpantalla Agenda de la semana) y `club/agendaView.ts` (casilla Pendientes / Agenda, lógica pura; test `ui-agenda`), `guide/PromiseStory.tsx` (promesa y historia), `closing/Chronicle.tsx` (crónica).
- `shell/` (Header, BottomNav, PrimaryAction, NewsDrawer, Settings, StartScreen, GameOver), `tabs/` (las 5 pestañas), `decisions/` (DecisionCard con `CompactOptions`/`CompactList` para 4–5 opciones, DecisionFlow, `steps.tsx`, `flow.ts`, `impact.ts` línea de impacto), `club/` (`Expansion.tsx` pantalla Tribunas con las 4 ampliaciones y la obra en curso), `squad/` (incluye `ReadinessScreen.tsx`, Estado del equipo), `market/`, `finance/` (`format.ts` etiquetas de caja, `GateScreen.tsx` Taquilla por partido), `table/`, `match/` (partido en vivo), `closing/` (asistente de cierre), `guide/` (`tips.ts` consejos «Cómo funciona» y su lógica pura, `useGuide.ts`, `TipCard.tsx`, `Objective.tsx` línea/tarjeta/subpantalla del objetivo, `ClosingGate.tsx` consejo previo al cierre).

## Tests (`src/tests/`)

- Invariantes: `balance`, `economy`, `reglas`, `transfers`, `timeline`, `fase2a`, `fase3`. Bots en `bots.ts` (`BOTS.arbitrage`, `BOTS.zero`, `botSeason`, `netWorth`).
- IA con las mismas reglas: `iaConstruye`.
- Premios del Bloque 5 y Fase 5 de la auditoría: `premiosAscenso`.
- Exigencias tras el ascenso y sponsor según la temporada: `exigenciasAscenso`.
- Fase 3 del Bloque 5: `mercadoVivo` (mercado vivo y venta del DT).
- Fase 4 del Bloque 5: `rendimiento` (Estado del equipo e impacto de opciones).
- Fase 2 del Bloque 5: `canchaLlena` (ocupación, economía por puesto, taquilla por partido, ampliaciones, ascenso, extremos) y `sponsorPoach`.
- Tanda de mercado: `tandaMercado` (Inv6, plantel sin tope, A2/A6/A7/A8, U2, 5.2).
- Auditoría: `auditoriaFase3`, `auditoriaFase4`, `auditoriaFase6` (un test por punto del anexo).
- Realismo: `realismo` (motor de partidos vs fútbol inglés real; datos en `tests/data/futbolInglesReal.json`, se regeneran con `scripts/futbol-real.py` sobre un clon de openfootball/england).
- Siguiente paso (historia, periodista y crónica): `historiaPeriodistaCronica`.
- Medir pantallas con estados reales: `auditoria/pantallas/` (`estados.ts` + `medir.cjs` para elecciones, `estados-agenda.ts` + `medir-agenda.cjs` para agenda y campaña).
- Uno por bloque: `ui-opciones` (modo compacto de 4–5 opciones), `ui-bloque5-f2` (UI de la Fase 2 con datos falsos), `objetivo`, `guiaPrimerasVeces`, `abonos`, `asistenciaFuror`, `lesionesEstadio`, `dilemasContextuales`, `mercadoDt`, `pedidoDt`, `primerDt`, `quiebraAviso`, `rescates`, `ofertaUltimaSemana`…
- Ojo: cambiar cuánto consume `g.rng` mueve trayectorias y puede voltear invariantes de muestra chica (Inv6). Para azar nuevo usar `soulRng(g, etiqueta)` o `createRng(hashSeed(...))`.

## Atajos de trabajo

- Tests con salida corta: `npm run test:q` (solo puntos y fallas). Un archivo: `npx vitest run src/tests/<archivo>`.
- Auditorías: `npm run audit:muerto` (knip, código sin uso), `npm run audit:enredo` (fta-cli, archivos más enredados), `npm run test:cobertura` (cobertura del motor, ~4 min).
- Ejecutar TS suelto: `node_modules/.bin/jiti archivo.ts` (no hay tsx).
- Navegador para capturas: Playwright ya instalado (`require('playwright')`), 360×800 y 320×700.
- Agentes en worktrees propios (`git worktree add`), con `node_modules` enlazado al del repo principal.
