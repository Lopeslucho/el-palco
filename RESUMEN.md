# Chairman XI — Resumen del trabajo hecho (para seguir el diseño)

## 1. Origen

- Empezó como **El Palco**, un prototipo de juego tipo *chairman* (presidente de club) en un solo `index.html`, inspirado en el género de Football Chairman. Se publicó como artifact y se subió a GitHub: `Lopeslucho/el-palco`, commit `15a58d0`.
- Se hizo un diagnóstico técnico de ese prototipo: estado global `S`, HTML dentro de strings y acople a la base de datos de Claude Artifacts.
- Después llegó la spec de **Chairman XI, Fase 1**: reescribir todo con una arquitectura seria.

## 2. Qué es Chairman XI

Simulador **móvil** de presidencia de un club del fútbol inglés **ficticio**. Moneda en libras (£) e interfaz en español. El jugador es el presidente: no ficha directamente. El DT propone y el presidente aprueba, contraoferta (máximo 2 rondas) o veta.

### Pirámide (6 divisiones × 20 clubes, 120 clubes inventados)

| Div | Nombre | OVR | Ingreso anual | Masa salarial / semana |
|-----|--------|-----|---------------|------------------------|
| N1 | Premier League | 85–95 | £120M | £1,6M |
| N2 | Championship | 75–84 | £35M | £450k |
| N3 | League Two | 65–74 | £10M | £125k |
| N4 | League Three | 55–64 | £2,5M | £31k |
| N5 | Semi-Pro League | 45–54 | £500k | £6,2k |
| N6 | Regional Amateur | 35–44 | £120k | £1,5k |

- **Calendario de 52 semanas:**
  - Pretemporada: semanas 1–4.
  - Liga: semanas 5–42 (38 fechas).
  - Play-offs del 3° al 6°: semanas 43–44.
  - Receso: semanas 45–52, cobrado en bloque.
- **Copa Nacional:** semanas 10, 16, 22, 28, 34 y 40. Los empates se definen por penales.
- **Movimientos:** ascienden 3 (1°, 2° y el ganador del play-off) y descienden 3. Si el usuario desciende de N6, es Game Over.
- **Reglas por tramo:**
  - N6–N5: sin traspasos pagos. Solo libres, cantera y cesiones.
  - N4–N3: traspasos pagos, cláusulas, naming del estadio y préstamos bancarios.
  - N2–N1: FFP y copa continental.

### Sistemas principales

- **Deuda:**
  - Tope de deuda del −35 % del ingreso anual, con 0,22 % de interés semanal.
  - Superar el tope abre una alerta de administración de 4 semanas; si sigue por debajo, es Game Over.
- **Demanda y abonos:**
  - El precio relativo `p` va de 0,7 a 1,5, con elasticidad E(p).
  - El abono se paga en la semana 1 con el precio efectivo p·(1−d).
  - En cada partido, la entrada suelta se cobra solo a los no abonados.
- **Techo de hinchada:** según la división, la reputación y la comodidad, con convergencia anual del 25 %.
- **Aprobación del dueño (0–100):**
  - Bandas: Euforia, Estable, Crisis y Boicot. Cada banda modifica asistencia, sponsors, sueldos exigidos y localía.
  - Tiene memoria del 80 % entre temporadas.
- **Motor de partidos Poisson:**
  - R_eff = OVR del XI + moral + forma + táctica + localía + físico.
  - Cada partido muestra un desglose en 3 barras.
- **DT:**
  - Atributos: C/M/S, potencial, estilo y confianza.
  - Curso de capacitación: ~2 % del ingreso anual, suma +1 a +2.
  - Cambio de estilo: −10 de confianza y −1,0 táctico durante 6 partidos.
- **Pedidos del DT:** 1 a 3 por ventana (semanas 1–4 y 24–27), guiados por la directiva: Formar y Vender, Equilibrado o Ganar Ya.
- **Contratos:**
  - Salario de referencia W_ref.
  - Cláusulas y rebaja por descenso.
  - Personalidades: Leal, Profesional y Ambicioso.
- **Moral:**
  - Un titular que cobra menos del 70 % de W_ref queda con la moral topeada en 45 y no renueva.
  - Si 3 o más titulares tienen moral menor a 40, hay un contagio de −8 al resto.

## 3. Lo que se construyó (Fase 1)

