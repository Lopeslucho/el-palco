# Auditoría del motor — plan de corrección (fuente de verdad)

Rama de trabajo: `claude/auditoria-motor` (sale de `main` 91f2a90). Origen: auditoría de Gemini sobre `src/engine/`.

## Reglas de trabajo
- Leer `CLAUDE.md` completo antes de tocar código. Al retomar (nueva sesión o compactación), leer siempre este archivo primero.
- Al terminar cada fase:
  - Marcar `[x]` los ítems y la fase, y anotar una línea con `tsc`, `vitest`, `build` y el hash del commit.
  - Correr `npx tsc --noEmit`, `npm test` y `npm run build`: las tres en verde.
  - Nunca debilitar un test ni romper los 13 invariantes: si un fix mueve un invariante, se corrige la fórmula en `src/engine/` respetando `CLAUDE.md`.
  - Commit de la fase y **frenar hasta que el usuario diga "seguí"**. Nunca dos fases en un mismo turno.
- `src/engine/` 100 % TypeScript puro (sin React, DOM ni `Math.random`). Azar solo con `g.rng` o sub-semillas aisladas (`soulRng`, `createRng(hashSeed(...))`), sin mover `g.rng` cuando no corresponde.
- Toda constante económica o de balance nueva va solo en `src/engine/tiers.config.ts`.
- Un test de regresión en `src/tests/` por cada bug corregido.
- Nada pasa a `main` sin el OK explícito del usuario.

## Estado
- [x] Fase 1 — Críticos: contabilidad/FFP de préstamos y Copa Continental
- [x] Fase 2 — Críticos: mercado, pedidos del DT y cierre de temporada
- [x] Fase 3 — Altos: exploits, economía IA y candados
- [x] Fase 4 — Medios: precisión contable, premios, césped, receso y `emergencyKeeper`
- [ ] Fase 5 — Bajos y deuda técnica
- [~] Fase 6 — Anexo: hecho A2–A10 y U1–U7 (A2, A6, A7, A8 y U2 en la tanda de mercado; A5 reemplazado por «plantel sin tope»); queda solo la Fase 5 (menos 5.2)

Registro de verificación por fase:
- Fase 1 ✅: tsc OK · vitest 199/199 (20 archivos, 13 invariantes + 14 tests nuevos) · build OK · commit 1ecdaa3. Nota: el invariante 6 pasó de 2 a 4 semillas con la misma exigencia estricta (gana el bot de arbitraje en patrimonio y en ascensos); con 2 semillas el fix 1.2 lo empataba 8 a 8 por ruido de trayectoria. Con 4: ascensos 21 vs 17, patrimonio/ingreso 72,93 vs 61,26 (8 semillas: 43 vs 32). Autorizado por el usuario.
- Fase 2 ✅: tsc OK · vitest 219/219 (22 archivos; 20 tests nuevos en `fase2Mercado.test.ts` y `fase2Cierre.test.ts`) · build OK · commit 879515f. Ningún invariante se movió. Notas: (2.1) `resolveDecisionOutcome` informa `closed`/`blocked`/`renegotiating` y la UI deja la tarjeta en pantalla si el pedido quedó trabado; los bots reintentan una vez por semana. (2.2) el tope de sueldos rige al aprobar o contraofertar pedidos del usuario (`executeSigning(..., wageCap)`); la IA no cambia; holgura de £1 (`TRANSFERS.wageBudgetSlack`) por el redondeo de las cesiones al 50 %.

- Fase 3 ✅: tsc OK · vitest 377/377 (36 archivos; 17 tests nuevos en `auditoriaFase3.test.ts`) · build OK · commit 80dedce. Ningún invariante se movió. Pendiente de la Fase 3: `dt-queja-lesiones` (3.6, tercer punto) → Bloque 5 · Fase 4.

- Fase 4 ✅: tsc OK · vitest 410/410 (38 archivos; 16 tests nuevos en `auditoriaFase4.test.ts`) · build OK · commit 615db5f. Ningún invariante se movió.

- Fase 6 (parcial, sin mercado) ✅: tsc OK · vitest 436/436 (40 archivos; 12 tests nuevos en `auditoriaFase6.test.ts`) · build OK · commit 8167fd6. Ningún invariante se movió; un test de `rendimiento` se ajustó (admite el tramo de riesgo £ de A3, sin debilitarlo).

