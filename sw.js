/* Service worker panel admin. Tujuan: panel bisa dipasang (PWA) dan cangkangnya tetap terbuka saat sinyal buruk.
   Data (Supabase, login, API) TIDAK pernah di-cache: hanya berkas milik situs ini (HTML/CSS/JS/ikon).
   Juga menampilkan notifikasi push (kabar pembaruan repo / deploy gagal) dan membuka panel saat diketuk.
   Naikkan VERSI bila ingin memaksa semua perangkat membuang cache lama. */
var VERSI = "dme-admin-v35";
var SHELL = ["./", "index.html", "manifest.json", "assets/favicon.svg", "assets/icon-192.png"];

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

/* ---- Notifikasi push (dikirim Edge Function push-ringkasan ke langganan aplikasi admin) ---- */
self.addEventListener("push", function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : "" }; }
  var title = String(d.title || "GoWithDME Admin").slice(0, 120);
  var urgent = d.urgent === true;
  var ts = Number(d.ts); if (!ts || ts > Date.now() + 6e4) ts = Date.now();
  e.waitUntil(self.registration.showNotification(title, {
    body: String(d.body || "").slice(0, 300),
    tag: String(d.tag || "gwm-admin").slice(0, 80),
    renotify: true,                       /* tag sama (mis. chat) tetap berbunyi lagi, isinya diganti yang terbaru */
    timestamp: ts,
    icon: "assets/icons/icon-192.png",
    badge: "assets/icons/badge-96.png",
    vibrate: urgent ? [180, 80, 180] : [120],
    requireInteraction: urgent,           /* kabar penting (login mencurigakan, laporan, pesanan, chat) tidak hilang sendiri */
    actions: [{ action: "buka", title: d.kind === "chat" ? "Balas" : "Buka" }, { action: "tutup", title: "Tutup" }],
    data: { url: String(d.url || "/"), kind: String(d.kind || "") }
  }));
});

/* Hanya alamat di origin panel ini yang dibuka; selain itu jatuh ke beranda panel. Panel yang sudah terbuka dipakai ulang. */
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  if (e.action === "tutup") return;
  var target;
  try { target = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin); } catch (x) { target = null; }
  if (!target || target.origin !== self.location.origin) target = new URL("/", self.location.origin);
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (new URL(c.url).origin === self.location.origin && c.focus) {
        return c.focus().then(function (w) { return (w && w.navigate) ? w.navigate(target.href) : self.clients.openWindow(target.href); })
          .catch(function () { return self.clients.openWindow(target.href); });
      }
    }
    return self.clients.openWindow(target.href);
  }));
});
