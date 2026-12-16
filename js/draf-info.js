/* Kartu "Tayang otomatis" di tab Artis: apa saja yang diterbitkan otomatis dari draf Dea (7 hari terakhir), plus pemeriksaan tautannya
   dengan logika js/link-cek.js. Hanya membaca. Memulihkan isian yang salah tetap lewat Riwayat di tab Artis. */
(function () {
  var view = document.getElementById("v_artis");
  if (!view || !window.sb || !window.LinkCek) return;
  var LABEL = { nama_panggung: "Nama panggung", nama_asli: "Nama asli", genre: "Genre", kota_asal: "Kota asal", tahun_aktif_mulai: "Aktif sejak", tahun_aktif_selesai: "Aktif sampai", bio_singkat: "Bio singkat", label: "Label", links: "Tautan", members: "Anggota", alias: "Nama lain", songs: "Lagu", discography: "Diskografi" };
  var NAMA_CEK = { cocok: "cocok", ragu: "ragu", salah: "kemungkinan salah" };
  var box = document.createElement("div"); box.className = "card"; box.id = "arOto";
  var host = document.getElementById("arDraf");
  if (host && host.parentNode) host.insertAdjacentElement("afterend", box); else view.appendChild(box);
  function el(tag, text, cls) { var e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
  function daftar(v) { try { var a = JSON.parse(v); return Array.isArray(a) ? a : null; } catch (e) { return null; } }
  function render(rows) {
    box.textContent = "";
    box.append(el("h3", "Tayang otomatis (7 hari terakhir)"));
    if (!rows.length) { box.append(el("p", "Belum ada isian yang tayang otomatis.", "meta")); return; }
    var artis = {}, salah = 0, item = [];
    rows.forEach(function (r) {
      var a = r.artists || {}, nama = a.nama_panggung || "(artis dihapus)"; artis[nama] = 1;
      var li = el("li"); li.append(el("b", nama + " · " + (LABEL[r.field] || r.field)));
      if (r.field === "links") {
        (daftar(r.nilai_baru) || []).forEach(function (l) {
          if (!l || !l.url) return;
          var c = LinkCek.cek(l.platform, l.url, nama), row = el("div", "", "meta");
          row.append(el("span", NAMA_CEK[c.status] + " · ", ""));
          var an = el("a", l.platform + ": " + String(l.url).replace(/^https?:\/\/(www\.)?/, "").slice(0, 40)); an.href = l.url; an.target = "_blank"; an.rel = "noopener noreferrer"; row.append(an);
          if (c.status === "salah") { salah++; row.style.color = "var(--err)"; }
          li.append(row);
        });
      } else li.append(el("div", String(r.nilai_baru || "").slice(0, 80), "meta"));
      item.push(li);
    });
    box.append(el("p", rows.length + " isian dari " + Object.keys(artis).length + " artis tayang otomatis. Semuanya tercatat di Riwayat.", "meta"));
    if (salah) { var w = el("p", salah + " tautan tampak tidak cocok dengan nama artis. Buka tautannya dan pulihkan lewat Riwayat bila salah.", "meta"); w.style.color = "var(--err)"; box.append(w); }
    var ul = el("ul"); ul.style.cssText = "list-style:none;padding:0;margin:8px 0 0;display:grid;gap:8px";
    item.slice(0, 15).forEach(function (li) { ul.append(li); }); box.append(ul);
    if (item.length > 15) box.append(el("p", "dan " + (item.length - 15) + " lainnya.", "meta"));
  }
  function load() {
    var dari = new Date(Date.now() - 7 * 864e5).toISOString();
    window.sb.from("artist_edits").select("field,nilai_baru,reviewed_at,artists(slug,nama_panggung)").eq("status", "approved").like("catatan_admin", "Terbit otomatis%").gte("reviewed_at", dari).order("reviewed_at", { ascending: false }).limit(100)
      .then(function (r) { if (r.error) throw r.error; render(r.data || []); })
      .catch(function (e) { box.textContent = ""; box.append(el("h3", "Tayang otomatis (7 hari terakhir)"), el("p", "Gagal memuat: " + (e && e.message || e), "meta")); });
  }
  new MutationObserver(function () { if (!view.hidden) load(); }).observe(view, { attributes: true, attributeFilter: ["hidden"] });
  if (!view.hidden) load();
})();
