/**
 * AETHER · Global Intelligence Globe
 *
 * T4 lo sacó de aether-globe-v3.html, donde iba inline (596 kB), para poder
 * quitar 'unsafe-inline' de script-src.
 *
 * T12: módulo ES. Lo que antes compartía por variables globales con
 * touch.js, functional-boost.js y module-hardening.js ahora se exporta.
 * Las lecturas funcionan con los bindings vivos de ESM; para las escrituras
 * desde fuera se expone `pointer`, una API explícita con el estado de
 * arrastre y zoom, en vez de dejar que un parche reasigne variables ajenas.
 *
 * La tabla COUNTRIES que define aquí es la que T23 sustituye por la lectura
 * de data/latest.json, para que el globo y el dashboard dejen de tener dos
 * verdades distintas.
 */
import { AETHER_COVERAGE } from '../core/coverage.js';
import { AETHER_STORAGE } from '../core/storage.js';
import { onVisibilityChange } from '../core/visibility.js';

/* T18: las texturas se importan en vez de referenciarse por cadena. Con la
   cadena, Vite no sabia que existian: no las copiaba al build, la peticion
   daba 404 y el globo se dibujaba sin ellas, porque el catch de loadTex se
   tragaba el fallo en silencio. Importadas, Vite las emite con hash y el
   precache de Workbox las recoge. */
import earthDayUrl from '../../assets/img/earth-day.webp?url';
import earthNightUrl from '../../assets/img/earth-night.webp?url';
import earthCloudsUrl from '../../assets/img/earth-clouds.webp?url';
// Fase de imagen: segunda resolución por nivel de calidad y máscara de agua
// (tools/build-texturas.mjs las genera a partir de las de arriba).
import earthDay2kUrl from '../../assets/img/earth-day-2k.webp?url';
import earthNight2kUrl from '../../assets/img/earth-night-2k.webp?url';
import earthClouds1kUrl from '../../assets/img/earth-clouds-1k.webp?url';
import earthWaterUrl from '../../assets/img/earth-water.webp?url';
import * as THREE from 'three';
import { TIERRA_VERT, TIERRA_FRAG, NUBES_VERT, NUBES_FRAG, ATMOS_VERT, ATMOS_FRAG } from './shaders-tierra.js';
import { crearPostproceso, admiteHDR } from './postproceso.js';
import { geometria, materialHalo, orientacion } from './formas3d.js';
import { GLSL_VISTA } from './vista-glsl.js';
import { elegirEtiquetas, maxEtiquetas, prioridadEtiqueta, INTERVALO_ETIQUETAS_MS } from './etiquetas.js';
import {
  NIVELES as NIVELES_MARCADOR, FOCO_CINE, RESTO_CINE, nivelDe, RANGO, escalaZoom, alfaBajo, resolverSolapes, TOQUE_PX,
  conJerarquia, GLSL_JERARQUIA_VERT_DECL, GLSL_JERARQUIA_VERT, GLSL_JERARQUIA_FRAG_DECL,
} from './jerarquia.js';
import {
  NIVELES_CALIDAD, nivelInicial, elegirCalidad, ajustarCalidad, esMovil,
} from './calidad.js';
import {
  ZOOM_MIN, ZOOM_MAX, ROT_X_MAX, crearVuelo, rotacionPara, desenrollar,
} from './camara.js';
import { crearVueloCine } from './cine-vuelo.js';
import { distanciaInicial, zoomMaximo, formato as formatoVista } from './cine-formato.js';
import { cargarDatos } from '../core/datos.js';
// Las etiquetas de nivel salen de la misma tabla que el resto de la app.
import { NIVELES } from '../core/scoring.js';
import { construirPaisesGlobo, ISO_DE_ARCO } from './datos-globo.js';

/* ── T16 · three.js r128 -> r186 ──────────────────────────────────────────
   Se sube a la version actual y se empaqueta en el repositorio, en vez de
   descargarla del CDN. Dos notas sobre el salto:

   - El globo NO usa luces, asi que no le afecta el cambio al modelo de
     iluminacion fisica de r155, que es el cambio de ruptura mas grande del
     periodo. Tampoco usaba outputEncoding ni useLegacyLights.
   - Desde r152 la gestion de color esta activada por defecto: los colores
     en hexadecimal se interpretan como sRGB y se convierten a lineal, lo
     que desplaza TODOS los tonos del globo. Como la regla de trabajo es no
     cambiar la estetica, se desactiva para reproducir exactamente el
     comportamiento de r128. Pasar a color gestionado es una decision
     visible, y por tanto de John, no mia.

   Fase de imagen (dic. 2026) · Se activa. Con la gestión de color apagada
   los colores hexadecimales se codificaban a sRGB DOS veces al salir a
   pantalla (un gris 0x808080 se veía como 188, medido): los marcadores no
   tenían el color de su paleta. Con la escena en un destino HDR lineal y
   salida sRGB, cada color sale con su hexadecimal exacto, que es el que
   se validó en categorias.js. */
THREE.ColorManagement.enabled = true;

/* T23 · Los paises salen de data/latest.json.

   Aqui habia una tabla de 176 entradas escritas a mano con cuatro campos
   inventados cada una: el nivel de riesgo (LOW/MEDIUM/HIGH/CRITICAL), la
   categoria destacada, un texto de analisis y las coordenadas.

   Lo peor no era que no tuvieran fuente, sino que el panel tenia SU PROPIA
   tabla con sus propios numeros: el mismo pais podia salir MEDIUM en el
   globo y ALTO en el panel, porque eran dos tablas distintas mantenidas por
   separado. Ahora las dos leen el mismo fichero y calculan con el mismo
   modulo, y tests/paridad.mjs lo comprueba pais a pais.

   Igual que en el panel, el await es deliberado: el globo no empieza a
   construir marcadores hasta que los datos estan. */
const { lista: COUNTRIES, fuera: PAISES_FUERA } = await (async () => {
  try {
    const { datos, calculo } = await cargarDatos();
    return construirPaisesGlobo(datos, calculo);
  } catch (err) {
    console.error('AETHER Globe: no se han podido cargar los datos:', err);
    return { lista: [], fuera: [] };
  }
})();

// ── Deduplicar por nombre
const seen = new Set();
/* T23: se deduplica por ISO3, no por nombre. Antes hacia falta porque la
   tabla escrita a mano tenia paises repetidos (Macedonia y Mexico aparecian
   dos veces); el fichero de datos no puede repetirlos, porque esta indexado
   por ISO3, asi que esto es ya solo una red de seguridad. */
const COUNTRIES_DEDUP = COUNTRIES.filter(c => {
  if(seen.has(c.iso)) return false;
  seen.add(c.iso); return true;
});

