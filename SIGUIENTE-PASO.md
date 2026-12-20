# Siguiente paso — decisiones del 2026-12-20 (sesión "Siguiente paso del juego")

Estado: **en espera del Bloque 5.** No se construye nada hasta que `claude/bloque5` pase a `main` (decisión del usuario). Después se arma una rama nueva desde ese `main`.

## Lo que el usuario eligió construir

1. **Hinchas por partido:** la cantidad de hinchas sube con cada victoria y baja con cada derrota. La asistencia por rachas ya existe en el Bloque 5 (furor y factor por puesto): se reusa, no se duplica.
2. **Campaña en la ciudad:** invertir caja para que la hinchada crezca más rápido hacia su techo; el efecto se vence.
3. **Promesa pública:** el presidente anuncia un objetivo; sube la aprobación ahora y la baja fuerte al cierre si no se cumple. Se apoya en `objective.ts` (Bloque 5).
4. **Historia de temporada:** cada temporada arranca con un relato y una meta especial (centenario, última temporada de un ídolo, revancha del clásico…) con premio o castigo al cierre.
5. **Periodista del club:** cronista inventado con nombre que comenta la gestión cada pocas fechas y recuerda decisiones pasadas.
6. **Crónica de temporada:** al cierre, relato corto de lo que pasó (rachas, figuras, momentos y decisiones).

Reglas a respetar: 4–6 solo para el club del usuario y con `soulRng` (no mueven `g.rng`); 1–3 con constantes en `tiers.config.ts` y tests de que ninguna opción domina. Diseño corto y aprobación del usuario antes de lanzar agentes.

## Descartado por el usuario (por ahora)

- Playtest con personas, botón "Avanzar hasta lo importante", objetivos cortos, PWA/instalable, sonido, Lighthouse y vite-plugin-pwa.
- Municipio y permisos, Asamblea de socios.

## Herramientas

- **fast-check:** en uso para la auditoría de balance (en una copia aparte del Bloque 5; no se subió).
- Pendientes de probar: axe-core (accesibilidad), Stryker (si los tests detectan errores), dependency-cruiser (motor sin React/DOM), knip (código muerto), cobertura de Vitest.

## A confirmar

- El `CLAUDE.md` del Bloque 5 dice "Sin Gemini (2026-12-17)", pero el 2026-12-20 el usuario pidió consultarlo. No se pudo (sin clave de API ni acceso a su PC).
