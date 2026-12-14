/**
 * AETHER Globe · modo de vista: NORMAL → FLIR → VISIÓN NOCTURNA.
 *
 * Es un pase de post-proceso con lo que ya trae three.js, sin cambiar de
 * librería ni añadir dependencias: la escena se dibuja en un
 * WebGLRenderTarget y un rectángulo a pantalla completa con un
 * ShaderMaterial la pinta transformada.
 *
 *   FLIR       térmico «blanco caliente»: la luminancia se lleva a una
 *              paleta negro → violeta → rojo → ámbar → blanco, con grano y
 *              un poco de desenfoque de sensor.
 *   NOCTURNA   intensificador de imagen: verde fósforo, ganancia alta,
 *              grano, líneas de barrido y viñeta circular.
 *
 * En modo NORMAL no hay pase: el motor dibuja exactamente como antes
 * (setRenderPass(null)). Las etiquetas del canvas 2D no pasan por el
 * shader; se tiñen con una clase en <body> para que no desentonen.
 */
import * as THREE from 'three';
import { setRenderPass } from './engine.js';
import { botonCapa } from './capas-ui.js';

const MODOS = [
  { id: 'normal', texto: '◐ VISTA · NORMAL' },
  { id: 'flir', texto: '◐ VISTA · FLIR' },
  { id: 'nvg', texto: '◐ VISTA · NOCTURNA' },
];

const VERT = `
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG = `
  uniform sampler2D tEscena;
  uniform vec2 uRes;
  uniform float uTiempo;
  uniform int uModo;
  varying vec2 vUv;

  float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }

  vec3 termica(float t){
    // negro → violeta → rojo → ámbar → blanco
    vec3 c0 = vec3(0.0, 0.0, 0.02);
    vec3 c1 = vec3(0.30, 0.0, 0.45);
    vec3 c2 = vec3(0.85, 0.08, 0.12);
    vec3 c3 = vec3(1.0, 0.62, 0.0);
    vec3 c4 = vec3(1.0, 1.0, 0.92);
    if (t < 0.25) return mix(c0, c1, t / 0.25);
    if (t < 0.5)  return mix(c1, c2, (t - 0.25) / 0.25);
    if (t < 0.75) return mix(c2, c3, (t - 0.5) / 0.25);
    return mix(c3, c4, (t - 0.75) / 0.25);
  }

  void main(){
    vec2 px = 1.0 / uRes;
    vec3 c = texture2D(tEscena, vUv).rgb;
    float ruido = hash(vUv * uRes + fract(uTiempo * 7.0) * 100.0) - 0.5;

    if (uModo == 1) {
      // Desenfoque de sensor: media en cruz de 5 muestras.
      vec3 b = c * 0.4
        + texture2D(tEscena, vUv + vec2(px.x * 1.5, 0.0)).rgb * 0.15
        + texture2D(tEscena, vUv - vec2(px.x * 1.5, 0.0)).rgb * 0.15
        + texture2D(tEscena, vUv + vec2(0.0, px.y * 1.5)).rgb * 0.15
        + texture2D(tEscena, vUv - vec2(0.0, px.y * 1.5)).rgb * 0.15;
      float t = clamp(pow(luma(b) * 1.35, 0.8) + ruido * 0.05, 0.0, 1.0);
      vec3 col = termica(t);
      // Retícula fina de sensor
      float rej = step(0.985, fract(vUv.y * uRes.y / 3.0)) * 0.05;
      gl_FragColor = vec4(col - rej, 1.0);
      return;
    }

    // Visión nocturna
    float l = clamp(pow(luma(c) * 2.4, 0.75) + ruido * 0.16, 0.0, 1.0);
    vec3 col = vec3(0.12, 1.0, 0.35) * l + vec3(0.0, 0.035, 0.012);
    col *= 0.9 + 0.1 * sin(vUv.y * uRes.y * 1.4 + uTiempo * 6.0);
    vec2 d = (vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
    float r = length(d);
    col *= smoothstep(0.82, 0.45, r);
    gl_FragColor = vec4(col, 1.0);
  }`;

let modo = 0;
let destino = null;
let quad = null;
let escenaQuad = null;
let camQuad = null;
const tam = new THREE.Vector2();

function preparar(renderer) {
  renderer.getDrawingBufferSize(tam);
  if (!destino) {
    destino = new THREE.WebGLRenderTarget(tam.x, tam.y, { depthBuffer: true });
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        tEscena: { value: destino.texture },
        uRes: { value: new THREE.Vector2(tam.x, tam.y) },
        uTiempo: { value: 0 },
        uModo: { value: 1 },
      },
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
    });
    quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    escenaQuad = new THREE.Scene();
    escenaQuad.add(quad);
    camQuad = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  } else if (destino.width !== tam.x || destino.height !== tam.y) {
    destino.setSize(tam.x, tam.y);
  }
  quad.material.uniforms.uRes.value.set(tam.x, tam.y);
}

function pase(renderer, scene, camera, t) {
  preparar(renderer);
  quad.material.uniforms.uTiempo.value = t || 0;
  quad.material.uniforms.uModo.value = MODOS[modo].id === 'flir' ? 1 : 2;
  renderer.setRenderTarget(destino);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.render(escenaQuad, camQuad);
}

function liberar() {
  if (!destino) return;
  destino.dispose();
  quad.geometry.dispose();
  quad.material.dispose();
  destino = quad = escenaQuad = camQuad = null;
}

function aplicar(b) {
  const m = MODOS[modo];
  b.textContent = m.texto;
  b.classList.toggle('active', m.id !== 'normal');
  b.setAttribute('aria-pressed', String(m.id !== 'normal'));
  document.body.classList.toggle('vista-flir', m.id === 'flir');
  document.body.classList.toggle('vista-nvg', m.id === 'nvg');
  if (m.id === 'normal') { setRenderPass(null); liberar(); }
  else setRenderPass(pase);
}

botonCapa({
  id: 'btn-modo-vista',
  texto: MODOS[0].texto,
  titulo: 'Modo de vista: normal, térmico FLIR o visión nocturna',
  orden: 9,
  alPulsar(b) { modo = (modo + 1) % MODOS.length; aplicar(b); },
});
