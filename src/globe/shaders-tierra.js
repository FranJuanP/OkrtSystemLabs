/**
 * AETHER Globe · shaders del planeta, la atmósfera y las nubes.
 *
 * Todo se calcula en RGB lineal (las texturas se marcan como sRGB y three
 * las decodifica al leerlas) y cada uno de estos tres materiales aplica su
 * propio tone mapping AgX antes de escribir. Es deliberado: el AgX
 * aplicado al fotograma entero desatura los colores de categoría de los
 * marcadores y, con deuteranopía, junta SISMO e INCENDIO (ΔE00 de 10,8 a
 * 5,9; ver tests/unit/color-globo.test.mjs). Así la luz natural (planeta,
 * cielo y nubes) pasa por AgX y los datos (marcadores, arcos, ondas) se
 * ven con su color exacto.
 *
 * Espacio de trabajo: el de la vista. La cámara está fija en +Z y uSunDir
 * es la dirección del sol en ese espacio, como en el shader anterior.
 */

/** AgX de three r186 (tonemapping_pars_fragment), con la exposición como parámetro. */
export const GLSL_AGX = `
  vec3 agxContraste(vec3 x){
    vec3 x2 = x * x; vec3 x4 = x2 * x2;
    return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
  }
  vec3 agx(vec3 c, float exposicion){
    const mat3 SRGB_A_2020 = mat3(vec3(0.6274, 0.0691, 0.0164), vec3(0.3293, 0.9195, 0.0880), vec3(0.0433, 0.0113, 0.8956));
    const mat3 DE_2020_A_SRGB = mat3(vec3(1.6605, -0.1246, -0.0182), vec3(-0.5876, 1.1329, -0.1006), vec3(-0.0728, -0.0083, 1.1187));
    const mat3 ENTRADA = mat3(
      vec3(0.856627153315983, 0.137318972929847, 0.11189821299995),
      vec3(0.0951212405381588, 0.761241990602591, 0.0767994186031903),
      vec3(0.0482516061458583, 0.101439036467562, 0.811302368396859));
    const mat3 SALIDA = mat3(
      vec3(1.1271005818144368, -0.1413297634984383, -0.14132976349843826),
      vec3(-0.11060664309660323, 1.157823702216272, -0.11060664309660294),
      vec3(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405));
    c = ENTRADA * (SRGB_A_2020 * (c * exposicion));
    c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.499999, 0.0, 1.0);
    c = SALIDA * agxContraste(c);
    c = pow(max(vec3(0.0), c), vec3(2.2));
    return clamp(DE_2020_A_SRGB * c, 0.0, 1.0);
  }`;

export const TIERRA_VERT = `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vPosVista;
  void main(){
    vUv = uv;
    vec4 pv = modelViewMatrix * vec4(position, 1.0);
    vPosVista = pv.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * pv;
  }`;