// ── TENSION ARCS
const TENSION_ARCS = [

  // ══════════════════════════════════════════
  // CONFLICTOS ARMADOS ACTIVOS — CRÍTICO
  // ══════════════════════════════════════════
  { a:"Rusia",          b:"Ucrania",          type:"CRITICAL",  col:0xFF4060, cssType:"t-c", label:"CONFLICTO ARMADO ACTIVO",      signal:"Línea de contacto activa >1.000 km. Flujos de armamento OTAN continuos. Amenaza nuclear táctica como disuasión." },
  { a:"Israel",         b:"Palestina",        type:"CRITICAL",  col:0xFF4060, cssType:"t-c", label:"CONFLICTO ACTIVO GAZA",         signal:"Operación militar activa. Colapso humanitario Gaza documentado. Cisjordania con violencia creciente." },
  { a:"Irán",           b:"Israel",           type:"CRITICAL",  col:0xFF4060, cssType:"t-c", label:"CONFRONTACIÓN DIRECTA",        signal:"Ataques directos cruzando umbral histórico. Proxies en Yemen, Líbano, Iraq. Escalada simétrica: abierta." },
  { a:"Corea del Norte",b:"Corea del Sur",    type:"CRITICAL",  col:0xFF4060, cssType:"t-c", label:"ARMISTICIO SIN PAZ",           signal:"DPRK destruyó carreteras intercoreanas. Declaró a Corea del Sur 'estado enemigo'. Sin comunicación oficial activa." },
  { a:"Corea del Norte",b:"Japón",            type:"CRITICAL",  col:0xFF4060, cssType:"t-c", label:"AMENAZA BALÍSTICA",            signal:"Misiles sobre espacio aéreo japonés en frecuencia histórica. Coordinación trilateral EE.UU.–Japón–Corea Sur." },
  { a:"Sudán",          b:"Sudán del Sur",    type:"CRITICAL",  col:0xFF4060, cssType:"t-c", label:"CONFLICTO CIVIL ACTIVO",       signal:"Guerra SAF vs RSF desde abril 2023. +8M desplazados. Crisis humanitaria masiva sin solución diplomática." },
  { a:"RDC",            b:"Ruanda",           type:"CRITICAL",  col:0xFF4060, cssType:"t-c", label:"CONFLICTO PROXY ESTE-DRC",     signal:"Ruanda acusada de apoyar M23. 6M desplazados en este de RDC. Recursos mineros financian violencia." },
  { a:"Israel",         b:"Líbano",           type:"CRITICAL",  col:0xFF4060, cssType:"t-c", label:"OPERACIONES ACTIVAS HEZBOLLAH",signal:"Intercambio de fuego con Hezbollah. Operaciones israelíes en sur del Líbano. Riesgo de escalada total." },
  { a:"Serbia",         b:"Kosovo",           type:"CRITICAL",  col:0xFF4060, cssType:"t-c", label:"DISPUTA SOBERANÍA IRRESUELTA", signal:"Serbia no reconoce independencia de Kosovo. Incidentes armados norte Kosovo recurrentes. KFOR en alerta." },
  { a:"Myanmar",        b:"China",            type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"GUERRA CIVIL / INFLUENCIA",    signal:"Junta militar enfrenta resistencia armada masiva. China mantiene relaciones con Tatmadaw y EAO. Control territorial fragmentado." },

  // ══════════════════════════════════════════
  // TENSIONES ELEVADAS — HIGH
  // ══════════════════════════════════════════
  { a:"China",          b:"EE.UU.",           type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"RIVALIDAD ESTRATÉGICA",        signal:"Competencia tecnológica, naval y de influencia. Taiwán como detonador latente. Desacoplamiento económico parcial." },
  { a:"China",          b:"Taiwán",           type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"TENSIÓN DE REUNIFICACIÓN",      signal:"Incursiones ADIZ diarias. Ejercicios de bloqueo simulados. EEUU mantiene ambigüedad estratégica." },
  { a:"China",          b:"Japón",            type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"DISPUTAS MARÍTIMAS",            signal:"Senkaku / Diaoyu como epicentro. Incursiones navales recurrentes. Riesgo de incidente no intencional." },
  { a:"China",          b:"Filipinas",        type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"MAR DEL SUR — SOBERANÍA",       signal:"China bloquea misiones de reabastecimiento en Second Thomas Shoal. Cañones de agua y láseres contra guardacostas filipinos." },
  { a:"India",          b:"China",            type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"TENSIÓN FRONTERIZA HIMALAYA",   signal:"LAC como línea de fricción. Incidentes Galwan tipo sin resolución. Desacoplamiento económico iniciado." },
  { a:"Pakistán",       b:"India",            type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"DISPUTA TERRITORIAL NUCLEAR",   signal:"Kashmir como fractura permanente. Incidentes en LoC mensuales. Sin mecanismo de desescalada activo." },
  { a:"Irán",           b:"Arabia Saudí",     type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"RIVALIDAD REGIONAL",            signal:"Acercamiento frágil. Proxies en Yemen activos. Competencia Iraq y Líbano sostenida." },
  { a:"Turquía",        b:"Siria",            type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"TENSIÓN FRONTERIZA",            signal:"Turquía mantiene zonas de control en norte sirio. Operaciones contra posiciones kurdas. Conflicto congelado." },
  { a:"Turquía",        b:"Grecia",           type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"DISPUTAS EGEO / SOBERANÍA",     signal:"Disputa espacio aéreo 10nm vs 6nm. Vuelos militares en zonas grises. Incidentes navales en plataforma continental." },
  { a:"Turquía",        b:"Iraq",             type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"OPERACIONES ANTIKURDAS",        signal:"Turquía realiza operaciones militares en norte de Iraq contra PKK. Bases turcas en territorio iraquí sin autorización formal." },
  { a:"Rusia",          b:"Alemania",         type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"RUPTURA ENERGÉTICA",            signal:"Desconexión gas ruso. Sabotaje Nord Stream. Industria pesada alemana reseteando. Relación bilateral en mínimo histórico." },
  { a:"Rusia",          b:"Polonia",          type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"FLANCO ESTE OTAN",              signal:"Polonia despliega mayor presupuesto defensa OTAN. Tropas OTAN en suelo polaco. Corredor Suwalki como zona crítica." },
  { a:"Rusia",          b:"Estonia",          type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"FLANCO BÁLTICO — OTAN",         signal:"Estonia lidera gasto defensa per cápita OTAN. Ciberataques rusos documentados. Frontera con Rusia en vigilancia permanente." },
  { a:"Rusia",          b:"Finlandia",        type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"NUEVA FRONTERA OTAN",           signal:"Finlandia ingresó OTAN 2023: 1.340 km de nueva frontera directa Rusia-OTAN. Rusia amenaza con respuesta asimétrica." },
  { a:"Rusia",          b:"Reino Unido",      type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"GUERRA DE INTELIGENCIA",        signal:"Envenenamientos Salisbury. Ciberataques rusos en infraestructura UK. Reino Unido lidera sanciones y apoyo a Ucrania." },
  { a:"Bielorrusia",    b:"Polonia",          type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"WEAPONIZACIÓN MIGRACIÓN",       signal:"Lukashenko usa migrantes como arma híbrida. Miles de intentos de cruce forzado. Valla fronteriza y estado de emergencia." },
  { a:"Bielorrusia",    b:"Ucrania",          type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"BASE OPERACIONES RUSAS",        signal:"Bielorrusia sirvió de territorio de lanzamiento invasión 2022. Tropas rusas estacionadas. Lukashenko bajo presión de Moscú." },
  { a:"EE.UU.",         b:"Venezuela",        type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"PRESIÓN GEOPOLÍTICA",           signal:"Ciclos de sanción sin cambio de régimen. Migración como instrumento. Petróleo como variable encubierta." },
  { a:"EE.UU.",         b:"Corea del Norte",  type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"AMENAZA NUCLEAR / ICBM",        signal:"DPRK prueba ICBMs con alcance CONUS. Sin diálogo diplomático activo. Cooperación militar DPRK-Rusia en armamento." },
  { a:"Colombia",       b:"Venezuela",        type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"TENSIÓN FRONTERIZA",            signal:"Guerrillas colombianas operan en Venezuela. Migración masiva venezolana desestabilizadora. Relaciones complejas." },
  { a:"Marruecos",      b:"Argelia",          type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"RIVALIDAD REGIONAL",            signal:"Frontera cerrada desde 1994. Sahara Occidental como núcleo del conflicto. Competencia por influencia en Sahel." },
  { a:"Azerbaiyán",     b:"Armenia",          type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"POST-KARABAJ INESTABLE",        signal:"Karabaj tomado por fuerza 2023. 120.000 armenios expulsados. Frontera sin demarcación. Tensión residual." },
  { a:"Etiopía",        b:"Somalia",          type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"TENSIÓN REGIONAL CUERNO",       signal:"Acuerdo Somalilandia-Etiopía desestabiliza relaciones. Al-Shabaab como actor compartido de amenaza." },
  { a:"Etiopía",        b:"Eritrea",          type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"TENSIÓN POST-TIGRAY",           signal:"Eritrea participó en guerra Tigray. Fronteras sin demarcación. Alianza táctica frágil con Addis Abeba." },
  { a:"Afganistán",     b:"Pakistán",         type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"FRONTERA DURAND — TALIBAN",     signal:"Taliban no reconoce línea Durand. Ataques TTP desde Afganistán. Pakistán cierra pasos fronterizos periódicamente." },
  { a:"Sudán",          b:"Etiopía",          type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"DISPUTA FRONTERIZA AL-FASHAGA", signal:"Fuerzas etíopes y sudanesas enfrentadas en zona agrícola fértil. Sin resolución desde 2020. Desplazamientos continuos." },
  { a:"Myanmar",        b:"India",            type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"REFUGIADOS / FRONTERA POROSA",  signal:"500.000+ refugiados Myanmar en Manipur. India construye valla fronteriza. Grupos armados operan a ambos lados." },
  { a:"Siria",          b:"Israel",           type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"ATAQUES AÉREOS ISRAELÍES",      signal:"Israel realiza ataques regulares contra posiciones iraníes en Siria. Más de 600 ataques documentados desde 2017." },
  { a:"Iraq",           b:"Irán",             type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"INFLUENCIA PROXY IRANÍ",        signal:"Milicias pro-iraníes controlan zonas de Iraq. Ataques contra bases EEUU. Gobierno iraquí entre dos presiones." },
  { a:"Yemen",          b:"Arabia Saudí",     type:"CRITICAL",  col:0xFF4060, cssType:"t-c", label:"GUERRA CIVIL / INTERVENCIÓN",   signal:"Houthis respaldados por Irán vs. coalición saudí. +150.000 muertos. Crisis humanitaria. Armisticio frágil." },
  { a:"Yemen",          b:"EE.UU.",           type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"OPERACIONES ANTIHOUTHI",        signal:"EE.UU. y UK atacan posiciones Houthi por bloqueo Mar Rojo. Houthis atacan buques comerciales y militares." },
  { a:"Hungría",        b:"Ucrania",          type:"HIGH",      col:0xFF8030, cssType:"t-h", label:"BLOQUEO POLÍTICO OTAN/UE",      signal:"Hungría bloquea ayuda UE a Ucrania. Orbán mantiene relaciones con Moscú. Tensión con aliados OTAN persistente." },

  // ══════════════════════════════════════════
  // SANCIONES ECONÓMICAS — SANCTION
  // ══════════════════════════════════════════
  { a:"EE.UU.",         b:"Rusia",            type:"SANCTION",  col:0x4499FF, cssType:"t-s", label:"SANCIONES MÁXIMAS",            signal:"+14.000 sanciones desde feb. 2022. Exclusión parcial SWIFT. Confiscación reservas. Aislamiento financiero parcial." },
  { a:"EE.UU.",         b:"Irán",             type:"SANCTION",  col:0x4499FF, cssType:"t-s", label:"MÁXIMA PRESIÓN NUCLEAR",        signal:"Sanciones petróleo, banca y tecnología. Sin JCPOA vigente. Irán enriquece uranio al 60%+. Economía bajo presión severa." },
  { a:"EE.UU.",         b:"Corea del Norte",  type:"SANCTION",  col:0x4499FF, cssType:"t-s", label:"EMBARGO TOTAL",                 signal:"Régimen de sanciones más comprehensivo del mundo. DPRK evade por canal China y criptomonedas. Sin efecto en política nuclear." },
  { a:"EE.UU.",         b:"Cuba",             type:"SANCTION",  col:0x4499FF, cssType:"t-s", label:"EMBARGO 60 AÑOS",               signal:"Embargo más largo de la historia moderna. Crisis económica aguda. Apagones masivos. Migración histórica récord 2022-23." },
  { a:"EE.UU.",         b:"Venezuela",        type:"SANCTION",  col:0x4499FF, cssType:"t-s", label:"SANCIONES PETRÓLEO",            signal:"Sanciones PDVSA limitan exportaciones. Excepciones temporales negociadas. Maduro mantiene poder a pesar del impacto." },
  { a:"EE.UU.",         b:"Myanmar",          type:"SANCTION",  col:0x4499FF, cssType:"t-s", label:"SANCIONES JUNTA MILITAR",       signal:"Sanciones tras golpe 2021 contra generales y empresas militares. Limitado impacto en junta por apoyo chino y ruso." },
  { a:"EE.UU.",         b:"China",            type:"SANCTION",  col:0x4499FF, cssType:"t-s", label:"GUERRA TECNOLÓGICA / CHIPS",    signal:"Restricciones exportación semiconductores avanzados. Lista negra Huawei. China invierte masivamente en semiconductores propios." },
  { a:"Reino Unido",    b:"Rusia",            type:"SANCTION",  col:0x4499FF, cssType:"t-s", label:"SANCIONES POST-SALISBURY",      signal:"Sanciones oligarcas y empresas rusas. Congelación activos. Coordinación con UE y EE.UU. en régimen de sanciones." },
  { a:"China",          b:"Australia",        type:"SANCTION",  col:0x4499FF, cssType:"t-s", label:"GUERRA COMERCIAL",              signal:"China impuso aranceles vino, cebada, carbón australiano tras llamada australiana a investigar COVID-19. Levantados parcialmente 2023." },
  { a:"Rusia",          b:"Alemania",         type:"SANCTION",  col:0x4499FF, cssType:"t-s", label:"CONTRA-SANCIONES ENERGÉTICAS",  signal:"Rusia cortó gas Nord Stream como respuesta a sanciones occidentales. Alemania pagó precio económico severo en industria." },

  // ══════════════════════════════════════════
  // DEPENDENCIAS ENERGÉTICAS — ENERGY
  // ══════════════════════════════════════════
  { a:"Rusia",          b:"Turquía",          type:"ENERGY",    col:0xFF9A3C, cssType:"t-e", label:"TURKSTREAM — GAS NATURAL",      signal:"Turquía importa ~45% de su gas natural de Rusia. TurkStream como hub estratégico. Ankara mantiene relación ambigua con Moscú." },
  { a:"Rusia",          b:"China",            type:"ENERGY",    col:0xFF9A3C, cssType:"t-e", label:"POWER OF SIBERIA — GAS",        signal:"Gasoducto Power of Siberia operativo. Rusia pivota exportaciones energéticas hacia China tras sanciones occidentales." },
  { a:"Arabia Saudí",   b:"China",            type:"ENERGY",    col:0xFF9A3C, cssType:"t-e", label:"PETRÓLEO — DEPENDENCIA CLAVE",  signal:"China importa ~17% de su petróleo de Arabia Saudí. Conversaciones sobre facturar en yuanes. Desafío al petrodólar." },
  { a:"Arabia Saudí",   b:"India",            type:"ENERGY",    col:0xFF9A3C, cssType:"t-e", label:"PETRÓLEO — 2º PROVEEDOR",       signal:"Arabia Saudí es segundo proveedor de petróleo de India. India compra también petróleo ruso con descuento. Diversificación activa." },
  { a:"Qatar",          b:"Alemania",         type:"ENERGY",    col:0xFF9A3C, cssType:"t-e", label:"GNL — ACUERDO EMERGENCIA",      signal:"Acuerdo GNL 2022 para compensar gas ruso. Alemania construye terminales regasificación flotantes de emergencia." },
  { a:"Noruega",        b:"Alemania",         type:"ENERGY",    col:0xFF9A3C, cssType:"t-e", label:"GAS — SUSTITUCIÓN RUSIA",       signal:"Noruega se convirtió en principal proveedor gas a Europa post-Rusia. Ingresos récord fondo soberano noruego." },
  { a:"EE.UU.",         b:"Alemania",         type:"ENERGY",    col:0xFF9A3C, cssType:"t-e", label:"GNL AMERICANO — POST-NORDSTREAM",signal:"EE.UU. mayor proveedor GNL a Europa. Interés estratégico y económico en desplazar gas ruso del mercado europeo." },
  { a:"Kazajistán",     b:"China",            type:"ENERGY",    col:0xFF9A3C, cssType:"t-e", label:"RUTA PETRÓLEO CENTRAL ASIA",    signal:"Kazajistán diversifica rutas exportación petróleo. China como destino creciente. Presión rusa sobre oleoducto CPC." },
  { a:"Azerbaiyán",     b:"Italia",           type:"ENERGY",    col:0xFF9A3C, cssType:"t-e", label:"CORREDOR GAS SUR — TAP/TANAP",  signal:"Gasoducto Trans-Adriático lleva gas azerbaiyano a Italia. Alternativa estratégica al gas ruso para Europa del sur." },
  { a:"Irán",           b:"China",            type:"ENERGY",    col:0xFF9A3C, cssType:"t-e", label:"PETRÓLEO BAJO SANCIONES",       signal:"China importa petróleo iraní bajo sanciones con descuento masivo. 90%+ exportaciones iraníes van a China. Dependencia mutua." },
  { a:"Emiratos Árabes",b:"India",            type:"ENERGY",    col:0xFF9A3C, cssType:"t-e", label:"ENERGÍA / INVERSIÓN BILATERAL", signal:"Emiratos mayor inversor árabe en India. Acuerdo comercial integral 2022. Cooperación energías renovables y petróleo." },

  // ══════════════════════════════════════════
  // ALIANZAS MILITARES — ALLIANCE
  // ══════════════════════════════════════════
  { a:"EE.UU.",         b:"Israel",           type:"ALLIANCE",  col:0x00CC66, cssType:"t-a", label:"ALIANZA MILITAR INCONDICIONAL", signal:"EE.UU. garantiza seguridad israelí. +3.800M$ anuales en ayuda militar. Veto en Consejo de Seguridad ONU." },
  { a:"EE.UU.",         b:"Japón",            type:"ALLIANCE",  col:0x00CC66, cssType:"t-a", label:"TRATADO SEGURIDAD MUTUA",       signal:"Tratado 1960. 54.000 tropas EEUU en Japón. Japón amplía capacidades ofensivas históricamente. Respuesta a DPRK y China." },
  { a:"EE.UU.",         b:"Corea del Sur",    type:"ALLIANCE",  col:0x00CC66, cssType:"t-a", label:"ALIANZA DEFENSA MUTUA",         signal:"28.500 tropas EEUU en Corea del Sur. Ejercicios conjuntos reanudados. Escudo antimisiles THAAD operativo." },
  { a:"EE.UU.",         b:"Australia",        type:"ALLIANCE",  col:0x00CC66, cssType:"t-a", label:"AUKUS — SUBMARINOS NUCLEARES",   signal:"AUKUS: EE.UU. transfiere tecnología submarino nuclear a Australia. Australia primera nación no-OTAN con esa capacidad." },
  { a:"EE.UU.",         b:"Polonia",          type:"ALLIANCE",  col:0x00CC66, cssType:"t-a", label:"FLANCO ESTE — PRESENCIA OTAN",   signal:"EE.UU. establece cuartel permanente en Polonia. Primera vez desde WWII. Mayor despliegue OTAN en flanco este." },
  { a:"EE.UU.",         b:"Reino Unido",      type:"ALLIANCE",  col:0x00CC66, cssType:"t-a", label:"RELACIÓN ESPECIAL — 5 EYES",    signal:"Alianza inteligencia Five Eyes. Cooperación nuclear y misiles. Coordinación Ucrania, Indo-Pacífico y tecnología." },
  { a:"Rusia",          b:"China",            type:"ALLIANCE",  col:0x00CC66, cssType:"t-a", label:"ASOCIACIÓN ESTRATÉGICA SIN LÍMITES",signal:"Declaración sin límites feb. 2022. Coordinación ONU. Sin alianza formal pero alineamiento geopolítico profundo anti-occidental." },
  { a:"Rusia",          b:"Bielorrusia",      type:"ALLIANCE",  col:0x00CC66, cssType:"t-a", label:"ESTADO DE LA UNIÓN",            signal:"Unión política y militar. Armas nucleares rusas en Bielorrusia. Lukashenko completamente dependiente de Moscú." },
  { a:"Rusia",          b:"Irán",             type:"ALLIANCE",  col:0x00CC66, cssType:"t-a", label:"COOPERACIÓN MILITAR PROFUNDA",   signal:"Irán suministra drones Shahed a Rusia. Rusia transfiere tecnología militar. Coordinación Siria. Eje anti-occidental." },
  { a:"China",          b:"Pakistán",         type:"ALLIANCE",  col:0x00CC66, cssType:"t-a", label:"CPEC — CORREDOR ECONÓMICO",      signal:"Corredor Económico China-Pakistán 62.000M$. Gwadar como puerto estratégico. Cooperación nuclear y militar profunda." },
  { a:"China",          b:"Irán",             type:"ALLIANCE",  col:0x00CC66, cssType:"t-a", label:"ACUERDO 25 AÑOS",               signal:"Acuerdo cooperación 2021: 400.000M$ inversión china en Irán a cambio de petróleo. Eje anti-sanciones." },
  { a:"Turquía",        b:"Azerbaiyán",       type:"ALLIANCE",  col:0x00CC66, cssType:"t-a", label:"UNA NACIÓN DOS ESTADOS",        signal:"Alianza militar, cultural y energética. Drones Bayraktar clave en victoria de Karabaj 2020. Gasoducto BTC compartido." },
  { a:"India",          b:"Rusia",            type:"ALLIANCE",  col:0x00CC66, cssType:"t-a", label:"DEFENSA HISTÓRICA",             signal:"70% arsenal militar indio de origen ruso. India compra petróleo ruso con descuento. No condenó invasión Ucrania en ONU." },
  { a:"Francia",        b:"Alemania",         type:"ALLIANCE",  col:0x00CC66, cssType:"t-a", label:"EJE FRANCO-ALEMÁN UE",          signal:"Motor de la integración europea. Coordinación defensa, energía y política exterior. Tensiones sobre estrategia Ucrania." },
  { a:"Australia",      b:"Reino Unido",      type:"ALLIANCE",  col:0x00CC66, cssType:"t-a", label:"AUKUS — PILAR INDO-PACÍFICO",    signal:"Reino Unido transfiere tecnología propulsión nuclear a Australia en AUKUS. Presencia naval en Indo-Pacífico reforzada." },

  // ══════════════════════════════════════════
  // CONFLICTOS PROXY / INFLUENCIA — PROXY
  // ══════════════════════════════════════════
  { a:"Irán",           b:"Yemen",            type:"PROXY",     col:0xCC44FF, cssType:"t-p", label:"APOYO HOUTHI",                  signal:"Irán suministra misiles antibuque, drones y tecnología a Houthis. Canal de suministro a través de Omán e Iraq." },
  { a:"Irán",           b:"Líbano",           type:"PROXY",     col:0xCC44FF, cssType:"t-p", label:"HEZBOLLAH — BRAZO ARMADO",      signal:"Irán financia y arma a Hezbollah con >700M$/año. Hezbollah como herramienta de disuasión regional contra Israel." },
  { a:"Irán",           b:"Siria",            type:"PROXY",     col:0xCC44FF, cssType:"t-p", label:"PRESENCIA IRGC EN SIRIA",       signal:"IRGC y milicias iraníes en Siria desde 2013. Israel ataca regularmente. Corredor terrestre Irán-Líbano en construcción." },
  { a:"Rusia",          b:"Siria",            type:"PROXY",     col:0xCC44FF, cssType:"t-p", label:"INTERVENCIÓN MILITAR DIRECTA",  signal:"Rusia intervino militarmente 2015. Bases Tartus y Hmeimim. Negociando permanencia con nueva administración post-Assad." },
  { a:"Rusia",          b:"Mali",             type:"PROXY",     col:0xCC44FF, cssType:"t-p", label:"WAGNER / AFRICA CORPS",        signal:"Wagner/Africa Corps desplazado tras expulsión Francia. Junta maliense depende de mercenarios rusos. Recursos minerales." },
  { a:"Rusia",          b:"Burkina Faso",     type:"PROXY",     col:0xCC44FF, cssType:"t-p", label:"WAGNER SAHEL",                  signal:"Junta Burkina expulsó fuerzas francesas. Contrató Wagner. Ataques yihadistas continúan. Control territorial reducido." },
  { a:"Rusia",          b:"Níger",            type:"PROXY",     col:0xCC44FF, cssType:"t-p", label:"GOLPE / PIVOTE RUSIA",          signal:"Golpe jul. 2023 expulsó Francia. Junta giró a Rusia y Wagner. EE.UU. perdió base drones clave en Agadez." },
  { a:"Rusia",          b:"República Centroafricana",type:"PROXY",col:0xCC44FF,cssType:"t-p",label:"WAGNER — CONTROL TOTAL",       signal:"Wagner controla seguridad del estado desde 2018. Extracción diamantes y oro. Propaganda antifrancesa masiva." },
  { a:"Francia",        b:"Mali",             type:"PROXY",     col:0xCC44FF, cssType:"t-p", label:"EXPULSIÓN POST-SAHEL",          signal:"Francia expulsada 2022 tras golpe. Retirada Barkhane. Pérdida de influencia en Sahel frente a avance ruso-Wagner." },
  { a:"Francia",        b:"Níger",            type:"PROXY",     col:0xCC44FF, cssType:"t-p", label:"EXPULSIÓN DIPLOMÁTICA",         signal:"Niger expulsó embajador francés, retiró acuerdos militares. Francia pierde último bastión Sahel. Giro geopolítico." },
  { a:"EE.UU.",         b:"Ucrania",          type:"PROXY",     col:0xCC44FF, cssType:"t-p", label:"APOYO MILITAR MASIVO",          signal:"+100.000M$ ayuda militar EEUU. Sistemas ATACMS, Abrams, Patriots. Debate continuo sobre misiles largo alcance en Rusia." },
  { a:"Turquía",        b:"Libia",            type:"PROXY",     col:0xCC44FF, cssType:"t-p", label:"INTERVENCIÓN TRIPOLITANIA",     signal:"Turquía desplegó tropas y drones en apoyo GNA Trípoli. Memorándum mar permite presencia naval en Mediterráneo." },
  { a:"Emiratos Árabes",b:"Libia",            type:"PROXY",     col:0xCC44FF, cssType:"t-p", label:"APOYO A HAFTAR / LNA",          signal:"Emiratos financia y equipa LNA de Haftar. Drones chinos Wing Loong. Contrapeso al eje Turquía-Trípoli." },
  { a:"China",          b:"RDC",              type:"PROXY",     col:0xCC44FF, cssType:"t-p", label:"INTERESES MINEROS",             signal:"China controla ~50% minería cobalto RDC. Interés en estabilidad sin intervención directa. Influencia económica como proxy." },

];


