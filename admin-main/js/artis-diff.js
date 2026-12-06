/* Item daftar (link/anggota/nama lain/lagu) yang HILANG bila usulan disetujui.
   Murni, tanpa DOM. Dipakai panel admin (admin-artis.js) dan diuji di tests/artis-diff.test.js. */
(function (root) {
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
    return x.judul || "?";
  }
  function parse(v) { try { var a = JSON.parse(v); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function gone(f, oldJson, newJson) {
    if (["links", "members", "alias", "songs"].indexOf(f) < 0) return [];
    var have = {}; parse(newJson).forEach(function (x) { have[key(f, x)] = 1; });
    return parse(oldJson).filter(function (x) { return !have[key(f, x)]; }).map(function (x) { return label(f, x); });
  }
  var api = { gone: gone };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.GWM_ArtisDiff = api;
})(typeof window !== "undefined" ? window : null);
