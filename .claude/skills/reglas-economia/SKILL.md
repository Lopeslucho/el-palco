---
name: reglas-economia
description: Reglas de economía de Chairman XI: demanda y abonos, aprobación del dueño, taquilla y presupuesto de la ventana (Fase B), asistencia viva y furor (Bloque 4), aviso de quiebra y rescates (Bloque 5). Usar antes de tocar precios, asistencia, hinchada, caja, préstamos, rescates o cualquier número de tiers.config.ts.
---

# Reglas de economía (Chairman XI)

Las reglas generales (arquitectura, principios, verificación) están en `CLAUDE.md`. Acá van las de este tema; si una regla de abajo choca con una más nueva, manda la más nueva (los bloques van en orden).

## Demanda y abonos (anti-exploit)

- `p = P_ticket / P_ref` en `[0.70, 1.50]`. Descuento de abono `d` en `[0, 0.25]`.
- `E(p) = 1 + 0.35·(1 − p)` si `p ≤ 1`; si no, `p^−2.2`.
- Los abonos usan el precio efectivo `p_st = p·(1 − d)`, nunca `d` aislado.
  - Curva propia de abonos (`SEASON_TICKET_CURVE`): `abonados = hinchada × 0,40 × E(0,90) × C(p_st) × aprobación`. C = 70 % núcleo duro (elasticidad 1) + 30 % abonado por conveniencia (logística centrada en 5 % de ahorro, ancho 0,025) + 0,11 de cazadores de ofertas (logística centrada en 15 % de ahorro, ancho 0,015, saturan cerca del 20 %); C = 1 en el estándar (p = 1, d = 10 %). Con p = 1: 0 % → ×0,67; 20 % → ×1,23; 25 % → ×1,29.
  - Fidelidad según la aprobación (`loyaltyByApproval`, interpolada: 30 → 0,5; 45–65 → 0,3; 80 → 0,1): la demanda de liga suma ese peso por cada abonado de más (y lo resta por cada uno de menos) frente al descuento estándar al mismo `p`. Con el estándar no cambia nada (la IA y las anclas quedan iguales).
  - Trade-off buscado (test en `abonos.test.ts`): 20 % deja más caja hoy que 10 %; 25 % deja menos caja hoy que 20 %; en la temporada gana 0 % peleando arriba, 10 % a mitad de tabla y 20 % en una mala campaña.
  - Se cobran 100 % en efectivo en la semana 1.
  - En cada partido de local la entrada suelta se cobra SOLO sobre `Asistencia − AbonadosPresentes`. El consumo y los palcos sí se cobran sobre la asistencia total.
- Techo de hinchada visible: `BaseDiv × (0.70 + 0.60·Rep) × (0.85 + 0.30·Comodidad)`.
  - Convergencia anual hacia el techo: 25 % si el club sigue en la misma división, 50 % al descender (fuga del público casual). Al ascender (Bloque 5 · Fase 2): 18–38 % según el éxito, ver abajo (antes 45 % fijo).

## Aprobación del dueño único (0–100, memoria del 80 % entre temporadas)

- **Asistencia:** desde el Bloque 4 es una curva continua (ver "Reglas del Bloque 4"), no un escalón por banda: 30 → ×0,8; 45–65 → ×1,0; 80+ → ×1,1. Las bandas siguen mandando en todo lo demás.
- **75–100 (Euforia):** sponsors +10 %, localía +2.5.
- **40–74 (Estable):** base 1.0x, localía +1.8.
- **20–39 (Crisis):**
  - Abonos −25 %, sponsors −25 %.
  - Salarios exigidos +20 %, ofertas entrantes −15 %.
  - Localía +0.5.
- **0–19 (Boicot):**
  - Techo de asistencia del 40 %.
  - Abonos −55 %, sponsors −45 %.
  - Salarios +35 %, ofertas −25 %.
  - Localía 0.0.
  - Tras 8 fechas seguidas por debajo de 20, el DT renuncia y los 2 mejores jugadores piden el traspaso.
- Las obras de infraestructura suman como máximo +8 de aprobación por temporada.
- La expectativa sale del ranking salarial de la división.

## Reglas de Fase B (taquilla y presupuesto del DT, rama `claude/taquilla-presupuesto-dt`)

