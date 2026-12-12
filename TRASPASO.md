# Traspaso — estado de Chairman XI (para la IA que sigue)

Leé esto primero. Después `CLAUDE.md` (reglas innegociables) y `RESUMEN.md` (historia del diseño).

## Qué es

Simulador móvil de presidencia de un club del fútbol inglés **ficticio** (pirámide N6 → N1, £, UI en español).

- Repo: `Lopeslucho/el-palco`.
- Juego publicado: https://lopeslucho.github.io/el-palco/ (GitHub Pages; se publica solo con cada push a `main`).

## Estado al cierre de la Fase 3

| Fase | Contenido | Estado |
|---|---|---|
| 1 | Motor completo (economía, partidos Poisson, principal-agente DT, contratos, moral, IA, copa) + UI básica | Hecho |
| 2A | Motor: FFP, Copa Continental, cierre de temporada en 4 pasos, pretemporada, liquidación al descender, logros, línea de tiempo, selectores puros | Hecho |
| 2B | UI móvil nueva: shell, 5 pestañas, partido en vivo, asistente de cierre, Ajustes con Gist y botón **Reiniciar partida** | Hecho y auditado |
| 3 | Capa de alma: 36 dilemas, clásicos y rival deportivo, hazañas de copa, ídolos y homenajes, premios de temporada, robo de DT | Hecho en `claude/fase-3`, pendiente de auditoría y del OK para `main` |

**Verificación:** `npx tsc --noEmit`, `npm test` (65/65 con los 13 invariantes) y `npm run build` en verde. La Fase 2B se probó con Playwright a 360 y 320 px. La UI de la Fase 3 se probó con un render en servidor de cada pantalla nueva durante 3 carreras de 6 temporadas; la prueba visual a 360x800 y 320x700 quedó pendiente porque el entorno no tenía navegador.

## Mapa del código

- `src/engine/`: TypeScript puro. No toca React, DOM ni `localStorage`. El azar sale solo del RNG Mulberry32, guardado en `Game`.
  - Las constantes viven solo en `tiers.config.ts` (las de la Fase 3, en `SOUL`).
  - Los selectores puros están en `selectors.ts`.
  - Fase 3: `dilemmas.ts` (catálogo y ritmo), `soul.ts` (clásicos, hazañas, ídolos, premios, robo de DT) y `soulRng.ts` (azar aislado por semana y etiqueta, para no mover el RNG principal).
- `src/tests/`: suite headless (bots, balance y reglas, con los 13 invariantes; el 13 está en `fase3.test.ts`).
- `src/ui/`:
  - `App.tsx` (estado, `act` = clona el juego y aplica una acción del motor);
  - `kit.tsx` (componentes, paleta, preferencia de velocidad, `tabForUrgent`);
  - `storage.ts` (autoguardado, JSON y Gist);
  - `shell/`, `tabs/`, `club/`, `squad/`, `market/`, `finance/`, `table/`, `match/`, `closing/`, `decisions/`;
  - `soulTags.tsx` (etiquetas CLÁSICO HISTÓRICO, RIVALIDAD, ÍDOLO y HAZAÑA DE COPA).

## Reglas de trabajo

1. Nunca debilitar un test: si algo falla, se corrige la fórmula en `src/engine/`.
2. Antes de cerrar una tarea, correr en verde: `npx tsc --noEmit`, `npm test` y `npm run build`.
3. Trabajar en una rama `claude/...`. Pasar a `main` solo con el OK del usuario, porque publica el juego.
4. No guardar en el repo ni en el JSON exportado el token ni el ID del Gist: viven solo en el `localStorage` del dispositivo.
5. Prohibido:
   - la compra directa de jugadores por el presidente (todo fichaje sale de un pedido del DT);
   - la fortuna personal del presidente;
   - nombres, escudos o marcas reales.
6. UI:
   - dinero en £ exactas;
   - reacciones humanas (DT, hinchas, moral, probabilidad de firma) solo como etiquetas, sin números;
   - paleta fija (ver `CLAUDE.md`).
7. El usuario prefiere respuestas en español, muy breves, y que se le pregunte cuando haya dudas.

## Pendientes conocidos (menores)

- La barra superior muestra la caja en forma corta (`£3,18 M`) por falta de ancho. El resto de la UI muestra £ exactas.
- Invariante 10 con la Fase 3: mediana 23 (rango 14–24), cerca del borde. Con 7 semillas el resultado es muy sensible al azar: en 56 semillas extra el bot llega a N1 en 25 temporadas un ~35–40 % de las veces, con o sin la capa de alma.
- Falta la prueba visual a 360x800 y 320x700 de las pantallas de la Fase 3.
- La pantalla de inicio deja elegir la división inicial (N6 → N1) usando la opción `tier` de `createCareer`, que el motor marca "Solo para tests". Falta decidir si se queda o si se empieza siempre en N6.
- El motor no tiene centro de entrenamiento ni área médica. La grilla de obras usa Tribunas, Comodidad y palcos, Cantera y Entrenamiento (eficiencia = coaching del DT; su acción es el curso).
- El motor no guarda historial de resultados, solo los de la última semana y la forma.
- La renovación del contrato del DT solo existe en el paso 2 del cierre.

## Próximos pasos

1. Aplicar las correcciones que pida la auditoría de Gemini de la Fase 3 y, con el OK del usuario, unir `claude/fase-3` a `main`.
2. Resolver los pendientes menores de arriba.
3. Fases siguientes: las define el usuario (con Gemini como diseñador). No inventar alcance; preguntar.
