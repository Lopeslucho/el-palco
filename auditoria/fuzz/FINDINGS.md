# Fuzz — terminado (reporte final, copiado por el coordinador)
Cobertura: 264 carreras chaos (~1.675 temporadas, ~76.000 semanas) + 30 bots (290 temporadas). Determinismo y JSON ida y vuelta: 0 divergencias. 0 NaN, 0 stalls, 0 cierres trabados, libro = caja.
## Confirmados
1. [medio-bajo] Plantel IA > 25 (hasta 32): transfers.ts sellPlayer (~404) hace buyer.squad.push sin tope; liquidaciones van al club con más caja (~507). Repro chaos t4 seed6 S2W2 (c073=32).
2. [bajo-medio] resolveBid('accept') no valida mínimo 16 ni arquero: usuario con 15 en Sem 24–26 jugando liga. Repro t4 seed8 S1W25.
3. [bajo] Tras el cierre, plantel usuario 26–28 (cedidos que vuelven + juveniles). Repro bot t6 seed1 S4W1 (28).
4. [bajo] Decisiones obsoletas: bid/renovación de jugador cedido o rescindido quedan en Pendientes (loanOutPlayer/releasePlayer no limpian g.decisions). Repro t4 seed12 S6W4.
5. [bajo] migrateGame no idempotente con búsqueda de DT en curso (syncManagerSearch rehace managerPick; confianza 62→70 en la tarjeta). Repro t4 seed40 S5W31.
## Sospechas
- setTransferListed reaplica idolExitPenalty al re-listar un ídolo.
- releasePlayer permite rescindir al último arquero.
