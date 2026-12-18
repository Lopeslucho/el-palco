---
name: reglas-mercado
description: Reglas de mercado de Chairman XI: cesiones salientes, mercado de DTs, interino, compensaciones, pedido del DT y sugerencia de salida. Usar antes de tocar transfers.ts, loans.ts, managerMarket.ts o pedidoDt.ts.
---

# Reglas de mercado (Chairman XI)

Las reglas generales (arquitectura, principios, verificación) están en `CLAUDE.md`. Acá van las de este tema; si una regla de abajo choca con una más nueva, manda la más nueva (los bloques van en orden).

## Cesiones salientes (a toda edad)

- Cualquier edad, cupo de 6 y solo con ventana abierta (Sem 1–4 y 24–27). Sin repatriación antes del cierre.
- Candados: nunca deja el plantel por debajo de 16 ni al club sin arquero; el destino nunca es el club del usuario.
- `getLoanOfferPreview(g, id)`: puro y determinístico; la semilla es partida + temporada + ventana + jugador (no consume `g.rng`). Mirar la ficha varias veces nunca cambia la respuesta.
- Destino: el club de la división más alta (desde la del usuario hacia abajo) donde el jugador tiene nivel.
- Reparto del sueldo que cubre el destino (`LOANS` en `tiers.config.ts`):
  - Juvenil (<= 22): 30–60 %.
  - Adulto con sueldo razonable: 50–75 %.
  - Sobrepagado (> 1,3 × `W_ref`) o en declive (31+): 25–45 %.
  - Sin interesados: 34+ años, o 31+ cobrando más de 1,6 × `W_ref`; los demás pueden quedar sin interés según la tirada de la ventana.
  - El resto sigue en la masa salarial semanal, la caja y el FFP. Partidas viejas sin `loanCover` pagan el 50 % de siempre.
- Costos: titular habitual → −6 de confianza del DT; mayor de 22 → −10 de moral; ídolo → la mitad del golpe a la aprobación de venderlo.
- El contrato corre afuera: si le queda 1 año, vuelve al cierre y pasa por el vencimiento normal (el humano decide; en `auto` se va libre).
- UI: botón Ceder siempre en la ficha, con motivo corto si no se puede (`Mercado cerrado`, `Cupo 6/6`, `Ya cedido`, `Sin interesados`, `Plantel mínimo`, `Último arquero`); confirmación sin scroll con destino, £/sem y % de cada parte, margen salarial antes → después y avisos cualitativos.

## Reglas del Bloque 1 (mercado de DTs, pedido del DT y pulido, rama `claude/mercado-dt-y-pulido`)

- **Mercado de DTs (`managerMarket.ts`, `MANAGER_MARKET`):** 3–4 candidatos reales (perfiles consagrado / en ascenso / joven / veterano; libres o con contrato en un club IA de división ±1; el ex-ídolo ocupa un lugar si hay). Sub-semilla por partida + temporada + bloque de 2 semanas: mirar no mueve `g.rng` y la lista solo cambia al pasar de bloque. Se abre por despido, renuncia, boicot, robo, fin de contrato o búsqueda manual (despedir + contratar, con consecuencias exactas antes de confirmar).
- **Interino:** nivel −6 a −8 del estándar de la división, sueldo estándar, sin bonus de desarrollo (coaching de evolución topeado en 50), no se lo despide ni se lo manda a curso. 2 semanas sin castigo; desde la 3.ª, −1,5 de aprobación y −1 de moral por semana, acumulativo. Tope duro en la 5.ª semana: decisión obligatoria y bloqueante (`managerSearchBlocker`): `advanceWeek` no juega la semana (devuelve `blocked`), `skipToMatchday1` se frena con `manager` y la UI saca el botón Avanzar hasta que el presidente contrata del mercado o confirma al interino (2 años, nivel real). Nunca contrata en silencio; solo bots y `auto` resuelven solos (mejor asequible).
- **Compensación por DT con contrato (robo y contratación):** `min(0,5 × sueldo semanal real × min(semanas restantes, 52), 3 % del ingreso anual de la división)`. Topes N6 → N1: £3.600 / £15.000 / £75.000 / £300.000 / £1.050.000 / £3.600.000. Siempre por debajo del costo de despido (4 %).
- **Pedido del DT (`pedidoDt.ts`):** cabecera "El DT pide traer a préstamo a / fichar libre a / comprar a"; "Agente libre + prima" solo con prima > 0; en cesiones "Cargo £0" + sueldo semanal real.
- **Candados (Fase 3 de la auditoría):** rescindir y mandar al DT a un curso validan `canSpend`; no se rescinde ni se vende por cláusula al último arquero propio, ni se vende por cláusula si el plantel queda bajo `minSquad` (`canSellWithoutBreakingSquad`). Aceptar la oferta por un titular que no quería irse y no estaba en venta baja la confianza del DT `TRANSFERS.starterSaleConfidenceHit` (−3, con paciencia; `starterSaleHit` alimenta motor y texto). Aceptar un naming del estadio baja la aprobación `ECONOMY.namingApprovalHit` (−2, una vez).
- **Sugerencia de salida (`EXIT_SUGGESTION`):** máximo 1 por ventana, solo con motivo real (plantel largo, ≥ `SQUAD.longFrom` contando pedidos → suplente más flojo; juvenil ≤ 21 con +5 de potencial y sin minutos → cesión; suplente con sueldo ≥ 1,3 × `W_ref` → transferibles). Opciones: "Poner en transferibles" (`setTransferListed`) o "Buscar cesión" (`setLoanListed`, solo marca), y "Mantener en el plantel" (−2 de confianza solo con plantel largo). Nunca vende ni cede; vence al cerrar la ventana; no es un pedido ni usa presupuesto.
- **Pulido:** coma decimal única (`fmtDecimal`); montos exactos en contratos, pedidos, toasts y Noticias; abreviatura de división (`VISUAL_POLISH.tierShortName`) y `FitText` en Club y Portada; pastilla del selector segmentado con `ResizeObserver`; sin inicial + apellido repetido en un plantel; el club del usuario arranca con 2–3 arqueros (la IA conserva su generación para no mover el balance).

