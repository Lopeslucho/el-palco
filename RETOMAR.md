# Retomar — estado vivo de Chairman XI

Archivo único de traspaso entre sesiones. Se lee primero y se actualiza (corto) al cerrar cada tarea. Las reglas están en `CLAUDE.md` y en las skills de `.claude/skills/`; la historia vieja, en `RESUMEN.md`.

## Próximo cambio de chat (acordado, 2026-12-20)

Al terminar la tanda en curso (exigencias + ofertas + IA que construye), unir, verificar, pasar el link al usuario y **seguir en un chat nuevo** con: "Hacé checkout de claude/bloque5, leé RETOMAR.md y seguí".

## Cómo seguir en un chat nuevo

1. El usuario escribe: **"Leé RETOMAR.md y seguí"**.
2. Si este archivo no está en la rama que se clonó (`main`), traer la rama de trabajo: `git fetch origin claude/bloque5 && git checkout claude/bloque5`, y releer `CLAUDE.md` (las skills de esa rama se leen como archivos).
3. Seguir desde "Próximo paso". Respuestas breves y en español (ver `CLAUDE.md`).

## Estado al 2026-12-14


- **`main` (juego publicado):** desde el 2026-12-21 incluye el Bloque 4, el Bloque 5 y la línea "Siguiente paso" completa (6 funciones nuevas, precios más bajos, más opciones en las elecciones y contrapesos del juego tardío), unidos con el PR #1 por OK del usuario ("Pasalo"). Candado: nada a `main` ni a Pages sin OK explícito del usuario.
- **Rama de trabajo: `claude/bloque5`**. Incluye el Bloque 4 (asistencia viva y furor, `claude/asistencia-y-furor`), que se rehace en la Fase 2.
- **Bloque 5** (diseño aprobado en `DISENO_BLOQUE5.md`; una fase por vez y frenar al terminar cada una):
  - **Fase 1 — flujo, alertas y rescates: TERMINADA** (2026-12-14, 254/254 tests). Motor `rescue.ts` (aviso previo de quiebra y 5 rescates) + UI (botón fijo `ActionDock`, `SequenceView`, elegir + confirmar, Alertas, pantalla de rescates). Vista previa privada (se actualiza en el mismo link): https://claude.ai/artifact/Q5VT27UEpBAKz4UDFEw9JW. Falta que el usuario la pruebe.
  - **Fase 2 — estadio lleno** (rehace el Bloque 4): capacidad ≈ 1,35 × hinchada, factor por posición, taquilla por partido visible, ampliaciones chica/mediana/grande/tribuna temporal que restan capacidad durante la obra, hinchada al ascender según el éxito (lo calibra Claude).
  - **Fase 3 — mercado vivo:** pedidos del DT en toda la ventana según su calidad, ofertas por cualquier jugador (compradores de N4+ para N6–N5), contraoferta, mercado por necesidad.
  - **Fase 4 — rendimiento y dilemas:** "Nivel del plantel" (escala global) vs "Estado del equipo" (relativo a su máximo), deltas visibles en las opciones, el "por qué" de cada opción y 14 correcciones de dinero.
- **Otra línea abierta — auditoría del motor:** rama `claude/auditoria-motor`, plan en su `AUDITORIA_MOTOR.md`. La Fase 3 espera que el usuario diga "seguí". Pregunta abierta: sumar los hallazgos del anexo como Fase 6.

## Modo de trabajo autorizado (usuario, 2026-12-17)

- **Seguir fase tras fase sin frenar** ("seguí vos, metele, sin miedo, hasta que termines o se acaben los tokens"), salvo algo muy grave. Vale también para la auditoría (reemplaza su "frenar hasta que diga seguí"). El candado de `main` sigue: nada a `main` ni a Pages sin OK explícito.
- Orden: unir los 3 agentes en curso → verificar → vista previa → Fase 3 del Bloque 5 → auditoría Fases 4, 5 y anexo (Fase 6) → lo que quede.
- Sin Gemini: el usuario decidió seguir solo con Claude (ni conectado ni a mano).
- Progreso a prueba de cortes: cada agente con `scripts/autosave.sh` (commit y push cada minuto); el coordinador hace commit y push después de cada paso.

