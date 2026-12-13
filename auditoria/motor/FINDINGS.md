# Auditoria motor (src/engine) - worktree /home/user/w-audit-motor (main 91f2a90)
Ultima actualizacion: paso 4 (inv1.ts bots 3 semillas x 2 bots x 8 temporadas: sin NaN, sin ids duplicados, divisiones de 20, sin planteles <16, sin decisiones huerfanas)

## Confirmados
(ninguno aun; tsc --noEmit: LIMPIO, sin errores)

## Discrepancias con CLAUDE.md
(ninguna confirmada aun)

## Sospechas (sin reproducir)
1. season.ts closingSquad (~L1050-1057): cedidos entrantes (loanFrom) vuelven a su club origen con origin.squad.push(p); si el origen ya fue procesado en el bucle, el jugador NO se desarrolla/envejece/years-- este cierre; si el origen va despues, SI. Resultado depende del orden de Object.values(g.clubs). (bajo, inconsistencia)
2. Modo auto: beginClosing hace autoResolve(()=>true) -> resolveRenewal('release') llama idolExitPenalty(...,'libre') y luego closingSquad (auto) vuelve a llamar idolExitPenalty(g,p,'libre') para el mismo ex-ídolo => posible doble penalizacion (solo bots/auto; verificar si idolExitPenalty es idempotente en soul.ts).
3. transfers.ts resolveBid/accept: no re-valida caja del comprador al aceptar (debit puede dejar al comprador IA en negativo). (bajo)
4. economy.ts weeklyRecurring con weeks=8 (receso): interes se calcula sobre el saldo final tras 8 semanas de gastos, un solo paso; aproximacion, no bug claro.
5. selectors/UI previews: verificar si getContractNegotiationPreview u otros llaman acceptsWage (consume g.rng con chance para Profesional) -> PENDIENTE revisar selectors.ts.

6. economy.ts takeLoan (season.ts L1452): sin chequeo NaN en amount (Math.min(NaN,max)=NaN -> principal NaN pasa 'principal<=0'); solo UI. Ademas el principal prestado entra a caja SIN ledger (u.balance+=principal) pero las cuotas (principal+interes) se debitan como gasto 'loans' => ffpSeasonNet/seasonNet cuenta las cuotas completas como gasto sin contrapartida de ingreso (distorsiona FFP N2-N1 si hay prestamos vivos al ascender, y resultado operativo). Posible medio/bajo; verificar con script.
7. season.ts sendManagerToCourse: no verifica caja (debit directo) -> puede hundir bajo tope de deuda (admin). Diseno?
8. season.ts fireManager: indemnizacion debitada en 'fines' (no 'managerOut' como dice CLAUDE.md 'Renglones de caja'); revisar si hireManager/managerMarket lo hace distinto.
9. util.sortTable desempate final por localeCompare (dependiente de ICU/locale; navegador vs node podria diferir con nombres acentuados). bajo.
10. continental.qualifyContinental: campeon de Copa puede ser de N2-N6 (juega contra OVR 87-90). Probablemente diseno.

11. soul.ts starterThreshold/idolSeasonEnd/computeAwards: p.apps y p.goals suman partidos de Copa/Continental/Playoff (aftermath incrementa para toda competicion) pero CLAUDE.md dice '>=60 % de las fechas' de liga y 'Goleador' de la division -> posible desvio (bajo). Verificar con script.
12. 2da pasada descartada: idolExitPenalty doble en auto NO es bug (noRenew queda true tras la primera llamada -> idolWantsToStay=false).
13. managerMarket: hireManager despide primero (debita fireCost) y luego signFromMarket; si falla quedaria despedido+interino sin nuevo DT (preview previene casi todo). bajo.

## Repros
- inv1.ts (vite-node, correr desde /home/user/w-audit-motor: `npx vite-node <ruta>`): invariantes por semana; resultado limpio.

## Cubierto (leido completo)
season.ts (completo), closing.ts, ffp.ts, ai.ts, match.ts, continental.ts, rng.ts, util.ts, valuation.ts, players.ts, loans.ts, transfers.ts, economy.ts, tiers.config.ts (L1-640), selectors.ts (puro, sin RNG: OK), soul.ts, managerMarket.ts, pedidoDt.ts, migrate.ts, timeline.ts, achievements.ts, initialManager.ts, CLAUDE.md. tsc ok. Constantes de bandas/FFP/continental/calendario/anclas verificadas contra spec: OK.

## Proximo paso
- Falta leer: tiers.config.ts L640-921 (WINDOW_BUDGET, PITCH, INJURIES, VENUES), dilemmas.ts (1315 lineas), tiers.config.ts L640-921, types.ts; luego repros dirigidos: admin 4 semanas/receso, paracaidas, desc N6, playoffs, apps vs fechas, takeLoan vs FFP.
- Escribir repros en esta carpeta (vite-node) y correr suites bot para detectar NaN / invariantes.
