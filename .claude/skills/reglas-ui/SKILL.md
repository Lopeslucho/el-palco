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
- **Escape (escritorio):** `Screen` registra una ficha en una pila (`registerScreen`, `kit.tsx`); Escape cierra solo la subpantalla de arriba, no todas las apiladas (Fase 6 · U6).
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
- **Riesgo de costo en dilemas (Fase 6 · A3):** una opción con `costRisk` suma a su línea de impacto «Riesgo 40 %: +£480» (probabilidad y monto exacto, una sola vez; `OptionImpact.costRisk`, monto de `dilemmaRiskAmount`, el mismo que cobra `resolveDilemma`). Es el único monto permitido en esa línea. Los botones de obras del estadio muestran la libra exacta (U4).
- **£ exactas y rendimiento en puntos con signo (Fase 4):** £ exactas en caja, sueldos, rescisión, intereses, tope de deuda y FFP; moral, confianza del DT, aprobación y césped se muestran con número (antes → después o delta con signo) y el rendimiento como «≈ −1,5 rend. 3 sem» (puntos de rendimiento del modelo de partido; 1 punto ≈ +3,3 % de chance de ganar, número de `winChancePerPoint`). La probabilidad de firma de un jugador sigue como etiqueta. `qualitative()` de `DecisionCard` sigue quitando los deltas sueltos de los textos del motor para no duplicar lo que ya muestra la línea de impacto.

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

## Bloque 5 · Fase 2 (UI): cancha llena (rama `claude/b5-f2-ui`)

- **Botón fijo en las subpantallas:** una `Screen` con botón principal usa la prop `dock` (no `footer`): lo dibuja en el mismo rectángulo que el `ActionDock` (360×800: x=12, y=681, 336×56; 320×700: x=12, y=581, 296×56). Todos los pies de un solo botón principal (DecisionFlow, Medidas de rescate, Fijar precios, Pedir préstamo, interino) usan `dock`; `footer` queda para pies de dos botones Cancelar / Confirmar.
- **Taquilla visible:** el titular del resultado de local suma `taquilla £X` (de `MatchResult.gate`) y, si se agotaron las entradas, cuántos quedaron afuera (`gateParts`, con `soldOutInfo`); la pestaña Caja del partido en vivo agrega la fila «Taquilla del partido». Sin `gate` (partidas viejas) solo se ven los hinchas. Finanzas → Taquilla (solo lectura) trae el salto «Taquilla por partido» → `GateScreen` (`finance/GateScreen.tsx`): lista con scroll de `getGateLines`, una fila de dos renglones por partido (rival y taquilla; fecha, público de aforo y «N afuera»), con aviso si la lista está vacía.
- **Tribunas (`club/Expansion.tsx`):** Estadio y obras → Tribunas abre `ExpansionScreen` (reemplaza a la hoja de la obra vieja de capacidad): 4 filas elegibles de `getExpansionQuotes` (chica, mediana, grande, tribuna temporal) y el botón fijo «Elegí una opción» → «Confirmar · {ampliación}» que llama `startExpansion` vía `act`. Cada fila: costo (una vez, sin monto en el botón), `+N butacas · N semanas · cierra N en obra`, `Mant. +£X/sem`, `N hinchas afuera`, `recupero X temp.` o `no se recupera`; si no está disponible, queda deshabilitada con su motivo. Con obra en curso, arriba va `WorkInProgress` (butacas cerradas, semanas que faltan y la tribuna temporal vigente). Obras viejas (sin `size`/`closed`) y listas vacías no rompen nada.
- **Sponsor que sigue al éxito (`sponsorPoach`):** entra a la cola como «Comercial» con la misma tarjeta que el sponsor: la fila de cada opción lleva el monto anual una sola vez (de `getDecisionConsequences`) y la duración y cláusula de su contrato con `contractTerms` (`poachContract`: A cambiar = `offer`, B renovar = `counter`, C seguir = sin contrato; ids `A`/`B`/`C`; respaldo por orden). Las frases del cuerpo que repiten montos se omiten. También se resuelve desde Finanzas → Sponsors → «Ofertas comerciales». Su consejo «Cómo funciona» está en `guide/tips.ts` (`sponsorPoach`, ≤ 220 caracteres).
- **Presupuesto de la ventana:** cada escalón muestra «≈ £X por temporada en sueldos» (`BudgetTierOption.wageMarginAnnual`) en su propio renglón; sin el dato no aparece. Con traspasos pagos el monto del escalón va en la línea del título para que el detalle use todo el ancho (entra a 320×700).
- **Pruebas:** `src/tests/ui-bloque5-f2.test.ts` arma datos falsos solo ahí (los stubs del motor devuelven vacío) y comprueba que la UI muestra los números del selector y no se rompe con listas vacías o campos ausentes. Las capturas con datos falsos inyectan `window.__TEST__` con un plugin de Vite de prueba, nunca en el código del juego.