## Próximo paso (aprobado por el usuario el 2026-12-14, antes de la Fase 2)

1. ~~Dividir archivos gigantes~~ **HECHO** (`season*.ts`, `dilemma*.ts`; partida idéntica byte a byte en 18 casos; 254/254).
2. ~~Enseñanza y metas claras~~ **HECHO** (objetivo de la temporada en Club, cola y cierre; 8 consejos "Cómo funciona" una vez por carrera, apagables en Ajustes; 274/274). Falta que el usuario lo pruebe.
3. ~~Tests más rápidos~~ **HECHO** en lo posible: el ritmo de dilemas pasó a `dilemasRitmo.test.ts`. El resto depende de 3 tests largos (13–17 s cada uno); acortarlos sería probar menos.
4. **Feedback del usuario jugando la Fase 1:** ver el final de `DISENO_BLOQUE5.md` (dilemas sin impacto estimado, bug "/sem", economía −£35k siendo 6°, venta del DT, dilema del predio). Bug "/sem" **arreglado** (test `ui-dilemasNotas`). **Orden decidido (usuario, 2026-12-14): Fase 2 → Fase 4 → Fase 3**, "como Claude crea conveniente"; al terminar cada tanda, pasar el link de la vista previa.
5. **Ramas viejas:** las locales ya unidas se borraron. Borrar las remotas desde acá da 403 (política del proxy); el usuario puede borrarlas en GitHub → Branches. Unidas en `main`: 22; unidas en `claude/bloque5`: `asistencia-y-furor`, `b4-ui`, `b5-f1-motor`, `b5-f1-ui`. No borrar: `main`, `claude/bloque5`, auditoría (`auditoria-*`, `am-*`) y `b3-motor`, `b3-ui`, `dilemas-contextuales` (tienen commits fuera de `main`).
6. **Fase 2 TERMINADA** (2026-12-15, 325/325; vista previa en el mismo link). Cancha llena (estadio 1,3× la asistencia media, factor por posición 1,24 → 0,76 desde la fecha 6), taquilla por partido, ampliaciones chica/mediana/grande/temporal, hinchada al ascender 18–38 % según el éxito, sponsor que sigue al éxito y costo anual del margen de sueldos. Resultado anual por puesto (gasto estándar, % del ingreso): Top 4 +13 a +22 %, 5–12 +3 a +4 %, 13–17 −4 a −8 %, 18–20 −9 a −18 %. Falta que el usuario la pruebe (conviene partida nueva: el estadio chico es para carreras nuevas).
7. **2026-12-20 (`273def5`), todo unido y en verde (570/570):** mercado vivo, premios por ascenso y por puesto, beneficios y exigencias del ascenso (Inv10 con piso 13, decisión del usuario), sponsor según la temporada (puesto absoluto), plantel sin tope para todos, instalaciones como un estadio real (entrenamiento y médica hasta 10 niveles; museo y estacionamiento hasta 6), la IA construye con las mismas reglas, ofertas coherentes en ligas bajas, impacto antes → después en las opciones y la auditoría completa (Fases 1–6). Vista previa actualizada en el mismo link.
8. **Carreras largas N3–N1 HECHAS (2026-12-20, `4ed9e8d`, 570/570 en verde):** bot competente, 8 semillas × arranque N3 / N2 / N1 × 8 temporadas (simulación suelta, no quedó como test).
   - **Juego tardío demasiado fácil:** arrancando en N1, campeón 7 de 8 temporadas desde la T2 en las 8 semillas; caja de 6–7,7 veces el ingreso anual de N1 a la T8; aprobación ~85–90. Resultado operativo medio +81 % del ingreso por temporada.
   - **Descenso como alcancía:** el primer ascenso a N1 casi siempre baja al toque (6 de 8 desde N3, 4 de 8 desde N2), pero baja con caja de 2,2–3,4 veces el ingreso de N2, domina N2 y al volver a N1 sale campeón.
   - **FFP casi no muerde:** 1 sanción leve en 192 temporadas (el competente nunca gasta de más). IA de N1–N3 solvente 99,7–99,9 % (la meta de 10 años era 88–94 %).
   - **Medio (N3–N2):** sano: puestos variados, descensos, aprobación que sube y baja, sin Game Over.
   - **Motor de partidos vs fútbol inglés real** (openfootball, CC0, 2010–2025 sin las temporadas de la pandemia): local 41–45 % (real 42–45), empate 24–27 % (24–27), goles 2,54–2,64 (2,57–2,82), 0-0 7,3–8,2 % (6,7–8,0), 6.º ~60 pts (~61), descenso ~35 pts (34–38). Única diferencia grande: el campeón de la Premier suma ~73 pts en el juego y ~89 en la realidad (la N1 real es mucho más desigual).
