# Diseño del Bloque 5 — que el juego tenga sentido

Estado: **aprobado**. Fase 1 en curso (ver `RETOMAR.md`).
Rama base: `claude/asistencia-y-furor` (el Bloque 4 se rehace dentro de la Fase 2).
Reglas: una fase por vez, frenar al terminar cada una, `tsc` + `npm test` + `build` en verde, 13 invariantes intactos, constantes solo en `tiers.config.ts`, azar nuevo con sub-semillas (nunca mover `g.rng`), nada a `main` ni a Pages sin OK.

## Qué molesta hoy (diagnóstico con el código)

| Tema | Qué pasa hoy |
|---|---|
| Cancha | El estadio nace con ~1,66 veces la hinchada. Lo que limita al puntero es la hinchada, no la capacidad: ocupación ~61 % arriba y ~59 % en la mitad. Casi no hay diferencia de plata por partido. |
| Pedidos del DT | Todos salen juntos al elegir el presupuesto (Sem 1 y 24), con tope de 4. Las Sem 2–4 y 25–27 no traen nada. El scouting no cambia la cantidad. |
| Ofertas por tus jugadores | Solo en N4–N1, 18 % por semana y solo por los 6 más valiosos. **Bug:** las de la Sem 4/27 se rechazan solas en el mismo avance (y bajan 10 de moral sin aviso si el jugador quería irse). |
| Quiebra | La alerta aparece recién al cruzar el tope (4 semanas). No hay aviso previo. |
| Noticias | Las novedades de una semana sin partido solo aparecen en un toast de 3 s; el tile casi no se usa. |
| Botón de avanzar | Cambia de ancho y de texto según el estado, convive con un "Avanzar" secundario y desaparece dentro de los pendientes. |
| Efectos invisibles | +1 de rendimiento ≈ +3,4 pp de victoria ≈ +0,10 pts/partido, pero nada de eso se muestra. La moral es la mayor pérdida (~1,7 de 2,5 posibles) y es invisible. |
| Dilemas | 106 de 120 opciones están bien en plata; 14 no. Ninguna explica el "por qué" ni qué pasa en el juego. |

## Fase 1 — Flujo, alertas y rescates

**Botón fijo (`ActionDock`).** Un solo botón de 56 px, ancho completo, siempre en el mismo lugar encima de las 5 pestañas. Solo cambia el texto: Continuar / Jugar fecha X / Avanzar semana / Saltar a Fecha 1 / Iniciar cierre. Se elimina el "Avanzar" secundario. "Avanzar igual" pasa a un enlace chico arriba a la derecha, lejos del pulgar.

**Pantalla por pantalla (`SequenceView`).** Al tocar el botón con novedades, se pasa por una cola: pendientes primero y después los titulares de la semana (máx. 4 por semana: alerta de caja, resultado, hito, lesión de titular, fichaje o venta). Cada tarjeta lleva una figura grande (escudos y marcador, cifra roja, monto) apoyada en el centro-bajo, para no dejar huecos. El resto va a "Otras novedades (N)".

**Decisiones con opciones: elegir y confirmar.** El botón fijo dice "Elegí una opción" (deshabilitado) hasta que tocás una; después "Confirmar · opción". Así el apuro por avanzar nunca acepta, por ejemplo, una oferta por tu figura.

**Tile "Alertas"** en lugar de "Noticias": muestra la alerta más grave o "Todo en orden". El historial queda al pie.

**Aviso previo de quiebra (`getSolvencyForecast`).** Proyecta semana a semana hasta el cierre, incluido el receso de 8 semanas, los abonos de la Sem 1, la TV por mérito y las cuotas de préstamos.
- Amarillo: cruzás el tope de deuda en 12 semanas o menos.
- Rojo: en 4 o menos, o ya en alerta.
- Aparece como tarjeta en Club, pendiente, color en la caja del encabezado y la línea "al ritmo actual cruzás el tope en N semanas".

**Medidas de rescate (`RESCUE`).** Solo con aviso amarillo o rojo, cada una una vez por temporada. Lo que se ofrece depende de la situación: el último y en rojo tiene pocas salidas y caras; uno en buena racha tiene más y mejores. Cada medida trae su cláusula, que se muestra antes de confirmar:

