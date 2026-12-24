// Makes the site installable as a web app. Page navigations are left to the browser, so redirects and routes are untouched.
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (event) { event.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function (event) {
  if (event.request.mode === 'navigate' || event.request.method !== 'GET') return;
  event.respondWith(fetch(event.request));
});
