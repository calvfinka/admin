/* Generator Sosmed (alat pribadi admin). Halaman: sosmed.html.
   Modul: sosmed-core.js (algoritma berita/artis/caption, murni), sosmed-platform.js (ukuran + zona aman), sosmed-draw.js (pembantu kanvas),
   sosmed-templates.js (desain). File ini = UI + Supabase (hanya baca) + ekspor. Tidak menulis apa pun ke database. */
(function () {
  "use strict";
  var S = window.SOSMED, SD = window.SOSMED_DRAW, TPL = window.SOSMED_TPL, PF = window.SOSMED_PLATFORM, sbc = window.sb;
  var $ = function (i) { return document.getElementById(i); };
  var esc = window.esc || function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var PREF = "gwm_sosmed_pref_v2", PREF1 = "gwm_sosmed_pref_v1";
  var st = { events: [], ev: null, posters: [], img: null, aman: true, autoBg: "#0A3326", logo: null, taglines: [], tagIdx: 0, platform: "instagram", ukuran: "feed", desain: "berita", today: S.hariIniWIB(), kota: "", token: 0, capEdited: false };

  function say(t, warn) { var e = $("st"); e.textContent = t || ""; e.className = "meta" + (warn ? " w" : ""); }
  function pref(v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(PREF) || "null"); localStorage.setItem(PREF, JSON.stringify(v)); } catch (e) { return null; } }
  function savePref() { pref({ platform: st.platform, ukuran: st.ukuran, desain: st.desain, tema: $("tema").value, fit: $("fit").value, zona: $("zona").checked, fl: $("fl").value, fr: $("fr").value, logo: $("logo").checked, ext: $("ext").value }); }
  function loadPref() {
    var p = pref(), v1 = null;
    if (!p) { try { v1 = JSON.parse(localStorage.getItem(PREF1) || "null"); } catch (e) { v1 = null; } if (v1) p = { ukuran: v1.fmt, fit: v1.fit, fl: v1.fl, fr: v1.fr, logo: v1.logo, ext: v1.ext }; }
    if (!p) return;
    if (p.platform && PF.data[p.platform]) st.platform = p.platform;
    st.ukuran = PF.ukuran(st.platform, p.ukuran).id;
    if (p.desain && TPL.cari(p.desain).id === p.desain) st.desain = p.desain;
    ["tema", "fit", "fl", "fr", "ext"].forEach(function (k) { if (p[k] != null && $(k)) $(k).value = p[k]; });
    if (p.logo === false) $("logo").checked = false; if (p.zona === false) $("zona").checked = false;
    if (!$("tema").value) $("tema").value = "hijau";
  }

  /* ---------- poster ---------- */
  function loadImg(url, cors) { return new Promise(function (ok, no) { var im = new Image(); if (cors) im.crossOrigin = "anonymous"; im.onload = function () { ok(im); }; im.onerror = function () { no(new Error("img")); }; im.src = url; }); }
  /* Poster dari Supabase Storage biasanya mengizinkan CORS. Bila tidak, coba ambil sebagai blob; bila tetap gagal, tampil di pratinjau tetapi tidak bisa diekspor. */
  function loadPoster(url) {
    if (/^(blob|data):/.test(url)) return loadImg(url, false).then(function (im) { return { im: im, aman: true }; });
    return loadImg(url, true).then(function (im) { return { im: im, aman: true }; }, function () {
      return fetch(url, { mode: "cors" }).then(function (r) { if (!r.ok) throw new Error("http"); return r.blob(); })
        .then(function (b) { return loadImg(URL.createObjectURL(b), false); }).then(function (im) { return { im: im, aman: true }; })
        /* Cadangan: lewat proxy gambar publik yang mengirim header CORS, sehingga poster dari situs lain tetap bisa diunduh. */
        .catch(function () {
          var px = "https://wsrv.nl/?url=" + encodeURIComponent(url.replace(/^https?:\/\//, "")) + "&output=jpg&q=92";
          return loadImg(px, true).then(function (im) { return { im: im, aman: true }; });
        })
        .catch(function () { return loadImg(url, false).then(function (im) { return { im: im, aman: false }; }); });
    });
  }
  function setPoster(url) {
    var tk = ++st.token; $("posterWarn").hidden = true; say("Memuat poster…");
    Array.prototype.forEach.call($("posters").children, function (b) { b.classList.toggle("on", b.dataset.u === url); });
    loadPoster(url).then(function (r) {
      if (tk !== st.token) return; st.img = r.im; st.aman = r.aman; warna(r.im); say("");
      if (!r.aman) { $("posterWarn").hidden = false; $("posterWarn").textContent = "Poster ini tidak mengizinkan diekspor dari browser (CORS). Pratinjau tampil, tetapi unduhan akan gagal. Unggah file posternya lewat tombol di atas."; }
      render();
    }, function () { if (tk !== st.token) return; st.img = null; say("Poster gagal dimuat. Coba poster lain atau unggah sendiri.", true); render(); });
  }
  function drawPosters() { $("posters").innerHTML = st.posters.map(function (u, i) { return '<button type="button" data-u="' + esc(u) + '" title="Poster ' + (i + 1) + '" style="background-image:url(\'' + esc(u).replace(/'/g, "%27") + '\')"></button>'; }).join(""); }
  /* Warna dominan poster -> warna panel gelap yang selaras (dipakai bila Warna = Otomatis). */
  function warna(im) {
    try {
      var c = document.createElement("canvas"); c.width = c.height = 24; var g = c.getContext("2d"); g.drawImage(im, 0, 0, 24, 24);
      var d = g.getImageData(0, 0, 24, 24).data, R = 0, G = 0, B = 0, Wt = 0, i;
      for (i = 0; i < d.length; i += 4) {
        var r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2;
        var s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)), w = s * (1 - Math.abs(2 * l - 1)) + 0.02; R += r * w; G += gg * w; B += b * w; Wt += w;
      }
      var r2 = R / Wt, g2 = G / Wt, b2 = B / Wt, mx2 = Math.max(r2, g2, b2), mn2 = Math.min(r2, g2, b2), h = 0, dl = mx2 - mn2;
      if (dl) { if (mx2 === r2) h = ((g2 - b2) / dl) % 6; else if (mx2 === g2) h = (b2 - r2) / dl + 2; else h = (r2 - g2) / dl + 4; h = Math.round(h * 60); if (h < 0) h += 360; }
      var sat = Math.min(0.5, dl / (1 - Math.abs(mx2 + mn2 - 1) + 0.001)); if (Wt < 1) sat = 0.06;
      st.autoBg = "hsl(" + h + "," + Math.round(sat * 100) + "%,13%)";
    } catch (e) { st.autoBg = "#0A3326"; }
  }

  /* ---------- model, ukuran, zona ---------- */
  function ukuranAktif() { return PF.ukuran(st.platform, st.ukuran); }
  function zonaAktif() { return $("zona").checked ? ukuranAktif().zona : PF.ZONA_KOSONG; }
  function temaEfektif() { var d = TPL.cari(st.desain); return d.temaTetap || $("tema").value; }
  function model() {
    return { img: st.img, fit: $("fit").value, kick: S.bersih($("kick").value), head: S.bersih($("judul").value), tag: $("tag").value.trim(), lineup: $("lu").value.trim(), lineupOn: $("luOn").checked,
      fl: S.bersih($("fl").value), fr: S.bersih($("fr").value), logo: st.logo, logoOn: $("logo").checked, th: SD.tema(temaEfektif(), st.autoBg) };
  }

  /* ---------- gambar ---------- */
  var pending = false, thumbTimer = 0;
  function render() {
    if (pending) return; pending = true;
    requestAnimationFrame(function () {
      pending = false; var u = ukuranAktif(), c = $("cv"), g;
      if (c.width !== u.w || c.height !== u.h) { c.width = u.w; c.height = u.h; }
      g = c.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, u.w, u.h);
      TPL.render(st.desain, g, { w: u.w, h: u.h }, model(), zonaAktif());
      $("pvInfo").textContent = u.w + "×" + u.h + " px. Ketuk gambar untuk memperbesar.";
      clearTimeout(thumbTimer); thumbTimer = setTimeout(drawThumbs, 350);
    });
  }
  function buildGaleri() {
    $("desain").innerHTML = TPL.daftar.map(function (d) { return '<button type="button" data-id="' + d.id + '" title="' + esc(d.ket) + '"><canvas></canvas><span>' + esc(d.nama) + "</span></button>"; }).join("");
    markGaleri();
  }
  function markGaleri() { Array.prototype.forEach.call($("desain").children, function (b) { b.classList.toggle("on", b.dataset.id === st.desain); }); }
  function drawThumbs() {
    var u = ukuranAktif(), m = model(), z = zonaAktif(), tw = 150, k = tw / u.w;
    Array.prototype.forEach.call($("desain").children, function (b) {
      var c = b.firstChild, g; c.width = tw; c.height = Math.round(u.h * k); g = c.getContext("2d"); g.setTransform(k, 0, 0, k, 0, 0);
      try { TPL.render(b.dataset.id, g, { w: u.w, h: u.h }, m, z); } catch (e) { /* pratinjau kecil boleh gagal diam-diam */ }
    });
  }

  /* ---------- platform & ukuran ---------- */
  function drawPlatform() {
    $("platform").innerHTML = PF.daftar().map(function (id) { return '<button type="button" class="chip' + (id === st.platform ? " on" : "") + '" data-id="' + id + '">' + esc(PF.data[id].nama) + "</button>"; }).join("");
    $("ukuran").innerHTML = PF.data[st.platform].ukuran.map(function (u) { return '<button type="button" class="chip' + (u.id === st.ukuran ? " on" : "") + '" data-id="' + u.id + '">' + esc(u.label) + "</button>"; }).join("");
    var u = ukuranAktif(), z = u.zona, zt = z.atas || z.bawah || z.kiri || z.kanan ? " Zona aman: atas " + z.atas + "px, bawah " + z.bawah + "px, kiri " + z.kiri + "px, kanan " + z.kanan + "px." : "";
    $("catatan").textContent = u.catatan + zt + " (dicek " + PF.data.dicek + ")";
  }
  function pilihPlatform(id) {
    if (!PF.data[id]) return; st.platform = id; st.ukuran = PF.ukuran(id, st.ukuran).id; $("capPlat").value = PF.data[id].caption;
    drawPlatform(); recap(true); savePref(); render();
  }
  function pilihUkuran(id) { st.ukuran = PF.ukuran(st.platform, id).id; drawPlatform(); savePref(); render(); }
  function pilihDesain(id) {
    st.desain = TPL.cari(id).id; markGaleri(); var d = TPL.cari(st.desain); $("tema").disabled = !!d.temaTetap; $("tema").title = d.temaTetap ? "Desain ini memakai warna tetap" : ""; savePref(); render();
  }

  /* ---------- isi form dari event ---------- */
  function drawTagChips(idx) { $("tagChips").innerHTML = st.taglines.map(function (t, i) { return '<button type="button" class="chip' + (i === idx ? " on" : "") + '" data-i="' + i + '">' + esc(t.gaya) + "</button>"; }).join("") + '<button type="button" class="chip" data-i="-1">Kosongkan</button>'; }
  function recap(force) {
    if (!st.ev) return; if (st.capEdited && !force) return; st.capEdited = false;
    var p = $("capPlat").value; $("cap").value = S.caption(st.ev, { today: st.today, kota: st.kota }, $("tag").value, p);
    var maks = S.TAGAR_MAKS[p]; $("capInfo").textContent = p === "instagram" ? "Tagar dibatasi " + maks + " (batas Instagram)." : p === "tiktok" ? "Singkat; tagar " + maks + "." : "Naratif; tagar " + maks + ".";
  }
  function isiLineup(e) {
    var kel = e && e.lineup ? S.kelompokLineup(e) : null;
    $("lu").value = kel ? S.teksTingkat(kel) : ""; $("luOn").checked = false;
    $("luInfo").textContent = kel ? kel.total + " nama dikelompokkan otomatis (" + kel.sumber + "): " + kel.tingkat.map(function (t) { return ["headliner", "utama", "pendukung"][t.kelas - 1] + " " + t.nama.length; }).join(", ") + "." : "Event ini belum punya line-up.";
  }
  function isi(e) {
    st.ev = e; st.kota = (e.cities && e.cities.name) || "";
    var r = S.susun(e, { today: st.today, kota: st.kota }, 4, st.platform);
    $("kick").value = r.penanda.teks; $("judul").value = r.judul; st.taglines = r.tagline; $("tag").value = r.tagline[0] ? r.tagline[0].teks : ""; drawTagChips(0);
    isiLineup(e); st.capEdited = false; recap(true);
    var ps = [e.poster_url].concat(Array.isArray(e.extra_posters) ? e.extra_posters : []).filter(function (u) { return typeof u === "string" && /^https?:/.test(u); });
    st.posters = ps; drawPosters(); drawList();
    if (ps.length) setPoster(ps[0]); else { st.img = null; say("Event ini belum punya poster. Unggah posternya di langkah 2.", true); render(); }
  }
  function manual() {
    st.ev = null; st.kota = ""; st.taglines = []; st.posters = []; st.img = null; drawPosters();
    ["kick", "judul", "tag", "lu", "cap"].forEach(function (k) { $(k).value = ""; }); $("luOn").checked = false; $("luInfo").textContent = ""; drawTagChips(-1); drawList(); render(); say("Mode manual: isi sendiri judul dan berita.");
  }

  /* ---------- daftar event (Supabase) ---------- */
  function fd(iso) { return iso ? S.rentang(iso, null, false) : ""; }
  function filtered() {
    var q = ($("q").value || "").toLowerCase().trim(), mode = $("mode").value, t = st.today;
    var l = st.events.filter(function (e) {
      if (mode === "draft" && e.status !== "draft") return false;
      if (mode === "depan" && (e.end_date || e.event_date) < t) return false;
      if (q && ((e.title || "") + " " + (e.venue || "") + " " + ((e.cities && e.cities.name) || "")).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    l.sort(function (a, b) { return mode === "depan" ? (a.event_date < b.event_date ? -1 : 1) : (a.event_date < b.event_date ? 1 : -1); });
    return l.slice(0, 60);
  }
  function drawList() {
    $("evList").innerHTML = filtered().map(function (e) {
      return '<button type="button" class="ev' + (st.ev && st.ev.id === e.id ? " on" : "") + '" data-id="' + esc(e.id) + '"><span class="th" style="background-image:url(\'' + esc(e.poster_url || "").replace(/'/g, "%27") + '\')"></span><span><b>' + esc(e.title) + "</b><span>" + esc(fd(e.event_date)) + " · " + esc((e.cities && e.cities.name) || "-") + (e.status === "draft" ? " · draft" : "") + "</span></span></button>";
    }).join("") || '<p class="meta">Tidak ada event yang cocok.</p>';
  }
  function muat() {
    if (!sbc) { $("evSt").textContent = "Supabase belum terhubung (cek js/config.js). Pakai \"Mulai manual\"."; return; }
    sbc.auth.getSession().then(function (r) {
      if (!(r && r.data && r.data.session)) { $("evSt").innerHTML = 'Belum masuk. <a href="./">Masuk di panel admin</a> lalu buka halaman ini lagi, atau pakai "Mulai manual".'; return null; }
      return sbc.from("events").select("*,cities(name)").order("event_date", { ascending: false }).limit(500).then(function (r2) {
        if (r2.error) { $("evSt").textContent = "Gagal memuat event: " + (window.friendlyErr ? friendlyErr(r2.error) : r2.error.message); return; }
        st.events = r2.data || []; $("evSt").textContent = st.events.length + " event dimuat dari Supabase. Pilih satu."; drawList();
      });
    }).catch(function (e) { $("evSt").textContent = "Gagal terhubung: " + (e && e.message || e); });
  }

  /* ---------- ekspor ---------- */
  function nama() { var b = S.bersih($("judul").value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "event"; return "gowithdme-" + b + "-" + st.platform + "-" + st.ukuran + "." + $("ext").value; }
  function blob(cb) {
    render(); requestAnimationFrame(function () { requestAnimationFrame(function () {
      try { $("cv").toBlob(function (b) { if (!b) say("Gagal membuat file gambar.", true); else cb(b); }, $("ext").value === "jpg" ? "image/jpeg" : "image/png", 0.93); }
      catch (e) { say("Gambar tidak bisa diekspor karena poster dari sumber lain (CORS). Unggah file posternya sendiri.", true); }
    }); });
  }
  /* Satu gambar per platform (ukuran sama bila ada), dibagikan sekaligus atau diunduh berurutan. */
  function semua() {
    var jpg = $("ext").value === "jpg", tipe = jpg ? "image/jpeg" : "image/png", dasar = nama().replace(/\.(png|jpg)$/, "");
    var tugas = PF.daftar().map(function (id) {
      return new Promise(function (ok, gagal) {
        var u = PF.ukuran(id, st.ukuran), c = document.createElement("canvas"); c.width = u.w; c.height = u.h;
        TPL.render(st.desain, c.getContext("2d"), { w: u.w, h: u.h }, model(), $("zona").checked ? u.zona : PF.ZONA_KOSONG);
        c.toBlob(function (b) { if (b) ok(new File([b], dasar + "-untuk-" + id + (jpg ? ".jpg" : ".png"), { type: tipe })); else gagal(new Error("kosong")); }, tipe, 0.93);
      });
    });
    Promise.all(tugas).then(function (files) {
      function simpan() {
        files.forEach(function (f, i) { setTimeout(function () { var a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); }, i * 600); });
        say(files.length + " gambar diunduh.");
      }
      if (navigator.canShare && navigator.canShare({ files: files })) navigator.share({ files: files }).catch(function (e) { if (e.name !== "AbortError") simpan(); });
      else simpan();
    }).catch(function () { say("Gagal membuat gambar. Coba poster lain atau unduh satu per satu.", true); });
  }
  function unduh() { blob(function (b) { var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = nama(); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000); say("Gambar diunduh: " + a.download); }); }
  function bagikan() {
    blob(function (b) {
      var f = new File([b], nama(), { type: b.type });
      if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: S.bersih($("judul").value) }).catch(function () {});
      else { say("Perangkat ini belum mendukung Bagikan, gambar diunduh saja."); unduh(); }
    });
  }

  /* ---------- peristiwa ---------- */
  function init() {
    loadPref(); $("capPlat").value = PF.data[st.platform].caption;
    ["kick", "judul", "fl", "fr", "lu"].forEach(function (k) { $(k).addEventListener("input", function () { render(); savePref(); }); });
    $("tag").addEventListener("input", function () { render(); recap(); });
    ["tema", "fit", "logo", "zona", "ext", "luOn"].forEach(function (k) { $(k).addEventListener("change", function () { savePref(); render(); if (k === "zona") drawPlatform(); }); });
    $("platform").addEventListener("click", function (e) { var b = e.target.closest(".chip"); if (b) pilihPlatform(b.dataset.id); });
    $("ukuran").addEventListener("click", function (e) { var b = e.target.closest(".chip"); if (b) pilihUkuran(b.dataset.id); });
    $("desain").addEventListener("click", function (e) { var b = e.target.closest("button[data-id]"); if (b) pilihDesain(b.dataset.id); });
    $("capPlat").addEventListener("change", function () { recap(true); });
    $("cap").addEventListener("input", function () { st.capEdited = true; });
    $("q").addEventListener("input", drawList); $("mode").addEventListener("change", drawList);
    $("evList").addEventListener("click", function (e) { var b = e.target.closest(".ev"); if (!b) return; var ev = st.events.filter(function (x) { return String(x.id) === b.dataset.id; })[0]; if (ev) isi(ev); });
    $("manual").addEventListener("click", manual);
    $("posters").addEventListener("click", function (e) { var b = e.target.closest("button[data-u]"); if (b) setPoster(b.dataset.u); });
    $("up").addEventListener("change", function () { var f = this.files && this.files[0]; if (!f) return; var u = URL.createObjectURL(f); st.posters.unshift(u); drawPosters(); setPoster(u); this.value = ""; });
    $("tagChips").addEventListener("click", function (e) { var b = e.target.closest(".chip"); if (!b) return; var i = +b.dataset.i; $("tag").value = i < 0 ? "" : st.taglines[i].teks; drawTagChips(i); render(); recap(); });
    $("luAuto").addEventListener("click", function () { isiLineup(st.ev); render(); });
    $("swap").addEventListener("click", function () { var a = $("fl").value; $("fl").value = $("fr").value; $("fr").value = a; savePref(); render(); });
    $("copyCap").addEventListener("click", function () { var t = $("cap").value; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { say("Caption disalin."); }, function () { $("cap").select(); say("Salin manual: teks sudah terpilih."); }); });
    $("dl").addEventListener("click", unduh); $("share").addEventListener("click", bagikan); $("all").addEventListener("click", semua);
    $("cv").addEventListener("click", function () { $("pv").classList.toggle("big"); });
    loadImg("assets/icon-192.png", false).then(function (im) { st.logo = im; render(); }, function () {});
    buildGaleri(); pilihDesain(st.desain); drawPlatform(); drawTagChips(-1); drawList(); render(); muat();
    /* Gambar ulang setelah font web siap, supaya ukuran teks akurat. */
    if (document.fonts && document.fonts.load) {
      Promise.race([Promise.all(["700 40px 'Bricolage Grotesque'", "800 24px 'Bricolage Grotesque'", "500 24px 'Plus Jakarta Sans'", "800 24px 'Plus Jakarta Sans'"].map(function (f) { return document.fonts.load(f); })), new Promise(function (r) { setTimeout(r, 3000); })]).then(render, render);
    }
  }
  init();
  window.SOSMED_UI = { isi: isi, st: st, render: render, setPoster: setPoster, pilihPlatform: pilihPlatform, pilihUkuran: pilihUkuran, pilihDesain: pilihDesain }; /* pengait uji otomatis */
})();
