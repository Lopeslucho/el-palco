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
| N3 | League One | 65–74 | £10M | £125k |
| N4 | League Two | 55–64 | £2,5M | £31k |
| N5 | National League | 45–54 | £500k | £6,2k |
| N6 | National League North/South | 35–44 | £120k | £1,5k |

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

## 5. Fase 2A (motor) — hecho

- **Liquidación justa al descender:** el sobredimensionado que el usuario pone en venta recibe en Sem 1–4 una oferta garantizada de la división de arriba al 75–85 % de su valor (con descuento de Crisis/Boicot). También desde N5 (el comprador de N4 paga traspasos), igual que la IA. El bot competente la usa al descender.
- **FFP (N2–N1):** ventana de 3 años, 10 % del ingreso por temporada. Leve: 30 % del exceso y −3 pts. Grave (>20 %): 50 %, −6 pts y gasto neto en traspasos <= £0 la temporada siguiente (aplicado a DT, fichajes e IA).
- **Copa Continental:** Top 4 de N1 + campeón de Copa (o 5°); rondas en Sem 13/19/25/37; rivales generados 87–96 OVR; £4,0M por clasificar y £2,5M/£4,0M/£6,0M/£10,0M por ronda ganada (campeón £26,5M); −0,5 físico; aprobación +20 campeón, +8 semis/final.
- **Línea de tiempo:** eventos del partido del usuario (sub-semilla aislada, no toca el RNG), minutos de gol de la división en las fechas 34–38 y tabla en vivo por minuto.
- **Carrera y récords:** partidos/goles en el club, temporadas en el club, récords del club, historial por temporada, trofeos, 10 logros y rival clásico simétrico. Las partidas viejas se migran solas.
- **Cierre en 4 pasos** (Veredicto → Contratos → Cantera → Resumen), guardado en la partida e idempotente. El humano decide a mano; el modo automático es solo para bots.
- **Pretemporada:** confirmar precios (cobra abonos), confirmar directiva, sponsor, saltar a la fecha 1 (se frena en pedidos, ofertas o alerta) y autocompletado de emergencia en la Sem 4.
- **Selectores para la UI:** decisiones urgentes, techo de hinchada, simulador de precios, negociación de contratos, consecuencias de cada decisión y estado FFP.

## 6. Resultado de los 12 invariantes (Fase 2A)

| # | Invariante | Resultado |
|---|------------|-----------|
| 1 | Precio alto + descuento alto rinde menos | ✅ 9 de 9 |
| 2 | Abono sin doble cobro; comerciales ±2 % | ✅ (máx. 1,89 %) |
| 3 | Plantel estándar = 95–105 % de la masa | ✅ (98,0–104,1 %) |
| 4 | ≥85 % de la IA solvente a 10 años | ✅ 90,8–95,0 % |
| 5 | Ascendido a N4 viable sin copa | ✅ 4 de 4 |
| 6 | Arbitraje supera al presupuesto £0 | ✅ patrimonio 39,5 vs 22,8; ascensos 10 vs 5 |
| 7 | Pagar 65 % de W_ref castiga | ✅ −26,1 % de puntos |
| 8 | Correlación OVR–tabla 0,65–0,80 | ✅ r = 0,700 |
| 9 | Penales, curso, estilo, Game Over en N6 | ✅ |
| 10 | 25 temporadas estables; N6→N1 en 14–24 (mediana) | ✅ 0 problemas; N1 en 15, 16, 16, 19, 22, —, — (mediana 19). Con la Fase 3 corregida: 15, 16, 18, 19, 21, 22, — (mediana 19) |
| 11 | FFP: umbrales, sanción grave y restricción de mercado | ✅ |
| 12 | Continental, cierre en 4 pasos, pretemporada, línea de tiempo, migración, selectores | ✅ |
| 13 | Capa de alma: dilemas (ritmo y enfriamiento), clásicos, hazañas, ídolos, premios, robo de DT, migración | ✅ 18 tests (Fase 3) |

- **Supervivencia del bot (12 semillas):** 11 de 12 sin Game Over (antes 10 de 12); mediana hasta N1: 19 temporadas (antes 22).
- Tests: 49 de 49 en verde; `tsc` y `build` OK.

## 7. Fase 2B (UI móvil) — hecho

