---
name: reglas-motor
description: Reglas del motor de Chairman XI: partidos Poisson, DT principal-agente, contratos, moral, cierre de temporada, FFP, Copa Continental, IA de los clubes, lesiones, césped, gastronomía y tienda. Usar antes de tocar src/engine (match, season, closing, ai, ffp, continental) o el balance.
---

# Reglas de motor (Chairman XI)

Las reglas generales (arquitectura, principios, verificación) están en `CLAUDE.md`. Acá van las de este tema; si una regla de abajo choca con una más nueva, manda la más nueva (los bloques van en orden).

## Motor de partidos (Poisson transparente)

- `R_eff = OVR_XI + d_moral(−3..+2.5) + d_forma(−1.5..+1.5) + d_tactica(−2..+2) + d_localia(0..+2.5) + d_fisico(−2.5..0)`
- `d_moral = clamp((moralXI − 55) / 12, −3, 2.5)`
- `λ_L = clamp(1.25·e^(0.055·dR), 0.25, 4.50)`
- `λ_V = clamp(1.25·e^(−0.055·dR), 0.20, 4.20)`
- Cada partido devuelve un desglose auditable de 3 barras:
  - Calidad Base XI.
  - Moral + Forma.
  - Táctica + Localía + Físico.
- En la copa también devuelve el resultado de los penales.

## Principal-agente: DT, fichajes, contratos y moral

- **DT:**
  - Atributos: `C/M/S` (1–99: coaching, manejo de grupo, scouting), `Potencial`, `Estilo` (`Posesión/Mixto/Directo`) y `Confianza` (0–100).
  - Con confianza menor a 35, el aporte táctico se topea en 0 y hay −1.0 de OVR. Con menos de 15, renuncia.
  - Progresa si supera la expectativa o asciende, hasta su potencial.
  - **Paciencia (Fase 3 de la auditoría):** toda caída de confianza por un evento negativo (resultado, veto, cambio de estilo, cesión o venta de urgencia de un titular, dilemas, cierre de temporada, negar el permiso en el robo, promesa rota) pasa por `applyManagerConfidence(m, delta)` (`util.ts`): multiplica los deltas negativos por `m.patience ?? 1`; los positivos no. Nunca escribir `confidence` crudo para un evento negativo (lo vigila un test).
  - **IA:** `aiManageSquad` revierte un fichaje abortado (`revertSign`: saca al jugador y devuelve la prima, sin cobrar una venta). Los compradores IA de una oferta necesitan plantel < `maxSquad` y `ffpTransferRoom >= precio`.
- **Acciones del presidente sobre el DT:**
  - **Curso de capacitación:** máximo 1 por temporada y 1 activo a la vez. Cuesta ~2 % del ingreso anual de la división, se paga al empezar y termina en 1–2 semanas: recién ahí suma +1 a +2 en C/M/S, hasta el potencial. Si el DT se va antes (despido, robo, renuncia), se pierde.
  - **Cambio de estilo:** confianza −10 y −1.0 de OVR táctico durante 6 partidos de adaptación.
- **Pedidos de fichaje del DT:**
  - Hay 1 a 3 por ventana: semanas 1–4 y 24–27.
  - Los guía el presupuesto de la ventana (ver Reglas de Fase B). La Directiva (`Formar y Vender`, `Equilibrado`, `Ganar Ya`) sigue en el motor para bots y simulaciones; el humano usa `Equilibrado` y no la ve.
- **Agentes libres en N4–N1:**
  - Prima de firma del 20–35 % del salario anual, y salario +15–25 %.
  - Perfil más veterano.
  - Varianza de adaptación de ±3 OVR en los primeros 10 partidos, mitigada por el scouting.
- **Valuación:** `V_base = 300000 · 1.142^(OVR−60) × M_edad × M_contrato × M_potencial × M_division`.
- **Salario de referencia `W_ref(OVR)`:** interpolación log-lineal de `0.063 × tier.weeklyWageBill`, con anclas en el OVR medio de cada división.
- **Contratos:**
  - Quitar los bonos suma +7–10 % al salario base.
  - Existen la cláusula de rescisión y la rebaja del 20 % por descenso.
  - Personalidades: `Leal`, `Profesional` y `Ambicioso`.
- **Moral individual (0–100):**
  - Un titular que cobra menos del 70 % de `W_ref` queda con la moral topeada en 45 y no renueva.
  - Si 3 o más titulares tienen moral menor a 40, se dispara un contagio de −8 al resto del plantel.
