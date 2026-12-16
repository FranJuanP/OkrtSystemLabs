<div align="center">

# ◈ AETHER
### Global Intelligence System

**by [OkrtSystem Labs](https://github.com/franjuanp)**

[![Version](https://img.shields.io/badge/version-2.0-00FFC8?style=flat-square&labelColor=0D1B2E)]()
[![Countries](https://img.shields.io/badge/countries-217-FF8C00?style=flat-square&labelColor=0D1B2E)]()
[![Categories](https://img.shields.io/badge/risk_categories-16-FF3355?style=flat-square&labelColor=0D1B2E)]()
[![Modules](https://img.shields.io/badge/modules-4-A259FF?style=flat-square&labelColor=0D1B2E)]()
[![No Server](https://img.shields.io/badge/backend-none-00FF88?style=flat-square&labelColor=0D1B2E)]()
[![AI](https://img.shields.io/badge/AI-Ollama%20%C2%B7%20clave%20propia-FFD700?style=flat-square&labelColor=0D1B2E)]()

*Sistema público de inteligencia de riesgos globales. 217 países y 16 categorías calculados con 63 indicadores oficiales, globo 3D con eventos de las últimas 72 horas, feed de alertas y flujos financieros. Sin servidor y sin backend.*

**[→ Ver en vivo](https://franjuanp.github.io/OkrtSystemLabs/)**

---

</div>

## ¿Qué es AETHER?

AETHER es un ecosistema modular de inteligencia de riesgos globales. Son páginas estáticas, servidas desde GitHub Pages e instalables como PWA, con todo el motor analítico en el navegador: sin servidor, sin base de datos y sin backend.

Los datos se descargan de fuentes públicas con trabajos de GitHub Actions: los indicadores cada semana y los eventos cada media hora. Cada dato lleva su valor, año, fuente y enlace, y la metodología está publicada en [`METHODOLOGY.md`](METHODOLOGY.md) y en la página de metodología de la web.

---

## Arquitectura del ecosistema

```
OkrtSystem Labs · AETHER v2.0
│
├── index.html              Panel principal (217 países · 16 categorías)
├── aether-globe-v3.html    Globo 3D con riesgo, arcos y eventos
├── aether-signal.html      Feed de alertas y eventos
├── aether-vector.html      Flujos financieros globales
├── metodologia.html        Metodología y procedencia de los datos
│
├── data/latest.json        Indicadores (trabajo semanal, en el repositorio)
├── data/events.json        Eventos, conflicto y mercados (cada despliegue)
├── data/vector.json        Flujos de Vector
│
└── mcp/aether-mcp.mjs      Servidor MCP local para agentes
```

Todos los módulos se abren desde la cabecera del panel (⬡ SIGNAL · ⬡ VECTOR · 🌐 GLOBE).

---

## Módulos

### 🌍 Panel principal · `index.html`

- **217 países** con puntuación en **16 categorías** de riesgo, calculada con datos oficiales
- **Eventos recientes por país**: lo ocurrido en las últimas 72 horas, el conflicto según GDELT y los mercados de predicción que preguntan por el país
- **Shock Simulator**: 8 escenarios predefinidos o perturbaciones manuales que se propagan por la cascada
- **Proyección temporal** con 400 simulaciones Monte Carlo y bandas p10/p50/p90
- **Red de correlaciones** medida entre los 217 países, con cadenas de riesgo
- **Termómetro de riesgo** con las 8 categorías más altas
- **Ranking mundial** filtrable por región, categoría y orden
- **Capa operativa**: brief, explicabilidad por categoría y watchlist persistente
- **Exportación** de los eventos de un territorio (CSV y GeoJSON) y de la watchlist (CSV)
- **IA** con Ollama en local o con un proveedor y tu propia clave: predicciones, escenarios y chat con el contexto del país

---

### 🌐 Globo 3D · `aether-globe-v3.html`

Construido sobre **Three.js**:

- **Textura NASA Blue Marble** con mezcla día/noche en un shader GLSL y luces de ciudades en la cara nocturna
- **Imagen de cine**: la escena se pinta en un destino HDR (coma flotante de 16 bits) con salida sRGB. El tone mapping AgX va solo en la luz natural (planeta, atmósfera y nubes), para que los marcadores conserven el color exacto de su categoría. Bloom selectivo en las luces nocturnas, los marcadores, los arcos y las ondas; se aplica alrededor de cada marcador y no encima, así que no cambia el tono de la categoría (comprobado con simulación de deuteranopía y protanopía en `tests/unit/color-globo.test.mjs`). Atmósfera con dispersión de Rayleigh y Mie y banda crepuscular en el terminador, reflejo del sol en el mar con máscara de agua, nubes iluminadas por el sol con su sombra, y acabado con grano, viñeta y aberración cromática
- **Calidad automática** alta, media o baja según los fps de los 3 primeros segundos, con ajuste dinámico; el móvil empieza en media. `?calidad=alto|medio|bajo` la fija
- **Capa de nubes** animada y 5.000 estrellas de fondo
- **217 países** con marcadores por nivel de riesgo, los mismos números que el panel
- **Eventos de las últimas 72 horas** con color y forma por categoría (conflicto rombo, seguridad cuadrado, sismo círculo con ondas, incendio triángulo, ciber hexágono; volcán, clima, salud y otros en gris con su forma). La gravedad va en el tamaño y el brillo del halo: los colores de categoría no usan rojo, naranja, amarillo ni verde, que son la escala de riesgo de los países, y se distinguen con deuteranopía y protanopía y sobre el globo de día y de noche. Leyenda plegable abajo a la izquierda. Al pulsar uno se abre su ficha con fuente, cifras y enlace
- **Sucesos de GDELT** con su código CAMEO completo en español (p. ej. «193 Enfrentamiento con armas ligeras»), clasificados por sus actores: Conflicto si hay ejército, rebeldes o insurgentes (aunque también haya policía) o un Estado contra otro; Seguridad si interviene policía, delincuencia o justicia sin actores armados; sin actores que lo atribuyan, «Violencia sin atribuir» en gris, solo con 3 fuentes o más. Solo agresión, combate y violencia masiva (raíces 18–20); protesta y coerción (14 y 17) cuentan solo en el resumen por país. Solo sucesos principales de su artículo y con dos fuentes o más. CRÍTICO exige Conflicto, al menos 3 fuentes y Goldstein ≤ −9
- **92 arcos geopolíticos** en 6 tipos (conflicto, tensión, sanción, energía, alianza y proxy). Empiezan ocultos y se muestran con GLOBAL o con un tipo
- **Panel del país**: puntuación, categoría dominante, eventos recientes, conflicto GDELT y tensiones relacionadas
- **Capas en vivo** (arriba a la derecha; sin clave ni proxy):
  - **◎ SISMOS** (encendida): terremotos M4,5+ de las últimas 24 h, leídos de USGS por el navegador cada 5 min, con tamaño por magnitud; el nivel PAGER va solo en la ficha
  - **⬡ CIBER**: caídas de conectividad a Internet por país en las últimas 24 h (IODA) como un hexágono en el marcador del país, recuento de publicaciones de víctimas de ransomware (RansomLook) y un panel con las vulnerabilidades que CISA ha añadido al catálogo KEV en los últimos 7 días, cada una con su probabilidad EPSS (FIRST). IODA y RansomLook los descarga GitHub Actions (`tools/fetch-ciber.mjs`, cada 15 min y cada hora) y el globo los lee del propio sitio (`data/ioda.json`, `data/ransomware.json`); KEV y EPSS, el navegador cada hora
  - **▲ INCENDIOS**: incendios forestales en curso en EEUU con su perímetro (NIFC · WFIGS), tamaño por superficie y halo según contención. Refresco cada 30 min
  - **◐ VISTA**: modo térmico FLIR o de visión nocturna, con un pase de shader sobre el render del globo
  - Cada lectura se guarda en el navegador; si una fuente falla, la capa enseña la última copia de menos de 24 h, marcada como tal, o «SIN DATOS», y el resto sigue funcionando

**Controles:** arrastrar para rotar · scroll para zoom · pulsar un país o un evento para ver su detalle

**Texturas:** de dominio público de la NASA. Día: Blue Marble, NASA's Goddard Space Flight Center; Blue Marble Next Generation data courtesy of Reto Stöckli (NASA/GSFC) ([colección Blue Marble de NASA Visible Earth](https://visibleearth.nasa.gov/collection/1484/blue-marble), [Blue Marble: Next Generation](https://visibleearth.nasa.gov/images/5935/blue-marble-next-generation)). Noche: Black Marble ([Night Lights 2012 – The Black Marble](https://www.earthobservatory.nasa.gov/images/79803/night-lights-2012-the-black-marble), [Earth at Night](https://svs.gsfc.nasa.gov/gallery/earthat-night-imagery/)). Las nubes también son de la NASA. Están autoalojadas en `assets/img` en WebP y en dos resoluciones: 4k para el nivel alto y 2k para el medio y el bajo (nubes 2k y 1k). La máscara de agua (`earth-water.webp`) se deduce del propio Blue Marble con `tools/build-texturas.mjs`, que también genera las versiones reducidas

---

### ⬡ Signal · `aether-signal.html`

Feed de alertas con fuentes públicas reales:

| Fuente | Contenido | Cómo llega |
|--------|-----------|------------|
| **USGS** | Terremotos M4,5+ de los últimos 7 días, con alerta PAGER | Navegador y proceso periódico |
| **NASA EONET** | Eventos naturales activos (incendios, volcanes, tormentas) | Navegador y proceso periódico |
| **OMS** | Brotes notificados (Disease Outbreak News) | Navegador y proceso periódico |
| **GDELT** | Noticias de conflicto, geopolítica y economía | Navegador y proceso periódico |
| **GDELT · eventos** | Sucesos violentos con el lugar donde ocurrieron | Proceso periódico |
| **GDACS** | Alertas de desastre de la ONU y la Comisión Europea | Proceso periódico |
| **NOAA SWPC** | Clima espacial: escalas G, S y R activas | Proceso periódico |
| **ReliefWeb** | Pendiente: su API exige un `appname` aprobado | No se consulta |

**Funcionalidades:** filtros por categoría (incluida clima espacial), ordenación por recencia, severidad o categoría, ficha de detalle por evento, ticker, estado de cada fuente y refresco cada 5 minutos.

---

### ⬡ Vector · `aether-vector.html`

Visualización **Sankey** de flujos financieros globales con datos de Banco Mundial, FMI y BIS:

- 🔴 **Deuda soberana** · 🟡 **Comercio exterior** · 🟢 **Inversión directa** · 🟣 **Remesas** · 🔵 **Reservas de divisas**
- Filtros por tipo de flujo y región, umbral de volumen, detalle por nodo y por corredor

---

## Las 16 categorías de riesgo

| # | Categoría | | # | Categoría |
|---|-----------|---|---|-----------|
| 1 | 💰 Económico | | 9 | ⚡ Energético |
| 2 | 🌐 Geopolítico | | 10 | 📊 Demográfico |
| 3 | 🏥 Sanitario | | 11 | 🏙️ Urbano/Infra. |
| 4 | 🌡️ Climático | | 12 | 🔬 Ciencia/I+D |
| 5 | 👥 Cohesión social | | 13 | ⚖️ Justicia/DDHH |
| 6 | 💻 Tecnológico | | 14 | 💳 Financiero |
| 7 | 🌽 Seg. alimentaria | | 15 | 🌊 Océanos |
| 8 | 🧠 Salud mental | | 16 | 🦠 Bioseguridad |

Los indicadores de cada categoría, su fuente y su dirección de riesgo están en [`METHODOLOGY.md`](METHODOLOGY.md).

---

## Motor analítico: cinco capas

1. **Score base.** Cada indicador se convierte en el percentil de riesgo del país entre 217. La categoría es la media de sus indicadores y el índice mezcla, a partes iguales, la media de las categorías y la de las tres peores.
2. **Tendencia.** El ritmo de cada categoría, en puntos de riesgo por año, medido entre los dos últimos datos publicados de sus indicadores.
3. **Correlación.** Matriz 16×16 medida entre los 217 países. Cuando dos categorías que suelen ir juntas están las dos altas, la tarjeta añade un ajuste que se muestra aparte de la base.
4. **Cascada.** Los shocks se propagan entre categorías con fuerza, retardo y decaimiento, con impactos de segundo y tercer orden. **Es un modelo ilustrativo**: su matriz y los pesos de resiliencia son supuestos explícitos, no estimaciones.
5. **Monte Carlo.** 400 simulaciones con semilla. El ruido del estado inicial depende de la confianza de cada dato y el de la tendencia de su dispersión.

La formulación completa está en [`METHODOLOGY.md`](METHODOLOGY.md).

**Componentes:** `src/core/scoring.js` (puntuación, ritmo y correlación), `src/dashboard/sim-core.js` (cascada y Monte Carlo, también en un Web Worker), `src/dashboard/engine.js` (panel).

---

## Fuentes de datos

**Indicadores** (semanal, sin clave): Banco Mundial (WDI, WGI y UHC) · INFORM Risk del JRC · UCDP · ND-GAIN · FMI COFER · Tesoro de EEUU TIC · Natural Earth.

**Eventos** (cada despliegue, sin clave): USGS · NASA EONET · OMS · GDACS · GDELT (noticias y exportación de eventos) · NOAA SWPC.

**Mercados de predicción** (cada despliegue, sin clave): Polymarket · Manifold.

**Capas en vivo del globo** (sin clave): USGS, CISA KEV (espejo oficial en GitHub, porque el JSON de cisa.gov no manda cabeceras de CORS), FIRST EPSS y NIFC WFIGS desde el navegador; IODA (Georgia Tech) y RansomLook desde GitHub Actions, publicados como JSON estático en el propio sitio.

**Vector:** Banco Mundial · FMI · BIS.

Licencias y detalle de cada fuente en [`METHODOLOGY.md`](METHODOLOGY.md).

---

## Instalación y uso

### Uso directo

```
https://franjuanp.github.io/OkrtSystemLabs/
```

### Desarrollo local

```bash
npm ci
npm run dev            # servidor de desarrollo de Vite
npm run build          # construir dist/
npm run preview        # servir dist/ en http://localhost:8080

npm run datos          # descargar los indicadores (data/latest.json)
npm run eventos        # descargar eventos, conflicto y mercados (data/events.json)
npm run test:unit      # pruebas unitarias
npm run test:todo      # unitarias, build y pruebas de navegador
```

### Despliegue

El sitio se construye con Vite y se publica desde `.github/workflows/deploy-pages.yml` en cada push a `main`. El trabajo `eventos.yml` lanza un despliegue cada media hora para refrescar los eventos.

> **Ajuste que hay que hacer una sola vez:** en *Settings → Pages → Build and deployment → Source*, elegir **«GitHub Actions»** en lugar de «Deploy from a branch».

### IA con Ollama en local

> **Por qué no `OLLAMA_ORIGINS="*"` ni `OLLAMA_HOST=0.0.0.0`:** con `*` cualquier web que visites puede hablar con tu Ollama desde tu propio navegador (leer tus modelos y lanzarles peticiones), y con `0.0.0.0` lo expones además a toda tu red local, sin autenticación. Por eso se listan solo los dos orígenes desde los que se sirve AETHER y Ollama escucha únicamente en `127.0.0.1`, que es lo que hace por defecto.

```powershell
# Windows PowerShell
taskkill /F /IM ollama.exe
$env:OLLAMA_ORIGINS="https://franjuanp.github.io,http://localhost:8080"
ollama serve
```

```bash
# Linux / macOS
OLLAMA_ORIGINS="https://franjuanp.github.io,http://localhost:8080" ollama serve
```

```bash
ollama pull mistral
```

### IA con tu propia clave

En la barra de IA del panel se puede elegir **Anthropic, OpenAI, Google Gemini u OpenRouter** y escribir tu propia clave:

- La clave se guarda **solo en tu navegador**: en la sesión, o recordada si marcas *Recordar*. *Olvidar* la borra.
- Se envía **solo al proveedor elegido**, en una cabecera y nunca en la URL. AETHER no tiene servidor y no la ve.
- No se escribe en consola, no entra en ninguna exportación y se borra de los mensajes de error.
- La política de seguridad de la página solo permite conectar con esos cuatro proveedores y con Ollama en local.
- **El repositorio no contiene ninguna clave.** Cada consulta la paga la cuenta del proveedor de quien la hace.

### Servidor MCP

`mcp/aether-mcp.mjs` permite que un agente (Claude Desktop, Claude Code, Cursor) consulte AETHER: riesgo de un país, ranking, tendencias, eventos recientes y conflicto. Sin dependencias ni claves. Instrucciones en [`mcp/README.md`](mcp/README.md).

```bash
npm run mcp
```

---

## Stack tecnológico

| Capa | Tecnología |
|------|-----------|
| **Visualización 3D** | Three.js · shaders GLSL · WebGL |
| **Visualización 2D** | D3 (selección, arrastre y fuerzas) · Canvas |
| **Build** | Vite · vite-plugin-pwa (service worker y manifiesto) |
| **Datos** | GitHub Actions · JSON validado con esquema (Ajv) |
| **Pruebas** | Vitest (unitarias) · Playwright con Chromium y WebKit (navegador) |
| **IA** | Ollama en local · Anthropic, OpenAI, Gemini u OpenRouter con clave propia |
| **Agentes** | Servidor MCP por stdio, sin dependencias |

---

## Limitaciones conocidas

- Las puntuaciones son **relativas** entre 217 países: un CRÍTICO dice que el país está entre los peores, no que haya cruzado un umbral absoluto.
- Los indicadores tienen años distintos según la fuente; cada dato muestra el suyo.
- La cascada es un modelo ilustrativo; sirve para explorar cómo se encadenan los riesgos, no para predecir cifras.
- GDELT mide cobertura de prensa, no víctimas. Los mercados de predicción son el precio de preguntas concretas, no una medida del riesgo.
- Los 92 arcos del globo y los temas de vigilancia del panel son capas editoriales escritas a mano.
- ReliefWeb no se consulta hasta tener un `appname` aprobado.
- El globo no dibuja el contorno de los países, así que las caídas de IODA se marcan con un hexágono en la capital y no rellenando el país. Con una sola fuente de IODA no se marca. Con dos o más a la vez, la gravedad sale de cuánto cae la señal de cada fuente respecto a su línea base (mediana de los 7 días anteriores), dividido por una caída de referencia propia de cada fuente (BGP 5 %, sondeo activo 25 %, telescopio y Google 50 %), tomando la segunda mayor: la que al menos dos fuentes confirman. GRAVE ≥ 2, MODERADA ≥ 1, LEVE ≥ 0,5. Los `score` de IODA no se usan. Para recalibrar, el despliegue guarda un histórico diario de 30 días (`data/ioda-historico.json`, con rotación automática) con las caídas por fuente de cada país con dos fuentes a la vez.
- El despliegue programado corre cada 15 min, pero los eventos se renuevan como mucho cada 30 (si la copia publicada es más reciente se reutiliza), GDELT solo baja las exportaciones nuevas con una ventana móvil de 24 h (caché de Actions) y, si ningún fichero de datos ha cambiado, no se reconstruye ni se publica nada.
- **El cron de GitHub no cumple esos 15 min.** GitHub no garantiza los trabajos programados: los retrasa o los descarta cuando tiene carga, y en repositorios gratuitos con cron frecuentes lo hace a menudo. `eventos.yml` estaba programado cada 30 min (48 ejecuciones al día) desde el 18 oct 2026 y cada 15 (96) desde el 15 dic, y nunca ha pasado de 7 ejecuciones programadas en un día (de 1 a 3 en diciembre), y el `datos.yml` semanal (lunes 05:17 UTC) arranca con 5,5 a 17,5 h de retraso. Cuando se dispara, todo funciona: descarga, comparación y despliegue terminan en éxito. Así que `descargado` en `data/events.json` puede tener varias horas (el 16 dic 2026 a las 10:30 de Madrid, 09:30 UTC, la copia publicada era de las 07:41 UTC: 1 h 49 min, sin ninguna ejecución programada en medio; `descargado` va en UTC, con la Z final) sin que nada esté roto. No es un bucle de reutilización: una copia se reutiliza solo si tiene menos de 30 min y `tools/datos-cambiados.mjs` despliega siempre que lo publicado tenga más de 6 h. Para refrescar a mano, en Actions lanza «Refrescar eventos» o «Desplegar en GitHub Pages» (`workflow_dispatch`). Entre una publicación y otra, Signal sigue consultando USGS, EONET, la OMS y GDELT en vivo desde el navegador, y el globo lee en vivo los sismos, KEV, EPSS y los incendios; la capa EVENTOS del globo, en cambio, solo lee `data/events.json`.
- RansomLook no trae el país de la víctima, así que no hay reparto por país; solo el recuento y los grupos. Nunca se publican nombres de víctimas.

---

## Autoría y licencia

**© OkrtSystem Labs. Todos los derechos reservados.** La reproducción, distribución o uso comercial no autorizado está prohibido.

### Aviso de copia no oficial

Cuando AETHER se abre desde un host que no es `franjuanp.github.io`, `localhost` o `127.0.0.1`, muestra un aviso discreto de copyright en una esquina. La aplicación sigue funcionando con normalidad.

> **Esto no es una medida de seguridad.** Todo el código se ejecuta en el navegador de quien visita la página y cualquiera puede quitar el aviso de una copia. Es, exactamente, un aviso de autoría. La protección real de la obra es la legal: el copyright y los términos de uso.

### Seguridad

- Política de seguridad de contenido (CSP) por página, con la lista exacta de orígenes a los que se conecta.
- `referrer` en `no-referrer`.
- Todo texto que llega de fuentes externas se escapa antes de pintarse; hay pruebas de XSS en cada cambio.

---

<div align="center">

**AETHER** es una herramienta de investigación e inteligencia estratégica.
Los análisis son estimaciones orientativas y no deben usarse como única fuente para decisiones críticas.

---

*© 2025 OkrtSystem Labs · AETHER Global Intelligence System*
*[franjuanp.github.io/OkrtSystemLabs](https://franjuanp.github.io/OkrtSystemLabs)*

</div>
