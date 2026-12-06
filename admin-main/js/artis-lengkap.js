/* Kartu "Halaman belum lengkap" di tab Artis: artis mana yang masih kosong dan bagian apa. Hanya membaca. */
(function (root) {
  var TEKS = [["bio_singkat", "bio"], ["genre", "genre"], ["kota_asal", "kota"]];
  var ANAK = [["artist_links", "tautan"], ["artist_members", "anggota"], ["artist_songs", "lagu"], ["artist_photos", "foto"]];
  function hitung(artis, anak) {
    var ada = anak.map(function (rows) { var s = {}; rows.forEach(function (r) { s[r.artist_id] = 1; }); return s; });
    return artis.map(function (a) {
      var k = TEKS.filter(function (t) { return !String(a[t[0]] || "").trim(); }).map(function (t) { return t[1]; });
      ANAK.forEach(function (t, i) { if (!ada[i][a.id]) k.push(t[1]); });
      return { slug: a.slug, nama: a.nama_panggung || a.slug, kosong: k };
    }).filter(function (x) { return x.kosong.length; }).sort(function (a, b) { return b.kosong.length - a.kosong.length || a.nama.localeCompare(b.nama); });
  }
  root.ArtisLengkap = { hitung: hitung };
  if (typeof document === "undefined") return;
  var view = document.getElementById("v_artis"); if (!view || !root.sb) return;
  function el(tag, text, cls) { var e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
  var box = el("div", "", "card"), info = el("p", "Memuat...", "meta"), saring = el("select"), daftar = el("div"), lagi = el("button", "Tampilkan lebih banyak", "btn");
  box.id = "arKosong"; saring.style.cssText = "width:100%;min-height:44px"; saring.setAttribute("aria-label", "Saring bagian kosong");
  [""].concat(TEKS.concat(ANAK).map(function (t) { return t[1]; })).forEach(function (v) { var o = el("option", v ? "Tanpa " + v : "Semua yang belum lengkap"); o.value = v; saring.append(o); });
  lagi.type = "button"; lagi.style.minHeight = "44px"; lagi.hidden = true;
  box.append(el("h3", "Halaman belum lengkap"), info, saring, daftar, lagi);
  var host = document.getElementById("arDraf"); if (host) host.insertAdjacentElement("afterend", box); else view.appendChild(box);
  var data = [], total = 0, n = 10, sibuk = false;
  function render() {
    var f = data.filter(function (x) { return !saring.value || x.kosong.indexOf(saring.value) > -1; });
    info.textContent = f.length + " dari " + total + " artis" + (saring.value ? " belum punya " + saring.value + "." : " belum lengkap.");
    daftar.textContent = "";
    f.slice(0, n).forEach(function (x) {
      var row = el("div"), teks = el("div"), a = el("a", "Isi dengan Dea", "btn");
      row.style.cssText = "display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-top:12px";
      teks.style.cssText = "flex:1 1 160px;min-width:0;overflow-wrap:anywhere"; teks.append(el("b", x.nama), el("div", "Kosong: " + x.kosong.join(", "), "meta"));
      a.href = "draf-artis.html?slug=" + encodeURIComponent(x.slug); a.style.cssText = "min-height:44px;display:inline-flex;align-items:center";
      row.append(teks, a); daftar.append(row);
    });
    lagi.hidden = n >= f.length;
  }
  async function semua(tabel, kolom) {
    var out = [];
    for (;;) { var r = await root.sb.from(tabel).select(kolom).order("id").range(out.length, out.length + 999); if (r.error) throw r.error; if (!r.data.length) return out; out = out.concat(r.data); }
  }
  async function muat() {
    if (sibuk) return; sibuk = true;
    try {
      var h = await Promise.all([semua("artists", "id,slug,nama_panggung,bio_singkat,genre,kota_asal")].concat(ANAK.map(function (t) { return semua(t[0], "artist_id"); })));
      total = h[0].length; data = hitung(h[0], h.slice(1)); render();
    } catch (e) { info.textContent = "Gagal memuat: " + (e && e.message || e); }
    finally { sibuk = false; }
  }
  saring.onchange = function () { n = 10; render(); };
  lagi.onclick = function () { n += 20; render(); };
  new MutationObserver(function () { if (!view.hidden) muat(); }).observe(view, { attributes: true, attributeFilter: ["hidden"] });
  if (!view.hidden) muat();
})(typeof window !== "undefined" ? window : globalThis);
