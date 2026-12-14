---
name: reglas-ui
description: Reglas de interfaz de Chairman XI: estilo Estadio de noche, tokens, pantallas fijas sin scroll a 360×800 y 320×700, shell, flujo de decisiones, portada, catálogo de clubes, plantel y primer DT. Usar antes de tocar cualquier archivo de src/ui o de verificar pantallas.
---

# Reglas de ui (Chairman XI)

Las reglas generales (arquitectura, principios, verificación) están en `CLAUDE.md`. Acá van las de este tema; si una regla de abajo choca con una más nueva, manda la más nueva (los bloques van en orden).

## UX móvil (Estadio de noche)

- Contenedor vertical `max-w-[480px]`, fondo azul noche `#0A0E14` con halo de luz arriba, tarjetas `#121821`, superficies elevadas `#1A222D` y bordes `#253040`.
- Tipografía Saira Condensed (títulos, cifras y marcadores) / Archivo semicondensada (cuerpo), de Google Fonts con fallback del sistema, con `tabular-nums`.
- Los colores, fuentes y animaciones viven como tokens en `src/index.css` (`@theme`): usar clases `bg-bg`, `bg-card`, `bg-raised`, `border-line`, `text-ink`, `text-mute`, `text-dim`, `accent`, `ok/warn/bad/info`. Nunca hex sueltos en `className`; `COLORS` de `kit.tsx` solo para SVG y estilos en línea.
- Utilidades comunes: `surface` (tarjeta elevada), `label` (rótulo), `stagger` (aparición escalonada) y `animate-enter`, `animate-enter-up`, `animate-screen`, `animate-pop`. Animaciones de 150–400 ms, sin relleno final (`backwards`) y respetando `prefers-reduced-motion`; nada infinito decorativo (solo el pulso de EN VIVO y la alerta de Administración).
- No anidar un `Screen` (position fixed) dentro de un ancestro con animación de transform: las subpantallas se dibujan como hermanas. Dentro de `stagger`, envolver cada botón en un `div`.
- Tinte oscuro del color del club en los encabezados (15–20 % de opacidad).
- Escudos SVG geométricos puros.
- Navegación con 5 pestañas inferiores.
- Cero tablas de más de 5 columnas.
- Botones de 44 px o más.
- Consecuencias visibles antes de confirmar.
- Persistencia con `localStorage` más exportar/importar JSON.

## Reglas de Fase 2B (UI móvil)

- **Motor congelado:** la UI solo lee selectores (`getUrgentDecisions`, `getFfpStatus`, `getFanCapBreakdown`, `getPricingSimulation`, `getContractNegotiationPreview`, `getDecisionConsequences`, `getLiveStandingsAtMinute`) y muta con acciones del motor sobre un clon (`act`).
- **Shell:** ver "Reglas de UI limpia" (reemplaza la barra de 52 px y la campana).
- **Ajustes:** Guardar ahora, velocidad de partido por defecto (`3s | Instantáneo`, en `localStorage`), Exportar/Importar JSON, respaldo Gist privado (token e ID solo en el dispositivo) y **Reiniciar partida** con doble confirmación.
- **Paleta fija (Estadio de noche):** fondo `#0A0E14`, tarjetas `#121821`, elevadas `#1A222D`, bordes `#253040`, texto `#F3F6FA` / `#95A3B5` / `#5D6B7E`; acento lima `#C8F031` solo para la acción principal y el estado activo/seleccionado (`bg-accent/15 text-accent ring-1 ring-inset ring-accent/50`); estados solo verde `#34D399`, ámbar `#FBBF24`, rojo `#F87171`, azul `#60A5FA`. `tabular-nums` en todo número. Botón principal común: `src/ui/shell/PrimaryAction.tsx`.
- **Reglas duras:** sin scroll horizontal a 360 px, tablas de 5 columnas como máximo, controles de 44×44 px o más, sin popups informativos con solo "OK".
- **Dinero exacto, política cualitativa:** £ exactas en caja, sueldos, rescisión, intereses, tope de deuda y FFP; reacciones del DT, hinchas, moral y probabilidad de firma solo como etiquetas (`qualitative()` en `DecisionCard` quita los deltas numéricos de los textos del motor).

## Catálogo real 2026–27

- Solo identidad: `applyRealCatalog` asigna nombre, código, nombre corto, colores y escudo a los clubes de la IA después de sortear las divisiones, sin tocar estatura, OVR, RNG ni economía. `assignRealRivals` arma los 60 clásicos reales (simétricos, dentro de la misma división).
- Partidas viejas: conservan los nombres guardados; `migrateGame` no las cambia.
- Vistas apretadas (tablas, cruces, marcador, próximo partido) usan `clubLabel()` (`displayName` o nombre completo).
- Escudos claros (luminancia > 0,3: blanco, amarillo, celeste, lima, naranja): iniciales y emblema oscuros con filete interior; el contorno claro los separa del fondo `#0A0E14`.