| Medida | Cuándo | Plata | Cláusula (lo que cuesta después) |
|---|---|---|---|
| Préstamo de emergencia | N4+ | Hasta 12–20 % del ingreso anual | Devolvés más: interés del 12 % (arriba) al 18 % (último), en cuotas. |
| Colecta de la afición | Aprobación ≥ 45 | +1–2 % del ingreso (más con racha) | La hinchada exige más: sube la expectativa por una temporada y la aprobación cae el doble con las derrotas. |
| Rebaja de sueldos (temporal) | Siempre | −10 a −20 % de la masa por 8 semanas | Con buena racha aceptan casi todos y la moral apenas cae (el ánimo lo justifica). Con racha intermedia o mala aceptan pocos (los Leales), los Ambiciosos se niegan o piden irse y la moral cae fuerte, con un efecto visible en el rendimiento. |
| Venta de urgencia | Ventana abierta | Oferta inmediata al 70 % del valor | Perdés valor, el DT pierde confianza y, si es ídolo, la afición se enoja. |
| Sponsor auxiliar | Mitad de tabla para arriba o racha de 3+ | +2–3 % del ingreso por 1 temporada | Marca mal vista (−3 de aprobación) o se queda con parte de las camisetas. |

Las variables se afectan entre sí: la presión de la colecta o de la rebaja baja la moral, la moral baja el rendimiento, el rendimiento mueve la aprobación y la asistencia. Cada cláusula se muestra con número antes de confirmar.

**El ánimo del club manda:** con buena racha todo es más accesible y las cláusulas son más suaves (se justifica por el ánimo, no por la economía); con racha intermedia, condiciones normales; con mala racha o último, pocas salidas y caras.

Principio: la suma de un rescate nunca debe convenir más que no haberlo necesitado, para que nadie entre en rojo a propósito.

**Arreglos incluidos:** las novedades de una semana sin partido dejan de perderse en el toast.

## Fase 2 — Cancha llena (rehace el Bloque 4)

Se conserva lo del Bloque 4: curva de aprobación continua, racha, recta final, tienda reactiva, dilema de camisetas e indicador ENTRADAS AGOTADAS.

**Calibración medida con 15–20 semillas:**
- Estadio inicial de 1,6 a **1,3 veces** la asistencia media de la división, que es ≈1,35 veces la hinchada. Los pisos fijos de `season.ts` pasan a `tiers.config.ts`.
- Factor por posición en la tabla desde la fecha 6: 1,24 el 1° hasta 0,76 el 20°, con media 1. La media de cada liga queda a +0,7 % de su ancla.
- Nota: con un estadio de solo 1,15 veces la hinchada se llenan todos por igual. La diferencia sale de la tabla, no de achicar más.

| N4 (N2 parecido) | Top 4 | 5–12 | 13–17 | 18–20 |
|---|---|---|---|---|
| Hoy | 61 % · 0 % agotados · £41k/partido | 59 % · £32k | 59 % · £26k | 68 % · £22k |
| Propuesta | **85 % · 32 % agotados · £48k** | 75 % · £34k | 68 % · £22k | 66 % · £16k |

El Top 4 cobra un 40 % más por partido que la mitad de tabla. La zona baja todavía queda alta (66 %); si hace falta, se baja el factor del 20° a 0,70.

**Taquilla visible:** la recaudación de cada partido de local aparece en el titular del resultado y en la pestaña Caja, junto con cuántos hinchas quedaron afuera.

**Ampliaciones realistas:**

| Obra | Butacas | Tiempo | Costo | Detalle |
|---|---|---|---|---|
| Chica | +15 % | 8 sem | por butaca | — |
| Mediana | +35 % | 14 sem | por butaca, −5 % | — |
| Grande | +75 % | 24 sem | por butaca, −10 % | — |
| Tribuna temporal | +20 % | 2 sem | alquiler por temporada | Para el ascenso. Se desarma sin reintegro. |