- **Sin doble conteo:** la entrada suelta se cobra solo a `asistencia − abonados presentes`; consumo y palcos, sobre la asistencia total. La UI ya no suma consumo como si fuera "taquilla".
- **Precio congelado:** entrada y descuento se fijan una sola vez, en la Sem 1, con "Fijar precios y vender abonos". Después `setPricing` responde "Los precios quedan fijos hasta la próxima pretemporada." y la pantalla es de solo lectura. Partidas viejas: `pricingDone` ya marcado bloquea igual.
- **Taquilla (UI):** sin "Temporada £", "+£ vs. actual" ni "Taquilla/partido". Solo "Caja de abonos hoy", "Demanda" (`demandLevel`) y "Hinchada" (`pricePerception`: Muy barata / Justa / Cara / Abusiva), y 3 escenarios de ocupación (`getOccupancyScenarios`: Mala campaña / Mitad de tabla / Pelea arriba, aprobación 30 / 55 / 80; desde el Bloque 4 cada uno suma su racha típica y su recta final y da el promedio de la temporada) con "100 % · Llena" cuando la demanda supera la capacidad todo el año.
- **Presupuesto de la ventana (`WINDOW_BUDGET`):** se elige al abrir cada ventana (Sem 1 y Sem 24), como pendiente o desde Mercado → Pedidos del DT.
  - Escalones: Austeridad (techo £0, 0–1 pedidos), Bajo (5 % del ingreso anual, 1–2), Medio (12 %, 2–3, estándar), Alto (22 %, 3–4). Tope duro: 4 pedidos. N6–N5: techo £0 (sin traspasos pagos); la UI muestra pedidos y masa salarial en vez de £0.
  - Margen de masa salarial al elegir: tope = `min(masa de referencia, tope vigente) + margen × masa de referencia`, con margen 0 / 10 / 30 / 45 %. No se compone ventana tras ventana, Austeridad nunca sube el tope y nunca baja un tope mayor.
  - Un escalón se deshabilita si la caja no lo cubre, si hay sanción FFP (gasto neto £0) o, el Alto, si la confianza del DT es menor a 40.
  - Es un techo real: aprobar o contraofertar un pedido que lo supera se rechaza. Nunca rompe caja, FFP ni margen salarial.
  - Al elegir, el DT arma los pedidos en el momento (reparto justo del techo entre pedidos). Austeridad solo pide (cesión o libre sin costo) si hay puestos flojos o menos de 16 jugadores.
  - Si el humano avanza sin elegir, o en simulaciones `auto` y partidas viejas, se aplica el escalón estándar (Medio o el mayor disponible por debajo) sin subir el tope de sueldos, con una noticia.
  - `setBudgets` ya no edita el techo de traspasos cuando hay presupuesto de ventana: Mercado → Sueldos y récords edita solo el tope de sueldos.
- **Orden de la Sem 1:** sponsor y naming, después "Fijar precios y vender abonos", y recién ahí el presupuesto de la ventana (`getUrgentDecisions` y el flujo de Pendientes respetan ese orden). Antes de vender los abonos `setWindowBudget` responde "Primero fijá los precios y vendé los abonos…" y los escalones figuran como "Primero fijá los precios", así la caja ya incluye lo cobrado.
- **Precio y hinchada (`PRICE_FAN_EFFECT`):** la convergencia anual de la hinchada se multiplica según la percepción del precio de la temporada. Crecimiento: Muy barata ×1,2 / Justa ×1 / Cara ×0,6 / Abusiva ×0,25. Caída: ×0,8 / ×1 / ×1,3 / ×1,6. Justa no cambia nada; la IA usa precio justo.
- **Bots:** venden los abonos antes de elegir escalón y solo eligen uno cuyo techo más una temporada del margen de sueldos que habilita entra en el dinero que quieren arriesgar.

## Reglas del Bloque 4 (asistencia viva y furor, rama `claude/asistencia-y-furor`)