---

## Nota de la unión con el Bloque 5 (2026-12-17)
- Esta auditoría se unió a `claude/bloque5` (commit `7370d45`). Desde ahí se trabaja en esa rama.
- `season.ts` y `dilemmas.ts` ahora están partidos en módulos (`seasonSetup`, `seasonWeek`, `seasonClosing`, `seasonActions`, `dilemmaTypes`, `dilemmaDataA/B`, `dilemmaLogic`): las líneas citadas abajo son del código viejo; buscar por nombre de función.
- Anexo A1 (ofertas de la última semana) ya está resuelto en el Bloque 5 (`ofertaUltimaSemana.test.ts`). Recomendación de Claude: el resto del anexo como Fase 6, después de la 5.

## FASE 1 — Críticos: contabilidad/FFP de préstamos y Copa Continental
- [x] **1.1 Préstamos bancarios y FFP** (`season.ts`, `economy.ts`, `ffp.ts`, `types.ts`)
  - Bug: `takeLoan` (`season.ts:1452-1462`) suma `principal` a `u.balance` fuera del `ledger`, pero `weeklyRecurring` (`economy.ts:480`) debita la cuota completa (capital + interés) en `ledger.loans`, que entra en `EXPENSE_KEYS` y en `ffpSeasonNet` (`ffp.ts:13`). En N1 un préstamo de £30M genera ~£15M/año de pérdida fantasma en FFP y puede disparar una sanción grave sin gastar una libra.
  - Fix: separar en la cuota el **interés** (cuenta en FFP y en el resultado operativo) de la **amortización de capital** (flujo de caja que baja `balance` sin inflar el déficit FFP ni el resultado). La proyección financiera y `getFfpStatus` reflejan solo el interés como costo FFP.
  - Aceptación: tomar el préstamo máximo en N1/N2 y simular 1 temporada sin otros gastos no genera déficit FFP por el capital devuelto; solo el interés real computa en `ffpSeasonNet`.
- [x] **1.2 Copa Continental: un solo campeón** (`continental.ts`, `achievements.ts`)
  - Bug: en la Final (`continental.ts:67-128`) cada club inglés vivo juega su propia final contra un rival generado y cada uno sobreescribe `cup.winner`. Si el usuario gana primero y un club IA después, el usuario pierde el trofeo y el logro "Rey del continente".
  - Fix: un único campeón por edición. Si 2+ clubes ingleses llegan a instancias decisivas, se cruzan entre sí con un cuadro coherente; `cup.winner` nunca se sobreescribe.
  - Aceptación: escenarios con 2+ ingleses en semis/final (incluido el usuario) dan siempre exactamente 1 `cup.winner`; si el usuario gana la final conserva trofeo y logro; nunca hay 2 campeones el mismo año.

## FASE 2 — Críticos: mercado, pedidos del DT y cierre de temporada
- [x] **2.1 No borrar decisiones fallidas en `resolveDecision`** (`season.ts`, `transfers.ts`)
  - Bug: `resolveDecision` (`season.ts:1283`) hace `g.decisions.splice(i, 1)` antes de `resolveProposal`. Si aprobar/contraofertar falla (plantel 25/25, caja, techo de la ventana, cupo de cesiones, FFP), el pedido desaparece.
  - Fix: quitar la decisión solo si la operación se concreta (o se veta, vence o se rompe la negociación); si falla por una restricción recuperable, queda en `g.decisions` con un mensaje claro.
  - Aceptación: aprobar con 25/25 o superando el presupuesto deja el pedido en `g.decisions`.
- [x] **2.2 Contraoferta en cesiones y `wageBudget` real** (`transfers.ts`)
  - Bug 1: al contraofertar una cesión entrante (`transfers.ts:328-330, 368-378`), `executeSigning` ignora `prop.wage` (90 % negociado) y fija `loanShare = PLAYERS.loanWageShare` (0,5). Fix: `loanShare = prop.wage / player.wage`, acotado a `(0, 1]`, para que el gasto semanal coincida con lo acordado.
  - Bug 2: `executeSigning` no valida `weeklyWages(buyer) + wage <= buyer.wageBudget` ("Nunca rompe caja, FFP ni margen salarial"). Fix: validarlo para el usuario, con mensaje específico.
  - Aceptación: (a) la contraoferta aceptada en una cesión baja `weeklyWages` en el monto exacto prometido; (b) aprobar un pedido que excede `wageBudget` se rechaza y conserva la decisión.
