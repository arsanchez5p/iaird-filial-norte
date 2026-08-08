// service-worker.js — cachea únicamente el "shell" estático de la app (HTML/CSS/JS/ícones)
// para que la PWA sea instalable y abra sin conexión. NUNCA cachea peticiones al backend
// (Apps Script) porque esas respuestas contienen datos privados: se excluyen explícitamente.

const VERSION_CACHE = 'iaird-shell-v1.0.1'; // incrementar en cada release mayor (ver docs/README.md)

const ARCHIVOS_SHELL = [
  './',
  './index.html',
  './offline.html',
  './manifest.json',
  './css/styles.css',
  './js/app.js',
  './js/api.js',
  './js/auth.js',
  './js/session.js',
  './js/db.js',
  './js/router.js',
  './js/state.js',
  './js/utils.js',
  './js/components.js',
  './js/dashboard.js',
  './js/auditores.js',
  './js/membresias.js',
  './js/comunicaciones.js',
  './js/admin.js'
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(VERSION_CACHE)
      .then((cache) => cache.addAll(ARCHIVOS_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nombres) => Promise.all(
        nombres.filter((n) => n !== VERSION_CACHE).map((n) => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (evento) => {
  const url = new URL(evento.request.url);

  // Nunca intervenir peticiones al backend de Apps Script ni a Google Identity Services:
  // deben ir siempre a la red y jamás guardarse en caché (contienen datos privados o auth).
  if (url.hostname.includes('script.google.com') || url.hostname.includes('accounts.google.com') || url.hostname.includes('googleusercontent.com')) {
    return; // deja pasar la petición sin interceptarla
  }

  // Solo interceptamos peticiones GET del propio origen (el shell estático).
  if (evento.request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  evento.respondWith(
    caches.match(evento.request).then((respuestaCacheada) => {
      if (respuestaCacheada) return respuestaCacheada;
      return fetch(evento.request)
        .then((respuestaRed) => {
          // Cachea copias frescas de archivos del shell para la próxima vez sin conexión.
          const clon = respuestaRed.clone();
          caches.open(VERSION_CACHE).then((cache) => cache.put(evento.request, clon));
          return respuestaRed;
        })
        .catch(() => {
          if (evento.request.mode === 'navigate') return caches.match('./offline.html');
          return new Response('', { status: 503, statusText: 'Sin conexión' });
        });
    })
  );
});