- **Transición anual, en este orden:**
  1. Premio del 40 % de la TV, receso de 8 semanas, aprobación, hinchada, DT, FFP y cláusula de descenso.
  2. Evolución, retiros y vencimientos.
  3. Camada juvenil de 3–5 jugadores (sin tope de plantilla).
  4. Balance anual y recién al final cambia `club.tier`. Sponsors y naming conservan plazo y monto originales.
- Mínimo 16 jugadores por plantel, con arquero autocompletado de emergencia.

## Reglas de cierre de Fase 1 (definitivas)

- **Rescisión:** `0.60 × sueldo semanal × semanas restantes`, con un mínimo simbólico de 4 semanas y nunca más del 100 % de lo que resta. Rescindir siempre cuesta menos que esperar al vencimiento (salvo en las últimas 2 semanas, donde iguala).
- **Sin subsidios al descendido:**
  - El costo de infraestructura no tiene tope: un estadio sobredimensionado paga su mantenimiento real.
  - Paracaídas de deuda de una sola temporada, a −50 % del ingreso de la nueva división.
  - La IA recién descendida vende a sus jugadores sobredimensionados (OVR por encima del máximo de la nueva división) al 85 % del valor de su división anterior, hasta acercar la masa salarial a su tope.
- **Cesiones:**
  - Entrantes: máximo 2 en simultáneo (cuentan en el plantel y pagan el 50 % del sueldo).
  - Salientes: hasta 6 jugadores de cualquier edad, solo en ventanas. Siguen sin ocupar lugar en el plantel, el destino cubre una parte del sueldo (ver Cesiones salientes) y vuelven al cierre de la temporada (siguen desarrollándose afuera).
- **Hinchada:** convergencia asimétrica 25 % / 45 % (ascenso) / 50 % (descenso).
- **Perfiles de riesgo de los dueños IA** (asignados con el RNG al crear la partida, por división):
  - 20 % Agresivos: 85 % del dinero libre a sueldos; devuelven deuda más despacio.
  - 60 % Equilibrados: 60 %.
  - 20 % Austeros: 45 %.
  - Todos retiran como dividendo lo que supera el 50 % del ingreso anual. Meta de solvencia IA a 10 años: banda de 88–94 %.
- **Pedidos del DT:** 1–3 por ventana, uno por cada puesto flojo distinto del XI (del peor al mejor). Si el puesto está por debajo de la banda de la división, busca primero candidatos dentro de la banda. En divisiones con traspasos compara mercado y agentes libres y pide la mejora más grande.

## Otras decisiones de diseño (a revisar)

- **IA:** el excedente sobre el 50 % del ingreso se retira como dividendo; piso salarial del 30 % de la masa de referencia. Si un titular de la IA cobra menos del 70 % de `W_ref`, la IA le sube el sueldo a `W_ref` (la misma regla que castiga al usuario).
- **Plantel estándar:** 11 titulares a `W_ref(T)` y 9 suplentes al OVR cuyo sueldo completa exactamente la masa de referencia.
- **Plantel sin tope (decisión del usuario, 2026-12-18):** ya no hay tope de 25 para nadie. El DT no pide refuerzos si el plantel (más los pedidos pendientes) llega a `SQUAD.longFrom` (28; es un umbral, no un tope); cada pedido reserva su parte del presupuesto de la ventana. Solo queda un freno técnico de 40 (`PLAYERS.maxSquad`, nunca se ve jugando). Lo que limita es la plata (cada jugador cobra su sueldo) y la moral: quien está sano, no cedido y fuera de la convocatoria (XI + 7 suplentes, `SQUAD.matchday` = 18) acumula `idleWeeks` y su objetivo de moral baja 1 punto por semana acumulada (máx. 30; los juveniles ≤ 21, la mitad de rápido; al volver a la convocatoria descuenta 2 por semana). Con la moral < 40 pide irse (`wantsOut` + noticia; se le baja la marca solo cuando juega y recupera ≥ 55). Constantes en `SQUAD` (`tiers.config.ts`). La IA usa la misma regla de moral; su tamaño lo mantiene su propia lógica de sueldos (`aiManageSquad` suelta lo que sobra de `PLAYERS.aiSquad`, la cantera suma hasta `SQUAD.aiIntakeMax` y no compra jugadores del usuario con `SQUAD.aiBuyMax` o más).
- **Scouting:** el DT busca hasta `max(XI + 6, medio de la división + 3) + S/25` OVR.
- **Ofertas por descendidos:** cada jugador por encima del OVR máximo de la división aumenta la chance de recibir ofertas.