- **Una sola fórmula para todos (IA y usuario):** demanda de liga = `hinchada × E(p) × curvaAprobación × furor` + fidelidad de los abonados. El furor se calcula con la tabla y la racha **antes** de jugar la fecha y solo mueve la entrada suelta: los abonos de la Sem 1 no lo ven (curva de abonos y trade-off 0 / 10 / 20 / 25 % intactos, `abonos.test.ts` sin cambios).
- **Curva de aprobación (`ATTENDANCE_LIVE.approvalCurve`, `approvalAttendance`):** interpolación lineal 30 → 0,8; 45 → 1,0; 65 → 1,0; 80 → 1,1, fija fuera del rango. Coincide con las bandas viejas en 30 / 55 / 80 y no salta en 40 ni en 75. El Boicot conserva su techo del 40 % de la hinchada; las demás consecuencias de las bandas (abonos, sponsors, sueldos, ofertas, localía, camisetas, despidos y boicot) no cambian.
- **Racha (`winStreak` / `winlessRun` en `util.ts`, memoria de 5 partidos):** 2 / 3 / 4+ victorias seguidas → +8 / +12 / +15 %; 3 / 4 / 5 sin ganar → −6 / −8 / −10 %.
- **Recta final (`ATTENDANCE_LIVE.stretch`, `furor.ts`):** últimas 12 fechas. Zona de pelea: Top 4 en N1 (Copa Continental) y los 6 primeros en N2–N6 (ascenso directo y play-off). Pelea quien está en la zona o a `max(2, 0,25 × fechas que quedan)` puntos o menos del último de la zona (3 con 12 por jugar): +18 %. Mitad de tabla sin nada en juego y zona de descenso (últimos 3): −12 %. Furor total = racha × recta final (rango real 0,79–1,36; topes 0,75–1,40).
- **Clásico:** `max(1, furor)` (nunca castiga). **Copa:** sin furor, con la curva. Asistencia siempre ≤ capacidad.
- **Entradas agotadas (contrato de UI):** cada partido de local con taquilla (liga, clásico, copa y semis de play-off) guarda `MatchResult.capacity` (capacidad física) y `MatchResult.demand` (demanda sin tope, redondeada, nunca menor que los abonados presentes), opcionales. `soldOutInfo(r)` → `{ soldOut: asistencia ≥ 98 % (`SOLD_OUT.share`) de la capacidad o demanda > capacidad, turnedAway: max(0, round(demanda − capacidad)) }`; partidas viejas sin los campos → no agotado. `isSoldOut(r)` es el atajo.
- **Escenarios de Taquilla:** Mala campaña (aprobación 30, 3 sin ganar, zona de descenso), Mitad de tabla (55, sin racha, mitad), Pelea arriba (80, 2 victorias, pelea); ocupación = 26/38 con la racha + 12/38 con racha × recta final. Misma API.
- **Tienda reactiva (`SHOP_MOMENT`, solo con Tienda):** el momento deportivo multiplica el extra de la tienda (no las camisetas base): Top 4 o 3+ victorias seguidas +15 % cada uno (tope +25 %); zona de descenso o 3+ sin ganar −10 %. La tabla cuenta desde la fecha 5. Gastronomía sin bono nuevo: gana sola con más público.
- **Dilema `camisetas-agotadas` (éxito, INSTITUCIONAL, protagonista = figura):** en liga con el club en el Top 4 o con 3+ victorias seguidas. A "Encargar una tanda extra" (−0,4 % del ingreso, +20 % de camisetas hasta el cierre en `Club.merchBoost`, aprobación +1), B "Edición limitada más cara" (+0,5 %, aprobación −4), C "Esperar la reposición normal" (equilibrada: −0,1 %, aprobación −1). `merchBoost` es opcional, se borra al empezar la temporada siguiente y `migrateGame` lo valida (tope 0,5).
- **Bloque 5 · Fase 2 cambia dos cosas de este bloque:** la capacidad estándar baja de 1,6 a 1,3 veces la asistencia media y la demanda de liga suma el factor por posición en la tabla (ver «Bloque 5 · Fase 2»). Las cifras medidas de abajo son de antes de esa fase.
- **Medido (bot competente, semillas 1–150, hasta 3 temporadas en la división de arranque):** ocupación Top 4 61 → 66 % (pico medio 88–93 %, máximo 100 %, 1–2,5 % de los partidos agotados) y mitad de tabla 59–60 → 58,5–59,3 % en N6 / N4 / N2; asistencia media de la liga +0,01 / +0,26 / +0,04 %. Dentro de los rangos pedidos el Top 4 no llega a 70 %: solo 25–29 % de sus partidos de local llegan con 2+ victorias seguidas y la recta final es el 31 % de los partidos (la aprobación en los partidos ronda 54 y la curva casi no separa). Tienda: N6 sigue en pérdida; N4 recupera en 3,4 temporadas (2,8 peleando arriba, 4,0 abajo).

## Reglas del Bloque 5 · Fase 1 (quiebra y rescates)