- **Toda ampliación cierra una parte de la cancha mientras dura la obra** (chica −5 %, mediana −10 %, grande −20 % de la capacidad). Elegir cuándo construir es estrategia del jugador (por ejemplo, sin partidos importantes o en el receso). A revisar en la Fase 2: cómo avanzan las obras durante el receso de 8 semanas, para que sea una estrategia válida y no un atajo gratis.
- Más grande de lo necesario se puede, pero el mantenimiento crece con la capacidad (ya existe): un estadio vacío cuesta.
- Cada obra muestra antes de confirmar el costo, el mantenimiento extra, la gente que quedó afuera esta temporada y el recupero estimado. Se puede financiar con préstamo (N4+).
- La IA amplía con la misma lógica.

**Ascenso:** la hinchada no se triplica. Hoy converge un 45 % hacia el techo nuevo, o sea unas 1,5–1,9 veces la primera temporada. A evaluar con números en esta fase: bajarlo a ~30 % (unas 1,3–1,6 veces) para que sea más realista y la ampliación se planifique.

### Fase 2 — decisiones de Claude con el feedback (2026-12-14)

- **Economía por puesto:** medir el resultado anual según el puesto final con gasto estándar (N6, N4, N2; 20 semillas; antes y después). Meta orientativa: Top 4 entre +8 y +15 % del ingreso de la división, mitad de tabla entre −2 y +5 %, zona de descenso entre −5 y −12 %. Gastar el margen Alto solo se paga si el club sube varios puestos (bola de nieve posible, no garantizada).
- **Presupuesto de la ventana:** cada escalón muestra el costo anual estimado de su margen de sueldos (`BudgetTierOption.wageMarginAnnual`), así gastar el margen deja de ser una sorpresa.
- **Sponsor que sigue al éxito (`sponsorPoach`, `SPONSOR_POACH`):** una vez por temporada, entre las semanas 12 y 30, si el club va 3+ puestos mejor que lo esperado, está en el Top 4 o lleva 4+ victorias seguidas, y tiene sponsor principal. Azar con `soulRng`. Vence en 2 semanas con C.
  - **A, cambiar:** otro sponsor paga la rescisión y ofrece +25–40 % anual (más cuanto mejor va el club) por esta temporada y la siguiente, con cláusula: −40 % si descendés.
  - **B, renovar:** el actual iguala +10–15 % y extiende 2 temporadas fijas, inmune a descensos.
  - **C, seguir igual** (equilibrada): sin cambios.
  - Ninguna domina: A conviene si confiás en seguir arriba, B si dudás. Solo el usuario; la IA no.
- **Obras en el receso:** avanzan durante las 8 semanas (las butacas cerradas no cuestan partidos). Es la estrategia realista; la grande (24 semanas) igual invade 16 semanas de liga.
- **Hinchada al ascender según el éxito:** la convergencia al ascender pasa de 45 % fijo a un rango de ~25–45 % según cómo se ascendió (campeón > 2° > play-off) y los puntos contra lo esperado. Meta: ×1,3–1,6 la primera temporada, el campeón arriba.
- **Contrato motor/UI (commit de contrato):** `ExpansionSize`, `ExpansionQuote`, `GateLine`, `Work.size/closed`, `Stadium.tempSeats`, `MatchResult.gate`, decisión `sponsorPoach`, `BudgetTierOption.wageMarginAnnual`; stubs `getExpansionQuotes`, `getGateLines` (selectors) y `startExpansion` (acciones).

## Fase 3 — Mercado vivo

**Pedidos del DT durante toda la ventana.**
- Hay tandas en cada semana de ventana, con el presupuesto elegido como techo total; la Sem 1 lleva ~la mitad.
- Sin tope de 4. La cantidad depende del DT: scouting, confianza, perfil Exigente ×1,3 o Austero ×0,7, y el estilo, que pesa por línea. La calidad depende del scouting.
- Límites reales: plantel de 25, techo, masa salarial y 2 cesiones.
- Cada pedido vence en 1–2 semanas. Si lo vetás, ese puesto queda libre una semana; desde el 3.er veto, el DT pide menos.