- [x] **2.3 Orden de iteración de cesiones al cierre** (`season.ts`)
  - Bug: en `closingSquad` (`season.ts:1041-1079`) los `loanFrom` vuelven a `origin.squad` dentro del mismo `for` que corre `developPlayer`, `retires` y `years -= 1`; si el origen ya pasó, el jugador no evoluciona, no envejece ni descuenta contrato.
  - Fix: dos pasadas: (1) repatriar todos los `loanedOut` y `loanFrom` de todos los clubes; (2) evolución, retiros y vencimientos sobre los planteles completos.
  - Aceptación: un cedido del primer club de `g.clubs` al último (y viceversa) envejece +1, evoluciona y descuenta `years` igual.

## FASE 3 — Altos: exploits, economía IA y candados
- [x] **3.1 Exploit de `shieldPromise`** (`soul.ts`, `transfers.ts`): dejar vencer todos los pedidos (`expire`) no suma a `sp.proposals` (`soul.ts:531-573`) y evita el −15 de confianza. Contar los vencidos en `noteProposalForPromise` (sin doble castigo de veto).
- [x] **3.2 `idolExitPenalty` repetido al listar/deslistar** (`transfers.ts`, `types.ts`): marca opcional por ídolo/temporada (p. ej. `idolExitPenalized?: boolean`) para aplicar el castigo una sola vez.
- [x] **3.3 La IA crea dinero al abortar un fichaje** (`ai.ts`): en `aiManageSquad` (`ai.ts:153-157`), si `sign()` excede `WT * overTolerance`, `dropPlayer` acredita `playerValue(p) * 0.50` en N4–N1 por un jugador recién creado. Calcular `wRef(targetOvr)` antes o revertir el fichaje limpio (sacar y devolver `signingFee`) sin `dropPlayer`.
- [x] **3.4 Candados faltantes** (`season.ts`, `soul.ts`, `transfers.ts`):
  - `releasePlayer` (`season.ts:1464`): no rescindir al último arquero propio y validar `canSpend(u, cost)`.
  - `sendManagerToCourse` (`season.ts:1365`): validar `canSpend(u, cost)`.
  - `resolvePoaching` (`soul.ts:480-506`): `'shield'` sin caja se bloquea, y el vencimiento automático no hunde al club bajo el piso de gasto (fallback seguro).
  - `generateBid` con cláusula y `sellPlayer` (`transfers.ts:404-452`): no vender por cláusula si deja al usuario bajo `minSquad` o sin arquero; en compradores IA verificar `squad.length < PLAYERS.maxSquad` y `ffpTransferRoom(g, buyer) >= amount`.
- [x] **3.5 `manager.patience` consistente** (`transfers.ts`, `season.ts`, `soul.ts`, `dilemmas.ts`): hoy solo se aplica en `leagueEffects` (`season.ts:473`). Helper `applyManagerConfidence(m, delta)` que multiplique los deltas negativos por `m.patience ?? 1`, usado en todos los cambios de confianza.
- [x] **3.6 Consecuencias UI = motor** (`selectors.ts`, `transfers.ts`, `season.ts`, `dilemmas.ts`):
  - `selectors.ts:391` (aceptar oferta por titular): aplicar una caída real y chica de confianza del DT al vender un titular sin `wantsOut` (constante en `tiers.config.ts`) o corregir el texto; preferido: impacto real.
  - `selectors.ts:369` (naming): alinear texto y efecto.
  - `dilemmas.ts:912` (`dt-queja-lesiones`, A): alinear etiquetas con el efecto real o implementar lo que promete. **Este punto NO se hizo acá: se hace en el Bloque 5 · Fase 4 (revisión de dilemas).**
