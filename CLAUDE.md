# Chairman XI — reglas del proyecto

Simulador móvil de presidencia de un club en el fútbol inglés. Moneda en libras (£), interfaz en español.
- **Clubes de la IA:** los 120 clubes reales de la temporada 2026–27 (20 por división, ver `src/engine/clubs.catalog.ts`), con nombre, código de 3 letras, nombre corto y colores reales, y sus clásicos históricos. Los escudos siguen siendo geométricos (no se copian escudos reales).
- **Club del usuario:** siempre ficticio (sorteado, o con el nombre y los colores que el jugador elige en la portada); ocupa el lugar del club real #20 de su división y hereda su clásico.
- **Inventados:** jugadores, DT, sponsors, personas y rivales continentales. No usar nombres ni marcas reales fuera del catálogo de clubes.

## Cómo trabaja Claude (leer siempre)

- Respuestas breves y claras, en español. Preguntar ante dudas; decir si no se sabe algo o si el usuario se equivoca.
- **Participar en las decisiones:** en cada pedido, antes de ejecutar, señalar en pocas líneas y con una recomendación concreta: una decisión mejor si la hay, fallos lógicos o matemáticos, exploits claros y problemas no previstos. El usuario decide.
- Cambios grandes: diseñar antes de tocar código (plan corto, aprobación del usuario y recién ahí agentes).
- Agentes rápidos y económicos: leer solo lo necesario, plazos cortos y simulaciones chicas; la calidad se controla en la revisión final.

## Principios de diseño (anti-exploit)

- Un rescate (préstamo, colecta, rebaja de sueldos, venta de urgencia, sponsor auxiliar) nunca debe convenir más que no haberlo necesitado; si no, conviene entrar en rojo a propósito.
- Lo que se genera al avanzar la semana `w` recién se ve en `w+1`: todo plazo (`expires`) debe ser ≥ `w+1` (ofertas y pedidos del cierre de ventana).
- Un botón que se toca en serie nunca confirma una decisión con opciones sin una elección explícita.
- La bola de nieve es deseada (ganar → más plata → ganar más, como en el fútbol real). El contrapeso nunca la frena: suben las exigencias de la afición, los jugadores y el DT, los pedidos y los dilemas.
- Los números que ve el jugador salen del mismo código que usa el motor (selectores), nunca de fórmulas duplicadas.
- **Extremos sin romper el juego:** ni la ruina total ni la abundancia total traban o rompen la partida. Un club hundido siempre tiene salidas (caras); un club que gana factura más, pero no se vuelve automáticamente el mejor del mundo. Todo es relativo a la división y al resto de los números, nunca exagerado ni abusivo; se prueba con casos extremos en los tests.

## Arquitectura (innegociable)

- Stack: Vite + React + TypeScript (`strict: true`) + Tailwind CSS + Vitest. Despliegue automático en GitHub Pages (`.github/workflows/deploy.yml`).
- `src/engine/`: TypeScript 100 % puro.
  - Cero imports de React, DOM, `window` o `localStorage`, y cero APIs de Claude Artifacts.
  - El motor solo muta el objeto `Game` que recibe; la UI clona el estado antes de avanzar.
- Azar: solo con el RNG determinístico con semilla `Mulberry32` de `src/engine/rng.ts`.
  - El estado del RNG vive dentro de `Game`, así una partida guardada se reproduce igual.
  - Prohibido `Math.random` en el motor.
- Anclas económicas y constantes de balance: solo en `src/engine/tiers.config.ts`. Nada de números mágicos de economía en otros archivos.
- `src/tests/`: suite headless con los 12 invariantes (balance, FFP, Copa Continental, cierre y línea de tiempo).
- `src/ui/`: React, con persistencia en `src/ui/storage.ts`: `localStorage` más exportar/importar JSON.
- Sin estado global, sin HTML dentro de strings. Los textos del motor son texto plano.

## Prohibiciones de diseño (NO implementar)

- **Sin compra directa de jugadores por el presidente.** Es 100 % principal-agente: todo fichaje entrante sale de una propuesta del DT, guiada por el presupuesto de la ventana (4 escalones). El presidente solo puede aprobar, contraofertar (máx. 2 rondas) o vetar.
- **Sin fortuna personal del presidente.** Ni sueldo propio ni inyecciones de capital privado.
- **Sin APIs de Claude Artifacts** ni código acoplado al DOM dentro del motor.

## Agentes (subagentes)

- Todo agente que se lance para escribir o revisar código usa **Sonnet 5.5 con esfuerzo high** (en la herramienta Agent: `model: "sonnet"` y `effort: "high"`), salvo que el usuario pida otro modelo o nivel.
- Guía de modelos:
  - **Sonnet high:** diseño, pantallas, textos y ajustes visuales. **Sonnet medium:** tareas mecánicas (renombrar, cambios en masa).
  - **Haiku:** solo búsquedas en el código, resúmenes y cambios muy acotados. Nunca para diseño, motor ni uniones de ramas.
  - **Opus high:** coordinar, unir ramas, resolver conflictos y la **revisión final antes de pasar a `main`** del trabajo hecho por Sonnet.
  - **Opus xhigh:** solo en casos especiales (cambios delicados del motor: economía, balance, fórmulas).
  - **max: nunca.**
- **Guardado automático:** cada agente trabaja en su propio worktree con un proceso de fondo que, cada minuto, guarda (`git add -A && git commit` si hay cambios) y sube su rama a GitHub, sin depender del modelo (así un corte por límite de uso pierde como mucho 1 minuto). Antes de pasar a `main` se pueden juntar esos commits.

## Verificación obligatoria antes de cerrar cualquier tarea

```
npx tsc --noEmit
npm test
npm run build
```

Las tres en verde. Nunca debilitar un test para que pase: se corrige la fórmula en `src/engine/`.

## Pirámide y calendario (52 semanas exactas)

| Div | Nombre | OVR |
|-----|--------|-----|
| N1 | Premier League | 85–95 |
| N2 | Championship | 75–84 |
| N3 | League One | 65–74 |
| N4 | League Two | 55–64 |
| N5 | National League | 45–54 |
| N6 | National League North/South | 35–44 |

- 6 divisiones de 20 clubes ficticios.
- **Calendario:**
  - Sem 1–4: pretemporada.
  - Sem 5–42: 38 fechas de liga.
  - Sem 43–44: play-offs del 3° al 6°. Semis a partido único en casa del mejor ubicado y final en cancha neutral.
  - Sem 45–52: receso de 8 semanas, descontado en bloque en la transición.
- **Ascensos y descensos:**
  - Ascienden 3: 1° y 2° directo, más el ganador del play-off.
  - Descienden 3: 18° a 20°.
  - **Descender de N6 = Game Over** (club desafiliado). Los clubes IA que terminan 18–20 en N6 quedan re-elegidos en N6.