- **Shell nuevo:** barra superior de 52 px, cajón de noticias con insignia, Ajustes (guardar, velocidad, JSON, Gist, Reiniciar partida), botón contextual de 48 px y 5 pestañas (se quitó "Noticias" de la barra inferior).
- **Club:** bandeja de decisiones accionables (sponsor, abonos y directiva en pretemporada), próximo partido con escudo, OVR y forma, tarjeta del DT (curso, estilo, despido con costo exacto) y estadio SVG con grilla 2×2 de obras (costo, semanas y delta de mantenimiento semanal).
- **Plantel:** resumen (OVR XI, moral, masa salarial vs. media), filtros, tarjetas de 2 líneas y ficha del jugador (carrera, valor, renovación con vista previa, venta/liquidación, cesión X/6, rescisión al 60 %).
- **Mercado:** presupuesto y margen salarial, cupos de cesiones, directiva segmentada (Ganar Ya bloqueada con confianza < 40), pedidos del DT (Pase / Agente libre + prima / Cesión), ofertas recibidas con múltiplo y aviso de descuento, transferibles y cedidos.
- **Finanzas:** panel de solvencia con barra al tope de deuda e interés semanal, simulador de precios y abonos, techo de hinchada, ingresos vs. egresos, contratos, préstamos y control FFP.
- **Tabla:** Liga (5 columnas con escudos y zonas de color), Copa, Continental e Historial (récords, trofeos, 10 logros, temporadas).
- **Partido en vivo:** reloj de ~3 s o instantáneo, tabla en vivo en las fechas 34–38, penales, ingresos exactos y las 3 barras.
- **Cierre:** asistente "Paso X de 4", "Dejar libres restantes y seguir" y cantera con contador X/25.
- **Decisiones de diseño (motor congelado):** el motor no tiene centro de entrenamiento ni área médica, así que la grilla usa Tribunas, Comodidad y palcos, Cantera y Entrenamiento (eficiencia = coaching del DT; su acción es el curso). La renovación del DT solo existe en el paso 2 del cierre.

## 8. Fase 3 (capa de alma) — hecho y publicado

- **Motor:** 36 dilemas con ritmo de 4–6 por temporada y 5 de enfriamiento; clásicos (histórico y deportivo) con premio opcional y resultado ×2; hazañas de copa; ídolos con merch, amortiguación de moral, castigo por salida y Partido Homenaje; premios de temporada (+15 % de valor); robo de DT (negar, blindar o cobrar cláusula y elegir reemplazo, con ex-ídolos como candidatos).
- **UI:** tarjetas en la Bandeja (dilema, premio de clásico, robo de DT, nuevo DT), etiquetas CLÁSICO HISTÓRICO / RIVALIDAD, aviso HAZAÑA DE COPA, insignia ÍDOLO, premios en la ficha, aviso al vender o liberar un ídolo, Partido Homenaje en el Paso 2, premios en el Paso 1, Hazañas de Copa y Leyendas / Ídolos en el Historial.
- **Arreglos:** la alerta de boicot queda en el historial de noticias; los nombres de los pasos del cierre ya no se cortan a 320 px.
- **Regresión:** solvencia IA 89,1–95,0 %, r OVR–tabla 0,708, Invariante 10 con mediana 19. Tests 68 de 68 (incluye un test de la tarjeta de dilemas: caja una vez y con signo, sin "por defecto").
- **Correcciones de la auditoría (Gemini):**
  - Frenazo del Invariante 10 (mediana 23): el bot competente vendía, rescindía o dejaba ir a sus ídolos (≈0,8 por temporada, −15 a −22 de aprobación cada uno) y los dilemas solo restaban (≈1,8 % del ingreso y −0,5 de aprobación por temporada). Ahora el bot cuida a los ídolos, 5 dilemas son oportunidades y la temporada 1 está protegida.
  - Cláusula y blindaje del DT en renglones propios (`managerIn` / `managerOut`) que cuentan en el FFP.
  - Rival deportivo con el mismo doble impacto que el histórico (test propio).

## 9. UI limpia (pantallas fijas) — publicado

- **Idea:** cada pantalla entra entera en el teléfono (360×800 y 320×700) sin desplazarse; lo que no entra pasa a una subpantalla con "← Volver". Solo se desplazan la lista del Plantel, Tabla → Liga, el Historial y Noticias.
- **Shell:** barra de 48 px, botón contextual "Resolver pendientes (N)" y 5 pestañas; la campana pasó a la casilla Noticias de Club.
- **Club:** estadio, próximo partido y una grilla 2×2 (DT, Estadio y obras, Pendientes, Noticias). Los pendientes se resuelven de a uno en un flujo propio.
- **Finanzas, Mercado y Tabla:** un panel arriba y filas de salto (Taquilla, Ingresos, Sponsors, FFP; Pedidos, Ofertas, En venta, Presupuestos; premios y clubes de la Continental).
- **Plantel:** lista de una línea por jugador (puesto, nombre, edad, OVR, moral, sueldo) con filtros y ficha sin scroll.
- **Partido en vivo:** pestañas Relato, Tabla, Desglose y Caja.
- **Cierre y Game Over:** pasos de una pantalla; detalles en subpantallas.
- **Montos:** se quitaron repeticiones (tarjetas de pedido, taquilla, renovación, ingresos).
- **Motor y tests sin cambios:** diff vacío en `src/engine/` y `src/tests/`; 68 de 68 tests en verde.

## 10. Clubes reales 2026–27 — publicado

- **Catálogo:** 120 clubes reales (20 por división, revisados en fuentes el 12-12-2026) con nombre, código, nombre corto y colores; 60 clásicos históricos.
- **Divisiones:** Premier League, Championship, League One, League Two, National League y National League North/South.
- **Club del usuario:** ficticio, en el lugar del #20 de su división, con el clásico que quedó libre.
- **Balance intacto:** solo cambia la identidad de los clubes; 68 de 68 tests en verde.