## Reglas de la Fase 4 de la auditoría (contrato del DT)

- **Sueldo del DT fijo al firmar:** `Manager.contractWage` (£ semanales) se fija al firmar (`signFromMarket`), confirmar al interino, en el primer DT de la carrera y al renovar (en el cierre se reprecia con la división de la temporada que viene, `repriceManagerWage(club, tier)`). Mientras dure el contrato no sigue a la división: `managerWage` devuelve `contractWage`, y la diferencia contra el estándar de la división nueva cae en `infraWeekly` (ahorro tras un ascenso, costo extra tras un descenso). Sin `contractWage` (partidas viejas, DT de la IA): estándar de la división × `wageFactor`, como antes. Cambiar de DT o renovar es la única forma de repreciarlo.
- **Compensación:** la que paga el usuario en `signFromMarket` se acredita en `managerIn` al club IA de origen (no se destruye plata).

## Bloque 5 · Fase 3 — Mercado vivo (`mercadoVivo.ts`, constantes `MERCADO_VIVO` y `MANAGER_MARKET.poach`)

Todo el azar sale de sub-semillas (`mercadoRng`); solo las ofertas toman UN número de `g.rng` por semana de ventana (como antes). Estado de la ventana en `g.mercado` (`MercadoVivoState`, opcional: partidas viejas lo crean al entrar en una ventana).

