/**
 * Taxonomía CAMEO completa (Conflict and Mediation Event Observations,
 * libro de códigos 1.1b3, el que usa GDELT 2.0) en español.
 *
 * Un solo módulo de datos: lo usan el descargador de eventos
 * (tools/fetch-events.mjs, vía gdelt-geo.js), el globo y las pruebas. Cada
 * etiqueta traduce la definición de CAMEO, no la interpreta: «193» es
 * «Enfrentamiento con armas ligeras», no «tiroteo» ni «combate».
 *
 * Los códigos tienen dos, tres o cuatro cifras: raíz (19), base (193) y,
 * en algunos, un subcódigo (1951). `etiquetaCameo()` busca el código
 * exacto y, si no lo conoce, sube a su base y a su raíz.
 */

/** Raíces (familias) CAMEO. */
export const RAICES = {
  '01': 'Declaración pública',
  '02': 'Llamamiento',
  '03': 'Intención de cooperar',
  '04': 'Consulta',
  '05': 'Cooperación diplomática',
  '06': 'Cooperación material',
  '07': 'Ayuda',
  '08': 'Concesión',
  '09': 'Investigación',
  '10': 'Exigencia',
  '11': 'Desaprobación',
  '12': 'Rechazo',
  '13': 'Amenaza',
  '14': 'Protesta',
  '15': 'Exhibición de fuerza',
  '16': 'Reducción de relaciones',
  '17': 'Coerción',
  '18': 'Agresión',
  '19': 'Combate',
  '20': 'Violencia masiva',
};

