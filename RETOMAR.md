# Retomar — estado vivo de Chairman XI

Archivo único de traspaso entre sesiones. Se lee primero y se actualiza (corto) al cerrar cada tarea. Las reglas están en `CLAUDE.md` y en las skills de `.claude/skills/`; la historia vieja, en `RESUMEN.md`.

## Cómo seguir en un chat nuevo

1. El usuario escribe: **"Leé RETOMAR.md y seguí"**.
2. Si este archivo no está en la rama que se clonó (`main`), traer la rama de trabajo: `git fetch origin claude/bloque5 && git checkout claude/bloque5`, y releer `CLAUDE.md` (las skills de esa rama se leen como archivos).
3. Seguir desde "Próximo paso". Respuestas breves y en español (ver `CLAUDE.md`).

## Estado al 2026-12-14


- **`main` (juego publicado):** hasta el Bloque 3 (`91f2a90`). Candado: nada a `main` ni a Pages sin OK explícito del usuario.
- **Rama de trabajo: `claude/bloque5`**. Incluye el Bloque 4 (asistencia viva y furor, `claude/asistencia-y-furor`), que se rehace en la Fase 2.
- **Bloque 5** (diseño aprobado en `DISENO_BLOQUE5.md`; una fase por vez y frenar al terminar cada una):
  - **Fase 1 — flujo, alertas y rescates: TERMINADA** (2026-12-14, 254/254 tests). Motor `rescue.ts` (aviso previo de quiebra y 5 rescates) + UI (botón fijo `ActionDock`, `SequenceView`, elegir + confirmar, Alertas, pantalla de rescates). Vista previa privada: https://claude.ai/artifact/Q5VT27UEpBAKz4UDFEw9JW. Falta que el usuario la pruebe.
  - **Fase 2 — estadio lleno** (rehace el Bloque 4): capacidad ≈ 1,35 × hinchada, factor por posición, taquilla por partido visible, ampliaciones chica/mediana/grande/tribuna temporal que restan capacidad durante la obra, hinchada al ascender según el éxito (lo calibra Claude).
  - **Fase 3 — mercado vivo:** pedidos del DT en toda la ventana según su calidad, ofertas por cualquier jugador (compradores de N4+ para N6–N5), contraoferta, mercado por necesidad.
  - **Fase 4 — rendimiento y dilemas:** "Nivel del plantel" (escala global) vs "Estado del equipo" (relativo a su máximo), deltas visibles en las opciones, el "por qué" de cada opción y 14 correcciones de dinero.
- **Otra línea abierta — auditoría del motor:** rama `claude/auditoria-motor`, plan en su `AUDITORIA_MOTOR.md`. La Fase 3 espera que el usuario diga "seguí". Pregunta abierta: sumar los hallazgos del anexo como Fase 6.

## Próximo paso (aprobado por el usuario el 2026-12-14, antes de la Fase 2)

1. ~~Dividir archivos gigantes~~ **HECHO** (`season*.ts`, `dilemma*.ts`; partida idéntica byte a byte en 18 casos; 254/254).
2. **Enseñanza y metas claras** (lo decide Claude; después lo prueba el usuario). **EN PAUSA:** el agente se detuvo a mitad de trabajo cuando el usuario pidió frenar; lo hecho está en la rama `claude/b5-guia` (18 archivos, sin verificar). Retomar: continuar ese trabajo, verificar y unir.
   - **Objetivo de la temporada:** `getSeasonObjective(g)` puro, a partir de `expectedRank` (ranking salarial): frase según el puesto esperado, estado actual (por encima / en línea / por debajo) y qué está en juego (aprobación y confianza del DT al cierre, con los números de `APPROVAL.positionK` y `MANAGER.seasonConfidenceK`). Se ve en Club y como pantalla de la Sem 1 en la secuencia.
   - **Primeras veces:** la primera vez de cada sistema en la carrera (precios y abonos, sponsor, presupuesto de ventana, pedido del DT, oferta por un jugador, dilema, riesgo de quiebra, cierre), una pantalla corta "Cómo funciona" en la secuencia, con lo que más pesa. Una sola vez por carrera; se apaga o se repone en Ajustes.
3. ~~Tests más rápidos~~ **HECHO** en lo posible: el ritmo de dilemas pasó a `dilemasRitmo.test.ts`. El resto depende de 3 tests largos (13–17 s cada uno); acortarlos sería probar menos.
4. **Feedback del usuario jugando la Fase 1:** ver el final de `DISENO_BLOQUE5.md` (dilemas sin impacto estimado, bug "/sem", economía −£35k siendo 6°, venta del DT, dilema del predio). Arreglar ya el bug "/sem". **Orden decidido (usuario, 2026-12-14): Fase 2 → Fase 4 → Fase 3**, "como Claude crea conveniente"; al terminar cada tanda, pasar el link de la vista previa.
5. **Ramas viejas:** las locales ya unidas se borraron. Borrar las remotas desde acá da 403 (política del proxy); el usuario puede borrarlas en GitHub → Branches. Unidas en `main`: 22; unidas en `claude/bloque5`: `asistencia-y-furor`, `b4-ui`, `b5-f1-motor`, `b5-f1-ui`. No borrar: `main`, `claude/bloque5`, auditoría (`auditoria-*`, `am-*`) y `b3-motor`, `b3-ui`, `dilemas-contextuales` (tienen commits fuera de `main`).
6. Después: Fase 2 (estadio lleno + feedback de economía y sponsors por rendimiento), frenar al terminarla con link; luego Fase 4 y Fase 3.

## Datos útiles

- Medidas del motor: +1 de rendimiento ≈ +3,4 pp de victoria ≈ +0,10 pts por partido; la moral es la mayor diferencia típica (~1,7).
- Invariante 6 (bots: el que arbitra asciende más que el que no hace nada) es sensible a cuánto azar consume `g.rng`. Si un cambio lo voltea, mover la lógica nueva sin cambiar las tiradas.
- Worktrees de agentes en `/home/user/w-*`, con `node_modules` enlazado al del repo principal, y `scripts/autosave.sh` en segundo plano.