## Portada (creación de carrera)

- Sin textos explicativos ni botón de importar: importar/exportar JSON vive solo en Ajustes.
- Nombre editable (máx. 24 caracteres, precargado con el sorteado; vacío vuelve al sugerido). Del nombre salen el código del escudo (2–3 letras) y el nombre corto para tablas y marcador (máx. 14).
- Colores: paleta fija de 14 en una hoja inferior (sin selector nativo); si se elige el color del otro lado, se intercambian.
- `Otro club` vuelve a sortear stats sin pisar el nombre ni los colores que el jugador tocó.
- El motor solo recibe esos textos y colores (`CareerOptions.identity`); no cambia el azar ni la economía.

## Orden del Plantel

- Encabezados que ordenan, de 44 px de alto; la flecha aparece solo en la columna activa.
- Pos: táctico ARQ → DEF → MED → DEL, desempate por OVR descendente; el segundo toque invierte. Nunca alfabético.
- Edad: primero ascendente; OVR y Sueldo: primero descendentes. Un segundo toque invierte.
- Se combina con los filtros y se mantiene al volver de la ficha.

## Reglas de UI limpia (pantallas fijas, rama `claude/ui-limpia`)

- **Sin scroll:** a 360×800 y 320×700, toda pantalla, subpantalla, ficha y flujo entra en el alto visible. Solo se desplazan: la lista del Plantel, Tabla → Liga, Tabla → Historial y el Historial de noticias (marcadas con `data-scroll="allowed"` o `Screen scroll`). En el cierre (pasos 2–3) y el relato del partido solo se desplaza la lista interna (`data-scroll-body="list"`).
- **Saltos de pantalla:** lo que no entra va a una subpantalla `Screen` a pantalla completa con cabecera fija "← Volver + título" y pie fijo; se usan `JumpTile` (2×2) y `JumpRow` (filas de salto). Nada de hojas que tapan a medias.
- **Shell:** barra superior de 48 px (`N# · Pos°`, `Sem X/52`, caja ámbar con aviso amarillo y roja con aviso rojo de quiebra, pulsante en Administración; aprobación con punto; Ajustes), contenido, **ActionDock** (botón principal único de 56 px, ancho completo, siempre en el mismo rectángulo) y 5 pestañas de 56 px. Solo las subpantallas (`Screen`) tapan el dock y las pestañas; las secuencias no. Alto con `100vh` de respaldo y `100dvh` donde exista. Ver "Bloque 5 · Fase 1 (UI)".
- **Flujo de decisiones:** `SequenceView` (hermana de `<main>`, nunca una `Screen`): cola de pantallas de a una con "← Pausar", `X/N · categoría` y, a la derecha, el enlace ghost "Avanzar igual". Cada pendiente es una tarjeta con filas seleccionables (anillo lima, **nada preseleccionado**, sin "(POR DEFECTO)"); el ActionDock dice "Elegí una opción" (deshabilitado) y después "Confirmar · {opción}". Tarjeta y filas forman **un solo bloque** (16 px entre ambos) apoyado en el centro-bajo; el aviso de urgencia (`vence esta semana`) va en el encabezado de la tarjeta; dinero una sola vez; al resolver la última vuelve a Club. Mercado, Sponsors y Renovaciones reutilizan `PendingStep` dentro de una `Screen` con el mismo botón de 56 px al pie.
- **Club:** estadio compacto con nombre, tarjeta de riesgo de caja (solo con aviso amarillo o rojo), próximo partido (escudo, local/visitante, OVR vs OVR, CLÁSICO; la velocidad `3s | Inst.` vive solo en Ajustes) y 2×2: Director técnico, Estadio y obras, Pendientes y **Alertas** (la alerta activa más grave: administración, riesgo de quiebra, FFP, boicot, plantel incompleto, lesionados, o "Todo en orden"). Alertas abre una subpantalla con la lista y, al pie, la fila "Historial de noticias" (lista con scroll, último resultado y eventos por semana).
- **Finanzas / Mercado / Tabla / Plantel:** panel de solvencia + 4 saltos; franja de mercado + directiva + 4 saltos; Copa y Continental sin scroll (premios y clubes en subpantallas); lista del Plantel de 5 datos por fila con filtros y ficha sin scroll.
- **Partido en vivo:** marcador compacto y pestañas Relato | Tabla (fechas finales) | Desglose | Caja; al terminar abre en Desglose.
- **Cierre y Game Over:** encabezado de paso de una línea, cuerpo fijo y botón al pie; detalles (FFP, premios, ídolos, renovación, trofeos, carrera, logros, récords) en subpantallas.
- **Montos:** cada importe aparece una vez por pantalla; si la línea de dinero de una opción ya lo dice, se omiten las frases del motor que lo repiten. Nunca "(POR DEFECTO)".
- **Verificación visual:** navegador sin interfaz a 360×800 y 320×700 sobre ~50 pantallas: sin scroll vertical fuera de las vistas permitidas, sin scroll horizontal y controles de 44×44 o más.

