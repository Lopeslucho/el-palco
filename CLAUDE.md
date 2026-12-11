# Chairman XI — reglas del proyecto

Simulador móvil de presidencia de un club del fútbol inglés **ficticio**. Moneda en libras (£), interfaz en español.
Todos los clubes, jugadores, sponsors y personas son inventados: no usar nombres, escudos ni marcas reales.

## Arquitectura (innegociable)

- Stack: Vite + React + TypeScript (`strict: true`) + Tailwind CSS + Vitest. Despliegue automático en GitHub Pages (`.github/workflows/deploy.yml`).
- `src/engine/`: TypeScript 100 % puro.
  - Cero imports de React, DOM, `window` o `localStorage`, y cero APIs de Claude Artifacts.
  - El motor solo muta el objeto `Game` que recibe; la UI clona el estado antes de avanzar.
- Azar: solo con el RNG determinístico con semilla `Mulberry32` de `src/engine/rng.ts`.
  - El estado del RNG vive dentro de `Game`, así una partida guardada se reproduce igual.
  - Prohibido `Math.random` en el motor.
- Anclas económicas y constantes de balance: solo en `src/engine/tiers.config.ts`. Nada de números mágicos de economía en otros archivos.
- `src/tests/`: suite headless con los 10 invariantes de balance.
- `src/ui/`: React, con persistencia en `src/ui/storage.ts`: `localStorage` más exportar/importar JSON.
- Sin estado global, sin HTML dentro de strings. Los textos del motor son texto plano.

## Prohibiciones de diseño (NO implementar)

- **Sin compra directa de jugadores por el presidente.** Es 100 % principal-agente: todo fichaje entrante sale de una propuesta del DT, guiada por la Directiva de Mercado. El presidente solo puede aprobar, contraofertar (máx. 2 rondas) o vetar.
- **Sin fortuna personal del presidente.** Ni sueldo propio ni inyecciones de capital privado.
- **Sin APIs de Claude Artifacts** ni código acoplado al DOM dentro del motor.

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
| N3 | League Two | 65–74 |
| N4 | League Three | 55–64 |
| N5 | Semi-Pro League | 45–54 |
| N6 | Regional Amateur | 35–44 |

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
  - Superar el tope activa una Alerta de Administración de 4 semanas. Si al cumplirse la semana 4 sigue por debajo, es Game Over.
  - El receso nunca dispara un Game Over directo: traslada la alerta a la semana 1.

## Demanda y abonos (anti-exploit)

- `p = P_ticket / P_ref` en `[0.70, 1.50]`. Descuento de abono `d` en `[0, 0.25]`.
- `E(p) = 1 + 0.35·(1 − p)` si `p ≤ 1`; si no, `p^−2.2`.
- Los abonos usan el precio efectivo `p_st = p·(1 − d)`, nunca `d` aislado.
  - Se cobran 100 % en efectivo en la semana 1.
  - En cada partido de local la entrada suelta se cobra SOLO sobre `Asistencia − AbonadosPresentes`. El consumo y los palcos sí se cobran sobre la asistencia total.
- Techo de hinchada visible: `BaseDiv × (0.70 + 0.60·Rep) × (0.85 + 0.30·Comodidad)`, con convergencia anual del 25 %.

## Aprobación del dueño único (0–100, memoria del 80 % entre temporadas)

- **75–100 (Euforia):** asistencia +10 %, sponsors +10 %, localía +2.5.
- **40–74 (Estable):** base 1.0x, localía +1.8.
- **20–39 (Crisis):**
  - Asistencia −20 %, abonos −25 %, sponsors −25 %.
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
  - **Curso de capacitación:** máximo 1 por temporada. Cuesta ~2 % del ingreso anual de la división y suma +1 a +2 en C/M/S, hasta el potencial.
  - **Cambio de estilo:** confianza −10 y −1.0 de OVR táctico durante 6 partidos de adaptación.
- **Pedidos de fichaje del DT:**
  - Hay 1 a 3 por ventana: semanas 1–4 y 24–27.
  - Los guía la Directiva: `Formar y Vender`, `Equilibrado` o `Ganar Ya`. `Ganar Ya` se bloquea si la confianza es menor a 40.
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

## UX móvil (Broadcast Deportivo)

- Contenedor vertical `max-w-[480px]`, fondo carbón `#121212`, tarjetas `#1C1C1E` y bordes `#2C2C2E`.
- Tipografía Barlow / Barlow Condensed (Google Fonts con fallback del sistema), con `tabular-nums`.
- Tinte oscuro del color del club en los encabezados (15–20 % de opacidad).
- Escudos SVG geométricos puros.
- Navegación con 5 pestañas inferiores.
- Cero tablas de más de 5 columnas.
- Botones de 44 px o más.
- Consecuencias visibles antes de confirmar.
- Persistencia con `localStorage` más exportar/importar JSON.

## Decisiones de diseño tomadas al calibrar (Fase 1, a revisar)

- **Paracaídas de deuda:** la temporada siguiente a un descenso, el tope de deuda es el de la división anterior.
- **Rescisión:** el presidente puede rescindir pagando el 50 % de lo que resta de contrato (mínimo un año).
- **IA conservadora:** gasta en sueldos el 60 % de su dinero libre (`AI.wageShare`), sin tocar reservas; el excedente sobre el 50 % del ingreso se retira como dividendo. Piso salarial del 30 % de la masa de referencia.
- **IA justa con sus titulares:** si un titular de la IA cobra menos del 70 % de `W_ref`, la IA le sube el sueldo a `W_ref` (la misma regla que castiga al usuario).
- **Plantel estándar:** 11 titulares a `W_ref(T)` y 9 suplentes al OVR cuyo sueldo completa exactamente la masa de referencia.
- **Tope de 25:** el DT no pide refuerzos si el plantel (más los pedidos pendientes) llega a 25; cada pedido reserva su parte del presupuesto de la ventana.
- **Scouting:** el DT busca hasta `max(XI + 6, medio de la división + 3) + S/25` OVR; un recién ascendido apunta al nivel de su nueva liga.
- **Cesiones:** máximo 2 a la vez (contando los pedidos pendientes).
- **Ofertas por descendidos:** cada jugador por encima del OVR máximo de la división aumenta la chance de recibir ofertas.
- **Estadios sobredimensionados:** el costo de infraestructura se topea en 1,5 veces la capacidad estándar de la división.
- **Convergencia de hinchada:** 25 % anual hacia el techo, hacia arriba y hacia abajo (`fanConvergenceDown` queda configurable).
