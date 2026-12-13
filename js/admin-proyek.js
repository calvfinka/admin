/* Pengalih proyek DME Admin. Membaca /proyek.json lalu menambahkan grup "Proyek" di menu kiri.
   Menambah aplikasi baru: tambahkan satu entri di proyek.json (dan foldernya). Tidak ada yang lain yang perlu diubah.
   Satu berkas ini dipakai bersama oleh panel GoWithDME dan panel Jurnal Koneksi. Tidak menyentuh login atau data. */
(function () {
  "use strict";
  var foot = document.getElementById("admSFoot") || document.querySelector(".sisi-bawah");
  if (!foot || !foot.parentNode || document.getElementById("dmeProyek")) return;
  fetch("/proyek.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : []; }).then(function (daftar) {
    if (!Array.isArray(daftar) || daftar.length < 2) return;
    var p = location.pathname, cur = null;
    daftar.forEach(function (x) { if (p.indexOf(x.path) === 0 && (!cur || x.path.length > cur.path.length)) cur = x; });
    var st = document.createElement("style");
    st.textContent = ".dme-proyek{display:grid;gap:2px;margin:10px 0 4px}.dme-proyek .dp-l{font-size:12px;font-weight:600;opacity:.6;padding:4px 12px 6px}" +
      ".dme-proyek a{display:flex;flex-direction:column;gap:1px;padding:8px 12px;border-radius:9px;color:inherit;text-decoration:none;font-size:14px;line-height:1.25;border:1px solid transparent}" +
      ".dme-proyek a small{font-size:11.5px;opacity:.6}.dme-proyek a:hover{background:rgba(128,128,128,.16)}" +
      ".dme-proyek a[aria-current=page]{background:rgba(128,128,128,.2);border-color:rgba(228,80,26,.55);font-weight:600}";
    document.head.appendChild(st);
    var box = document.createElement("div");
    box.className = "dme-proyek"; box.id = "dmeProyek";
    var l = document.createElement("div"); l.className = "dp-l"; l.textContent = "Proyek"; box.appendChild(l);
    daftar.forEach(function (x) {
      var a = document.createElement("a");
      a.href = x.url; a.textContent = x.nama;
      var s = document.createElement("small"); s.textContent = x.ket || ""; a.appendChild(s);
      if (cur && x.id === cur.id) a.setAttribute("aria-current", "page");
      box.appendChild(a);
    });
    var all = document.createElement("a"); all.href = "/proyek/"; all.textContent = "Semua proyek";
    box.appendChild(all);
    foot.parentNode.insertBefore(box, foot);
  }).catch(function () {});
})();
