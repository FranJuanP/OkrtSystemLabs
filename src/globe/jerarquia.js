/**
 * AETHER Globe · jerarquía de marcadores.
 *
 * Con muchos avisos juntos (Europa, Caribe, África occidental) los
 * marcadores tapaban el mapa. Aquí se decide, sin tocar la paleta ni la
 * clasificación, cuánto pesa cada marcador en pantalla:
 *
 *   - NIVELES: tamaño, halo, anillos, bloom y opacidad por gravedad, como
 *     factor sobre el marcador de antes (CRÍTICO −30 %, ALTO −50 %, MEDIO
 *     punto pequeño sin halo, BAJO punto mínimo semitransparente);
 *   - escalaZoom: encogen al alejarse y crecen poco al acercarse, con tope;
 *   - alfaBajo: los de gravedad BAJA solo se apagarían donde se solapan
 *     demasiado; medido, no pasa dentro del rango de zoom;
 *   - resolverSolapes: si dos se solapan en pantalla, el de menor gravedad
 *     se reduce y se atenúa;
 *   - agrupar: con zoom lejano, los eventos cercanos van en un único
 *     marcador con su número;
 *   - radioToque: el área de impacto en píxeles fijos, que no encoge con
 *     el marcador.
 *
 * Es puro (sin three.js): lo usan engine.js y eventos-capa.js y lo prueba
 * tests/unit/jerarquia-globo.test.mjs. Al final van los trozos GLSL que
 * llevan la opacidad (noche, limbo) y el bloom por instancia.
 */

export const RANGO = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };

/**
 * Aspecto por gravedad, como factor sobre el marcador de antes.
 *   escala  tamaño del punto
 *   halo    intensidad del halo (0 = sin halo)
 *   anillos anillos que laten (países)
 *   bloom   aportación al bloom (solo CRÍTICO, a la mitad)
 *   alfa    opacidad del punto
 */
export const NIVELES = {
  CRITICAL: { escala: 0.7, halo: 0.6, anillos: 2, bloom: 0.5, alfa: 1 },
  HIGH: { escala: 0.5, halo: 0.22, anillos: 1, bloom: 0, alfa: 1 },
  MEDIUM: { escala: 0.34, halo: 0, anillos: 0, bloom: 0, alfa: 0.9 },
  LOW: { escala: 0.24, halo: 0, anillos: 0, bloom: 0, alfa: 0.5 },
};
export const nivelDe = (g) => NIVELES[g] || NIVELES.MEDIUM;

/**
 * Modo CINE: un único foco. El suceso del plano lleva el marcador completo
 * (el de antes de la jerarquía, con halo, anillos y bloom); todos los demás
 * bajan a punto mínimo al 25 %, sin halo, anillos, bloom ni etiqueta.
 */
export const FOCO_CINE = { escala: 1, halo: 1, anillos: 3, bloom: 0.5, alfa: 1 };
export const RESTO_CINE = { escala: NIVELES.LOW.escala, halo: 0, anillos: 0, bloom: 0, alfa: 0.25 };

/** Zoom de referencia: el de arranque. A esta distancia escalaZoom vale 1. */
export const Z_REF = 2.9;
/** Cuánto acompaña el tamaño aparente al zoom (0 = fijo en pantalla, 1 = fijo en el globo). */
const SEGUIR_ZOOM = 0.45;
/** Lo más que crece un marcador en pantalla al acercarse, sobre su tamaño de referencia. */
export const CRECER_MAX = 1.3;

/**
 * Escala en el mundo para la cámara a distancia z del centro (radio 1).
 * El tamaño aparente va como escala / (z − 1); se busca que sea
 * ((Z_REF − 1) / (z − 1)) ^ SEGUIR_ZOOM, recortado a CRECER_MAX.
 */
export function escalaZoom(z) {
  if (!(z > 1.05)) z = 1.05;
  const d = z - 1, d0 = Z_REF - 1;
  const aparente = Math.min(CRECER_MAX, Math.pow(d0 / d, SEGUIR_ZOOM));
  return aparente * d / d0;
}

/**
 * Opacidad extra de los marcadores BAJOS según el zoom: enteros (×1) hasta
 * Z_BAJO_VER, nada desde Z_BAJO_OCULTO.
 *
 * Decidido por medición (tools/_solapes.mjs, 16/12/2026): fracción de los
 * BAJOS de cara a la cámara que se solapan en pantalla con otro marcador,
 * con los tamaños de NIVELES y escalaZoom.
 *
 *   z     Caribe  Europa  África occ.
 *   2,0    17 %     2 %     20 %
 *   3,0     8 %     2 %     11 %
 *   4,0     9 %    10 %     14 %
 *   5,2    14 %    16 %     17 %
 *   6,0    18 %    19 %     19 %   (ZOOM_MAX)
 *
 * Criterio: ocultarlos donde más del 25 % se solape (el mismo listón que la
 * tierra tapada). No pasa en todo el rango de zoom, así que los BAJOS se
 * quedan como punto mínimo semitransparente; solo se apagan más allá de
 * ZOOM_MAX (la intro arranca desde lejos).
 */
export const Z_BAJO_VER = 6.0;
export const Z_BAJO_OCULTO = 7.0;
export function alfaBajo(z) {
  if (z <= Z_BAJO_VER) return 1;
  if (z >= Z_BAJO_OCULTO) return 0;
  return 1 - (z - Z_BAJO_VER) / (Z_BAJO_OCULTO - Z_BAJO_VER);
}

/** Factores de un marcador que pierde un solape. */
export const PERDEDOR = { escala: 0.6, alfa: 0.45 };

