/* Minta draf profil ke Dea (Worker), tinjau, lalu kirim ke antrean artist_edits. Tidak pernah mengubah profil langsung. */
(function (root) {
  var WORKER = "https://dme-ai.calvfinka.workers.dev/artis-draft";
  var LABEL = { genre: "Genre", kota_asal: "Kota asal", label: "Label", tahun_aktif_mulai: "Aktif sejak", bio_singkat: "Biografi singkat", members: "Anggota", songs: "Lagu", links: "Tautan" };

  /* Isian yang sudah ada / sedang antre tidak boleh ditimpa (anggota, lagu, tautan akan MENGGANTI seluruh daftar bila disetujui). */
  function alasanTahan(field, cur, pending) {
    if (pending.indexOf(field) > -1) return "Sudah ada usulan menunggu";
    var v = cur[field];
    if (Array.isArray(v) ? v.length : (v !== null && v !== undefined && String(v).trim() !== "")) return "Profil sudah terisi";
    return "";
  }
  function tampil(field, val) {
    if (field !== "members" && field !== "songs" && field !== "links") return val;
    return JSON.parse(val).map(function (x) { return x.judul || x.url || (x.nama + (x.peran ? " (" + x.peran + ")" : "")); }).join("\n");
  }
  /* Nama biasa diubah jadi slug (sama dengan _aslug di build.py): "For Revenge" -> "for-revenge". */
  function keSlug(s) { return String(s).normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/[^0-9a-z]+/g, "-").replace(/^-+|-+$/g, ""); }

  /* ---- Fungsi bantu tampilan (murni, diuji di tests/draf-tampilan.test.mjs) ---- */
  function aman(u) { return /^https?:\/\//i.test(String(u || "")); }
  /* Tautan panjang -> satu baris: "musik.kapanlagi.com/berita/fakta-fakta-perj…" */
  function ringkasLink(u, maks) {
    maks = maks || 34; var t = String(u || "");
    try {
      var x = new URL(t), host = x.hostname.replace(/^www\./, ""), p = (x.pathname + x.search).replace(/\/+$/, "");
      if (p.length > maks) p = p.slice(0, maks - 1) + "…";
      return { host: host, path: p, teks: host + p };
    } catch (e) { var c = t.length > maks ? t.slice(0, maks - 1) + "…" : t; return { host: c, path: "", teks: c }; }
  }
  /* Pisahkan teks alasan jadi: peringatan (perlu dicek), catatan, sumber lain, dan penanda sumber baru. Kalimat basa-basi dibuang. */
  function pecahAlasan(t) {
    var s = String(t || ""), urls = [];
    s = s.replace(/https?:\/\/[^\s)]+/g, function (u) { u = u.replace(/[.,;]+$/, ""); if (urls.indexOf(u) < 0) urls.push(u); return " "; });
    s = s.replace(/Sumber lain:/gi, " ").replace(/\s+/g, " ").trim();
    var o = { baru: false, peringatan: [], catatan: [], sumber: urls };
    (s.match(/[^.!?]+[.!?]*/g) || []).forEach(function (k) {
      k = k.trim(); if (!k) return;
      if (/^Sumber baru, lebih kuat/i.test(k)) { o.baru = true; return; }
      if (/^Draf Dea\b.{0,40}(pencarian)/i.test(k) || /^Perbaikan: gabungan/i.test(k)) return;
      if (/WAJIB|Peran yang sama|pergantian personel|konfirmasi|^Periksa|^Buka satu|pastikan|cek (apakah|siapa)/i.test(k)) o.peringatan.push(k); else o.catatan.push(k);
    });
    return o;
  }
  /* Selisih posisi awal-akhir untuk animasi pindah (FLIP). Nol bila tak bergerak berarti tidak perlu animasi. */
  function selisihY(awal, akhir) { var d = Math.round(awal - akhir); return Math.abs(d) < 2 ? 0 : d; }
  /* Setelah kirim: semua berhasil -> pindah ke beranda panel admin; sebagian gagal/nol -> tetap di halaman agar bisa dicoba lagi. */
  var JEDA_PINDAH = 1400;
  function setelahKirim(ok, gagal) {
    if (ok > 0 && !gagal) return { pindah: true, pesan: ok + " usulan masuk antrean. Mengalihkan ke beranda admin..." };
    return { pindah: false, pesan: (ok ? ok + " usulan masuk antrean. Setujui di panel admin." : "Belum ada yang terkirim.") + (gagal ? " Berhenti: " + gagal : "") };
  }
  function labelKirim(n, bisa) { return !bisa ? "Tidak ada isian yang bisa dikirim" : n < 1 ? "Centang isian dulu" : "Kirim " + n + " isian ke antrean"; }
  root.DrafArtis = { setelahKirim: setelahKirim, selisihY: selisihY, aman: aman, ringkasLink: ringkasLink, pecahAlasan: pecahAlasan, labelKirim: labelKirim, alasanTahan: alasanTahan, tampil: tampil, keSlug: keSlug };
  if (typeof document === "undefined") return;

  var $id = function (i) { return document.getElementById(i); };
  var status = $id("status"), list = $id("list"), send = $id("send"), bar = $id("bar"), aksi = $id("aksi"), hitung = $id("hitung"), artist = null, items = [], sibuk = false;
  function say(t, warn, cari) { status.textContent = t; status.className = warn ? "w" : cari ? "cari" : ""; }
  function sayAksi(t, warn) { aksi.textContent = t; aksi.className = warn ? "w" : ""; }
  function el(tag, text, cls) { var e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
  function must(r) { if (r.error) throw r.error; return r.data; }
  function ringkas(h) {
    var p = $id("hid"); if (!p) { p = el("small"); p.id = "hid"; status.insertAdjacentElement("afterend", p); }
    p.textContent = h.length ? "Disembunyikan: " + h.map(function (x) { return (LABEL[x.field] || x.field) + " (" + x.alasan.toLowerCase() + ")"; }).join("; ") : "";
  }
  /* Pindah dari "awal" (form di tengah) ke "hasil" (form di atas) dengan geser mulus. */
  function keHasil() {
    var b = document.body, hero = $id("hero"); if (!b.classList.contains("awal")) return;
    var f = hero.getBoundingClientRect().top; b.classList.remove("awal");
    var d = selisihY(f, hero.getBoundingClientRect().top);
    var kurang = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (d && !kurang && hero.animate) hero.animate([{ transform: "translateY(" + d + "px)" }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
  function segar() {
    var bisa = items.filter(function (x) { return !x.box.disabled; }), n = bisa.filter(function (x) { return x.box.checked; }).length;
    hitung.textContent = bisa.length ? n + " dari " + bisa.length + " dicentang" : "";
    send.textContent = labelKirim(n, bisa.length); send.disabled = sibuk || n < 1;
  }

  async function load(slug) {
    var a = must(await sb.from("artists").select("id,name,nama_panggung,genre,kota_asal,label,tahun_aktif_mulai,bio_singkat").eq("slug", slug).maybeSingle());
    if (!a) throw new Error("Artis \"" + slug + "\" tidak ditemukan. Cek ejaannya di alamat halaman artis.");
    /* Baris lengkap (bukan hanya hitungan): mode Perbaikan membawa isi lama utuh ke usulan daftar yang baru. */
    a.members = must(await sb.from("artist_members").select("nama,peran,tahun_masuk,tahun_keluar,status").eq("artist_id", a.id));
    a.songs = must(await sb.from("artist_songs").select("urutan,judul").eq("artist_id", a.id).order("urutan"));
    a.links = must(await sb.from("artist_links").select("platform,url,is_primary").eq("artist_id", a.id));
    a.pending = must(await sb.from("artist_edits").select("field").eq("artist_id", a.id).eq("status", "pending")).map(function (x) { return x.field; });
    /* Riwayat setuju/tolak: isian yang sudah ditangani tidak diusulkan ulang (lihat js/draf-saring.js). */
    a.edits = must(await sb.from("artist_edits").select("field,nilai_baru,bukti_link,status").eq("artist_id", a.id).in("status", ["approved", "rejected"]).limit(500));
    return a;
  }

  function tautan(u, cls) {
    var r = ringkasLink(u);
    if (!aman(u)) return el("span", r.teks, cls);
    var a = el("a", r.teks, cls); a.href = u; a.title = u; a.target = "_blank"; a.rel = "noopener noreferrer"; return a;
  }

  function render(draft) {
    list.textContent = ""; items = [];
    var rows = draft.map(function (d) { return { d: d, tahan: d.perbaikan ? "" : alasanTahan(d.field, artist, artist.pending) }; });
    rows = rows.filter(function (r) { return !r.tahan; }).concat(rows.filter(function (r) { return r.tahan; })); /* yang bisa dicentang di atas */
    rows.forEach(function (r) {
      var d = r.d, tahan = r.tahan, p = pecahAlasan(d.alasan);
      var li = el("li", "", tahan ? "kartu kunci" : "kartu"); li.style.setProperty("--i", items.length), lab = el("label"), box = el("input"), body = el("div", "", "isi");
      box.type = "checkbox"; box.disabled = !!tahan;
      var kepala = el("div", "", "kepala");
      kepala.append(el("b", LABEL[d.field] || d.field));
      if (d.perbaikan) kepala.append(el("span", "Perbaikan", "chip pb"));
      if (p.baru) kepala.append(el("span", "Sumber baru, lebih kuat dari yang pernah ditolak", "chip ok"));
      if (tahan) kepala.append(el("span", tahan, "chip lock"));
      body.append(kepala);
      if (d.perbaikan) { body.append(el("small", "Sekarang di profil:")); body.append(el("span", d.lama, "lm")); body.append(el("small", "Menjadi:")); }
      body.append(el("span", tampil(d.field, d.nilai_baru), "nilai"));
      if (p.peringatan.length) { var c = el("div", "", "cek"); c.append(el("strong", "Perlu dicek")); p.peringatan.forEach(function (k) { c.append(el("span", k)); }); body.append(c); }
      if (p.catatan.length) body.append(el("small", p.catatan.join(" ")));
      lab.append(box, body); li.append(lab);
      var sm = el("div", "", "sumber"); sm.append(tautan(d.bukti_link, "src"));
      p.sumber.filter(function (u) { return u !== d.bukti_link; }).forEach(function (u) { sm.append(tautan(u, "src alt")); });
      li.append(sm); list.append(li);
      items.push({ d: d, box: box, li: li, kepala: kepala });
    });
    bar.hidden = !items.length; sayAksi(""); segar();
  }
  list.addEventListener("change", segar);

  $id("f").addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var go = $id("go"); go.disabled = true; list.textContent = ""; bar.hidden = true; items = [];
    try {
      if (!window.sb) throw new Error("Supabase gagal dimuat.");
      var session = (await sb.auth.getSession()).data.session;
      if (!session) throw new Error("Belum masuk. Buka panel admin, masuk, lalu kembali ke sini.");
      say("Mengambil profil...", false, true);
      artist = await load(keSlug($id("slug").value));
      say("Dea sedang mencari, bisa sampai semenit...", false, true);
      var res = await fetch(WORKER, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
        body: JSON.stringify({ name: artist.nama_panggung || artist.name, hint: $id("hint").value.trim() }) });
      var j = await res.json();
      if (!res.ok) throw new Error(j.message || ("HTTP " + res.status));
      var s = DrafSaring.saring(j.draft, artist, artist.edits, artist.nama_panggung || artist.name);
      if (j.ragu) say("Dea ragu: sumbernya sepertinya membahas nama lain. Coba isi kolom petunjuk.", true);
      else say(j.draft.length + " isian punya bukti, " + j.dropped.length + " dibuang karena tidak terbukti. " + s.tampil.length + " ditampilkan, " + s.sembunyi.length + " disembunyikan karena sudah ditangani.");
      keHasil();
      render(s.tampil);
      ringkas(s.sembunyi);
    } catch (e) { say(e.message || String(e), true); }
    go.disabled = false;
  });

  send.addEventListener("click", async function () {
    var pick = items.filter(function (x) { return x.box.checked && !x.box.disabled; });
    if (!pick.length || sibuk) return;
    sibuk = true; segar(); sayAksi("Mengirim " + pick.length + " usulan...");
    var ok = 0, gagal = "";
    for (var x of pick) {
      var d = x.d, r;
      try { r = await sb.from("artist_edits").insert({ artist_id: artist.id, field: d.field, nilai_baru: d.nilai_baru, alasan: d.alasan.slice(0, 500), bukti_link: d.bukti_link }); }
      catch (e) { r = { error: e }; }
      if (r.error) { gagal = /terlalu_banyak/.test(r.error.message || "") ? "Batas 20 usulan per jam tercapai." : (r.error.message || "gagal mengirim"); break; }
      ok++; x.box.checked = false; x.box.disabled = true; x.li.classList.add("kunci", "terkirim"); x.kepala.append(el("span", "✓ Masuk antrean", "chip ok"));
    }
    sibuk = false; segar();
    var t = setelahKirim(ok, gagal); sayAksi(t.pesan, !!gagal);
    if (!t.pindah) return;
    var batal = el("a", "Tetap di sini", "batal"); batal.href = "#"; aksi.append(" ", batal);
    var id = setTimeout(function () { location.assign("./"); }, JEDA_PINDAH);
    batal.addEventListener("click", function (e) { e.preventDefault(); clearTimeout(id); sayAksi(ok + " usulan masuk antrean. Setujui di panel admin."); });
  });
})(typeof window !== "undefined" ? window : globalThis);