## Reglas de Fase 2A (motor)

- **Liquidación justa al descender:** un jugador sobredimensionado (OVR > máximo de su división) que el usuario pone en venta (`setTransferListed`) recibe en la ventana de verano (Sem 1–4) una oferta garantizada de un club de la división de arriba, al 75–85 % de su valor en esa división, con el descuento de Crisis/Boicot. Vale también desde N5 porque el comprador (N4) tiene traspasos pagos, igual que la IA descendida.
- **FFP (N2–N1):** ventana móvil de 3 temporadas (solo cuentan las jugadas en N2–N1), déficit permitido del 10 % del ingreso de cada una; el resultado excluye obras.
  - Leve: multa del 30 % del exceso y −3 puntos.
  - Grave (exceso > 20 % del límite): multa del 50 %, −6 puntos y la temporada siguiente gasto neto en traspasos y primas <= £0 (DT, fichajes e IA lo respetan).
- **Copa Continental:** Top 4 de N1 + campeón de Copa (o el 5°). Cuadro de 16 con rivales generados (OVR 87–90 / 90–93 / 92–95 / 94–96) en las semanas 13, 19, 25 y 37 (final neutral). −0,5 de físico en la fecha de liga de esa semana. Premios: £4,0M por clasificar y £2,5M / £4,0M / £6,0M / £10,0M por ronda ganada (campeón: £26,5M). Aprobación +20 al campeón y +8 a semifinalistas y finalista.
- **Cierre de temporada en 4 pasos** (`g.closing`, persistido e idempotente):
  1. Veredicto: TV por mérito, receso, aprobación, hinchada, DT, FFP y cláusula de descenso.
  2. Contratos: evolución, retiros y vencimientos. El humano decide cada vencido (renovar o dejar libre) y el DT si venció su contrato.
  3. Cantera: 3–5 juveniles; el humano promueve (siempre se puede, sin tope) o descarta.
  4. Resumen: balance, cambio de división, administración, mercado de la IA, historial, trofeos y logros.
  - `advanceWeek(g, { auto: true })` resuelve el cierre solo (vencidos libres, juveniles hasta `SQUAD.autoPromoteTo` (28), DT renovado): **solo bots y simulaciones headless**. El humano siempre decide a mano.
- **Cierre sin recorte (reemplaza a A5):** `trimUserSquad` se quitó; los cedidos que vuelven y los juveniles no se recortan solos. Rescindir o ceder a un jugador limpia sus ofertas, renovación y sugerencia de salida de Pendientes (`dropPlayerDecisions`, A4). `takeLoan` rechaza `NaN` (A10); `migrateGame` no rehace la tarjeta vigente de la búsqueda de DT (A9).
- **Pretemporada:** `confirmPricing` vende los abonos en el momento (una sola vez, Sem 1); `confirmDirective`; `skipToMatchday1` se frena en pedidos del DT, ofertas o alerta de administración. El humano tiene hasta el cierre de la Sem 4 para llegar a 16 jugadores con arquero; si no, autocompletado de emergencia.
- **Selectores puros** (`selectors.ts`, `readiness.ts`): £ exactas y rendimiento en puntos con signo (Fase 4); solo la probabilidad de firma y reacciones sueltas quedan como etiquetas cualitativas.

## Reglas del Bloque 2 (lesiones y estadio)

- **Lesiones (`INJURIES`):** simétricas para todos los clubes. Por jugador del XI y partido: `base × edad × (1 + 0,2 × fatiga) × riesgo del césped del local × entrenamiento (C del DT) × cansancio × pedido de rotación`. Edad: ≤23 ×0,85, 31–33 ×1,4, 34+ ×1,75. En cancha neutral el césped no cuenta. Duración ponderada: ~75 % leves (1–3 sem), ~20 % medias (4–6), ~5 % graves (8–16). Meta: 4–7 por plantel en 38 fechas (medido 5,3).
  - **Azar propio:** cada tirada usa `createRng(hashSeed(seed, 'lesion', temporada, semana, club, jugador, partidos))`. Nunca consume `g.rng`: agregar o cambiar lesiones no mueve partidos, mercado ni creación de carrera.
  - El lesionado no entra al XI ni al banco. DT, IA y selectores planifican con `plannedXI` (bajas de hasta 7 semanas cuentan como disponibles); los partidos usan `bestXI`. El receso cura 8 semanas.
  - **Arquero de emergencia:** si no hay ningún ARQ sano, `bestXI` usa un juvenil sintético (id −1, OVR mínimo de la división − 6, sueldo 0) que no entra al plantel. Un partido o una simulación nunca se traban.