const RISK_HEX = { CRITICAL:'#FF4060', HIGH:'#FF8030', MEDIUM:'#FFB020', LOW:'#00FFC8' };
const RISK_INT = { CRITICAL:0xFF4060, HIGH:0xFF8030, MEDIUM:0xFFB020, LOW:0x00FFC8 };
const BADGE_CLS= { CRITICAL:'bc', HIGH:'bh', MEDIUM:'bm', LOW:'bl2' };
// Tipo de arco en español, con los mismos nombres que los botones de filtro.
const TIPO_ARCO_ES = { CRITICAL:'CONFLICTO', HIGH:'TENSIÓN', SANCTION:'SANCIÓN', ENERGY:'ENERGÍA', ALLIANCE:'ALIANZA', PROXY:'PROXY' };

// ── PROGRESS ──
function prog(p, m) {
  document.getElementById('ldFill').style.width = p + '%';
  document.getElementById('ldMsg').textContent  = m;
}

// ── UPDATE STATS ──
function updateStats() {
  const cnt = { CRITICAL:0, HIGH:0, MEDIUM:0, LOW:0 };
  COUNTRIES_DEDUP.forEach(c => cnt[c.risk]++);
  document.getElementById('sc').textContent = cnt.CRITICAL;
  document.getElementById('sh').textContent = cnt.HIGH;
  document.getElementById('sm').textContent = cnt.MEDIUM;
  document.getElementById('sl2').textContent = cnt.LOW;
  document.getElementById('countLabel').textContent =
    // T9: la cifra de referencia es la cobertura real del motor (201). El
    // globo dibuja hoy menos marcadores, asi que se dicen las dos: lo que
    // pinta y sobre cuantos. T23 unifica las dos tablas y esto se simplifica.
    `SEÑAL ACTIVA — ${COUNTRIES_DEDUP.length} DE ${AETHER_COVERAGE.countries} PAÍSES · ${AETHER_COVERAGE.categories} CATEGORÍAS`;
}

// ── RENDERER ──
const glCanvas  = document.getElementById('gl-canvas');
const lblCanvas = document.getElementById('lbl-canvas');
const W = innerWidth, H = innerHeight;
const renderer  = new THREE.WebGLRenderer({ canvas:glCanvas, antialias:true });
renderer.setSize(W, H);
/* T30 · Tope de 1,75 en vez de 2,5.
   Con 2,5 un movil de densidad 3 renderiza 6,25 veces los pixeles logicos; a
   partir de 1,75 la diferencia en un globo con brillos y lineas finas es
   practicamente invisible y el coste de relleno crece con el cuadrado. */
renderer.setPixelRatio(Math.min(devicePixelRatio, NIVELES_CALIDAD[nivelInicial()].densidadMax));
/** Fondo del espacio fuera de CINE (en CINE, negro de verdad). */
const FONDO_ESPACIO = 0x000508;
renderer.setClearColor(FONDO_ESPACIO, 1);
// Salida sRGB y sin tone mapping global: el AgX va dentro de los shaders
// del planeta, la atmósfera y las nubes (ver shaders-tierra.js).
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
// Con varios pases por fotograma, info se pone a cero a mano al principio
// de cada uno; si no, solo contaría el último (el pase final).
renderer.info.autoReset = false;
const scene  = new THREE.Scene();
/** Campo de visión vertical de la cámara (grados): lo usa el radio de toque de las capas. */
export const FOV_CAMARA = 42;
const camera = new THREE.PerspectiveCamera(FOV_CAMARA, W/H, 0.1, 200);
/* Distancia inicial por geometría (cine-formato.js): 2,9 en escritorio; en
   pantallas estrechas, la que deja el planeta entero a la vista (con la
   hoja inferior plegada; su alto real se mide al arrancar). */
function zInicialVista(){
  const estrecha = innerWidth < 768;
  const medir = (id, borde) => {
    const el = document.getElementById(id);
    if (!el || el.hidden) return null;
    const r = el.getBoundingClientRect();
    return r.height ? (borde === 'abajo' ? Math.max(0, innerHeight - r.top) : Math.max(0, r.bottom)) : null;
  };
  // Antes de montarse la hoja, una estimación de su alto plegada.
  const inferior = estrecha ? (medir('hoja-movil', 'abajo') ?? 96) : 0;
  return distanciaInicial({ ancho: innerWidth, alto: innerHeight, vfov: FOV_CAMARA, inferior });
}
let zInicialAuto = zInicialVista();
/** Tope del zoom hacia fuera: ZOOM_MAX, o más si la vista inicial ya está lejos. */
let zMaxVista = zoomMaximo(zInicialAuto, ZOOM_MAX);
camera.position.set(0, 0, zInicialAuto);
const lctx   = lblCanvas.getContext('2d');
/* Las etiquetas se pintan en su propio lienzo, encima del WebGL y después
   del grano, la viñeta y la aberración: salen nítidas. A la densidad del
   dispositivo (antes a 1×, borrosas en pantallas de alta densidad); se
   dibuja en píxeles CSS. */
function ajustarLienzoEtiquetas(w, h){
  const d = Math.min(devicePixelRatio || 1, 2);
  lblCanvas.width = Math.round(w * d); lblCanvas.height = Math.round(h * d);
  lctx.setTransform(d, 0, 0, d, 0, 0);
}
ajustarLienzoEtiquetas(W, H);

const globeGroup = new THREE.Group();
scene.add(globeGroup);

// ── SHADERS ──
/* El shader del planeta, el de las nubes y el de la atmósfera están en
   shaders-tierra.js. makeAtmos (tres capas de Fresnel aditivas) no se
   llamaba desde ningún sitio; la atmósfera es ahora una capa con
   dispersión de Rayleigh y Mie (crearAtmosfera, más abajo). */

/* buildTex() borrada: no se llamaba desde ningun sitio.

   Generaba la textura del mundo dibujando los paises de un topojson sobre
   un canvas de 4096x2048 con d3-geo, y devolvia una CanvasTexture. Nadie la
   invocaba: el globo usa las tres texturas WebP (dia, noche y nubes) desde
   T18. Se quedo ahi al externalizar el motor y arrastraba topojson-client al
   bundle para nada; d3 ni siquiera estaba importado en este modulo, asi que
   si alguien la hubiera llamado habria lanzado un ReferenceError.

   Esta en el historial si alguna vez hace falta: git log -- src/globe/engine.js */

// ── STARS ──
function buildStars() {
  const N=5000; const pos=new Float32Array(N*3),col=new Float32Array(N*3);
  for(let i=0;i<N;i++){
    const r=70+Math.random()*50,t=Math.random()*Math.PI*2,p=Math.acos(2*Math.random()-1);
    pos[i*3]=r*Math.sin(p)*Math.cos(t); pos[i*3+1]=r*Math.sin(p)*Math.sin(t); pos[i*3+2]=r*Math.cos(p);
    const w=Math.random();
    col[i*3]=w>.85?1.:(w>.6?.85:.7); col[i*3+1]=w>.85?.9:(w>.6?.9:.8); col[i*3+2]=w>.85?.7:1.;
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.BufferAttribute(col,3));
  estrellas = new THREE.Points(geo,new THREE.PointsMaterial({vertexColors:true,size:.09,transparent:true,opacity:.65,sizeAttenuation:true,blending:THREE.AdditiveBlending,depthWrite:false}));
  scene.add(estrellas);
}
let estrellas = null;

// ── ATMÓSFERA ──
const RADIO_ATMOSFERA = 1.045;
let atmosfera = null;
function crearAtmosfera(){
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: new THREE.Vector3(1, 0.3, 0).normalize() },
      uCentro: { value: new THREE.Vector3(0, 0, -2.9) },
      uRp: { value: 1.0 },
      uRa: { value: RADIO_ATMOSFERA },
      uMuestras: { value: NIVELES_CALIDAD[nivelInicial()].atmosfera },
      uPasosLuz: { value: NIVELES_CALIDAD[nivelInicial()].pasosLuz },
      uSol: { value: 28.0 },
      uExposicion: { value: 1.0 },
      uSobreDisco: { value: 0.1 },
    },
    vertexShader: ATMOS_VERT, fragmentShader: ATMOS_FRAG,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  atmosfera = new THREE.Mesh(new THREE.SphereGeometry(RADIO_ATMOSFERA, 96, 64), mat);
  atmosfera.renderOrder = -1;
  scene.add(atmosfera);
}

// ── GEO UTIL ──
function ll2v(lat,lng,r=1.0){
  const phi=(90-lat)*Math.PI/180, theta=(lng+180)*Math.PI/180;
  return new THREE.Vector3(-r*Math.sin(phi)*Math.cos(theta),r*Math.cos(phi),r*Math.sin(phi)*Math.sin(theta));
}

// ── STATE ──
let selectedCountry = null, activeArcIndex = -1;
/* T30: dotMeshes y pulseMeshes se quedan vacios. Eran los 211+633 objetos
   que ahora son mallas instanciadas; los arrays se conservan porque el
   export y el asa de depuracion los nombran, y vaciarlos deja constancia de
   que ya no hay mallas sueltas que recorrer. */
const dotMeshes=[], markerData=[], pulseMeshes=[], arcObjects=[];

// ── RETICLE STATE ──
const reticle = {
  active:false, x:0, y:0, alpha:0,
  r1:0, r2:0, r3:0,   // three ring radii animate inward
  scanT:0,             // coord scan 0..1
  lat:0, lng:0, color:'#00FFC8', phase:0
};


/* T30 · Los marcadores pasan a mallas instanciadas.

   Medido antes: 1.724 llamadas de dibujado, 433.656 triangulos, 1.728 hijos
   en la escena, 9 fps. Ocultando solo los marcadores el globo subia a 24 fps
   y las llamadas bajaban a 183, asi que el problema no estaba en las
   etiquetas ni en los arcos: estaba en crear SEIS MALLAS SUELTAS POR PAIS.
   Con 211 paises eso son mas de mil objetos, cada uno con su propia llamada
   de dibujado y su propia geometria.

   Ahora cada tipo de marcador es una sola InstancedMesh con 211 instancias:
   una geometria, un material, una llamada. El color por instancia va con
   setColorAt, que MeshBasicMaterial sabe usar.

   Los anillos que laten son el caso delicado: cada pais late en su propia
   fase y con su propia opacidad, y la opacidad de un material es una sola
   para todas las instancias. En vez de renunciar al efecto, la fase va como
   atributo de instancia y el latido se calcula EN EL VERTEX SHADER, que es
   donde sale gratis. Se ve igual que antes y cuesta una llamada por anillo.

   Las espigas de los paises criticos siguen siendo mallas sueltas: son pocas
   (las que esten en CRITICAL, ahora mismo ninguna) y no merece la pena. */

/** Matriz de un marcador: posicion sobre la esfera y orientacion al exterior. */
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _ARRIBA = new THREE.Vector3(0, 1, 0);
const _escala = new THREE.Vector3(1, 1, 1);

function matrizDeMarcador(pos, up, escala) {
  _q.setFromUnitVectors(_ARRIBA, up);
  _escala.set(escala, escala, escala);
  return _m4.compose(pos, _q, _escala);
}

/**
 * Anillos que laten, con la fase por instancia.
 *
 * El vertex shader escala el anillo y el fragment lo atenua, igual que hacia
 * el bucle de animacion mesh a mesh. uTime es lo unico que se actualiza por
 * fotograma: una asignacion, en vez de 633 escalas y 633 opacidades.
 */
const PULSO_VERT = `
  attribute float fase;
  attribute vec3 instanceColorA;
  uniform float uTime;
  varying vec3 vColor;
  varying float vAlpha;
  ${GLSL_JERARQUIA_VERT_DECL}
  void main(){
    float s = 1.0 + 0.65 * (sin(uTime * 1.75 + fase) * 0.5 + 0.5);
    vColor = instanceColorA;
    vAlpha = 1.0 - (s - 1.0) / 0.65;
    vec3 p = position * s;
    ${GLSL_JERARQUIA_VERT}
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
  }`;

const PULSO_FRAG = `
  uniform float uOpacidad;
  varying vec3 vColor;
  varying float vAlpha;
  ${GLSL_JERARQUIA_FRAG_DECL}
  void main(){
    gl_FragColor = vec4(vColor, uOpacidad * vAlpha * vAlfaK);
    if (uModoBrillo > 0.5) { gl_FragColor = vec4(vColor * vBrilloK * gl_FragColor.a, 1.0); }
    #include <colorspace_fragment>
  }`;

/** Los materiales de pulso, para poder actualizar uTime en el bucle. */
const materialesPulso = [];

/* ── Jerarquía de marcadores (jerarquia.js) ─────────────────────────────
   Cada malla de marcador lleva por instancia aBrillo (aportación al bloom:
   solo CRÍTICO, a la mitad) y aAlfa (opacidad del nivel y del solape). El
   tamaño sale del nivel, del zoom (escalaZoom) y de los solapes en
   pantalla; actualizarMarcadores lo recoloca cuando cambia el zoom y cada
   150 ms con los solapes. La opacidad baja además de noche y cerca del
   limbo, en el shader. */
const uniformesMarcadores = {
  uModoBrillo: { value: 0 },
  uSolDir: { value: new THREE.Vector3(1, 0.3, 0).normalize() },
};
/** [{ im, parte(c, nivel) → factor de tamaño (0 = no se dibuja) }] */
const mallasMarcador = [];
const posMarcador = [], upMarcador = [];
const espigas = [];                 // [{ m, i }]
let solapesMarcador = new Map();    // índice → PERDEDOR
let zMarcadores = -1;
let ultimoSolapes = -1e9;

function buildMarkers(){
  const n = COUNTRIES_DEDUP.length;
  if (!n) return;

  const colores = [];
  COUNTRIES_DEDUP.forEach((c) => {
    const v = ll2v(c.lat, c.lng, 1.018);
    posMarcador.push(v);
    upMarcador.push(v.clone().normalize());
    colores.push(new THREE.Color(RISK_INT[c.risk]));
    markerData.push(c);
  });

  /** InstancedMesh en los n puntos, con aBrillo y aAlfa. colorK atenúa el color (halos aditivos). */
  const instanciar = (geo, mat, parte, colorK = null) => {
    geo.setAttribute('aBrillo', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    geo.setAttribute('aAlfa', new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1), 1));
    const im = new THREE.InstancedMesh(geo, mat, n);
    if (colorK) {
      const col = new THREE.Color();
      for (let i = 0; i < n; i++) im.setColorAt(i, col.copy(colores[i]).multiplyScalar(colorK(COUNTRIES_DEDUP[i])));
      im.instanceColor.needsUpdate = true;
    }
    // Los marcadores no se mueven respecto del globo: la matriz del objeto
    // no se recalcula en cada fotograma (las de instancia, solo al cambiar).
    im.matrixAutoUpdate = false;
    globeGroup.add(im);
    mallasMarcador.push({ im, parte });
    return im;
  };
  const jer = (mat) => conJerarquia(mat, uniformesMarcadores);

  // El punto. Lo que se pulsa se busca en pantalla (paisBajoElPuntero), no
  // por raycast: el área de toque no encoge con el marcador.
  dotInstances = instanciar(
    new THREE.SphereGeometry(0.011, 8, 6),
    jer(new THREE.MeshBasicMaterial({})),
    (c, nv) => nv.escala,
    () => 1,
  );

  // Halos: solo CRÍTICO (moderado) y ALTO (tenue). Aditivos: oscurecer el
  // color es atenuarlos.
  [{ r: 0.018, op: 0.16 }, { r: 0.028, op: 0.06 }].forEach(({ r, op }) => {
    instanciar(
      new THREE.SphereGeometry(r, 8, 6),
      jer(new THREE.MeshBasicMaterial({ transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })),
      (c, nv) => (nv.halo > 0 ? nv.escala : 0),
      (c) => nivelDe(c.risk).halo,
    );
  });

  // Anillo de base: solo CRÍTICO y ALTO.
  instanciar(
    new THREE.TorusGeometry(0.02, 0.002, 6, 24),
    jer(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.55 })),
    (c, nv) => ((RANGO[c.risk] || 0) >= RANGO.HIGH ? nv.escala : 0),
    () => 1,
  );

  // Anillos que laten: NIVELES_MARCADOR[g].anillos por país (CRÍTICO 2, ALTO 1).
  const tamanos = [0.022, 0.034, 0.05];
  const opacidades = [0.48, 0.26, 0.13];
  for (let ri = 0; ri < 3; ri++) {
    const geo = new THREE.TorusGeometry(tamanos[ri], 0.0014, 6, 24);
    const fases = new Float32Array(n);
    const colorA = new Float32Array(n * 3);
    let cuantos = 0;
    COUNTRIES_DEDUP.forEach((c, i) => {
      if (ri < nivelDe(c.risk).anillos) cuantos++;
      fases[i] = (i / n) * Math.PI * 2 + ri * 1.2;
      colorA[i * 3] = colores[i].r;
      colorA[i * 3 + 1] = colores[i].g;
      colorA[i * 3 + 2] = colores[i].b;
    });
    geo.setAttribute('fase', new THREE.InstancedBufferAttribute(fases, 1));
    geo.setAttribute('instanceColorA', new THREE.InstancedBufferAttribute(colorA, 3));
    const im = instanciar(
      geo,
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 }, uOpacidad: { value: opacidades[ri] },
          uModoBrillo: uniformesMarcadores.uModoBrillo, uSolDir: uniformesMarcadores.uSolDir,
        },
        vertexShader: PULSO_VERT,
        fragmentShader: PULSO_FRAG,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      (c, nv) => (ri < nv.anillos ? nv.escala : 0),
    );
    materialesPulso.push(im.material);
    if (!cuantos) im.visible = false;
  }

  // Espigas de los paises criticos: pocas, siguen sueltas. En el pase de
  // brillo se ocultan (el bloom de CRÍTICO ya lo dan el punto y el halo).
  COUNTRIES_DEDUP.forEach((c, i) => {
    if (c.risk !== 'CRITICAL') return;
    const spike = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0004, 0.0025, 0.09, 6),
      new THREE.MeshBasicMaterial({ color: RISK_INT[c.risk], transparent: true, opacity: 0.45 }),
    );
    spike.quaternion.setFromUnitVectors(_ARRIBA, upMarcador[i]);
    globeGroup.add(spike);
    espigas.push({ m: spike, i });
  });
  actualizarMarcadores();
}