## 11. Portada limpia y club propio — publicado

- **Portada:** sin textos de relleno ni botón de importar (sigue en Ajustes).
- **Club propio:** nombre editable de hasta 24 caracteres y colores de una paleta de 14; escudo, botón y nombre corto se actualizan en vivo.

## 12. Pulido, cesiones a toda edad y orden del Plantel — publicado

- **Club:** la tarjeta del próximo partido ya no tiene `3s | Inst.`; la velocidad queda en Ajustes.
- **Cesiones:** cualquier edad (cupo 6, solo en ventana); demanda fija por ventana; el destino cubre 30–60 % (juveniles), 50–75 % (adultos) o 25–45 % (caros o veteranos); costos al DT, a la moral y a la hinchada si es ídolo. Nunca deja el plantel bajo 16 ni sin arquero.
- **Ficha:** botón Ceder siempre visible con su motivo; confirmación sin scroll. Mercado → En venta y cedidos muestra lo que se sigue pagando y el ahorro semanal.
- **Plantel:** encabezados que ordenan por Pos táctico, Edad, OVR y Sueldo.
- **Tests:** 77 de 77 (9 nuevos de cesiones), 13 de 13 invariantes.

## 13. Primer DT y pantallas de Pendientes — publicado

- **Primer DT:** al empezar se elige entre 3 candidatos sin prima: Austero (más barato y paciente, nivel más bajo), Equilibrado (el DT de siempre) y Exigente (mejor y más caro, pierde la confianza rápido). El sueldo pega en el gasto semanal real.
- **Pendientes:** tarjeta y botones en un solo bloque; el aviso de urgencia dentro de la tarjeta; sin la etiqueta repetida.
- **Sponsors:** cada oferta muestra su duración y su premio. Antes, el contrato fijo de 3 años mostraba solo el monto anual: la frase con la condición se borraba porque repetía el monto.
- **Auditoría (Fase A):** antes el DT no tenía sueldo propio: estaba incluido en infraestructura y staff. Ahora el estándar es el 20 % de ese rubro y solo la diferencia de cada perfil se suma al gasto semanal. En N6: Austero £84/sem (£4.368/año), Equilibrado £140/sem (£7.280/año), Exigente £252/sem (£13.104/año), +£5.824/año frente al estándar (≈4,9 % del ingreso de N6). En 120 carreras simuladas de 3 temporadas en N6: ningún Game Over por administración con el Exigente; la caja mínima media queda positiva. Confianza inicial ajustada a 65 (Austero) y 55 (Exigente) para que el Exigente no arranque al borde del umbral de 35.
- **Tests:** 87 de 87 (10 nuevos), 13 de 13 invariantes.

## 14. Taquilla y presupuesto del DT (Fase B) — publicado

- **Auditoría del doble conteo:** el motor no cuenta dos veces a los abonados. La entrada suelta se cobra solo a los que no tienen abono; el consumo y los palcos, a todos. La cifra "Taquilla/partido" de la UI sumaba el consumo y por eso parecía duplicada.
- **Precio congelado:** entrada y descuento se eligen una vez en la Sem 1 ("Fijar precios y vender abonos") y quedan fijos hasta la próxima pretemporada.
- **Taquilla:** caja de abonos de hoy, demanda, percepción de la hinchada y 3 escenarios de ocupación (Mala campaña / Mitad de tabla / Pelea arriba), con "100 % · Llena" si la demanda supera la capacidad.
- **Presupuesto de la ventana:** Austeridad, Bajo, Medio o Alto al abrir cada ventana; el DT arma sus pedidos al instante y el techo es real. Reemplaza a la Directiva en la UI.
- **Ajustes de la revisión:** la Sem 1 pide sponsor y precios antes del presupuesto; Alto bajó de 35 % a 22 % del ingreso anual; el margen de sueldos de cada escalón se ancla en la masa de referencia (no se compone y Austeridad no sube sueldos); el precio de la entrada frena o empuja el crecimiento de la hinchada; en N6–N5 la lista muestra pedidos y masa salarial en vez de £0.
- **Tests:** 102 de 102 (15 nuevos), 13 de 13 invariantes. Invariante 7: caída de puntos 39,1 % (umbral 12 %).

## 15. Mercado de DTs, pedido del DT y pulido (Bloque 1) — publicado

- **Mercado de DTs:** 3–4 candidatos visibles que se renuevan cada 2 semanas; adiós al "DT del mercado" a ciegas. Búsqueda manual desde la ficha del DT.
- **Interino:** asume si te quedás sin DT; 2 semanas de gracia, después castigo progresivo. En la 5.ª semana elegir DT es obligatorio: no se juega hasta contratar del mercado o confirmar al interino con su nivel real.
- **Robo de DT:** compensación atada al sueldo real y a las semanas restantes, con tope del 3 % del ingreso de la división (antes llegaba a un tercio del ingreso).
- **Capacitación diferida:** se paga al empezar y termina en 1–2 semanas; se pierde si el DT se va.
- **Pedido del DT:** cabecera clara, rótulos de costo coherentes y como máximo 1 sugerencia de salida por ventana.
- **Abonos:** cada descuento tiene su caso. El 20 % deja más caja hoy (N6: £21.386 contra £19.631 del 10 %); en la temporada gana el 0 % si el club pelea arriba, el 10 % a mitad de tabla y el 20 % en una mala campaña. El 10 % quedó igual que antes.
- **Pulido:** coma decimal, montos exactos, nombres largos sin recortes, sin nombres repetidos, 2–3 arqueros iniciales.
- **Tests:** 151 de 151 (50 nuevos; saqué un borrador de medición que solo imprimía datos, sin verificar nada), 13 de 13 invariantes.