- **Copa Nacional** en las semanas 10, 16, 22, 28, 34 y 40.
  - Juegan los 120 clubes, con 8 exentos en la primera ronda. Semifinal y final se juegan en la semana 40.
  - Empates por **penales determinísticos**: 5 tiros más muerte súbita, ponderados levemente por OVR del arquero y moral, con tope de seguridad sin bucles infinitos.
- **Tramos:**
  - N6–N5: sin traspasos pagos. Solo libres, cantera y cesiones con sueldo compartido al 50 %.
  - N4–N3: traspasos pagos, contratos de 2–4 años, cláusulas, naming del estadio y préstamos bancarios.
  - N2–N1: FFP (déficit móvil de 3 años con multa o quita de puntos) y copa continental.

## Anclas anuales por división (`tiers.config.ts`, N6 → N1)

- Ingreso total por año: £120k / £500k / £2.50M / £10.0M / £35.0M / £120.0M.
- Asistencia media: 400 / 1.200 / 3.500 / 8.500 / 18.000 / 38.000.
- Entrada de referencia (`P_ref`) más consumo base (incluye palcos): £7+£3 / £10+£5 / £15+£7 / £21+£9 / £28+£12 / £40+£15.
- Bloque no-taquilla anual (TV + comercial): £44k / £158k / £1.037M / £5.155M / £21.32M / £80.29M. Reparto exacto, sin inflar el total:
  - TV: 55 %. El 60 % es fijo, repartido en las 38 fechas; el 40 % es por mérito al cierre de la temporada.
  - Sponsor principal: 25 % en N4–N1 y 35 % en N6–N5.
    - Hay 3 ofertas: 1 año alto, 3 años fijo (inmune a cambios de división) o por objetivos.
  - Camisetas: 10 % base, escalado por `Hinchada/Base × factorAprobación × factorReputación`.
  - Naming del estadio: 10 % base, desde N4, como contrato multianual aparte.
- Palcos y comodidad: el consumo por asistente es `consumoBase × (0.85 + 0.30 × comodidad)`. La comodidad estándar 0.5 da 1.00x.
- Masa salarial por semana: £1.5k / £6.2k / £31k / £125k / £450k / £1.60M.
- Infraestructura más staff por semana: £0.7k / £3.2k / £16k / £65k / £225k / £750k.
- Tope de deuda (descubierto): −35 % del ingreso anual de la división. El saldo negativo paga 0,22 % de interés semanal.
  - **Paracaídas acotado:** la temporada siguiente a un descenso, el tope es −50 % del ingreso de la **nueva** división. Desde la segunda temporada vuelve a −35 %.
  - Superar el tope activa una Alerta de Administración de 4 semanas. Si al cumplirse la semana 4 sigue por debajo, es Game Over.
  - El receso nunca dispara un Game Over directo: traslada la alerta a la semana 1.

## Demanda y abonos (anti-exploit)

- `p = P_ticket / P_ref` en `[0.70, 1.50]`. Descuento de abono `d` en `[0, 0.25]`.
- `E(p) = 1 + 0.35·(1 − p)` si `p ≤ 1`; si no, `p^−2.2`.
- Los abonos usan el precio efectivo `p_st = p·(1 − d)`, nunca `d` aislado.
  - Curva propia de abonos (`SEASON_TICKET_CURVE`): `abonados = hinchada × 0,40 × E(0,90) × C(p_st) × aprobación`. C = 70 % núcleo duro (elasticidad 1) + 30 % abonado por conveniencia (logística centrada en 5 % de ahorro, ancho 0,025) + 0,11 de cazadores de ofertas (logística centrada en 15 % de ahorro, ancho 0,015, saturan cerca del 20 %); C = 1 en el estándar (p = 1, d = 10 %). Con p = 1: 0 % → ×0,67; 20 % → ×1,23; 25 % → ×1,29.
  - Fidelidad según la aprobación (`loyaltyByApproval`, interpolada: 30 → 0,5; 45–65 → 0,3; 80 → 0,1): la demanda de liga suma ese peso por cada abonado de más (y lo resta por cada uno de menos) frente al descuento estándar al mismo `p`. Con el estándar no cambia nada (la IA y las anclas quedan iguales).
  - Trade-off buscado (test en `abonos.test.ts`): 20 % deja más caja hoy que 10 %; 25 % deja menos caja hoy que 20 %; en la temporada gana 0 % peleando arriba, 10 % a mitad de tabla y 20 % en una mala campaña.
  - Se cobran 100 % en efectivo en la semana 1.
  - En cada partido de local la entrada suelta se cobra SOLO sobre `Asistencia − AbonadosPresentes`. El consumo y los palcos sí se cobran sobre la asistencia total.
- Techo de hinchada visible: `BaseDiv × (0.70 + 0.60·Rep) × (0.85 + 0.30·Comodidad)`.
  - Convergencia anual hacia el techo: 25 % si el club sigue en la misma división, 45 % de golpe al ascender (euforia) y 50 % al descender (fuga del público casual).

## Aprobación del dueño único (0–100, memoria del 80 % entre temporadas)

- **Asistencia:** desde el Bloque 4 es una curva continua (ver "Reglas del Bloque 4"), no un escalón por banda: 30 → ×0,8; 45–65 → ×1,0; 80+ → ×1,1. Las bandas siguen mandando en todo lo demás.
- **75–100 (Euforia):** sponsors +10 %, localía +2.5.
- **40–74 (Estable):** base 1.0x, localía +1.8.
- **20–39 (Crisis):**
  - Abonos −25 %, sponsors −25 %.
  - Salarios exigidos +20 %, ofertas entrantes −15 %.
  - Localía +0.5.
- **0–19 (Boicot):**
  - Techo de asistencia del 40 %.
  - Abonos −55 %, sponsors −45 %.
  - Salarios +35 %, ofertas −25 %.
  - Localía 0.0.
  - Tras 8 fechas seguidas por debajo de 20, el DT renuncia y los 2 mejores jugadores piden el traspaso.
- Las obras de infraestructura suman como máximo +8 de aprobación por temporada.
- La expectativa sale del ranking salarial de la división.

## Motor de partidos (Poisson transparente)

- `R_eff = OVR_XI + d_moral(−3..+2.5) + d_forma(−1.5..+1.5) + d_tactica(−2..+2) + d_localia(0..+2.5) + d_fisico(−2.5..0)`
- `d_moral = clamp((moralXI − 55) / 12, −3, 2.5)`
- `λ_L = clamp(1.25·e^(0.055·dR), 0.25, 4.50)`
- `λ_V = clamp(1.25·e^(−0.055·dR), 0.20, 4.20)`
- Cada partido devuelve un desglose auditable de 3 barras:
  - Calidad Base XI.
  - Moral + Forma.
  - Táctica + Localía + Físico.
