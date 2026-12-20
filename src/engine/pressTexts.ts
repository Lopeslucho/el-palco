/**
 * Siguiente paso · textos del periodista del club y de la crónica de temporada (gramáticas para `textgen.expand`).
 * Todo inventado: personas, medios y frases. Texto plano (sin HTML ni marcas).
 */
import type { Grammar } from './textgen';

/* ------------------------------------------------------------------ */
/* Identidad del periodista (fija por carrera, derivada de la semilla) */
/* ------------------------------------------------------------------ */
export const PRESS_FIRST_NAMES: readonly string[] = ['Ramiro', 'Gustavo', 'Marcela', 'Lucía', 'Hernán', 'Valeria', 'Ezequiel', 'Norma', 'Joaquín', 'Silvia'];
export const PRESS_LAST_NAMES: readonly string[] = ['Ferreyra', 'Montoya', 'Ibáñez', 'Quiroga', 'Salvatierra', 'Benítez', 'Arrieta', 'Cabrera', 'Lascano', 'Paredes'];
export const PRESS_OUTLETS: readonly string[] = ['El Vigía del Área', 'Radio Tribuna Norte', 'El Cuaderno de la Cancha', 'El Banco de Suplentes', 'La Voz de la Platea', 'Diario Doce Titulares'];

/* ------------------------------------------------------------------ */
/* Columna: tono × (con o sin recuerdo)                                */
/* Variables: club, dt, pos, tier, pj, meta, tribuna, forma, memo      */
/* ------------------------------------------------------------------ */
export const COLUMN_GRAMMAR: Grammar = {
  columna_exito: ['#aper_exito# #cuerpo_exito# #cierre_exito#', '#aper_exito# #cuerpo_exito#', '#aper_exito# #cuerpo_exito# #cierre_exito#'],
  columna_exito_memo: ['#aper_exito# #recuerdo# #cierre_exito#', '#aper_exito# #cuerpo_exito# #recuerdo#'],
  columna_neutral: ['#aper_neutral# #cuerpo_neutral# #cierre_neutral#', '#aper_neutral# #cuerpo_neutral#', '#aper_neutral# #cuerpo_neutral# #cierre_neutral#'],
  columna_neutral_memo: ['#aper_neutral# #recuerdo# #cierre_neutral#', '#aper_neutral# #cuerpo_neutral# #recuerdo#'],
  columna_crisis: ['#aper_crisis# #cuerpo_crisis# #cierre_crisis#', '#aper_crisis# #cuerpo_crisis#', '#aper_crisis# #cuerpo_crisis# #cierre_crisis#'],
  columna_crisis_memo: ['#aper_crisis# #recuerdo# #cierre_crisis#', '#aper_crisis# #cuerpo_crisis# #recuerdo#'],

  aper_exito: [
    '{club} está en el {pos} puesto de la {tier} y se nota que el vestuario cree en lo que hace.',
    'Con {pj} fechas jugadas, {club} se acomoda en el {pos} puesto y la tribuna empieza a ilusionarse.',
    'Nadie se animaba a decirlo en voz alta, pero {club} ya se mete {pos} en la tabla de la {tier}.',
    'Hay equipos que llegan y equipos que se construyen: {club}, {pos} en la {tier}, parece de los segundos.',
    'Después de {pj} fechas, {club} mira la tabla de la {tier} desde el {pos} puesto y sin complejos.',
  ],
  cuerpo_exito: [
    '{dt} encontró una idea y los resultados lo respaldan; la meta de {meta} se mira con otros ojos.',
    'El equipo gana con oficio y {tribuna}, algo que hace unas fechas parecía lejano.',
    'Lo último que muestra el equipo: {forma}. Cuando eso pasa, el resto del torneo se juega con más aire.',
    'La ventaja sobre lo que se esperaba ya es un activo que este club no siempre tuvo.',
  ],
  cierre_exito: [
    'Ojo: el éxito también sube las exigencias, y {tribuna}.',
    'Veremos si el club sabe cuidar lo que construyó.',
    'Lo difícil no es llegar arriba sino sostenerse, y esa prueba recién empieza.',
  ],

  aper_neutral: [
    '{club} transita la {tier} en el {pos} puesto, ni para ilusionarse ni para alarmarse.',
    'Después de {pj} fechas, {club} es {pos}: una campaña de grises.',
    'En la {tier} hay equipos que desbordan de ideas y otros que cumplen; {club}, por ahora, cumple desde el {pos} puesto.',
    'Con {pj} fechas en el cuaderno, {club} figura {pos} y la pregunta es qué quiere ser este año.',
  ],
  cuerpo_neutral: [
    '{dt} pide paciencia y, mientras tanto, {tribuna}.',
    'Lo último que muestra el equipo: {forma}.',
    'La meta de {meta} sigue en pie, pero todavía hay que demostrarlo en la cancha.',
    'No hay drama, aunque tampoco entusiasmo: así se parece mucho a un club que busca su identidad.',
  ],
  cierre_neutral: [
    'La segunda parte del torneo dirá de qué está hecho este club.',
    'Un buen tramo puede cambiarlo todo; uno malo también.',
    'Falta camino, y el que mejor lo aproveche se queda con el año.',
  ],

  aper_crisis: [
    '{club} es {pos} en la {tier} y la paciencia se acaba más rápido que las fechas.',
    'Duele mirar la tabla: {pos} puesto después de {pj} fechas y sin respuestas claras.',
    'Algo no funciona en {club}, y ya no alcanza con hablar de mala racha: es {pos} en la {tier}.',
    'Con {pj} fechas jugadas, el {pos} puesto de {club} dejó de ser un susto para ser un problema.',
  ],
  cuerpo_crisis: [
    '{dt} habla de trabajo, pero lo último que muestra el equipo es {forma}, y eso no se explica con suerte.',
    'La meta de {meta} se aleja y {tribuna}.',
    'Cada fecha sin respuestas le quita crédito a la dirigencia y al banco, y {tribuna}.',
    'Lo último que muestra el equipo: {forma}. Así es difícil sostener el discurso.',
  ],
  cierre_crisis: [
    'Hay tiempo para corregir, pero cada semana cuesta más.',
    'El presidente tendrá que decidir si espera o si mueve algo.',
    'Las crisis se resuelven con decisiones, no con comunicados.',
  ],

  recuerdo: [
    'Todavía se comenta que {memo}.',
    'En la tribuna nadie olvida que {memo}.',
    'No es casual que se recuerde que {memo}.',
    'Es difícil separar este momento del hecho de que {memo}.',
  ],
};

