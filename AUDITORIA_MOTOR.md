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
- [ ] Fase 1 — Críticos: contabilidad/FFP de préstamos y Copa Continental
- [ ] Fase 2 — Críticos: mercado, pedidos del DT y cierre de temporada
- [ ] Fase 3 — Altos: exploits, economía IA y candados
- [ ] Fase 4 — Medios: precisión contable, premios, césped, receso y `emergencyKeeper`
- [ ] Fase 5 — Bajos y deuda técnica

Registro de verificación por fase:
- (vacío)

---

## FASE 1 — Críticos: contabilidad/FFP de préstamos y Copa Continental
- [ ] **1.1 Préstamos bancarios y FFP** (`season.ts`, `economy.ts`, `ffp.ts`, `types.ts`)
  - Bug: `takeLoan` (`season.ts:1452-1462`) suma `principal` a `u.balance` fuera del `ledger`, pero `weeklyRecurring` (`economy.ts:480`) debita la cuota completa (capital + interés) en `ledger.loans`, que entra en `EXPENSE_KEYS` y en `ffpSeasonNet` (`ffp.ts:13`). En N1 un préstamo de £30M genera ~£15M/año de pérdida fantasma en FFP y puede disparar una sanción grave sin gastar una libra.
  - Fix: separar en la cuota el **interés** (cuenta en FFP y en el resultado operativo) de la **amortización de capital** (flujo de caja que baja `balance` sin inflar el déficit FFP ni el resultado). La proyección financiera y `getFfpStatus` reflejan solo el interés como costo FFP.
  - Aceptación: tomar el préstamo máximo en N1/N2 y simular 1 temporada sin otros gastos no genera déficit FFP por el capital devuelto; solo el interés real computa en `ffpSeasonNet`.
- [ ] **1.2 Copa Continental: un solo campeón** (`continental.ts`, `achievements.ts`)
  - Bug: en la Final (`continental.ts:67-128`) cada club inglés vivo juega su propia final contra un rival generado y cada uno sobreescribe `cup.winner`. Si el usuario gana primero y un club IA después, el usuario pierde el trofeo y el logro "Rey del continente".
  - Fix: un único campeón por edición. Si 2+ clubes ingleses llegan a instancias decisivas, se cruzan entre sí con un cuadro coherente; `cup.winner` nunca se sobreescribe.
  - Aceptación: escenarios con 2+ ingleses en semis/final (incluido el usuario) dan siempre exactamente 1 `cup.winner`; si el usuario gana la final conserva trofeo y logro; nunca hay 2 campeones el mismo año.

## FASE 2 — Críticos: mercado, pedidos del DT y cierre de temporada
- [ ] **2.1 No borrar decisiones fallidas en `resolveDecision`** (`season.ts`, `transfers.ts`)
  - Bug: `resolveDecision` (`season.ts:1283`) hace `g.decisions.splice(i, 1)` antes de `resolveProposal`. Si aprobar/contraofertar falla (plantel 25/25, caja, techo de la ventana, cupo de cesiones, FFP), el pedido desaparece.
  - Fix: quitar la decisión solo si la operación se concreta (o se veta, vence o se rompe la negociación); si falla por una restricción recuperable, queda en `g.decisions` con un mensaje claro.
  - Aceptación: aprobar con 25/25 o superando el presupuesto deja el pedido en `g.decisions`.
- [ ] **2.2 Contraoferta en cesiones y `wageBudget` real** (`transfers.ts`)
  - Bug 1: al contraofertar una cesión entrante (`transfers.ts:328-330, 368-378`), `executeSigning` ignora `prop.wage` (90 % negociado) y fija `loanShare = PLAYERS.loanWageShare` (0,5). Fix: `loanShare = prop.wage / player.wage`, acotado a `(0, 1]`, para que el gasto semanal coincida con lo acordado.
  - Bug 2: `executeSigning` no valida `weeklyWages(buyer) + wage <= buyer.wageBudget` ("Nunca rompe caja, FFP ni margen salarial"). Fix: validarlo para el usuario, con mensaje específico.
  - Aceptación: (a) la contraoferta aceptada en una cesión baja `weeklyWages` en el monto exacto prometido; (b) aprobar un pedido que excede `wageBudget` se rechaza y conserva la decisión.
- [ ] **2.3 Orden de iteración de cesiones al cierre** (`season.ts`)
  - Bug: en `closingSquad` (`season.ts:1041-1079`) los `loanFrom` vuelven a `origin.squad` dentro del mismo `for` que corre `developPlayer`, `retires` y `years -= 1`; si el origen ya pasó, el jugador no evoluciona, no envejece ni descuenta contrato.
  - Fix: dos pasadas: (1) repatriar todos los `loanedOut` y `loanFrom` de todos los clubes; (2) evolución, retiros y vencimientos sobre los planteles completos.
  - Aceptación: un cedido del primer club de `g.clubs` al último (y viceversa) envejece +1, evoluciona y descuenta `years` igual.