/* ── Modo CINE (cine.js) ────────────────────────────────────────────────
   Un único foco: el país (iso) o el suceso (evento, lo lee eventos-capa.js)
   del plano. Fuera de eso: sin etiquetas, retícula de selección, arcos ni
   capas en vivo (lo marcado con userData.ocultarEnCine), fondo negro de
   verdad y la gradación de CINE en el pase final. version cambia con cada
   foco, para que las capas se recoloquen. */
const cine = { activo: false, iso: null, evento: null, marca: null, version: 0 };
export function estadoCine(){ return cine; }
/*
 * Foco de CINE para los sucesos de las capas en vivo (sismos, incendios,
 * ciber), que en CINE se ocultan enteras: una marca con su halo, en la
 * forma y el color de su categoría, solo mientras dura el plano. Aporta
 * bloom (no lleva sinBrillo) y marca la máscara del pase final.
 */
const ESCALA_FOCO_VIVO = 1.8;
let focoVivo = null;
function ponerFocoVivo(m){
  if (focoVivo) {
    globeGroup.remove(focoVivo);
    focoVivo.children.forEach((o) => o.material.dispose());
    focoVivo = null;
  }
  if (!m || !Number.isFinite(m.lat) || !Number.isFinite(m.lng)) return;
  focoVivo = new THREE.Group();
  const pos = ll2v(m.lat, m.lng, 1.024);
  focoVivo.position.copy(pos);
  orientacion(pos, focoVivo.quaternion);
  focoVivo.scale.setScalar(ESCALA_FOCO_VIVO);
  const marca = new THREE.Mesh(geometria(m.forma), new THREE.MeshBasicMaterial({ color: m.color }));
  const halo = new THREE.Mesh(geometria(m.forma, true), materialHalo());
  halo.material.color.set(m.color);
  marca.renderOrder = halo.renderOrder = 4;
  focoVivo.add(halo, marca);
  focoVivo.userData.focoCine = true;
  globeGroup.add(focoVivo);
}
export function fijarCine(activo, { iso = null, evento = null, marca = null } = {}){
  const antes = cine.activo;
  cine.activo = !!activo;
  cine.iso = cine.activo ? iso : null;
  cine.evento = cine.activo ? evento : null;
  cine.marca = cine.activo ? marca : null;
  ponerFocoVivo(cine.marca);
  cine.version++;
  if (antes !== cine.activo) renderer.setClearColor(cine.activo ? 0x000000 : FONDO_ESPACIO, 1);
  if (!cine.activo) restaurarTrasCine();
  if (posMarcador.length) actualizarMarcadores();
}
/** Oculta en CINE lo marcado con userData.ocultarEnCine (se llama cada fotograma: las capas rehacen sus mallas). */
function ocultarEnCine(){
  globeGroup.children.forEach((o) => {
    if (!o.userData.ocultarEnCine) return;
    if (!('visibleAntesCine' in o.userData)) o.userData.visibleAntesCine = o.visible;
    o.visible = false;
  });
}
function restaurarTrasCine(){
  globeGroup.children.forEach((o) => {
    if (!('visibleAntesCine' in o.userData)) return;
    o.visible = o.userData.visibleAntesCine;
    delete o.userData.visibleAntesCine;
  });
}

/** Tamaño y opacidad de cada instancia, según nivel, zoom y solapes. */
function actualizarMarcadores(){
  const z = camera.position.z;
  zMarcadores = z;
  const kz = escalaZoom(z);
  const bajo = alfaBajo(z);
  const n = posMarcador.length;
  for (const { im, parte } of mallasMarcador) {
    const alfa = im.geometry.attributes.aAlfa, brillo = im.geometry.attributes.aBrillo;
    for (let i = 0; i < n; i++) {
      const c = COUNTRIES_DEDUP[i];
      // En CINE: el foco completo, el resto al mínimo; sin solapes.
      const nv = cine.activo ? (cine.iso === c.iso ? FOCO_CINE : RESTO_CINE) : nivelDe(c.risk);
      const sol = cine.activo ? null : solapesMarcador.get(i);
      const a = nv.alfa * (c.risk === 'LOW' && !cine.activo ? bajo : 1) * (sol ? sol.alfa : 1);
      const k = a > 0.01 ? parte(c, nv) * kz * (sol ? sol.escala : 1) : 0;
      im.setMatrixAt(i, matrizDeMarcador(posMarcador[i], upMarcador[i], k));
      alfa.array[i] = a;
      brillo.array[i] = nv.bloom;
    }
    im.instanceMatrix.needsUpdate = true;
    alfa.needsUpdate = true;
    brillo.needsUpdate = true;
  }
  const ke = NIVELES_MARCADOR.CRITICAL.escala * kz;
  for (const { m, i } of espigas) {
    m.visible = !cine.activo || COUNTRIES_DEDUP[i].iso === cine.iso;
    m.scale.setScalar(ke);
    m.position.copy(posMarcador[i]).addScaledVector(upMarcador[i], 0.045 * ke);
  }
}

/** Solapes en pantalla: el de menor gravedad se reduce y se atenúa. */
function recalcularSolapes(){
  const z = camera.position.z, kz = escalaZoom(z), bajo = alfaBajo(z);
  const pxPorUnidad = innerHeight / (2 * Math.max(0.05, z - 1) * Math.tan(camera.fov * Math.PI / 360));
  const items = [];
  COUNTRIES_DEDUP.forEach((c, i) => {
    if (c.risk === 'LOW' && bajo <= 0) return;
    const sc = w2s(posMarcador[i]); if (!sc) return;
    const nv = nivelDe(c.risk);
    const radio = (nv.halo > 0 ? 0.018 : 0.011) * nv.escala * kz;
    items.push({ id: i, x: sc.x, y: sc.y, r: radio * pxPorUnidad, rango: RANGO[c.risk] || 0 });
  });
  solapesMarcador = resolverSolapes(items);
}

// ── BUILD ARCS ──
// ── PARÁMETROS VISUALES POR TIPO ──
const ARC_CFG = {
  // type       : { convoy, speedBase, speedJitter, particleSize, lineOpacity, glowOpacity, trailLen, height }
  'CRITICAL'    : { convoy:7,  speedBase:0.52, speedJitter:0.18, pSize:0.0065, lineOp:0.82, glowOp:0.28, trail:14, h:1.62 },
  'HIGH'        : { convoy:5,  speedBase:0.36, speedJitter:0.14, pSize:0.0055, lineOp:0.65, glowOp:0.20, trail:11, h:1.55 },
  'SANCTION'    : { convoy:3,  speedBase:0.18, speedJitter:0.08, pSize:0.0045, lineOp:0.50, glowOp:0.14, trail:8,  h:1.48 },
  'ENERGY'      : { convoy:4,  speedBase:0.22, speedJitter:0.10, pSize:0.0050, lineOp:0.55, glowOp:0.16, trail:10, h:1.50 },
  'ALLIANCE'    : { convoy:4,  speedBase:0.20, speedJitter:0.09, pSize:0.0048, lineOp:0.52, glowOp:0.15, trail:9,  h:1.50 },
  'PROXY'       : { convoy:5,  speedBase:0.30, speedJitter:0.12, pSize:0.0052, lineOp:0.58, glowOp:0.18, trail:12, h:1.52 },
};
const ARC_CFG_DEFAULT = { convoy:3, speedBase:0.22, speedJitter:0.10, pSize:0.0045, lineOp:0.45, glowOp:0.12, trail:8, h:1.48 };

/* Pulsos que recorren los arcos. En vez de añadir mallas (el globo está
   cerca del tope de objetos de tests/rendimiento.mjs), la propia línea
   lleva su posición a lo largo del arco (aT, de 0 a 1) y el fragment
   shader la ilumina donde pasa el pulso. Todas comparten programa
   (customProgramCacheKey) y el reloj (uPulsoT); cada arco, su velocidad
   y su desfase. */
const relojPulsos = { value: 0 };
function conPulso(mat, velocidad, desfase){
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uPulsoT = relojPulsos;
    sh.uniforms.uPulsoVel = { value: velocidad };
    sh.uniforms.uPulsoDesfase = { value: desfase };
    sh.vertexShader = 'attribute float aT;\nvarying float vT;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vT = aT;');
    sh.fragmentShader = 'uniform float uPulsoT;\nuniform float uPulsoVel;\nuniform float uPulsoDesfase;\nvarying float vT;\n' + sh.fragmentShader
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );',
        'float fasePulso = fract(uPulsoT * uPulsoVel + uPulsoDesfase);\n'
        + '  float dPulso = vT - fasePulso;\n'
        + '  float pulso = exp(-dPulso * dPulso * 1400.0);\n'
        + '  vec4 diffuseColor = vec4( diffuse * (1.0 + 1.6 * pulso), min(1.0, opacity * (1.0 + 2.2 * pulso)) );');
  };
  mat.customProgramCacheKey = () => 'arco-pulso';
  return mat;
}

function buildArcs(){
  TENSION_ARCS.forEach((arc,idx)=>{
    const from = COUNTRIES_DEDUP.find(c=>c.iso===isoDeExtremo(arc.a));
    const to   = COUNTRIES_DEDUP.find(c=>c.iso===isoDeExtremo(arc.b));
    if(!from||!to) return;

    const cfg = ARC_CFG[arc.type] || ARC_CFG_DEFAULT;

    const v1  = ll2v(from.lat,from.lng,1.02);
    const v2  = ll2v(to.lat,  to.lng,  1.02);
    const mid = v1.clone().add(v2).normalize().multiplyScalar(cfg.h + 0.02*((idx%4)*.25));
    const curve = new THREE.QuadraticBezierCurve3(v1,mid,v2);
    const pts   = curve.getPoints(140);

    const makeLine = (opacity) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pts.flatMap(p=>[p.x,p.y,p.z])),3));
      geo.setAttribute('aT',new THREE.BufferAttribute(new Float32Array(pts.map((_p,i)=>i/(pts.length-1))),1));
      geo.setDrawRange(0,0);
      const mat = conPulso(new THREE.LineBasicMaterial({color:arc.col,transparent:true,opacity,blending:THREE.AdditiveBlending,depthWrite:false}),
        0.18 + cfg.speedBase * 0.4, (idx * 0.618) % 1);
      const line = new THREE.Line(geo,mat); line.visible=false; line.userData.ocultarEnCine = true; globeGroup.add(line); return line;
    };
    const line = makeLine(0);
    const glow = makeLine(0);

    // ── CONVOY PARTICLES — tamaño y cantidad según tipo ──
    const convoy = [];
    for(let i=0;i<cfg.convoy;i++){
      const pSize = cfg.pSize + Math.random()*0.002;
      const pGeo  = new THREE.SphereGeometry(pSize, 6, 6);
      const pMat  = new THREE.MeshBasicMaterial({color:arc.col,transparent:true,opacity:0,blending:THREE.AdditiveBlending});
      const pMesh = new THREE.Mesh(pGeo, pMat);
      pMesh.visible = false;
      pMesh.userData.ocultarEnCine = true;
      globeGroup.add(pMesh);
      convoy.push({
        mesh:  pMesh,
        t:     i / cfg.convoy,
        speed: cfg.speedBase + Math.random() * cfg.speedJitter,
        trail: [],
        trailLen: cfg.trail + Math.floor(Math.random()*4),
        // ARCOS BIDIRECCIONALES: CRITICAL y PROXY van en ambas direcciones
        dir:   (arc.type==='CRITICAL'||arc.type==='PROXY') && i%2===1 ? -1 : 1
      });
    }

    arcObjects.push({ line, glow, convoy, curve, pts, data:arc, cfg, progress:0, targetProgress:0, animating:false });
  });
}


let activationTimers = [];
function clearTimers(){ activationTimers.forEach(clearTimeout); activationTimers=[]; }

function deactivateAllArcs(){
  clearTimers();
  arcObjects.forEach(ao=>{
    ao.targetProgress=0;
    ao.line.material.opacity=0; ao.glow.material.opacity=0;
    ao.convoy.forEach(p=>{ p.mesh.material.opacity=0; p.mesh.visible=false; });
  });
}

/* T23 · Los arcos siguen nombrando a los paises como lo hacian ("Rusia",
   "EE.UU."), porque es texto editorial y es lo que se muestra. Lo que ya no
   se puede hacer es emparejarlos por ese nombre con la lista de paises: los
   nombres vienen ahora del Banco Mundial y no coinciden ("Federacion de
   Rusia"). El emparejamiento pasa por el ISO3. */
function isoDeExtremo(nombre){ return ISO_DE_ARCO[nombre] || null; }
function arcoToca(arc, iso){ return isoDeExtremo(arc.a)===iso || isoDeExtremo(arc.b)===iso; }

function activateArcsForCountry(iso){
  deactivateAllArcs();
  arcObjects.filter(ao=>arcoToca(ao.data, iso)).forEach((ao,i)=>{
    const t=setTimeout(()=>{
      ao.line.visible=true; ao.glow.visible=true;
      ao.animating=true; ao.progress=0;
      ao.line.geometry.setDrawRange(0,0); ao.glow.geometry.setDrawRange(0,0);
      ao.targetProgress=1;
      ao.convoy.forEach(p=>{ p.mesh.visible=true; p.trail=[]; });
    }, i*160);
    activationTimers.push(t);
  });
}

/* T12/T13: aqui habia una primera definicion de updateArcs(dt).
   Mas abajo se declaraba otra con el mismo nombre, que por hoisting es la
   que gana en tiempo de ejecucion, asi que esta nunca llegaba a usarse.
   En un modulo ES dos declaraciones con el mismo nombre son un error de
   sintaxis, de modo que la migracion la ha destapado. Se conserva la que
   gana hoy, que es la que aplica la intensidad del dashboard. */


// ── SCREEN PROJECTION ──
function w2s(localPos){
  const wPos=localPos.clone().applyMatrix4(globeGroup.matrixWorld);
  const gC=new THREE.Vector3().applyMatrix4(globeGroup.matrixWorld);
  const n=wPos.clone().sub(gC).normalize();
  const tc2=camera.position.clone().sub(gC).normalize();
  const f=n.dot(tc2); if(f<.1) return null;
  const p=wPos.clone().project(camera);
  return{x:(p.x*.5+.5)*innerWidth,y:(-p.y*.5+.5)*innerHeight,f};
}

