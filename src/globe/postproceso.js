/**
 * AETHER Globe · post-proceso de cine.
 *
 * Cadena, por fotograma:
 *
 *   1. Pase de brillo, a media resolución: la escena sin estrellas,
 *      atmósfera ni nubes, con el planeta en «solo luces» (luces de ciudad,
 *      y tapa lo de detrás). Quedan las luces nocturnas, los marcadores,
 *      los arcos y las ondas: es el bloom SELECTIVO.
 *   2. UnrealBloomPass de three sobre ese pase. Se usa solo su difuminado:
 *      el resultado limpio queda en renderTargetsHorizontal[0] antes de que
 *      lo mezcle con la entrada.
 *   3. La escena completa en un destino HDR (HalfFloat), con multimuestreo
 *      en el nivel alto (antialias: true no se aplica a un render target).
 *   4. Un único pase final a pantalla: escena + bloom, codificación sRGB,
 *      y después el modo de vista (FLIR / nocturna, modo-vista.js) o, en
 *      NORMAL, el acabado de cine: aberración cromática, viñeta y grano.
 *
 * No se usa EffectComposer ni OutputPass: con un solo pase final se ahorra
 * una copia a pantalla completa por cada efecto, y la conversión a sRGB es
 * la misma línea que haría OutputPass (sin tone mapping, que va en los
 * shaders del planeta; ver shaders-tierra.js).
 *
 * El bloom va ALREDEDOR de lo que brilla, no encima. Sumado sobre el propio
 * marcador recortaba los canales (INCENDIO ya tiene el rojo casi a 1) y
 * cambiaba el tono hasta 9°; con deuteranopía juntaba SISMO e INCENDIO.
 * Por eso el pase final lo multiplica por (1 − máscara), y la máscara es
 * el propio pase de brillo: donde hay marcador, arco u onda, el píxel
 * queda con su color exacto y el resplandor solo se ve fuera.
 * tests/unit/color-globo.test.mjs lo comprueba con la simulación de
 * deuteranopía y protanopía.
 */
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

/** Ajustes del acabado, a mano desde la consola: __AETHER_GLOBE_DIAG__.post.ajustes */
export const AJUSTES_POR_DEFECTO = {
  bloomFuerza: 0.55,
  bloomRadio: 0.35,
  grano: 0.035,
  vineta: 0.35,
  aberracion: 0.0035,
  // Rodilla del bloom: donde se suman varios halos (zonas densas) el
  // resplandor se comprime en vez de crecer sin límite y formar manchas.
  bloomRodilla: 2.2,
};

/** Rodilla suave sobre el canal mayor, como el shader (pruebas): [r,g,b] → [r,g,b]. */
export const rodillaBrillo = (b, k) => { const f = 1 / (1 + k * Math.max(...b)); return b.map((x) => x * f); };

/**
 * Gradación del modo CINE, sobre el color final en sRGB (0..1): punto negro
 * (lo que queda por debajo de NEGRO va a 0: el espacio, negro de verdad) y
 * un tono neutro levemente frío, sin verde. El shader hace exactamente esto;
 * las pruebas de daltonismo la aplican a la paleta.
 */
export const GRADO_CINE = { negro: 0.012, tinte: [0.98, 0.985, 1.03], saturado: [0.2, 0.55] };
/** smoothstep de GLSL. */
const suaveJs = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/**
 * El tinte frío va solo en lo poco saturado (espacio, mar, terreno, nubes):
 * los marcadores, saturados, conservan su color y su separación.
 */
export const gradoCine = (c) => {
  const n = c.map((x) => Math.min(1, Math.max(0, (x - GRADO_CINE.negro) / (1 - GRADO_CINE.negro))));
  const mx = Math.max(...n), sat = mx > 0 ? (mx - Math.min(...n)) / mx : 0;
  const w = 1 - suaveJs(GRADO_CINE.saturado[0], GRADO_CINE.saturado[1], sat);
  return n.map((x, i) => Math.min(1, x * (1 + (GRADO_CINE.tinte[i] - 1) * w)));
};