- En la copa también devuelve el resultado de los penales.

## Principal-agente: DT, fichajes, contratos y moral

- **DT:**
  - Atributos: `C/M/S` (1–99: coaching, manejo de grupo, scouting), `Potencial`, `Estilo` (`Posesión/Mixto/Directo`) y `Confianza` (0–100).
  - Con confianza menor a 35, el aporte táctico se topea en 0 y hay −1.0 de OVR. Con menos de 15, renuncia.
  - Progresa si supera la expectativa o asciende, hasta su potencial.
- **Acciones del presidente sobre el DT:**
  - **Curso de capacitación:** máximo 1 por temporada y 1 activo a la vez. Cuesta ~2 % del ingreso anual de la división, se paga al empezar y termina en 1–2 semanas: recién ahí suma +1 a +2 en C/M/S, hasta el potencial. Si el DT se va antes (despido, robo, renuncia), se pierde.
  - **Cambio de estilo:** confianza −10 y −1.0 de OVR táctico durante 6 partidos de adaptación.
- **Pedidos de fichaje del DT:**
  - Hay 1 a 3 por ventana: semanas 1–4 y 24–27.
  - Los guía el presupuesto de la ventana (ver Reglas de Fase B). La Directiva (`Formar y Vender`, `Equilibrado`, `Ganar Ya`) sigue en el motor para bots y simulaciones; el humano usa `Equilibrado` y no la ve.
- **Agentes libres en N4–N1:**
  - Prima de firma del 20–35 % del salario anual, y salario +15–25 %.
  - Perfil más veterano.
  - Varianza de adaptación de ±3 OVR en los primeros 10 partidos, mitigada por el scouting.
- **Valuación:** `V_base = 300000 · 1.142^(OVR−60) × M_edad × M_contrato × M_potencial × M_division`.
- **Salario de referencia `W_ref(OVR)`:** interpolación log-lineal de `0.063 × tier.weeklyWageBill`, con anclas en el OVR medio de cada división.
- **Contratos:**
  - Quitar los bonos suma +7–10 % al salario base.
  - Existen la cláusula de rescisión y la rebaja del 20 % por descenso.
  - Personalidades: `Leal`, `Profesional` y `Ambicioso`.
- **Moral individual (0–100):**
  - Un titular que cobra menos del 70 % de `W_ref` queda con la moral topeada en 45 y no renueva.
  - Si 3 o más titulares tienen moral menor a 40, se dispara un contagio de −8 al resto del plantel.
- **Transición anual, en este orden:**
  1. Premio del 40 % de la TV, receso de 8 semanas, aprobación, hinchada, DT, FFP y cláusula de descenso.
  2. Evolución, retiros y vencimientos.
  3. Camada juvenil de 3–5 jugadores, con tope de plantilla de 25.
  4. Balance anual y recién al final cambia `club.tier`. Sponsors y naming conservan plazo y monto originales.
- Mínimo 16 jugadores por plantel, con arquero autocompletado de emergencia.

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

## Reglas de cierre de Fase 1 (definitivas)

- **Rescisión:** `0.60 × sueldo semanal × semanas restantes`, con un mínimo simbólico de 4 semanas y nunca más del 100 % de lo que resta. Rescindir siempre cuesta menos que esperar al vencimiento (salvo en las últimas 2 semanas, donde iguala).
- **Sin subsidios al descendido:**
  - El costo de infraestructura no tiene tope: un estadio sobredimensionado paga su mantenimiento real.
  - Paracaídas de deuda de una sola temporada, a −50 % del ingreso de la nueva división.
  - La IA recién descendida vende a sus jugadores sobredimensionados (OVR por encima del máximo de la nueva división) al 85 % del valor de su división anterior, hasta acercar la masa salarial a su tope.
- **Cesiones:**
  - Entrantes: máximo 2 en simultáneo (cuentan en el plantel y pagan el 50 % del sueldo).
  - Salientes: hasta 6 jugadores de cualquier edad, solo en ventanas. No ocupan lugar en el tope de 25, el destino cubre una parte del sueldo (ver Cesiones salientes) y vuelven al cierre de la temporada (siguen desarrollándose afuera).
- **Hinchada:** convergencia asimétrica 25 % / 45 % (ascenso) / 50 % (descenso).
- **Perfiles de riesgo de los dueños IA** (asignados con el RNG al crear la partida, por división):
  - 20 % Agresivos: 85 % del dinero libre a sueldos; devuelven deuda más despacio.
  - 60 % Equilibrados: 60 %.
  - 20 % Austeros: 45 %.
  - Todos retiran como dividendo lo que supera el 50 % del ingreso anual. Meta de solvencia IA a 10 años: banda de 88–94 %.
- **Pedidos del DT:** 1–3 por ventana, uno por cada puesto flojo distinto del XI (del peor al mejor). Si el puesto está por debajo de la banda de la división, busca primero candidatos dentro de la banda. En divisiones con traspasos compara mercado y agentes libres y pide la mejora más grande.

## Otras decisiones de diseño (a revisar)

- **IA:** el excedente sobre el 50 % del ingreso se retira como dividendo; piso salarial del 30 % de la masa de referencia. Si un titular de la IA cobra menos del 70 % de `W_ref`, la IA le sube el sueldo a `W_ref` (la misma regla que castiga al usuario).
- **Plantel estándar:** 11 titulares a `W_ref(T)` y 9 suplentes al OVR cuyo sueldo completa exactamente la masa de referencia.
- **Tope de 25:** el DT no pide refuerzos si el plantel (más los pedidos pendientes) llega a 25; cada pedido reserva su parte del presupuesto de la ventana.
- **Scouting:** el DT busca hasta `max(XI + 6, medio de la división + 3) + S/25` OVR.
- **Ofertas por descendidos:** cada jugador por encima del OVR máximo de la división aumenta la chance de recibir ofertas.

## Reglas de Fase 2A (motor)

- **Liquidación justa al descender:** un jugador sobredimensionado (OVR > máximo de su división) que el usuario pone en venta (`setTransferListed`) recibe en la ventana de verano (Sem 1–4) una oferta garantizada de un club de la división de arriba, al 75–85 % de su valor en esa división, con el descuento de Crisis/Boicot. Vale también desde N5 porque el comprador (N4) tiene traspasos pagos, igual que la IA descendida.
- **FFP (N2–N1):** ventana móvil de 3 temporadas (solo cuentan las jugadas en N2–N1), déficit permitido del 10 % del ingreso de cada una; el resultado excluye obras.
  - Leve: multa del 30 % del exceso y −3 puntos.
  - Grave (exceso > 20 % del límite): multa del 50 %, −6 puntos y la temporada siguiente gasto neto en traspasos y primas <= £0 (DT, fichajes e IA lo respetan).