- **Césped (`PITCH`):** arranca en 60 %, cada partido de local no neutral lo gasta 3 puntos. Cuidado semanal:
  - Reducido: −1,875 % de infraestructura y staff (N4 −£300/sem), recupera 0,4 puntos/sem.
  - Estándar: costo £0 (economía previa), recupera 1,4 puntos/sem **solo hasta un techo de 70 %** (si el campo está más alto, no lo recorta). La IA siempre lo usa: en 19 temporadas queda entre ~42 % y 70 % en N6–N1, sin resiembras obligatorias.
  - Intensivo: +3,125 % (N4 +£500/sem), recupera 2,2 puntos/sem hasta 100 %.
  - Resiembra voluntaria: 1,2 % del ingreso anual (N6 £1.440, N4 £30.000), +35 puntos, tope 90 %.
  - En el piso (10 %) la liga obliga a resembrar a 1,5× (N6 £2.160, N4 £45.000), chequeado tras los partidos y antes de recuperar. Aviso único en Noticias al bajar del 20 %.
  - Localía: completa desde 35 %; debajo baja lineal hasta la mitad en el 10 %.
  - Reducido nunca sale gratis: reponer con resiembras lo que deja de recuperar cuesta más que lo que ahorra (N4: £15.600 de ahorro vs £44.571). Mejor césped = menos lesiones de local.
- **Gastronomía y tienda (`VENUES`):** nivel 0 = economía previa. Inversión única + gasto fijo semanal (OpEx) fijado al construir y sumado a infraestructura. La IA construye con las mismas reglas (ver «IA con las mismas reglas»). Cerrar no reintegra la inversión.
  - Gastronomía: +12 % del consumo por nivel. En N6 da pérdida neta; recupero ≈ 2,4 temporadas en N4.
  - Tienda: +40 % de camisetas por nivel (sigue a hinchada, división, figuras y, desde el Bloque 4, al momento deportivo). Recupero 3–3,4 temporadas de N4 para arriba; en N6–N5 no se paga.
- **UI:** Estadio y obras en grilla 2×2 sin scroll (Estadio → Tribunas/Césped; Comercial → Comodidad y palcos/Gastronomía/Tienda), con costo, OpEx, neto y recupero exactos antes de confirmar. Lesionados con semanas en Plantel (lista, ficha y Alertas) y en Noticias; alerta "Sin arquero sano".
- **Partidas viejas:** `migrateGame` valida y recorta césped, cuidado y niveles; los campos faltantes quedan en el valor base.

## Cansancio por jugador y rotación (mejora M4; `load.ts`, `rotation.ts`, constantes `LOAD`)