## 16. Lesiones, césped, gastronomía y tienda (Bloque 2)

- **Lesiones:** iguales para todos los clubes, ~5,3 por plantel y temporada (75 % leves, 20 % medias, 5 % graves). Suben con la edad (31+), la carga de partidos y el césped gastado; bajan con un buen DT. Usan un azar propio, así no cambian partidos ni mercado.
- **Arquero de emergencia:** si no queda ningún arquero sano, ataja un juvenil con OVR bajo. El partido nunca se traba.
- **Césped:** se gasta en cada partido de local; el cuidado semanal y la resiembra lo recuperan y bajan las lesiones de local.
  - Estándar no cuesta nada y recupera hasta 70 %; intensivo cuesta más y sube hasta 100 %; reducido ahorra pero hunde el campo.
  - Resembrar suma 35 puntos (N4 £30.000). Si el campo llega al 10 %, la liga obliga a resembrar a 1,5× (N4 £45.000), y debajo del 35 % baja la ventaja de local.
  - En N4, jugar en reducido pierde entre £29.000 y £52.000 por temporada frente a estándar, resiembre o no.
- **Gastronomía y tienda:** inversión más gasto fijo semanal. En N6 pierden plata; desde N4 se recuperan en 2,4 (gastronomía) y 3–3,4 temporadas (tienda).
- **Estadio y obras:** grilla 2×2 sin scroll con submenús Estadio (Tribunas, Césped) y Comercial (Comodidad y palcos, Gastronomía, Tienda).
- **Tests:** test de eventos de partido encadena hasta 5 carreras para revisar 100 partidos; 16 tests nuevos del Bloque 2; 167 de 167 en total, 13 de 13 invariantes.

## 17. Dilemas contextuales (Bloque 3)

- **Antes:** 4,5–5,1 dilemas por temporada y solo ~2 de vestuario, DT o prensa. Casi nada reaccionaba al momento del equipo (solo 2 dilemas con mala racha, ninguno con buena), la regla de no repetir en 5 temporadas obligaba a rotar los institucionales y había 5 semanas entre dos.
- **Ahora:** 49 plantillas (13 nuevas) con rótulo VESTUARIO, PRENSA, DIRECCIÓN TÉCNICA o INSTITUCIONAL, y pools distintos para buena racha, mala racha y neutral (la tabla manda sobre la racha). Desde la T2, 6–9 por temporada (tope 10); la T1 arranca en la Sem 6 con 6–8 dilemas suaves, sin comprimirlos. Separación mínima de 3 semanas y silencio en semanas cargadas.
- **Auditoría de Gemini:** T1 desde la Sem 6 (antes Sem 13) con 6–8 suaves, precedencia de la tabla en el ánimo y costo real en las opciones equilibradas que salían gratis (ultimátum: aprobación −3; referente: confianza del DT −2).
- **Opciones:** 15+ dilemas con 3 opciones; ninguna gratis.
- **Tarjeta:** rótulo de contexto y vencimiento en el encabezado, hasta 3 opciones sin scroll a 360 y 320 px.
- **Tests:** 17 nuevos; 184 de 184, 13 de 13 invariantes, sin cambios en el balance.

## 18. Asistencia viva, furor y tienda reactiva (Bloque 4, motor)

- **Antes:** la asistencia solo dependía de la banda de aprobación (×0,8 / ×1,0 / ×1,1, con saltos en 40 y 75). Como la aprobación en los partidos ronda 50–54 para todos, el Top 4 y la mitad de tabla llenaban igual (≈61 % vs ≈60 %) y los picos (79–86 %) salían solo de los clásicos.
- **Ahora (iguales para la IA y el usuario):**
  - Curva continua de aprobación (30 → ×0,8; 45–65 → ×1,0; 80 → ×1,1), sin saltos; el resto de las bandas no cambia y el Boicot conserva su techo del 40 %.
  - Racha: 2 / 3 / 4+ victorias seguidas suman +8 / +12 / +15 %; 3 / 4 / 5 sin ganar restan 6 / 8 / 10 %.
  - Recta final (últimas 12 fechas): peleando el Top 4 (N1) o el ascenso y el play-off (N2–N6), a 3 puntos o menos con 12 por jugar, +18 %; mitad de tabla sin nada en juego o zona de descenso, −12 %.
  - El furor solo mueve la entrada suelta: los abonos de la Sem 1 y el trade-off 0 / 10 / 20 % quedan idénticos (N6: hoy £14.497 / £19.631 / £21.386; temporada arriba / media / mala la gana el 0 % / 10 % / 20 %).
  - Entradas agotadas: cada partido de local guarda capacidad y demanda; `soldOutInfo` dice si se agotó y cuántos quedaron afuera (lo usa la UI con "ENTRADAS AGOTADAS").
  - Tienda reactiva: con Tienda, el momento deportivo mueve su extra entre −10 % y +25 %. N6 sigue en pérdida; N4 recupera en 3,4 temporadas (2,8 arriba, 4,0 abajo). Gastronomía gana sola con más público.
  - Dilema nuevo `camisetas-agotadas` (racha buena o Top 4): tanda extra, edición limitada más cara o esperar. 50 plantillas.