- **Copa Continental:** Top 4 de N1 + campeón de Copa (o el 5°). Cuadro de 16 con rivales generados (OVR 87–90 / 90–93 / 92–95 / 94–96) en las semanas 13, 19, 25 y 37 (final neutral). −0,5 de físico en la fecha de liga de esa semana. Premios: £4,0M por clasificar y £2,5M / £4,0M / £6,0M / £10,0M por ronda ganada (campeón: £26,5M). Aprobación +20 al campeón y +8 a semifinalistas y finalista.
- **Cierre de temporada en 4 pasos** (`g.closing`, persistido e idempotente):
  1. Veredicto: TV por mérito, receso, aprobación, hinchada, DT, FFP y cláusula de descenso.
  2. Contratos: evolución, retiros y vencimientos. El humano decide cada vencido (renovar o dejar libre) y el DT si venció su contrato.
  3. Cantera: 3–5 juveniles; el humano promueve (tope 25) o descarta.
  4. Resumen: balance, cambio de división, administración, mercado de la IA, historial, trofeos y logros.
  - `advanceWeek(g, { auto: true })` resuelve el cierre solo (vencidos libres, juveniles hasta 25, DT renovado): **solo bots y simulaciones headless**. El humano siempre decide a mano.
- **Pretemporada:** `confirmPricing` vende los abonos en el momento (una sola vez, Sem 1); `confirmDirective`; `skipToMatchday1` se frena en pedidos del DT, ofertas o alerta de administración. El humano tiene hasta el cierre de la Sem 4 para llegar a 16 jugadores con arquero; si no, autocompletado de emergencia.
- **Selectores puros** (`selectors.ts`): dinero exacto; reacciones humanas como etiquetas cualitativas.


## Reglas de Fase 2B (UI móvil)

- **Motor congelado:** la UI solo lee selectores (`getUrgentDecisions`, `getFfpStatus`, `getFanCapBreakdown`, `getPricingSimulation`, `getContractNegotiationPreview`, `getDecisionConsequences`, `getLiveStandingsAtMinute`) y muta con acciones del motor sobre un clon (`act`).
- **Shell:** ver "Reglas de UI limpia" (reemplaza la barra de 52 px y la campana).
- **Ajustes:** Guardar ahora, velocidad de partido por defecto (`3s | Instantáneo`, en `localStorage`), Exportar/Importar JSON, respaldo Gist privado (token e ID solo en el dispositivo) y **Reiniciar partida** con doble confirmación.
- **Paleta fija (Estadio de noche):** fondo `#0A0E14`, tarjetas `#121821`, elevadas `#1A222D`, bordes `#253040`, texto `#F3F6FA` / `#95A3B5` / `#5D6B7E`; acento lima `#C8F031` solo para la acción principal y el estado activo/seleccionado (`bg-accent/15 text-accent ring-1 ring-inset ring-accent/50`); estados solo verde `#34D399`, ámbar `#FBBF24`, rojo `#F87171`, azul `#60A5FA`. `tabular-nums` en todo número. Botón principal común: `src/ui/shell/PrimaryAction.tsx`.
- **Reglas duras:** sin scroll horizontal a 360 px, tablas de 5 columnas como máximo, controles de 44×44 px o más, sin popups informativos con solo "OK".
- **Dinero exacto, política cualitativa:** £ exactas en caja, sueldos, rescisión, intereses, tope de deuda y FFP; reacciones del DT, hinchas, moral y probabilidad de firma solo como etiquetas (`qualitative()` en `DecisionCard` quita los deltas numéricos de los textos del motor).

## Reglas de Fase 3 (capa de alma)

- **Solo el club del usuario:** dilemas, clásicos, ídolos, premios con efecto y robo de DT no tocan a la IA. El azar sale de `soulRng(g, etiqueta)` (semilla + temporada + semana), así el RNG principal no se mueve.
- **Renglones de caja:** la gestión del DT tiene renglones propios que cuentan en el resultado operativo y en el FFP: `managerIn` ("Cláusula del DT", ingreso) y `managerOut` ("Gestión del DT": blindaje y fichaje del reemplazo). El Partido Homenaje entra en `gate`; el resto usa las `LedgerKey` existentes.
- **Dilemas (`dilemmas.ts`):** ver "Reglas del Bloque 3" (reemplaza el ritmo 4–6, la separación de 5 semanas y el enfriamiento de 5 temporadas). Vencen a las 2 semanas con la opción equilibrada; los bots la eligen. Los "estrictos" (contextuales) nunca se usan de relleno.
  - **Temporada 1 protegida:** sin dilemas antes de la Sem 6 (arranque del torneo) y sin dilemas de relleno cuya opción por defecto cueste más del 1 % del ingreso anual o dañe al plantel (bajas, lesiones, moral colectiva, desgaste o aprobación < −3).
- **Clásicos:** rival histórico (`rivalClubId`) y rival deportivo (`sportingRivalId`, se fija por play-off o pelea de puntos y se enfría tras 3 temporadas sin compartir división). Semana de clásico: demanda ×1,45 sin castigo de Crisis/Boicot (el furor del Bloque 4 solo suma); resultado ×2 en aprobación y moral (moral base 2), igual para el rival histórico y el deportivo. Premio opcional = 50 % de la masa semanal, se paga solo si se gana.
- **Hazaña de copa:** eliminar a un club 2+ divisiones arriba da +15 de aprobación y +0,04 de reputación, y queda en el historial.
- **Ídolos:** 4+ temporadas como titular (≥60 % de las fechas), 2 éxitos clave, o canterano en récords / 150 PJ / 50 goles. Merch +10 % por ídolo (tope +25 %), absorben el 25 % de las caídas de moral colectiva; su salida cuesta −15 a −22 de aprobación (según temporadas) y −6 de moral. Partido Homenaje en el Paso 2 del cierre (taquilla llena + hospitalidad, +12 de aprobación); Profesional/Leal quedan como candidatos a DT ("Ídolo del club").
- **Premios:** Goleador, Mejor Jugador y Jugador de la Hinchada al cierre; Goleador y Mejor del usuario suben 15 % su valor la temporada siguiente.
- **Robo de DT:** una vez por temporada desde un club 1–2 divisiones arriba. Negar (confianza −25, no renueva hasta recuperarla en 75), Blindar (costo en `managerOut`, +1 año y promesa de aprobar un pedido en la próxima ventana) o Cobrar la cláusula (entra en `managerIn`; `min(0,5 × sueldo semanal real × min(semanas restantes, 52), 3 % del ingreso anual de la división)`) y pasar al interino + mercado de DTs.
- **UI de decisiones:** cada opción de dilema muestra el impacto en caja una sola vez y con signo (`+£`, `−£` o `£0`); ninguna tarjeta marca la opción por defecto (el aviso general del botón Continuar sigue explicando que lo que vence se resuelve solo, salvo la elección obligatoria del DT).
- **Guardado:** los campos nuevos de `Player` son opcionales (ausente = valor por defecto) para que el ida y vuelta por JSON quede idéntico; la migración solo estima temporadas como titular en partidas anteriores a la Fase 3.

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

