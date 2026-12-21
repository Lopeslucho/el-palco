# Retomar — estado vivo de Chairman XI

Archivo único de traspaso entre sesiones. Se lee primero y se actualiza (corto) al cerrar cada tarea. Las reglas están en `CLAUDE.md` y en las skills de `.claude/skills/`; la historia, en `RESUMEN.md`.

## Cómo seguir en un chat nuevo

1. El usuario escribe: **"Leé RETOMAR.md y seguí"**.
2. Rama de trabajo: `claude/siguiente-paso` (sale de `main`). `claude/bloque5` ya no se usa.
3. Seguir desde "Próximo paso". Respuestas breves y en español (ver `CLAUDE.md`).

## Estado al 2026-12-21

- **`main` (juego publicado, `16694a9`):** Bloques 4 y 5, las 6 funciones nuevas, precios más bajos, más opciones en las elecciones y contrapesos del juego tardío (PR #1, OK del usuario: "Pasalo"). Candado: nada a `main` ni a Pages sin OK explícito.
- **En `claude/siguiente-paso`, sin publicar:** revisión de las elecciones con datos reales (abajo). Vista previa: https://claude.ai/artifact/Q5VT27UEpBAKz4UDFEw9JW.

## Revisión del 2026-12-21 (lo publicado, medido con datos reales del motor)

- **Pantallas:** 101 elecciones reales (los 50 dilemas y 51 de los demás tipos) a 360×800 y 320×700 con las fuentes reales. Había 16 desbordes a 320×700 y 21 dilemas con la situación cortada con «…». Las pruebas de la tanda usaban datos falsos y no lo vieron. Corregido: ofertas, salida sugerida y sponsor que sigue al éxito van siempre en lista compacta (`ALWAYS_COMPACT`) y la situación se lee entera.
- **Textos corregidos:** «pase lo que pase» en contratos con cláusula de descenso, montos sin formato y repetidos en sponsors, una frase cortada en la salida sugerida y dos consejos con cantidades viejas. Los vigila `textosElecciones.test.ts`.
- **Contrapesos:** confirmados sobre lo publicado (24 semillas desde N1): campeón en 43 % de las temporadas desde la T2; caja a la T8 2,4× el ingreso (máx. 3,5×). El campeón de N1 suma ~85 puntos (antes 73; real ~89). Ojo: el bot competente ahora invierte el excedente (`spendSurplus`), así que parte de la baja de caja es del bot y no solo de las reglas.
- **Ritmo (sin cambios desde el primer día):** en 69–73 % de las fechas de liga no hay nada que decidir; ~20 decisiones por temporada; rachas vacías de hasta 14 fechas en N6.
- **Campaña en la ciudad:** no está disponible al empezar en ninguna división (la hinchada arranca en su techo). Se habilita en ~55 % de las temporadas, pero solo en 22 de 89 se paga alguna vez: con el estadio lleno, más hinchas no dejan más plata.
- **Plantel:** `bestXI` elige siempre a los mismos 11 y el cansancio es del club, no del jugador: los suplentes solo sirven ante lesiones.

## Próximo paso (propuesto al usuario, falta su OK)

Ver la propuesta en el chat del 2026-12-21: (1) agenda semanal del presidente, (2) cansancio por jugador y rotación, (3) primera temporada en N6 con más actividad, (4) arreglar la campaña en la ciudad.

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