## Bloque 5 · Fase 4 (UI): rendimiento visible (rama `claude/b5-f4-rendimiento`)

- **Impacto bajo cada opción de dilema:** `OptionView.impact` (de `getOptionImpact`, formateado en `decisions/impact.ts`): «≈ −0,4 rend. 1 sem · Moral 63→62 · Aprob. −2 · Conf. DT +6», en `font-semibold text-ink` (el lima es solo de la acción principal), sin montos (la línea de dinero ya los trae, una vez). Debajo va `OptionView.why` (`text-dim`, máx. 2 renglones). Con tres opciones (`dense`): si hay `why` se omite la nota de etiquetas, filas con `py-1`, panel `p-3.5`, y a ≤ 720 px de alto el contexto baja a 2 renglones, el título a `text-xl` y el hueco tarjeta-filas a 12 px. Medido a 360×800 y 320×700 con los 3 dilemas más largos de tres opciones y un `why` de 2 renglones: sin scroll.
- **Descanso y rotación (`squad/RotationScreen.tsx`):** fila `JumpRow` en Plantel con el pedido vigente y cuántos están cansados. Subpantalla fija: 3 opciones con el OVR del once de hoy, quiénes descansarían y los más cargados (5; 4 en pantallas ≤ 720 px). Jugador cansado: ícono en la lista (desde 360 px; a 320 manda el nombre y queda el ▼ del OVR) y «Cansado» en la ficha. Se mide con `auditoria/pantallas/medir-rotacion.cjs`.
- **Estado del equipo (`squad/ReadinessScreen.tsx`):** fila `JumpRow` en Plantel (debajo del resumen). Subpantalla fija: tarjetas Nivel del plantel (OVR del once, puesto entre los 120 clubes y en la división) y Estado (%, puntos de rendimiento), las 3 mayores mejoras (factor con signo + qué hacer), los 5 factores (filas de 44 px, elegir uno muestra causa y qué hacer) y «1 punto de rendimiento ≈ +3,3 % de chance de ganar». Cabe a 320×700 con ~40 px de holgura; si se suma contenido, medir de nuevo.
- Curso del DT (`CourseSheet`): fila «Rendimiento estimado»; cambio de estilo (`StyleSheet`): línea «≈ −1,0 de rendimiento por 6 partidos · Confianza del DT −10» al elegir el estilo.

- **Plantel sin tope:** ningún contador muestra «n/25». El cierre (paso 2–3) y los pedidos muestran el tamaño sin tope (`SquadCount` «n jugadores», en aviso desde `SQUAD.longFrom`); el botón «Subir» de la camada juvenil nunca se deshabilita. El botón fijo (`DockButton`) acomoda «Jugar Fecha N vs. Rival» en hasta 2 renglones (`line-clamp-2`), sin cortar el nombre (U2).
- **Impacto de las opciones: siempre antes → después** (moral, aprobación, confianza del DT, césped: «Conf. DT 62→66»), nunca solo el cambio; así se ve cómo está hoy y cómo queda (pedido del usuario, 2026-12-20).

## Bloque 5 · instalaciones (UI)

