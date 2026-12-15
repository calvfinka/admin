/* Batas sesi admin: 10 menit sejak login selesai (sesudah passkey/PIN).
   - Belum 10 menit: panel terbuka lagi tanpa kata sandi (tutup tab / buka ulang / PWA).
   - Sudah 10 menit: sesi dihapus dari perangkat dan layar masuk tampil lagi.
   Ubah SESI_MENIT untuk mengganti lamanya. Penegakan ini di browser (tampilan); data tetap dijaga RLS di Supabase. */
(function () {
  "use strict";
  var SESI_MENIT = 10;
  var KEY = "adm_sesi_mulai";
  var MS = SESI_MENIT * 60 * 1000;
  var warned = false, ending = false;

  function sidFromJwt(t) {
    try { var p = t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); return String(JSON.parse(atob(p)).session_id || ""); }
    catch (e) { return ""; }
  }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }
  function save(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
  function getSid() {
    if (!window.sb) return Promise.resolve("");
    return sb.auth.getSession().then(function (r) {
      var s = r && r.data && r.data.session; return s ? sidFromJwt(s.access_token) : "";
    }, function () { return ""; });
  }

  /* Dipanggil saat login selesai (passkey/PIN berhasil): hitung mundur mulai dari nol. */
  function start(sid) {
    if (sid) { save({ sid: sid, at: Date.now() }); warned = false; return Promise.resolve(); }
    return getSid().then(function (s) { if (s) { save({ sid: s, at: Date.now() }); warned = false; } });
  }

  function endSession() {
    if (ending) return; ending = true;
    try { localStorage.removeItem(KEY); localStorage.removeItem("adm_pk_ok"); sessionStorage.removeItem("adm_pk_ok"); sessionStorage.removeItem("adm_pk_skip"); } catch (e) {}
    var done = function () { location.reload(); };
    if (window.sb) sb.auth.signOut({ scope: "local" }).then(done, done); else done();
  }

  function tick() {
    if (ending) return;
    getSid().then(function (sid) {
      if (!sid) return;                                   /* belum login: tidak ada yang dihitung */
      var v = load();
      if (!v || v.sid !== sid) { save({ sid: sid, at: Date.now() }); return; } /* sesi baru terlihat pertama kali */
      var left = MS - (Date.now() - v.at);
      if (left <= 0) return endSession();
      if (left <= 60000 && !warned && typeof window.toast === "function") { warned = true; window.toast("Sesi berakhir kurang dari 1 menit lagi. Anda akan diminta masuk kembali.", 5000); }
    });
  }

  window.AdminSesi = { start: start, check: tick, menit: SESI_MENIT, sisaMs: function () { var v = load(); return v ? Math.max(0, MS - (Date.now() - v.at)) : null; } };

  tick();
  setInterval(tick, 10000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) tick(); });
  window.addEventListener("focus", tick);
  window.addEventListener("pageshow", tick);
})();
