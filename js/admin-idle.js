/* Keluar otomatis bila tidak ada aktivitas. Dipakai bersama oleh panel GoWithDME dan Jurnal Koneksi.
   Ubah MENIT untuk mengganti batas waktu. Ini lapisan tambahan di browser; keamanan data tetap dijaga login dan aturan di Supabase. */
(function () {
  "use strict";
  var MENIT = 7;                 // batas tidak aktif sebelum keluar otomatis
  var PERINGATAN_DETIK = 30;     // peringatan muncul sekian detik sebelum keluar
  var keluarJalan = false, bar = null, sid = "", tulis = 0;
  var BATAS = MENIT * 60000;
  // Waktu aktivitas terakhir disimpan, supaya batas tetap berlaku walau halaman/PWA ditutup lalu dibuka lagi.
  var KUNCI = "dme_idle:" + location.pathname.replace(/(\.html|\/)$/, "");
  function baca() { try { return JSON.parse(localStorage.getItem(KUNCI)) || {}; } catch (e) { return {}; } }
  function simpan() { tulis = Date.now(); try { localStorage.setItem(KUNCI, JSON.stringify({ sid: sid, t: tulis })); } catch (e) {} }
  function idSesi(t) { try { return JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).session_id || ""; } catch (e) { return ""; } }

  function klien() {
    try { if (window.sb && window.sb.auth) return window.sb; } catch (e) {}
    try { if (typeof db !== "undefined" && db && db.auth) return db; } catch (e) {}
    return null;
  }
  function tutupBar() { if (bar) { bar.remove(); bar = null; } }
  function tanda() {
    if (!sid) return;                                            // sesi belum diperiksa: jangan menimpa catatan lama
    var v = baca(), n = Date.now();
    if (v.sid === sid && n - v.t >= BATAS) { periksa(); return; } // sudah lewat batas: sentuhan tidak menghidupkan lagi
    tutupBar(); if (n - tulis > 5000) simpan();
  }
  ["pointerdown", "keydown", "scroll", "touchstart", "mousemove"].forEach(function (ev) {
    window.addEventListener(ev, tanda, { passive: true, capture: true });
  });

  function tampilBar(sisa) {
    if (!bar) {
      bar = document.createElement("div");
      bar.setAttribute("role", "alert");
      bar.style.cssText = "position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:99999;max-width:92vw;background:#1b1f1d;color:#fff;border:1px solid #E4501A;border-radius:12px;padding:12px 16px;font:14px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);display:flex;gap:12px;align-items:center";
      bar.innerHTML = '<span id="dmeIdleT"></span><button type="button" style="background:#E4501A;color:#fff;border:0;border-radius:8px;padding:6px 12px;font:inherit;font-weight:600;cursor:pointer">Tetap masuk</button>';
      bar.querySelector("button").addEventListener("click", tanda);
      document.body.appendChild(bar);
    }
    bar.querySelector("#dmeIdleT").textContent = "Sesi berakhir dalam " + sisa + " detik karena tidak ada aktivitas.";
  }

  function keluar(c) {
    var b = document.getElementById("admOutM") || document.getElementById("admOut");   // GoWithDME: pakai tombol Keluar bawaan
    if (b) { b.click(); return; }
    try { sessionStorage.clear(); } catch (e) {}
    var muat = function () { location.reload(); };
    c.auth.signOut({ scope: "local" }).then(muat, muat);
  }

  function periksa() {
    if (keluarJalan) return;
    var c = klien(); if (!c) return;
    c.auth.getSession().then(function (r) {
      var ses = r && r.data && r.data.session;
      if (!ses) { sid = ""; tutupBar(); return; }                 // belum login: tidak ada yang perlu ditutup
      sid = idSesi(ses.access_token) || ses.user.id;
      var v = baca();
      if (v.sid !== sid) { simpan(); return; }                    // login baru: mulai menghitung
      var diam = Date.now() - v.t;
      if (diam >= BATAS) { if (keluarJalan) return; keluarJalan = true; tutupBar(); keluar(c); }
      else if (diam >= BATAS - PERINGATAN_DETIK * 1000) tampilBar(Math.max(1, Math.ceil((BATAS - diam) / 1000)));
      else tutupBar();
    }, function () {});
  }
  periksa();
  setInterval(periksa, 5000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) periksa(); });
})();
