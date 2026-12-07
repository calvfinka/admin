/* Dea belajar dari keputusan Pemilik. Dipakai panel admin (Lengkapi dengan Dea, Buat Event Otomatis, Draf artis) dan tab Log Dea.
   - catat(): mencatat usulan yang dicentang (diterima) atau dibuang, lewat RPC dea_keputusan_catat (supabase/dea_belajar.sql).
   - kirim(): daftar domain "blokir" dan "andalan" untuk dikirim ke Worker Dea. Worker hanya MENGETATKAN: sumber dari domain yang sering kamu tolak dilewati,
     bukti tetap diperiksa sama ketat. Gagal membaca = kosong = Dea bekerja seperti biasa.
   - ragu(kolom): kolom yang sering kamu buang; di panel, usulan kolom itu tidak dicentang otomatis.
   Tidak pernah melempar galat dan tidak pernah menahan pekerjaan utama. */
(function (root) {
  var TTL = 600000, S = { data: null, at: 0, load: false, fail: "" };
  var KOL = { organizer: "Penyelenggara", price_label: "Harga", lineup: "Line-up", genre: "Genre", description: "Deskripsi", ticket_url: "Link tiket", source_ig: "Akun IG", end_date: "Tanggal selesai" };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function host(u) { try { return new URL(String(u)).hostname.replace(/^www\./, ""); } catch (e) { return ""; } }
  function rpc(n, a) { try { return Promise.resolve(root.sb.rpc(n, a)); } catch (e) { return Promise.reject(e); } }

  /* Baca pelajaran (cache 10 menit). Selalu menghasilkan Promise yang berhasil: data atau null. */
  function ambil(paksa) {
    if (!paksa && S.data && Date.now() - S.at < TTL) return Promise.resolve(S.data);
    if (!root.sb || !root.sb.rpc) return Promise.resolve(S.data);
    return rpc("dea_belajar", { p_hari: 180 }).then(function (r) {
      if (r && r.error) throw r.error;
      S.data = (r && r.data) || null; S.at = Date.now(); S.fail = ""; return S.data;
    }).catch(function (e) { S.fail = (e && e.message) || "Gagal membaca pelajaran Dea."; return S.data; });
  }
  /* Isi yang dikirim ke Worker; undefined bila belum ada pelajaran. */
  function kirim() {
    return ambil().then(function (d) { return d ? { blokir: (d.blokir || []).slice(0, 60), andalan: (d.andalan || []).slice(0, 60) } : undefined; });
  }
  function ragu(kolom) { return !!(S.data && (S.data.ragu || []).indexOf(kolom) > -1); }

  /* rows: [{aksi, kolom, sumber (tautan), diterima, ref}] */
  function catat(rows) {
    try {
      var p = (rows || []).map(function (r) {
        var d = host(r.sumber); if (!d || !r.kolom) return null;
        return { aksi: String(r.aksi || "event_lengkapi"), kolom: String(r.kolom), domain: d, diterima: !!r.diterima, ref: r.ref == null ? null : String(r.ref) };
      }).filter(Boolean).slice(0, 60);
      if (!p.length) return Promise.resolve(0);
      return rpc("dea_keputusan_catat", { p_rows: p }).then(function (r) { if (r && r.error) return 0; S.at = 0; return p.length; }, function () { return 0; });
    } catch (e) { return Promise.resolve(0); }
  }

  function lepas(domain, pasang, render) {
    rpc("dea_belajar_lepas", { p_domain: domain, p_lepas: !pasang }).then(function (r) {
      if (r && r.error) throw r.error;
      if (root.toast) root.toast(pasang ? "Domain dipasang kembali ke pelajaran." : "Domain dilepas dari pelajaran.");
      return ambil(true);
    }).catch(function (e) { S.fail = (e && e.message) || "Gagal mengubah."; }).then(function () { if (render) render(); });
  }
  function muat(render) {
    if (S.load) return; S.load = true; if (render) render();
    ambil(true).then(function () { S.load = false; if (render) render(); });
  }
  function klik(b, render) {
    var k = b.getAttribute("data-lg");
    if (k === "lepas" || k === "pasang") { lepas(b.getAttribute("data-v2"), k === "pasang", render); return true; }
    return false;
  }

  function html() {
    var d = S.data, h = '<div class="card sc"><h3>Yang sudah dipelajari Dea</h3><p class="meta">Dea mencatat usulan yang kamu centang atau buang (Lengkapi dengan Dea) dan hasil tinjauan usulan artis. Sumber yang hampir selalu kamu tolak dilewati, sumber yang hampir selalu kamu terima didahulukan. Bukti tetap diperiksa sama ketat.</p>';
    if (S.load) return h + '<p class="meta">Memuat…</p></div>';
    if (S.fail) {
      h += '<p class="meta" style="color:var(--err)">' + esc(S.fail) + "</p>" + (/does not exist|schema cache|dea_belajar/i.test(S.fail) ? '<p class="meta">Belajar belum aktif: jalankan <code>supabase/dea_belajar.sql</code> di Supabase SQL Editor.</p>' : "");
      if (!d) return h + "</div>";
    }
    if (!d) return h + '<p class="meta">Belum dimuat.</p></div>';
    h += '<p class="meta"><b>' + (d.total || 0) + "</b> keputusan dalam " + (d.hari || 180) + " hari terakhir.</p>";
    if (!d.total) return h + '<p class="meta">Belum ada keputusan tercatat. Dea mulai belajar setelah kamu memakai tombol Isi di Lengkapi dengan Dea atau menyetujui/menolak usulan artis.</p></div>';
    function baris(dom, cls, lbl, tbl) { return '<div class="row" style="gap:8px;align-items:center;margin:4px 0"><span class="badge ' + cls + '">' + lbl + "</span> <b>" + esc(dom) + "</b>" + tbl + "</div>"; }
    var st = {};
    (d.domain || []).forEach(function (x) { st[x.domain] = x; });
    function stat(dom) { var x = st[dom]; return x ? ' <span class="meta">diterima ' + x.diterima + ", dibuang " + x.dibuang + "</span>" : ""; }
    var lepasBtn = function (dom) { return ' <button class="btn ghost sm" data-lg="lepas" data-v2="' + esc(dom) + '" type="button">Lepas</button>'; };
    if ((d.blokir || []).length) h += "<h4>Dilewati (sering kamu tolak)</h4>" + d.blokir.map(function (x) { return baris(x, "warn", "Dilewati", stat(x) + lepasBtn(x)); }).join("");
    if ((d.andalan || []).length) h += "<h4>Didahulukan (sering kamu terima)</h4>" + d.andalan.map(function (x) { return baris(x, "pub", "Andalan", stat(x) + lepasBtn(x)); }).join("");
    if ((d.ragu || []).length) h += '<h4>Tidak dicentang otomatis</h4><p class="meta">Kolom yang sering kamu buang: ' + d.ragu.map(function (k) { return esc(KOL[k] || k); }).join(", ") + ". Tetap bisa kamu centang sendiri.</p>";
    var lain = (d.domain || []).filter(function (x) { return x.status === "biasa"; });
    if (lain.length) h += "<h4>Domain lain</h4>" + lain.slice(0, 10).map(function (x) { return '<p class="meta" style="margin:2px 0">' + esc(x.domain) + " · diterima " + x.diterima + ", dibuang " + x.dibuang + "</p>"; }).join("");
    if ((d.diabaikan || []).length) h += "<h4>Dilepas dari pelajaran</h4>" + d.diabaikan.map(function (x) { return baris(x, "", "Dilepas", ' <button class="btn ghost sm" data-lg="pasang" data-v2="' + esc(x) + '" type="button">Pasang lagi</button>'); }).join("");
    return h + "</div>";
  }

  root.DEA_BELAJAR = { ambil: ambil, kirim: kirim, ragu: ragu, catat: catat, lepas: lepas, muat: muat, klik: klik, html: html, _S: S };
})(typeof window !== "undefined" ? window : globalThis);
