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

- **Sin scroll:** a 360×800 y 320×700, toda pantalla, subpantalla, ficha y flujo entra en el alto visible. Solo se desplazan: la lista del Plantel, Tabla → Liga, Tabla → Historial y Noticias (marcadas con `data-scroll="allowed"` o `Screen scroll`). En el cierre (pasos 2–3) y el relato del partido solo se desplaza la lista interna (`data-scroll-body="list"`).
- **Saltos de pantalla:** lo que no entra va a una subpantalla `Screen` a pantalla completa con cabecera fija "← Volver + título" y pie fijo; se usan `JumpTile` (2×2) y `JumpRow` (filas de salto). Nada de hojas que tapan a medias.
- **Shell:** barra superior de 48 px (`N# · Pos°`, `Sem X/52`, caja ámbar en negativo y roja pulsante en Administración, aprobación con punto, Ajustes); botón contextual de 48 px ("Resolver pendientes (N)" o Jugar/Avanzar/Saltar a Fecha 1/Iniciar cierre) y 5 pestañas de 56 px, ocultos dentro de las subpantallas. Alto con `100vh` de respaldo y `100dvh` donde exista.
- **Flujo de decisiones:** de a una, "← Pausar" + "Pendiente X/N" + categoría; tarjeta y botones en **un solo bloque** (16 px entre ambos, apoyado en el centro-bajo, sin pie separado); el aviso de urgencia (`vence esta semana`) va en el encabezado de la tarjeta y no hay pill que repita el título; dinero una sola vez; al resolver la última vuelve a Club. Mercado y Sponsors reutilizan el mismo flujo filtrado por tipo.
- **Club:** estadio compacto con nombre, próximo partido (escudo, local/visitante, OVR vs OVR, CLÁSICO; la velocidad `3s | Inst.` vive solo en Ajustes) y 2×2: Director técnico, Estadio y obras, Pendientes y Noticias (último resultado, alertas y boicot).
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