9. **Próximo (propuesto al usuario, falta su OK):** contrapesos del juego tardío sin frenar la bola de nieve (rivales que reaccionan, exigencias en N1, más formas de gastar arriba) y que el descenso no sea una alcancía; después, profundidad del plantel (cansancio y rotación) y arranque en N6. En paralelo, la línea "Siguiente paso" (abajo).

## Línea "Siguiente paso" (rama `claude/siguiente-paso`, sale del Bloque 5 terminado; decisiones del usuario del 2026-12-20)

- **Funciones nuevas: diseño APROBADO por el usuario (2026-12-20, "Sí, hacelo"; hinchas por partido para todos los clubes).** Reglas en `reglas-economia` (1–3) y `reglas-alma` (4–6). Plan: agente Sonnet high `claude/sp-economia` (1–3) y agente Sonnet high `claude/sp-alma` (generador + 4–6) en paralelo; después un agente de pantallas; el coordinador revisa y une en `claude/siguiente-paso`.
- **PR abierto:** https://github.com/Lopeslucho/el-palco/pull/1 (`claude/siguiente-paso` → `main`). El usuario lo quiere abierto; NO unir sin su OK.
- **Unido en `claude/siguiente-paso` (`fcad545`):** economía (hinchas por partido 0,4 %, campaña, promesa) + alma (historia, periodista, crónica); la promesa y la campaña entran en la memoria del periodista y en la crónica; un dilema vencido ya no se le atribuye al presidente; metas de la historia calibradas (52 % cumplidas). 616/618: fallan Inv10 e Inv6.
- **Medido con más semillas (Bloque 5 base → con lo nuevo):** Inv10 (21 semillas) mediana 13 → 12, media 12,6 → 12,4 (la base ya estaba justo en el piso). Inv6 (24 semillas × N4–N2) ventaja del arbitraje en ascensos +24 → +9 (sigue positiva); cada función sola no la mueve, juntas sí.
- **Decidido (usuario, 2026-12-20, "Bajar el piso"):** Inv10 con piso 12 y mediana de 21 semillas (7 + 14 extra solo para el ascenso); Inv6 con 12 semillas por división. 619/619 en verde. **Hecho (usuario, 2026-12-20, "Todas"):** precios de jugadores más bajos en todas las divisiones (ver `reglas-mercado`, última sección): oferta mediana N6 20 → 3 %, N1 17 → 10 % del ingreso. 619/619.
- **Pantallas unidas** (`claude/sp-ui`): campaña (Club → Estadio y obras → Comercial), promesa e historia (subpantalla del objetivo), hinchada en la Caja del partido, columnas del periodista en Noticias, crónica en el Resumen del cierre y en Historial. Vista previa: https://claude.ai/artifact/Q5VT27UEpBAKz4UDFEw9JW.
  1. Hinchas por partido: la cantidad de hinchas sube con cada victoria y baja con cada derrota (la asistencia por rachas ya la cubre el furor: se reusa).
  2. Campaña en la ciudad: invertir caja para que la hinchada crezca más rápido hacia su techo; el efecto se vence.
  3. Promesa pública: el presidente anuncia un objetivo; sube la aprobación ahora y la baja fuerte al cierre si no lo cumple (se apoya en `objective.ts`).
  4. Historia de temporada: relato y meta especial al arrancar cada temporada, con premio o castigo al cierre.
  5. Periodista del club: cronista inventado que comenta la gestión cada pocas fechas y recuerda decisiones pasadas.
  6. Crónica de temporada: relato corto al cierre.
  - 4–6 solo para el club del usuario, con `soulRng` y un **generador de textos propio** (estilo Tracery, sin estado global ni `Math.random`; no se instala Tracery).
