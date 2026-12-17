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
- **Sugerencia de salida (`EXIT_SUGGESTION`):** máximo 1 por ventana, solo con motivo real (plantel ≥ 24 contando pedidos → suplente más flojo; juvenil ≤ 21 con +5 de potencial y sin minutos → cesión; suplente con sueldo ≥ 1,3 × `W_ref` → transferibles). Opciones: "Poner en transferibles" (`setTransferListed`) o "Buscar cesión" (`setLoanListed`, solo marca), y "Mantener en el plantel" (−2 de confianza solo con 25/25). Nunca vende ni cede; vence al cerrar la ventana; no es un pedido ni usa presupuesto.
- **Pulido:** coma decimal única (`fmtDecimal`); montos exactos en contratos, pedidos, toasts y Noticias; abreviatura de división (`VISUAL_POLISH.tierShortName`) y `FitText` en Club y Portada; pastilla del selector segmentado con `ResizeObserver`; sin inicial + apellido repetido en un plantel; el club del usuario arranca con 2–3 arqueros (la IA conserva su generación para no mover el balance).

## Reglas de la Fase 4 de la auditoría (contrato del DT)

- **Sueldo del DT fijo al firmar:** `Manager.contractWage` (£ semanales) se fija al firmar (`signFromMarket`), confirmar al interino, en el primer DT de la carrera y al renovar (en el cierre se reprecia con la división de la temporada que viene, `repriceManagerWage(club, tier)`). Mientras dure el contrato no sigue a la división: `managerWage` devuelve `contractWage`, y la diferencia contra el estándar de la división nueva cae en `infraWeekly` (ahorro tras un ascenso, costo extra tras un descenso). Sin `contractWage` (partidas viejas, DT de la IA): estándar de la división × `wageFactor`, como antes. Cambiar de DT o renovar es la única forma de repreciarlo.
- **Compensación:** la que paga el usuario en `signFromMarket` se acredita en `managerIn` al club IA de origen (no se destruye plata).