**Ofertas por tus jugadores.**
- Se arregla el bug de la Sem 4/27: todo plazo dura hasta `w+1` o más.
- Llegan durante toda la ventana, por cualquier jugador (también suplentes y juveniles con potencial), de clubes de la misma división o de arriba.
- En N6–N5 llegan ofertas de clubes de N4+, que son los que pueden pagar, valuadas en la división del comprador con descuento. Vos seguís sin poder comprar.
- Opción nueva: contraofertar (pedir 15–25 % más).
- Tope de 3 titulares vendidos por ventana. Vender un titular cuesta confianza del DT y vender un ídolo cuesta aprobación. Tras una venta, el DT pide un reemplazo.

**Mercado según la necesidad de cada club (a evaluar con simulación).**
- Ofertan los clubes que necesitan ese puesto y para los que el jugador sería titular o una mejora. La cantidad de ofertas depende de cuánta demanda haya, y el monto, de la necesidad y de la caja del comprador.
- N6–N5: traspasos chicos ("compensación") entre clubes de la misma división y desde la de arriba, con un tope por jugador como % del ingreso anual. La IA también se mueve entre sí y eso aparece en las noticias.
- Recomendación: en N6–N5 vos solo vendés. Comprar con plata sigue desbloqueándose al llegar a N4, porque es una meta del ascenso.
- Vender a un rival directo lo refuerza (contrapeso natural); vender al clásico cuesta aprobación.

## Fase 4 — Rendimiento visible y dilemas con sentido

**Estado del equipo (`getTeamReadiness`).** Separa dos cosas:
- **Nivel del plantel** (OVR del XI), que se mejora con fichajes.
- **Estado del equipo** en %: moral, forma, táctica, localía y físico frente al máximo alcanzable. Cada factor muestra número, signo, causa y qué hacer.
- Arriba van las 3 mejoras más grandes, por ejemplo "Moral −1,7: pagá sueldos al día…".
- Equivalencia visible: **1 punto ≈ +3,4 % de chance de ganar**.
- **Nivel del plantel** es relativo a todos los clubes de todas las divisiones (escala global); **Estado del equipo** es relativo al propio equipo (cuánto de su máximo está rindiendo).
- La moral es lo que más pesa: en los dilemas, la opción que la cuida siempre tiene un precio real (caja, aprobación, confianza del DT o físico), para que nunca sea la obvia.

**Efectos con número.** Cada opción de dilema, obra, curso o cambio de estilo muestra "≈ −1,5 de rendimiento por ~3 semanas". La regla "política cualitativa" de CLAUDE.md pasa a "£ exactas y rendimiento en puntos con signo".

**Dilemas.**
- Una línea de "por qué" en las 120 opciones ("Hoy: …, Después: …") y un glosario de efectos.
- 14 correcciones:
  - Plata que falta, por ejemplo: refuerzos del DT, premios atrasados, entradas para la barra, prima de renovación.
  - Plata que sobra, por ejemplo: una reunión o una investigación interna que hoy cobran caja.
  - Efectos sin mecanismo: el plazo de tres fechas al DT, blindar al DT contra el robo, el césped que gasta la escuelita.
- Al ser **todo interconectado**, cada efecto se traduce en algo jugable: moral → rendimiento, aprobación → asistencia y localía, confianza → renuncia o robo del DT.

## Riesgos

- Invariantes (sobre todo el 6 y el balance): correrlos completos en cada fase.
- No mover `g.rng`: tandas, ofertas y rescates usan sub-semillas.
- Partidas guardadas: campos nuevos opcionales; la capacidad vieja no se recalibra.
- Pantallas: la barra fija y las pestañas restan unos 128 px de alto. Hay que medir Renovación, Presupuesto y Taquilla a 360×800 y 320×700.
- Reglas de CLAUDE.md a reescribir: shell, flujo de decisiones, tile de Noticias y política cualitativa.

## Decisiones abiertas

1. Ascenso: **decidido por el usuario** — el crecimiento del público al ascender depende del éxito del club (puesto final, racha y forma del ascenso) y se calibra con los números del juego en la Fase 2; se prueba jugando.
2. Obras: **decidido por el usuario** — toda ampliación saca capacidad mientras dura la obra.
3. ¿El orden de fases 1 → 4 está bien? Recomiendo empezar por la Fase 1, que es la que más cambia la sensación al jugar.

