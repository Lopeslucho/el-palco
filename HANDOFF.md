# Traspaso — Chairman XI (para la IA que continúe el proyecto)

Leé este archivo entero antes de tocar nada. Después leé `CLAUDE.md` (reglas técnicas obligatorias) y `RESUMEN.md` (historia y resultados).

## 1. Qué es

- **Chairman XI:** simulador móvil de presidente de un club del fútbol inglés **ficticio** (6 divisiones, 120 clubes inventados, £, interfaz en español rioplatense).
- **Repo:** https://github.com/Lopeslucho/el-palco
- **Juego publicado:** https://lopeslucho.github.io/el-palco/ (GitHub Pages; se despliega solo con cada push a `main`).
- **Stack:** Vite 8 + React 19 + TypeScript estricto (`verbatimModuleSyntax`: los imports de solo tipos llevan `type`) + Tailwind 4 + Vitest.

## 2. Cómo trabaja el dueño del proyecto (obligatorio)

- Escribile **siempre en español**, con respuestas **muy breves**, claras y concisas. Si quiere más detalle, lo pide.
- Preguntá lo necesario para sacarte dudas. Decile si no sabés algo o si está equivocado. Pensá paso a paso.
- El diseño lo definen el usuario y varias fuentes: **Gemini** es una de ellas (no la única). Cuando el usuario te pase prompts de Gemini, seguilos; si te pide un **"resumen para Gemini"**, incluí estado de tests, pantallas, verificación a 360 px y decisiones de diseño.
- **Nunca** hagas push a `main` sin el OK explícito del usuario. Trabajá en ramas `claude/<tema>`.
- Se puede usar la skill "ui-ux-pro-max" (nextlevelbuilder/ui-ux-pro-max-skill) como referencia de diseño. El sistema visual vigente es "Estadio de noche" (ver `CLAUDE.md`).
- No compartas datos personales del usuario con servicios externos.

## 3. Reglas técnicas que no se negocian

- `src/engine/`: TypeScript puro y determinístico (RNG Mulberry32 en `Game`; prohibido `Math.random`). Sin React, DOM ni `localStorage`.
- Constantes de economía y balance: solo en `src/engine/tiers.config.ts`.
- Sin compra directa de jugadores por el presidente (todo sale de pedidos del DT) y sin fortuna personal del presidente.
- **Nunca debilites un test** para que pase: se corrige la fórmula del motor.
- En fases de UI el motor queda **congelado**: la UI solo usa selectores y acciones del motor.
- El token y el ID del Gist viven solo en el `localStorage` del dispositivo: nunca en el JSON exportado ni en commits.
- Antes de cerrar cualquier tarea, las tres en verde:
  ```
  npx tsc --noEmit
  npm test        # hoy: 49/49, 12 invariantes
  npm run build
  ```
- En la UI, verificá con Playwright a 360×800 que `document.documentElement.scrollWidth === 360` y que ningún control mida menos de 44×44 px.

## 4. Qué está hecho

- **Fase 1:** motor completo (economía, demanda y abonos, aprobación, partidos Poisson, DT principal-agente, contratos, moral, cesiones, copa, play-offs, ascensos y descensos, Game Over) y primera UI.
- **Fase 2A (motor):** liquidación justa al descender, FFP de 3 años (N2–N1), Copa Continental, cierre de temporada en 4 pasos (manual para el humano), pretemporada (`confirmPricing`, `confirmDirective`, `skipToMatchday1`), línea de tiempo, logros y selectores puros. 12 invariantes en verde.
- **Fase 2B (UI móvil):** shell nuevo (barra de 52 px, noticias, Ajustes con Guardar, velocidad, JSON, Gist y **Reiniciar partida**), botón contextual, 5 pestañas (Club, Plantel, Mercado, Finanzas, Tabla), partido en vivo, asistente de cierre "Paso X de 4", Game Over. Detalle en `RESUMEN.md` §7 y en `CLAUDE.md` ("Reglas de Fase 2B").

## 5. Mapa de archivos

- `src/engine/`: motor. Lo importante: `season.ts` (semana, pretemporada, cierre), `closing.ts`, `selectors.ts`, `transfers.ts`, `economy.ts`, `ffp.ts`, `continental.ts`, `tiers.config.ts`.
- `src/tests/`: invariantes (`balance`, `economy`, `reglas`, `transfers`, `timeline`, `fase2a`) y bots (`bots.ts`).
- `src/ui/App.tsx`: arma el shell. `src/ui/kit.tsx`: componentes base, paleta, preferencia de velocidad y `tabForUrgent`.
- `src/ui/shell/`, `src/ui/tabs/`, `src/ui/club/`, `src/ui/squad/`, `src/ui/market/`, `src/ui/finance/`, `src/ui/table/`, `src/ui/match/`, `src/ui/closing/`, `src/ui/decisions/`.
- `src/ui/storage.ts`: guardado, exportar/importar con migración y Gist. `src/ui/CloudBackup.tsx`: respaldo Gist. `src/ui/StadiumVisual.tsx`: estadio SVG de 6 etapas.

## 6. Límites conocidos (motor congelado en 2B)

- No existen centro de entrenamiento ni área médica: la grilla de obras usa Tribunas, Comodidad y palcos, Cantera y Entrenamiento (= coaching del DT; su acción es el curso).
- La renovación del contrato del DT solo existe en el paso 2 del cierre.
- El motor no guarda historial de marcadores: los "últimos resultados" salen de la forma y solo la última fecha tiene marcador.
- Empezar en N5–N1 usa la opción `tier` de `createCareer`, marcada "Solo para tests" en el motor (N6 es la opción por defecto).
- El build avisa que el bundle supera 500 kB (no es un error).

## 7. Qué sigue

1. Aplicar las correcciones de diseño que pida el usuario (incluidas las auditorías de Gemini, si las hay).
2. Que el usuario juegue y reporte errores o cosas incómodas; corregirlos en ramas `claude/<tema>`.
3. La siguiente fase todavía **no está definida**: la define el usuario (puede traer propuestas de Gemini u otras fuentes). No inventes fases ni cambies el balance sin un prompt del usuario.