- **Stack:** Vite + React 19 + TypeScript estricto + Tailwind 4 + Vitest.
- **Motor puro** en `src/engine/` (sin React ni DOM):
  - Azar con RNG Mulberry32 con semilla, guardado dentro de la partida.
  - Todas las constantes de balance en `tiers.config.ts`.
- **Tests** en `src/tests/`: los 10 invariantes más las reglas de cierre, con bots que juegan solos usando solo acciones del presidente.
- **UI móvil** en `src/ui/`:
  - 5 pestañas, consecuencias visibles antes de decidir.
  - Autoguardado y exportar/importar JSON.
- **Publicado:** https://lopeslucho.github.io/el-palco/ (se actualiza solo con cada cambio en `main`).

## 4. Reglas definitivas del cierre de Fase 1

- **Rescisión:** 60 % del sueldo por las semanas que restan (mínimo simbólico de 4 semanas, nunca más del 100 %). Siempre cuesta menos que esperar al vencimiento.
- **Sin subsidios al descendido:**
  - El estadio sobredimensionado paga su mantenimiento real (sin tope).
  - Paracaídas de deuda de una sola temporada: −50 % del ingreso de la nueva división (después vuelve a −35 %).
  - La IA descendida vende a sus jugadores sobredimensionados para ajustar la masa salarial.
- **Cesiones:**
  - Entrantes: máximo 2.
  - Salientes: hasta 6 juveniles (≤22 años), fuera del tope de 25. El club sigue pagando el 50 % del sueldo y vuelven al cierre de la temporada.
- **Hinchada:** converge 25 % por año; 45 % de golpe al ascender y 50 % al descender.
- **Perfiles de dueños IA (por división):** 20 % Agresivos (85 % del dinero libre a sueldos), 60 % Equilibrados (60 %), 20 % Austeros (45 %). Dividendos por encima del 50 % del ingreso.
- **Pedidos del DT:** siguen siendo 1–3 por ventana, pero ahora uno por cada puesto flojo distinto del XI. Buscan primero dentro de la banda de OVR de la división y comparan mercado vs. agentes libres.

## 5. Resultado de los invariantes (cierre de Fase 1)

| # | Invariante | Resultado |
|---|------------|-----------|
| 1 | Precio alto + descuento alto rinde menos | ✅ 9 de 9 |
| 2 | Abono sin doble cobro; comerciales ±2 % | ✅ (máx. 1,89 %) |
| 3 | Plantel estándar = 95–105 % de la masa | ✅ (98,0–104,1 %) |
| 4 | ≥85 % de la IA solvente a 10 años | ✅ 91,6–94,1 % (banda objetivo 88–94 %) |
| 5 | Ascendido a N4 viable sin copa | ✅ 4 de 4 |
| 6 | Arbitraje supera al presupuesto £0 | ✅ patrimonio 38,5 vs 18,5; ascensos 8 vs 7 |
| 7 | Pagar 65 % de W_ref castiga | ✅ −26,1 % de puntos |
| 8 | Correlación OVR–tabla 0,65–0,80 | ✅ r = 0,711 |
| 9 | Penales, curso, estilo, Game Over en N6 | ✅ |
| 10 | 25 temporadas estables; N6→N1 en 14–24 (mediana) | ✅ estabilidad 0 problemas; mediana 21 |

- **Ascenso del bot competente (7 semillas):** 16, 16, 18, 21, 21, —, —.
  - En las semillas 1–5: 4 de 5 llegan a N1, en 16–21 temporadas (promedio 19,0).
  - Una semilla quiebra tras descender de N2 con sueldos de N2: los descensos ahora son duros de verdad.
- **Tests nuevos de reglas:** rescisión a 6 meses, cesiones 2/6, hinchada 25/45/50, paracaídas −50 % y perfiles 20/60/20, todos en verde.

## 6. Notas para seguir diseñando

- Con estas reglas, un descenso desde N2–N3 con una masa salarial alta casi siempre termina en administración: el usuario solo puede bajar sueldos rescindiendo (60 %), cediendo juveniles o vendiendo cuando llegan ofertas. Vale revisar si es el castigo deseado.
- El ascenso de un club recién promovido sigue costando: suele arrancar entre los 3 OVR más bajos de la nueva división.

## 7. Próximos pasos

- **Fase 2A (motor):** FFP, Copa Continental, historial y récords, línea de tiempo del partido y selectores para la UI.
- **Fase 2B (UI):** pantallas que consuman esos selectores.