export const TIERRA_FRAG = `
  uniform sampler2D uTex;
  uniform sampler2D uTexNight;
  uniform sampler2D uAgua;
  uniform sampler2D uNubes;
  uniform vec3 uSunDir;
  uniform float uTime;
  uniform float uNubesRot;
  uniform float uExposicion;
  uniform float uLuces;
  uniform float uModoBrillo;
  uniform float uHayNubes;
  uniform float uReticula;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vPosVista;
  ${GLSL_AGX}
  void main(){
    vec3 N = normalize(vNormal);
    vec3 L = normalize(uSunDir);
    vec3 V = normalize(-vPosVista);
    float sunDot = dot(N, L);
    float dia = smoothstep(-0.10, 0.22, sunDot);

    vec3 noche = texture2D(uTexNight, vUv).rgb;
    // Máscara de mar (1 = agua). El océano de la textura nocturna trae
    // zonas de brillo en bloques (resplandor del composite de satélite) con
    // bordes rectos que se veían como costuras en el Atlántico: en el mar no
    // se usa la textura nocturna ni para el fondo ni para las luces.
    float agua = texture2D(uAgua, vUv).r;
    float tierraN = 1.0 - smoothstep(0.55, 0.95, agua);
    // Luces de ciudad: lo brillante de la textura nocturna, solo de noche y
    // solo en tierra (las de la costa se quedan: la máscara es suave).
    float lum = dot(noche, vec3(0.2126, 0.7152, 0.0722));
    vec3 luces = noche * smoothstep(0.02, 0.25, lum) * (1.0 - dia) * uLuces * tierraN;
    // Fondo nocturno: tierra oscura, casi negra y sin color (la luz de la
    // luna en la textura es azul); el océano, un azul negruzco muy tenue y
    // uniforme.
    vec3 fondoNoche = mix(vec3(0.050, 0.054, 0.060) * min(lum, 0.06) / 0.06, vec3(0.0016, 0.0030, 0.0062), 1.0 - tierraN);

    // Pase de brillo (bloom selectivo): el planeta solo aporta sus luces y,
    // al escribir profundidad, tapa lo que queda detrás.
    // Alfa 0: el planeta no entra en la máscara del pase final (ver
    // postproceso.js); solo los marcadores la marcan.
    if (uModoBrillo > 0.5) { gl_FragColor = vec4(luces, 0.0); return; }

    vec3 tierra = texture2D(uTex, vUv).rgb;
  #ifdef CALIDAD_BAJA
    // Nivel bajo: sin reflejo, sin sombra de nubes y sin banda (el coste
    // de este shader manda en equipos sin GPU).
    float luz = dia * (0.62 + 0.38 * sqrt(max(sunDot, 0.0)));
    vec3 col = tierra * luz + fondoNoche * (1.0 - dia) + luces * 2.2;
  #else
    // Sin fract: la textura se repite en u (RepeatWrapping).
    vec2 uvNubes = vec2(vUv.x - uNubesRot / 6.2831853, vUv.y);
    float nubes = texture2D(uNubes, uvNubes).a * uHayNubes;

    // Iluminación casi plana para que el mapa se lea, con caída suave al
    // terminador y sombra sutil de las nubes.
    float luz = dia * (0.62 + 0.38 * sqrt(max(sunDot, 0.0)));
    vec3 col = tierra * luz * (1.0 - 0.38 * nubes * dia);
    col += fondoNoche * (1.0 - dia) + luces * 2.2;

    // Reflejo del sol en el mar: especular de Fresnel difuso, sin forma ni
    // borde (antes era un lóbulo estrecho alargado que se veía como una
    // píldora). Lóbulo ancho de Blinn-Phong de exponente bajo, Fresnel de
    // Schlick (F0 = 0,02, agua) y pico bajo: un brillo cálido que se funde
    // con el mar. Queda muy por debajo de 1 y no entra en el pase de brillo.
    vec3 H = normalize(L + V);
    float nh = max(dot(N, H), 0.0);
    float nl = max(sunDot, 0.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0);
    float espec = pow(nh, 24.0) * (0.35 + 0.65 * fresnel * 8.0) * smoothstep(0.0, 0.25, nl);
    col += vec3(1.0, 0.86, 0.66) * min(espec, 1.0) * 0.07 * agua * (1.0 - 0.85 * nubes);

    // Banda crepuscular: el borde iluminado del terminador se tiñe de
    // naranja, estrecha y tenue (la atmósfera pone el resto).
    float banda = exp(-pow((sunDot - 0.03) / 0.05, 2.0));
    col += vec3(1.0, 0.42, 0.16) * banda * 0.025 * (tierra * 2.0 + 0.15);
  #endif

    col = agx(col, uExposicion);
  #ifdef CALIDAD_BAJA
    // Borde de atmósfera barato, en lugar de la capa con dispersión.
    float fr = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.5);
    col += mix(vec3(0.0, 0.25, 0.3), vec3(0.45, 0.65, 1.0), dia) * fr * 0.5;
  #endif

    // Capa holográfica de AETHER, fina sobre la Tierra real (después del
    // tone mapping: es interfaz, no luz).
    // Retícula: líneas finas con borde suave (fwidth), poco opaca, que se
    // desvanece hacia el limbo y por el lado nocturno; en CINE casi no se
    // ve (uReticula).
    vec3 cyan = vec3(0.0, 1.0, 0.78);
    vec2 g1 = abs(fract(vUv * vec2(24.0, 12.0) + 0.5) - 0.5) / max(fwidth(vUv * vec2(24.0, 12.0)), vec2(1e-4));
    vec2 g2 = abs(fract(vUv * vec2(144.0, 72.0) + 0.5) - 0.5) / max(fwidth(vUv * vec2(144.0, 72.0)), vec2(1e-4));
    float gc = 1.0 - smoothstep(0.0, 0.9, min(g1.x, g1.y));
    float gf = 1.0 - smoothstep(0.0, 0.7, min(g2.x, g2.y));
    float haciaLimbo = smoothstep(0.08, 0.55, dot(N, V));
    col += cyan * (gc * 0.035 + gf * 0.012) * haciaLimbo * (0.25 + 0.75 * dia) * uReticula;
    float sw = fract(uTime * 0.05);
    col += cyan * (1.0 - smoothstep(0.0, 0.004, abs(vUv.y - sw))) * 0.08 * haciaLimbo * uReticula;
  #ifndef CALIDAD_BAJA
    float lat = abs((vUv.y - 0.5) * 2.0);
    col += vec3(0.05, 0.45, 0.65) * smoothstep(0.78, 1.0, lat) * (sin(uTime * 0.8 + vUv.x * 14.0) * 0.5 + 0.5) * 0.10 * (1.0 - dia + 0.2);
  #endif

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

export const NUBES_VERT = TIERRA_VERT;

export const NUBES_FRAG = `
  uniform sampler2D uNubes;
  uniform vec3 uSunDir;
  uniform float uExposicion;
  uniform float uOpacidad;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vPosVista;
  ${GLSL_AGX}
  void main(){
    vec4 t = texture2D(uNubes, vUv);
    float sunDot = dot(normalize(vNormal), normalize(uSunDir));
    float luz = smoothstep(-0.12, 0.35, sunDot);
    // Borde del día un poco más cálido.
    vec3 c = mix(vec3(1.0, 0.62, 0.42), vec3(1.0), smoothstep(0.0, 0.3, sunDot));
    vec3 col = agx(c * (0.02 + 0.98 * luz) * 0.95, uExposicion);
    gl_FragColor = vec4(col, t.a * uOpacidad * (0.35 + 0.65 * luz));
    #include <colorspace_fragment>
  }`;

export const ATMOS_VERT = `
  varying vec3 vPosVista;
  void main(){
    vec4 pv = modelViewMatrix * vec4(position, 1.0);
    vPosVista = pv.xyz;
    gl_Position = projectionMatrix * pv;
  }`;

/**
 * Dispersión simple de Rayleigh y Mie, marchando el rayo de vista por la
 * capa (uMuestras pasos) y uPasosLuz (hasta 4) hacia el sol en cada uno. Escalas
 * exageradas para que el cielo se vea a esta distancia: la capa es un 6 %
 * del radio en vez del 1,6 % real.
 */
export const ATMOS_FRAG = `
  uniform vec3 uSunDir;
  uniform vec3 uCentro;
  uniform float uRp;
  uniform float uRa;
  uniform int uMuestras;
  uniform int uPasosLuz;
  uniform float uSol;
  uniform float uExposicion;
  uniform float uSobreDisco;
  varying vec3 vPosVista;
  ${GLSL_AGX}
  const float PI = 3.14159265;
  // Escalas de altura: capa fina, con caída exponencial rápida hacia el
  // espacio, para que el limbo del planeta se vea nítido debajo.
  const float HR = 0.0085;
  const float HM = 0.003;
  const vec3 BR = vec3(1.25, 2.95, 7.2);
  const float BM = 2.2;
  vec2 esfera(vec3 o, vec3 d, float r){
    vec3 oc = o - uCentro;
    float b = dot(oc, d);
    float c = dot(oc, oc) - r * r;
    float h = b * b - c;
    if (h < 0.0) return vec2(1e5, -1e5);
    h = sqrt(h);
    return vec2(-b - h, -b + h);
  }
  void main(){
    vec3 d = normalize(vPosVista);
    vec3 L = normalize(uSunDir);
    vec2 ta = esfera(vec3(0.0), d, uRa);
    if (ta.x > ta.y) discard;
    vec2 tp = esfera(vec3(0.0), d, uRp);
    bool golpea = tp.x < tp.y && tp.x > 0.0;
    float t0 = max(ta.x, 0.0);
    float t1 = golpea ? tp.x : ta.y;
    float ds = (t1 - t0) / float(uMuestras);
    vec3 sumR = vec3(0.0), sumM = vec3(0.0);
    float odR = 0.0, odM = 0.0;
    for (int i = 0; i < 16; i++) {
      if (i >= uMuestras) break;
      vec3 p = d * (t0 + ds * (float(i) + 0.5));
      vec3 rel = p - uCentro;
      float h = length(rel) - uRp;
      float dR = exp(-h / HR) * ds, dM = exp(-h / HM) * ds;
      odR += dR; odM += dM;
      // Sombra del planeta sobre el rayo de luz, suavizada.
      float delante = dot(rel, L);
      float distEje = length(rel - L * delante);
      float sombra = delante > 0.0 ? 1.0 : smoothstep(uRp * 0.985, uRp * 1.012, distEje);
      vec2 tl = esfera(p, L, uRa);
      float dl = max(tl.y, 0.0) / float(uPasosLuz);
      float lR = 0.0, lM = 0.0;
      for (int j = 0; j < 4; j++) {
        if (j >= uPasosLuz) break;
        float hq = length(rel + L * (dl * (float(j) + 0.5))) - uRp;
        lR += exp(-max(hq, 0.0) / HR) * dl;
        lM += exp(-max(hq, 0.0) / HM) * dl;
      }
      vec3 at = exp(-(BR * (odR + lR) + BM * 1.1 * (odM + lM)));
      sumR += dR * at * sombra;
      sumM += dM * at * sombra;
    }
    float mu = dot(d, L);
    float fR = 3.0 / (16.0 * PI) * (1.0 + mu * mu);
    float g = 0.76;
    float fM = 3.0 / (8.0 * PI) * ((1.0 - g * g) * (1.0 + mu * mu)) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
    vec3 col = uSol * (sumR * BR * fR + sumM * BM * fM);
    // Menos intensidad en el lado diurno; el crepúsculo (luz rasante en el
    // punto del rayo más cercano al planeta) se conserva entero.
    vec3 pc = d * max(-dot(-uCentro, d), 0.0) - uCentro;
    float diurno = smoothstep(0.15, 0.75, dot(normalize(pc), L));
    col *= mix(1.0, 0.6, diurno);
    // Sobre el disco, poca neblina: los marcadores tienen que leerse.
    if (golpea) col *= uSobreDisco;
    col = agx(col, uExposicion);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;