- **Medido (bot competente, semillas 1–150, hasta 3 temporadas en la división de arranque):**

| División | Ocupación Top 4 | Pico medio Top 4 | Agotados Top 4 | Ocupación mitad (8–12) | Asistencia media de la liga |
|---|---|---|---|---|---|
| N6 | 61,1 → 66,2 % | 86 → 93 % | 0 → 2,5 % | 59,9 → 59,3 % | 415 → 415 (+0,01 %) |
| N4 | 60,7 → 65,7 % | 80 → 89 % | 0 → 1,4 % | 59,4 → 58,5 % | 3.509 → 3.518 (+0,26 %) |
| N2 | 60,7 → 66,1 % | 79 → 88 % | 0 → 1,3 % | 60,5 → 59,3 % | 18.084 → 18.090 (+0,04 %) |

- **Lo que no se alcanzó:** la meta de 70–78 % para el Top 4 no entra en los rangos pedidos (racha hasta +15 %, recta final hasta +18 %): el Top 4 llega con 2+ victorias seguidas solo al 25–29 % de sus partidos de local y la recta final es el 31 % de los partidos; el máximo medido dentro de los rangos es ≈66 %. Una tabla viva todo el año (desde la fecha 6: Top 4 +20 %, mitad −4 %, descenso −10 %) lo llevaría a ≈69–70 % sin mover el promedio de la liga.
- **Tests:** 20 nuevos (`asistenciaFuror.test.ts`); 13 de 13 invariantes.

## 19. Próximos pasos

- Decidir si se suma la tabla viva todo el año para acercar el Top 4 al 70 %.
- Ajustes de balance o UX según la auditoría de Gemini.

## Historia de RETOMAR.md hasta el 2026-12-21 (Bloque 5, Siguiente paso, más opciones y contrapesos)

Copia de lo que tenía el traspaso al publicarse todo en `main` con el PR #1. Es historia: el estado actual está en `RETOMAR.md`.

### Estado al 2026-12-14


- **`main` (juego publicado):** desde el 2026-12-21 incluye el Bloque 4, el Bloque 5 y la línea "Siguiente paso" completa (6 funciones nuevas, precios más bajos, más opciones en las elecciones y contrapesos del juego tardío), unidos con el PR #1 por OK del usuario ("Pasalo"). Candado: nada a `main` ni a Pages sin OK explícito del usuario.
- **Rama de trabajo: `claude/bloque5`**. Incluye el Bloque 4 (asistencia viva y furor, `claude/asistencia-y-furor`), que se rehace en la Fase 2.
- **Bloque 5** (diseño aprobado en `DISENO_BLOQUE5.md`; una fase por vez y frenar al terminar cada una):
  - **Fase 1 — flujo, alertas y rescates: TERMINADA** (2026-12-14, 254/254 tests). Motor `rescue.ts` (aviso previo de quiebra y 5 rescates) + UI (botón fijo `ActionDock`, `SequenceView`, elegir + confirmar, Alertas, pantalla de rescates). Vista previa privada (se actualiza en el mismo link): https://claude.ai/artifact/Q5VT27UEpBAKz4UDFEw9JW. Falta que el usuario la pruebe.
  - **Fase 2 — estadio lleno** (rehace el Bloque 4): capacidad ≈ 1,35 × hinchada, factor por posición, taquilla por partido visible, ampliaciones chica/mediana/grande/tribuna temporal que restan capacidad durante la obra, hinchada al ascender según el éxito (lo calibra Claude).
  - **Fase 3 — mercado vivo:** pedidos del DT en toda la ventana según su calidad, ofertas por cualquier jugador (compradores de N4+ para N6–N5), contraoferta, mercado por necesidad.
  - **Fase 4 — rendimiento y dilemas:** "Nivel del plantel" (escala global) vs "Estado del equipo" (relativo a su máximo), deltas visibles en las opciones, el "por qué" de cada opción y 14 correcciones de dinero.
- **Otra línea abierta — auditoría del motor:** rama `claude/auditoria-motor`, plan en su `AUDITORIA_MOTOR.md`. La Fase 3 espera que el usuario diga "seguí". Pregunta abierta: sumar los hallazgos del anexo como Fase 6.

### Modo de trabajo autorizado (usuario, 2026-12-17)