/**
 * Solapes en pantalla.
 *   items  [{id, x, y, r, rango}]  centro y radio en px, rango de gravedad
 * →        Map id → { escala, alfa } solo para los que pierden
 * Se recorren de más a menos grave; uno que pisa a otro ya colocado de igual
 * o mayor gravedad se reduce y se atenúa.
 */
export function resolverSolapes(items, margen = 1) {
  const orden = items.slice().sort((a, b) => b.rango - a.rango || String(a.id).localeCompare(String(b.id)));
  const colocados = [];
  const out = new Map();
  for (const it of orden) {
    const pisa = colocados.some((c) => Math.hypot(c.x - it.x, c.y - it.y) < c.r + it.r + margen);
    if (pisa) {
      out.set(it.id, PERDEDOR);
      colocados.push({ x: it.x, y: it.y, r: it.r * PERDEDOR.escala });
    } else {
      colocados.push(it);
    }
  }
  return out;
}

/** Desde esta distancia de cámara los eventos cercanos se agrupan. */
export const Z_AGRUPAR = 3.6;
/** Radio de agrupación en px. */
export const RADIO_GRUPO_PX = 22;

/**
 * Agrupa puntos cercanos en pantalla.
 *   puntos  [{id, x, y, rango}]
 * →         [{ids, x, y, rango}] solo grupos de dos o más; el centro es la
 *           media y el rango el mayor del grupo.
 * Voraz: cada punto aún libre, de más a menos grave, abre un grupo y se
 * queda con los libres a menos de `radio` de él.
 */
export function agrupar(puntos, radio = RADIO_GRUPO_PX) {
  const orden = puntos.slice().sort((a, b) => b.rango - a.rango || String(a.id).localeCompare(String(b.id)));
  const usado = new Set();
  const grupos = [];
  for (const p of orden) {
    if (usado.has(p.id)) continue;
    const miembros = orden.filter((q) => !usado.has(q.id) && Math.hypot(q.x - p.x, q.y - p.y) <= radio);
    if (miembros.length < 2) continue;
    miembros.forEach((q) => usado.add(q.id));
    const x = miembros.reduce((s, q) => s + q.x, 0) / miembros.length;
    const y = miembros.reduce((s, q) => s + q.y, 0) / miembros.length;
    grupos.push({ ids: miembros.map((q) => q.id), x, y, rango: Math.max(...miembros.map((q) => q.rango)) });
  }
  return grupos;
}
export const gravedadDeRango = (r) => Object.keys(RANGO).find((k) => RANGO[k] === r) || 'MEDIUM';

/** Radio de toque en px: no encoge con el marcador. */
export const TOQUE_PX = 12;
/**
 * Radio en el mundo que ocupa `px` píxeles a `distancia` de una cámara de
 * campo vertical `fovGrados` en una ventana de `altoPx`.
 */
export function radioToque(distancia, fovGrados, altoPx, px = TOQUE_PX) {
  const alto = 2 * distancia * Math.tan((fovGrados * Math.PI / 180) / 2);
  return px * alto / Math.max(1, altoPx);
}

/* ── GLSL ────────────────────────────────────────────────────────────────
   Atributos por instancia: aBrillo (aportación al bloom) y aAlfa
   (opacidad del nivel y del solape). La opacidad baja además en el lado
   nocturno y cerca del limbo. uModoBrillo vale 1 durante el pase de brillo
   del post-proceso: ahí el color se multiplica por aBrillo, y los que no
   son CRÍTICOS no aportan nada. */
export const GLSL_JERARQUIA_VERT_DECL = `
  attribute float aBrillo;
  attribute float aAlfa;
  uniform vec3 uSolDir;
  varying float vBrilloK;
  varying float vAlfaK;`;
export const GLSL_JERARQUIA_VERT = `
  {
    vec3 centroM = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 origenM = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 nM = normalize(centroM - origenM);
    float diaM = smoothstep(-0.25, 0.15, dot(nM, normalize(uSolDir)));
    float limboM = smoothstep(0.08, 0.5, dot(nM, normalize(cameraPosition - centroM)));
    vAlfaK = aAlfa * mix(0.45, 1.0, diaM) * mix(0.3, 1.0, limboM);
    vBrilloK = aBrillo;
  }`;
export const GLSL_JERARQUIA_FRAG_DECL = `
  uniform float uModoBrillo;
  varying float vBrilloK;
  varying float vAlfaK;`;

/**
 * Parchea un MeshBasicMaterial instanciado para que lea aBrillo y aAlfa.
 * `uniformes` = { uModoBrillo: {value}, uSolDir: {value: Vector3} },
 * compartidos por todos los marcadores. La geometría tiene que llevar los
 * dos atributos (InstancedBufferAttribute de 1 componente).
 */
export function conJerarquia(mat, uniformes, clave = 'marcador-jerarquia') {
  mat.transparent = true;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uModoBrillo = uniformes.uModoBrillo;
    sh.uniforms.uSolDir = uniformes.uSolDir;
    sh.vertexShader = GLSL_JERARQUIA_VERT_DECL + '\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + GLSL_JERARQUIA_VERT);
    sh.fragmentShader = GLSL_JERARQUIA_FRAG_DECL + '\n' + sh.fragmentShader
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );',
        'vec4 diffuseColor = vec4( diffuse, opacity * vAlfaK );\n'
        // En el pase de brillo: color × aBrillo (los que no son CRÍTICOS, en
        // negro: no aportan bloom) y alfa 1, que es la máscara del pase final
        // (sobre un marcador no se suma el resplandor de los vecinos).
        + '  if (uModoBrillo > 0.5) { diffuseColor.rgb *= vBrilloK * diffuseColor.a; diffuseColor.a = 1.0; }');
  };
  mat.customProgramCacheKey = () => clave;
  return mat;
}
