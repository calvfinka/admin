/* Log kerja Dea. Dipakai panel admin (tab AI (Dea) > Log Dea) dan draf-artis.html.
   DEA_LOG.tulis({aksi,status,ringkas,detail,ms}) mencatat satu tindakan lewat RPC dea_log_tulis (supabase/dea_log.sql).
   Gagal mencatat TIDAK pernah mengganggu pekerjaan: catatan disimpan sementara di browser (30 terakhir) dan tetap tampil di tab Log. */
(function (root) {
  var LOKAL = "gwm_dea_log_lokal", NAMA = { lengkapi_cari: "Lengkapi: cari sumber", lengkapi_simpan: "Lengkapi: simpan isian", event_auto: "Buat Event Otomatis", artis_draf: "Draf artis: minta draf", artis_kirim: "Draf artis: kirim usulan" };
  var S = { rows: [], total: 0, filter: "", load: false, fail: "", off: 0, lokal: [] };

  function potong(v, n) { v = String(v == null ? "" : v); return v.length > n ? v.slice(0, n) + "…" : v; }
  /* Buang apa pun yang mirip rahasia dan perpendek teks panjang sebelum disimpan. */
  function bersih(x, d) {
    d = d || 0; if (x == null || d > 4) return null;
    if (typeof x === "string") return potong(x.replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, "$1***").replace(/(eyJ[A-Za-z0-9_-]{10,})/g, "***"), 300);
    if (typeof x === "number" || typeof x === "boolean") return x;
    if (Array.isArray(x)) return x.slice(0, 20).map(function (v) { return bersih(v, d + 1); });
    if (typeof x === "object") { var o = {}; Object.keys(x).slice(0, 30).forEach(function (k) { if (/token|secret|key|password|authorization/i.test(k)) return; o[k] = bersih(x[k], d + 1); }); return o; }
    return null;
  }
  function simpanLokal(e) {
    try { var a = JSON.parse(localStorage.getItem(LOKAL) || "[]"); a.unshift(e); localStorage.setItem(LOKAL, JSON.stringify(a.slice(0, 30))); } catch (x) {}
  }
  function bacaLokal() { try { return JSON.parse(localStorage.getItem(LOKAL) || "[]"); } catch (x) { return []; } }
  function tulis(o) {
    try {
      var e = { aksi: String(o.aksi || "lain"), status: o.status === "gagal" || o.status === "sebagian" ? o.status : "ok", ringkas: potong(o.ringkas, 600), detail: bersih(o.detail), ms: Math.max(0, Math.round(o.ms || 0)), created_at: new Date().toISOString() };
      var sb = root.sb;
      if (!sb || !sb.rpc) { e.lokal = "Supabase belum siap"; simpanLokal(e); return Promise.resolve(false); }
      return Promise.resolve(sb.rpc("dea_log_tulis", { p_aksi: e.aksi, p_status: e.status, p_ringkas: e.ringkas, p_detail: e.detail, p_ms: e.ms })).then(function (r) {
        if (r && r.error) { e.lokal = r.error.message || "RPC ditolak"; simpanLokal(e); return false; }
        return true;
      }, function (er) { e.lokal = (er && er.message) || "Gagal"; simpanLokal(e); return false; });
    } catch (x) { return Promise.resolve(false); }
  }

  /* ---- tampilan tab "Log Dea" ---- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function waktu(t) { var d = new Date(t); return isNaN(d) ? "" : d.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Jakarta" }) + " WIB"; }
  function lama(ms) { return !ms ? "" : ms < 1000 ? ms + " md" : (ms / 1000).toFixed(1) + " dtk"; }
  function semua() { return S.lokal.concat(S.rows); }
  function htmlLog() {
    var h = '<div class="card sc"><h3>Log kerja Dea</h3><p class="meta">Catatan tiap tindakan Dea di panel ini: tahap yang dikerjakan, hasilnya, dan penyebab bila gagal. Hanya Pemilik yang bisa melihat.</p>' +
      '<div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn ' + (S.filter ? "ghost" : "pri") + ' sm" data-lg="f" data-v2="" type="button">Semua</button><button class="btn ' + (S.filter === "gagal" ? "pri" : "ghost") + ' sm" data-lg="f" data-v2="gagal" type="button">Gagal</button><button class="btn ' + (S.filter === "sebagian" ? "pri" : "ghost") + ' sm" data-lg="f" data-v2="sebagian" type="button">Sebagian</button>' +
      '<button class="btn ghost sm" data-lg="muat" type="button">Muat ulang</button><button class="btn ghost sm" data-lg="salin" type="button">Salin laporan galat</button><button class="btn ghost sm" data-lg="bersih" type="button">Hapus log &gt; 30 hari</button></div></div>';
    if (S.load) return h + '<p class="meta">Memuat…</p>';
    if (S.fail) h += '<div class="card sc"><p class="meta" style="color:var(--err)">' + esc(S.fail) + "</p>" + (/does not exist|schema cache|dea_log/i.test(S.fail) ? '<p class="meta">Log belum aktif: jalankan <code>supabase/dea_log.sql</code> di Supabase SQL Editor.</p>' : "") + "</div>";
    var rows = semua().filter(function (r) { return !S.filter || r.status === S.filter; });
    if (!rows.length) return h + '<p class="meta">Belum ada catatan' + (S.filter ? " dengan status ini" : "") + ".</p>";
    h += rows.map(function (r) {
      var cls = r.status === "ok" ? "pub" : "warn", lbl = r.status === "ok" ? "Berhasil" : r.status === "gagal" ? "Gagal" : "Sebagian";
      return '<div class="card sc" style="margin:8px 0"><b>' + esc(NAMA[r.aksi] || r.aksi) + '</b> <span class="badge ' + cls + '">' + lbl + '</span> <span class="meta">· ' + esc(waktu(r.created_at)) + (r.ms ? " · " + esc(lama(r.ms)) : "") + (r.lokal ? " · hanya di browser ini (" + esc(r.lokal) + ")" : "") + "</span>" +
        '<p style="margin:6px 0;overflow-wrap:anywhere">' + esc(r.ringkas) + "</p>" +
        (r.detail ? '<details><summary class="meta">Rincian</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;margin:6px 0">' + esc(JSON.stringify(r.detail, null, 1)) + "</pre></details>" : "") + "</div>";
    }).join("");
    if (S.rows.length < S.total) h += '<div class="row"><button class="btn ghost sm" data-lg="lagi" type="button">Tampilkan lebih banyak</button></div>';
    return h;
  }
  function html() { return (root.DEA_BELAJAR ? root.DEA_BELAJAR.html() : "") + htmlLog(); }
  function muat(render, lagi) {
    if (!lagi && root.DEA_BELAJAR) root.DEA_BELAJAR.muat(render);
    if (S.load) return; var sb = root.sb; S.lokal = bacaLokal(); S.fail = "";
    if (!sb) { S.fail = "Supabase belum siap."; return render(); }
    if (!lagi) { S.rows = []; S.off = 0; }
    S.load = true; render();
    Promise.resolve(sb.rpc("dea_log_baca", { p_status: S.filter || null, p_limit: 30, p_offset: S.off })).then(function (r) {
      if (r.error) throw r.error; var d = r.data || {}; S.rows = S.rows.concat(d.rows || []); S.total = d.total || 0; S.off = S.rows.length;
    }).catch(function (e) { S.fail = (e && e.message) || "Gagal membaca log."; }).then(function () { S.load = false; render(); });
  }
  function laporan() {
    var g = semua().filter(function (r) { return r.status !== "ok"; }).slice(0, 10);
    if (!g.length) return "Tidak ada galat tercatat.";
    return g.map(function (r) { return "[" + waktu(r.created_at) + "] " + (NAMA[r.aksi] || r.aksi) + " (" + r.status + "): " + r.ringkas + (r.detail ? "\n" + JSON.stringify(r.detail) : ""); }).join("\n\n");
  }
  function klik(b, render) {
    var k = b.getAttribute("data-lg");
    if (root.DEA_BELAJAR && root.DEA_BELAJAR.klik(b, render)) return;
    if (k === "f") { S.filter = b.getAttribute("data-v2") || ""; return muat(render); }
    if (k === "muat") return muat(render);
    if (k === "lagi") return muat(render, true);
    if (k === "salin") { var t = laporan(); var ok = function () { if (root.toast) root.toast("Laporan galat disalin."); }; try { navigator.clipboard.writeText(t).then(ok, function () { root.prompt("Salin laporan:", t); }); } catch (e) { root.prompt("Salin laporan:", t); } return; }
    if (k === "bersih") {
      if (!root.confirm("Hapus log yang lebih tua dari 30 hari?")) return;
      Promise.resolve(root.sb.rpc("dea_log_bersih", { p_hari: 30 })).then(function (r) { if (r.error) throw r.error; if (root.toast) root.toast(r.data + " baris dihapus."); muat(render); }).catch(function (e) { S.fail = (e && e.message) || "Gagal menghapus."; render(); });
    }
  }
  root.DEA_LOG = { tulis: tulis, html: html, muat: muat, klik: klik, bersih: bersih, laporan: laporan };
})(typeof window !== "undefined" ? window : globalThis);
