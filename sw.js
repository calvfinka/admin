/* Service worker panel admin. Tujuan: panel bisa dipasang (PWA) dan cangkangnya tetap terbuka saat sinyal buruk.
   Data (Supabase, login, API) TIDAK pernah di-cache: hanya berkas milik situs ini (HTML/CSS/JS/ikon).
   Juga menampilkan notifikasi push (kabar pembaruan repo / deploy gagal) dan membuka panel saat diketuk.
   Naikkan VERSI bila ingin memaksa semua perangkat membuang cache lama. */
var VERSI = "dme-admin-v46";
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
  /* Obrolan Admin: kolom balas langsung di notifikasi (Chrome Android). Hanya bila server menyertakan token dan alamatnya fungsi balas-chat milik Supabase. */
  var rp = d.kind === "chat" && d.reply && typeof d.reply.tok === "string" && d.reply.tok.length < 600 &&
    /^https:\/\/[a-z0-9-]+\.supabase\.co\/functions\/v1\/balas-chat$/.test(String(d.reply.api || "")) ? { api: d.reply.api, tok: d.reply.tok } : null;
  e.waitUntil(self.registration.showNotification(title, {
    body: String(d.body || "").slice(0, 300),
    tag: String(d.tag || "gwm-admin").slice(0, 80),
    renotify: true,                       /* tag sama (mis. chat) tetap berbunyi lagi, isinya diganti yang terbaru */
    timestamp: ts,
    icon: "assets/icons/icon-192.png",
    badge: "assets/icons/badge-96.png",
    vibrate: urgent ? [180, 80, 180] : [120],
    requireInteraction: urgent,           /* kabar penting (login mencurigakan, laporan, pesanan, chat) tidak hilang sendiri */
    actions: rp ? [{ action: "balas", type: "text", title: "Balas", placeholder: "Tulis balasan\u2026" }, { action: "buka", title: "Buka" }]
                : [{ action: "buka", title: d.kind === "chat" ? "Balas" : "Buka" }, { action: "tutup", title: "Tutup" }],
    data: { url: String(d.url || "/"), kind: String(d.kind || ""), reply: rp }
  }));
});

/* Kirim balasan yang diketik di notifikasi ke fungsi balas-chat, lalu beri tahu hasilnya (notifikasi bertag sama menggantikan yang lama). */
function kirimBalasan(n, r, txt) {
  var tag = n.tag, url = (n.data && n.data.url) || "/";
  var dasar = { tag: tag, icon: "assets/icons/icon-192.png", badge: "assets/icons/badge-96.png" };
  return fetch(r.api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tok: r.tok, text: txt.slice(0, 1000) }) })
    .then(function (res) {
      if (!res.ok) throw new Error("http " + res.status);
      return self.registration.showNotification("Terkirim \u2713", Object.assign({ body: txt.slice(0, 120), silent: true, timestamp: Date.now(), data: { url: url, kind: "chat", reply: null } }, dasar));
    })
    .then(function () { return new Promise(function (ok) { setTimeout(ok, 2500); }); })
    .then(function () { return self.registration.getNotifications({ tag: tag }); })
    .then(function (l) { l.forEach(function (x) { x.close(); }); })
    .catch(function () {
      return self.registration.showNotification("Balasan belum terkirim", Object.assign({ body: "Ketuk untuk membuka Obrolan Admin dan kirim ulang.", requireInteraction: true, timestamp: Date.now(), data: { url: url, kind: "chat", reply: null } }, dasar));
    });
}

/* Hanya alamat di origin panel ini yang dibuka; selain itu jatuh ke beranda panel. Panel yang sudah terbuka dipakai ulang. */
self.addEventListener("notificationclick", function (e) {
  var rp = e.notification.data && e.notification.data.reply, teks = String(e.reply || "").trim();
  e.notification.close();
  if (e.action === "tutup") return;
  if (e.action === "balas" && rp && teks) { e.waitUntil(kirimBalasan(e.notification, rp, teks)); return; }   /* tanpa teks / browser tak mendukung: jatuh ke membuka panel */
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
