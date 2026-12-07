/* Kartu "Riwayat pembaruan" di Beranda. Datanya data/riwayat.json (dibuat otomatis dari pesan commit). Hanya membaca. */
(function () {
  var view = document.getElementById("v_dash");
  if (!view) return;
  function el(tag, text, cls) { var e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
  var box = el("div", "", "card"), isi = el("div"), lagi = el("button", "Tampilkan lebih banyak", "btn");
  box.style.marginTop = "16px"; lagi.type = "button"; lagi.style.minHeight = "44px"; lagi.hidden = true;
  box.append(el("h3", "Riwayat pembaruan"), isi, lagi);
  var ekspor = view.querySelector("select[aria-label='Pilih data']");
  view.insertBefore(box, ekspor ? ekspor.closest(".card") : null);
  var data = [], n = 5;
  function render() {
    isi.textContent = "";
    data.slice(0, n).forEach(function (x) {
      var d = new Date(x.tanggal), p = el("p");
      p.style.overflowWrap = "anywhere";
      p.append(el("b", String(x.judul)), el("br"), el("span", isNaN(d) ? "" : d.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }) + " WIB", "meta"));
      isi.append(p);
    });
    lagi.hidden = n >= data.length;
  }
  lagi.onclick = function () { n += 10; render(); };
  function muat() {
    fetch("data/riwayat.json", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (j) { data = Array.isArray(j) ? j : []; render(); })
      .catch(function () { isi.textContent = ""; isi.append(el("p", "Riwayat belum tersedia.", "meta")); });
  }
  new MutationObserver(function () { if (!view.hidden) muat(); }).observe(view, { attributes: true, attributeFilter: ["hidden"] });
  muat();
})();
