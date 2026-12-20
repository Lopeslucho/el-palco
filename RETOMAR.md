# Retomar — estado vivo de Chairman XI

Archivo único de traspaso entre sesiones. Se lee primero y se actualiza (corto) al cerrar cada tarea. Las reglas están en `CLAUDE.md` y en las skills de `.claude/skills/`; la historia vieja, en `RESUMEN.md`.

## Próximo cambio de chat (acordado, 2026-12-20)

Al terminar la tanda en curso (exigencias + ofertas + IA que construye), unir, verificar, pasar el link al usuario y **seguir en un chat nuevo** con: "Hacé checkout de claude/bloque5, leé RETOMAR.md y seguí".

## Cómo seguir en un chat nuevo

1. El usuario escribe: **"Leé RETOMAR.md y seguí"**.
2. Si este archivo no está en la rama que se clonó (`main`), traer la rama de trabajo: `git fetch origin claude/bloque5 && git checkout claude/bloque5`, y releer `CLAUDE.md` (las skills de esa rama se leen como archivos).
3. Seguir desde "Próximo paso". Respuestas breves y en español (ver `CLAUDE.md`).

## Estado al 2026-12-14


- **`main` (juego publicado):** hasta el Bloque 3 (`91f2a90`). Candado: nada a `main` ni a Pages sin OK explícito del usuario.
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
7. **2026-12-18 (`2aa7bce`):** unidas las tandas A (mercado: Inv6 arreglado en la fórmula —90 % de lo vendido vuelve al techo, reemplazo de titular como "Equilibrado", "Formar y Vender" hasta 25 años—, plantel sin tope con desuso y freno técnico de 40, anexo A2/A6/A7/A8/U2, auditoría 5.2) y B (premios por ascenso y por puesto, beneficios del ascenso, auditoría 5.1/5.3/5.4); descuento de sueldo por ascenso en `demandedWage`; números mágicos de `transfers`/`ai` a la configuración. Vista previa actualizada en el mismo link. **495/496: falla el Invariante 10** (el bot llega de N6 a N1 en mediana 12 temporadas; el piso es 14). **Decisión del usuario (2026-12-20): opción 2** — volver a ~14 con exigencias tras ascender, sin achicar premios; y además **instalaciones como un estadio real** (ver puntos 5 y 6 del final de `DISENO_BLOQUE5.md`). En curso: tanda C (exigencias + sponsor según la temporada + Inv10, rama `claude/b5-tanda-exigencias`) y tanda D (instalaciones, rama `claude/b5-tanda-instalaciones`). Más niveles de instalaciones y ofertas coherentes: **unidos** (`94b90ae`). **Hallazgo de la tanda C:** con los premios intactos, ninguna exigencia lleva el ritmo a 14 (mediana 13; sin premio 14,6): lo que acelera es la caja del premio. **Pregunta al usuario:** aceptar ~13 temporadas (piso 13), prima del plantel por ascenso (parte del premio va a los jugadores) o premio en cuotas. Inv6: el sponsor medido "contra lo esperado" favorecía al plantel barato; se cambia a puesto absoluto + ascenso + copa (en curso). También en curso: ofertas coherentes en ligas bajas + compras de la IA por necesidad (`claude/b5-ofertas`) y la IA construye y ajusta su plantel como el usuario (`claude/b5-ia-construye`). **Próximo propuesto al usuario (falta su OK):** simular carreras largas N3–N1 para ver caja, FFP y dificultad del juego medio y tardío; ideas de balance: profundidad del plantel útil (cansancio/rotación), rivales que reaccionan, protección del arranque en N6 si hace falta, más sumideros de plata arriba. Después: verificación final de la auditoría (5.5) y vista previa.

## Datos útiles

- Medidas del motor: +1 de rendimiento ≈ +3,3 pp de victoria ≈ +0,10 pts por partido; la moral es la mayor diferencia típica (~1,7).
- Invariante 6 (bots: el que arbitra asciende más que el que no hace nada) es sensible a cuánto azar consume `g.rng`. Si un cambio lo voltea, mover la lógica nueva sin cambiar las tiradas.
- Worktrees de agentes en `/home/user/w-*`, con `node_modules` enlazado al del repo principal, y `scripts/autosave.sh` en segundo plano.
