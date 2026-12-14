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
  - **Fase 1 — flujo, alertas y rescates:**
    - Motor hecho y unido: `rescue.ts` (aviso previo de quiebra y 5 rescates), tests `quiebraAviso` y `rescates`. Arreglo de las ofertas de la última semana de ventana.
    - UI en curso en la rama `claude/b5-f1-ui`: botón fijo `ActionDock`, `SequenceView` pantalla por pantalla, elegir + confirmar, tile Alertas y pantalla de rescates.
  - **Fase 2 — estadio lleno** (rehace el Bloque 4): capacidad ≈ 1,35 × hinchada, factor por posición, taquilla por partido visible, ampliaciones chica/mediana/grande/tribuna temporal que restan capacidad durante la obra, hinchada al ascender según el éxito (lo calibra Claude).
  - **Fase 3 — mercado vivo:** pedidos del DT en toda la ventana según su calidad, ofertas por cualquier jugador (compradores de N4+ para N6–N5), contraoferta, mercado por necesidad.
  - **Fase 4 — rendimiento y dilemas:** "Nivel del plantel" (escala global) vs "Estado del equipo" (relativo a su máximo), deltas visibles en las opciones, el "por qué" de cada opción y 14 correcciones de dinero.
- **Otra línea abierta — auditoría del motor:** rama `claude/auditoria-motor`, plan en su `AUDITORIA_MOTOR.md`. La Fase 3 espera que el usuario diga "seguí". Pregunta abierta: sumar los hallazgos del anexo como Fase 6.

## Próximo paso

1. Unir `claude/b5-f1-ui` en `claude/bloque5`. Sus cambios a `CLAUDE.md` van a la skill `reglas-ui`.
2. Verificar: `tsc`, `npm run test:q`, `build`, y en navegador a 360×800 y 320×700: sin scroll, y el botón fijo en el mismo lugar en todas las pantallas.
3. Publicar la vista previa privada (artifact), dar un informe breve y frenar. Después sigue la Fase 2, si el usuario lo aprueba.

## Datos útiles

- Medidas del motor: +1 de rendimiento ≈ +3,4 pp de victoria ≈ +0,10 pts por partido; la moral es la mayor diferencia típica (~1,7).
- Invariante 6 (bots: el que arbitra asciende más que el que no hace nada) es sensible a cuánto azar consume `g.rng`. Si un cambio lo voltea, mover la lógica nueva sin cambiar las tiradas.
- Worktrees de agentes en `/home/user/w-*`, con `node_modules` enlazado al del repo principal, y `scripts/autosave.sh` en segundo plano.