## Reglas de Pasada 1 (primer DT y Pendientes)

- **Primer DT (Día 0):** `getInitialManagerCandidates(opts)` / `initialManagerCandidatesOf(g)` devuelven 3 candidatos determinísticos sin prima de fichaje (`MANAGER.initial` en `tiers.config.ts`):
  - Austero: nivel −7 (±2), sueldo ×0,6, confianza inicial 65, caídas de confianza ×0,75 (más paciente).
  - Equilibrado: idéntico al DT por defecto (sin campos nuevos: la partida queda igual byte a byte).
  - Exigente: nivel +7 (±2), sueldo ×1,8, confianza inicial 55, caídas de confianza ×1,35.
  - Sueldo del DT: el estándar es el 20 % de `weeklyInfraStaff` (ya incluido en staff); `infraWeekly` suma solo la diferencia (`managerWageExtra`), así pega en caja, proyecciones y FFP.
  - `createCareer({ initialManager })` lo firma; sin él asigna el Equilibrado.
  - Topes: C/M/S y potencial siempre en 1–99. Paciencia y sueldo viven en el `Manager` (se guardan en JSON/localStorage); partidas previas usan 1,0. Los DT del mercado traen sueldo y paciencia propios y visibles; el interino usa sueldo estándar.
- **Portada:** "Empezar con [Club]" abre "Elegí tu primer DT" (← Volver conserva nombre y colores); tocar una tarjeta firma y entra a Club.
- **Sponsors y naming:** cada oferta muestra su duración y, si la tiene, su premio (`contractTerms`), también en partidas guardadas: el monto anual va una sola vez en la línea de dinero.

## Bloque 5 · Fase 1 (UI): botón fijo y pantallas de a una

- **ActionDock (`src/ui/shell/ActionDock.tsx`):** un único botón principal de 56 px, ancho completo (12 px de margen lateral, 6 px arriba y abajo), encima de las 5 pestañas, en el mismo rectángulo en Club, las demás pestañas, la secuencia, el partido en vivo (el overlay deja a la vista el lugar de las pestañas), el cierre y el Game Over (`DockFooter` reserva ese espacio). Solo cambia el texto: Continuar / Resolver pendientes (N) / Jugar Fecha X vs. Rival / Avanzar semana / Saltar a Fecha 1 / Iniciar cierre / Elegí una opción / Confirmar · {opción} / Ver medidas de rescate. Sin `key` por estado ni animación de entrada: no se mueve ni parpadea. Reemplaza a `ContinueBar` (no hay botón secundario "Avanzar").
- **"Avanzar igual":** enlace ghost de 44 px arriba a la derecha de la secuencia (lejos del pulgar) que juega la semana y deja que lo que vence se resuelva solo; no aparece si falta la elección obligatoria del DT ni en las tarjetas de titulares.
- **Cola (`SequenceView`):** pendientes (`flowItems`, en vivo) y después los titulares de la semana. Tras jugar o avanzar, los titulares nuevos y las decisiones nuevas entran en la misma cola; el partido en vivo va antes. Una semana sin novedades cuesta un solo toque (sin cola, un aviso breve). Con partido en vivo el titular suelto del resultado no suma pantalla (la del partido ya es el resultado): solo entra si hay otras pantallas. La cola no corre en el cierre ni en el Game Over.
- **Titulares (`weekHeadlines(prev, next, report)`, `src/ui/sequence/headlines.ts`, función pura de UI):** máximo 4 por semana con prioridad: alerta de caja (solo cuando aparece o empeora según `getSolvencyForecast` de antes y después, nunca repetida), resultado (marcador con escudos; con asistencia y, si el resultado trae `gate`, la taquilla del partido de local), hito (ascenso, descenso, título o eliminación de copa, eliminación continental, hazaña, fin de temporada), lesión de un titular y fichaje o venta cerrados. Lo demás va en una sola tarjeta "Otras novedades (N)". `HeadlineCard`: rótulo, figura grande en `font-display` (escudos y marcador, cifra roja, monto), título y una línea de contexto.
- **Elegir y confirmar:** las decisiones con opciones usan filas seleccionables (`SelectRow`, anillo lima); sin fila elegida el botón está deshabilitado y `PendingStep.confirm` además lo ignora, así que ningún toque en ráfaga confirma nada. Presupuesto de la ventana, precios y abonos (dos filas: fijar o ajustar), renovaciones y elección de DT usan el mismo mecanismo. Las tarjetas informativas avanzan con "Continuar". La variante con dinero (`+£…` a la derecha del botón) solo se usa cuando las filas no muestran el monto.
- **Quiebra:** con aviso amarillo o rojo (`getSolvencyForecast`) aparece la tarjeta de riesgo en Club, el tinte ámbar/rojo de la caja en el Header, la línea `summary` en Finanzas → Solvencia y la alerta en Alertas. La pantalla "Medidas de rescate" (`RescueScreen`) se abre desde cualquiera de ellos y desde la pantalla de alerta de la cola ("Ver medidas de rescate"): muestra el ánimo del club (Buena racha / Normal / Mala racha) y cada `RescueOption` con su plata exacta y signo, sus cláusulas (visibles al marcarla, antes de confirmar) y el motivo si no está disponible; se elige una (en la venta de urgencia, además el jugador) y el botón fijo confirma con `applyRescue` vía `act`. El ítem `solvency` de `getUrgentDecisions` no cuenta como pendiente (no es una decisión): entra a la cola como la pantalla de alerta de caja cuando aparece o empeora.
- **Verificación visual:** a 360×800 y 320×700 el rectángulo del botón principal es idéntico en Club, las pestañas, pendientes, decisión sin elegir, decisión elegida, titular, partido en vivo, cierre y Game Over; sin scroll fuera de las vistas permitidas y con controles de 44 px o más.