- **Aviso previo (`getSolvencyForecast`, `rescue.ts`, `SOLVENCY`):** proyección pura (no muta `g`, no toca `g.rng`) semana a semana desde la semana actual hasta el cierre y las 8 semanas de receso: TV fija por fecha, sponsor/naming/camisetas prorrateados, taquilla y consumo esperados de los partidos de local que quedan (`leagueAttendance` + `matchIncome`), abonos de la Sem 1 si aún no se vendieron, sueldos (con la rebaja en curso), infraestructura, cuotas de préstamos hasta que terminan, interés sobre el saldo negativo y TV por mérito con el puesto de hoy (sin partidos, la media). Sin copa, continental ni premios (conservador). `weeksToCap` = semanas hasta quedar bajo `−clubDebtCap` (0 si ya está; null si no cae). Rojo: alerta de administración o ≤ 4 semanas; amarillo: ≤ 12; si no, ok.
- **Pendientes:** ítem `solvency` ("Riesgo de quiebra", `detail` = summary, `weeksLeft` = `weeksToCap`; alta si rojo, media si amarillo) SOLO sin alerta de administración (esa ya tiene el ítem `admin`).
- **Ánimo (`rescueMood`):** `dilemmaMood` → éxito = buena, crisis = mala, neutral = normal; el último de la tabla (con partidos jugados) es siempre mala.
- **Rescates (`RESCUE`, `getRescueOptions`, `applyRescue`):** solo con aviso amarillo o rojo (si no, "Solo con riesgo de quiebra"), una vez por temporada (`Club.rescueUsed`, se vacía en `startSeason`) y nunca durante el cierre. Cada cláusula lleva sus números (≤ 90 caracteres) y el efecto en rendimiento como Δmoral / 12. Los bots nunca los usan. Montos sobre el ingreso anual de la división.
  - **Préstamo** (N4+): 20 / 16 / 12 % (buena / normal / mala), interés simple 12 / 15 / 18 % anual, 52 cuotas; respeta el tope bancario (`loanMaxRatio`). Siempre se devuelve más.
  - **Colecta:** aprobación mínima 40 / 45 / 55; caja 2 / 1,5 / 1 %, ingreso `fanFund` ("Colecta de la afición"). Presión `Club.fanPressure` (las caídas de aprobación por resultado ×1,5 / 1,75 / 2 hasta el cierre) y moral −2 / −4 / −6 a todo el plantel.
  - **Rebaja (8 semanas):** −20 / −15 / −10 %. Aceptan: buena todos, normal Leal y Profesional, mala solo Leal. Moral −2 / −5 / −8 a los que aceptan. En mala, cada Ambicioso que se niega pide irse con 30 % (`soulRng`). El sueldo del jugador no se toca: `Club.wageCut` resta el ahorro exacto en `weeklyRecurring` y se extingue solo.
  - **Venta de urgencia** (N4+, ventana abierta): hasta 5 no cedidos de más valor, sin bajar de 16 ni quedarse sin arquero, al 75 / 70 / 65 % del valor; comprador IA de la misma división o superior con caja suficiente, elegido con `soulRng` (igual en vista previa y venta). −6 de confianza del DT si era titular habitual, `idolExitPenalty` si es ídolo; usa `sellPlayer` (`transfersIn`).
  - **Sponsor auxiliar:** no en mala; en normal solo en la mitad de arriba. Caja 3 / 2 % en `sponsor`, aprobación −3 y camisetas −15 % (`Club.merchCut`) hasta el cierre.
- **Guardado:** `rescueUsed`, `fanPressure`, `merchCut` y `wageCut` son opcionales y se validan en `migrateGame`.

## Reglas del Bloque 5 · Fase 2 (cancha llena, ampliaciones, sponsor que sigue al éxito)