// ── DRAW RETICLE ──
function drawReticle(dt){
  if(!reticle.active || cine.activo) return;
  // find screen pos of selected country
  const c = COUNTRIES_DEDUP.find(x=>x.iso===selectedCountry);
  if(!c) return;
  const sc = w2s(ll2v(c.lat,c.lng,1.025));
  if(!sc){ reticle.alpha=Math.max(0,reticle.alpha-dt*3); }
  else {
    reticle.x = sc.x; reticle.y = sc.y;
    reticle.alpha = Math.min(1, reticle.alpha + dt*4);
  }
  reticle.phase += dt;
  reticle.scanT = Math.min(1, reticle.scanT + dt*1.2);

  const x=reticle.x, y=reticle.y, a=reticle.alpha, col=reticle.color;

  // animate rings inward from 60→28, 42→18, 26→10
  const R1 = 28 + (1-reticle.scanT)*32;
  const R2 = 18 + (1-reticle.scanT)*24;
  const R3 = 10 + (1-reticle.scanT)*16;

  lctx.save();

  // outer ring
  lctx.beginPath(); lctx.arc(x,y,R1,0,Math.PI*2);
  lctx.strokeStyle=col; lctx.lineWidth=0.8; lctx.globalAlpha=a*0.5; lctx.stroke();

  // rotating dashes on outer ring
  lctx.save();
  lctx.translate(x,y); lctx.rotate(reticle.phase*0.8);
  for(let i=0;i<8;i++){
    const ang=i*Math.PI/4;
    lctx.beginPath();
    lctx.arc(0,0,R1, ang, ang+0.25);
    lctx.strokeStyle=col; lctx.lineWidth=2; lctx.globalAlpha=a*0.9; lctx.stroke();
  }
  lctx.restore();

  // mid ring
  lctx.beginPath(); lctx.arc(x,y,R2,0,Math.PI*2);
  lctx.strokeStyle=col; lctx.lineWidth=0.6; lctx.globalAlpha=a*0.35; lctx.stroke();

  // inner ring
  lctx.beginPath(); lctx.arc(x,y,R3,0,Math.PI*2);
  lctx.strokeStyle=col; lctx.lineWidth=1.2; lctx.globalAlpha=a*0.7; lctx.stroke();

  // crosshair lines
  const CH=R1+10;
  [[1,0],[- 1,0],[0,1],[0,-1]].forEach(([dx,dy])=>{
    lctx.beginPath();
    lctx.moveTo(x+dx*(R3+3), y+dy*(R3+3));
    lctx.lineTo(x+dx*CH, y+dy*CH);
    lctx.strokeStyle=col; lctx.lineWidth=0.8; lctx.globalAlpha=a*0.55; lctx.stroke();
  });

  // corner brackets at outer ring
  const BS=10, BR=R1;
  [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([sx,sy])=>{
    const bx=x+sx*BR*0.707, by=y+sy*BR*0.707;
    lctx.beginPath(); lctx.moveTo(bx, by+sy*BS); lctx.lineTo(bx,by); lctx.lineTo(bx+sx*BS,by);
    lctx.strokeStyle=col; lctx.lineWidth=1.5; lctx.globalAlpha=a*0.9; lctx.stroke();
  });

  // center dot
  lctx.beginPath(); lctx.arc(x,y,2,0,Math.PI*2);
  lctx.fillStyle=col; lctx.globalAlpha=a; lctx.fill();

  // scanning coords text
  if(reticle.scanT>0.3){
    const progress = (reticle.scanT-0.3)/0.7;
    const latStr  = c.lat>0?c.lat.toFixed(2)+'°N':Math.abs(c.lat).toFixed(2)+'°S';
    const lngStr  = c.lng>0?c.lng.toFixed(2)+'°E':Math.abs(c.lng).toFixed(2)+'°O';
    const fullStr = latStr+'  '+lngStr;
    const shown   = fullStr.slice(0, Math.floor(progress*fullStr.length));
    lctx.font='8px "Space Mono",monospace';
    lctx.fillStyle=col; lctx.globalAlpha=a*0.8;
    lctx.fillText(shown, x+R1+8, y+4);
    // risk level tag
    if(progress>0.6){
      lctx.fillText(ETIQUETA_NIVEL.get(c.risk) || c.risk, x+R1+8, y+16);
    }
  }

  lctx.restore();
}

// ── DRAW ARC TRAILS ──
function drawArcTrails(){
  arcObjects.forEach(ao=>{
    if(ao.progress<.08) return;
    ao.convoy.forEach(p=>{
      if(p.trail.length<2) return;
      for(let i=1;i<p.trail.length;i++){
        const pa=p.trail[i-1], pb=p.trail[i];
        const pa2d=w2s(pa), pb2d=w2s(pb);
        if(!pa2d||!pb2d) continue;
        const t=i/p.trail.length;
        const hexCol='#'+ao.data.col.toString(16).padStart(6,'0');
        lctx.beginPath();
        lctx.moveTo(pa2d.x,pa2d.y); lctx.lineTo(pb2d.x,pb2d.y);
        lctx.strokeStyle=hexCol;
        lctx.lineWidth=1.5*t;
        lctx.globalAlpha=t*ao.progress*0.6*Math.min(pa2d.f,pb2d.f);
        lctx.stroke();
      }
      lctx.globalAlpha=1;
    });
  });
}

/* Etiquetas visibles (etiquetas.js): se recalculan como mucho cada 150 ms,
   con histéresis; entre medias solo se recolocan. */
let etiquetasVisibles = new Set();
let ultimoCalculoEtiquetas = -1e9;
const anchoEtiqueta = new Map();
const posEtiqueta = COUNTRIES_DEDUP.map((c) => ll2v(c.lat, c.lng, 1.025));
/** Etiquetas candidatas: gravedades que llevan etiqueta siempre (las demás, al pasar el ratón o pulsar). */
const GRAVEDAD_CON_ETIQUETA = new Set(['CRITICAL', 'HIGH']);
function paisBajoRaton(){
  if (isDrag || Math.abs(mouse.x) > 1 || Math.abs(mouse.y) > 1) return null;
  const mx = (mouse.x * .5 + .5) * innerWidth, my = (-mouse.y * .5 + .5) * innerHeight;
  let mejor = null, dMin = 14;
  COUNTRIES_DEDUP.forEach((c, i) => {
    const sc = w2s(posEtiqueta[i]); if (!sc) return;
    const d = Math.hypot(sc.x - mx, sc.y - my);
    if (d < dMin) { dMin = d; mejor = c.iso; }
  });
  return mejor;
}
function recalcularEtiquetas(){
  const fijas = new Set();
  if (selectedCountry) fijas.add(selectedCountry);
  const bajo = paisBajoRaton();
  if (bajo) fijas.add(bajo);
  const cands = [];
  lctx.font = '8px "Space Mono",monospace';
  COUNTRIES_DEDUP.forEach((c, i) => {
    if (!GRAVEDAD_CON_ETIQUETA.has(c.risk) && !fijas.has(c.iso)) return;
    const sc = w2s(posEtiqueta[i]); if (!sc || sc.f < .2) return;
    const nombre = c.name.toUpperCase();
    if (!anchoEtiqueta.has(nombre)) anchoEtiqueta.set(nombre, lctx.measureText(nombre).width);
    cands.push({ id: c.iso, x: sc.x + 13, y: sc.y - 17, w: anchoEtiqueta.get(nombre), h: 10,
                 prioridad: prioridadEtiqueta(c.risk, c.score) });
  });
  etiquetasVisibles = elegirEtiquetas(cands, { max: maxEtiquetas(camera.position.z), previas: etiquetasVisibles, fijas });
}

/** Capas que pintan en el lienzo de etiquetas (los grupos de eventos). */
const pintoresEtiquetas = [];
export function registerLabelPainter(fn){ if (typeof fn === 'function') pintoresEtiquetas.push(fn); }

function drawLabels(){
  lctx.clearRect(0,0,innerWidth,innerHeight);
  // En CINE no hay etiquetas ni rastros: un único foco. Las capas siguen
  // recibiendo la llamada (recolocan sus marcadores) y no pintan nada.
  if (cine.activo) {
    for (const pintar of pintoresEtiquetas) { try { pintar(lctx, w2s); } catch (_e) { /* nada */ } }
    return;
  }

  // draw arc trails first (behind labels)
  drawArcTrails();

  const ahora = performance.now();
  if (ahora - ultimoCalculoEtiquetas >= INTERVALO_ETIQUETAS_MS) { ultimoCalculoEtiquetas = ahora; recalcularEtiquetas(); }
  for (const pintar of pintoresEtiquetas) {
    try { pintar(lctx, w2s); } catch (_e) { /* una capa rota no debe tumbar las etiquetas */ }
  }

  COUNTRIES_DEDUP.forEach((c, i)=>{
    if (!etiquetasVisibles.has(c.iso)) return;
    const sc=w2s(posEtiqueta[i]); if(!sc) return;
    const a=Math.min(1,(sc.f-.1)/.35);
    const col=RISK_HEX[c.risk];
    const isSel=c.iso===selectedCountry;
    if(isSel){
      lctx.beginPath(); lctx.arc(sc.x,sc.y,9,0,Math.PI*2);
      lctx.strokeStyle=col; lctx.lineWidth=1; lctx.globalAlpha=a*.35; lctx.stroke();
    }
    lctx.beginPath(); lctx.arc(sc.x,sc.y,2.2,0,Math.PI*2);
    lctx.fillStyle=col; lctx.globalAlpha=a*.9; lctx.fill();
    lctx.beginPath(); lctx.moveTo(sc.x,sc.y); lctx.lineTo(sc.x+10,sc.y-8);
    lctx.strokeStyle=col; lctx.lineWidth=.6; lctx.globalAlpha=a*.32; lctx.stroke();
    lctx.font=isSel?'bold 8.5px "Space Mono",monospace':'8px "Space Mono",monospace';
    lctx.fillStyle=col; lctx.globalAlpha=isSel?a:a*.68;
    lctx.fillText(c.name.toUpperCase(),sc.x+13,sc.y-9);
    lctx.globalAlpha=1;
  });
}

// ── PANEL ──
function showPanel(c){
  // Fase de cámara: el globo vuela hasta el país. Se acerca un poco si
  // está lejos, sin alejar a quien ya ha hecho zoom.
  if (c && Number.isFinite(c.lat) && Number.isFinite(c.lng)) {
    flyTo(c.lat, c.lng, Math.max(ZOOM_MIN, Math.min(camera.position.z, 2.5)));
  }
  showPanelBase(c);
  for (const hook of afterShowPanelHooks) {
    try { hook(c); } catch (err) { console.warn('AETHER Globe: hook de panel fallido:', err); }
  }
}

function showPanelBase(c){
  // Al abrir el primer país se guarda si los arcos globales estaban
  // visibles; al pasar de un país a otro, se conserva lo guardado.
  if(!document.getElementById('panel').classList.contains('open')) globalAntesDePanel = globalArcMode;
  selectedCountry=c.iso;
  // activate reticle
  reticle.active=true; reticle.scanT=0; reticle.alpha=0;
  reticle.lat=c.lat; reticle.lng=c.lng;
  reticle.color=RISK_HEX[c.risk];
  document.getElementById('pName').textContent=c.name;
  document.getElementById('pBadge').textContent=ETIQUETA_NIVEL.get(c.risk) || c.risk;
  document.getElementById('pBadge').className='pb '+BADGE_CLS[c.risk];
  document.getElementById('pCat').textContent='// '+c.cat;
  document.getElementById('pSig').textContent=c.signal;
  const lat=c.lat>0?c.lat.toFixed(2)+'°N':Math.abs(c.lat).toFixed(2)+'°S';
  const lng=c.lng>0?c.lng.toFixed(2)+'°E':Math.abs(c.lng).toFixed(2)+'°O';
  document.getElementById('pCoords').textContent=lat+'   '+lng;
  const related=TENSION_ARCS.filter(a=>arcoToca(a, c.iso));
  const sec=document.getElementById('arcSection'), lst=document.getElementById('arcList');
  lst.replaceChildren(); activeArcIndex=-1;
  if(related.length>0){
    sec.hidden=false;
    related.forEach((arc,i)=>{
      const other=isoDeExtremo(arc.a)===c.iso?arc.b:arc.a;
      const row=document.createElement('div'); row.className='arc-row';

      const head=document.createElement('div');
      head.className='arc-head';

      const name=document.createElement('span');
      name.className='arc-name';
      name.textContent=`↔ ${other.toUpperCase()}`;

      const type=document.createElement('span');
      type.className=`arc-type ${arc.cssType}`;
      type.textContent=TIPO_ARCO_ES[arc.type]||arc.type;

      const label=document.createElement('div');
      label.className='arc-label';
      label.textContent=arc.label;

      const sig=document.createElement('div');
      sig.className='arc-sig';
      sig.textContent=arc.signal;

      head.appendChild(name);
      head.appendChild(type);
      row.appendChild(head);
      row.appendChild(label);
      row.appendChild(sig);

      row.addEventListener('click',()=>{
        document.querySelectorAll('.arc-row').forEach(r=>r.classList.remove('active'));
        if(activeArcIndex===i) activeArcIndex=-1;
        else { row.classList.add('active'); activeArcIndex=i; }
      });
      lst.appendChild(row);
    });
  } else { sec.hidden=true; }
  document.getElementById('panel').classList.add('open');
  // Desactivar modo global cuando se selecciona un país.
  globalArcMode = false;
  document.querySelector('.arc-fbtn[data-type="GLOBAL"]')?.classList.remove('active');
  activateArcsForCountry(c.iso);
}

function closePanel(){
  document.getElementById('panel').classList.remove('open');
  deactivateAllArcs(); selectedCountry=null;
  reticle.active=false; reticle.alpha=0;
  // Volver a como estaba antes de abrir el país: si el usuario no había
  // pedido los arcos, se quedan ocultos.
  globalArcMode = globalAntesDePanel;
  actualizarEstadoArcos();
  if(globalArcMode) setTimeout(showGlobalArcs, 200);
}
document.getElementById('pClose').addEventListener('click', closePanel);
window.addEventListener('keydown', e=>{ if(e.key==='Escape') closePanel(); });

// ── CLOCK ──
setInterval(()=>{
  const n=new Date();
  document.getElementById('clock').textContent=
    [n.getUTCHours(),n.getUTCMinutes(),n.getUTCSeconds()].map(v=>String(v).padStart(2,'0')).join(':')+' UTC';
},1000);

// ── INTERACTION ──
const mouse=new THREE.Vector2(-9,-9);
/* T30 · La malla instanciada de los puntos, que es lo que se puede pulsar.
   Antes dotMeshes era un array de 211 mallas y el raycast las recorria una a
   una; ahora es un solo objeto y el raycast devuelve el instanceId. */
let dotInstances = null;

const raycaster=new THREE.Raycaster();
let isDrag=false, autoRot=true, prevX=0, prevY=0;
let rotY=0.4, rotX=0.15, tRotY=0.4, tRotX=0.15;
let resumeTimer=null, didDrag=false;

/* ── Fase de cámara · inercia, zoom amortiguado y vuelos ─────────────────
   El arrastre ya se suavizaba (rot persigue a tRot); ahora además deja
   inercia al soltar: la velocidad de los últimos movimientos se sigue
   aplicando y se amortigua. El zoom va a un objetivo (zObjetivo) y la
   cámara lo alcanza con amortiguación, dentro de ZOOM_MIN–ZOOM_MAX. */
let zObjetivo = zInicialAuto;
const inercia = { x: 0, y: 0 };      // radianes por fotograma de 60 Hz
let ultimoArrastre = 0;
let vuelo = null;                     // { plan, t0, alTerminar }
/* Vuelo entre planos de CINE (cine-vuelo.js): mientras dura, el globo se
   orienta con una matriz completa (con giro y alabeo), no con rotX/rotY. */
let vueloCine = null;                 // { plan, t0, alProgreso, alTerminar }
const matrizVuelo = new THREE.Matrix4();
const recortarX = (x) => Math.max(-ROT_X_MAX, Math.min(ROT_X_MAX, x));
const recortarZ = (z) => Math.max(ZOOM_MIN, Math.min(zMaxVista, z));

const consultaMovimiento = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
/** prefers-reduced-motion: sin intro, sin vuelos (salto directo), sin CINE automático, sin grano. */
export function sinMovimiento(){ return !!(consultaMovimiento && consultaMovimiento.matches); }

function arrastrar(dx, dy){
  tRotY += dx;
  tRotX = recortarX(tRotX + dy);
  const ahora = performance.now();
  const dt = Math.max(8, Math.min(100, ahora - ultimoArrastre));
  ultimoArrastre = ahora;
  inercia.y = inercia.y * 0.4 + (dx * 16.7 / dt) * 0.6;
  inercia.x = inercia.x * 0.4 + (dy * 16.7 / dt) * 0.6;
}
function soltar(){
  // Si el dedo o el ratón se pararon antes de soltar, no hay inercia.
  if (performance.now() - ultimoArrastre > 90 || sinMovimiento()) { inercia.x = 0; inercia.y = 0; }
  const tope = 0.06;
  inercia.x = Math.max(-tope, Math.min(tope, inercia.x));
  inercia.y = Math.max(-tope, Math.min(tope, inercia.y));
}

/** Corta el vuelo en curso (si lo hay) donde esté. */
export function cancelarVuelo(){
  if (!vuelo && !vueloCine) return;
  // Un vuelo de CINE cortado deja el globo mirando al mismo punto, con el
  // norte arriba (rotX/rotY ya son sus equivalentes) y dentro de los topes.
  if (vueloCine) rotX = recortarX(rotX);
  vuelo = null; vueloCine = null;
  tRotX = rotX; tRotY = rotY; zObjetivo = camera.position.z;
}

/**
 * Vuelo entre planos de CINE: un solo movimiento continuo por el círculo
 * máximo, con la altura en arco, alabeo ligero y el «arriba» girando suave
 * (cine-vuelo.js). Sale con la velocidad de la deriva del plano que acaba
 * (velIni, {rotY, z} por ms) y entra con la del siguiente (velFin).
 * alProgreso(u, s) se llama cada fotograma; alTerminar, al llegar. Con
 * prefers-reduced-motion no hay vuelo: salto directo.
 */
