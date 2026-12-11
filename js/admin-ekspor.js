/* Panel "Unduh CSV" di tiap halaman admin. Hanya membaca; hak akses tetap ditentukan RLS/RPC Supabase untuk akun yang masuk. */
(function (root) {
  var T = function (label, tabel) { return { label: label, tabel: tabel }; };
  var R = function (label, rpc, arg, hal) { return { label: label, rpc: rpc, arg: arg, hal: hal }; };
  var EV = [T("Event & pendakian", "events"), T("Poster", "posters")];
  var SET = {
    dash: EV, review: EV, list: EV, form: EV,
    forum: [T("Grup", "forum_groups"), T("Postingan", "forum_posts"), T("Balasan", "forum_replies"), T("Laporan", "forum_reports"), T("Blokir", "forum_bans"), T("Pelanggaran", "forum_strikes")],
    words: [T("Kata terlarang", "prohibited_words"), T("Pelanggaran kata", "word_violations")],
    sponsor: [R("Lead sponsor", "admin_list_sponsor_leads", { p_status: null, p_limit: 500 })],
    iklan: [R("Iklan", "admin_list_ads")],
    blog: [T("Artikel blog", "blog_posts"), T("Pemeriksaan blog", "blog_checks")],
    arsip: [T("Arsip blog", "arsip_blog"), T("Impor arsip", "arsip_impor")],
    template: [T("Template", "templates"), T("Versi template", "tpl_versions")],
    artis: [T("Artis", "artists"), T("Tautan artis", "artist_links"), T("Anggota", "artist_members"), T("Lagu", "artist_songs"), T("Usulan edit", "artist_edits"), T("Riwayat", "artist_history"), T("Laporan", "artist_reports")],
    stats: [R("Statistik 30 hari", "admin_stats", { p_days: 30 }), R("Pengguna", "admin_users", { p_q: null }, 30)],
    email: [R("Riwayat email (100 terbaru)", "email_log_list", { p_limit: 100 }), R("Pengaturan email", "email_notif_get")],
    push: [R("Ringkasan notifikasi", "admin_push_overview"), R("Statistik 14 hari", "admin_push_stats", { p_days: 14 })],
    ai: [R("Statistik AI 30 hari", "admin_ai_stats", { p_days: 30 })],
    admins: [R("Daftar admin", "admin_staff_list"), R("Log aktivitas (500 terbaru)", "admin_audit_list", { p_limit: 500 })]
  };
  var RAHASIA = /secret|token|password|p256dh|^auth$|endpoint|api_?key/i;
  var obj = function (v) { return v && typeof v === "object" && !Array.isArray(v); };
  function bersih(v) { if (Array.isArray(v)) return v.map(bersih); if (!obj(v)) return v; var o = {}; Object.keys(v).forEach(function (k) { if (!RAHASIA.test(k)) o[k] = bersih(v[k]); }); return o; }
  /* Jawaban RPC bisa daftar, {rows: [...]}, atau ringkasan berisi beberapa daftar. */
  function baris(d) {
    if (d == null) return [];
    if (Array.isArray(d)) return d.map(function (x) { return obj(x) ? x : { nilai: x }; });
    if (!obj(d)) return [{ nilai: d }];
    if (Array.isArray(d.rows)) return baris(d.rows);
    var out = [];
    Object.keys(d).forEach(function (k) {
      var v = d[k];
      if (Array.isArray(v)) baris(v).forEach(function (x) { out.push(Object.assign({ bagian: k }, x)); });
      else out.push(Object.assign({ bagian: k }, obj(v) ? v : { nilai: v }));
    });
    return out;
  }
  function sel(v) {
    if (v == null) return "";
    var s = (typeof v === "object" ? JSON.stringify(v) : String(v)).replace(/\r?\n/g, " ");
    if (typeof v !== "number" && /^\s*[=+\-@\t]/.test(s)) s = "'" + s;
    return /[",;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function csv(rows) {
    rows = bersih(rows);
    var kolom = [];
    rows.forEach(function (r) { Object.keys(r).forEach(function (k) { if (kolom.indexOf(k) < 0) kolom.push(k); }); });
    return "\ufeff" + [kolom.map(sel).join(",")].concat(rows.map(function (r) { return kolom.map(function (k) { return sel(r[k]); }).join(","); })).join("\r\n");
  }
  async function ambil(sb, s) {
    var semua = [], r;
    if (s.rpc && !s.hal) { r = await sb.rpc(s.rpc, s.arg); if (r.error) throw r.error; return { rows: baris(r.data), potong: false }; }
    var urut = !!s.tabel;
    while (semua.length < 20000) {
      if (s.tabel) {
        var q = sb.from(s.tabel).select("*"); if (urut) q = q.order("id");
        r = await q.range(semua.length, semua.length + 999);
        if (r.error && urut && r.error.code === "42703") { urut = false; continue; }
      } else r = await sb.rpc(s.rpc, Object.assign({}, s.arg, { p_limit: s.hal, p_offset: semua.length }));
      if (r.error) throw r.error;
      var b = s.tabel ? r.data || [] : baris(r.data);
      if (!b.length) return { rows: semua, potong: false };
      semua = semua.concat(b);
    }
    return { rows: semua, potong: true };
  }
  root.AdminEkspor = { csv: csv, baris: baris, ambil: ambil, SET: SET };
  if (typeof document === "undefined") return;
  function el(tag, props) { return Object.assign(document.createElement(tag), props || {}); }
  Object.keys(SET).forEach(function (v) {
    var view = document.getElementById("v_" + v); if (!view) return;
    var box = el("div", { className: "card" }), row = el("div"), pilih = el("select"), tombol = el("button", { type: "button", className: "btn", textContent: "Unduh CSV" }), pesan = el("p", { className: "meta" });
    row.style.cssText = "display:flex;flex-wrap:wrap;gap:8px"; box.style.marginTop = "16px";
    pilih.style.cssText = "flex:1 1 180px;min-width:0;min-height:44px"; tombol.style.minHeight = "44px";
    pilih.setAttribute("aria-label", "Pilih data"); pesan.setAttribute("role", "status");
    SET[v].forEach(function (s, i) { pilih.append(el("option", { value: i, textContent: s.label })); });
    row.append(pilih, tombol); box.append(el("h3", { textContent: "Unduh data (CSV)" }), row, pesan); view.append(box);
    tombol.onclick = async function () {
      var s = SET[v][pilih.value]; tombol.disabled = true; pesan.textContent = "Menyiapkan...";
      try {
        if (!root.sb) throw new Error("Supabase gagal dimuat.");
        var h = await ambil(root.sb, s);
        if (!h.rows.length) { pesan.textContent = "Tidak ada data (atau akun ini tidak punya akses)."; return; }
        var a = el("a", { href: URL.createObjectURL(new Blob([csv(h.rows)], { type: "text/csv;charset=utf-8" })), download: s.label.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + new Date().toLocaleDateString("sv-SE") + ".csv" });
        document.body.append(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
        pesan.textContent = h.rows.length + " baris diunduh." + (h.potong ? " Dibatasi 20.000 baris." : "");
      } catch (e) { pesan.textContent = "Gagal: " + (e && e.message || e); }
      finally { tombol.disabled = false; }
    };
  });
})(typeof window !== "undefined" ? window : globalThis);