- [x] Tests de regresión (`src/tests/auditoriaFase3.test.ts`, 17 tests) para 3.1–3.5 y los dos primeros puntos de 3.6.
- Decisiones: 3.2 con `Player.idolListedSeason` (una vez por temporada); 3.3 con `revertSign`; 3.5 con `applyManagerConfidence` en `util.ts`; 3.6: aceptar oferta por titular sin `wantsOut` ni venta propia = −3 de confianza (`TRANSFERS.starterSaleConfidenceHit`), naming aceptado = −2 de aprobación (`ECONOMY.namingApprovalHit`), con los textos tomados del mismo código.

## FASE 4 — Medios: precisión contable, premios, césped, receso y `emergencyKeeper`
- [x] **4.1 Rubros contables y FFP** (`season.ts`, `soul.ts`): `fireManager` (`season.ts:1527`) en `managerOut` (o `severance`), no en `fines`; `reseedPitch`/`pitchUpkeep` (`season.ts:1418, 1430`) en `infra` (o `fines` la obligatoria), no en `works`; `shieldCost` (`soul.ts:421-432`) sobre `managerWage(c) * CALENDAR.weeks`, como `poachingCompensation`.
- [x] **4.2 Liga vs. copas en premios e ídolos** (`types.ts`, `match.ts`, `soul.ts`): `leagueApps?` y `leagueGoals?` opcionales (partidas viejas caen a `apps`/`goals`), usados en `computeAwards` e `idolSeasonEnd`.
- [x] **4.3 `emergencyKeeper` (id −1) y tope de `consumptionBoost`** (`dilemmas.ts`, `timeline.ts`): filtrar `p.id >= 0` en `protagonist()` (`dilemmas.ts:947`) y `recordUserMatch()` (`timeline.ts:153, 168-171`); tope (o decaimiento) de `u.consumptionBoost` en `tiers.config.ts`.
- [x] **4.4 Interés en el receso** (`economy.ts`): en `weeklyRecurring(club, week, weeks)` (`economy.ts:466-482`), con `weeks > 1`, iterar semana a semana (o promediar) para no cobrar 8 semanas de interés sobre el saldo final.
- [x] **4.5 Contrato del DT entre divisiones y mercado IA** (`economy.ts`, `managerMarket.ts`): definir si el sueldo del DT queda fijo al firmar o solo cambia al renovar o cambiar de DT, y acreditar la compensación de `signFromMarket` al club IA de origen (`credit(holder, 'managerIn', c.fee)`).
- [x] Tests de regresión para cada punto (`src/tests/auditoriaFase4.test.ts`, 16 tests).
- Decisiones: 4.1 `fireManager` → `managerOut`; resiembra voluntaria → `infra`, obligatoria → `fines` (ambas cuentan en FFP); blindaje sobre `managerWage × 52` (`SOUL.poaching.salaryShare` obsoleta). 4.2 `Player.leagueApps/leagueGoals` (fallback a `apps/goals`; el gol en contra de liga también los descuenta vía `TimelineSide.comp`). 4.3 filtro `id >= 0` en `protagonist` y `recordUserMatch`; `ECONOMY.consumptionBoostMax = 0,30`. 4.4 `weeklyRecurring` con `weeks > 1` itera semana a semana. 4.5 regla del sueldo del DT: **fijo al firmar** (`Manager.contractWage`); solo cambia al renovar (se reprecia con la división de la temporada que viene) o al cambiar de DT; el primer DT y las partidas viejas lo fijan en el primer cierre con la división jugada; sin `contractWage` (IA) vale estándar × `wageFactor`. La compensación de `signFromMarket` se acredita en `managerIn` al club de origen. Tests viejos ajustados por el cambio de renglón (no debilitados): `mercadoDt`, `lesionesEstadio`, `fase3` (ahora setean `leagueGoals/leagueApps`).

