// Cambia VERSION cada vez que subas una versión nueva del juego.
const VERSION = 'v51';
const CACHE = 'thiago-olivia-' + VERSION;
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './js/ajedrez-datos.js',
  './js/ajedrez-motor.js',
  './js/ajedrez-piezas.js',
  './js/ajedrez.js',
  './js/album-datos.js',
  './js/album-pegatinas.js',
  './js/album.js',
  './js/aviso-ios.js',
  './js/calculo.js',
  './js/cuadra-dibujo.js',
  './js/cuadra-logica.js',
  './js/cuadra.js',
  './js/cocina-dibujo.js',
  './js/cocina-logica.js',
  './js/cocina.js',
  './js/cubo-examen.js',
  './js/escuela-logica.js',
  './js/escuela.js',
  './js/inicio.js',
  './js/nucleo.js',
  './js/pausa.js',
  './js/piano-musica.js',
  './js/piano.js',
  './js/rubik-capas.js',
  './js/rubik-modelo.js',
  './js/rubik.js',
  './js/thiago-puente.js',
  './audio/ajedrez.mp3',
  './audio/cocina.mp3',
  './audio/cuadra.mp3',
  './audio/escuela.mp3',
  './audio/legado-0.mp3',
  './audio/legado-1.mp3',
  './audio/legado-2.mp3',
  './audio/legado-3.mp3',
  './audio/legado-4.mp3',
  './audio/legado-5.mp3',
  './audio/legado-6.mp3',
  './audio/piano.mp3',
  './audio/rubik.mp3',
  './img/abu.png',
  './img/tomasa.png',
  './img/juanfran.png',
  './img/kpop.webp',
  './img/lila.webp',
  './img/logo.jpg',
  './img/monstruos.webp',
  './img/mundo-0.webp',
  './img/mundo-1.webp',
  './img/mundo-2.webp',
  './img/mundo-3.webp',
  './img/mundo-4.webp',
  './img/mundo-5.webp',
  './img/olivia.png',
  './img/rosa.png',
  './img/thiago.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('thiago-olivia-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Primero la copia guardada (arranca al instante y sin conexión);
// en segundo plano se descarga la versión nueva si hay red.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const key = req.mode === 'navigate' ? './index.html' : req;
  e.respondWith(
    caches.open(CACHE).then(cache =>
      cache.match(key, { ignoreSearch: true }).then(hit => {
        const net = fetch(req).then(res => {
          if (res && res.ok) cache.put(key, res.clone());
          return res;
        }).catch(() => hit);
        if (hit) { e.waitUntil(net); return hit; }
        return net;
      })
    )
  );
});
