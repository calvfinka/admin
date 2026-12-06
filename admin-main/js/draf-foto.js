/* Foto artis di halaman Draf. Foto masuk antrean yang sama dengan unggahan publik (artist_photo_queue + bucket artist-photos-queue);
   Pemilik menyetujuinya di panel Admin > Artis > Foto. Tidak pernah menayangkan foto langsung. */
(function (root) {
  var MAKS_BYTE = 5242880, MAKS_BERKAS = 5, JENIS = ["image/jpeg", "image/png", "image/webp"], BUCKET = "artist-photos-queue";

  /* ---- Fungsi murni (diuji di tests/draf-foto.test.mjs) ---- */
  function ekstensi(tipe) { return tipe === "image/png" ? "png" : tipe === "image/webp" ? "webp" : "jpg"; }
  function cekBerkas(f) {
    if (!f || JENIS.indexOf(f.type) < 0) return "Format harus JPG, PNG, atau WebP.";
    if (!f.size) return "Berkas kosong.";
    if (f.size > MAKS_BYTE) return "Ukuran maksimal 5 MB.";
    return "";
  }
  function susunPath(uid, id, tipe) { return uid + "/" + id + "." + ekstensi(tipe); }
  /* Mengembalikan "" bila boleh dikirim, selain itu pesan untuk pengguna. */
  function validasi(files, milik, sumber) {
    if (!files || !files.length) return "Pilih berkas foto dulu.";
    if (files.length > MAKS_BERKAS) return "Maksimal " + MAKS_BERKAS + " foto sekali kirim.";
    for (var i = 0; i < files.length; i++) { var e = cekBerkas(files[i]); if (e) return files[i].name + ": " + e; }
    if (!String(sumber || "").trim()) return "Isi sumber atau kredit fotografer.";
    if (!milik) return "Centang pernyataan hak foto dulu.";
    return "";
  }
  function baris(artistId, path, caption, sumber) {
    return { artist_id: artistId, storage_path_private: path, caption: String(caption || "").trim().slice(0, 200) || null, sumber: String(sumber || "").trim().slice(0, 300) };
  }
  function pesanGalat(x) {
    var m = String((x && (x.message || x.error_description)) || x || "");
    if (/terlalu_banyak_antrean/i.test(m)) return "Terlalu banyak foto menunggu. Setujui atau tolak dulu di panel Admin > Artis > Foto.";
    if (/artist_photo_queue|artist-photos-queue|schema cache|bucket/i.test(m) && /exist|find|cache|not found/i.test(m)) return "Jalankan schema_artis.sql di SQL Editor dulu (tabel/bucket foto belum ada).";
    if (/row-level security|policy|permission|42501/i.test(m)) return "Akun ini belum boleh mengunggah foto.";
    if (/failed to fetch|network/i.test(m)) return "Koneksi bermasalah. Coba lagi.";
    return m || "Gagal mengirim foto.";
  }
  function ringkasHasil(ok, gagal) {
    return (ok ? ok + " foto masuk antrean. Setujui di panel Admin > Artis > Foto." : "Belum ada foto yang terkirim.") + (gagal ? " Berhenti: " + gagal : "");
  }

  /* ---- Penilai kualitas ("kecerdasan" Dea di HP, tanpa kirim foto ke server). Menilai mutu teknis, BUKAN siapa orangnya:
     apakah foto itu benar artisnya tetap diperiksa Pemilik saat menyetujui. ---- */
  /* Ketajaman: varians Laplacian pada gambar keabuan yang sudah dikecilkan. Makin tinggi makin tajam. */
  function ketajaman(g, w, h) {
    var n = 0, sum = 0, sq = 0;
    for (var y = 1; y < h - 1; y++) for (var x = 1; x < w - 1; x++) {
      var i = y * w + x, l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w];
      sum += l; sq += l * l; n++;
    }
    if (!n) return 0; var m = sum / n; return sq / n - m * m;
  }
  function statCahaya(g) {
    var n = g.length, s = 0, i; if (!n) return { mean: 0, std: 0 };
    for (i = 0; i < n; i++) s += g[i]; var m = s / n, v = 0;
    for (i = 0; i < n; i++) v += (g[i] - m) * (g[i] - m);
    return { mean: m, std: Math.sqrt(v / n) };
  }
  /* Sidik jari 64-bit dari keabuan 8x8: bit 1 bila piksel lebih terang dari rata-rata. */
  function sidik(g8) { var m = 0, i; for (i = 0; i < g8.length; i++) m += g8[i]; m /= g8.length || 1; return g8.map(function (v) { return v > m ? 1 : 0; }); }
  function jarak(a, b) { var d = 0; for (var i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) d++; return d; }
  var KEMBAR = 6;

  /* m = { w, h, bytes, tajam, mean, std, warna (jumlah warna berbeda, 4 bit per kanal) }.
     Hasil: { skor 0-100, putus: "layak" | "cek" | "tolak", alasan: [teks], kunci: bool } */
  function nilaiFoto(m) {
    var skor = 100, alasan = [], tolak = false, kecil = Math.min(m.w, m.h), r = m.w / m.h;
    function kurang(n, t) { skor -= n; alasan.push(t); }
    if (kecil < 400) { tolak = true; kurang(60, "Resolusi terlalu kecil (" + m.w + "×" + m.h + "), minimal 400 px di sisi terpendek."); }
    else if (kecil < 600) kurang(25, "Resolusi rendah (" + m.w + "×" + m.h + "). Idealnya 600 px ke atas.");
    else if (kecil < 1000) kurang(8, "Resolusi cukup (" + m.w + "×" + m.h + ").");
    if (r < 0.5 || r > 2.4) kurang(30, "Bentuk terlalu panjang atau lebar, sulit dipotong untuk foto profil.");
    else if (r < 0.6 || r > 2.0) kurang(12, "Bentuk agak ekstrem untuk foto profil.");
    if (m.tajam < 20) kurang(45, "Foto buram atau tidak fokus.");
    else if (m.tajam < 45) kurang(20, "Ketajaman kurang.");
    if (m.mean < 35) kurang(35, "Terlalu gelap.");
    else if (m.mean < 55) kurang(12, "Agak gelap.");
    else if (m.mean > 225) kurang(30, "Terlalu terang.");
    else if (m.mean > 205) kurang(10, "Agak terang.");
    if (m.std < 25) kurang(20, "Kontras rendah, gambar terlihat datar.");
    if (m.warna < 40) kurang(35, "Warnanya sedikit: kemungkinan logo, poster, atau tangkapan layar, bukan foto.");
    if (m.bytes / (m.w * m.h) < 0.03) kurang(15, "Terkompresi berlebihan, detail rusak.");
    skor = Math.max(0, Math.min(100, Math.round(skor)));
    var putus = tolak || skor < 50 ? "tolak" : skor >= 75 ? "layak" : "cek";
    if (!alasan.length) alasan.push("Tajam, terang, dan resolusi baik.");
    return { skor: skor, putus: putus, alasan: alasan, kunci: tolak };
  }
  /* Foto yang mirip foto lain di daftar: yang skornya lebih rendah ditolak sebagai kembar. daftar = [{ nilai, sidik }] (diubah di tempat). */
  function tandaiKembar(daftar) {
    for (var i = 0; i < daftar.length; i++) for (var j = i + 1; j < daftar.length; j++) {
      var a = daftar[i], b = daftar[j]; if (!a.nilai || !b.nilai || !a.sidik || !b.sidik || a.kembar || b.kembar) continue;
      if (jarak(a.sidik, b.sidik) > KEMBAR) continue;
      var k = a.nilai.skor >= b.nilai.skor ? b : a, asli = k === a ? b : a;
      k.kembar = true; k.nilai = { skor: k.nilai.skor, putus: "tolak", kunci: true, alasan: ["Mirip dengan foto lain di daftar (" + (asli.nama || "foto lain") + ")."].concat(k.nilai.alasan) };
    }
    return daftar;
  }
  /* Foto utama yang disarankan: skor tertinggi di antara yang layak; seri -> yang lebih dulu. Tak ada yang layak -> -1. */
  function sarankanUtama(daftar) {
    var best = -1, skor = -1;
    daftar.forEach(function (x, i) { if (x.nilai && x.nilai.putus === "layak" && x.nilai.skor > skor) { skor = x.nilai.skor; best = i; } });
    return best;
  }
  root.DrafFoto = { ketajaman: ketajaman, statCahaya: statCahaya, sidik: sidik, jarak: jarak, nilaiFoto: nilaiFoto, tandaiKembar: tandaiKembar, sarankanUtama: sarankanUtama, ekstensi: ekstensi, cekBerkas: cekBerkas, susunPath: susunPath, validasi: validasi, baris: baris, pesanGalat: pesanGalat, ringkasHasil: ringkasHasil };
  if (typeof document === "undefined") return;

  /* ---- Tampilan ---- */
  var $id = function (i) { return document.getElementById(i); };
  var box = $id("foto"); if (!box) return;
  var artis = null, berkas = [], urls = [], sibuk = false, nilaiSibuk = 0;
  var file = $id("ft-file"), sumber = $id("ft-sumber"), ket = $id("ft-ket"), milik = $id("ft-milik"), kirim = $id("ft-kirim"), pv = $id("ft-pv"), st = $id("ft-st"), judul = $id("ft-judul");
  function uuid() { return window.crypto && crypto.randomUUID ? crypto.randomUUID() : "x" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  function say(t, warn) { st.textContent = t; st.className = warn ? "w" : ""; }
  function lepas() { urls.forEach(function (u) { URL.revokeObjectURL(u); }); urls = []; }

  /* Ukur piksel di HP: kecilkan ke maks 256 px, hitung ketajaman, cahaya, jumlah warna, dan sidik 8x8. */
  async function ukur(f) {
    var bmp; try { bmp = await createImageBitmap(f, { imageOrientation: "from-image" }); } catch (e) { bmp = await createImageBitmap(f); }
    var w = bmp.width, h = bmp.height, k = Math.min(1, 256 / Math.max(w, h)), cw = Math.max(3, Math.round(w * k)), ch = Math.max(3, Math.round(h * k));
    var c = document.createElement("canvas"); c.width = cw; c.height = ch; var x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(bmp, 0, 0, cw, ch);
    var d = x.getImageData(0, 0, cw, ch).data, g = new Array(cw * ch), set = {}, n = 0, i;
    for (i = 0; i < g.length; i++) { var r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2]; g[i] = 0.299 * r + 0.587 * gg + 0.114 * b; set[(r >> 4) * 256 + (gg >> 4) * 16 + (b >> 4)] = 1; }
    for (var q in set) n++;
    var c8 = document.createElement("canvas"); c8.width = 8; c8.height = 8; var x8 = c8.getContext("2d", { willReadFrequently: true }); x8.drawImage(bmp, 0, 0, 8, 8);
    var d8 = x8.getImageData(0, 0, 8, 8).data, g8 = []; for (i = 0; i < 64; i++) g8.push(0.299 * d8[i * 4] + 0.587 * d8[i * 4 + 1] + 0.114 * d8[i * 4 + 2]);
    if (bmp.close) bmp.close(); var s = statCahaya(g);
    return { m: { w: w, h: h, bytes: f.size, tajam: ketajaman(g, cw, ch), mean: s.mean, std: s.std, warna: n }, sidik: sidik(g8) };
  }
  async function nilai(it) {
    try { var o = await ukur(it.f); it.nilai = nilaiFoto(o.m); it.sidik = o.sidik; }
    catch (e) { it.nilai = { skor: null, putus: "cek", kunci: false, alasan: ["Dea tidak bisa menilai foto ini. Periksa sendiri."] }; }
    it.pilih = it.nilai.putus === "layak";
  }
  function tinjau() { tandaiKembar(berkas); berkas.forEach(function (it) { if (it.nilai && it.nilai.kunci) it.pilih = false; }); }

  function gambar() {
    lepas(); pv.textContent = "";
    var utama = sarankanUtama(berkas);
    berkas.forEach(function (it, i) {
      var li = document.createElement("li"), im = document.createElement("img"), x = document.createElement("button"), u = URL.createObjectURL(it.f), n = it.nilai;
      urls.push(u); im.src = u; im.alt = "Pratinjau " + it.f.name; im.loading = "lazy";
      x.type = "button"; x.textContent = "×"; x.className = "ft-x"; x.setAttribute("aria-label", "Buang " + it.f.name); x.dataset.i = i;
      var info = document.createElement("div"), lencana = document.createElement("span"), a = document.createElement("small"), lab = document.createElement("label"), cb = document.createElement("input");
      info.className = "ft-info";
      lencana.className = "chip " + (!n ? "lock" : n.putus === "layak" ? "ok" : n.putus === "cek" ? "pb" : "bad");
      lencana.textContent = !n ? "Dea menilai…" : (n.putus === "layak" ? "Layak" : n.putus === "cek" ? "Perlu dicek" : "Tidak layak") + (n.skor != null ? " · " + n.skor : "");
      info.append(lencana);
      if (i === utama) { var u2 = document.createElement("span"); u2.className = "chip ok"; u2.textContent = "Disarankan utama"; info.append(u2); }
      if (n) { a.textContent = n.alasan.join(" "); info.append(a); }
      cb.type = "checkbox"; cb.dataset.i = i; cb.checked = !!it.pilih; cb.disabled = !n || n.kunci; lab.className = "ft-pilih"; lab.append(cb, document.createTextNode(" Kirim"));
      li.append(im, x, info, lab); pv.append(li);
    });
    var kirimN = berkas.filter(function (it) { return it.pilih; }).length;
    kirim.disabled = sibuk || nilaiSibuk > 0 || !kirimN;
    kirim.textContent = nilaiSibuk ? "Dea sedang menilai…" : kirimN ? "Kirim " + kirimN + " foto ke antrean" : berkas.length ? "Centang foto yang layak" : "Pilih foto dulu";
  }
  async function atur(files) {
    var tambah = Array.prototype.slice.call(files || []), tolak = [], baru = [];
    tambah.forEach(function (f) { var e = cekBerkas(f); if (e) tolak.push(f.name + ": " + e); else if (berkas.length + baru.length < MAKS_BERKAS) baru.push({ f: f, nama: f.name, nilai: null, pilih: false, sidik: null }); else tolak.push("Maksimal " + MAKS_BERKAS + " foto sekali kirim."); });
    berkas = berkas.concat(baru); say(tolak.join(" "), !!tolak.length); nilaiSibuk++; gambar();
    for (var i = 0; i < baru.length; i++) await nilai(baru[i]);
    nilaiSibuk--; tinjau(); gambar();
  }
  file.addEventListener("change", function () { atur(file.files); file.value = ""; });
  pv.addEventListener("click", function (e) { var b = e.target.closest(".ft-x"); if (!b) return; berkas.splice(+b.dataset.i, 1); say(""); tinjau(); gambar(); });
  pv.addEventListener("change", function (e) { var c = e.target; if (c.type !== "checkbox") return; berkas[+c.dataset.i].pilih = c.checked; gambar(); });

  async function unggah() {
    var kirimList = berkas.filter(function (it) { return it.pilih && !(it.nilai && it.nilai.kunci); });
    var salah = validasi(kirimList.map(function (it) { return it.f; }), milik.checked, sumber.value); if (salah) return say(salah, true);
    sibuk = true; gambar(); var ok = 0, gagal = "";
    try {
      var uid = (await sb.auth.getSession()).data.session; uid = uid && uid.user && uid.user.id;
      if (!uid) throw new Error("Belum masuk. Buka panel admin, masuk, lalu kembali ke sini.");
      for (var i = 0; i < kirimList.length; i++) {
        say("Mengirim " + (i + 1) + " dari " + kirimList.length + "…");
        var f = kirimList[i].f, path = susunPath(uid, uuid(), f.type);
        var up = await sb.storage.from(BUCKET).upload(path, f, { contentType: f.type, upsert: false }); if (up.error) throw up.error;
        var q = await sb.from("artist_photo_queue").insert(baris(artis.id, path, ket.value, sumber.value));
        if (q.error) { await sb.storage.from(BUCKET).remove([path]).then(function () {}, function () {}); throw q.error; }
        kirimList[i].terkirim = true; ok++;
      }
    } catch (x) { gagal = pesanGalat(x); }
    berkas = berkas.filter(function (it) { return !it.terkirim; }); sibuk = false; tinjau(); gambar();
    say(ringkasHasil(ok, gagal), !!gagal);
    if (!gagal) { milik.checked = false; ket.value = ""; }
  }
  kirim.addEventListener("click", unggah);

  /* draf-artis.js memberi tahu saat profil artis selesai dimuat. */
  document.addEventListener("draf:artis", function (e) {
    artis = e.detail; berkas = []; say(""); gambar();
    judul.textContent = "Foto " + (artis.nama || "artis");
    box.hidden = false;
  });
  document.addEventListener("draf:artis-reset", function () { box.hidden = true; artis = null; berkas = []; gambar(); });
})(typeof window !== "undefined" ? window : globalThis);