- **Cansancio (`Player.load?`, 0–100; todos los clubes por igual, sin azar):** jugar suma `31 × edad × puesto` (≤23 ×0,9, ≤29 ×1, ≤31 ×1,1, ≤33 ×1,3, 34+ ×1,5; arquero ×0,35) y cada semana queda el 55 % (menos con centro de entrenamiento, hasta −8,5 puntos en nivel 10). Lesionado y receso: a cero.
- **Efecto:** hasta 35 nada; de 35 a 80 resta hasta 4 de OVR en `effectiveOvr`; desde 25 multiplica el riesgo de lesión (hasta ×3,2 en 100). El riesgo usa la carga con la que entró.
- **Quién es titular:** `bestXI` = once que juega (cansancio y rotación); `usualXI` = titular habitual (moral, sueldos, ídolos, avisos); `plannedXI` (fichajes e IA) ignora el cansancio. No mezclarlos.
- **Pedido al DT (`setRotation`, solo usuario; la IA queda en «equilibrado»):** cuesta 4 de confianza × paciencia y espera 6 semanas. Medido por temporada (N6 y N3, ~108 semillas cada una, mismo punto de partida): «Siempre los mejores» +0,2 a +1,3 puntos y 9,6 lesiones; «Equilibrado» 5,8 lesiones; «Cuidar» −0,8 a −2 puntos y 3,9 lesiones. **Ninguna puede quedar gratis ni ser siempre la mejor:** con «equilibrado» descansando de más (20; 0,3; 6) «titulares» ganaba 2–3 puntos siempre. Calibrar con el OVR medio del once (mucho menos ruido que los puntos) y confirmar con puntos.
- **Pantalla:** Plantel → «Descanso y rotación» (`ui/squad/RotationScreen.tsx`); `tiredCount` cuenta a todos los cansados, `tired` solo los 5 primeros.
- **Copa Nacional (`cupLineup`, 3 opciones, por defecto mixto, vence esa semana):** titulares ≈ +1 OVR en la copa y −1 en la liga siguiente; suplentes y juveniles ≈ −2 y +0,5, moral +5 a quienes juegan y aprobación −3 si quedan afuera. La liga se juega antes que la copa en la semana.
- **Metas (medidas):** jugadores con 5+ partidos ≈ 16 por plantel (meta 16–20, está en el piso; antes 12,2) · lesiones 5,6 (meta 4–7; antes 5,0) · OVR perdido por el once en liga ≤ 0,3 (0,04; 32+ 0,05). Un titular ≤ 29 con un partido por semana casi no lo nota (meta aprobada: por eso `free` queda en 35).
- **Medir de nuevo:** `auditoria/m4-cansancio/medir.ts` (metas, rotaciones, copa, Invariante 1). El golden de `masOpcionesMercado` se compara con el cansancio apagado (`matchGain` 0) y reproduce los números de antes.

## Bloque 5 · Fase 4: rendimiento visible (`readiness.ts`, constantes `READINESS`)

- **`getTeamReadiness(g)`** (puro, sin `g.rng`): `level` (OVR del XI en escala global: puesto entre todos los clubes de todas las divisiones y en la propia, mejor/peor, promedio de la división) y Estado en %. El Estado suma los 5 factores del partido, con las mismas funciones de `match.ts` (`moraleDelta`, `formDelta`, `tacticDelta(club, null)`, `homeDelta`, `physicalDelta`; `homeDelta` se extrajo de `sideFactors`) y los lleva a % entre la suma de mínimos y la de máximos (moral −3…+2,5; forma ±1,5; táctica ±2; localía 0…2,5; físico −2,5…0). Cada factor trae valor con signo, %, causa y qué hacer; `top` = las `READINESS.topImprovements` (3) mayores brechas contra lo alcanzable (moral y localía al tope, táctica al potencial del DT, físico a 0; la forma no suma mejora porque no se compra).
- **1 punto de rendimiento ≈ +3,3 % de chance de ganar** (`winChancePerPoint`: Poisson con las `lambdas` del partido alrededor de un partido parejo; no es 3,4 exacto).
- **`getOptionImpact(g, decisionId, optionId)`** (solo dilemas; otras decisiones → null): arma un clon superficial del club con los efectos de la opción y compara las partes del partido antes y después (base del XI si el protagonista queda afuera, moral, táctica por confianza < 35, localía por banda de aprobación y césped, físico por fatiga). Devuelve moral media del XI, confianza, aprobación, caja, césped y fatiga como antes → después, `performance` (puntos por partido con la localía ponderada `READINESS.homeShare`, semanas del efecto dominante: la moral vuelve sola `moraleWeeks()` ≈ 3, el físico a 0,5 por semana; null = mientras no cambien los resultados, y `winChancePct`), `gameplay` (cambio de banda de aprobación con asistencia y localía; umbrales de confianza 35 / 15 / 40; probabilidades de lesión, protesta o pedido de salida) y `why` (campo opcional de `DilemmaOptionDef`). Los riesgos aleatorios no entran al antes → después (van como probabilidad).
- `getCourseImpact(g)` y `getStyleChangeImpact(g, style)` son los equivalentes para el curso del DT (mejora media de C y M) y el cambio de estilo (−10 de confianza y 6 partidos de adaptación).
- Tests: `src/tests/rendimiento.test.ts` (pureza, coherencia con `simulateMatch`, signos en todos los dilemas, extremos sin NaN, UI).

## Reglas de la Fase 4 de la auditoría (precisión contable, premios, receso)

