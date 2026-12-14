---
name: reglas-alma
description: Reglas de la capa de alma de Chairman XI: dilemas contextuales, clásicos, ídolos, premios, hazañas y robo de DT. Usar antes de tocar dilemmas.ts, soul.ts o soulRng.
---

# Reglas de alma (Chairman XI)

Las reglas generales (arquitectura, principios, verificación) están en `CLAUDE.md`. Acá van las de este tema; si una regla de abajo choca con una más nueva, manda la más nueva (los bloques van en orden).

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

## Reglas del Bloque 3 (dilemas contextuales, rama `claude/dilemas-contextuales`)

- **Un solo sistema:** todo vive en `dilemmas.ts` (50 plantillas: 36 previas + 13 del Bloque 3 + `camisetas-agotadas` del Bloque 4). Cada una tiene `category` (`VESTUARIO`, `PRENSA`, `DIRECCIÓN TÉCNICA`, `INSTITUCIONAL`; `dilemmaCategoryOf`) y `mood` (`exito`, `crisis`, `neutral`). Textos con nombres reales del DT y del jugador, posición en la tabla (`{position}`, ordinal), rival y racha.
- **Ánimo del club (`dilemmaMood`, umbrales en `SOUL.dilemmas.mood`):** éxito = top 3 o 3 victorias seguidas; crisis = últimos 3 o 3 partidos sin ganar. La tabla manda sobre la racha: top 3 con 3 sin ganar y últimos 3 con 3 victorias quedan en neutral (nunca se invierten); en mitad de tabla decide la racha. Los pools de éxito y crisis se excluyen; los neutrales siempre aplican. Peso extra para las del ánimo actual (`moodWeight`) y menos para las institucionales (`institutionalWeight`).
- **Ritmo (`SOUL.dilemmas`):** objetivo 6–9 por temporada (temporada 1: 6–8, desde la Sem 6 y solo suaves, con la misma densidad semanal), tope duro 10, al menos 3 semanas entre dos. Silencio en la Sem 1, en el cierre de cada ventana (Sem 4 y 27) y en los play-offs (Sem 43–44); el cierre de temporada no corre semanas. Ninguna plantilla se repite dentro de la temporada; las vistas la temporada anterior pesan la mitad (`lastSeasonWeight`).
- **Azar aislado:** selección, protagonista y efectos salen de `soulRng` (semilla + temporada + semana + etiqueta); `g.rng` nunca se mueve (test de igualdad byte a byte).
- **Opciones:** 2 o 3 (`'A' | 'B' | 'C'`), todas con un costo real en confianza del DT, moral, aprobación o caja; la equilibrada es suave en caja pero nunca gratis (auditado en los 18 dilemas de 3 opciones). Efectos nuevos: `pitch` (césped, con el tope de la resiembra) y protagonista `substitute`. Disparadores del Bloque 1–2: queja del DT por el césped (< 50 %) o por 3+ lesionados.
- **Partidas viejas:** `migrateDilemmas` limpia el registro, rehace `dilemmaSeen`, descarta pendientes de plantillas borradas y repone la opción por defecto si no existe; una opción desconocida se resuelve con la equilibrada.
- **UI:** la tarjeta muestra el rótulo de contexto a la izquierda del encabezado y el vencimiento ("vence esta semana", "vence en N semanas") a la derecha; el título no se repite en ningún pill y el dinero va una vez por opción con signo. Con 3 opciones usa un modo denso. Medido sin scroll vertical ni horizontal y con controles ≥ 44 px a 360×800 y 320×700 en los 49 dilemas reales.