## Cesiones salientes (a toda edad)

- Cualquier edad, cupo de 6 y solo con ventana abierta (Sem 1–4 y 24–27). Sin repatriación antes del cierre.
- Candados: nunca deja el plantel por debajo de 16 ni al club sin arquero; el destino nunca es el club del usuario.
- `getLoanOfferPreview(g, id)`: puro y determinístico; la semilla es partida + temporada + ventana + jugador (no consume `g.rng`). Mirar la ficha varias veces nunca cambia la respuesta.
- Destino: el club de la división más alta (desde la del usuario hacia abajo) donde el jugador tiene nivel.
- Reparto del sueldo que cubre el destino (`LOANS` en `tiers.config.ts`):
  - Juvenil (<= 22): 30–60 %.
  - Adulto con sueldo razonable: 50–75 %.
  - Sobrepagado (> 1,3 × `W_ref`) o en declive (31+): 25–45 %.
  - Sin interesados: 34+ años, o 31+ cobrando más de 1,6 × `W_ref`; los demás pueden quedar sin interés según la tirada de la ventana.
  - El resto sigue en la masa salarial semanal, la caja y el FFP. Partidas viejas sin `loanCover` pagan el 50 % de siempre.
- Costos: titular habitual → −6 de confianza del DT; mayor de 22 → −10 de moral; ídolo → la mitad del golpe a la aprobación de venderlo.
- El contrato corre afuera: si le queda 1 año, vuelve al cierre y pasa por el vencimiento normal (el humano decide; en `auto` se va libre).
- UI: botón Ceder siempre en la ficha, con motivo corto si no se puede (`Mercado cerrado`, `Cupo 6/6`, `Ya cedido`, `Sin interesados`, `Plantel mínimo`, `Último arquero`); confirmación sin scroll con destino, £/sem y % de cada parte, margen salarial antes → después y avisos cualitativos.

## Orden del Plantel

- Encabezados que ordenan, de 44 px de alto; la flecha aparece solo en la columna activa.
- Pos: táctico ARQ → DEF → MED → DEL, desempate por OVR descendente; el segundo toque invierte. Nunca alfabético.
- Edad: primero ascendente; OVR y Sueldo: primero descendentes. Un segundo toque invierte.
- Se combina con los filtros y se mantiene al volver de la ficha.

## Reglas de UI limpia (pantallas fijas, rama `claude/ui-limpia`)

- **Sin scroll:** a 360×800 y 320×700, toda pantalla, subpantalla, ficha y flujo entra en el alto visible. Solo se desplazan: la lista del Plantel, Tabla → Liga, Tabla → Historial y el Historial de noticias (marcadas con `data-scroll="allowed"` o `Screen scroll`). En el cierre (pasos 2–3) y el relato del partido solo se desplaza la lista interna (`data-scroll-body="list"`).
- **Saltos de pantalla:** lo que no entra va a una subpantalla `Screen` a pantalla completa con cabecera fija "← Volver + título" y pie fijo; se usan `JumpTile` (2×2) y `JumpRow` (filas de salto). Nada de hojas que tapan a medias.
- **Shell:** barra superior de 48 px (`N# · Pos°`, `Sem X/52`, caja ámbar con aviso amarillo y roja con aviso rojo de quiebra, pulsante en Administración; aprobación con punto; Ajustes), contenido, **ActionDock** (botón principal único de 56 px, ancho completo, siempre en el mismo rectángulo) y 5 pestañas de 56 px. Solo las subpantallas (`Screen`) tapan el dock y las pestañas; las secuencias no. Alto con `100vh` de respaldo y `100dvh` donde exista. Ver "Reglas del Bloque 5 · Fase 1".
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

## Reglas de Fase B (taquilla y presupuesto del DT, rama `claude/taquilla-presupuesto-dt`)

- **Sin doble conteo:** la entrada suelta se cobra solo a `asistencia − abonados presentes`; consumo y palcos, sobre la asistencia total. La UI ya no suma consumo como si fuera "taquilla".
- **Precio congelado:** entrada y descuento se fijan una sola vez, en la Sem 1, con "Fijar precios y vender abonos". Después `setPricing` responde "Los precios quedan fijos hasta la próxima pretemporada." y la pantalla es de solo lectura. Partidas viejas: `pricingDone` ya marcado bloquea igual.
- **Taquilla (UI):** sin "Temporada £", "+£ vs. actual" ni "Taquilla/partido". Solo "Caja de abonos hoy", "Demanda" (`demandLevel`) y "Hinchada" (`pricePerception`: Muy barata / Justa / Cara / Abusiva), y 3 escenarios de ocupación (`getOccupancyScenarios`: Mala campaña / Mitad de tabla / Pelea arriba, aprobación 30 / 55 / 80; desde el Bloque 4 cada uno suma su racha típica y su recta final y da el promedio de la temporada) con "100 % · Llena" cuando la demanda supera la capacidad todo el año.
- **Presupuesto de la ventana (`WINDOW_BUDGET`):** se elige al abrir cada ventana (Sem 1 y Sem 24), como pendiente o desde Mercado → Pedidos del DT.
  - Escalones: Austeridad (techo £0, 0–1 pedidos), Bajo (5 % del ingreso anual, 1–2), Medio (12 %, 2–3, estándar), Alto (22 %, 3–4). Tope duro: 4 pedidos. N6–N5: techo £0 (sin traspasos pagos); la UI muestra pedidos y masa salarial en vez de £0.
  - Margen de masa salarial al elegir: tope = `min(masa de referencia, tope vigente) + margen × masa de referencia`, con margen 0 / 10 / 30 / 45 %. No se compone ventana tras ventana, Austeridad nunca sube el tope y nunca baja un tope mayor.
  - Un escalón se deshabilita si la caja no lo cubre, si hay sanción FFP (gasto neto £0) o, el Alto, si la confianza del DT es menor a 40.
  - Es un techo real: aprobar o contraofertar un pedido que lo supera se rechaza. Nunca rompe caja, FFP ni margen salarial.
  - Al elegir, el DT arma los pedidos en el momento (reparto justo del techo entre pedidos). Austeridad solo pide (cesión o libre sin costo) si hay puestos flojos o menos de 16 jugadores.
  - Si el humano avanza sin elegir, o en simulaciones `auto` y partidas viejas, se aplica el escalón estándar (Medio o el mayor disponible por debajo) sin subir el tope de sueldos, con una noticia.
  - `setBudgets` ya no edita el techo de traspasos cuando hay presupuesto de ventana: Mercado → Sueldos y récords edita solo el tope de sueldos.
