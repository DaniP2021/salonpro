// Service worker de SalonPro.
//
// Objetivo: que el navegador permita INSTALAR la app y que abra rápido, sin
// cachear nada privado. Solo se guardan el shell y los estáticos; las llamadas
// a /api y los enlaces con token van siempre a la red.

const CACHE = 'salonpro-v1';
const SHELL = [
  '/',
  '/index.html',
  '/reservar',
  '/reservar.html',
  '/css/app.css',
  '/manifest.webmanifest',
  '/reservar.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET') return;

  const url = new URL(pedido.url);
  if (url.origin !== location.origin) return;

  // Nunca cachear API, portal con token ni confirmaciones.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/mi/') || url.pathname.startsWith('/c/')) return;

  const esNavegacion = pedido.mode === 'navigate';
  if (esNavegacion) {
    evento.respondWith(
      fetch(pedido).catch(() => caches.match(pedido).then((c) => c || caches.match('/index.html'))),
    );
    return;
  }

  evento.respondWith(
    fetch(pedido).then((respuesta) => {
      if (respuesta.ok && (url.pathname.startsWith('/css/') || url.pathname.startsWith('/js/') || url.pathname.startsWith('/icons/'))) {
        const copia = respuesta.clone();
        caches.open(CACHE).then((cache) => cache.put(pedido, copia)).catch(() => undefined);
      }
      return respuesta;
    }).catch(() => caches.match(pedido)),
  );
});