export function volarCine(fin, { velIni = null, velFin = null, alProgreso = null, alTerminar = null } = {}){
  vuelo = null; vueloCine = null;
  autoRot = false; clearTimeout(resumeTimer);
  inercia.x = 0; inercia.y = 0;
  const destino = { rotX: recortarX(fin.rotX), rotY: desenrollar(fin.rotY, rotY), z: Math.max(ZOOM_MIN, Math.min(20, fin.z)) };
  if (sinMovimiento()) {
    rotX = tRotX = destino.rotX; rotY = tRotY = destino.rotY;
    camera.position.z = zObjetivo = destino.z;
    if (alProgreso) alProgreso(1, 1);
    if (alTerminar) alTerminar();
    return 0;
  }
  // Pico del vuelo: en escritorio el de siempre; fuera, por geometría (cine-formato.js).
  const pico = formatoVista(innerWidth, innerHeight, FOV_CAMARA).zPico;
  const plan = crearVueloCine({ rotX, rotY, z: camera.position.z }, destino, { velIni, velFin, pico: pico ?? undefined });
  vueloCine = { plan, t0: performance.now(), alProgreso, alTerminar };
  return plan.duracion;
}

/**
 * Vuela hasta (lat, lon) por el círculo máximo, alejándose a mitad de
 * camino, con easing cúbico y 1,2–2,5 s según la distancia (camara.js).
 * Cualquier interacción lo cancela. Con prefers-reduced-motion, salta.
 */
export function flyTo(lat, lon, distancia, { alTerminar } = {}){
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
  vuelo = null; vueloCine = null;
  const z = recortarZ(Number.isFinite(distancia) ? distancia : camera.position.z);
  autoRot = false; clearTimeout(resumeTimer);
  inercia.x = 0; inercia.y = 0;
  if (sinMovimiento()) {
    const plan = crearVuelo({ rotX, rotY, z: camera.position.z }, { lat, lon, z }, zMaxVista);
    const fin = plan.en(1);
    rotX = tRotX = fin.rotX; rotY = tRotY = fin.rotY;
    camera.position.z = zObjetivo = fin.z;
    if (alTerminar) alTerminar();
    return;
  }
  const plan = crearVuelo({ rotX, rotY, z: camera.position.z }, { lat, lon, z }, zMaxVista);
  vuelo = { plan, t0: performance.now(), alTerminar };
}

/** Estado de la cámara, para la intro y el modo CINE. */
/**
 * Píxel (CSS) en que se ve el punto (lat, lng) de la superficie, y si está
 * en la cara visible. Para colocar el panel de incidencia junto al marcador.
 */
const _pPantalla = new THREE.Vector3(), _nPantalla = new THREE.Vector3();
export function aPantalla(lat, lng, r = 1.02){
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  globeGroup.updateMatrixWorld();
  _pPantalla.copy(ll2v(lat, lng, r)).applyMatrix4(globeGroup.matrixWorld);
  _nPantalla.copy(_pPantalla).normalize();
  const delante = _nPantalla.dot(_pPantalla.clone().sub(camera.position).multiplyScalar(-1).normalize()) > 0.05;
  _pPantalla.project(camera);
  return { x: (_pPantalla.x + 1) / 2 * innerWidth, y: (1 - _pPantalla.y) / 2 * innerHeight, delante };
}
export function estadoCamara(){
  return { rotX, rotY, z: camera.position.z, volando: !!vuelo || !!vueloCine, autoRot };
}
/** Coloca el globo sin transición (la intro puede pasar de ZOOM_MAX). */
export function fijarCamara({ rotX: x, rotY: y, z } = {}){
  if (Number.isFinite(x)) { rotX = tRotX = x; }
  if (Number.isFinite(y)) { rotY = tRotY = y; }
  if (Number.isFinite(z)) { camera.position.z = zObjetivo = Math.max(ZOOM_MIN, Math.min(20, z)); }
}
/** Órbita lenta del modo CINE: gira el objetivo sin cancelar nada. */
export function orbitar(dRotY, dZ = 0){
  tRotY += dRotY;
  if (dZ) zObjetivo = recortarZ(zObjetivo + dZ);
}
export function setAutoRotate(v){ autoRot = !!v; }
/** Desfase del sol (radianes) sobre su giro de 120 s; la intro lo usa para el amanecer. */
let solDesfase = 0;
/** Ángulo del sol fijado desde el diagnóstico (capturas comparables), o null. */
let solFijo = null;
/** Giro de las nubes fijado desde el diagnóstico (capturas comparables), o null. */
let nubesFijo = null;
export function fijarSolDesfase(r){ solDesfase = Number.isFinite(r) ? r : 0; }
/** Opacidad de la retícula holográfica: 1 normal; el modo CINE la baja casi a 0. */
let reticula = 1;
export function fijarReticula(v){
  reticula = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
  if (globeMat) globeMat.uniforms.uReticula.value = reticula;
}

window.addEventListener('mousemove',e=>{
  mouse.x=(e.clientX/innerWidth)*2-1;
  mouse.y=-(e.clientY/innerHeight)*2+1;
  if(isDrag){
    const dx=e.clientX-prevX, dy=e.clientY-prevY;
    if(Math.abs(dx)+Math.abs(dy)>2) didDrag=true;
    arrastrar(dx*.005, dy*.005);
    prevX=e.clientX; prevY=e.clientY;
    if(arcTooltip){ arcTooltip.classList.remove('show'); tooltipActive=false; }
  } else {
    /* T30 · El raycast ya no se hace aqui.
       mousemove se dispara hasta cientos de veces por segundo, y cada
       disparo lanzaba un raycast contra las 211 mallas de los puntos. Ahora
       solo se apunta que hay que comprobarlo, y el bucle de animacion lo
       hace UNA VEZ por fotograma, que es tantas veces como se puede llegar a
       ver el resultado. */
    hayQueRaycast = true;
    if(typeof updateArcTooltip==='function') updateArcTooltip(e);
  }
});
window.addEventListener('mousedown',e=>{
  cancelarVuelo();
  inercia.x = 0; inercia.y = 0;
  isDrag=true; didDrag=false; autoRot=false; prevX=e.clientX; prevY=e.clientY; ultimoArrastre=performance.now(); clearTimeout(resumeTimer);
});
window.addEventListener('mouseup',()=>{
  if (isDrag) soltar();
  isDrag=false; resumeTimer=setTimeout(()=>{ autoRot=true; },2800);
});
window.addEventListener('wheel',e=>{
  cancelarVuelo();
  zObjetivo = recortarZ(zObjetivo + e.deltaY*.003);
},{passive:true});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Shift' || e.key === 'Control' || e.key === 'Alt' || e.key === 'Meta') return;
  cancelarVuelo();
});
window.addEventListener('click',e=>{
  if(didDrag) return;
  // Los clics sobre paneles y botones no son clics en el globo.
  if(e.target && e.target.closest && e.target.closest('button, a, #panel, #ev-ficha, #arc-controls, #desktop-hotspots')) return;
  raycaster.setFromCamera(mouse,camera);
  // Las capas extra (eventos) van por delante de los países: están encima.
  const capa = capaBajoElPuntero();
  if(capa){ capa.capa.abrir(capa.item, e); return; }
  const idx = paisBajoElPuntero();
  if(idx >= 0) showPanel(markerData[idx]);
});

/* T30 · El pais que esta bajo el puntero, o -1.
   Con InstancedMesh el raycast devuelve instanceId, que es directamente el
   indice del pais en COUNTRIES_DEDUP y en markerData. */
function paisBajoElPuntero(){
  if(!dotInstances || Math.abs(mouse.x) > 1 || Math.abs(mouse.y) > 1) return -1;
  // Jerarquía: los puntos pequeños se pulsan igual que los grandes. Se
  // busca el marcador más cercano en pantalla a menos de TOQUE_PX.
  const mx = (mouse.x * .5 + .5) * innerWidth, my = (-mouse.y * .5 + .5) * innerHeight;
  let mejor = -1, dMin = TOQUE_PX;
  for (let i = 0; i < posMarcador.length; i++) {
    const sc = w2s(posMarcador[i]); if (!sc) continue;
    const d = Math.hypot(sc.x - mx, sc.y - my);
    if (d < dMin) { dMin = d; mejor = i; }
  }
  return mejor;
}

let hayQueRaycast = false;

/* Capas que se pueden pulsar además de los países (los eventos de Signal).
   Cada una da `tocar(raycaster)`, que devuelve lo que hay bajo el puntero o
   null, y `abrir(item, evento)`. */
const capasPulsables = [];
function capaBajoElPuntero(){
  for (const capa of capasPulsables) {
    try {
      const item = capa.tocar(raycaster);
      if (item != null) return { capa, item };
    } catch (_e) { /* una capa rota no debe bloquear los países */ }
  }
  return null;
}

// ── ANIMATE ──
let globeMat, nubesMat = null, nubesMalla = null;
const clock3=new THREE.Timer();
// El sol gira despacio: una vuelta cada 120 s (más solDesfase, ver intro).
const sunDir = new THREE.Vector3(1, 0.3, 0).normalize();

/** Pase de render alternativo, o null para el render normal (ver animate). */
let renderPass = null;

/* ── Calidad ──────────────────────────────────────────────────────────────
   Arranca en «medio». Durante los primeros 3 s se guardan las duraciones de
   fotograma y se elige el nivel (calidad.js: mediana, descartando los
   primeros); después se mide en ventanas de 2 s y se ajusta con
   histéresis. ?calidad=alto|medio|bajo lo fija (pruebas y capturas). */
const calidadForzada = (() => {
  try { const q = new URLSearchParams(location.search).get('calidad'); return NIVELES_CALIDAD[q] ? q : null; }
  catch (_e) { return null; }
})();
const calidad = {
  nombre: calidadForzada || nivelInicial(),
  forzada: calidadForzada,
  movil: esMovil({ ancho: Math.min(innerWidth, innerHeight) < 500 ? 500 : innerWidth,
    punteroGrueso: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches }),
  muestras: [], sumaMs: 0, elegida: !!calidadForzada,
  ventana: { n: 0, ms: 0 }, estado: null,
  fpsInicial: null, cambios: [],
};
let postRoto = false;
let post = null;
let vista = 0;
/** Modo de vista (modo-vista.js): 0 normal, 1 FLIR, 2 nocturna. */
export function fijarVista(n){ vista = n | 0; }

function nivelActual(){
  const n = NIVELES_CALIDAD[calidad.nombre];
  // Sin coma flotante de 16 bits no hay bloom (UnrealBloomPass la usa).
  return post && !post.hdr ? { ...n, bloom: false } : n;
}

function medirCalidad(dtMs){
  if (calidad.forzada || !(dtMs > 0) || dtMs > 1000) return;
  if (!calidad.elegida) {
    calidad.muestras.push(dtMs);
    calidad.sumaMs += dtMs;
    if (calidad.sumaMs >= 3000) {
      calidad.elegida = true;
      const med = calidad.muestras.slice(10).sort((a, b) => a - b);
      calidad.fpsInicial = med.length ? Math.round(1000 / med[med.length >> 1]) : null;
      aplicarCalidad(elegirCalidad(calidad.muestras, { movil: calidad.movil }), 'medida inicial');
      calidad.estado = { nivel: calidad.nombre, lentas: 0, rapidas: 0, techo: calidad.movil ? 'medio' : 'alto' };
    }
    return;
  }
  calidad.ventana.n += 1;
  calidad.ventana.ms += dtMs;
  if (calidad.ventana.ms >= 2000) {
    const fps = calidad.ventana.n * 1000 / calidad.ventana.ms;
    calidad.ventana = { n: 0, ms: 0 };
    calidad.estado = ajustarCalidad({ ...calidad.estado, nivel: calidad.nombre }, fps, { movil: calidad.movil });
    if (calidad.estado.nivel !== calidad.nombre) aplicarCalidad(calidad.estado.nivel, `ajuste (${fps.toFixed(0)} fps)`);
  }
}

const texturas = { dia: {}, noche: {}, nubes: {}, agua: null };
const cargadorTex = new THREE.TextureLoader();
function cargarTex(url, srgb){
  return new Promise((res, rej) => {
    cargadorTex.load(url, (t) => {
      // 8 basta para el globo visto de lado; 16 cuesta más sin verse.
      t.anisotropy = calidad.nombre === 'bajo' ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      // La longitud da la vuelta: el filtrado en el borde (u = 0 / 1) mezcla
      // con el borde opuesto, y las nubes se desplazan en u sin fract (el
      // salto de fract hacía que la GPU bajara al mip más pequeño en una
      // línea).
      t.wrapS = THREE.RepeatWrapping;
      res(t);
    }, undefined, rej);
  });
}
const URL_TEX = {
  dia: { '4k': earthDayUrl, '2k': earthDay2kUrl },
  noche: { '4k': earthNightUrl, '2k': earthNight2kUrl },
  nubes: { hd: earthCloudsUrl, '1k': earthClouds1kUrl },
};
/** Pone las texturas del nivel; las que faltan se cargan y entran al llegar. */
async function texturasDeNivel(n){
  if (!globeMat) return;
  const poner = async (tipo, res, alCargar) => {
    texturasEnVuelo++;
    try {
      if (!texturas[tipo][res]) texturas[tipo][res] = await cargarTex(URL_TEX[tipo][res], true);
      if (calidad.nombre && NIVELES_CALIDAD[calidad.nombre] === n) alCargar(texturas[tipo][res]);
    } catch (err) { console.warn('AETHER Globe: textura no disponible', tipo, res, err); }
    finally { texturasEnVuelo--; }
  };
  await Promise.all([
    poner('dia', n.texturas, (t) => { globeMat.uniforms.uTex.value = t; }),
    poner('noche', n.texturas, (t) => { globeMat.uniforms.uTexNight.value = t; }),
    nubesMat ? poner('nubes', n.nubes, (t) => { nubesMat.uniforms.uNubes.value = t; globeMat.uniforms.uNubes.value = t; }) : null,
  ]);
}

function aplicarCalidad(nombre, motivo){
  if (!NIVELES_CALIDAD[nombre]) return;
  const cambia = nombre !== calidad.nombre;
  calidad.nombre = nombre;
  if (cambia || motivo) calidad.cambios.push({ nivel: nombre, motivo: motivo || '', t: Math.round(performance.now()) });
  const n = NIVELES_CALIDAD[nombre];
  renderer.setPixelRatio(Math.min(devicePixelRatio, n.densidadMax));
  renderer.setSize(innerWidth, innerHeight);
  // Filtrado anisótropo: en bajo, ninguno (en software es caro).
  const aniso = nombre === 'bajo' ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
  for (const grupo of [texturas.dia, texturas.noche, texturas.nubes]) {
    for (const t of Object.values(grupo)) if (t && t.anisotropy !== aniso) { t.anisotropy = aniso; t.needsUpdate = true; }
  }
  // Variante barata del shader del planeta en el nivel bajo.
  if (globeMat) {
    const baja = nombre === 'bajo';
    if (!!globeMat.defines.CALIDAD_BAJA !== baja) {
      if (baja) globeMat.defines.CALIDAD_BAJA = 1; else delete globeMat.defines.CALIDAD_BAJA;
      globeMat.needsUpdate = true;
    }
  }
  if (atmosfera) {
    // En bajo no hay capa de atmósfera: el shader del planeta pinta un
    // borde de Fresnel barato (en un equipo sin GPU la capa marchada
    // costaba casi un fotograma de cada cuatro).
    atmosfera.visible = nombre !== 'bajo';
    atmosfera.material.uniforms.uMuestras.value = n.atmosfera;
    atmosfera.material.uniforms.uPasosLuz.value = n.pasosLuz;
  }
  texturasDeNivel(n);
}

/* Un shader que no compila no lanza: three lo registra y pinta en negro.
   Se engancha aquí para soltar el post-proceso y bajar a «bajo», que es el
   render directo de siempre. */
renderer.debug.onShaderError = (gl, programa, vs, fs) => {
  console.warn('AETHER Globe: un shader no compila; se vuelve al render directo.',
    gl.getProgramInfoLog(programa), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs));
  postRoto = true;
  calidad.forzada = 'bajo';
  aplicarCalidad('bajo', 'shader con error');
};

function crearPost(){
  if (post || postRoto) return;
  try {
    const hdr = admiteHDR(renderer);
    post = crearPostproceso(renderer, { glslVista: GLSL_VISTA, hdr });
  } catch (err) {
    console.warn('AETHER Globe: sin post-proceso:', err);
    postRoto = true;
  }
}

function renderDirecto(){
  renderer.setRenderTarget(null);
  renderer.render(scene, camera);
}

