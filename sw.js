/* Service worker panel admin. Tujuan: panel bisa dipasang (PWA), cangkangnya tetap terbuka saat sinyal buruk,
   dan menampilkan notifikasi pesanan baru di panel atas HP.
   Data (Supabase, login, API) TIDAK pernah di-cache: hanya berkas milik situs ini (HTML/CSS/JS/ikon).
   Naikkan VERSI bila ingin memaksa semua perangkat membuang cache lama. */
var VERSI = "dme-admin-v22";
var SHELL = ["./", "index.html", "manifest.json", "assets/favicon.svg", "assets/icons/icon-192.png", "assets/icons/badge-96.png"];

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

/* ---- Notifikasi ---- */
function tampil(d) {
  d = d || {};
  return self.registration.showNotification(d.title || "Pesanan Baru Masuk", {
    body: d.body || "", icon: "/assets/icons/icon-192.png", badge: "/assets/icons/badge-96.png",
    tag: d.tag || "dme-pesanan", renotify: true, data: { go: d.go || "pesanan" }
  });
}
// Dari halaman (Realtime Supabase / uji coba)
self.addEventListener("message", function (e) {
  if (e.data && e.data.type === "dme-notify") e.waitUntil(tampil(e.data));
});
// Cadangan bila nanti ada Web Push dari server (payload JSON {title, body, go, tag})
self.addEventListener("push", function (e) {
  var d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(tampil(d));
});
// Ketuk notifikasi: buka/fokus PWA lalu arahkan ke halaman pesanan
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var go = (e.notification.data && e.notification.data.go) || "pesanan";
  var url = "/?source=notif&go=" + encodeURIComponent(go);
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf(self.location.origin) === 0 && "focus" in c) {
        c.postMessage({ type: "dme-go", go: go });
        return c.focus();
      }
    }
    return self.clients.openWindow(url);
  }));
});
