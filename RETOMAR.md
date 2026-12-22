# Retomar — estado vivo de Chairman XI

Archivo único de traspaso entre sesiones. Se lee primero y se actualiza (corto) al cerrar cada tarea. Las reglas están en `CLAUDE.md` y en las skills de `.claude/skills/`; la historia, en `RESUMEN.md`.

## Cómo seguir en un chat nuevo

1. El usuario escribe: **"Leé RETOMAR.md y seguí"**.
2. Rama de trabajo: `claude/siguiente-paso` (sale de `main`). `claude/bloque5` ya no se usa.
3. Seguir desde "Próximo paso". Respuestas breves y en español (ver `CLAUDE.md`).

## Estado al 2026-12-22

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

**Estado (2026-12-22): las 4 están terminadas y unidas en `claude/siguiente-paso`, con sus pantallas. Falta el OK del usuario para `main`.**

- **Medido contra las metas:**
  - *Agenda:* siempre la mejor +1,4 puntos, +1,2 % de ingreso, +2,4 de aprobación (cumple).
  - *Campaña:* hay un tipo que se paga en ≤ 3 temporadas en 84 % (Sem 5) y 90 % (Sem 14) de los casos (cumple; N5 en Sem 5, 77 %).
  - *N6–N5:* racha vacía máxima 11 → 4–5 fechas (cumple); fechas sin nada 72 → 63 % (**meta ≤ 55 % NO cumplida**; con 12–13 dilemas daba 57 % y cansaría; la agenda no cuenta en esa medida y ofrece algo cada semana).
  - *Cansancio:* jugadores con 5+ partidos 12,2 → ~16 (en el piso de la meta 16–20); lesiones 5,0 → 5,6 por plantel.
- **Corregido en la revisión del coordinador:** «Siempre los mejores» convenía siempre (+2 a +3 puntos): ahora +0,2 a +1,3 con 4 lesiones más. Club se desbordaba a 320×700 con aviso de quiebra. Frase rota en la opción «Suplentes» de la copa. Sueldo cortado en préstamos de N1.
- **Pruebas que dependían de una sola semilla** (`instalaciones`, `canchaLlena`, `premiosAscenso`): ahora no. Construir todo cuesta lo mismo que antes a igual división (−437 mil contra −464 mil, 40 semillas).
- **N6, primera temporada (600 y 517 semillas, bot competente), publicado → ahora:** fin de partida 8,3 → 5,0 %, ascensos 7,0 → 6,4 %, puntos 52,4 → 52,4. No se volvió más difícil.
- **Próximo paso:** el usuario prueba la vista previa y decide si pasa a `main`. Sin medir de nuevo con todo unido: el juego tardío en N1 (campeón 43 % desde la T2 en la versión publicada).
- Medición de pantallas: `auditoria/pantallas/README.md`. Las ramas `claude/m4-*` ya están unidas.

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
