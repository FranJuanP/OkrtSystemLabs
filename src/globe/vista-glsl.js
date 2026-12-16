/**
 * AETHER Globe · GLSL de los modos de vista FLIR y NOCTURNA.
 *
 * Va aparte de modo-vista.js para que el motor lo pueda importar sin crear
 * un ciclo (modo-vista importa el motor). Define
 *   vec3 aplicarVista(vec2 uv, int modo)   1 = FLIR, 2 = nocturna
 * y necesita del shader que lo incluye: muestra(uv) (color en pantalla, en
 * sRGB), hash(vec2), uRes y uTiempo. Es el mismo cálculo que el pase propio
 * que tenía modo-vista.js, que leía el render normal.
 */
export const GLSL_VISTA = `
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

  vec3 aplicarVista(vec2 uv, int modo){
    vec2 px = 1.0 / uRes;
    vec3 c = muestra(uv);
    float ruido = hash(uv * uRes + fract(uTiempo * 7.0) * 100.0) - 0.5;

    vec3 col;
    if (modo == 1) {
      // Desenfoque de sensor: media en cruz de 5 muestras.
      vec3 b = c * 0.4
        + muestra(uv + vec2(px.x * 1.5, 0.0)) * 0.15
        + muestra(uv - vec2(px.x * 1.5, 0.0)) * 0.15
        + muestra(uv + vec2(0.0, px.y * 1.5)) * 0.15
        + muestra(uv - vec2(0.0, px.y * 1.5)) * 0.15;
      float t = clamp(pow(luma(b) * 1.35, 0.8) + ruido * 0.05, 0.0, 1.0);
      // Retícula fina de sensor
      float rej = step(0.985, fract(uv.y * uRes.y / 3.0)) * 0.05;
      col = termica(t) - rej;
    } else {
      // Visión nocturna
      float l = clamp(pow(luma(c) * 2.4, 0.75) + ruido * 0.16, 0.0, 1.0);
      col = vec3(0.12, 1.0, 0.35) * l + vec3(0.0, 0.035, 0.012);
      col *= 0.9 + 0.1 * sin(uv.y * uRes.y * 1.4 + uTiempo * 6.0);
      vec2 d = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
      col *= smoothstep(0.82, 0.45, length(d));
    }
    return col;
  }`;