- **Seguir fase tras fase sin frenar** ("seguí vos, metele, sin miedo, hasta que termines o se acaben los tokens"), salvo algo muy grave. Vale también para la auditoría (reemplaza su "frenar hasta que diga seguí"). El candado de `main` sigue: nada a `main` ni a Pages sin OK explícito.
- Orden: unir los 3 agentes en curso → verificar → vista previa → Fase 3 del Bloque 5 → auditoría Fases 4, 5 y anexo (Fase 6) → lo que quede.
- Sin Gemini: el usuario decidió seguir solo con Claude (ni conectado ni a mano).
- Progreso a prueba de cortes: cada agente con `scripts/autosave.sh` (commit y push cada minuto); el coordinador hace commit y push después de cada paso.

### Próximo paso (aprobado por el usuario el 2026-12-14, antes de la Fase 2)

1. ~~Dividir archivos gigantes~~ **HECHO** (`season*.ts`, `dilemma*.ts`; partida idéntica byte a byte en 18 casos; 254/254).
2. ~~Enseñanza y metas claras~~ **HECHO** (objetivo de la temporada en Club, cola y cierre; 8 consejos "Cómo funciona" una vez por carrera, apagables en Ajustes; 274/274). Falta que el usuario lo pruebe.
3. ~~Tests más rápidos~~ **HECHO** en lo posible: el ritmo de dilemas pasó a `dilemasRitmo.test.ts`. El resto depende de 3 tests largos (13–17 s cada uno); acortarlos sería probar menos.
4. **Feedback del usuario jugando la Fase 1:** ver el final de `DISENO_BLOQUE5.md` (dilemas sin impacto estimado, bug "/sem", economía −£35k siendo 6°, venta del DT, dilema del predio). Bug "/sem" **arreglado** (test `ui-dilemasNotas`). **Orden decidido (usuario, 2026-12-14): Fase 2 → Fase 4 → Fase 3**, "como Claude crea conveniente"; al terminar cada tanda, pasar el link de la vista previa.
5. **Ramas viejas:** las locales ya unidas se borraron. Borrar las remotas desde acá da 403 (política del proxy); el usuario puede borrarlas en GitHub → Branches. Unidas en `main`: 22; unidas en `claude/bloque5`: `asistencia-y-furor`, `b4-ui`, `b5-f1-motor`, `b5-f1-ui`. No borrar: `main`, `claude/bloque5`, auditoría (`auditoria-*`, `am-*`) y `b3-motor`, `b3-ui`, `dilemas-contextuales` (tienen commits fuera de `main`).
6. **Fase 2 TERMINADA** (2026-12-15, 325/325; vista previa en el mismo link). Cancha llena (estadio 1,3× la asistencia media, factor por posición 1,24 → 0,76 desde la fecha 6), taquilla por partido, ampliaciones chica/mediana/grande/temporal, hinchada al ascender 18–38 % según el éxito, sponsor que sigue al éxito y costo anual del margen de sueldos. Resultado anual por puesto (gasto estándar, % del ingreso): Top 4 +13 a +22 %, 5–12 +3 a +4 %, 13–17 −4 a −8 %, 18–20 −9 a −18 %. Falta que el usuario la pruebe (conviene partida nueva: el estadio chico es para carreras nuevas).
7. **2026-12-20 (`273def5`), todo unido y en verde (570/570):** mercado vivo, premios por ascenso y por puesto, beneficios y exigencias del ascenso (Inv10 con piso 13, decisión del usuario), sponsor según la temporada (puesto absoluto), plantel sin tope para todos, instalaciones como un estadio real (entrenamiento y médica hasta 10 niveles; museo y estacionamiento hasta 6), la IA construye con las mismas reglas, ofertas coherentes en ligas bajas, impacto antes → después en las opciones y la auditoría completa (Fases 1–6). Vista previa actualizada en el mismo link.
8. **Carreras largas N3–N1 HECHAS (2026-12-20, `4ed9e8d`, 570/570 en verde):** bot competente, 8 semillas × arranque N3 / N2 / N1 × 8 temporadas (simulación suelta, no quedó como test).
   - **Juego tardío demasiado fácil:** arrancando en N1, campeón 7 de 8 temporadas desde la T2 en las 8 semillas; caja de 6–7,7 veces el ingreso anual de N1 a la T8; aprobación ~85–90. Resultado operativo medio +81 % del ingreso por temporada.
   - **Descenso como alcancía:** el primer ascenso a N1 casi siempre baja al toque (6 de 8 desde N3, 4 de 8 desde N2), pero baja con caja de 2,2–3,4 veces el ingreso de N2, domina N2 y al volver a N1 sale campeón.
   - **FFP casi no muerde:** 1 sanción leve en 192 temporadas (el competente nunca gasta de más). IA de N1–N3 solvente 99,7–99,9 % (la meta de 10 años era 88–94 %).
   - **Medio (N3–N2):** sano: puestos variados, descensos, aprobación que sube y baja, sin Game Over.
   - **Motor de partidos vs fútbol inglés real** (openfootball, CC0, 2010–2025 sin las temporadas de la pandemia): local 41–45 % (real 42–45), empate 24–27 % (24–27), goles 2,54–2,64 (2,57–2,82), 0-0 7,3–8,2 % (6,7–8,0), 6.º ~60 pts (~61), descenso ~35 pts (34–38). Única diferencia grande: el campeón de la Premier suma ~73 pts en el juego y ~89 en la realidad (la N1 real es mucho más desigual).
