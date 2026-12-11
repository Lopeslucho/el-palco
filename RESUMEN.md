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
  - Todas las constantes de balance están en `tiers.config.ts`.
  - Módulos: `economy`, `match` (con penales), `transfers`, `season` (transición de 4 pasos), `ai`, `players` y `valuation`.
- **Tests** en `src/tests/`:
  - 10 invariantes de balance.
  - Bots que juegan solos usando solo acciones del presidente: competente, justo, lowball, £0 y arbitraje.
- **UI móvil** en `src/ui/`:
  - Estilo "broadcast deportivo": fondo `#121212`, tipografía Barlow y escudos SVG geométricos.
  - 5 pestañas: Inicio, Tabla, Plantel, Club y Noticias.
  - HUD con posición, caja, aprobación y DT.
  - Decisiones con sus consecuencias visibles antes de elegir.
  - Botones para avanzar una semana o simular la temporada.
  - Autoguardado en `localStorage` y exportar/importar JSON.
- **Deploy:** el workflow de GitHub Pages está en `.github/workflows/deploy.yml`. Hay que activarlo una vez en Settings → Pages → Source: GitHub Actions.
- **Código:** rama `claude/chairman-xi-fase-1` en `Lopeslucho/el-palco`, todavía sin pasar a `main`.

## 4. Resultado de los 10 invariantes

| # | Invariante | Resultado |
|---|------------|-----------|
| 1 | Precio alto + descuento alto rinde menos neto y menos aprobación | ✅ en 9 de 9 casos |
| 2 | Abono sin doble cobro; rubros comerciales = ancla ±2 % | ✅ (error máximo 1,9 %) |
| 3 | Plantel estándar = 95–105 % de la masa salarial | ✅ (99,5–104,8 %) |
| 4 | ≥85 % de la IA solvente a 10 temporadas | ✅ (96,6–100 %) |
| 5 | Ascendido a N4 viable sin copa | ✅ (4 de 4) |
| 6 | Arbitraje supera al presupuesto £0 | ✅ (patrimonio 34,6 vs 28,8; ascensos 11 vs 10) |
| 7 | Pagar 65 % de W_ref castiga | ✅ (−13,5 % de puntos, topes de moral y contagios) |
| 8 | Correlación OVR–tabla entre 0,65 y 0,80 | ✅ (r = 0,697) |
| 9 | Penales finitos, curso, estilo, Game Over en N6 | ✅ |
| 10 | 25 temporadas estables; bot competente de N6 a N1 en 14–24 temporadas | ⚠️ Estabilidad ✅; ascenso ❌ |

## 5. Problema abierto: el ascenso es demasiado lento

- **Síntoma:** el bot competente llega a N2–N3 en 25 temporadas. Solo una minoría de semillas llega a N1, y alrededor de la temporada 24.
- **Causa:**
  - Los clubes que descienden conservan ~2× ingresos durante años (la hinchada baja solo 25 % por año) y dominan la parte alta de cada división.
  - El recién ascendido llega con el plantel de la división anterior y solo puede reforzarse con 1–3 pedidos del DT por ventana.
- **Probado:** con la IA gastando el 50 % de su dinero libre y los descendidos perdiendo hinchas al 50 % anual, la mediana baja a ~21 temporadas. Pero los equipos de la IA quedan 2–3 puntos de OVR por debajo de las bandas (N1 en ~83). Se descartó por contradecir la spec.
- **También probado y descartado:** +2 o +4 pedidos extra del DT en la primera ventana después de ascender. Empeoró el resultado: 1 de 7 semillas llega a N1 y 2 terminan en Game Over por deuda.
- **Decisión pendiente (del diseñador):**
  - o se acepta una meta de ~20–30 temporadas para llegar a N1;
  - o se diseña otra palanca, por ejemplo que los descendidos pierdan ingresos más rápido o un "bonus de ascenso".

## 6. Decisiones de diseño tomadas (a validar)

- **Paracaídas de deuda:** la temporada siguiente a un descenso, el tope de deuda es el de la división anterior.
- **Rescisión:** el presidente puede rescindir pagando el 50 % del contrato restante (mínimo un año).
- **IA conservadora:**
  - Gasta en sueldos el 60 % de su dinero libre.
  - Retira dividendos por encima del 50 % de su ingreso.
  - Les sube el sueldo a sus titulares mal pagos.
- **Tope de 25 jugadores:** el DT no pide si el plantel está lleno, y cada pedido reserva su presupuesto.
- **Scouting:** un recién ascendido apunta al nivel medio de su nueva división.
- **Mercado:** máximo 2 cesiones; los descendidos con jugadores "demasiado buenos" reciben más ofertas.
- **Estadios sobredimensionados:** el costo de infraestructura se topea (evita que clubes caídos de N1 queden en ruinas).

## 7. Próximos pasos sugeridos

1. Cerrar el invariante 10 (ver la sección 5).
2. Revisar la rama y pasarla a `main` (eso publica el juego en GitHub Pages).
3. **Fase 2 (diseño):**
   - Pantallas de mercado más ricas.
   - Historial y logros.
   - Sonido y animaciones de partido.
   - Tutorial.
   - Balance de la copa continental y del FFP.
