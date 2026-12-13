/* Service worker panel admin. Tujuan: panel bisa dipasang (PWA) dan cangkangnya tetap terbuka saat sinyal buruk.
   Data (Supabase, login, API) TIDAK pernah di-cache: hanya berkas milik situs ini (HTML/CSS/JS/ikon).
   Naikkan VERSI bila ingin memaksa semua perangkat membuang cache lama. */
var VERSI = "dme-admin-v41";
var SHELL = ["./", "index.html", "gowithdme.html", "manifest.json", "assets/favicon.svg", "assets/icon-192.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSI).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== VERSI; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== self.location.origin) return;   // Supabase, CDN, font: biarkan langsung ke jaringan
  if (u.pathname.slice(-6) === "/sw.js") return;
  // Jaringan dulu supaya panel selalu versi terbaru; cache hanya cadangan saat offline.
  e.respondWith(
    fetch(r).then(function (res) {
      if (res && res.ok && res.type === "basic") { var cp = res.clone(); caches.open(VERSI).then(function (c) { c.put(r, cp); }); }
      return res;
    }).catch(function () {
      return caches.match(r).then(function (m) { return m || (r.mode === "navigate" ? caches.match("index.html") : undefined) || Response.error(); });
    })
  );
});