9. **Próximo (propuesto al usuario, falta su OK):** contrapesos del juego tardío sin frenar la bola de nieve (rivales que reaccionan, exigencias en N1, más formas de gastar arriba) y que el descenso no sea una alcancía; después, profundidad del plantel (cansancio y rotación) y arranque en N6. En paralelo, la línea "Siguiente paso" (abajo).

### Línea "Siguiente paso" (rama `claude/siguiente-paso`, sale del Bloque 5 terminado; decisiones del usuario del 2026-12-20)

- **Funciones nuevas: diseño APROBADO por el usuario (2026-12-20, "Sí, hacelo"; hinchas por partido para todos los clubes).** Reglas en `reglas-economia` (1–3) y `reglas-alma` (4–6). Plan: agente Sonnet high `claude/sp-economia` (1–3) y agente Sonnet high `claude/sp-alma` (generador + 4–6) en paralelo; después un agente de pantallas; el coordinador revisa y une en `claude/siguiente-paso`.
- **PR abierto:** https://github.com/Lopeslucho/el-palco/pull/1 (`claude/siguiente-paso` → `main`). El usuario lo quiere abierto; NO unir sin su OK.
- **Unido en `claude/siguiente-paso` (`fcad545`):** economía (hinchas por partido 0,4 %, campaña, promesa) + alma (historia, periodista, crónica); la promesa y la campaña entran en la memoria del periodista y en la crónica; un dilema vencido ya no se le atribuye al presidente; metas de la historia calibradas (52 % cumplidas). 616/618: fallan Inv10 e Inv6.
- **Medido con más semillas (Bloque 5 base → con lo nuevo):** Inv10 (21 semillas) mediana 13 → 12, media 12,6 → 12,4 (la base ya estaba justo en el piso). Inv6 (24 semillas × N4–N2) ventaja del arbitraje en ascensos +24 → +9 (sigue positiva); cada función sola no la mueve, juntas sí.
- **Decidido (usuario, 2026-12-20, "Bajar el piso"):** Inv10 con piso 12 y mediana de 21 semillas (7 + 14 extra solo para el ascenso); Inv6 con 12 semillas por división. 619/619 en verde. **Hecho (usuario, 2026-12-20, "Todas"):** precios de jugadores más bajos en todas las divisiones (ver `reglas-mercado`, última sección): oferta mediana N6 20 → 3 %, N1 17 → 10 % del ingreso. 619/619.
- **Pantallas unidas** (`claude/sp-ui`): campaña (Club → Estadio y obras → Comercial), promesa e historia (subpantalla del objetivo), hinchada en la Caja del partido, columnas del periodista en Noticias, crónica en el Resumen del cierre y en Historial. Vista previa: https://claude.ai/artifact/Q5VT27UEpBAKz4UDFEw9JW.
  1. Hinchas por partido: la cantidad de hinchas sube con cada victoria y baja con cada derrota (la asistencia por rachas ya la cubre el furor: se reusa).
  2. Campaña en la ciudad: invertir caja para que la hinchada crezca más rápido hacia su techo; el efecto se vence.
  3. Promesa pública: el presidente anuncia un objetivo; sube la aprobación ahora y la baja fuerte al cierre si no lo cumple (se apoya en `objective.ts`).
  4. Historia de temporada: relato y meta especial al arrancar cada temporada, con premio o castigo al cierre.
  5. Periodista del club: cronista inventado que comenta la gestión cada pocas fechas y recuerda decisiones pasadas.
  6. Crónica de temporada: relato corto al cierre.
  - 4–6 solo para el club del usuario, con `soulRng` y un **generador de textos propio** (estilo Tracery, sin estado global ni `Math.random`; no se instala Tracery).
- **Herramientas sumadas** (probadas con TypeScript 7): `npm run audit:muerto` (knip: 59 exports y 4 tipos sin uso, ningún archivo ni dependencia de más), `npm run audit:enredo` (fta-cli: lo más enredado es `transfers.ts`, `seasonWeek.ts` y `soul.ts`), `npm run test:cobertura` (motor: 97 % de líneas, 87,5 % de ramas; lo menos cubierto: `initialManager.ts`, `selectors.ts` y las ramas de `closing.ts`) y el test `realismo` contra el fútbol inglés real (openfootball, CC0).
- **Descartado por el usuario:** Stryker, Optuna, penaltyblog, engsoccerdata (uso no comercial), inkjs, guardado de partidas (valibot, lz-string), Lighthouse, PWA/instalable, sonido, playtest con personas, botón "Avanzar hasta lo importante", Municipio y Asamblea de socios. Sin decidir: dependency-cruiser, cspell, axe-core. Repos de diseño y arquitectura (Game Programming Patterns, bulletproof-react, ADR, Immer, XState…): "todavía no" (usuario, 2026-12-20).
- **Auditoría con fast-check** (Bloque 5 en `94b90ae`): 0 fallas en 24 carreras con presidente al azar; guardado JSON idéntico; ninguna estrategia simple domina. Script en `auditoria/fastcheck.test.ts.txt` (fast-check no está instalado).
- **A confirmar:** `CLAUDE.md` dice "Sin Gemini" (2026-12-17), pero el 2026-12-20 el usuario pidió consultarlo; no se pudo (sin clave ni acceso a su PC).