## Enseñanza y objetivo (rama `claude/b5-guia`)

- **Objetivo de la temporada (`getSeasonObjective`, `objective.ts`):** selector puro (no muta `g`, no toca `g.rng`) desde `userClub(g).expectedRank` (ranking salarial, fijo toda la temporada). Meta por división (cortes y frases en `OBJECTIVE`, `tiers.config.ts`): N2–N6 ascenso directo (esperado ≤ 2), play-off (≤ 6), mitad de tabla («cerca del X°») y salvarse (≥ 15); N1 título (≤ 2), Copa Continental Top 4 (≤ 4), mitad y salvarse. Puesto actual `null` antes de la fecha 1; estado `above` / `on` (±2) / `below`; `met` = en línea o mejor y sin descender. «Qué está en juego» sale de `APPROVAL.positionK`, `MANAGER.seasonConfidenceK`, ascenso, descenso y título (N6: descender es Game Over); nada hardcodeado en el texto.
- **Dónde se ve:** línea de 44 px en Club entre el estadio y el próximo partido («Objetivo: mitad de tabla · vas 5° ▲»; ▲ por encima, ≈ en línea, ▼ por debajo) que abre la subpantalla «Objetivo»; la misma tarjeta (`ObjectiveCard`) es la primera pantalla de la cola la primera vez que se abre en la pretemporada de cada temporada (botón «Continuar»); y en el paso 1 del cierre, una línea «Objetivo: cumplido / no cumplido» con el porqué.
- **Primeras veces («Cómo funciona», `ui/guide/`):** la primera vez en la carrera que aparece cada sistema en la cola (precios y abonos, sponsor de camiseta, presupuesto de la ventana, pedido del DT, oferta por un jugador, dilema, riesgo de quiebra con rescates; y el cierre de temporada antes del paso 1) se muestra ANTES de esa decisión una pantalla de título y 2–3 líneas (≤ 220 caracteres en total, `TIP_MAX_CHARS`) con el botón fijo «Entendido». Sin opciones, así que no viola «elegir + confirmar». Naming, renovaciones, clásicos y demás no tienen consejo. El botón cae en el mismo rectángulo que siempre.
- **Una sola vez por carrera:** lo visto vive en `localStorage` (`storage.ts`: `loadGuide` / `saveGuide`, clave `chairman-xi:guia:v1:{semilla}:{userId}`), nunca en `Game` ni en el JSON exportado. Los textos con números salen de las constantes del motor. Lógica pura y mapa ítem → consejo en `ui/guide/tips.ts`.
- **Ajustes:** «Consejos: Sí / No» (apaga solo los consejos, no el objetivo) y «Volver a ver los consejos» (los reactiva y olvida los vistos; el botón confirma en su propio texto, sin sumar alto: Ajustes no scrollea a 320×700).