- **Herramientas sumadas** (probadas con TypeScript 7): `npm run audit:muerto` (knip: 59 exports y 4 tipos sin uso, ningún archivo ni dependencia de más), `npm run audit:enredo` (fta-cli: lo más enredado es `transfers.ts`, `seasonWeek.ts` y `soul.ts`), `npm run test:cobertura` (motor: 97 % de líneas, 87,5 % de ramas; lo menos cubierto: `initialManager.ts`, `selectors.ts` y las ramas de `closing.ts`) y el test `realismo` contra el fútbol inglés real (openfootball, CC0).
- **Descartado por el usuario:** Stryker, Optuna, penaltyblog, engsoccerdata (uso no comercial), inkjs, guardado de partidas (valibot, lz-string), Lighthouse, PWA/instalable, sonido, playtest con personas, botón "Avanzar hasta lo importante", Municipio y Asamblea de socios. Sin decidir: dependency-cruiser, cspell, axe-core. Repos de diseño y arquitectura (Game Programming Patterns, bulletproof-react, ADR, Immer, XState…): "todavía no" (usuario, 2026-12-20).
- **Auditoría con fast-check** (Bloque 5 en `94b90ae`): 0 fallas en 24 carreras con presidente al azar; guardado JSON idéntico; ninguna estrategia simple domina. Script en `auditoria/fastcheck.test.ts.txt` (fast-check no está instalado).
- **A confirmar:** `CLAUDE.md` dice "Sin Gemini" (2026-12-17), pero el 2026-12-20 el usuario pidió consultarlo; no se pudo (sin clave ni acceso a su PC).

## Más opciones en las elecciones (aprobado por el usuario, 2026-12-21: "A todo lo q pueda ser elecciones", "Acepto")