- **Renglones y FFP:** despedir al DT (`fireManager`) va a `managerOut`, no a `fines`. La resiembra voluntaria del césped va a `infra` y la obligatoria de la liga a `fines`: ambas cuentan en el FFP (`works`, que el FFP excluye, queda solo para obras de estadio). El blindaje del DT se calcula sobre su sueldo real (`managerWage × 52 × shieldRaise`), igual que la compensación; `SOUL.poaching.salaryShare` quedó obsoleta.
- **Liga vs. copas:** `Player.leagueApps`/`leagueGoals` (solo `aftermath` en `'Liga'`; el gol en contra de liga también los descuenta) alimentan `computeAwards` (Goleador, Mejor Jugador, Hinchada) y la titularidad de `idolSeasonEnd`. Partidas viejas sin el campo caen a `apps`/`goals` (`leagueAppsOf`/`leagueGoalsOf` en `soul.ts`). `apps`/`goals` siguen contando todas las competiciones.
- **Juvenil de emergencia (id −1):** nunca es protagonista de un dilema ni entra a `careerApps`/`careerGoals` ni a los récords del club (`recordUserMatch` filtra `id >= 0`). `consumptionBoost` (palcos) tiene tope `ECONOMY.consumptionBoostMax` (+30 %).
- **Receso:** `weeklyRecurring(club, week, weeks > 1)` avanza semana a semana, así el interés de descubierto se cobra sobre el saldo de cada semana y no 8 veces sobre el saldo final.

## Auditoría F6 · A8 (renovación en plena temporada)

`offerRenewal` fuera del cierre deja el sueldo vigente y guarda `Player.pendingWage`: el sueldo nuevo se aplica en la transición (`closingSquad`, junto a `years -= 1`); el cierre (contrato vencido) lo aplica de inmediato. El chequeo de «mal pago» del titular usa `pendingWage ?? wage`.

## Bloque 5 · instalaciones

- **Módulo `facilities.ts` + constantes `FACILITIES` (`tiers.config.ts`).** Construyen el usuario y la IA (ver «IA con las mismas reglas»; los bots de los tests no). Cada nivel es una obra (`Work`) con inversión (fracción creciente del ingreso anual de la división), semanas y un gasto semanal fijo (`opexFixed + opexShare × weeklyInfraStaff`) fijado al construir y sumado a `infraWeekly` (`facilitiesOpex`). No se cierran ni reintegran. `upgradeFacility(g, kind)` inicia la obra (`startWorks` delega); `getFacilityQuotes(g)` es el selector de la UI (nivel, costo, semanas, mantenimiento, efecto de hoy y del próximo nivel, ingreso extra, neto y recupero). Datos en `Stadium.training / medical / museum / parking` (`{ level, opex }`, ausente = 0); `migrateGame` los valida (nivel entero 0..máximo, `opex` finito ≥ 0) y descarta obras sin `opex`.
- **Niveles y efectos acumulados (arrays por nivel en `FACILITIES`, rendimiento decreciente; N1–N5 de entrenamiento/médica y N1–N3 de museo/accesos quedan como antes).** Entrenamiento y médica 0–10; museo y accesos 0–6. `cum(tabla, nivel)` (economy.ts) lee el acumulado; nivel fuera de rango = último/0.

| Nivel | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|
| Coaching (`trainingCoachBonus`, tope 99) | +5 | +10 | +15 | +20 | +25 | +27 | +29 | +30,5 | +32 | +33 |
| Lesiones (`trainingInjuryFactor`) | −5 % | −10 % | −15 % | −20 % | −25 % | −27 % | −29 % | −30,5 % | −31,5 % | −32 % |
| Duración de lesiones (`medicalDurationFactor`, mín. 1 sem.) | −9 % | −18 % | −27 % | −36 % | −45 % | −47,5 % | −49,5 % | −51 % | −52 % | −52,5 % |

| Nivel | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| Demanda de local (`parkingFactor`) | +3 % | +6 % | +9 % | +11 % | +12,5 % | +14 % |
| Museo (parte acumulada del ingreso anual × hinchada × rep.) | 0,02 | 0,04 | 0,06 | 0,075 | 0,088 | 0,10 |