## FASE 5 — Bajos y deuda técnica (sin tocar balance)
- [x] **5.1** `weeklyPlayers` (`season.ts:628-630`): tomar `wasInjured = p.injury > 0` antes de `p.injury--`.
- [x] **5.2** (hecho en la tanda de mercado: `counterRound2`) Contraofertas (`transfers.ts:368-385`): que la ronda 2 no sea un clon de la 1 (paso o probabilidad en `tiers.config.ts`).
- [x] **5.3** Retiro de DTs por edad (`season.ts:1081`, `tiers.config.ts`), p. ej. desde 68–72 años.
- [x] **5.4** (completo: `transfers.ts`/`ai.ts` pasados en la unión de las tandas) Números mágicos a `tiers.config.ts`: `1.085` (`transfers.ts:579`, `selectors.ts:313`) desde `PLAYERS.noBonusesRaise`; curvas de `developPlayer`/`coach` (`players.ts:287-297`); `1.37` y `[-8, 8]` (`season.ts:623-624`); `1.05` (`season.ts:1164`); `0.37` (`ai.ts:8`); divisores de scouting `/25`, `/12`, `/150` (`transfers.ts:99, 135, 346`).
- [x] **5.5** Verificación integral final: `tsc`, `npm test` (13 invariantes + regresiones) y `build` en verde; marcar este archivo como completado.

- Fase 5 (5.1, 5.3, 5.4; **5.2 y 5.5 pendientes**, la 5.2 es del mercado) ✅: tsc OK · vitest 472/472 (42 archivos; `premiosAscenso.test.ts` trae 5 tests de la Fase 5) · build OK · commit en `claude/b5-tanda-premios`. Decisiones: 5.1 `wasInjured` se toma antes de descontar la semana. 5.3 `MANAGER_AGING` (68 años: 20 % de chance anual creciente, 75: seguro), sorteo con sub-semilla (no mueve `g.rng`); la IA lo reemplaza y el usuario pasa por el interino y el mercado de DTs. 5.4 `DEVELOPMENT` (curvas y efecto de DT/cantera, mismo consumo de `g.rng`), `FORM_MORALE` (1,37 y tope ±8), `CLOSING_RULES.wageBudgetRoom` (1,05), `NO_BONUSES_FACTOR` (1,085, usado en `selectors.ts`). Anotados sin cablear (archivos del mercado): `transfers.ts:727` → `NO_BONUSES_FACTOR`, `ai.ts:8` → `AI_EXPECTED_WIN_RATE` (0,37), divisores `/25`, `/12`, `/150` de `transfers.ts` → `SCOUTING_DIV`.

---

## FASE 6 — Anexo (aprobada por el usuario)
Origen: 3 agentes (fuzz de ~1.900 temporadas, revisión del motor, juego real en navegador a 360/320). Detalle y repros en la rama `claude/auditoria-general` (`auditoria/*/FINDINGS.md`). Ya cubiertos por el plan: préstamos/FFP (1.1), orden de cesiones al cierre (2.3), `idolExitPenalty` repetido (3.2), último arquero (3.4), `fireManager` en `fines` (4.1), `apps` de todas las competiciones (4.2).

Motor:
- [x] **A1 [medio-alto]** (ya resuelto en el Bloque 5, `ofertaUltimaSemana.test.ts`) Ofertas generadas en la última semana de ventana (Sem 4 y 27) se rechazan solas en el mismo `advanceWeek` sin que el humano las vea, y bajan −10 la moral del Ambicioso (`transfers.ts` ~468 `expires: windowEnd(g.week)` + `season.ts` ~814). 31 % de las corridas en N4.
- [x] **A2 (mercado, rama b5-tanda-mercado) [medio]** `resolveBid('accept')` no valida mínimo 16 ni arquero: el usuario juega fechas con 15 en Sem 24–26 (`transfers.ts` ~539).
- [x] **A3 [medio]** Dilemas con `costRisk`: la tarjeta muestra £360 y se cobraron £840 ("Salió mal"); el riesgo no se ve antes de elegir (`dilemmas.ts` ~1276, texto de riesgo en ~1056 que la UI no muestra).
- [x] **A4 [bajo]** Decisiones colgadas: oferta o renovación de un jugador ya cedido o rescindido queda en Pendientes (`loanOutPlayer`/`releasePlayer` no limpian `g.decisions`).
- [x] **A5 [bajo]** Plantel del usuario en 26–28 tras el cierre (cedidos que vuelven + juveniles), sin recorte.
- [x] **A6 (mercado, rama b5-tanda-mercado) [bajo]** Plantel IA > 25 (hasta 32) por `sellPlayer` sin tope; liquidaciones siempre al de más caja (parcialmente en 3.4).
- [x] **A7 (mercado, rama b5-tanda-mercado) [bajo]** Austeridad en N1 nunca genera pedidos (`freeAgentProposal` descarta todo con prima; cesiones buscan en divisiones de arriba, vacías en N1).
- [x] **A8 (mercado, rama b5-tanda-mercado) [bajo]** `offerRenewal` aplica el sueldo nuevo en plena temporada (el comentario dice "desde la próxima").
- [x] **A9 [bajo]** `migrateGame` no es idempotente con búsqueda de DT en curso (rehace `managerPick`; confianza 62 → 70 en la tarjeta).
- [x] **A10 [bajo]** `takeLoan(g, NaN)` deja caja `NaN` (sin guarda en el motor).

