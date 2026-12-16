/* Logika murni (tanpa DOM) untuk antrean Edit teks: baris daftar, selisih tambah/hapus, dan rencana "Setujui semua".
   Dipakai admin-artis.js, diuji di tests/artis-batch.test.js.
   Aturan aman: usulan HANYA ikut "Setujui semua" bila tidak menghapus item, tidak bertabrakan dengan usulan lain
   untuk isian yang sama pada artis yang sama, dan bukan usulan otomatis. Sisanya ditahan untuk dicek satu per satu. */
(function (root) {
  var LISTS = ["links", "members", "alias", "songs", "discography"];
  var D = typeof require === "function" ? require("./artis-diff.js") : (root && root.GWM_ArtisDiff);
  function parse(v) { try { var a = JSON.parse(v); return Array.isArray(a) ? a : null; } catch (e) { return null; } }
  function one(f, x) {
    x = x || {};
    if (f === "links") return (x.platform || "?") + ": " + (x.url || "") + (x.is_primary ? " (utama)" : "");
    if (f === "members") return (x.nama || "?") + (x.peran ? " — " + x.peran : "") + " (" + (x.tahun_masuk || "?") + "–" + (x.tahun_keluar || "kini") + ", " + (x.status || "aktif") + ")";
    if (f === "alias") return (x.nama_lain || "?") + (x.keterangan ? " (" + x.keterangan + ")" : "");
    if (f === "discography" && D) return D.dline(x);
    return x.judul || "?";
  }
  /* Baris teks per item (tanpa nomor urut). null bila bukan daftar atau JSON rusak. */
  function lines(f, v) {
    if (LISTS.indexOf(f) < 0) return null;
    var a = parse(v);
    return a ? a.map(function (x) { return one(f, x); }) : null;
  }
  /* Selisih daftar: yang ditambah dan yang dihapus/diubah. null bila salah satu sisi tidak bisa dibaca. */
  function delta(f, oldV, newV) {
    if (f === "discography" && D && (oldV == null || oldV === "" || parse(oldV)) && (newV == null || newV === "" || parse(newV))) {
      var d = D.diff(f, oldV == null || oldV === "" ? "[]" : oldV, newV == null || newV === "" ? "[]" : newV);
      return { add: d.add.map(D.dline), del: d.del.map(D.dline), chg: d.chg.map(function (c) { return { from: D.dline(c.from), to: D.dline(c.to), judul: c.to.judul, rinci: ubah(c.from, c.to) }; }) };
    }
    var o = oldV == null || oldV === "" ? [] : lines(f, oldV), n = newV == null || newV === "" ? [] : lines(f, newV);
    if (!o || !n) return null;
    var so = {}, sn = {};
    o.forEach(function (s) { so[s] = 1; }); n.forEach(function (s) { sn[s] = 1; });
    return { add: n.filter(function (s) { return !so[s]; }), del: o.filter(function (s) { return !sn[s]; }) };
  }
  var KOLOM = { jenis: "jenis", tahun: "tahun", catatan: "catatan" };
  /* Bagian yang berubah pada satu rilisan: ["jenis: Single → Album", ...]. */
  function ubah(a, b) {
    var out = [], J = { single: "Single", ep: "EP", album: "Album", kolaborasi: "Kolaborasi", lainnya: "Lainnya" };
    function v(k, x) { var t = x == null ? "" : String(x).trim(); if (k === "jenis") return J[t || "single"] || t; return t || "(kosong)"; }
    if (String(a.judul || "").trim() !== String(b.judul || "").trim()) out.push("judul: " + v("judul", a.judul) + " → " + v("judul", b.judul));
    Object.keys(KOLOM).forEach(function (k) { if (v(k, a[k]) !== v(k, b[k])) out.push(KOLOM[k] + ": " + v(k, a[k]) + " → " + v(k, b[k])); });
    return out;
  }
  /* Nilai lama yang dipakai membandingkan: data artis SAAT INI bila sudah dibaca (r.lama_kini), kalau tidak yang tersimpan saat diajukan. */
  function eff(r) { return r.lama_kini != null ? r.lama_kini : r.nilai_lama; }
  function gid(r) { return r.artist_id || (r.artists && r.artists.slug) || ("?" + r.id); }
  function nama(r) { return (r.artists && r.artists.nama_panggung) || "(artis dihapus)"; }
  /* edits: baris artist_edits (urut terlama dulu); gone: fungsi (field, lama, baru) -> daftar item yang hilang. */
  function plan(edits, gone) {
    gone = gone || function () { return []; };
    var count = {}, groups = [], idx = {}, hold = {};
    edits.forEach(function (r) { var k = gid(r) + "|" + r.field; count[k] = (count[k] || 0) + 1; });
    edits.forEach(function (r) {
      var g = gid(r), gi = idx[g];
      if (gi == null) { gi = idx[g] = groups.length; groups.push({ id: g, slug: (r.artists && r.artists.slug) || "", nama: nama(r), items: [], safe: [], held: [] }); }
      var G = groups[gi], why = null;
      if (!r.artists) why = "artis tidak ditemukan";
      else if (gone(r.field, eff(r), r.nilai_baru).length) why = "menghapus item";
      else if (r.stale) why = "data artis sudah berubah sejak diajukan";
      else if (count[g + "|" + r.field] > 1) why = "ada usulan lain untuk isian yang sama";
      else if (/^\[Otomatis\]/.test(r.alasan || "")) why = "usulan otomatis";
      G.items.push(r);
      if (why) { G.held.push(r); hold[r.id] = why; } else G.safe.push(r);
    });
    var safe = [].concat.apply([], groups.map(function (g) { return g.safe; }));
    return { groups: groups, hold: hold, safe: safe, heldN: edits.length - safe.length };
  }
  var api = { lines: lines, delta: delta, plan: plan, eff: eff };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.GWM_ArtisBatch = api;
})(typeof window !== "undefined" ? window : null);
