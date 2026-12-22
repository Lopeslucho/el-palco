# Retomar — estado vivo de Chairman XI

Archivo único de traspaso entre sesiones. Se lee primero y se actualiza (corto) al cerrar cada tarea. Las reglas están en `CLAUDE.md` y en las skills de `.claude/skills/`; la historia, en `RESUMEN.md`.

## Cómo seguir en un chat nuevo

1. El usuario escribe: **"Leé RETOMAR.md y seguí"**.
2. Rama de trabajo: `claude/siguiente-paso` (sale de `main`). `claude/bloque5` ya no se usa.
3. Seguir desde "Próximo paso". Respuestas breves y en español (ver `CLAUDE.md`).

## Estado al 2026-12-21

- **`main` (juego publicado):** Bloques 4 y 5, las 6 funciones nuevas, precios más bajos, más opciones en las elecciones y contrapesos del juego tardío (PR #1, OK del usuario: "Pasalo"). Candado: nada a `main` ni a Pages sin OK explícito.
- **También en `main` desde el 2026-12-22** (OK del usuario: "Publicala"): la revisión de las elecciones con datos reales (abajo). Vista previa: https://claude.ai/artifact/Q5VT27UEpBAKz4UDFEw9JW.

## Revisión del 2026-12-21 (lo publicado, medido con datos reales del motor)

- **Pantallas:** 101 elecciones reales (los 50 dilemas y 51 de los demás tipos) a 360×800 y 320×700 con las fuentes reales. Había 16 desbordes a 320×700 y 21 dilemas con la situación cortada con «…». Las pruebas de la tanda usaban datos falsos y no lo vieron. Corregido: ofertas, salida sugerida y sponsor que sigue al éxito van siempre en lista compacta (`ALWAYS_COMPACT`) y la situación se lee entera.
- **Textos corregidos:** «pase lo que pase» en contratos con cláusula de descenso, montos sin formato y repetidos en sponsors, una frase cortada en la salida sugerida y dos consejos con cantidades viejas. Los vigila `textosElecciones.test.ts`.
- **Contrapesos:** confirmados sobre lo publicado (24 semillas desde N1): campeón en 43 % de las temporadas desde la T2; caja a la T8 2,4× el ingreso (máx. 3,5×). El campeón de N1 suma ~85 puntos (antes 73; real ~89). Ojo: el bot competente ahora invierte el excedente (`spendSurplus`), así que parte de la baja de caja es del bot y no solo de las reglas.
- **Ritmo (sin cambios desde el primer día):** en 69–73 % de las fechas de liga no hay nada que decidir; ~20 decisiones por temporada; rachas vacías de hasta 14 fechas en N6.
- **Campaña en la ciudad:** no está disponible al empezar en ninguna división (la hinchada arranca en su techo). Se habilita en ~55 % de las temporadas, pero solo en 22 de 89 se paga alguna vez: con el estadio lleno, más hinchas no dejan más plata.
- **Plantel:** `bestXI` elige siempre a los mismos 11 y el cansancio es del club, no del jugador: los suplentes solo sirven ante lesiones.

## Las 4 mejoras (aprobadas por el usuario, 2026-12-22: "Construir las 4")

Base común: solo sumar; constantes en `tiers.config.ts`; campos nuevos opcionales; azar nuevo con `soulRng` / `createRng(hashSeed(...))`, nunca `g.rng`; los números que ve el jugador salen de selectores. Nada de esto va a `main` sin OK.

1. **Agenda semanal del presidente (`agenda.ts`, `AGENDA`, solo el usuario).** Cada semana de temporada regular (Sem 1–42), 3 acciones de un catálogo de ~12, elegidas con sub-semilla y con más peso a las que vienen al caso; se hace **una o ninguna**. Es opcional: nunca bloquea ni cuenta como pendiente.
   - Cada acción tiene un costo (caja, confianza del DT, moral o aprobación) y depende del momento: bien elegida ayuda, mal elegida resta (p. ej. hablar con el capitán sirve en mala racha y molesta en buena; una nota optimista es una apuesta al próximo partido y se resuelve al jugarlo). El jugador tiene que poder deducirlo de una pista en el texto.
   - La misma acción no vuelve por 4 semanas. Efectos chicos.
   - Metas: eligiendo siempre la mejor, ≤ +3 puntos de liga, ≤ +1,5 % del ingreso y ≤ +6 de aprobación por temporada frente a no usarla; eligiendo al azar, ~0; ninguna acción es la mejor en más del 25 % de las semanas en que aparece alguna. Los bots de los tests no la usan (invariantes intactos).
   - UI: ocupa la casilla «Pendientes» de Club cuando no hay nada pendiente.
2. **Cansancio por jugador y rotación (`LOAD`, todos los clubes por igual).** `Player.load?` 0–100: sube al jugar (más con la edad), baja cada semana (mejor con centro de entrenamiento). Hasta un umbral no pasa nada; por encima resta hasta ~4 de OVR efectivo y sube el riesgo de lesión. Al entrar en `effectiveOvr`, el DT rota solo. Planificación (`plannedXI`, mercado, IA) y estatus de titular ignoran el cansancio.
   - Pedido al DT: «Siempre los mejores / Equilibrado / Cuidar a los titulares»; cambiarlo cuesta confianza.
   - Copa Nacional: decisión antes de cada ronda en la que el club sigue vivo (titulares / mixto / suplentes y juveniles), con costo real en cada una; por defecto, mixto.
   - Metas: con un partido por semana, un titular ≤ 29 años casi no lo nota; en semanas de copa y en 32+ sí. Jugadores con 5+ partidos por club y temporada: subir a 16–20. Realismo e invariantes en sus bandas, sin tocar los tests.
3. **N6–N5 más activas (dilemas).** 14 plantillas nuevas de club chico (N6–N5, 4 opciones), ritmo propio en N6–N5 (9–11 por temporada, separación 2 semanas, tope 13) y primera temporada suave como hoy. Metas: en la primera temporada de N6, racha vacía máxima ≤ 6 fechas y ≤ 55 % de fechas sin nada (hoy 14 y 71 %), sin que los dilemas cambien el resultado económico anual en más de ±1 % del ingreso.
4. **Campaña en la ciudad con 3 tipos (`cityCampaign.ts`).** «Sumar hinchas» (la actual; sirve lejos del techo), «Llenar la cancha» (más demanda de entrada suelta 8 semanas; sirve con lugares vacíos) y «Vender la marca» (camisetas y próxima oferta de sponsor; sirve con el estadio lleno y buen momento). Una por temporada. Metas: en ≥ 80 % de las temporadas hay un tipo que se paga en ≤ 3 temporadas; ninguno en menos de 1; ninguno es el mejor en más del 60 % de los casos; el tipo equivocado no se paga.

- **Unido en `claude/siguiente-paso`:** agenda y campaña (716/716 en su rama) y N6–N5 (706/706 en la suya). N6–N5, primera temporada, 100 semillas: racha vacía máxima 11 → 4–5 (meta ≤ 6, cumplida); fechas sin nada 72 → 63 % (**meta ≤ 55 % NO cumplida**; se acepta: con 12–13 dilemas daba 57 % y cansaría, y la agenda, que no cuenta en esa medida, ofrece algo cada semana).
- **En curso (retomado 2026-12-22 04:31 de Argentina):** `/home/user/w-m4-can` (`claude/m4-cansancio`) y `/home/user/w-m4-ui` (`claude/m4-ui`, sale de la agenda), con autosave. Falta después: pantalla de rotación en Plantel, unir y medir todo junto (al unir cansancio, revisar el golden de `masOpcionesMercado` y la racha de `dilemasClubChico`).
- **Al retomar (criterio del coordinador):**
  - *Cansancio (`f33e41d`, sin terminar):* no seguir moviendo `LOAD` hasta que pasen semillas sueltas: eso ajusta al azar, no al juego. Elegir `LOAD` por las metas y después mirar cada test que falla por lo que quiere probar. Golden de `masOpcionesMercado`: se puede regenerar (cambió la mecánica de todos los partidos) solo si se prueba aparte que las opciones nuevas siguen sin consumir `g.rng`. `premiosAscenso` y `canchaLlena`: buscar una semilla donde se dé la situación, sin aflojar lo que comprueban. `continentalCampeon`: simular la recuperación entre rondas. **Inv1 de `economy` (9 de 10):** comparar antes y después con ≥ 30 semillas; si empeora de verdad, corregir el motor; si es ruido, avisar al usuario antes de tocar el test. Falta medir las 3 rotaciones y las 3 opciones de copa.
  - *Agenda y campaña (`4ddbf97`):* motor terminado, falta la suite completa y el build. Revisar «Llenar la cancha»: devuelve ~1,2× su costo en 8 semanas; si siempre que está disponible gana, le falta un costo real.
- **Reparto:** A `claude/m4-cansancio` (2), B `claude/m4-agenda` (1 y 4), después C `claude/m4-n6` (3) y pantallas `claude/m4-ui`. El coordinador revisa, une, mide con datos reales y publica la vista previa.

## Decisiones del usuario vigentes

- **No le gustaron:** playtest con personas, botón "Avanzar hasta lo importante", metas cortas cada 4–6 fechas, PWA/instalable, sonido, Municipio, Asamblea de socios. **No le interesa** revisar partidas guardadas de versiones anteriores (2026-12-21).
- **Descartadas:** Stryker, Optuna, penaltyblog, engsoccerdata, inkjs, valibot, lz-string, Lighthouse. "Todavía no": repos de arquitectura (Game Programming Patterns, bulletproof-react, ADR, Immer, XState). Sin decidir: dependency-cruiser, cspell, axe-core.
- **Pedidos del DT:** siempre 3 opciones (aprobar / contraofertar / vetar).
- **Elecciones:** mínimo 3 opciones y hasta 5 solo donde sean realmente distintas.
- Sin Gemini (2026-12-17). El 2026-12-20 pidió consultarlo una vez y después lo dejó ("ok entonces por ahora no").

## Modo de trabajo

- Agentes: ver `CLAUDE.md` (máximo 2 sobre el motor, worktree propio, `scripts/autosave.sh`).
- Medir pantallas con estados reales del motor, no con datos falsos, y sobre el resultado ya unido.

## Datos útiles

- Medidas del motor: +1 de rendimiento ≈ +3,3 pp de victoria ≈ +0,10 pts por partido; la moral es la mayor diferencia típica (~1,7).
- Invariante 6 (bots: el que arbitra asciende más que el que no hace nada) es sensible a cuánto azar consume `g.rng`. Si un cambio lo voltea, mover la lógica nueva sin cambiar las tiradas.
- Worktrees de agentes en `/home/user/w-*`, con `node_modules` enlazado al del repo principal, y `scripts/autosave.sh` en segundo plano.