- **Estadio y obras:** tercera fila con el salto ancho «Instalaciones» (`N/32` niveles; «Obra en curso» o «Mejorar · desde £X») que abre `club/Facilities.tsx` (`FacilitiesScreen`): 4 filas elegibles de `getFacilityQuotes` (sin scroll a 360×800 y 320×700, 84 px cada una) y el botón fijo (`dock`, mismo rectángulo de siempre) «Elegí una opción» → «Confirmar · {instalación}» que llama `upgradeFacility` vía `act`. Cada fila: nombre y costo (una sola vez), puntos de nivel (`●●○○○…`, hasta 10) y «Nivel 2/10 → 3 · N sem. de obra», efecto exacto del próximo nivel (el museo suma su ingreso semanal), «Mant. +£X/sem» y «recupero X temp.» / «no se recupera» / «inversión deportiva» (entrenamiento y área médica). Con obra en curso o al máximo la fila queda deshabilitada con su motivo.
- **`StadiumVisual`:** prop opcional `facilities` (niveles); dibuja una ficha de 16×16 por instalación construida (cancha, cruz, museo, «P») con un punto por nivel, a la izquierda del escenario de Club y de Estadio y obras. Las de nivel 0 no aparecen.
- Etiqueta del libro mayor: «Museo y tour» (`museum`).

## Siguiente paso (pantallas) · rama `claude/sp-ui`

Solo leen selectores del motor (`getCityCampaignQuote`, `getPromiseOptions`, `getPromiseProgress`, `getSeasonStory`, `MatchResult.fanDelta`, `SeasonSummary.chronicle`, `verdict.promise` / `verdict.story`) y mutan con `act`. Todas sin scroll a 360×800 y 320×700 (medido con Playwright).

- **Campaña en la ciudad:** `club/Campaign.tsx` (`CampaignScreen`, `CampaignCard`). Cuarta fila de «Comercial y palcos» (`StadiumCard.tsx`): costo exacto, hinchas que suma, ingreso extra por temporada y recupero (`≈ N temp.` o «no se paga»); el botón fijo «Lanzar campaña» llama `startCityCampaign`; con la campaña en marcha dice «En marcha · faltan N semanas» (también en la fila) y sin disponibilidad muestra el motivo en ámbar.
- **Objetivo → saltos:** `guide/Objective.tsx` (`ObjectiveScreen` ahora recibe `act`/`say`) suma debajo de la tarjeta dos `JumpRow` compactas: «Historia de la temporada» y «Prometer en público» / «Tu promesa pública» (solo en pretemporada: antes de vender los abonos aparece en ámbar con «Primero vendé los abonos»; después de la pretemporada sin promesa desaparece).
- **Promesa pública:** `guide/PromiseStory.tsx` (`PromiseScreen`, `PromiseRows`, `PromiseMade`). 3 filas elegibles (`SelectRow`) con la meta en texto y el efecto en la aprobación como etiqueta cualitativa (`PROMISE_NOW`: sube un poco / bastante / mucho al prometer; `PROMISE_BROKEN`: baja bastante / mucho / muchísimo si no se cumple), botón fijo «Elegí una opción» → «Confirmar · {nivel}». Ya hecha: nivel, puesto hoy y «va camino a cumplirse / incumplirse» (`getPromiseProgress`, selector puro agregado en `promise.ts`).
- **Historia:** `StoryScreen` / `StoryCard` en el mismo archivo: título, texto, meta, avance, estado y premio/castigo de `getSeasonStory`.
- **Hinchas por partido:** pestaña Caja del partido en vivo (`match/MatchTicker.tsx`, `WeekCash`): mosaico «Hinchada +N / −N / sin cambios» (de `LiveGame.fanDelta`, lado del usuario; solo liga) junto a la taquilla en una fila de dos (a 320×700 no entraba en filas separadas).
- **Periodista:** `shell/NewsDrawer.tsx`: las noticias «Columna de X en Y: «…»» se dibujan como bloque con barra azul, rótulo «Columna», autor · medio y el texto en cursiva; cuentan como «Club».
- **Crónica:** `closing/Chronicle.tsx` (`ChronicleScreen`). Cierre → Paso 4 Resumen: «Trofeos y logros» y «Crónica» comparten renglón (dos `JumpRow` compactas) para entrar a 320×700; Tabla → Historial → Años: botón «Crónica de la temporada» dentro de cada temporada que la tenga. Paso 1 Veredicto: dos líneas de una fila bajo «Objetivo:» con el resultado de la promesa y de la historia (`verdict.promise` / `verdict.story`).
- Sin datos (partidas viejas, sin historia, sin crónica, sin `fanDelta`) nada se muestra ni se rompe.

## Elecciones con 4–5 opciones (rama `claude/op-ui`)