/** La máscara del bloom: de nada a todo entre estos dos niveles del pase de brillo (lineal). */
export const MASCARA_BRILLO = [0.02, 0.15];
/** La máscara entera, como el shader: lo brillante de la fuente o el alfa (todo marcador). */
export const mascaraBrillo = (fuente, alfa = 0) =>
  Math.max(suaveJs(MASCARA_BRILLO[0], MASCARA_BRILLO[1], Math.max(...fuente)), Math.min(1, Math.max(0, alfa)));

const VERT = `
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

function fragFinal(glslVista) {
  return `
  uniform sampler2D tEscena;
  uniform sampler2D tBrillo;
  uniform sampler2D tFuente;
  uniform vec2 uRes;
  uniform float uTiempo;
  uniform float uFuerzaBrillo;
  uniform float uRodilla;
  uniform float uGrano;
  uniform float uVineta;
  uniform float uAberracion;
  uniform float uCine;
  uniform float uDof;
  uniform float uRadioGlobo;
  uniform int uModo;
  varying vec2 vUv;

  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  vec3 aSrgb(vec3 c){
    c = clamp(c, 0.0, 1.0);
    return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  }
  vec3 lineal(vec2 uv){
    vec3 f = texture2D(tFuente, uv).rgb;
    vec4 f4 = texture2D(tFuente, uv);
    // Máscara: lo brillante del pase de brillo y, en el alfa, todo marcador
    // aunque no aporte bloom (jerarquía): sobre un marcador no se suma el
    // resplandor de los vecinos y conserva su color exacto.
    float m = max(smoothstep(${MASCARA_BRILLO[0].toFixed(3)}, ${MASCARA_BRILLO[1].toFixed(3)}, max(f.r, max(f.g, f.b))), clamp(f4.a, 0.0, 1.0));
    vec3 b = texture2D(tBrillo, uv).rgb;
    // FLIR y nocturna amplifican las sombras: el velo tenue que deja el
    // bloom en todo el cielo se vería como un fondo violeta o verde. En
    // esos modos solo cuenta el resplandor de verdad.
    if (uModo > 0) b = max(b - 0.008, 0.0) * 0.7;
    // Halos solapados: se comprimen con una rodilla suave sobre el canal
    // mayor, el mismo factor para los tres: no cambia el tono.
    b = b / (1.0 + uRodilla * max(b.r, max(b.g, b.b)));
    return texture2D(tEscena, uv).rgb + b * uFuerzaBrillo * (1.0 - m);
  }
  /* Lo que se vería en pantalla en ese punto, ya en sRGB: es lo que leen
     los modos de vista, igual que antes leían el render normal. */
  vec3 muestra(vec2 uv){ return aSrgb(lineal(uv)); }

  ${glslVista}

  void main(){
    if (uModo > 0) { gl_FragColor = vec4(aplicarVista(vUv, uModo), 1.0); return; }
    vec2 dir = vUv - 0.5;
    float k = uAberracion * dot(dir, dir) * 4.0;
    vec3 c;
    if (uDof > 0.0) {
      // Profundidad (CINE, nivel alto): desenfoque suave hacia el limbo
      // (el hemisferio que se aleja) y entero en las estrellas. Nueve
      // muestras de radio hasta 1,8 px, solo aquí.
      float rr = length(dir * vec2(uRes.x / uRes.y, 1.0)) / max(uRadioGlobo, 1e-3);
      float cant = rr > 1.0 ? 1.0 : smoothstep(0.55, 0.97, rr) * 0.8;
      vec2 p = cant * 1.8 / uRes;
      c = lineal(vUv) * 0.4
        + (lineal(vUv + vec2(p.x, 0.0)) + lineal(vUv - vec2(p.x, 0.0)) + lineal(vUv + vec2(0.0, p.y)) + lineal(vUv - vec2(0.0, p.y))) * 0.1
        + (lineal(vUv + p * 0.7) + lineal(vUv - p * 0.7) + lineal(vUv + vec2(p.x, -p.y) * 0.7) + lineal(vUv + vec2(-p.x, p.y) * 0.7)) * 0.05;
    } else if (k > 0.0) {
      c = vec3(lineal(vUv + dir * k).r, lineal(vUv).g, lineal(vUv - dir * k).b);
    } else {
      c = lineal(vUv);
    }
    c = aSrgb(c);
    float r = length(dir * vec2(uRes.x / uRes.y, 1.0));
    c *= mix(1.0, smoothstep(1.05, 0.30, r), uVineta);
    // Gradación de CINE (gradoCine en JS): punto negro y tono levemente frío.
    if (uCine > 0.5) {
      c = clamp((c - ${GRADO_CINE.negro.toFixed(4)}) / ${(1 - GRADO_CINE.negro).toFixed(4)}, 0.0, 1.0);
      float mx = max(c.r, max(c.g, c.b));
      float sat = mx > 0.0 ? (mx - min(c.r, min(c.g, c.b))) / mx : 0.0;
      float w = 1.0 - smoothstep(${GRADO_CINE.saturado[0].toFixed(3)}, ${GRADO_CINE.saturado[1].toFixed(3)}, sat);
      c = min(c * (1.0 + (vec3(${GRADO_CINE.tinte.map((x) => x.toFixed(4)).join(', ')}) - 1.0) * w), 1.0);
    }
    // Grano neutro (el mismo valor en los tres canales: sin tinte) y
    // proporcional a la luminancia: el negro del espacio sigue negro.
    float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c += (hash(vUv * uRes + fract(uTiempo * 7.0) * 113.0) - 0.5) * uGrano * smoothstep(0.02, 0.25, luma);
    gl_FragColor = vec4(c, 1.0);
  }`;
}

/**
 * renderer      el WebGLRenderer del globo
 * glslVista     GLSL que define vec3 aplicarVista(vec2 uv, int modo), con
 *               muestra(uv), uRes y uTiempo disponibles
 */
export function crearPostproceso(renderer, { glslVista, hdr = true }) {
  // Sin coma flotante de 16 bits se usa 8 bits y no hay bloom.
  const tipo = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const tam = new THREE.Vector2();
  const ajustes = { ...AJUSTES_POR_DEFECTO };
  let rtEscena = null, rtBrillo = null, bloom = null, msaa = -1;
  const negro = new THREE.Color(0, 0, 0);
  const fondo = new THREE.Color();

  const material = new THREE.ShaderMaterial({
    uniforms: {
      tEscena: { value: null },
      tBrillo: { value: null },
      tFuente: { value: null },
      uRes: { value: new THREE.Vector2(1, 1) },
      uTiempo: { value: 0 },
      uFuerzaBrillo: { value: 0 },
      uRodilla: { value: AJUSTES_POR_DEFECTO.bloomRodilla },
      uGrano: { value: 0 },
      uVineta: { value: 0 },
      uAberracion: { value: 0 },
      uCine: { value: 0 },
      uDof: { value: 0 },
      uRadioGlobo: { value: 0.5 },
      uModo: { value: 0 },
    },
    vertexShader: VERT,
    fragmentShader: fragFinal(glslVista),
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const escenaQuad = new THREE.Scene();
  escenaQuad.add(quad);
  const camQuad = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // Textura negra de 1×1 para cuando no hay bloom.
  const sinBrillo = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  sinBrillo.needsUpdate = true;

  function preparar(nivel) {
    renderer.getDrawingBufferSize(tam);
    const w = Math.max(1, tam.x), h = Math.max(1, tam.y);
    const muestras = nivel.msaa || 0;
    if (!rtEscena || muestras !== msaa) {
      if (rtEscena) rtEscena.dispose();
      rtEscena = new THREE.WebGLRenderTarget(w, h, { type: tipo, samples: muestras, depthBuffer: true });
      msaa = muestras;
    } else if (rtEscena.width !== w || rtEscena.height !== h) {
      rtEscena.setSize(w, h);
    }
    if (nivel.bloom && hdr) {
      const bw = Math.max(1, Math.round(w / 2)), bh = Math.max(1, Math.round(h / 2));
      if (!rtBrillo) {
        rtBrillo = new THREE.WebGLRenderTarget(bw, bh, { type: THREE.HalfFloatType, depthBuffer: true });
        bloom = new UnrealBloomPass(new THREE.Vector2(bw, bh), ajustes.bloomFuerza, ajustes.bloomRadio, 0);
        // Que no sume el resultado sobre la entrada: rtBrillo se queda con
        // el pase de brillo limpio, que es la máscara del pase final.
        bloom.copyUniforms.opacity.value = 0;
      } else if (rtBrillo.width !== bw || rtBrillo.height !== bh) {
        rtBrillo.setSize(bw, bh);
        bloom.setSize(bw, bh);
      }
    }
    material.uniforms.uRes.value.set(w, h);
  }

  /**
   * escena, camara      los del globo
   * t                   segundos
   * nivel               NIVELES_CALIDAD[...]
   * modo                0 normal, 1 FLIR, 2 nocturna
   * brillo              { ocultar: [objetos], globeMat, marcas }  para el pase de brillo;
   *                     marcas es el uniforme uModoBrillo de los marcadores
   *                     (jerarquia.js): a 1, solo aportan los CRÍTICOS
   * sinMovimiento       prefers-reduced-motion: sin grano
   */
  function render({ escena, camara, t, nivel, modo, brillo, sinMovimiento, cine = null }) {
    preparar(nivel);
    const autoClear = renderer.autoClear;
    renderer.autoClear = true;
    renderer.getClearColor(fondo);
    const alfa = renderer.getClearAlpha();

    let texBrillo = sinBrillo;
    let texFuente = sinBrillo;
    if (nivel.bloom && hdr && bloom) {
      const visibles = brillo.ocultar.map((o) => o && o.visible);
      brillo.ocultar.forEach((o) => { if (o) o.visible = false; });
      if (brillo.globeMat) brillo.globeMat.uniforms.uModoBrillo.value = 1;
      if (brillo.marcas) brillo.marcas.value = 1;
      // Alfa 0 de fondo: el alfa del pase de brillo es la máscara de marcadores.
      renderer.setClearColor(negro, 0);
      renderer.setRenderTarget(rtBrillo);
      renderer.clear();
      renderer.render(escena, camara);
      if (brillo.globeMat) brillo.globeMat.uniforms.uModoBrillo.value = 0;
      if (brillo.marcas) brillo.marcas.value = 0;
      brillo.ocultar.forEach((o, i) => { if (o) o.visible = visibles[i]; });
      renderer.setClearColor(fondo, alfa);
      bloom.strength = ajustes.bloomFuerza;
      bloom.radius = ajustes.bloomRadio;
      bloom.threshold = 0;
      bloom.render(renderer, null, rtBrillo, 0, false);
      texBrillo = bloom.renderTargetsHorizontal[0].texture;
      texFuente = rtBrillo.texture;
    }

    renderer.setRenderTarget(rtEscena);
    renderer.clear();
    renderer.render(escena, camara);

    const u = material.uniforms;
    u.tEscena.value = rtEscena.texture;
    u.tBrillo.value = texBrillo;
    u.tFuente.value = texFuente;
    u.uTiempo.value = t || 0;
    u.uModo.value = modo || 0;
    u.uFuerzaBrillo.value = nivel.bloom && hdr ? 1 : 0;
    u.uRodilla.value = ajustes.bloomRodilla;
    // CINE: grano más fino (menos amplitud), sin aberración cromática.
    u.uGrano.value = nivel.grano && !sinMovimiento ? ajustes.grano * (cine ? 0.6 : 1) : 0;
    u.uVineta.value = nivel.vineta ? ajustes.vineta : 0;
    u.uAberracion.value = nivel.aberracion && !cine ? ajustes.aberracion : 0;
    u.uCine.value = cine ? 1 : 0;
    u.uDof.value = cine && cine.dof ? 1 : 0;
    if (cine) u.uRadioGlobo.value = cine.radio;
    renderer.setRenderTarget(null);
    renderer.render(escenaQuad, camQuad);
    renderer.autoClear = autoClear;
  }

  function liberar() {
    if (rtEscena) rtEscena.dispose();
    if (rtBrillo) rtBrillo.dispose();
    if (bloom) bloom.dispose();
    material.dispose();
    quad.geometry.dispose();
    sinBrillo.dispose();
    rtEscena = rtBrillo = bloom = null;
  }

  return { render, liberar, ajustes, hdr };
}

/** ¿Se puede renderizar a coma flotante de 16 bits en este contexto? */
export function admiteHDR(renderer) {
  const ext = renderer.extensions;
  if (!renderer.capabilities.isWebGL2) return false;
  return ext.has('EXT_color_buffer_half_float') || ext.has('EXT_color_buffer_float');
}
