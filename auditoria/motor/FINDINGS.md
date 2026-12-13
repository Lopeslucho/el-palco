# Auditoria motor (src/engine) - worktree /home/user/w-audit-motor (main 91f2a90)
Ultima actualizacion: paso 4 (inv1.ts bots 3 semillas x 2 bots x 8 temporadas: sin NaN, sin ids duplicados, divisiones de 20, sin planteles <16, sin decisiones huerfanas)

## Confirmados
tsc --noEmit: LIMPIO. npx vitest run: 18 archivos / 185 tests OK.
C0 [ALTO-MEDIO, jugable] Ofertas entrantes generadas en la ULTIMA semana de cada ventana (Sem 4 y 27) se rechazan solas en la misma advanceWeek sin que el humano las vea: season.ts windowsAndMarket L750 generateBid(g,u) -> transfers.ts generateBid L468 expires: windowEnd(g.week) == g.week -> autoResolve L814 (d.expires<=w) -> resolveBid 'reject' (default) -> noticia 'Rechazaste la oferta por X' y, si el jugador es Ambicioso o wantsOut, moral -10 (transfers.ts L550). Repro t8.ts: en 120 corridas (60 semillas x Sem 4 y 27, N4) 37 (31 %) generaron+rechazaron una oferta invisible. Efecto: perdes ~1/3 de las oportunidades de la ultima semana de cada ventana, y castigo de moral sin decision del jugador. Las de liquidacion (expires g.week+1) no sufren esto.
C1 [bajo-medio] season.ts closingSquad L1050-1057: un cedido ENTRANTE (loanFrom) vuelve a su club origen con origin.squad.push(p) sin pasar por developPlayer/years--/seasonsAtClub si el origen YA fue procesado en el bucle (orden de Object.values(g.clubs)); si el origen va despues, SI envejece/evoluciona/descuenta contrato/puede retirarse. Repro t3.ts: p1 (origen idx 60 < usuario idx 70) antes [21 años,3 años contrato,OVR62] despues [21,3,62]; p2 (origen idx 79 > 70) [23,3,56] -> [24,2,56]. Efecto: contrato/edad de jugadores prestados congelados segun un orden arbitrario de clubes.
C2 [medio, posible spec-ambiguo] FFP cuenta cuotas de prestamo bancario como gasto sin contar el principal como ingreso: economy.ts weeklyRecurring debita 'loans' (principal+interes) y season.ts takeLoan L1460 hace u.balance += principal SIN ledger; ffp.ts ffpSeasonNet = ingreso - (gasto - works) incluye 'loans'. Ej t3.ts: prestamo £5M en N2 -> cuota £56k/sem = ~£2.9M/temporada contra limite FFP permitido £3.5M/temporada (10 % de £35M). Tambien infla 'net' del resumen anual/seasonNet.

C3 [bajo] p.apps/p.goals suman partidos de Copa, Continental y Playoff (match.ts aftermath L195-205). Repro t6.ts: tras 32 fechas de liga un jugador tenia apps=34. Afecta: idolSeasonEnd (starter = apps >= 0.6*38), pedidoDt EXIT_SUGGESTION (apps <= 25 % de fechas jugadas), awards (Goleador/Mejor), 'Ídolo' (CLAUDE.md dice '>=60 % de las fechas').
C4 [medio-bajo] Presupuesto Austeridad en N1 nunca genera pedidos: transfers.ts freeAgentProposal L109 descarta todo candidato pagado (signingBonus>transferBudget=0 siempre, la prima en N4-N1 es siempre >0) y marketSearch 'loan' usa tiers [t-1,t-2] (vacio en N1). Repro t5.ts: N1 con 3 defensas -12 OVR, Austeridad: 0 pedidos (N2/N3: 1 cesion). CLAUDE.md: 'Austeridad solo pide (cesión o libre sin costo) si hay puestos flojos'.
Verificado OK por repro: admin 4 semanas (t2.ts: alerta en sem X, Game Over al terminar sem X+4), Game Over por descenso de N6 (t2.ts), determinismo y round-trip JSON (det.ts: igual byte a byte), invariantes 20 temporadas x 4 carreras (long.ts: sin NaN, rangos, divisiones de 20, sin ids duplicados).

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

## Adicionales (ultima ronda)
- cat.ts: catalogo 120 clubes OK (20/tier, sin codigos duplicados, 60 rivalidades simetricas).
- t9.ts [bajo, defensivo]: takeLoan(g, NaN) acepta el monto: balance NaN, prestamo principal NaN (serializa null). Sin guard en el motor (season.ts ~L1460); la UI probablemente lo acota.
- offerRenewal (transfers.ts ~L578-590): comentario dice contrato desde la proxima temporada, pero player.wage = terms.wage aplica de inmediato (recorte de sueldo instantaneo con oferta baja).
- fireManager asienta indemnizacion en 'fines'; CLAUDE.md solo lista blindaje/fichaje bajo managerOut.
- windowsAndMarket corre ensureMinimumSquad del usuario al abrir ventana Sem 24 en silencio.
- Sospechas: sortTable localeCompare (ICU), resolveBid sin revalidar caja del comprador, wantsOut N5/N6 sin markLegendExit, loanees devueltos pueden dejar plantel >25, setTransferListed re-aplica penalidad idolo, canSpend(club,0) bloquea gratis bajo -50% del cap.

## Proximo paso
Reporte final entregado (SubagentHandback). tsc limpio, vitest 185/185.