/**
 * Un fotograma del globo.
 *
 * T14: antes se reencolaba con requestAnimationFrame(animate) desde dentro,
 * asi que el bucle no se podia parar: solo se podia dejar que el navegador
 * dejara de llamarlo. Ahora lo gobierna renderer.setAnimationLoop(), que
 * admite setAnimationLoop(null) para soltarlo de verdad cuando la pestana
 * deja de verse.
 */
/** Fotogramas pintados y texturas en vuelo: para que las e2e esperen por estado. */
let fotogramas = 0, texturasEnVuelo = 0;
function animate(marca){
  fotogramas++;
  renderer.info.reset();
  for (const hook of beforeFrameHooks) {
    try { hook(); } catch (err) { /* un hook no debe tumbar el bucle */ }
  }
  clock3.update(marca);
  const dt = Math.min(clock3.getDelta(), 0.25), t = clock3.getElapsed();
  medirCalidad(dt * 1000);
  const f60 = dt * 60;
  const sa = solFijo !== null ? solFijo : t * (Math.PI * 2 / 120) + solDesfase;
  sunDir.set(Math.cos(sa), 0.28, Math.sin(sa)).normalize();
  const nubesRot = nubesFijo !== null ? nubesFijo : t * 0.004;
  if(globeMat) {
    globeMat.uniforms.uTime.value=t;
    globeMat.uniforms.uSunDir.value.copy(sunDir);
    globeMat.uniforms.uNubesRot.value = nubesRot;
  }
  if (nubesMalla) { nubesMalla.rotation.y = nubesRot; nubesMat.uniforms.uSunDir.value.copy(sunDir); }
  uniformesMarcadores.uSolDir.value.copy(sunDir);
  if (atmosfera) {
    atmosfera.material.uniforms.uSunDir.value.copy(sunDir);
    atmosfera.material.uniforms.uCentro.value.set(0, 0, -camera.position.z);
  }

  if (vuelo) {
    const u = (performance.now() - vuelo.t0) / vuelo.plan.duracion;
    const e = vuelo.plan.en(Math.min(1, u));
    rotX = tRotX = e.rotX; rotY = tRotY = e.rotY;
    camera.position.z = zObjetivo = e.z;
    if (u >= 1) { const fin = vuelo.alTerminar; vuelo = null; if (fin) fin(); }
  } else if (vueloCine) {
    const v = vueloCine;
    const u = Math.min(1, (performance.now() - v.t0) / v.plan.duracion);
    const e = v.plan.en(u);
    rotX = tRotX = e.rotX; rotY = tRotY = e.rotY;
    camera.position.z = zObjetivo = e.z;
    const m = e.m;
    matrizVuelo.set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1);
    globeGroup.quaternion.setFromRotationMatrix(matrizVuelo);
    if (u >= 1) vueloCine = null;
    if (v.alProgreso) { try { v.alProgreso(u, e.s); } catch (_e) { /* el vuelo sigue */ } }
    if (u >= 1 && v.alTerminar) v.alTerminar();
  } else {
    // Sin giro automático con un país abierto: se queda de frente.
    if(autoRot && !selectedCountry) tRotY += .00065 * f60;
    if(!isDrag && (Math.abs(inercia.x) + Math.abs(inercia.y) > 1e-5)){
      tRotY += inercia.y * f60;
      tRotX = recortarX(tRotX + inercia.x * f60);
      const am = Math.pow(0.93, f60);
      inercia.x *= am; inercia.y *= am;
    }
    const k = 1 - Math.pow(1 - .055, f60);
    rotY += (tRotY - rotY) * k; rotX += (tRotX - rotX) * k;
    const kz = 1 - Math.pow(0.86, f60);
    camera.position.z += (zObjetivo - camera.position.z) * kz;
  }
  // Fuera del vuelo de CINE, Euler XYZ sin giro (el vuelo deja rotation.z).
  if (!vueloCine) globeGroup.rotation.set(rotX, rotY, 0);
  /* T30 · El latido de los anillos lo calcula el shader con la fase de cada
     instancia. Aqui solo se mueve el reloj: tres asignaciones por fotograma
     en vez de 633 escalas y 633 opacidades. */
  for(const mat of materialesPulso) mat.uniforms.uTime.value = t;
  relojPulsos.value = t;

  /* T30 · Un raycast por fotograma como maximo, y solo si el puntero se ha
     movido desde el ultimo. */
  if(hayQueRaycast){
    hayQueRaycast = false;
    raycaster.setFromCamera(mouse,camera);
    document.body.style.cursor = (capaBajoElPuntero() || paisBajoElPuntero() >= 0) ? 'pointer' : 'crosshair';
  }
  updateArcs(dt);
  if (posMarcador.length) {
    const ahoraM = performance.now();
    if (ahoraM - ultimoSolapes >= INTERVALO_ETIQUETAS_MS) { ultimoSolapes = ahoraM; recalcularSolapes(); actualizarMarcadores(); }
    else if (Math.abs(camera.position.z - zMarcadores) > 0.002) actualizarMarcadores();
  }
  drawLabels();
  drawReticle(dt);
  if (cine.activo) ocultarEnCine();
  if (focoVivo) focoVivo.children[0].material.opacity = 0.45 + 0.2 * Math.sin(performance.now() / 420);

  const nivel = nivelActual();
  if(renderPass){
    // Pase externo (setRenderPass). Si falla, se suelta.
    try { renderPass(renderer, scene, camera, t); }
    catch (err) { console.warn('AETHER Globe: pase externo desactivado:', err); renderPass = null; renderDirecto(); }
    return;
  }
  if ((nivel.post || vista > 0) && !postRoto) crearPost();
  if (post && !postRoto && (nivel.post || vista > 0)) {
    // Si el post-proceso falla, se suelta y se vuelve al render directo en
    // este mismo fotograma, como hacía el modo de vista.
    try {
      post.render({ escena: scene, camara: camera, t, nivel, modo: vista, sinMovimiento: sinMovimiento(),
        brillo: {
          ocultar: [estrellas, atmosfera, nubesMalla, ...espigas.map((e) => e.m),
            // Marcadores de las capas en vivo (sismos, incendios, ciber):
            // fuera del bloom, que es solo para los CRÍTICOS.
            ...globeGroup.children.filter((o) => o.userData.sinBrillo)],
          globeMat, marcas: uniformesMarcadores.uModoBrillo,
        },
        // CINE: gradación propia; desenfoque de profundidad solo en alto.
        // radio: el del disco del globo en pantalla, en fracción del alto.
        cine: cine.activo ? {
          dof: calidad.nombre === 'alto',
          radio: (1 / Math.sqrt(Math.max(1.0001, camera.position.z ** 2 - 1))) / (2 * Math.tan(camera.fov * Math.PI / 360)),
        } : null });
    } catch (err) {
      console.warn('AETHER Globe: post-proceso desactivado:', err);
      postRoto = true;
      renderDirecto();
    }
  } else {
    renderDirecto();
  }
}

// ── INIT ──
async function init(){
  prog(5,'Inicializando motor 3D...');
  updateStats();
  buildStars();
  crearAtmosfera();
  prog(18,'Cargando texturas NASA Blue Marble...');

  // T16: texturas autoalojadas (antes venían de unpkg.com). Fase de imagen:
  // dos resoluciones, 4k para el nivel alto y 2k para medio y bajo; se
  // carga la del nivel de arranque y la otra solo si el nivel cambia.
  const n0 = NIVELES_CALIDAD[calidad.nombre];
  const negro = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  negro.needsUpdate = true;
  let texDay, texNight, texClouds = null, texAgua = negro;
  try {
    prog(30, 'Descargando textura diurna NASA...');
    texDay = texturas.dia[n0.texturas] = await cargarTex(URL_TEX.dia[n0.texturas], true);
    prog(50, 'Descargando textura nocturna NASA...');
    texNight = texturas.noche[n0.texturas] = await cargarTex(URL_TEX.noche[n0.texturas], true);
    prog(62, 'Descargando capa de nubes...');
    try { texClouds = texturas.nubes[n0.nubes] = await cargarTex(URL_TEX.nubes[n0.nubes], true); }
    catch(e){ texClouds = null; console.warn('AETHER Globe: no se pudo cargar la textura de nubes', e); }
    try { texAgua = texturas.agua = await cargarTex(earthWaterUrl, false); }
    catch(e){ console.warn('AETHER Globe: sin máscara de agua; sin reflejo del sol', e); }
  } catch(e){
    // Fallback: procedural canvas texture
    prog(45, 'Fallback: textura procedural...');
    const fc=document.createElement('canvas'); fc.width=2048; fc.height=1024;
    const fx=fc.getContext('2d'); fx.fillStyle='#001418'; fx.fillRect(0,0,2048,1024);
    texDay   = new THREE.CanvasTexture(fc);
    texDay.colorSpace = THREE.SRGBColorSpace;
    texNight = texDay;
    texClouds = null;
  }
  prog(65,'Compilando shaders Day/Night...');
  globeMat=new THREE.ShaderMaterial({
    uniforms:{
      uTex:        { value: texDay },
      uTexNight:   { value: texNight },
      uAgua:       { value: texAgua },
      uNubes:      { value: texClouds || negro },
      uHayNubes:   { value: texClouds ? 1 : 0 },
      uSunDir:     { value: sunDir.clone() },
      uTime:       { value: 0 },
      uNubesRot:   { value: 0 },
      uExposicion: { value: 1.35 },
      uLuces:      { value: 1.0 },
      uModoBrillo: { value: 0 },
      uReticula:   { value: reticula },
    },
    vertexShader:TIERRA_VERT, fragmentShader:TIERRA_FRAG, transparent:false,
    defines: calidad.nombre === 'bajo' ? { CALIDAD_BAJA: 1 } : {},
  });
  const globe=new THREE.Mesh(new THREE.SphereGeometry(1.,128,128),globeMat);
  globeGroup.add(globe);

  // Nubes: una esfera algo mayor, iluminada por el sol, que deriva despacio.
  // El planeta lee la misma textura con el mismo giro para su sombra.
  if(texClouds){
    nubesMat = new THREE.ShaderMaterial({
      uniforms: {
        uNubes: { value: texClouds },
        uSunDir: { value: sunDir.clone() },
        uExposicion: { value: 1.35 },
        uOpacidad: { value: 0.5 },
      },
      vertexShader: NUBES_VERT, fragmentShader: NUBES_FRAG,
      transparent: true, depthWrite: false,
    });
    nubesMalla = new THREE.Mesh(new THREE.SphereGeometry(1.008, 64, 64), nubesMat);
    nubesMalla.userData.isCloud = true;
    globeGroup.add(nubesMalla);
  }

  prog(88,'Posicionando marcadores de riesgo...');
  buildMarkers();
  prog(93,'Construyendo red de tensiones...');
  buildArcs();
  prog(100,'Sistema TAU’RI en línea.');
  if (calidadForzada) aplicarCalidad(calidadForzada, 'forzada por la URL');
  setTimeout(()=>{
    document.getElementById('loading').classList.add('fade');
    setTimeout(()=>{ document.getElementById('loading').style.display='none'; },900);
    startRenderLoop();
    for (const fn of alArrancar) { try { fn(); } catch (err) { console.warn('AETHER Globe: arranque', err); } }
  },600);
}
/** Funciones que corren cuando el globo empieza a pintarse (la intro). */
const alArrancar = [];
export function registerOnStart(fn){ if (typeof fn === 'function') alArrancar.push(fn); }
/* Al arrancar (antes que la intro, que parte de aquí), con la hoja ya
   montada: la distancia inicial con su alto real. Y al girar o
   redimensionar, si nadie ha tocado el zoom, la de la vista nueva. */
function reajustarZInicial(alArrancarAhora){
  const previa = zInicialAuto;
  zInicialAuto = zInicialVista();
  zMaxVista = zoomMaximo(zInicialAuto, ZOOM_MAX);
  if (vuelo || vueloCine || document.body.classList.contains('modo-cine')) return;
  if (Math.abs(zObjetivo - previa) > 0.01) { zObjetivo = recortarZ(zObjetivo); return; }
  if (alArrancarAhora) camera.position.z = zObjetivo = zInicialAuto;
  else zObjetivo = zInicialAuto;
}
alArrancar.push(() => reajustarZInicial(true));

window.addEventListener('resize',()=>{
  const w=innerWidth,h=innerHeight;
  camera.aspect=w/h; camera.updateProjectionMatrix();
  reajustarZInicial(false);
  // Los destinos del post-proceso se ajustan solos al tamaño del lienzo.
  renderer.setSize(w,h);
  ajustarLienzoEtiquetas(w, h);
});

// ══════════════════════════════════════════════════
//  NIVEL 3 — INTERACTIVIDAD AVANZADA
// ══════════════════════════════════════════════════

// ── Estado global modo arcos ──
/* Los arcos empiezan OCULTOS. Con los 92 a la vez el globo se veía
   saturado nada más abrirlo; ahora los muestra el usuario con GLOBAL o con
   un tipo, y los de un país salen al abrir su panel. */
let globalArcMode   = false;
/** Si los arcos globales estaban visibles antes de abrir un país. */
let globalAntesDePanel = false;
let currentArcFilter = null;   // null = todos los tipos
const TYPE_COLORS = {
  CRITICAL:'#FF4060', HIGH:'#FF8030', SANCTION:'#4499FF',
  ENERGY:'#FF9A3C', ALLIANCE:'#00CC66', PROXY:'#CC44FF'
};

// ── Filtro por tipo ──
function setArcFilter(type){
  currentArcFilter = (type === 'ALL') ? null : type;
  // Reactivar globalArcMode: filtrar siempre implica mostrar arcos globalmente
  globalArcMode = true;
  document.querySelectorAll('.arc-fbtn[data-type]').forEach(b=>{
    b.classList.remove('active');
    b.style.fontWeight = '';
  });
  // GLOBAL se mantiene activo (es el modo, no el filtro)
  document.querySelector('.arc-fbtn[data-type="GLOBAL"]')?.classList.add('active');
  const target = type === 'ALL'
    ? document.querySelector('.arc-fbtn[data-type="ALL"]')
    : document.querySelector(`.arc-fbtn[data-type="${type}"]`);
  if(target) target.classList.add('active');
  actualizarEstadoArcos();
  showGlobalArcs();
}

/** Botón GLOBAL y rótulo del bloque, al día con el modo. */
function actualizarEstadoArcos(){
  document.querySelector('.arc-fbtn[data-type="GLOBAL"]')?.classList.toggle('active', globalArcMode);
  const rotulo = document.querySelector('#arc-controls .arc-ctrl-label');
  if(rotulo) rotulo.textContent = globalArcMode
    ? '// CONEXIONES · VISIBLES'
    : '// CONEXIONES · OCULTAS';
  if(!globalArcMode){
    document.querySelectorAll('.arc-fbtn[data-type]:not([data-type="GLOBAL"])').forEach(b=>b.classList.remove('active'));
  }
}

// ── Modo global: todos los arcos visibles ──
function toggleGlobalMode(){
  globalArcMode = !globalArcMode;
  const btn = document.querySelector('.arc-fbtn[data-type="GLOBAL"]');
  if(btn) btn.classList.toggle('active', globalArcMode);
  actualizarEstadoArcos();
  if(globalArcMode){
    // Cerrar panel si estaba abierto en modo país
    if(document.getElementById('panel').classList.contains('open')){
      document.getElementById('panel').classList.remove('open');
      selectedCountry = null; reticle.active = false; reticle.alpha = 0;
    }
    showGlobalArcs();
  } else {
    deactivateAllArcs();
  }
}

function showGlobalArcs(){
  if (globalArcsStrategy) { globalArcsStrategy(); return; }
  deactivateAllArcs();
  const filtered = arcObjects.filter(ao =>
    !currentArcFilter || ao.data.type === currentArcFilter
  );
  filtered.forEach((ao, i) => {
    const t = setTimeout(() => {
      ao.line.visible = true; ao.glow.visible = true;
      ao.animating = true; ao.progress = 0;
      ao.line.geometry.setDrawRange(0,0); ao.glow.geometry.setDrawRange(0,0);
      ao.targetProgress = 1;
      ao.convoy.forEach(p => { p.mesh.visible = true; p.trail = []; });
    }, i * 28); // delay escalonado corto para no saturar
    activationTimers.push(t);
  });
}

// ── Intensidad dinámica desde localStorage (bridge con dashboard) ──
function applyDashboardIntensity(){
  try {
    // T7: a traves del contrato, que valida el esquema antes de devolverlo.
    // AETHER_STORAGE.get devuelve el valor ya parseado y validado.
    const data = AETHER_STORAGE.get('aether_globe_scores', null);
    if(!data || !data.scores || Date.now() - data.ts > 30*60*1000) return;
    const scores = data.scores; // { geo: 72, eco: 55, ... }
    // Mapeo: score alto = mayor opacidad y velocidad para arcos relacionados
    // Usamos geo como señal principal de intensidad geopolítica
    const geoScore = scores.geo || 50;
    const intensity = Math.max(0.5, Math.min(1.8, geoScore / 50)); // 0.5–1.8x
    arcObjects.forEach(ao => {
      const cfg = ao.cfg || ARC_CFG_DEFAULT;
      ao._intensityMult = intensity;
    });
  } catch(e){}
}