/** Códigos de tres y cuatro cifras. */
export const CODIGOS = {
  // 01 · Declaración pública
  '010': 'Declaración',
  '011': 'Negativa a hacer declaraciones',
  '012': 'Declaración pesimista',
  '013': 'Declaración optimista',
  '014': 'Estudio de una opción política',
  '015': 'Reconocimiento o reivindicación de responsabilidad',
  '016': 'Negación de responsabilidad',
  '017': 'Acto simbólico',
  '018': 'Declaración de empatía',
  '019': 'Expresión de acuerdo',

  // 02 · Llamamiento
  '020': 'Llamamiento o petición',
  '021': 'Petición de cooperación material',
  '0211': 'Petición de cooperación económica',
  '0212': 'Petición de cooperación militar',
  '0213': 'Petición de cooperación judicial',
  '0214': 'Petición de cooperación en inteligencia',
  '022': 'Petición de cooperación diplomática',
  '023': 'Petición de ayuda',
  '0231': 'Petición de ayuda económica',
  '0232': 'Petición de ayuda militar',
  '0233': 'Petición de ayuda humanitaria',
  '0234': 'Petición de protección militar o fuerzas de paz',
  '024': 'Petición de reforma política',
  '0241': 'Petición de cambio de liderazgo',
  '0242': 'Petición de cambio de política',
  '0243': 'Petición de derechos',
  '0244': 'Petición de cambio de instituciones o régimen',
  '025': 'Petición de concesiones',
  '0251': 'Petición de suavizar sanciones administrativas',
  '0252': 'Petición de suavizar la protesta popular',
  '0253': 'Petición de liberar personas o bienes',
  '0254': 'Petición de suavizar sanciones económicas',
  '0255': 'Petición de permitir la intervención internacional',
  '0256': 'Petición de desescalada militar',
  '026': 'Petición de reunirse o negociar',
  '027': 'Petición de resolver una disputa',
  '028': 'Petición de mediación',

  // 03 · Intención de cooperar
  '030': 'Intención de cooperar',
  '031': 'Intención de cooperación material',
  '0311': 'Intención de cooperación económica',
  '0312': 'Intención de cooperación militar',
  '0313': 'Intención de cooperación judicial',
  '0314': 'Intención de cooperación en inteligencia',
  '032': 'Intención de cooperación diplomática',
  '033': 'Intención de prestar ayuda material',
  '0331': 'Intención de prestar ayuda económica',
  '0332': 'Intención de prestar ayuda militar',
  '0333': 'Intención de prestar ayuda humanitaria',
  '0334': 'Intención de prestar protección militar o fuerzas de paz',
  '034': 'Intención de reforma política',
  '0341': 'Intención de cambiar el liderazgo',
  '0342': 'Intención de cambiar de política',
  '0343': 'Intención de reconocer derechos',
  '0344': 'Intención de cambiar instituciones o régimen',
  '035': 'Intención de hacer concesiones',
  '0351': 'Intención de suavizar sanciones administrativas',
  '0352': 'Intención de suavizar la protesta popular',
  '0353': 'Intención de liberar personas o bienes',
  '0354': 'Intención de suavizar sanciones económicas',
  '0355': 'Intención de permitir la intervención internacional',
  '0356': 'Intención de desescalada militar',
  '036': 'Intención de reunirse o negociar',
  '037': 'Intención de resolver una disputa',
  '038': 'Intención de aceptar una mediación',
  '039': 'Intención de mediar',

  // 04 · Consulta
  '040': 'Consulta',
  '041': 'Conversación telefónica',
  '042': 'Visita',
  '043': 'Recepción de una visita',
  '044': 'Reunión en un tercer lugar',
  '045': 'Mediación',
  '046': 'Negociación',

  // 05 · Cooperación diplomática
  '050': 'Cooperación diplomática',
  '051': 'Elogio o respaldo',
  '052': 'Defensa verbal',
  '053': 'Movilización de apoyos',
  '054': 'Reconocimiento diplomático',
  '055': 'Disculpa',
  '056': 'Perdón',
  '057': 'Firma de un acuerdo formal',

  // 06 · Cooperación material
  '060': 'Cooperación material',
  '061': 'Cooperación económica',
  '062': 'Cooperación militar',
  '063': 'Cooperación judicial',
  '064': 'Intercambio de inteligencia o información',

  // 07 · Ayuda
  '070': 'Ayuda',
  '071': 'Ayuda económica',
  '072': 'Ayuda militar',
  '073': 'Ayuda humanitaria',
  '074': 'Protección militar o fuerzas de paz',
  '075': 'Concesión de asilo',

  // 08 · Concesión
  '080': 'Concesión',
  '081': 'Suavización de sanciones administrativas',
  '0811': 'Suavización de restricciones a las libertades políticas',
  '0812': 'Levantamiento de la prohibición de partidos o políticos',
  '0813': 'Levantamiento del toque de queda',
  '0814': 'Levantamiento del estado de excepción o la ley marcial',
  '082': 'Suavización de la represión de la disidencia',
  '083': 'Aceptación de una reforma política',
  '0831': 'Aceptación de un cambio de liderazgo',
  '0832': 'Aceptación de un cambio de política',
  '0833': 'Aceptación de derechos',
  '0834': 'Aceptación de un cambio de instituciones o régimen',
  '084': 'Devolución o liberación',
  '0841': 'Liberación de personas',
  '0842': 'Devolución de bienes',
  '085': 'Suavización de sanciones económicas, boicot o embargo',
  '086': 'Aceptación de la intervención internacional',
  '0861': 'Aceptación de fuerzas de paz',
  '0862': 'Aceptación de inspectores',
  '0863': 'Aceptación de ayuda humanitaria',
  '087': 'Desescalada militar',
  '0871': 'Tregua o alto el fuego',
  '0872': 'Suavización de un bloqueo militar',
  '0873': 'Desmovilización de fuerzas armadas',
  '0874': 'Retirada o rendición militar',

  // 09 · Investigación
  '090': 'Investigación',
  '091': 'Investigación de delitos o corrupción',
  '092': 'Investigación de violaciones de derechos humanos',
  '093': 'Investigación de una acción militar',
  '094': 'Investigación de crímenes de guerra',

  // 10 · Exigencia
  '100': 'Exigencia',
  '101': 'Exigencia de cooperación material',
  '1011': 'Exigencia de cooperación económica',
  '1012': 'Exigencia de cooperación militar',
  '1013': 'Exigencia de cooperación judicial',
  '1014': 'Exigencia de cooperación en inteligencia',
  '102': 'Exigencia de cooperación diplomática',
  '103': 'Exigencia de ayuda material',
  '1031': 'Exigencia de ayuda económica',
  '1032': 'Exigencia de ayuda militar',
  '1033': 'Exigencia de ayuda humanitaria',
  '1034': 'Exigencia de protección militar o fuerzas de paz',
  '104': 'Exigencia de reforma política',
  '1041': 'Exigencia de cambio de liderazgo',
  '1042': 'Exigencia de cambio de política',
  '1043': 'Exigencia de derechos',
  '1044': 'Exigencia de cambio de instituciones o régimen',
  '105': 'Exigencia de concesiones',
  '1051': 'Exigencia de suavizar sanciones administrativas',
  '1052': 'Exigencia de suavizar la protesta popular',
  '1053': 'Exigencia de liberar personas o bienes',
  '1054': 'Exigencia de suavizar sanciones económicas',
  '1055': 'Exigencia de permitir la intervención internacional',
  '1056': 'Exigencia de desescalada militar',
  '106': 'Exigencia de reunión o negociación',
  '107': 'Exigencia de resolver una disputa',
  '108': 'Exigencia de mediación',

  // 11 · Desaprobación
  '110': 'Desaprobación',
  '111': 'Crítica o denuncia',
  '112': 'Acusación',
  '1121': 'Acusación de delito o corrupción',
  '1122': 'Acusación de violación de derechos humanos',
  '1123': 'Acusación de agresión',
  '1124': 'Acusación de crímenes de guerra',
  '1125': 'Acusación de espionaje o traición',
  '113': 'Movilización de la oposición',
  '114': 'Queja formal',
  '115': 'Demanda judicial',
  '116': 'Declaración de culpabilidad o responsabilidad legal',

  // 12 · Rechazo
  '120': 'Rechazo',
  '121': 'Rechazo de cooperación material',
  '1211': 'Rechazo de cooperación económica',
  '1212': 'Rechazo de cooperación militar',
  '122': 'Rechazo de una petición de ayuda material',
  '1221': 'Rechazo de una petición de ayuda económica',
  '1222': 'Rechazo de una petición de ayuda militar',
  '1223': 'Rechazo de una petición de ayuda humanitaria',
  '1224': 'Rechazo de una petición de protección militar o fuerzas de paz',
  '123': 'Rechazo de una petición de reforma política',
  '1231': 'Rechazo de un cambio de liderazgo',
  '1232': 'Rechazo de un cambio de política',
  '1233': 'Rechazo de una petición de derechos',
  '1234': 'Rechazo de un cambio de instituciones o régimen',
  '124': 'Negativa a hacer concesiones',
  '1241': 'Negativa a suavizar sanciones administrativas',
  '1242': 'Negativa a suavizar la protesta popular',
  '1243': 'Negativa a liberar personas o bienes',
  '1244': 'Negativa a suavizar sanciones económicas',
  '1245': 'Negativa a permitir la intervención internacional',
  '1246': 'Negativa a la desescalada militar',
  '125': 'Rechazo de una propuesta de reunión o negociación',
  '126': 'Rechazo de una mediación',
  '127': 'Rechazo de un plan o acuerdo para resolver una disputa',
  '128': 'Desafío a normas o leyes',
  '129': 'Veto',

  // 13 · Amenaza
  '130': 'Amenaza',
  '131': 'Amenaza no violenta',
  '1311': 'Amenaza de reducir o suspender la ayuda',
  '1312': 'Amenaza de boicot, embargo o sanciones',
  '1313': 'Amenaza de reducir o romper relaciones',
  '132': 'Amenaza de sanciones administrativas',
  '1321': 'Amenaza de restringir las libertades políticas',
  '1322': 'Amenaza de prohibir partidos o políticos',
  '1323': 'Amenaza de toque de queda',
  '1324': 'Amenaza de estado de excepción o ley marcial',
  '133': 'Amenaza de disidencia política o protesta',
  '134': 'Amenaza de suspender negociaciones',
  '135': 'Amenaza de suspender una mediación',
  '136': 'Amenaza de suspender la intervención internacional',
  '137': 'Amenaza de represión',
  '138': 'Amenaza de uso de la fuerza militar',
  '1381': 'Amenaza de bloqueo',
  '1382': 'Amenaza de ocupación',
  '1383': 'Amenaza de violencia no convencional',
  '1384': 'Amenaza de ataque convencional',
  '1385': 'Amenaza de ataque con armas de destrucción masiva',
  '139': 'Ultimátum',

  // 14 · Protesta
  '140': 'Disidencia política',
  '141': 'Manifestación o concentración',
  '1411': 'Manifestación por un cambio de liderazgo',
  '1412': 'Manifestación por un cambio de política',
  '1413': 'Manifestación por derechos',
  '1414': 'Manifestación por un cambio de instituciones o régimen',
  '142': 'Huelga de hambre',
  '1421': 'Huelga de hambre por un cambio de liderazgo',
  '1422': 'Huelga de hambre por un cambio de política',
  '1423': 'Huelga de hambre por derechos',
  '1424': 'Huelga de hambre por un cambio de instituciones o régimen',
  '143': 'Huelga o boicot',
  '1431': 'Huelga o boicot por un cambio de liderazgo',
  '1432': 'Huelga o boicot por un cambio de política',
  '1433': 'Huelga o boicot por derechos',
  '1434': 'Huelga o boicot por un cambio de instituciones o régimen',
  '144': 'Bloqueo u obstrucción del paso',
  '1441': 'Bloqueo por un cambio de liderazgo',
  '1442': 'Bloqueo por un cambio de política',
  '1443': 'Bloqueo por derechos',
  '1444': 'Bloqueo por un cambio de instituciones o régimen',
  '145': 'Protesta violenta o disturbios',
  '1451': 'Disturbios por un cambio de liderazgo',
  '1452': 'Disturbios por un cambio de política',
  '1453': 'Disturbios por derechos',
  '1454': 'Disturbios por un cambio de instituciones o régimen',

  // 15 · Exhibición de fuerza
  '150': 'Exhibición de poder militar o policial',
  '151': 'Aumento del nivel de alerta policial',
  '152': 'Aumento del nivel de alerta militar',
  '153': 'Movilización o refuerzo policial',
  '154': 'Movilización o refuerzo de las fuerzas armadas',
  '155': 'Movilización o refuerzo de ciberfuerzas',

  // 16 · Reducción de relaciones
  '160': 'Reducción de relaciones',
  '161': 'Reducción o ruptura de relaciones diplomáticas',
  '162': 'Reducción o suspensión de ayuda material',
  '1621': 'Reducción o suspensión de ayuda económica',
  '1622': 'Reducción o suspensión de ayuda militar',
  '1623': 'Reducción o suspensión de ayuda humanitaria',
  '163': 'Embargo, boicot o sanciones',
  '164': 'Suspensión de negociaciones',
  '165': 'Suspensión de una mediación',
  '166': 'Expulsión o retirada',
  '1661': 'Expulsión o retirada de fuerzas de paz',
  '1662': 'Expulsión o retirada de inspectores u observadores',
  '1663': 'Expulsión o retirada de organizaciones de ayuda',

  // 17 · Coerción
  '170': 'Coerción',
  '171': 'Incautación o daño de bienes',
  '1711': 'Confiscación de bienes',
  '1712': 'Destrucción de bienes',
  '172': 'Sanciones administrativas',
  '1721': 'Restricción de las libertades políticas',
  '1722': 'Prohibición de partidos o políticos',
  '1723': 'Toque de queda',
  '1724': 'Estado de excepción o ley marcial',
  '173': 'Detención',
  '174': 'Expulsión o deportación de personas',
  '175': 'Represión violenta',
  '176': 'Ciberataque',

  // 18 · Agresión
  '180': 'Violencia no convencional',
  '181': 'Secuestro o toma de rehenes',
  '182': 'Agresión física',
  '1821': 'Agresión sexual',
  '1822': 'Tortura',
  '1823': 'Homicidio por agresión física',
  '183': 'Atentado con explosivos',
  '1831': 'Atentado suicida',
  '1832': 'Atentado con coche bomba',
  '1833': 'Artefacto explosivo en carretera',
  '1834': 'Atentado con explosivos contra un lugar',
  '184': 'Uso de escudos humanos',
  '185': 'Intento de asesinato',
  '186': 'Asesinato',

  // 19 · Combate
  '190': 'Uso de fuerza convencional',
  '191': 'Bloqueo o restricción de movimientos',
  '192': 'Ocupación de territorio',
  '193': 'Enfrentamiento con armas ligeras',
  '194': 'Enfrentamiento con artillería y carros de combate',
  '195': 'Ataque aéreo',
  '1951': 'Ataque con munición guiada de precisión',
  '1952': 'Ataque con drones armados',
  '196': 'Violación de un alto el fuego',

  // 20 · Violencia masiva
  '200': 'Violencia masiva no convencional',
  '201': 'Expulsión masiva',
  '202': 'Matanza',
  '203': 'Limpieza étnica',
  '204': 'Uso de armas de destrucción masiva',
  '2041': 'Uso de armas químicas, biológicas o radiológicas',
  '2042': 'Detonación de armas nucleares',
};

/** Normaliza un código de GDELT («193», «0211», «19») a texto sin espacios. */
function limpio(codigo) {
  return String(codigo == null ? '' : codigo).trim();
}

/**
 * La etiqueta en español del código CAMEO más preciso que se conozca:
 * el exacto, si no su base de tres cifras y, si no, su raíz. Un código
 * vacío o desconocido da null: mejor no etiquetar que inventar.
 */
export function etiquetaCameo(codigo) {
  const c = limpio(codigo);
  if (!/^\d{2,4}$/.test(c)) return null;
  if (CODIGOS[c]) return CODIGOS[c];
  if (c.length === 4 && CODIGOS[c.slice(0, 3)]) return CODIGOS[c.slice(0, 3)];
  return RAICES[c.slice(0, 2)] || null;
}

/** La raíz de dos cifras de un código («1951» → «19»). */
export function raizCameo(codigo) {
  const c = limpio(codigo);
  return /^\d{2,4}$/.test(c) ? c.slice(0, 2) : null;
}

/** La familia en español («193» → «Combate»). */
export function familiaCameo(codigo) {
  const r = raizCameo(codigo);
  return r ? RAICES[r] || null : null;
}