/* ------------------------------------------------------------------ */
/* Crónica de temporada: una regla por oración                         */
/* ------------------------------------------------------------------ */
export const CHRONICLE_GRAMMAR: Grammar = {
  // Resultado (siempre la primera oración). Variables: club, pos, tier, pts, esperado, season.
  res_campeon: [
    '{club} cerró la temporada {season} como campeón de la {tier} con {pts} puntos.',
    'La temporada {season} terminó con {club} en lo más alto de la {tier}: campeón con {pts} puntos.',
  ],
  res_ascenso: [
    '{club} terminó {pos} en la {tier} y consiguió el ascenso.',
    'La temporada {season} dejó a {club} {pos} en la {tier} y con el ascenso en la mano.',
  ],
  res_descenso: [
    '{club} terminó {pos} en la {tier} y no pudo evitar el descenso.',
    'La temporada {season} fue amarga: {club} cerró {pos} en la {tier} y baja de categoría.',
  ],
  res_encima: [
    '{club} terminó {pos} en la {tier}, por encima del {esperado} puesto que se esperaba.',
    'Se esperaba el {esperado} puesto y {club} cerró {pos} en la {tier}: la campaña superó lo previsto.',
  ],
  res_linea: [
    '{club} terminó {pos} en la {tier}, en línea con lo que se esperaba.',
    'La temporada {season} dejó a {club} {pos} en la {tier}, justo donde se lo esperaba.',
  ],
  res_debajo: [
    '{club} terminó {pos} en la {tier}, por debajo del {esperado} puesto que se esperaba.',
    'Se esperaba más: {club} cerró {pos} en la {tier} cuando la meta era el {esperado} puesto.',
  ],

  // Complementos. Variables: n (racha), jugador, goles, g/e/p (clásicos), copa, titulo, goal, extra.
  racha: ['La mejor racha fueron {n} victorias seguidas en la liga.', 'El equipo llegó a encadenar {n} victorias seguidas, su mejor momento del año.'],
  racha_corta: ['No hubo rachas largas de victorias: la regularidad fue la gran deuda.', 'El equipo nunca encadenó más de dos victorias seguidas.'],
  goleador: ['{jugador} fue el goleador del equipo con {goles} {golesPalabra} en la liga.', 'Los goles de {jugador} ({goles}) fueron lo más seguro del año.'],
  clasicos: ['En los clásicos, el balance fue de {g} ganados, {e} empatados y {p} perdidos.', 'Los clásicos dejaron {g} triunfos, {e} empates y {p} derrotas.'],
  copa_campeon: ['En la Copa Nacional, el club se quedó con el título.', 'La Copa Nacional terminó en las vitrinas del club.'],
  copa_cayo: ['En la Copa Nacional, el camino terminó en la ronda «{copa}».', 'La Copa Nacional se acabó temprano: eliminación en «{copa}».'],
  historia_ok: ['La historia del año, «{titulo}», se cumplió: {goal}.', 'Se cumplió la historia de la temporada, «{titulo}» ({goal}).'],
  historia_no: ['La historia del año, «{titulo}», quedó pendiente: {goal}.', 'No se cumplió la historia de la temporada, «{titulo}» ({goal}).'],
};