// Aplica la intensidad que publica el dashboard en el bucle de animacion.
// (Antes habia aqui un `const _origUpdateArcs = updateArcs;` que, por
//  hoisting, apuntaba a esta misma funcion y no se usaba en ninguna parte.)
function updateArcs(dt){
  arcObjects.forEach(ao=>{
    if(!ao.animating && ao.progress===0) return;
    if(ao.progress < ao.targetProgress) ao.progress=Math.min(ao.targetProgress,ao.progress+dt*1.8);
    else if(ao.progress > ao.targetProgress){
      ao.progress=Math.max(ao.targetProgress,ao.progress-dt*2.5);
      if(ao.progress===0){
        ao.line.visible=false; ao.glow.visible=false;
        ao.convoy.forEach(p=>{ p.mesh.visible=false; }); ao.animating=false; return;
      }
    }
    const count=Math.floor(ao.progress*ao.pts.length);
    ao.line.geometry.setDrawRange(0,count); ao.glow.geometry.setDrawRange(0,count);
    const cfg = ao.cfg || ARC_CFG_DEFAULT;
    const mult = ao._intensityMult || 1.0;
    ao.line.material.opacity = Math.min(0.95, ao.progress * cfg.lineOp * mult);
    ao.glow.material.opacity = Math.min(0.45, ao.progress * cfg.glowOp * mult);
    if(ao.progress>.08){
      ao.convoy.forEach(p=>{
        p.t = p.dir===1
          ? (p.t + dt * p.speed * mult) % 1.0
          : ((p.t - dt * p.speed * mult) + 1.0) % 1.0;
        const tCapped = p.dir===1
          ? Math.min(p.t, ao.progress)
          : Math.max(p.t, 1.0 - ao.progress);
        const pos = ao.curve.getPoint(tCapped);
        p.trail.push(pos.clone());
        if(p.trail.length>p.trailLen) p.trail.shift();
        p.mesh.position.copy(pos);
        p.mesh.material.opacity = Math.sin(tCapped*Math.PI)*ao.progress*.9;
      });
    }
  });
}

// ── Tooltip en hover sobre arcos ──
const arcTooltip    = document.getElementById('arc-tooltip');
const ttType        = document.getElementById('tt-type');
const ttCountries   = document.getElementById('tt-countries');
const ttLabel       = document.getElementById('tt-label');
const ttSignal      = document.getElementById('tt-signal');
let   tooltipActive = false;

function updateArcTooltip(e){
  // Project all arc curves to screen and find closest to mouse
  if(!arcObjects.length) return;
  const mx = e.clientX, my = e.clientY;
  let best = null, bestDist = 28; // px threshold

  arcObjects.forEach(ao => {
    if(!ao.line.visible || ao.progress < 0.1) return;
    // Sample N points along the curve
    const steps = 18;
    for(let s=0; s<=steps; s++){
      const tp = (s/steps) * ao.progress;
      const p3 = ao.curve.getPoint(tp);
      // Project to screen
      const wPos = p3.clone().applyMatrix4(globeGroup.matrixWorld);
      const proj = wPos.clone().project(camera);
      const sx = (proj.x * 0.5 + 0.5) * innerWidth;
      const sy = (-proj.y * 0.5 + 0.5) * innerHeight;
      // Skip if behind globe
      const gC = new THREE.Vector3().applyMatrix4(globeGroup.matrixWorld);
      const n = wPos.clone().sub(gC).normalize();
      const tc2 = camera.position.clone().sub(gC).normalize();
      if(n.dot(tc2) < 0.05) continue;
      const d = Math.hypot(mx - sx, my - sy);
      if(d < bestDist){ bestDist = d; best = ao; }
    }
  });

  if(best){
    const col = TYPE_COLORS[best.data.type] || '#00FFC8';
    arcTooltip.style.setProperty('--tt-col', col);
    ttType.textContent      = best.data.type;
    ttCountries.textContent = `${best.data.a.toUpperCase()}  ↔  ${best.data.b.toUpperCase()}`;
    ttLabel.textContent     = best.data.label;
    ttSignal.textContent    = best.data.signal;
    arcTooltip.style.left   = (mx + 16) + 'px';
    arcTooltip.style.top    = (my - 10) + 'px';
    // Ajuste borde pantalla
    if(mx + 280 > innerWidth)  arcTooltip.style.left = (mx - 274) + 'px';
    if(my + 160 > innerHeight) arcTooltip.style.top  = (my - 140) + 'px';
    arcTooltip.classList.add('show');
    tooltipActive = true;
    document.body.style.cursor = 'crosshair';
  } else if(tooltipActive){
    arcTooltip.classList.remove('show');
    tooltipActive = false;
  }
}



// ══════════════════════════════════════════════════
//  NIVEL 4 — DATOS DINÁMICOS
// ══════════════════════════════════════════════════

// ── Bridge con SIGNAL: leer alertas desde localStorage ──
// El módulo SIGNAL guarda en 'aether_signal_events' un array de eventos
// con { country, type, severity, label, signal, ts }
// Aquí los leemos y creamos arcos temporales adicionales
let dynamicArcObjects = [];

function syncSignalEvents(){
  try {
    const events = AETHER_STORAGE.get('aether_signal_events', null);
    if(!Array.isArray(events) || !events.length) return;
    const now = Date.now();
    // Filtrar eventos recientes (<24h) y con país conocido
    const fresh = events.filter(ev =>
      ev && ev.country && ev.ts && (now - ev.ts) < 24*60*60*1000
    );
    // Marcar arcos existentes como "hot" si su país tiene alerta activa
    const alertCountries = new Set(fresh.map(ev => ev.country));
    arcObjects.forEach(ao => {
      const isHot = alertCountries.has(ao.data.a) || alertCountries.has(ao.data.b);
      ao._signalHot = isHot;
      if(isHot) ao._intensityMult = Math.min(1.8, (ao._intensityMult||1.0) * 1.35);
    });
  } catch(e){}
}

// ── Timeline: activar/desactivar arcos según horizonte del dashboard ──
// Lee 'aether_horizon' de localStorage (valor: '1m','3m','6m','12m','24m')
// Arcos más "históricos" o futuros se atenúan
function applyTimelineHorizon(){
  try {
    const horizon = AETHER_STORAGE.get('aether_horizon', '12m');
    const months = parseInt(horizon) || 12;
    // Arcos ALLIANCE y ENERGY son más "estructurales" → siempre visibles
    // Arcos CRITICAL/PROXY son más inmediatos → visibles en horizontes cortos
    // Arcos SANCTION son intermedios
    const HORIZON_WEIGHTS = {
      CRITICAL:  months <= 6  ? 1.0 : months <= 12 ? 0.85 : 0.65,
      PROXY:     months <= 6  ? 1.0 : months <= 12 ? 0.80 : 0.60,
      HIGH:      months <= 6  ? 0.9 : months <= 12 ? 0.85 : 0.75,
      SANCTION:  months <= 12 ? 1.0 : 0.85,
      ENERGY:    1.0,   // siempre estructural
      ALLIANCE:  1.0,   // siempre estructural
    };
    arcObjects.forEach(ao => {
      const w = HORIZON_WEIGHTS[ao.data.type] || 0.8;
      ao._horizonMult = w;
    });
  } catch(e){}
}

// ── Polling periódico (cada 30s) ──
function startDynamicSync(){
  try{ applyDashboardIntensity(); }catch(e){}
  try{ syncSignalEvents(); }catch(e){}
  try{ applyTimelineHorizon(); }catch(e){}
  setInterval(()=>{
    try{ applyDashboardIntensity(); }catch(e){}
    try{ syncSignalEvents(); }catch(e){}
    try{ applyTimelineHorizon(); }catch(e){}
  }, 30000);
}

// ── Al arrancar: sincronización dinámica, sin mostrar arcos ──
function initArcControls(){
  startDynamicSync();
  actualizarEstadoArcos();
}


/** La etiqueta en español de un nivel, de la tabla del motor. */
const ETIQUETA_NIVEL = new Map(NIVELES.map(n => [n.clave, n.etiqueta]));

function renderDesktopHotspots(){
  const list = document.getElementById('desktopHotspotsList');
  if(!list || !Array.isArray(COUNTRIES)) return;

  const priorityOrder = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

  /* Los cinco con MÁS riesgo medido, no una lista escrita a mano.

     Antes eran fijos —Rusia, China, EE. UU., Irán, Israel—, elegidos por
     interés geopolítico. El panel se llama PRIORITARIOS y enseñaba a China,
     que con los datos de hoy está en el puesto 181 de 217 y es BAJO: la lista
     se contradecía a sí misma y, de paso, hacía parecer roto el cálculo.

     Se ordena igual que el ranking del panel: por nivel y, dentro de cada
     nivel, por índice. Los países vienen de latest.json, que es de donde
     venían ya sus datos; lo escrito a mano era QUIÉNES salían. */
  const selected = COUNTRIES
    .slice()
    .sort((a,b) => {
      const ra = priorityOrder[a.risk] ?? 99;
      const rb = priorityOrder[b.risk] ?? 99;
      if(ra !== rb) return ra - rb;
      if(b.score !== a.score) return b.score - a.score;
      return a.name.localeCompare(b.name, 'es');
    })
    .slice(0, 5);

  list.innerHTML = selected.map((c, idx) => `
    <button class="dh-item" type="button" data-country="${c.iso}" aria-label="Abrir detalle de ${c.name}">
      <div class="dh-rank">${String(idx + 1).padStart(2,'0')}</div>
      <div class="dh-name">${c.name}</div>
      <div class="dh-risk">${ETIQUETA_NIVEL.get(c.risk) || c.risk}</div>
    </button>
  `).join('');

  list.querySelectorAll('.dh-item[data-country]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const iso = btn.getAttribute('data-country');
      const country = COUNTRIES_DEDUP.find(c => c.iso === iso);
      if(country) showPanel(country);
    });
  });
}

function bindArcControlButtons(){
  document.querySelectorAll('.arc-fbtn[data-type]').forEach(btn => {
    if(btn.dataset.boundArcClick === '1') return;
    btn.dataset.boundArcClick = '1';
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const type = btn.getAttribute('data-type');
      if(type === 'GLOBAL') toggleGlobalMode();
      else setArcFilter(type);
    });
  });
}

renderDesktopHotspots();
bindArcControlButtons();
init();
initArcControls();


/* ── T12 · Puntos de extension ────────────────────────────────────────────
   functional-boost.js sustituia showGlobalArcs y envolvia showPanel y
   animate reasignando las variables del motor. En un modulo ES eso no es
   posible, y ademas era fragil: dependia del orden de carga y de marcas
   como __gfPatched. Ahora el motor ofrece estos tres puntos. */

/** Estrategia alternativa para desplegar los arcos globales. */
let globalArcsStrategy = null;
/** Sustituye por completo el despliegue de arcos globales. */
export function setGlobalArcsStrategy(fn){ globalArcsStrategy = typeof fn === 'function' ? fn : null; }

/** Hooks que corren despues de pintar el panel de un pais. */
const afterShowPanelHooks = [];
export function registerAfterShowPanel(fn){ if (typeof fn === 'function') afterShowPanelHooks.push(fn); }

/** Hooks que corren al principio de cada fotograma. */
const beforeFrameHooks = [];
export function registerBeforeFrame(fn){ if (typeof fn === 'function') beforeFrameHooks.push(fn); }
/** Pase de render alternativo (modo de vista), o null para el render normal. */
export function setRenderPass(fn){ renderPass = typeof fn === 'function' ? fn : null; }

/** Añade una capa pulsable (ver capasPulsables). */
export function registerPickLayer(capa){
  if (capa && typeof capa.tocar === 'function' && typeof capa.abrir === 'function') capasPulsables.push(capa);
}

/* ── T12 · API de puntero ──────────────────────────────────────────────────
   touch.js necesitaba escribir el estado de arrastre del motor. Antes lo
   hacia reasignando variables globales ajenas (autoRot, isDrag, prevX...).
   Ahora pasa por aqui, que es la unica puerta de escritura. */
export const pointer = {
  stopAutoRotate(){ autoRot = false; cancelarVuelo(); inercia.x = 0; inercia.y = 0; },
  startAutoRotate(){ autoRot = true; },
  setDragging(v){
    if (v && !isDrag) ultimoArrastre = performance.now();
    if (!v && isDrag) soltar();
    isDrag = !!v;
  },
  isDragging(){ return isDrag; },
  setLast(x, y){ prevX = x; prevY = y; },
  lastX(){ return prevX; },
  lastY(){ return prevY; },
  rotateBy(dx, dy){ arrastrar(dx, dy); },
  setDidDrag(v){ didDrag = !!v; },
  hideTooltip(){
    if (arcTooltip) arcTooltip.classList.remove('show');
    tooltipActive = false;
  },
  zoomBy(delta){ cancelarVuelo(); zObjetivo = recortarZ(zObjetivo + delta); },
  pointAt(clientX, clientY){
    if (!mouse) return;
    mouse.x =  (clientX / window.innerWidth)  * 2 - 1;
    mouse.y = -(clientY / window.innerHeight) * 2 + 1;
  },
};

export {
  COUNTRIES, COUNTRIES_DEDUP, TENSION_ARCS, globeGroup, ll2v,
  arcObjects, pulseMeshes, markerData, activationTimers,
  animate, showPanel, showGlobalArcs, deactivateAllArcs,
  setArcFilter, toggleGlobalMode,
  currentArcFilter, RISK_HEX, uniformesMarcadores,
};


/* ── T14 · El bucle se suelta cuando la pestana no se ve ──────────────────
   El globo es lo mas caro de la aplicacion. Con la pestana oculta no hay
   nada que mirar, asi que se suelta el bucle en vez de seguir rindiendo
   fotogramas que nadie ve. clock3 se reinicia al volver para que el delta
   del primer fotograma no sea el tiempo que la pestana estuvo oculta. */
export function startRenderLoop(){ renderer.setAnimationLoop(animate); }
export function stopRenderLoop(){ renderer.setAnimationLoop(null); }

onVisibilityChange((hidden) => {
  if (hidden) { stopRenderLoop(); return; }
  clock3.reset();
  startRenderLoop();
});

/* T23 · Asa de depuracion, igual que la del panel.

   El globo ya no tiene tabla propia: sus paises salen de data/latest.json.
   Las pruebas necesitan poder comprobar que son los mismos que los del panel
   (tests/paridad.mjs), asi que se expone una referencia congelada y marcada
   como tal. Ningun modulo la usa. */
window.__AETHER_GLOBE_DIAG__ = { renderer, scene, camera, globeGroup, dotMeshes, pulseMeshes, lblCanvas,
  get dotInstances(){ return dotInstances; },
  get info(){ return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
                       geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures,
                       hijos: globeGroup.children.length }; },
  /* Fase de imagen · nivel de calidad y estado del post-proceso. */
  get calidad(){ return calidad.nombre; },
  /** Fotogramas pintados desde el arranque (las e2e esperan unos cuantos tras mover la cámara). */
  get fotogramas(){ return fotogramas; },
  /** Texturas del nivel de calidad aún cargándose (0: ya están todas puestas). */
  get texturasPendientes(){ return texturasEnVuelo; },
  get calidadDetalle(){
    return { nivel: calidad.nombre, forzada: calidad.forzada, movil: calidad.movil, fpsInicial: calidad.fpsInicial,
             cambios: calidad.cambios.slice(), post: !!post && !postRoto && (NIVELES_CALIDAD[calidad.nombre].post || vista > 0),
             postRoto, hdr: post ? post.hdr : null, densidad: renderer.getPixelRatio(), vista };
  },
  get post(){ return post; },
  get camara(){ return estadoCamara(); },
  /** Distancia inicial de la vista y tope del zoom (cine-formato.js). */
  get zInicial(){ return zInicialAuto; },
  get zMax(){ return zMaxVista; },
  /* Para capturas comparables: el sol quieto en un ángulo y la cámara en
     un sitio, sin giro automático. null suelta el sol. */
  /** Versión del build (commit y fecha): para ver qué sirve el service worker. */
  // eslint-disable-next-line no-undef
  version: typeof __AETHER_VERSION__ !== 'undefined' ? __AETHER_VERSION__ : 'dev',
  fijarSol(a){ solFijo = Number.isFinite(a) ? a : null; },
  fijarNubes(r){ nubesFijo = Number.isFinite(r) ? r : null; },
  fijarReticula(v){ fijarReticula(v); },
  fijarCamara(c){ autoRot = false; fijarCamara(c); },
  fijarCalidad(n){ if (NIVELES_CALIDAD[n]) { calidad.forzada = n; aplicarCalidad(n, 'forzada desde diagnóstico'); } },
};

window.__AETHER_GLOBE__ = Object.freeze({
  COUNTRIES: COUNTRIES_DEDUP,
  PAISES_FUERA,
  TENSION_ARCS,
  ISO_DE_ARCO,
});