- Museo: ingreso semanal `incomeShare[nivel] × ingreso anual × hinchada relativa (0,4–1,6×) × repFactor / 52`, ledger `museum`. Médica: redondeo al azar con la tirada propia de la lesión (nivel 0 no consume nada).
- **Inversión, obra y mantenimiento crecientes:** `invest` (fracción del ingreso anual de la división) y `weeks` suben por nivel (entrenamiento N10 = 0,65 y 26 sem.; médica 0,48 y 24; museo N6 0,23 y 18; accesos N6 0,31 y 16). El gasto fijo del nivel es `(opexFixed + opexShare × weeklyInfraStaff) × opexGrowth[nivel]` (`facilityLevelOpex(tier, kind, nivelActual)`; ×1 hasta N5 / N3, luego ×1,3…×2,5 en deportivas y ×1,4…×2,2 en museo y accesos). Se fija al construir en `Work.opex`.
- **Calibración:** primer nivel desde N4 recupera en ~4,5–7 temporadas (museo y accesos), N5 5–7, N6 no se paga; los niveles altos (N4–N6 de museo y accesos) son de clubes de división alta y casi nunca se pagan en las bajas; entrenamiento y área médica no rinden en caja (`sporting`, sin recupero). Nunca neto positivo en la primera temporada, en ningún nivel (test con hinchada y reputación al máximo). Nada consume `g.rng`.

## IA con las mismas reglas (rama `claude/b5-ia-construye`)

- **La IA construye** gastronomía, tienda, museo, accesos, centro de entrenamiento y área médica con las MISMAS cotizaciones y costos que el usuario (`worksQuote`, `venueProjection`, `facilityQuoteFor`, `startFacilityFor`): paga la inversión al empezar, la obra dura lo mismo y el mantenimiento semanal se fija al construir y entra en infraestructura. `aiBuild(g, club)` (`ai.ts`) corre una vez por temporada en el cierre (`closingSummary`), justo antes de `aiDividend`, y no consume `g.rng`.
- **Solo con excedente:** la caja por encima de `AI.reserveCap` × ingreso anual (lo que antes se retiraba como dividendo). Gasta como máximo `AI_BUILD.share[perfil]` de ese excedente (Agresivo 90 %, Equilibrado 60 %, Austero 30 %); el resto sigue siendo dividendo. Nunca baja de la reserva ni gasta en rojo.
- **Prioridad:** primero lo que se recupera en su división (gastronomía, tienda, museo, accesos; menor recupero primero, hasta `maxPayback[perfil]` temporadas, con tope de mantenimiento `opexCap[perfil]` del ingreso semanal y de nivel `maxLevel[perfil]`, con un total de `maxEarnerLevels[perfil]` = 3 / 2 / 1 niveles entre las cuatro); en N6–N5 la gastronomía y la tienda no se recuperan, así que no las construye. Con lo que sobra, entrenamiento y área médica hasta `sportingMaxLevel[perfil]` (3 / 2 / 1; solo clubes de N4 o más: `sportingFromTier`). Obras por temporada: `maxBuilds[perfil]` (2 / 1 / 1). Constantes en `AI_BUILD`.
- **Plantel sin tamaño fijo** (`aiManageSquad`, `trimSquad`): ya no suelta lo que sobra de 23. Con la masa salarial en su tope o por encima, fuera de la convocatoria (XI + suplentes hasta `SQUAD.matchday`) conserva solo lo que cabe en `AI_SQUAD.outsiderShare[perfil]` de su masa salarial objetivo (los mejores y con proyección primero) y lo que necesita para cubrir cada puesto (`MIN_BY_POS`); el que pidió irse por falta de minutos sale primero. La cantera de la IA suma sin tope (se recorta por sueldos en el mismo cierre) y el único límite duro es el freno técnico `PLAYERS.maxSquad` (40, respeta la cobertura por puesto). La moral de desuso (`SQUAD.idle`) ya valía para todos. `SQUAD.aiBuyMax` (25) sigue siendo el umbral de necesidad para comprar jugadores del usuario (probado 28: mueve la muestra del Inv 6 sin ganar nada); se quitó `SQUAD.aiIntakeMax`.
- **Calibración (20 semillas × N6/N4/N2/N1 × 12 temporadas, antes → después):** ver el informe de la rama; las anclas de la liga (ingreso y asistencia medios por división), la solvencia IA a 10 años (88–94 %) y la masa salarial se mantienen cerca de lo medido antes. Si la IA sube mucho el ingreso medio, se baja `maxLevel` (no los costos, que son los del usuario). Test: `iaConstruye`.