- **Modo compacto desde 4 opciones** (`COMPACT_FROM` en `DecisionCard.tsx`; con 2–3 todo sigue como antes). Genérico: depende de `d.options.length`, nunca del tipo de decisión.
- **Filas** (`CompactOptions` / `CompactList`, radio `SelectRow compact`): 44 px, rótulo hasta 2 renglones y a la derecha el dinero (`compactMoney`: primer tramo, «Caja +£180.000» → «+£180.000», «£295.500 por año» → «£295.500/año»; los demás tramos, como «Sueldos −£1.802/sem», van al detalle, así cada monto sale una sola vez) o la etiqueta de respuesta (renovaciones).
- **Detalle de la elegida** debajo de las filas (`data-option-detail`): nota, reacción, impacto (nunca recortado) y «por qué» (2 renglones). Todos los detalles se apilan en la misma celda de una grilla y los no elegidos quedan `invisible`: el alto es el del detalle más largo, nada se mueve al elegir. Sin elección dice «Tocá una opción para ver su detalle.». Confirmar es solo el botón fijo (nada preseleccionado, ninguna fila confirma).
- **Tarjeta (`Panel compact`)**: p-3 (p-2.5 a ≤ 720 px), título `text-xl` (`text-lg` a ≤ 720) de 2 renglones, contexto de 2 renglones (3 si las opciones no llevan línea de impacto: todo menos dilemas); `Stage` de la cola con `pb-1.5` a ≤ 720 px. Ofertas, sugerencia de salida y renovación traen su resumen compacto (`BidSummary`/`ExitSuggestionSummary compact`: cifras en un renglón de texto; renovación: pot en la línea del jugador y `RenewalAsk tight`, sin la nota del azar, que pasa al detalle de «Lo duda»).
- **Medido** (Playwright, fuentes del sistema, más anchas que Saira/Archivo) a 360×800 y 320×700 con dilemas de 4 y 5 opciones de rótulos de ~50 caracteres, impacto de 3 renglones y «por qué» de 2, sponsor ×5, naming ×4, clásico ×4, robo de DT ×5, oferta ×4–5, salida ×4 y renovación ×5: sin scroll vertical ni horizontal, controles ≥ 44 px. Presupuesto a 320×700: 471 px de alto útil (≈ panel 125 + filas 5×44 + 12 + detalle ≤ 95). Si se agrega contenido a una de estas tarjetas, volver a medir a 320×700.
- Pendiente conocido: a 320 px el contexto (`body`) largo se corta con «…» (2–3 renglones), igual que con 3 opciones.

## Elegir DT con 3–5 candidatos (rama `claude/op2-ui`)

- **Primer DT** (`shell/ManagerPick.tsx`) y **Mercado de DTs** (`club/ManagerMarket.tsx`) usan la misma lista compacta que las decisiones: filas elegibles (`SelectRow`), el detalle del elegido debajo (todos apilados en una celda de grilla `grid-cols-[minmax(0,1fr)]`, los no elegidos `invisible`: el alto no cambia al elegir) y el botón fijo (`DockButton`) que es lo único que confirma. Nada preseleccionado. La cantidad la da el motor (`initialManagerCandidatesOf`, `getManagerMarket`), la UI no la fija; perfiles desconocidos toman color por sueldo.
- **Primer DT:** fila de 52 px (nivel, nombre, perfil y sueldo); detalle con estilo, atributos, diferencia de sueldo y paciencia; botón «Elegí un candidato» → «Firmar a {nombre}». El botón va abajo del `main` de la portada (`mt-auto`).
- **Mercado:** fila de 44 px (nivel, nombre, origen · estilo, sueldo y compensación); el interino es una fila más («Confirmar al interino»). El detalle trae atributos y las consecuencias exactas en £ (compensación, indemnización, caja antes → después, sueldo y años) más chips; sin elegir, muestra la nota del mercado. Botón: «Elegí un candidato» → «Despedir y contratar» (segundo toque: «Confirmar · £total»; elegir otra fila cancela) / «Confirmar al interino». Se quitó la subpantalla de confirmación aparte.
- **Medido** (Playwright, fuentes del sistema) a 360×800 y 320×700 con 3, 4 y 5 candidatos (mercado también con interino y con ídolo, y con el segundo paso de despido armado): sin scroll vertical ni horizontal, controles ≥ 44 px. A 320×700 el mercado con 5 + interino tiene ~0 px de holgura: si se suma contenido al detalle, volver a medir. Con 6 filas (5 + ex-ídolo) no entra: el motor debe dar ≤ 5 en total.