- **Cancha llena:** `ECONOMY.stdCapacityFactor` 1,3 (era 1,6); los pisos de capacidad al armar el club (hinchada × 1,2 IA, × 1,3 usuario) son `ECONOMY.capacityFloorAi / capacityFloorUser`. Factor de demanda por posición (`ATTENDANCE_LIVE.position`, `positionDemand(pos, fecha)`): lineal de 1,24 el 1.º a 0,76 el 20.º, media 1, desde la fecha 6; multiplica la demanda de liga de TODOS los clubes junto con el furor (`seasonWeek.playLeague`). Clásico y copa no lo usan. `getOccupancyScenarios` no lo incluye (sigue con aprobación + racha + recta final).
- **Taquilla por partido:** cada partido de local con taquilla guarda `MatchResult.gate` (= entradas sueltas + consumo + palcos, lo mismo que entra a caja). `Game.gateLog` (solo el usuario, se vacía en `startSeason`) alimenta `getGateLines(g)` (más reciente primero; incluye copa y semis de play-off).
- **Ampliaciones (`expansion.ts`, `EXPANSION`, `startExpansion`, `getExpansionQuotes`):** chica +15 % / 8 sem / cierra 5 %, mediana +35 % / 14 sem / 10 % / −5 % por butaca, grande +75 % / 24 sem / 20 % / −10 %, temporal +20 % / 2 sem. Las butacas salen de la capacidad base (`baseCapacity`: sin tribuna temporal y contando las cerradas). Costo por butaca = entrada de referencia × 25 partidos × 0,9 × factor del tamaño. Una ampliación a la vez (también bloquea una obra vieja de `capacity`). Al iniciar: paga (`works`), `stadium.capacity −= closed` y la obra guarda `size` y `closed`; al terminar vuelven las cerradas y suma `amount`. Las obras avanzan durante las 8 semanas del receso (`beginClosing` llama `progressWorks` 8 veces). La temporal se alquila por lo que queda de la temporada (0,7 × entrada × partidos de local que quedan × butacas), no reintegra y se desarma al empezar el cierre (`disarmTemporaryStands`; el alquiler pendiente se pierde). Mantenimiento: ya escala con `baseCapacity`. La cotización informa costo, butacas cerradas, mantenimiento extra, hinchas que quedaron afuera esta temporada (del `gateLog`) y recupero estimado. Sin exploit: no hay reventa ni reintegro; ampliar lo que no se llena solo suma costo. La IA (`aiExpansion` en `aiPreseason`) amplía si la hinchada supera `AI.expandAt` de la capacidad base y tiene caja para 1,5 obras: chica, mediana desde ×1,1, grande desde ×1,4. Partidas viejas: obras de `capacity` sin `size` suman su `amount` y `migrateGame` valida `size`, `closed` y `tempSeats`.
- **Hinchada al ascender (`PROMOTION_FANS`, `promotionConvergence`):** la convergencia al ascender va de 18 a 38 % según cómo se ascendió (campeón +0,5, 2.º +0,25, play-off 0, base 0,25) y los puntos contra lo esperado (±0,004 por punto, tope ±0,25). El diseño pedía 25–45 %, pero medido daba ×1,6 de media (N6→N5 ×1,9, sobre la meta ×1,3–1,6). `convergeFanbase` sin tasa explícita conserva 45 % (tests viejos).
- **Sponsor que sigue al éxito (`sponsorPoach.ts`, `SPONSOR_POACH`):** una vez por temporada (`soul.sponsorPoachSeason`), semanas 12–30, con sponsor principal, si el club va 3+ puestos mejor que `expectedRank`, está en el Top 4 o lleva 4+ victorias; azar `soulRng(g, 'sponsorPoach')` 12 % semanal (nunca `g.rng`); solo el usuario. Opciones `A` (cambiar: otro sponsor paga la rescisión, +25–40 % según el puesto, 2 temporadas, cláusula `Contract.relegationCut` −40 % si desciende, se aplica en `closingSummary`), `B` (renovar: el actual iguala +10–15 %, 2 temporadas fijas, inmune a descensos), `C` (seguir igual, por defecto; vence a las 2 semanas). Base de la oferta: el anual más el premio del sponsor por objetivos si va camino a cobrarlo. `getDecisionConsequences`: `annual` = monto del contrato de la opción (0 en C), `cash` 0. Ninguna domina: A gana si sigue arriba, B si desciende, C si asciende (el contrato corto se renegocia con la división nueva y A y B lo bloquean).
- **Presupuesto:** `BudgetTierOption.wageMarginAnnual` = (tope de sueldos del escalón − masa actual, ≥ 0) × 52.
- **Medido (bot competente, gasto estándar, resultado operativo / ingreso de la división; antes → después):** ver el informe de la fase; la ocupación pasa de 66 / 60 / 55 % a 90 / 76 / 62 % (Top 4 / 5–12 / 13–20) y el Top 4 sube su £/partido ~15 % mientras la zona baja baja ~10 %.
