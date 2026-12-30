/* Service worker for a sheet-backed mobile PWA
 *
 * v1 bug: './' was cached, and hosts answer that with a redirect. Safari refuses
 * to let a service worker answer a navigation with a redirected response
 * ("Response served by service worker has redirections"), so reopening the app
 * failed. Fixed by never caching './' and by rebuilding every stored response
 * so the redirect flag is stripped.
 */

var CACHE = 'job-tracker-v10';

var SHELL = [
  './index.html',
  './manifest.webmanifest',
  './icons/day-180.png',
  './icons/night-180.png',
  './icons/night-192.png',
  './icons/night-512.png'
];

/* Rebuilds a response without the redirect flag. */
function clean(res) {
  if (!res) return Promise.resolve(res);
  if (!res.redirected) return Promise.resolve(res);
  return res.blob().then(function (body) {
    return new Response(body, {
      status: 200,
      statusText: 'OK',
      headers: res.headers
    });
  });
}

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(SHELL.map(function (url) {
        return fetch(url, { redirect: 'follow', cache: 'reload' })
          .then(clean)
          .then(function (res) { if (res && res.ok) return c.put(url, res); })
          .catch(function () { /* one missing file must not abort the install */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (err) { return; }

  // Sign-in and the API always go straight to the network.
  if (url.hostname.indexOf('google.com') >= 0 ||
      url.hostname.indexOf('googleusercontent.com') >= 0 ||
      url.hostname.indexOf('gstatic.com') >= 0) return;

  if (url.origin !== self.location.origin) return;

  // Navigation: network first, cache as fallback. Always cleaned.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { redirect: 'follow' })
        .then(clean)
        .then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(CACHE).then(function (c) { c.put('./index.html', copy); });
          }
          return res;
        })
        .catch(function () {
          return caches.match('./index.html').then(function (hit) {
            return hit || new Response(
              '<h1>No connection</h1><p>Reopen when you are back online.</p>',
              { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
          });
        })
    );
    return;
  }

  // Own assets: cache first, refresh in the background.
  e.respondWith(
    caches.match(req).then(function (hit) {
      var net = fetch(req, { redirect: 'follow' })
        .then(clean)
        .then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(CACHE).then(function (c) { c.put(req, copy); });
          }
          return res;
        })
        .catch(function () { return hit; });
      return hit || net;
    })
  );
});
