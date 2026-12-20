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
- **Nada queda solo en el chat:** cada acuerdo, decisión o forma de trabajar que se hable se anota en el momento donde corresponde (regla general → este archivo; regla de un tema → su skill; estado y pendientes → `RETOMAR.md`) y se sube a la rama. Al compactar la conversación se pierde lo que no esté escrito.
- **Pregunta ≠ pedido:** si el usuario pregunta (p. ej. "¿qué cambiarías?"), solo se responde; se aplica únicamente lo que pide aplicar.
- **Criterio de costo (del usuario):** la misma calidad, al menor costo de tokens y lo más rápido posible. Claude decide cómo lograrlo. Sin herramientas extra que haya que instalar en cada sesión (p. ej. Serena): el repo es chico y alcanza con `mapa-del-codigo` y búsqueda.
- **Candado:** nunca merge ni push a `main` (publica en GitHub Pages) sin el OK explícito del usuario. Se trabaja en ramas `claude/<tema>`.
- Sin Gemini (decisión del usuario, 2026-12-17): el diseño y las decisiones son solo entre Claude y el usuario.
- Privacidad: ningún dato personal del usuario a servicios externos; el token y el ID del Gist viven solo en el dispositivo.

## Retomar en otra sesión

- **Primero leer `RETOMAR.md`**: estado actual, rama de trabajo, fase en curso y próximos pasos. Al cerrar cada tarea, actualizarlo (corto) y subirlo.
- El resto del historial está en `RESUMEN.md` (leer solo si hace falta contexto viejo).

## Reglas por tema (skills en `.claude/skills/`, se cargan solas cuando el tema aparece)

Leer solo la que toca la tarea; si no se cargó sola, leer el archivo directo.

- `reglas-economia`: demanda, abonos, aprobación, taquilla, presupuesto de ventana, asistencia y furor, quiebra y rescates.
- `reglas-motor`: partidos, DT, contratos, moral, cierre, FFP, Continental, IA, lesiones, césped, gastronomía y tienda.
- `reglas-mercado`: cesiones salientes, mercado de DTs, pedido del DT, sugerencia de salida.
- `reglas-alma`: dilemas, clásicos, ídolos, premios, robo de DT.
- `reglas-ui`: estilo, tokens, pantallas sin scroll, shell, flujo de decisiones, portada, plantel.
- `mapa-del-codigo`: dónde está cada cosa y atajos (`npm run test:q`, `jiti`, Playwright).
- Regla nueva de un bloque: va a la skill de su tema, no a este archivo (este archivo se mantiene bajo 200 líneas).

## Al compactar la conversación

Conservar: rama y worktree actuales, fase en curso y qué falta, decisiones del usuario de esta sesión (textuales si son cortas), comandos de verificación y su último resultado, IDs de agentes y procesos de fondo vivos. Descartar: salidas largas de tests y diffs ya revisados.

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

- Todo agente que se lance para escribir o revisar código usa **Sonnet 5.5** (en la herramienta Agent: `model: "sonnet"`): esfuerzo **high** para lógica del motor y economía, **medium** para tareas claras (pantallas con diseño cerrado, textos, cambios mecánicos), salvo que el usuario pida otro modelo o nivel.
- **Ahorro de tokens sin perder calidad:** el coordinador da pedidos precisos (archivos, líneas y criterios de aceptación) para que el agente no explore; el agente lee solo las secciones de reglas que necesita, corre la suite completa una sola vez al final, saca capturas solo de las pantallas clave y responde con un informe de ≤ 300 palabras. Lo chico lo hace el coordinador directo, sin agente.
- **Control del coordinador:** mira el avance de cada agente por sus guardados de cada minuto (`git diff --stat`), corrige el rumbo temprano con mensajes y revisa él mismo el diff final antes de unir.
- **Optimización acordada con el usuario (2026-12-20):**
  - Durante el trabajo el agente corre SOLO sus tests (`npx vitest run src/tests/<archivo>`); la suite completa (`npm run test:q`) una sola vez al final, y capturas solo de las pantallas que tocó.
  - Máximo **2 agentes a la vez sobre el motor** (menos choques al unir y menos riesgo de agotar el límite de uso); un tercero solo si es de interfaz o de otra zona.
  - Esfuerzo **medio** también para pantallas con diseño cerrado y cambios acotados; **alto** para motor, economía y balance.
  - Cuando la conversación del coordinador se vuelve muy larga, seguir en un chat nuevo con `RETOMAR.md` (es lo que más ahorra).
- Guía de modelos:
  - **Sonnet high:** diseño, pantallas, textos y ajustes visuales. **Sonnet medium:** tareas mecánicas (renombrar, cambios en masa).
  - **Haiku:** solo búsquedas en el código, resúmenes y cambios muy acotados. Nunca para diseño, motor ni uniones de ramas.
  - **Opus high:** coordinar, unir ramas, resolver conflictos y la **revisión final antes de pasar a `main`** del trabajo hecho por Sonnet.
  - **Opus xhigh:** solo en casos especiales (cambios delicados del motor: economía, balance, fórmulas).
  - **max: nunca.**
- **Guardado automático (`scripts/autosave.sh <worktree> <rama>`):** cada agente trabaja en su propio worktree con un proceso de fondo que, cada minuto, guarda (`git add -A && git commit` si hay cambios) y sube su rama a GitHub, sin depender del modelo (así un corte por límite de uso pierde como mucho 1 minuto). Antes de pasar a `main` se pueden juntar esos commits.

## Verificación obligatoria antes de cerrar cualquier tarea

```
npx tsc --noEmit
npm test
npm run build
```

Las tres en verde. Nunca debilitar un test para que pase: se corrige la fórmula en `src/engine/`. Para ahorrar salida, `npm run test:q` (solo puntos y fallas) reemplaza a `npm test`.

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
