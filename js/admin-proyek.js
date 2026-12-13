/* Pengalih proyek DME Admin. Membaca /proyek.json lalu menambahkan grup "Proyek" di menu kiri.
   Menambah aplikasi baru: tambahkan satu entri di proyek.json (dan foldernya). Tidak ada yang lain yang perlu diubah.
   Satu berkas ini dipakai bersama oleh panel GoWithDME dan panel Jurnal Koneksi. Tidak menyentuh login atau data. */
(function () {
  "use strict";
  var foot = document.getElementById("admSFoot") || document.querySelector(".sisi-bawah");
  if (!foot || !foot.parentNode || document.getElementById("dmeProyek")) return;
  var gelap = !!(foot.closest && foot.closest(".adm-side"));   // menu GoWithDME berlatar hijau tua
  // Panel GoWithDME: pengalih proyek hanya untuk Pemilik. window.IB_ADMIN diisi admin-access.js setelah login.
  if (!gelap) { pasang(); return; }
  var tunggu = setInterval(function () {
    if (!window.IB_ADMIN) return;
    clearInterval(tunggu);
    if (window.IB_ADMIN.owner) pasang();
  }, 500);
  function pasang() {
  fetch("/proyek.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : []; }).then(function (daftar) {
    if (!Array.isArray(daftar) || daftar.length < 2) return;
    var p = location.pathname, cur = null;
    daftar.forEach(function (x) { if (p.indexOf(x.path) === 0 && (!cur || x.path.length > cur.path.length)) cur = x; });
    var c = gelap
      ? { t: "rgba(255,255,255,.9)", m: "rgba(255,255,255,.58)", h: "rgba(255,255,255,.09)", a: "rgba(255,255,255,.14)" }
      : { t: "inherit", m: "inherit", h: "rgba(128,128,128,.14)", a: "rgba(128,128,128,.2)" };
    function kelompok() {
      var urut = [], peta = {};
      daftar.forEach(function (x) { var k = x.db || "lainnya"; if (!peta[k]) { peta[k] = []; urut.push(k); } peta[k].push(x); });
      return urut.map(function (k) { return { db: k, isi: peta[k] }; });
    }
    function taut(x) {
      var a = document.createElement("a");
      if (x.segera) { a.setAttribute("aria-disabled", "true"); a.tabIndex = -1; } else a.href = x.path;
      a.textContent = x.nama; a.title = x.nama;
      var s = document.createElement("small"); s.textContent = x.segera ? "Segera" : (x.ket || ""); a.appendChild(s);
      if (cur && x.id === cur.id) a.setAttribute("aria-current", "page");
      return a;
    }
    var banyak = kelompok().length > 1;
    var st = document.createElement("style");
    st.textContent = ".dme-proyek .dp-g{font-size:11px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:" + c.m + ";opacity:.8;padding:8px 12px 2px}" +
      ".dme-proyek a[aria-disabled=true]{opacity:.55;pointer-events:none}" + ".dme-proyek{display:grid;gap:2px;margin:10px 0 6px}" +
      ".dme-proyek .dp-l{font-size:12px;font-weight:600;color:" + c.m + ";opacity:" + (gelap ? 1 : .7) + ";padding:4px 12px 6px}" +
      ".dme-proyek a{display:flex;flex-direction:column;gap:1px;padding:9px 12px;border-radius:10px;color:" + c.t + ";text-decoration:none;font-size:14px;line-height:1.25;border:1px solid transparent}" +
      ".dme-proyek a small{font-size:11.5px;color:" + c.m + ";opacity:" + (gelap ? 1 : .65) + "}" +
      ".dme-proyek a:hover{background:" + c.h + "}" +
      ".dme-proyek a[aria-current=page]{background:" + c.a + ";border-color:rgba(228,80,26,.7);font-weight:600}" +
      ".dme-proyek a.dp-all{font-size:13px;padding:7px 12px;color:" + c.m + "}";
    document.head.appendChild(st);
    var box = document.createElement("div");
    box.className = "dme-proyek"; box.id = "dmeProyek";
    var l = document.createElement("div"); l.className = "dp-l"; l.textContent = "Proyek"; box.appendChild(l);
    kelompok().forEach(function (gr) {
      if (banyak) { var gl = document.createElement("div"); gl.className = "dp-g"; gl.textContent = gr.db; box.appendChild(gl); }
      gr.isi.forEach(function (x) { box.appendChild(taut(x)); });
    });
    var all = document.createElement("a"); all.href = "/"; all.className = "dp-all"; all.textContent = "← Semua proyek";
    box.appendChild(all);
    foot.parentNode.insertBefore(box, foot);
    // HP: menu samping tersembunyi, jadi pengalih proyek pindah ke tombol di bilah atas
    var aksi = document.querySelector(".atas-aksi");
    if (aksi && !document.getElementById("btnProyek")) {
      var st2 = document.createElement("style");
      st2.textContent = "#btnProyek{display:none}" +
        "@media (max-width:720px){#btnProyek{display:inline-flex}}" +
        ".dp-pop{position:fixed;z-index:60;top:calc(58px + env(safe-area-inset-top));right:12px;left:12px;max-width:340px;margin-left:auto;padding:8px;background:var(--panel,#fff);color:var(--teks,#111);border:1px solid var(--garis,#ddd);border-radius:14px;box-shadow:0 24px 48px -12px rgba(0,0,0,.3)}" +
        ".dp-pop[hidden]{display:none}" +
        ".dp-pop a{display:flex;flex-direction:column;gap:1px;padding:11px 12px;border-radius:10px;color:inherit;text-decoration:none;font-size:15px;border:1px solid transparent}" +
        ".dp-pop a small{font-size:12px;color:var(--redup,#667085)}" +
        ".dp-pop a[aria-current=page]{background:rgba(128,128,128,.16);border-color:rgba(228,80,26,.7);font-weight:600}" +
        ".dp-pop .dp-g{font-size:11px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;color:var(--redup,#667085);padding:8px 12px 2px}" +
        ".dp-pop a[aria-disabled=true]{opacity:.55;pointer-events:none}" +
        ".dp-pop a.dp-all{font-size:13.5px;color:var(--redup,#667085);padding:9px 12px}";
      document.head.appendChild(st2);
      var tb = document.createElement("button");
      tb.type = "button"; tb.id = "btnProyek"; tb.className = "ikon";
      tb.title = "Ganti proyek"; tb.setAttribute("aria-label", "Ganti proyek"); tb.setAttribute("aria-expanded", "false");
      tb.textContent = cur ? cur.nama.charAt(0).toUpperCase() : "P";
      tb.style.fontWeight = "700";
      var pop = document.createElement("div");
      pop.className = "dp-pop"; pop.hidden = true; pop.setAttribute("role", "menu");
      kelompok().forEach(function (gr) {
        if (banyak) { var gl2 = document.createElement("div"); gl2.className = "dp-g"; gl2.textContent = gr.db; pop.appendChild(gl2); }
        gr.isi.forEach(function (x) { pop.appendChild(taut(x)); });
      });
      var all2 = document.createElement("a"); all2.href = "/"; all2.className = "dp-all"; all2.textContent = "\u2190 Semua proyek";
      pop.appendChild(all2);
      var tutup = function () { pop.hidden = true; tb.setAttribute("aria-expanded", "false"); };
      tb.addEventListener("click", function (e) { e.stopPropagation(); pop.hidden = !pop.hidden; tb.setAttribute("aria-expanded", String(!pop.hidden)); });
      document.addEventListener("click", function (e) { if (!pop.hidden && !pop.contains(e.target)) tutup(); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape") tutup(); });
      aksi.insertBefore(tb, aksi.firstChild);
      document.body.appendChild(pop);
    }
  }).catch(function () {});
  }
})();