## FASE 3 — Altos: exploits, economía IA y candados
- [ ] **3.1 Exploit de `shieldPromise`** (`soul.ts`, `transfers.ts`): dejar vencer todos los pedidos (`expire`) no suma a `sp.proposals` (`soul.ts:531-573`) y evita el −15 de confianza. Contar los vencidos en `noteProposalForPromise` (sin doble castigo de veto).
- [ ] **3.2 `idolExitPenalty` repetido al listar/deslistar** (`transfers.ts`, `types.ts`): marca opcional por ídolo/temporada (p. ej. `idolExitPenalized?: boolean`) para aplicar el castigo una sola vez.
- [ ] **3.3 La IA crea dinero al abortar un fichaje** (`ai.ts`): en `aiManageSquad` (`ai.ts:153-157`), si `sign()` excede `WT * overTolerance`, `dropPlayer` acredita `playerValue(p) * 0.50` en N4–N1 por un jugador recién creado. Calcular `wRef(targetOvr)` antes o revertir el fichaje limpio (sacar y devolver `signingFee`) sin `dropPlayer`.
- [ ] **3.4 Candados faltantes** (`season.ts`, `soul.ts`, `transfers.ts`):
  - `releasePlayer` (`season.ts:1464`): no rescindir al último arquero propio y validar `canSpend(u, cost)`.
  - `sendManagerToCourse` (`season.ts:1365`): validar `canSpend(u, cost)`.
  - `resolvePoaching` (`soul.ts:480-506`): `'shield'` sin caja se bloquea, y el vencimiento automático no hunde al club bajo el piso de gasto (fallback seguro).
  - `generateBid` con cláusula y `sellPlayer` (`transfers.ts:404-452`): no vender por cláusula si deja al usuario bajo `minSquad` o sin arquero; en compradores IA verificar `squad.length < PLAYERS.maxSquad` y `ffpTransferRoom(g, buyer) >= amount`.
- [ ] **3.5 `manager.patience` consistente** (`transfers.ts`, `season.ts`, `soul.ts`, `dilemmas.ts`): hoy solo se aplica en `leagueEffects` (`season.ts:473`). Helper `applyManagerConfidence(m, delta)` que multiplique los deltas negativos por `m.patience ?? 1`, usado en todos los cambios de confianza.
- [ ] **3.6 Consecuencias UI = motor** (`selectors.ts`, `transfers.ts`, `season.ts`, `dilemmas.ts`):
  - `selectors.ts:391` (aceptar oferta por titular): aplicar una caída real y chica de confianza del DT al vender un titular sin `wantsOut` (constante en `tiers.config.ts`) o corregir el texto; preferido: impacto real.
  - `selectors.ts:369` (naming): alinear texto y efecto.
  - `dilemmas.ts:912` (`dt-queja-lesiones`, A): alinear etiquetas con el efecto real o implementar lo que promete.
- [ ] Tests de regresión para los 6 puntos.

## FASE 4 — Medios: precisión contable, premios, césped, receso y `emergencyKeeper`
- [ ] **4.1 Rubros contables y FFP** (`season.ts`, `soul.ts`): `fireManager` (`season.ts:1527`) en `managerOut` (o `severance`), no en `fines`; `reseedPitch`/`pitchUpkeep` (`season.ts:1418, 1430`) en `infra` (o `fines` la obligatoria), no en `works`; `shieldCost` (`soul.ts:421-432`) sobre `managerWage(c) * CALENDAR.weeks`, como `poachingCompensation`.
- [ ] **4.2 Liga vs. copas en premios e ídolos** (`types.ts`, `match.ts`, `soul.ts`): `leagueApps?` y `leagueGoals?` opcionales (partidas viejas caen a `apps`/`goals`), usados en `computeAwards` e `idolSeasonEnd`.
- [ ] **4.3 `emergencyKeeper` (id −1) y tope de `consumptionBoost`** (`dilemmas.ts`, `timeline.ts`): filtrar `p.id >= 0` en `protagonist()` (`dilemmas.ts:947`) y `recordUserMatch()` (`timeline.ts:153, 168-171`); tope (o decaimiento) de `u.consumptionBoost` en `tiers.config.ts`.
- [ ] **4.4 Interés en el receso** (`economy.ts`): en `weeklyRecurring(club, week, weeks)` (`economy.ts:466-482`), con `weeks > 1`, iterar semana a semana (o promediar) para no cobrar 8 semanas de interés sobre el saldo final.
- [ ] **4.5 Contrato del DT entre divisiones y mercado IA** (`economy.ts`, `managerMarket.ts`): definir si el sueldo del DT queda fijo al firmar o solo cambia al renovar o cambiar de DT, y acreditar la compensación de `signFromMarket` al club IA de origen (`credit(holder, 'managerIn', c.fee)`).
- [ ] Tests de regresión para cada punto.

## FASE 5 — Bajos y deuda técnica (sin tocar balance)
- [ ] **5.1** `weeklyPlayers` (`season.ts:628-630`): tomar `wasInjured = p.injury > 0` antes de `p.injury--`.
- [ ] **5.2** Contraofertas (`transfers.ts:368-385`): que la ronda 2 no sea un clon de la 1 (paso o probabilidad en `tiers.config.ts`).
- [ ] **5.3** Retiro de DTs por edad (`season.ts:1081`, `tiers.config.ts`), p. ej. desde 68–72 años.
- [ ] **5.4** Números mágicos a `tiers.config.ts`: `1.085` (`transfers.ts:579`, `selectors.ts:313`) desde `PLAYERS.noBonusesRaise`; curvas de `developPlayer`/`coach` (`players.ts:287-297`); `1.37` y `[-8, 8]` (`season.ts:623-624`); `1.05` (`season.ts:1164`); `0.37` (`ai.ts:8`); divisores de scouting `/25`, `/12`, `/150` (`transfers.ts:99, 135, 346`).
- [ ] **5.5** Verificación integral final: `tsc`, `npm test` (13 invariantes + regresiones) y `build` en verde; marcar este archivo como completado.