- **Orden de la Sem 1:** sponsor y naming, después "Fijar precios y vender abonos", y recién ahí el presupuesto de la ventana (`getUrgentDecisions` y el flujo de Pendientes respetan ese orden). Antes de vender los abonos `setWindowBudget` responde "Primero fijá los precios y vendé los abonos…" y los escalones figuran como "Primero fijá los precios", así la caja ya incluye lo cobrado.
- **Precio y hinchada (`PRICE_FAN_EFFECT`):** la convergencia anual de la hinchada se multiplica según la percepción del precio de la temporada. Crecimiento: Muy barata ×1,2 / Justa ×1 / Cara ×0,6 / Abusiva ×0,25. Caída: ×0,8 / ×1 / ×1,3 / ×1,6. Justa no cambia nada; la IA usa precio justo.
- **Bots:** venden los abonos antes de elegir escalón y solo eligen uno cuyo techo más una temporada del margen de sueldos que habilita entra en el dinero que quieren arriesgar.

## Reglas del Bloque 1 (mercado de DTs, pedido del DT y pulido, rama `claude/mercado-dt-y-pulido`)

- **Mercado de DTs (`managerMarket.ts`, `MANAGER_MARKET`):** 3–4 candidatos reales (perfiles consagrado / en ascenso / joven / veterano; libres o con contrato en un club IA de división ±1; el ex-ídolo ocupa un lugar si hay). Sub-semilla por partida + temporada + bloque de 2 semanas: mirar no mueve `g.rng` y la lista solo cambia al pasar de bloque. Se abre por despido, renuncia, boicot, robo, fin de contrato o búsqueda manual (despedir + contratar, con consecuencias exactas antes de confirmar).
- **Interino:** nivel −6 a −8 del estándar de la división, sueldo estándar, sin bonus de desarrollo (coaching de evolución topeado en 50), no se lo despide ni se lo manda a curso. 2 semanas sin castigo; desde la 3.ª, −1,5 de aprobación y −1 de moral por semana, acumulativo. Tope duro en la 5.ª semana: decisión obligatoria y bloqueante (`managerSearchBlocker`): `advanceWeek` no juega la semana (devuelve `blocked`), `skipToMatchday1` se frena con `manager` y la UI saca el botón Avanzar hasta que el presidente contrata del mercado o confirma al interino (2 años, nivel real). Nunca contrata en silencio; solo bots y `auto` resuelven solos (mejor asequible).
- **Compensación por DT con contrato (robo y contratación):** `min(0,5 × sueldo semanal real × min(semanas restantes, 52), 3 % del ingreso anual de la división)`. Topes N6 → N1: £3.600 / £15.000 / £75.000 / £300.000 / £1.050.000 / £3.600.000. Siempre por debajo del costo de despido (4 %).
- **Pedido del DT (`pedidoDt.ts`):** cabecera "El DT pide traer a préstamo a / fichar libre a / comprar a"; "Agente libre + prima" solo con prima > 0; en cesiones "Cargo £0" + sueldo semanal real.
- **Sugerencia de salida (`EXIT_SUGGESTION`):** máximo 1 por ventana, solo con motivo real (plantel ≥ 24 contando pedidos → suplente más flojo; juvenil ≤ 21 con +5 de potencial y sin minutos → cesión; suplente con sueldo ≥ 1,3 × `W_ref` → transferibles). Opciones: "Poner en transferibles" (`setTransferListed`) o "Buscar cesión" (`setLoanListed`, solo marca), y "Mantener en el plantel" (−2 de confianza solo con 25/25). Nunca vende ni cede; vence al cerrar la ventana; no es un pedido ni usa presupuesto.
- **Pulido:** coma decimal única (`fmtDecimal`); montos exactos en contratos, pedidos, toasts y Noticias; abreviatura de división (`VISUAL_POLISH.tierShortName`) y `FitText` en Club y Portada; pastilla del selector segmentado con `ResizeObserver`; sin inicial + apellido repetido en un plantel; el club del usuario arranca con 2–3 arqueros (la IA conserva su generación para no mover el balance).

## Reglas del Bloque 2 (lesiones y estadio)

- **Lesiones (`INJURIES`):** simétricas para todos los clubes. Por jugador del XI y partido: `base × edad × (1 + 0,2 × fatiga) × riesgo del césped del local × entrenamiento (C del DT)`. Edad: ≤23 ×0,85, 31–33 ×1,4, 34+ ×1,75. En cancha neutral el césped no cuenta. Duración ponderada: ~75 % leves (1–3 sem), ~20 % medias (4–6), ~5 % graves (8–16). Meta: 4–7 por plantel en 38 fechas (medido 5,3).
  - **Azar propio:** cada tirada usa `createRng(hashSeed(seed, 'lesion', temporada, semana, club, jugador, partidos))`. Nunca consume `g.rng`: agregar o cambiar lesiones no mueve partidos, mercado ni creación de carrera.
  - El lesionado no entra al XI ni al banco. DT, IA y selectores planifican con `plannedXI` (bajas de hasta 7 semanas cuentan como disponibles); los partidos usan `bestXI`. El receso cura 8 semanas.
  - **Arquero de emergencia:** si no hay ningún ARQ sano, `bestXI` usa un juvenil sintético (id −1, OVR mínimo de la división − 6, sueldo 0) que no entra al plantel. Un partido o una simulación nunca se traban.
- **Césped (`PITCH`):** arranca en 60 %, cada partido de local no neutral lo gasta 3 puntos. Cuidado semanal:
  - Reducido: −1,875 % de infraestructura y staff (N4 −£300/sem), recupera 0,4 puntos/sem.
  - Estándar: costo £0 (economía previa), recupera 1,4 puntos/sem **solo hasta un techo de 70 %** (si el campo está más alto, no lo recorta). La IA siempre lo usa: en 19 temporadas queda entre ~42 % y 70 % en N6–N1, sin resiembras obligatorias.
  - Intensivo: +3,125 % (N4 +£500/sem), recupera 2,2 puntos/sem hasta 100 %.
  - Resiembra voluntaria: 1,2 % del ingreso anual (N6 £1.440, N4 £30.000), +35 puntos, tope 90 %.
  - En el piso (10 %) la liga obliga a resembrar a 1,5× (N6 £2.160, N4 £45.000), chequeado tras los partidos y antes de recuperar. Aviso único en Noticias al bajar del 20 %.
  - Localía: completa desde 35 %; debajo baja lineal hasta la mitad en el 10 %.
  - Reducido nunca sale gratis: reponer con resiembras lo que deja de recuperar cuesta más que lo que ahorra (N4: £15.600 de ahorro vs £44.571). Mejor césped = menos lesiones de local.