## Feedback del usuario jugando la vista previa de la Fase 1 (2026-12-14)

Cada punto lleva tests que lo prueben.

1. **Dilemas sin impacto estimado.** "Vestuario agradecido", "Capitán dolido", "Entrenamiento reducido · Plantel incómodo" no dicen cuánto. Quiere un estimado (no hace falta exacto) y cómo están el equipo y el club antes → después de decidir. Va a la Fase 4 (deltas visibles y "Estado del equipo"). Propuesta de Claude: hacer la Fase 4 antes que la 3.
   - **Bug (arreglar ya):** en "El capitán veterano pide un año más", la opción "Extenderle un año" muestra "/sem un año más" y £0. El filtro de montos de `DecisionCard` borró el sueldo. Extender compromete sueldo: mostrar "£X/sem por un año más".
2. **Economía: terminó 6° en N6 con −£35.079** sin gastar todo lo permitido; espera que ir bien deje más plata. Lectura inicial (a medir): N6 está calibrado para empatar con sueldos estándar (ingreso £120k contra ~£114k de costos estándar). El margen del presupuesto Alto (+45 % de sueldos ≈ £35k/año en N6) alcanza para explicar la pérdida, y un 6° casi no cobra más que un 10°. Va a la Fase 2: medir el resultado según el puesto final y que ir bien rinda (taquilla por posición y sponsors ligados al rendimiento: bono por objetivos, y otro sponsor que ofrece más y paga la rescisión para quedarse con el lugar). Test: con gasto estándar, pelear arriba deja caja positiva.
3. **Venta del DT (robo) sin sentido.** Lo que cobró ≈ lo que gastó para traer otro, así que no convenía vender a un DT bueno. Va a la Fase 3: la compensación la paga un club 1–2 divisiones arriba; escalarla con el ingreso del comprador para que vender deje plata pero cueste calidad y continuidad. Test: cobrar y traer un reemplazo de nivel parecido deja saldo positivo, y quedarse tiene valor deportivo.
4. **Dilema "Aumento en el alquiler del predio":** encrucijada donde sí o sí se pierde. Revisarlo en contexto. Regla propuesta: cada dilema tiene al menos una opción con algo para ganar; los de pérdida pura son raros y solo con contexto (p. ej. ánimo de crisis). Va a la Fase 4. Test: ningún dilema de relleno tiene todas las opciones solo negativas.

## Feedback del usuario, 2026-12-18 (jugando la vista previa de la Fase 4)