UI:
- [x] **U1 [medio]** Mercado de DTs (`ManagerMarket.tsx:215`): "Si no elegís… se contrata al mejor" es falso para el humano (el motor bloquea).
- [x] **U2 (mercado: el botón fijo ya acomoda el rival en 2 renglones) [bajo-medio]** El botón "Jugar Fecha N vs. <rival>" corta el nombre del rival a 360 y casi siempre a 320 (`PrimaryAction.tsx` ~44).
- [x] **U3 [bajo]** Textos cortados a 320: subtítulo de pretemporada, "También esta semana…", "TE QUIEREN ROBAR AL DT", trofeos "National League North/South", premios.
- [x] **U4 [bajo]** Montos redondeados contra la regla de £ exactas: `confirmPricing` (`season.ts:1232`, "£20 mil") y `StadiumCard.tsx:105` ("£27 mil").
- [x] **U5 [bajo]** Doble punto "Se renueva en 2 sem.." (`ManagerMarket.tsx` 169 + 215).
- [x] **U6 [bajo, escritorio]** Escape cierra todas las subpantallas apiladas (`kit.tsx` 209-213).
- [x] **U7 [bajo]** Textos incoherentes: "temporada pasada" en la T1; robo de DT repite la consecuencia; renovación "Conforme" junto a "Rechaza".

Fase 6 — decisiones y notas (verificadas contra el código actual del Bloque 5):
- A3: `OptionImpact.costRisk` (probabilidad + monto de `dilemmaRiskAmount`, el que cobra `resolveDilemma`) y la línea de impacto dice «Riesgo 40 %: +£480». El test `rendimiento` de «la línea no lleva montos» ahora admite solo ese tramo (y exige que esté exactamente en las opciones con `costRisk`).
- A4: `dropPlayerDecisions` (`util.ts`) en `releasePlayer` y `loanOutPlayer`: quita oferta, renovación y sugerencia de salida de ese jugador.
- A5: `trimUserSquad` al entrar al Paso 4 del cierre (menor valor, sin ídolos ni último arquero, paga rescisión, aviso en Noticias).
- A9: la repro era una copia vieja del interino dentro de la tarjeta; `migrateGame` solo reconstruye la búsqueda si falta o está fuera de época. A10: `takeLoan(NaN)` se rechaza (`Infinity` sigue acotado al máximo).
- U1/U5: el texto del mercado dice que desde la Sem del plazo no se juega sin DT y ya no cierra con «..». U3: confirmado a 320 solo «También esta semana…» (ahora «Además: … · rival por sorteo», 2 renglones); el subtítulo del cierre usa el código de división; «Te quieren robar al DT» → «Robo de DT»; premios y trofeos pasan a texto que se acomoda. Trofeos y encabezados con «National League North/South»: no aplica, el Bloque 5 ya los resuelve con `FitText`/`tierVariants`.
- U4: aviso de abonos, préstamo y botones de obras con £ exactas (los rótulos compactos de las fichas siguen en «mil»/«M»). U6: pila de subpantallas (`registerScreen`). U7: renovación que rechaza queda «Dolido», robo de DT sin reacción repetida, dilema de premios sin «temporada pasada».
- Tests: `src/tests/auditoriaFase6.test.ts` (12 tests, uno por punto).

**Auditoría completa (2026-12-20):** Fases 1–6 hechas y unidas en `claude/bloque5` (`273def5`): `tsc` OK · vitest 570/570 (47 archivos, invariantes incluidos; Inv10 con piso 13 por decisión del usuario) · build OK.