- **Gastronomía y tienda (`VENUES`):** nivel 0 = economía previa. Inversión única + gasto fijo semanal (OpEx) fijado al construir y sumado a infraestructura. La IA no construye. Cerrar no reintegra la inversión.
  - Gastronomía: +12 % del consumo por nivel. En N6 da pérdida neta; recupero ≈ 2,4 temporadas en N4.
  - Tienda: +40 % de camisetas por nivel (sigue a hinchada, división, figuras y, desde el Bloque 4, al momento deportivo). Recupero 3–3,4 temporadas de N4 para arriba; en N6–N5 no se paga.
- **UI:** Estadio y obras en grilla 2×2 sin scroll (Estadio → Tribunas/Césped; Comercial → Comodidad y palcos/Gastronomía/Tienda), con costo, OpEx, neto y recupero exactos antes de confirmar. Lesionados con semanas en Plantel (lista, ficha y Alertas) y en Noticias; alerta "Sin arquero sano".
- **Partidas viejas:** `migrateGame` valida y recorta césped, cuidado y niveles; los campos faltantes quedan en el valor base.

## Reglas del Bloque 3 (dilemas contextuales, rama `claude/dilemas-contextuales`)

- **Un solo sistema:** todo vive en `dilemmas.ts` (50 plantillas: 36 previas + 13 del Bloque 3 + `camisetas-agotadas` del Bloque 4). Cada una tiene `category` (`VESTUARIO`, `PRENSA`, `DIRECCIÓN TÉCNICA`, `INSTITUCIONAL`; `dilemmaCategoryOf`) y `mood` (`exito`, `crisis`, `neutral`). Textos con nombres reales del DT y del jugador, posición en la tabla (`{position}`, ordinal), rival y racha.
- **Ánimo del club (`dilemmaMood`, umbrales en `SOUL.dilemmas.mood`):** éxito = top 3 o 3 victorias seguidas; crisis = últimos 3 o 3 partidos sin ganar. La tabla manda sobre la racha: top 3 con 3 sin ganar y últimos 3 con 3 victorias quedan en neutral (nunca se invierten); en mitad de tabla decide la racha. Los pools de éxito y crisis se excluyen; los neutrales siempre aplican. Peso extra para las del ánimo actual (`moodWeight`) y menos para las institucionales (`institutionalWeight`).
- **Ritmo (`SOUL.dilemmas`):** objetivo 6–9 por temporada (temporada 1: 6–8, desde la Sem 6 y solo suaves, con la misma densidad semanal), tope duro 10, al menos 3 semanas entre dos. Silencio en la Sem 1, en el cierre de cada ventana (Sem 4 y 27) y en los play-offs (Sem 43–44); el cierre de temporada no corre semanas. Ninguna plantilla se repite dentro de la temporada; las vistas la temporada anterior pesan la mitad (`lastSeasonWeight`).
- **Azar aislado:** selección, protagonista y efectos salen de `soulRng` (semilla + temporada + semana + etiqueta); `g.rng` nunca se mueve (test de igualdad byte a byte).
- **Opciones:** 2 o 3 (`'A' | 'B' | 'C'`), todas con un costo real en confianza del DT, moral, aprobación o caja; la equilibrada es suave en caja pero nunca gratis (auditado en los 18 dilemas de 3 opciones). Efectos nuevos: `pitch` (césped, con el tope de la resiembra) y protagonista `substitute`. Disparadores del Bloque 1–2: queja del DT por el césped (< 50 %) o por 3+ lesionados.
- **Partidas viejas:** `migrateDilemmas` limpia el registro, rehace `dilemmaSeen`, descarta pendientes de plantillas borradas y repone la opción por defecto si no existe; una opción desconocida se resuelve con la equilibrada.
- **UI:** la tarjeta muestra el rótulo de contexto a la izquierda del encabezado y el vencimiento ("vence esta semana", "vence en N semanas") a la derecha; el título no se repite en ningún pill y el dinero va una vez por opción con signo. Con 3 opciones usa un modo denso. Medido sin scroll vertical ni horizontal y con controles ≥ 44 px a 360×800 y 320×700 en los 49 dilemas reales.

## Reglas del Bloque 4 (asistencia viva y furor, rama `claude/asistencia-y-furor`)