1. **Plantel sin tope** ("el límite de 25 no respeta ninguna lógica real"; "¿por qué yo 32 y la IA 25?"). Decisión: sin tope de plantel para nadie (usuario e IA). Lo que limita es la plata: cada jugador cobra su sueldo y los que no juegan pierden moral semana a semana (los juveniles ≤ 21, la mitad) y pueden pedir irse. La IA usa la misma regla; su lógica de plantel ya libera o vende lo que le sobra por sueldos. Solo queda un freno técnico de 40 (nunca se ve en un juego normal) para que un error no rompa la partida. Los canteranos siempre pueden subir. Se quita el recorte automático `trimUserSquad` (anexo A5). El DT no pide refuerzos si el plantel ya está largo (umbral en `tiers.config.ts`, no tope).
2. **Ascender casi sin premio económico es frustrante** (2.° en N6 con −£45k al cierre). Decisión: premio por ascenso al cierre (campeón > 2.° > play-off), proporcional al ingreso de la división nueva, igual para la IA; y en el veredicto, "lo que viene" con el ingreso esperado de la división nueva. Corrección del usuario: **ascender tiene que sentirse como hacerse rico de golpe**. Calibración: premio ≈ 25–40 % del ingreso anual de la división NUEVA (N6 → N5 ≈ £125–200k, más que todo un año de N6), campeón > 2.° > play-off. Rico frente a la división de antes, colchón (no dominio) frente a la nueva, donde los sueldos son ~4×. Test anti-abuso: el ciclo ascenso/descenso repetido nunca rinde más que mantenerse.
3. **Premio por puesto final** (el usuario lo pide junto con el de ascenso): hoy es la TV por mérito (40 % de la TV, se cobra al cierre) y la diferencia entre puestos se siente poco (2.° en N6 cobró £14.011). Decisión: curva más empinada y visible como "Premio por el puesto" en el veredicto, sin inflar las anclas (se reparte el mismo pozo de la división: el 1.° cobra varias veces lo del 20.°). Calibrar con simulación junto con el premio por ascenso y las metas de economía por puesto de la Fase 2.
4. **El ascenso trae muchos beneficios** (usuario). Además del premio: ya existen +10 de aprobación, +10 de confianza del DT, hinchada que crece (18–38 %) y anclas de la división nueva (~4× ingreso). A sumar en la misma tanda, todo medido y con test: bono por ascenso en el contrato de sponsor vigente; euforia en abonos y camisetas la temporada siguiente; moral del plantel arriba al ascender; y fichar es más fácil (los jugadores aceptan un poco menos de sueldo para ir a un club que asciende). Contrapeso: exigencias de la división nueva (sueldos ~4×, expectativa de la hinchada), nunca un freno.
5. **Ritmo de carrera** (usuario, 2026-12-20, opción 2): volver a ~14 temporadas de N6 a N1 (Invariante 10, piso 14) **sin achicar los premios**, con exigencias después de ascender: la hinchada espera más (la expectativa del recién ascendido sube por encima de su ranking salarial la primera temporada) y los jugadores piden aumentos al renovar en la división nueva (cobrar por debajo del promedio de la división nueva baja la moral de los titulares y encarece las renovaciones).
6. **Instalaciones como un estadio real** (usuario, 2026-12-20). Se suman, con niveles, inversión, mantenimiento semanal, efecto y recupero visibles antes de confirmar (constantes en `tiers.config.ts`, módulo propio):
   - **Centro de entrenamiento** (0–5): mejora la evolución de los jugadores (como un coaching extra) y baja el riesgo de lesión.
   - **Área médica** (0–5): lesiones más cortas.
   - **Museo y tour del estadio** (0–3): ingreso fijo fuera de los partidos, escala con hinchada y reputación.
   - **Estacionamiento y accesos** (0–3): un poco más de demanda en los partidos de local.
   - Se mantienen tribunas, césped, comodidad y palcos, gastronomía, tienda y cantera. El estadio se ve crecer en `StadiumVisual`.
   - La IA no construye estas instalaciones (como la gastronomía y la tienda); los bots de los tests tampoco, para no mover los invariantes. Nunca rinden más de lo que cuestan en N6–N5 de golpe: recupero de varias temporadas.
7. **Sponsor de camiseta según la temporada** (usuario, 2026-12-20): las 3 ofertas de la pretemporada dependen más de cómo terminó la anterior (puesto contra lo esperado, ascenso, copa): después de un buen año o un ascenso, ofertas bastante más altas y tentadoras; después de uno malo, más bajas. Se calcula con lo ya jugado (sin azar extra en `g.rng`), se ve el porqué en la tarjeta ("por tu ascenso", "por el 3.° puesto") y vale igual para la IA. Calibrar junto con el Invariante 10.
8. **Coherencia (usuario: "sí, hacé todo", 2026-12-20):**
   - **Ofertas en ligas bajas:** medido en N6 una oferta típica = 21 % del ingreso anual del club y 8,4 años de sueldo del jugador (N4: 5,1 años), porque el comprador de arriba lo valúa con los precios de su división. Corrección: los clubes de arriba solo ofertan por jugadores que les sirven (cerca del nivel de su división o jóvenes con potencial); el precio sale del valor en la división del vendedor con un plus por necesidad y calidad y un tope como % del ingreso del vendedor. Meta: años de sueldo parecidos entre divisiones (~4–6).
   - **La IA construye:** gastronomía, tienda e instalaciones con las mismas reglas que el usuario, solo con excedente y según su perfil (Agresivo / Equilibrado / Austero), sin romper la solvencia IA ni las anclas de la liga (se calibra).
   - **Plantel IA con la misma regla que el usuario:** sin tamaño fijo de 23–25; la IA ajusta el plantel por sueldos y necesidad (también para comprar tus jugadores).