- Regla: mínimo 3 opciones y hasta 5 solo donde sean realmente distintas; cada una con costo real y ninguna dominante (tests).
- Dilemas 2–3 → 4–5; sponsor 3 → 5 ofertas; naming → 3 ofertas + rechazar; ofertas por jugadores → 4 (+ % de reventa, + cederlo a ese club); renovaciones → 5 (1/2/3 años, con rebaja, dejar libre); premio de clásico → 4 (sin / chico / medio / grande); robo de DT → 5 (+ pedir un jugador a cambio, + que se vaya a fin de temporada); elegir DT → 5 candidatos; sugerencia de salida → 4. Presupuesto de ventana y rescates quedan igual. **Pedidos del DT NO** (regla fija: aprobar / contraofertar / vetar).
- Tarjeta de decisión: lista compacta (filas tipo radio + detalle de la elegida) desde 4 opciones, sin scroll a 320×700 (ver `reglas-ui`).
- **Tanda 1 HECHA (2026-12-21):** dilemas 4–5 (41 con 4, 9 con 5), sponsor 5, naming 3 + rechazar, clásico 4, robo de DT 5 y la tarjeta compacta; `bandera-dt` y `dt-queja-lesiones` rebalanceados (sin opciones dominadas).
- **Tanda 2 unida (2026-12-21, 683/683):** ofertas por jugadores 4–5 (+ reventa 30 % de la ganancia, + cederlo a ese club), renovaciones 5 (`getRenewalOptions`), DT 5 candidatos (mercado ≤ 5 con el ex-ídolo; primer DT + Formador y Veterano) y salida 4; lista compacta de candidatos. Pantalla de renovaciones de 5 (Paso 2 del cierre, cola y ficha) unida; vista previa actualizada. Contrapesos del juego tardío unidos (campeón de N1 desde la T2 80 → 43 %, caja a la T8 3,3 → 2,4×, tras bajar de N1 ~1,1× el ingreso de N2; costo del descenso en `relegationCost`, fuera del FFP). Antes en curso: contrapesos del juego tardío (`/home/user/w-cp`, `claude/contrapesos`), con autosave.
- Tandas: (2) ofertas, renovaciones, elegir DT y sugerencia de salida + sus pantallas. Vista previa al cerrar cada tanda.

## Contrapesos del juego tardío (aprobado por el usuario, 2026-12-21: "ok hacé todo"; arranca al cerrar la tanda 2 de opciones)

- Problema medido (carreras largas, 2026-12-20): arrancando en N1 el bot sale campeón 7 de 8 temporadas y junta 6–7,7× el ingreso anual; el primer ascenso a N1 baja al toque pero baja rico y vuelve campeón (descenso = alcancía).
- Sin frenar la bola de nieve (principio de `CLAUDE.md`), con 4 contrapesos:
  1. **Rivales que reaccionan:** los clubes de la IA de la misma división gastan más y se refuerzan contra el que domina (campeón vigente, más si repite).
  2. **Más exigencia arriba:** tras títulos, los jugadores piden más sueldo al renovar, la hinchada espera títulos (no ganar cuesta aprobación) y el DT pide más (sueldo y presupuesto).
  3. **Más formas de gastar arriba:** que la caja acumulada tenga destinos útiles con rendimiento decreciente.
  4. **El descenso deja de ser una alcancía:** al bajar, sueldos e indemnizaciones se llevan parte de la caja (sin que bajar convenga).
- Metas a medir con las mismas carreras largas (8 semillas × N3/N2/N1 × 8 temporadas): campeón desde N1 ≤ 50 % de las temporadas desde la T2; caja a la T8 ≤ 3× el ingreso; tras bajar de N1, caja ≤ 1,5× el ingreso de N2; Inv10, Inv4 e Inv6 en sus bandas.
- **HECHO en `claude/contrapesos` (2026-12-21):** los 4 contrapesos (`lateGame.ts`, `LATE_GAME`; reglas y números antes → después en `reglas-economia`, test `contrapesos`). Campeón de N1 desde la T2: 80 % → 43 %; caja a la T8: 3,3× → 2,4×; tras bajar de N1: 2,4–3,0× → ~1,1× el ingreso de N2. Suite: todo verde salvo `fase3` (Inv13 a, dt-queja-lesiones con 4 etiquetas), que ya fallaba en la base `50bdd52` (viene de «más opciones»). Falta unir con `claude/op-mercado`.

## Datos útiles

- Medidas del motor: +1 de rendimiento ≈ +3,3 pp de victoria ≈ +0,10 pts por partido; la moral es la mayor diferencia típica (~1,7).
- Invariante 6 (bots: el que arbitra asciende más que el que no hace nada) es sensible a cuánto azar consume `g.rng`. Si un cambio lo voltea, mover la lógica nueva sin cambiar las tiradas.
- Worktrees de agentes en `/home/user/w-*`, con `node_modules` enlazado al del repo principal, y `scripts/autosave.sh` en segundo plano.