- **Una sola fórmula para todos (IA y usuario):** demanda de liga = `hinchada × E(p) × curvaAprobación × furor` + fidelidad de los abonados. El furor se calcula con la tabla y la racha **antes** de jugar la fecha y solo mueve la entrada suelta: los abonos de la Sem 1 no lo ven (curva de abonos y trade-off 0 / 10 / 20 / 25 % intactos, `abonos.test.ts` sin cambios).
- **Curva de aprobación (`ATTENDANCE_LIVE.approvalCurve`, `approvalAttendance`):** interpolación lineal 30 → 0,8; 45 → 1,0; 65 → 1,0; 80 → 1,1, fija fuera del rango. Coincide con las bandas viejas en 30 / 55 / 80 y no salta en 40 ni en 75. El Boicot conserva su techo del 40 % de la hinchada; las demás consecuencias de las bandas (abonos, sponsors, sueldos, ofertas, localía, camisetas, despidos y boicot) no cambian.
- **Racha (`winStreak` / `winlessRun` en `util.ts`, memoria de 5 partidos):** 2 / 3 / 4+ victorias seguidas → +8 / +12 / +15 %; 3 / 4 / 5 sin ganar → −6 / −8 / −10 %.
- **Recta final (`ATTENDANCE_LIVE.stretch`, `furor.ts`):** últimas 12 fechas. Zona de pelea: Top 4 en N1 (Copa Continental) y los 6 primeros en N2–N6 (ascenso directo y play-off). Pelea quien está en la zona o a `max(2, 0,25 × fechas que quedan)` puntos o menos del último de la zona (3 con 12 por jugar): +18 %. Mitad de tabla sin nada en juego y zona de descenso (últimos 3): −12 %. Furor total = racha × recta final (rango real 0,79–1,36; topes 0,75–1,40).
- **Clásico:** `max(1, furor)` (nunca castiga). **Copa:** sin furor, con la curva. Asistencia siempre ≤ capacidad.
- **Entradas agotadas (contrato de UI):** cada partido de local con taquilla (liga, clásico, copa y semis de play-off) guarda `MatchResult.capacity` (capacidad física) y `MatchResult.demand` (demanda sin tope, redondeada, nunca menor que los abonados presentes), opcionales. `soldOutInfo(r)` → `{ soldOut: asistencia ≥ 98 % (`SOLD_OUT.share`) de la capacidad o demanda > capacidad, turnedAway: max(0, round(demanda − capacidad)) }`; partidas viejas sin los campos → no agotado. `isSoldOut(r)` es el atajo.
- **Escenarios de Taquilla:** Mala campaña (aprobación 30, 3 sin ganar, zona de descenso), Mitad de tabla (55, sin racha, mitad), Pelea arriba (80, 2 victorias, pelea); ocupación = 26/38 con la racha + 12/38 con racha × recta final. Misma API.
- **Tienda reactiva (`SHOP_MOMENT`, solo con Tienda):** el momento deportivo multiplica el extra de la tienda (no las camisetas base): Top 4 o 3+ victorias seguidas +15 % cada uno (tope +25 %); zona de descenso o 3+ sin ganar −10 %. La tabla cuenta desde la fecha 5. Gastronomía sin bono nuevo: gana sola con más público.
- **Dilema `camisetas-agotadas` (éxito, INSTITUCIONAL, protagonista = figura):** en liga con el club en el Top 4 o con 3+ victorias seguidas. A "Encargar una tanda extra" (−0,4 % del ingreso, +20 % de camisetas hasta el cierre en `Club.merchBoost`, aprobación +1), B "Edición limitada más cara" (+0,5 %, aprobación −4), C "Esperar la reposición normal" (equilibrada: −0,1 %, aprobación −1). `merchBoost` es opcional, se borra al empezar la temporada siguiente y `migrateGame` lo valida (tope 0,5).
- **Medido (bot competente, semillas 1–150, hasta 3 temporadas en la división de arranque):** ocupación Top 4 61 → 66 % (pico medio 88–93 %, máximo 100 %, 1–2,5 % de los partidos agotados) y mitad de tabla 59–60 → 58,5–59,3 % en N6 / N4 / N2; asistencia media de la liga +0,01 / +0,26 / +0,04 %. Dentro de los rangos pedidos el Top 4 no llega a 70 %: solo 25–29 % de sus partidos de local llegan con 2+ victorias seguidas y la recta final es el 31 % de los partidos (la aprobación en los partidos ronda 54 y la curva casi no separa). Tienda: N6 sigue en pérdida; N4 recupera en 3,4 temporadas (2,8 peleando arriba, 4,0 abajo).

## Reglas del Bloque 5 · Fase 1 (botón fijo y pantallas de a una)

- **ActionDock (`src/ui/shell/ActionDock.tsx`):** un único botón principal de 56 px, ancho completo (12 px de margen lateral, 6 px arriba y abajo), encima de las 5 pestañas, en el mismo rectángulo en Club, las demás pestañas, la secuencia, el partido en vivo (el overlay deja a la vista el lugar de las pestañas), el cierre y el Game Over (`DockFooter` reserva ese espacio). Solo cambia el texto: Continuar / Resolver pendientes (N) / Jugar Fecha X vs. Rival / Avanzar semana / Saltar a Fecha 1 / Iniciar cierre / Elegí una opción / Confirmar · {opción} / Ver medidas de rescate. Sin `key` por estado ni animación de entrada: no se mueve ni parpadea. Reemplaza a `ContinueBar` (no hay botón secundario "Avanzar").
- **"Avanzar igual":** enlace ghost de 44 px arriba a la derecha de la secuencia (lejos del pulgar) que juega la semana y deja que lo que vence se resuelva solo; no aparece si falta la elección obligatoria del DT ni en las tarjetas de titulares.
- **Cola (`SequenceView`):** pendientes (`flowItems`, en vivo) y después los titulares de la semana. Tras jugar o avanzar, los titulares nuevos y las decisiones nuevas entran en la misma cola; el partido en vivo va antes. Una semana sin novedades cuesta un solo toque (sin cola, un aviso breve). Con partido en vivo el titular suelto del resultado no suma pantalla (la del partido ya es el resultado): solo entra si hay otras pantallas. La cola no corre en el cierre ni en el Game Over.
- **Titulares (`weekHeadlines(prev, next, report)`, `src/ui/sequence/headlines.ts`, función pura de UI):** máximo 4 por semana con prioridad: alerta de caja (solo cuando aparece o empeora según `getSolvencyForecast` de antes y después, nunca repetida), resultado (marcador con escudos; con asistencia y, si el resultado trae `gate`, la taquilla del partido de local), hito (ascenso, descenso, título o eliminación de copa, eliminación continental, hazaña, fin de temporada), lesión de un titular y fichaje o venta cerrados. Lo demás va en una sola tarjeta "Otras novedades (N)". `HeadlineCard`: rótulo, figura grande en `font-display` (escudos y marcador, cifra roja, monto), título y una línea de contexto.
- **Elegir y confirmar:** las decisiones con opciones usan filas seleccionables (`SelectRow`, anillo lima); sin fila elegida el botón está deshabilitado y `PendingStep.confirm` además lo ignora, así que ningún toque en ráfaga confirma nada. Presupuesto de la ventana, precios y abonos (dos filas: fijar o ajustar), renovaciones y elección de DT usan el mismo mecanismo. Las tarjetas informativas avanzan con "Continuar". La variante con dinero (`+£…` a la derecha del botón) solo se usa cuando las filas no muestran el monto.
- **Quiebra:** con aviso amarillo o rojo (`getSolvencyForecast`) aparece la tarjeta de riesgo en Club, el tinte ámbar/rojo de la caja en el Header, la línea `summary` en Finanzas → Solvencia y la alerta en Alertas. La pantalla "Medidas de rescate" (`RescueScreen`) se abre desde cualquiera de ellos y desde la pantalla de alerta de la cola ("Ver medidas de rescate"): muestra el ánimo del club (Buena racha / Normal / Mala racha) y cada `RescueOption` con su plata exacta y signo, sus cláusulas (visibles al marcarla, antes de confirmar) y el motivo si no está disponible; se elige una (en la venta de urgencia, además el jugador) y el botón fijo confirma con `applyRescue` vía `act`. El ítem `solvency` de `getUrgentDecisions` no cuenta como pendiente (no es una decisión): entra a la cola como la pantalla de alerta de caja cuando aparece o empeora.
- **Verificación visual:** a 360×800 y 320×700 el rectángulo del botón principal es idéntico en Club, las pestañas, pendientes, decisión sin elegir, decisión elegida, titular, partido en vivo, cierre y Game Over; sin scroll fuera de las vistas permitidas y con controles de 44 px o más.