## Renovaciones de 5 opciones (UI)

- **Una sola lista:** `RenewalOptions` (`squad/ContractPreview.tsx`) lee `getRenewalOptions` (nunca `getContractNegotiationPreview`) y la usan la decisión `renewal` de la cola, el Paso 2 del cierre (`ExpiredScreen` en `closing/ContractsStep.tsx`) y la ficha del jugador (`RenewScreen` en `PlayerSheet.tsx`). Fila de 44 px: rótulo, diferencia semanal con signo frente a lo que cobra hoy y la etiqueta de respuesta («Acepta» / «Lo duda» / «Rechaza»); «Dejar libre» muestra «libera su sueldo». Detalle del elegido: años y sueldo, margen que queda, total del contrato, cláusula (N4–N1) y etiquetas «Moral: baja / sin cambios», «Resultado al azar», «Se va libre». El sueldo absoluto solo va en el detalle (la fila lleva la diferencia): cada monto sale una vez.
- **Elegir + confirmar:** nada preseleccionado; botón fijo «Elegí una opción» → «Confirmar · {opción}» (`renewalDockLabel`). Se quitaron los botones «Renovar» por oferta y «Dejar libre» aparte del cierre. «Dejar libres restantes y seguir» no cambia. Con el plantel en el máximo técnico solo se puede dejar libre (`blockRenew`).
- **Partidas viejas:** una decisión `renewal` con ids `renew`/`renewCut`… se muestra como lista simple de sus propias opciones.
- **Medido** (Playwright, estado real del motor) a 360×800 y 320×700 con 1, 3 y 5 vencidos y una decisión `renewal`: sin scroll fuera de la lista del cierre (`data-scroll-body="list"`; con 5 filas a 320×700 la lista rueda 2 px), sin scroll horizontal, controles ≥ 44 px. La decisión de la cola a 320×700 queda con 20 px de holgura antes del botón: si se agrega contenido, volver a medir.

## Elecciones: revisión con datos reales (2026-12-21)

- `ALWAYS_COMPACT` (`DecisionCard.tsx`): ofertas por jugadores, salida sugerida y sponsor que sigue al éxito van en lista compacta aunque lleguen con 3 opciones; las demás, desde `COMPACT_FROM` (4).
- La situación (`sub` de `Panel`) y el detalle de la opción se leen enteros: nada de «…» en el texto que hace falta para decidir.
- Medir con decisiones reales del motor (los 50 dilemas y los demás tipos), con las fuentes cargadas, tocando cada opción, a 360×800 y 320×700.
- Reacciones con número: el número va entre paréntesis («El DT acepta a disgusto (confianza −4)»), así `qualitative()` lo saca sin cortar la frase. Montos siempre con `fmtExact`.

## Las 4 mejoras (UI): agenda semanal y campaña con 3 tipos

- **Casilla de Club (`club/agendaView.ts`, `thirdTile`):** con pendientes, «Pendientes» como siempre; sin ellos, «Agenda» («Elegí 1 de N», o lo hecho: «Hablaste con el capitán»; «Se define al jugar» si es apuesta). Sin acciones, «Al día». La agenda es opcional: nunca insignia, aviso, tono de urgencia ni freno al avanzar.
- **Agenda (`club/Agenda.tsx`):** `CompactList` (rótulo y costo; en el detalle pista, qué se gana, qué se arriesga y otros costos) + botón fijo. Hecha, cuenta qué pasó sin salir de la pantalla; debajo, «Tu última apuesta». Consejo `agenda` de `tips.ts` dentro de la subpantalla (no entra en la cola).
- **Campaña (`club/Campaign.tsx`):** los 3 tipos de `getCityCampaignQuotes` en `CompactList`; el plazo del ingreso extra se dice siempre (por temporada / en las 8 semanas / hasta el cierre + 1 año de sponsor). Si ninguno se puede, lista apagada sin detalle y el motivo común una sola vez.
- **Medir:** `auditoria/pantallas/estados-agenda.ts` + `medir-agenda.cjs` (estados reales, toca cada opción y confirma). Pendiente conocido, anterior a esto: a 320×700 Club rueda con la tarjeta de riesgo de quiebra y la línea de Copa en el próximo partido (+73 px en N1).
