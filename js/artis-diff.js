/* Perbandingan daftar usulan artis (link/anggota/nama lain/lagu/diskografi). Murni, tanpa DOM.
   - gone: item yang HILANG bila usulan disetujui (persetujuan mengganti seluruh daftar).
   - diff: tambah / ubah / hapus per item (dipakai untuk diskografi).
   - same: apakah dua nilai (JSON daftar atau teks) sama secara isi; dipakai mendeteksi data yang sudah berubah (stale).
   Dipakai panel admin (admin-artis.js) dan diuji di tests/artis-diff.test.js. */
(function (root) {
  var LISTS = ["links", "members", "alias", "songs", "discography"];
  var JENIS = { single: "Single", ep: "EP", album: "Album", kolaborasi: "Kolaborasi", lainnya: "Lainnya" };
  function s(v) { return v == null ? "" : String(v).trim(); }
  function key(f, x) {
    x = x || {};
    var k = f === "links" ? (x.platform || "") + " " + (x.url || "") : f === "members" ? x.nama : f === "alias" ? x.nama_lain : x.judul;
    return String(k || "").toLowerCase();
  }
  function label(f, x) {
    x = x || {};
    if (f === "links") return (x.platform || "?") + ": " + (x.url || "");
    if (f === "members") return x.nama || "?";
    if (f === "alias") return x.nama_lain || "?";
    if (f === "discography") return (x.judul || "?") + " (" + (JENIS[x.jenis || "single"] || x.jenis) + (x.tahun ? ", " + x.tahun : "") + ")";
    return x.judul || "?";
  }
  /* Satu baris terbaca per item diskografi: Judul · Album · 2020 · catatan. */
  function dline(x) {
    x = x || {};
    return (x.judul || "?") + " · " + (JENIS[x.jenis || "single"] || x.jenis) + (x.tahun ? " · " + x.tahun : "") + (x.catatan ? " · " + x.catatan : "");
  }
  function parse(v) { try { var a = JSON.parse(v); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  /* Bentuk baku satu item (nilai dirapikan) supaya perbandingan tidak tertipu spasi, angka vs teks, atau null vs kosong. */
  function canon(f, x) {
    x = x || {};
    if (f === "links") return [s(x.platform).toLowerCase(), s(x.url), x.is_primary ? "1" : "0"].join("|");
    if (f === "members") return [s(x.nama), s(x.peran), s(x.tahun_masuk), s(x.tahun_keluar), s(x.status) || "aktif"].join("|");
    if (f === "alias") return [s(x.nama_lain), s(x.keterangan)].join("|");
    if (f === "discography") return [s(x.judul), s(x.jenis) || "single", s(x.tahun), s(x.catatan)].join("|");
    return s(x.judul);
  }
  function gone(f, oldJson, newJson) {
    if (LISTS.indexOf(f) < 0) return [];
    if (f === "discography") return diff(f, oldJson, newJson).del.map(function (x) { return label(f, x); });
    var have = {}; parse(newJson).forEach(function (x) { have[key(f, x)] = 1; });
    return parse(oldJson).filter(function (x) { return !have[key(f, x)]; }).map(function (x) { return label(f, x); });
  }
  /* Tambah / ubah / hapus per item. Item dipasangkan lewat kunci (judul untuk diskografi); yang persis sama dilewati;
     yang kuncinya sama tapi isinya beda = "ubah" ({from,to}). Judul kembar dipasangkan berurutan. */
  function diff(f, oldJson, newJson) {
    var o = parse(oldJson), n = parse(newJson), out = { add: [], del: [], chg: [], same: 0 };
    var byKey = {};
    n.forEach(function (x) { var k = key(f, x); (byKey[k] = byKey[k] || []).push(x); });
    var restOld = [];
    o.forEach(function (x) {
      var arr = byKey[key(f, x)], c = canon(f, x), i = -1;
      if (arr) for (var j = 0; j < arr.length; j++) if (canon(f, arr[j]) === c) { i = j; break; }
      if (i >= 0) { arr.splice(i, 1); out.same++; } else restOld.push(x);
    });
    restOld.forEach(function (x) {
      var arr = byKey[key(f, x)];
      if (arr && arr.length) out.chg.push({ from: x, to: arr.shift() }); else out.del.push(x);
    });
    Object.keys(byKey).forEach(function (k) { byKey[k].forEach(function (x) { out.add.push(x); }); });
    /* urutan tambahan mengikuti urutan usulan */
    var order = n.map(function (x) { return x; });
    out.add.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
    return out;
  }
  /* Sama isinya? Daftar dibandingkan tanpa peduli urutan, kecuali lagu (urutan array = urutan tampil).
     Teks biasa dibandingkan setelah dirapikan. null dan kosong dianggap sama. */
  function same(f, a, b) {
    if (LISTS.indexOf(f) < 0) return s(a) === s(b);
    var ca = parse(a).map(function (x) { return canon(f, x); }), cb = parse(b).map(function (x) { return canon(f, x); });
    if (f !== "songs") { ca.sort(); cb.sort(); }
    return ca.length === cb.length && ca.every(function (v, i) { return v === cb[i]; });
  }
  var api = { gone: gone, diff: diff, same: same, canon: canon, dline: dline, label: label };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.GWM_ArtisDiff = api;
})(typeof window !== "undefined" ? window : null);