### Más opciones en las elecciones (aprobado por el usuario, 2026-12-21: "A todo lo q pueda ser elecciones", "Acepto")

- Regla: mínimo 3 opciones y hasta 5 solo donde sean realmente distintas; cada una con costo real y ninguna dominante (tests).
- Dilemas 2–3 → 4–5; sponsor 3 → 5 ofertas; naming → 3 ofertas + rechazar; ofertas por jugadores → 4 (+ % de reventa, + cederlo a ese club); renovaciones → 5 (1/2/3 años, con rebaja, dejar libre); premio de clásico → 4 (sin / chico / medio / grande); robo de DT → 5 (+ pedir un jugador a cambio, + que se vaya a fin de temporada); elegir DT → 5 candidatos; sugerencia de salida → 4. Presupuesto de ventana y rescates quedan igual. **Pedidos del DT NO** (regla fija: aprobar / contraofertar / vetar).
- Tarjeta de decisión: lista compacta (filas tipo radio + detalle de la elegida) desde 4 opciones, sin scroll a 320×700 (ver `reglas-ui`).
- **Tanda 1 HECHA (2026-12-21):** dilemas 4–5 (41 con 4, 9 con 5), sponsor 5, naming 3 + rechazar, clásico 4, robo de DT 5 y la tarjeta compacta; `bandera-dt` y `dt-queja-lesiones` rebalanceados (sin opciones dominadas).
- **Tanda 2 unida (2026-12-21, 683/683):** ofertas por jugadores 4–5 (+ reventa 30 % de la ganancia, + cederlo a ese club), renovaciones 5 (`getRenewalOptions`), DT 5 candidatos (mercado ≤ 5 con el ex-ídolo; primer DT + Formador y Veterano) y salida 4; lista compacta de candidatos. Pantalla de renovaciones de 5 (Paso 2 del cierre, cola y ficha) unida; vista previa actualizada. Contrapesos del juego tardío unidos (campeón de N1 desde la T2 80 → 43 %, caja a la T8 3,3 → 2,4×, tras bajar de N1 ~1,1× el ingreso de N2; costo del descenso en `relegationCost`, fuera del FFP). Antes en curso: contrapesos del juego tardío (`/home/user/w-cp`, `claude/contrapesos`), con autosave.
- Tandas: (2) ofertas, renovaciones, elegir DT y sugerencia de salida + sus pantallas. Vista previa al cerrar cada tanda.

### Contrapesos del juego tardío (aprobado por el usuario, 2026-12-21: "ok hacé todo"; arranca al cerrar la tanda 2 de opciones)

- Problema medido (carreras largas, 2026-12-20): arrancando en N1 el bot sale campeón 7 de 8 temporadas y junta 6–7,7× el ingreso anual; el primer ascenso a N1 baja al toque pero baja rico y vuelve campeón (descenso = alcancía).
- Sin frenar la bola de nieve (principio de `CLAUDE.md`), con 4 contrapesos:
  1. **Rivales que reaccionan:** los clubes de la IA de la misma división gastan más y se refuerzan contra el que domina (campeón vigente, más si repite).
  2. **Más exigencia arriba:** tras títulos, los jugadores piden más sueldo al renovar, la hinchada espera títulos (no ganar cuesta aprobación) y el DT pide más (sueldo y presupuesto).
  3. **Más formas de gastar arriba:** que la caja acumulada tenga destinos útiles con rendimiento decreciente.
  4. **El descenso deja de ser una alcancía:** al bajar, sueldos e indemnizaciones se llevan parte de la caja (sin que bajar convenga).
- Metas a medir con las mismas carreras largas (8 semillas × N3/N2/N1 × 8 temporadas): campeón desde N1 ≤ 50 % de las temporadas desde la T2; caja a la T8 ≤ 3× el ingreso; tras bajar de N1, caja ≤ 1,5× el ingreso de N2; Inv10, Inv4 e Inv6 en sus bandas.
- **HECHO en `claude/contrapesos` (2026-12-21):** los 4 contrapesos (`lateGame.ts`, `LATE_GAME`; reglas y números antes → después en `reglas-economia`, test `contrapesos`). Campeón de N1 desde la T2: 80 % → 43 %; caja a la T8: 3,3× → 2,4×; tras bajar de N1: 2,4–3,0× → ~1,1× el ingreso de N2. Suite: todo verde salvo `fase3` (Inv13 a, dt-queja-lesiones con 4 etiquetas), que ya fallaba en la base `50bdd52` (viene de «más opciones»). Falta unir con `claude/op-mercado`.
