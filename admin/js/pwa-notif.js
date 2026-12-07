/* Notifikasi pesanan baru (PWA). Service Worker + Notification API + Supabase Realtime.
   - Sumber pesanan: tabel tpl_orders dan tpl_transactions (yang sudah dipakai menu Template). Hanya BACA; tidak mengubah data.
   - Tanpa Supabase / belum login / izin ditolak: modul diam, panel tetap jalan seperti biasa (data lokal riwayat.json tidak disentuh).
   - Penting: notifikasi muncul selama PWA terbuka atau masih hidup di latar belakang. Untuk notifikasi saat PWA benar-benar ditutup
     dibutuhkan server Web Push (lihat README); sw.js sudah siap menerimanya. */
(function () {
  "use strict";
  var K_ON = "dmeNotifOn", K_ASK = "dmeNotifAsked", K_SEEN = "dmeNotifSeen";
  var SRC = [
    { t: "tpl_orders", go: "pesanan", tab: "order" },
    { t: "tpl_transactions", go: "transaksi", tab: "trx" }
  ];
  var seen = {}, started = false, timer = null, chans = [];

  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function supported() { return "Notification" in window && "serviceWorker" in navigator; }
  function perm() { return supported() ? Notification.permission : "unsupported"; }
  function enabled() { return perm() === "granted" && ls(K_ON) !== "0"; }
  function isAdmin() { return !!window.IB_ADMIN; }

  function reg() {
    if (window.DME_SW_REG) return Promise.resolve(window.DME_SW_REG);
    return navigator.serviceWorker.ready;
  }
  function tampil(d) {
    return reg().then(function (r) {
      return r.showNotification(d.title, {
        body: d.body, icon: "/assets/icons/icon-192.png", badge: "/assets/icons/badge-96.png",
        tag: d.tag || "dme-pesanan", renotify: true, data: { go: d.go || "pesanan" }
      });
    });
  }
  function labelPesanan(row) {
    var n = (row.buyer_name || "Pelanggan").trim(), l = (row.product_name || "Layanan").trim();
    return { title: "Pesanan Baru Masuk", body: n + " · " + l };
  }
  function onRow(src, row) {
    if (!row || !row.id || seen[row.id]) return;
    seen[row.id] = 1; ls(K_SEEN, new Date().toISOString());
    if (!enabled()) return;
    var x = labelPesanan(row); x.go = src.go; x.tag = "dme-" + src.t + "-" + row.id;
    tampil(x).catch(function () {});
    window.dispatchEvent(new CustomEvent("dme:pesanan", { detail: row }));
  }

  /* Cadangan polling (saat Realtime belum aktif di Supabase atau PWA baru dibuka): ambil pesanan yang lebih baru dari terakhir terlihat. */
  function poll() {
    var sb = window.sb; if (!sb || !isAdmin()) return;
    var since = ls(K_SEEN);
    if (!since) { ls(K_SEEN, new Date().toISOString()); return; }   // pertama kali: jangan banjir notifikasi lama
    SRC.forEach(function (s) {
      sb.from(s.t).select("id,buyer_name,product_name,created_at").gt("created_at", since).order("created_at", { ascending: true }).limit(20)
        .then(function (r) { if (r && !r.error && r.data) r.data.forEach(function (row) { onRow(s, row); }); }, function () {});
    });
  }
  function listen() {
    var sb = window.sb; if (!sb || !sb.channel || chans.length) return;
    SRC.forEach(function (s) {
      try {
        var c = sb.channel("dme-pwa-" + s.t).on("postgres_changes", { event: "INSERT", schema: "public", table: s.t }, function (p) { onRow(s, p && p.new); }).subscribe();
        chans.push(c);
      } catch (e) {}
    });
  }
  function start() {
    if (started || !window.sb || !isAdmin()) return;
    started = true; listen(); poll();
    timer = setInterval(function () { if (!document.hidden) poll(); }, 60000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) poll(); });
  }

  /* ---- Navigasi dari ketukan notifikasi ---- */
  function bukaPesanan(go) {
    var side = document.querySelector('#admSide button[data-v="tpljual"]') || document.querySelector('#bnav button[data-v="tpljual"]');
    if (!side) return false;
    side.click();
    var tab = go === "transaksi" ? "trx" : "order", n = 0;
    (function cari() {
      var b = document.querySelector('#tjTabs [data-tab="' + tab + '"]');
      if (b) b.click(); else if (++n < 30) setTimeout(cari, 200);
    })();
    return true;
  }
  var pending = null;
  function goTo(go) { if (!isAdmin() || !bukaPesanan(go)) { pending = go; } }
  navigator.serviceWorker && navigator.serviceWorker.addEventListener("message", function (e) {
    if (e.data && e.data.type === "dme-go") goTo(e.data.go);
  });
  try {
    var q = new URLSearchParams(location.search);
    if (q.get("source") === "notif") { pending = q.get("go") || "pesanan"; history.replaceState(null, "", location.pathname + location.hash); }
  } catch (e) {}

  /* ---- Izin: ditanya sekali, lewat tombol (tidak memaksa) ---- */
  function minta() {
    if (!supported()) return Promise.resolve("unsupported");
    return Notification.requestPermission().then(function (p) { if (p === "granted") ls(K_ON, "1"); render(); start(); return p; });
  }
  function sheet() {
    if (document.getElementById("dmeNotifAsk")) return;
    var b = document.createElement("div"); b.id = "dmeNotifAsk"; b.setAttribute("role", "dialog"); b.setAttribute("aria-label", "Aktifkan notifikasi");
    b.style.cssText = "position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:9998;padding:14px;border-radius:14px;background:#0B3D2E;color:#fff;font:500 14px/1.4 system-ui,sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.4)";
    b.innerHTML = '<b style="display:block;font-size:15px;margin-bottom:4px">Aktifkan notifikasi pesanan?</b>Dapat pemberitahuan di panel atas HP saat ada pesanan baru. Bisa diubah kapan saja di Pengaturan.' +
      '<div style="display:flex;gap:8px;margin-top:10px;justify-content:flex-end"><button type="button" data-a="no" style="font:inherit;border:0;border-radius:8px;padding:9px 14px;background:rgba(255,255,255,.18);color:#fff">Nanti</button><button type="button" data-a="ok" style="font:inherit;font-weight:700;border:0;border-radius:8px;padding:9px 14px;background:#E4501A;color:#fff">Aktifkan</button></div>';
    b.onclick = function (x) {
      var a = x.target.getAttribute && x.target.getAttribute("data-a"); if (!a) return;
      ls(K_ASK, "1"); b.remove(); if (a === "ok") minta();
    };
    document.body.appendChild(b);
  }
  function maybeAsk() {
    if (!supported() || perm() !== "default" || ls(K_ASK) === "1") return;
    sheet();
  }

  /* ---- Halaman Pengaturan > Notifikasi Pesanan ---- */
  function render() {
    var box = document.getElementById("pwaNotifBody"); if (!box) return;
    var p = perm(), on = enabled(), esc = window.esc || function (s) { return String(s); };
    var st = p === "unsupported" ? "Perangkat/browser ini belum mendukung notifikasi." :
      p === "denied" ? "Izin diblokir. Buka pengaturan situs/aplikasi di HP > Notifikasi > Izinkan, lalu muat ulang." :
      on ? "Aktif. Pesanan baru akan muncul di panel atas HP." :
      p === "granted" ? "Izin ada, tetapi notifikasi dimatikan di aplikasi ini." : "Belum diaktifkan.";
    var db = window.sb ? "Tersambung ke Supabase." : "Supabase belum diatur: panel memakai data lokal, notifikasi pesanan otomatis tidak aktif (tombol Test tetap bisa dipakai).";
    var h = '<p><b>Status:</b> ' + esc(st) + '</p><p class="meta">' + esc(db) + '</p><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">';
    if (p === "unsupported" || p === "denied") h += '';
    else if (on) h += '<button type="button" class="btn" data-n="off">Matikan Notifikasi</button>';
    else h += '<button type="button" class="btn pri" data-n="on">Aktifkan Notifikasi</button>';
    if (p !== "unsupported") h += '<button type="button" class="btn" data-n="test">Test Notifikasi</button>';
    h += '</div><p class="meta" id="pwaNotifMsg" style="margin-top:8px"></p>';
    box.innerHTML = h;
  }
  function say(t) { var m = document.getElementById("pwaNotifMsg"); if (m) m.textContent = t || ""; }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("#pwaNotifBody [data-n]"); if (!b) return;
    var a = b.getAttribute("data-n");
    if (a === "on") {
      ls(K_ON, "1"); ls(K_ASK, "1");
      if (perm() === "granted") { render(); start(); say("Notifikasi diaktifkan."); }
      else minta().then(function (p) { say(p === "granted" ? "Notifikasi diaktifkan." : "Izin tidak diberikan."); });
    } else if (a === "off") { ls(K_ON, "0"); render(); say("Notifikasi dimatikan di perangkat ini."); }
    else if (a === "test") {
      if (perm() !== "granted") { minta().then(function (p) { if (p === "granted") b.click(); else say("Izin belum diberikan."); }); return; }
      tampil({ title: "Pesanan Baru Masuk", body: "Budi Santoso · Template GWM Magazine (contoh)", tag: "dme-test", go: "pesanan" })
        .then(function () { say("Test terkirim. Lihat panel atas HP."); }, function () { say("Gagal menampilkan notifikasi."); });
    }
  });
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest('button[data-v="pwanotif"]')) render(); });

  /* ---- Mulai setelah admin login ---- */
  var n = 0, iv = setInterval(function () {
    n++;
    if (isAdmin() && window.sb) {
      clearInterval(iv); start(); render();
      if (pending) { var g = pending; pending = null; goTo(g); }
      setTimeout(maybeAsk, 2500);
    } else if (n > 120) clearInterval(iv);
  }, 1000);
  render();
})();