- **Pedidos del DT en toda la ventana:** una tanda por semana de ventana (la 1.ª es la del presupuesto; las demás se generan al avanzar y se ven en w+1; si el escalón es el estándar automático, la 1.ª también se ve en la Sem 2 y esa semana no suma otra). El presupuesto elegido es el techo TOTAL: la 1.ª tanda usa ~la mitad (`firstBatchShare`), las siguientes `1 / tandas que faltan` de lo que queda sin comprometer (los pedidos pendientes cuentan como comprometidos, en caja y sueldos). Sin la última semana de la ventana (vencería sin verse).
- **Cantidad:** `batchBase[escalón] × peso de tanda × dtBatchFactor`; el factor del DT = scouting (`S` frente al nivel estándar, ×0,6–1,5) × confianza (0,7–1,3) × perfil por paciencia (Exigente/impaciente ×1,3, Austero/paciente ×0,7). Sin tope de 4; los límites reales son el umbral de plantel largo `SQUAD.longFrom` (28, pendientes cuentan; el freno técnico es 40), techo, masa salarial y 2 cesiones. La calidad del candidato sigue dependiendo del scouting (`freeAgentProposal`, `marketSearch`). Austeridad solo pide con necesidad.
- **Plazo y vetos:** cada pedido vence en 1–2 semanas, siempre ≥ w+1. Vetar libera ese puesto una semana (la tanda siguiente no lo pide); desde el 3.er veto de la ventana el DT pide ×0,6.
- **Ofertas por tus jugadores:** cualquier jugador (titular, suplente, juvenil con potencial), de clubes de la misma división y hasta 2 por encima (solo con traspasos pagos). `buyerNeed`: sería titular (mejora el XI), le falta cobertura en el puesto o es una promesa (pot ≥ mínimo de su división − 4 y +8 de crecimiento); sin necesidad no oferta. Monto según necesidad y caja del comprador; `bid.reserve` es lo máximo que paga. Máx. 2 nuevas por semana y 4 abiertas. N6–N5: compradores de N4+, valuado en su división con descuento ×0,8 y el interés ×3 (solo vendés; seguís sin comprar con plata hasta N4). La liquidación garantizada reemplaza a una oferta común por el mismo jugador. Una oferta que alcanza la cláusula se paga sola.
- **Contraofertar** (una vez): se pide ×1,2. Hasta `reserve` el comprador acepta; hasta `reserve × 1,12` rebaja a su máximo (última oferta); más, se va.
- **Titulares vendidos:** tope de 3 por ventana (la 4.ª aceptación queda bloqueada y, al llegar a 3, se retiran las otras ofertas por titulares); vender un titular que no quería irse cuesta confianza del DT (`starterSaleConfidenceHit`), un ídolo aprobación, y el DT pide un reemplazo en el momento (con la ventana abierta). Vender al clásico: −2 de aprobación.
- **N6–N5, clubes IA entre sí:** cada semana de ventana ~1 compensación por división: el comprador (con necesidad) se lleva a un suplente de un club de su división o de la de arriba y entrega a uno prescindible; paga `min(50 % del valor, 1,2 % de su ingreso anual)`; el sueldo de ninguno sube más de 3 %. Aparece en Noticias. Medido (6 semillas × 4 temporadas, clubes IA de N6–N5): administraciones 35,3→33,8 (N6) y 33,8→34,0 (N5); masa salarial/ref sin cambios (~0,60); insolventes 15,8→15,8 y 18,5→19,5.
- **Venta del DT que deja plata:** `poachingCompensation(g, suitor)` = compensación base por contrato × (ingreso del comprador / ingreso del usuario)^0,6 (entre ×1 y ×3), tope 10 % del ingreso del usuario. El club de arriba la PAGA (`managerOut` en su libro). Cuesta continuidad: el reemplazo llega con 6 partidos de adaptación táctica y confianza ≤ 55 (`g.soul.dtSold`, `endSearch`), más el interinato. Cobrar y traer un reemplazo de nivel parecido deja saldo positivo en todas las divisiones.
- **UI:** franja de Mercado con «Tanda X/N · Pedidos n» y «Titulares vendidos n/3»; la oferta muestra el motivo del comprador y la opción Contraofertar (el monto pedido va una sola vez en la línea de dinero); `releaseBlock` (Plantel) refleja último arquero y `canSpend`.

## Tanda de mercado (Inv6, plantel sin tope y anexo A2/A6/A7/A8, 5.2)

- **Venta y techo de la ventana:** vender (oferta aceptada o cláusula) con la ventana en curso y traspasos pagos devuelve `MERCADO_VIVO.saleToCeilingShare` (0,9) de lo cobrado al techo restante (`returnSaleToCeiling`): el techo se comporta como gasto NETO y el DT repone con esa plata. Antes el techo quedaba viejo y, con las ventas del mercado vivo (9× más), el arbitraje quedaba sin reemplazos.
- **Reemplazo que juega ya:** al reponer a un titular vendido (`plan.replace`), `searchProfile(club, true)` busca como Equilibrado aunque la directiva sea «Formar y Vender» (también considera libres). `TRANSFERS.formarVenderMaxAge` = 25 (antes 22: casi nunca había candidatos al nivel del XI). Medido con 8 semillas × N4–N2 (arbitraje vs £0): ascensos 36 vs 38 → 42 vs 36; patrimonio/ingreso 157 vs 108 → 178 vs 102; XI medio 69,1 → 70,9 (cero: 69,3).
- **Plantel sin tope:** ver `reglas-motor` (umbral 28, freno 40, moral por desuso). Los canteranos siempre pueden subir (`promoteYouth`, sin chequeo de plantel). Quitado `trimUserSquad`.
- **A2:** aceptar o contraofertar una oferta que dejaría al plantel con menos de 16 o sin arquero queda bloqueado (la decisión sigue pendiente; `squadSaleBlock`).
- **A6:** los clubes IA con plantel ≥ `SQUAD.aiBuyMax` (25) no ofertan por tus jugadores; la liquidación garantizada elige entre los 5 con más caja que puedan pagarla y no estén desbordados (sub-semilla), no siempre al más rico.
- **A7:** Austeridad en N1: sin divisiones de arriba, las cesiones se buscan en la propia división (`loanSourceTiers`).
- **A8:** ver `reglas-motor` (`pendingWage`).
- **5.2:** la ronda 2 de la contraoferta (tras un rechazo) ofrece `TRANSFERS.counterRound2` (93 % del precio, 95 % del sueldo, vendedor acepta 60 %) en lugar de repetir 85 % / 90 % / 45 %; `counterTermsFor` lo usa el motor, el texto y el selector.
