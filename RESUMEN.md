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
