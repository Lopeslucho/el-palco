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
- **Se suman cuando termine el Bloque 5:** knip (código muerto), cobertura de Vitest, fta-cli (archivos enredados) y datos reales de **openfootball** (dominio público) para comparar el motor de partidos.
- **Generador de textos propio** (estilo Tracery, con `soulRng` y sin estado global) para periodista, crónica e historia de temporada. No se instala Tracery.
- **Descartados por el usuario:** Stryker (lento), Optuna y penaltyblog (Python, instalación por sesión), engsoccerdata (uso no comercial), inkjs, guardado de partidas (valibot, lz-string), Lighthouse, vite-plugin-pwa.
- Sin decidir: dependency-cruiser, cspell, axe-core.
- Ojo: el repo usa TypeScript 7, que no trae la API clásica (`ts.createProgram` no existe): probar cada herramienta antes de sumarla.
- El script de la auditoría quedó en `auditoria/fastcheck.test.ts.txt` (escrito contra el Bloque 5; renombrar a `src/tests/` para reusarlo).

## A confirmar

- El `CLAUDE.md` del Bloque 5 dice "Sin Gemini (2026-12-17)", pero el 2026-12-20 el usuario pidió consultarlo. No se pudo (sin clave de API ni acceso a su PC).

## Auditoría con fast-check (Bloque 5 en `94b90ae`, copia aparte, 2026-12-20)

- **Robustez:** 24 carreras de 1 temporada (N6/N4/N2) con presidente al azar (precios y descuentos extremos, presupuesto, préstamos, obras, césped, curso y decisiones al azar): 0 excepciones, 0 NaN/infinitos, rangos de aprobación, moral, confianza, hinchada y precio correctos.
- **Determinismo y guardado:** misma semilla y mismas acciones = mismo juego; guardar/cargar JSON en la semana 15 no cambia nada (8 casos, 30 semanas).
- **Exploits:** 30 estrategias al azar contra el bot competente (4 semillas × N6/N4 × 2 temporadas): ninguna domina. Las mejores usan presupuesto Alto y suben 2 divisiones, pero caen en Game Over en otras semillas. Precio ≥ 1,3 sin descuento termina casi siempre en quiebra.
- **Confirmación (10 semillas nuevas):** competente vs presidente pasivo (estándar, opciones por defecto): N6 sube 6 divisiones contra 2; N4, 6 contra 3 (1 Game Over del pasivo). La ventaja de las estrategias al azar era ruido de pocas semillas.
- **Tamaño de la partida:** ~1,3 MB al empezar y ~1,46 MB a la T8 (crece poco; límite del navegador ~5 MB).
