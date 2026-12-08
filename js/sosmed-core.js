/* Inti Generator Sosmed (murni, tanpa DOM, bisa diuji di Node: tests/sosmed-core.test.js).
   Tugasnya: dari satu baris event (tabel `events`) menyusun
   - judul dan penanda (kicker) ala "12 HARI LAGI",
   - POIN INFO yang layak tampil di gambar, masing-masing diberi SKOR beserta alasannya,
   - beberapa pilihan tagline (gaya Berita / Hook / Ajakan),
   - caption dan tagar untuk unggahan.
   Skor dihitung dari: bobot dasar tiap poin, kategori event (konser, naik gunung, dst.),
   kedekatan tanggal (urgensi), jenis tiket (gratis, segera, berbayar), kelengkapan data, dan panjang teks.
   Tidak ada yang ditebak: poin yang datanya kosong atau hanya "menyusul/TBA" tidak dibuat. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(); else root.SOSMED = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  var BLN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  var BLNP = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  var KAT = { konser: "Konser", naikgunung: "Naik Gunung", pameran: "Pameran", festival: "Festival", komedi: "Komedi", seminar: "Seminar", meetup: "Meetup", lainnya: "Event" };
  var DIF = { pemula: "Pemula", menengah: "Menengah", sulit: "Sulit" };
  var KATTAG = { konser: ["konser", "livemusic"], naikgunung: ["naikgunung", "pendakian"], pameran: ["pameran", "expo"], festival: ["festival"], komedi: ["standupcomedy"], seminar: ["seminar"], meetup: ["meetup"], lainnya: ["eventseru"] };

  /* ---------- pembantu teks & tanggal ---------- */
  function bersih(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }
  function kosong(s) {
    var v = bersih(s);
    return !v || /^(-|—|–|n\/a|na|tba|tbc|tbd|menyusul|segera diumumkan|belum (ada|diumumkan)|coming soon)$/i.test(v);
  }
  function potong(s, maks) {
    s = bersih(s); if (s.length <= maks) return s;
    var c = s.slice(0, maks - 1), i = c.lastIndexOf(" ");
    if (i > maks * 0.55) c = c.slice(0, i);
    return c.replace(/[\s,;:.\-–]+$/, "") + "…";
  }
  function utc(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null;
  }
  /* "Hari ini" menurut WIB (UTC+7), dipakai bila pemanggil tidak memberi tanggal. */
  function hariIniWIB(now) { return new Date((now || new Date()).getTime() + 7 * 3600e3).toISOString().slice(0, 10); }
  function selisihHari(iso, today) { var a = utc(iso), b = utc(today); return a == null || b == null ? null : Math.round((a - b) / 864e5); }
  function tglPanjang(iso) {
    var t = utc(iso); if (t == null) return ""; var d = new Date(t);
    return HARI[d.getUTCDay()] + ", " + d.getUTCDate() + " " + BLN[d.getUTCMonth()] + " " + d.getUTCFullYear();
  }
  function tglHariPendek(iso) {
    var t = utc(iso); if (t == null) return ""; var d = new Date(t);
    return HARI[d.getUTCDay()] + ", " + d.getUTCDate() + " " + BLNP[d.getUTCMonth()] + " " + d.getUTCFullYear();
  }
  function rentang(a, b, panjangBulan) {
    var ta = utc(a); if (ta == null) return ""; var tb = utc(b), M = panjangBulan ? BLN : BLNP;
    var da = new Date(ta); if (tb == null || tb <= ta) return da.getUTCDate() + " " + M[da.getUTCMonth()] + " " + da.getUTCFullYear();
    var db = new Date(tb);
    if (da.getUTCFullYear() === db.getUTCFullYear() && da.getUTCMonth() === db.getUTCMonth())
      return da.getUTCDate() + "–" + db.getUTCDate() + " " + M[db.getUTCMonth()] + " " + db.getUTCFullYear();
    return da.getUTCDate() + " " + M[da.getUTCMonth()] + (da.getUTCFullYear() !== db.getUTCFullYear() ? " " + da.getUTCFullYear() : "") + " – " + db.getUTCDate() + " " + M[db.getUTCMonth()] + " " + db.getUTCFullYear();
  }
  function ribuan(n) { return String(Math.round(+n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }

  /* Jam dari deskripsi: "pukul 16.00 WIB", "jam 19:30 - 22:00 WITA", "16.00 WIB". */
  function waktu(desc) {
    var s = bersih(desc), m = /(?:pukul|jam|pk\.?)\s*(\d{1,2})[.:](\d{2})(?:\s*(?:-|–|s\/d|sampai|hingga)\s*(\d{1,2})[.:](\d{2}))?\s*(WIB|WITA|WIT)?/i.exec(s);
    if (!m) m = /(\d{1,2})[.:](\d{2})()()\s*(WIB|WITA|WIT)\b/i.exec(s);
    if (!m) return "";
    var h = +m[1], mi = +m[2]; if (h > 23 || mi > 59) return "";
    var o = (h < 10 ? "0" : "") + h + "." + m[2];
    if (m[3] != null && m[3] !== "") { var h2 = +m[3], m2 = +m[4]; if (h2 <= 23 && m2 <= 59) o += "–" + (h2 < 10 ? "0" : "") + h2 + "." + m[4]; }
    return o + (m[5] ? " " + m[5].toUpperCase() : "");
  }

  function daftarNama(lineup) {
    var seen = {}, out = [];
    /* Format panel admin: "Band A, Band B" (pisah koma). "&" dan "x" TIDAK memisah, supaya "Tulus & Friends" tetap satu nama. */
    String(lineup || "").split(/[,;\n·•|]/).forEach(function (n) {
      n = bersih(n); var k = n.toLowerCase();
      if (!n || kosong(n) || seen[k]) return; seen[k] = 1; out.push(n);
    });
    return out;
  }

  /* Rundown panel admin: satu baris per slot "Hari | Jam | Acara". Slot non-penampil (open gate, closing, dst.) dibuang dari line-up. */
  var BUKAN_ACARA = /^(open\s*gate|gate\s*open|gate|doors?(\s*open)?|buka\s*gerbang|pintu\s*dibuka|opening|pembukaan|closing|penutupan|tutup|selesai|finish|break|ishoma|istirahat|intermission|soundcheck|registrasi|check\s*-?in|persiapan)\b/i;
  function rundownHari(txt) {
    var days = [], idx = {};
    String(txt || "").split(/\n/).forEach(function (ln) {
      var p = ln.split("|").map(bersih); if (p.length < 3 || !p[0] || !p[2]) return;
      if (!(p[0] in idx)) { idx[p[0]] = days.length; days.push({ hari: p[0], jam: [], acts: [] }); }
      var d = days[idx[p[0]]]; d.jam.push(p[1]); if (!BUKAN_ACARA.test(p[2]) && d.acts.indexOf(p[2]) < 0) d.acts.push(p[2]);
    });
    return days;
  }
  /* "A", "A dan B", "A, B, dan C", "A, B, dan 5 lainnya" */
  function sebut(nama) {
    if (nama.length <= 1) return nama[0] || "";
    if (nama.length === 2) return nama[0] + " dan " + nama[1];
    if (nama.length === 3) return nama[0] + ", " + nama[1] + ", dan " + nama[2];
    return nama[0] + ", " + nama[1] + ", dan " + (nama.length - 2) + " lainnya";
  }
  function noWA(v) {
    var d = String(v || "").replace(/\D/g, ""); if (d.length < 9) return "";
    if (d.indexOf("62") === 0) d = "0" + d.slice(2);
    return d.replace(/^(\d{4})(\d{4})(\d+)$/, "$1 $2 $3");
  }

  function infoHarga(e) {
    var l = bersih(e.price_label), url = bersih(e.ticket_url);
    if (!l) return url ? { jenis: "tiket", teks: "Tiket tersedia online" } : null;
    if (/\b(gratis|free|tanpa biaya|free entry)\b/i.test(l)) return { jenis: "gratis", teks: "GRATIS" };
    if (/segera|diumumkan|menyusul|tba|tbc|coming soon|belum/i.test(l)) return { jenis: "segera", teks: "Segera diumumkan" };
    return { jenis: "bayar", teks: potong(l, 80) };
  }

  function lokasi(e, kota) {
    var v = bersih(e.venue), k = bersih(kota);
    if (kosong(v)) return k;
    if (k && v.toLowerCase().indexOf(k.toLowerCase()) < 0) return v + ", " + k;
    return v;
  }

  /* ---------- kandidat poin + skor ---------- */
  /* Bobot dasar (0–100). Makin tinggi makin penting untuk orang yang menggulir feed. */
  var DASAR = { tanggal: 100, tempat: 92, harga: 78, lineup: 70, gunung: 90, ketinggian: 66, kesulitan: 64, kuota: 60, durasi: 58, penyelenggara: 38, genre: 34, sumber: 20 };
  var URUT = ["tanggal", "tempat", "gunung", "lineup", "harga", "ketinggian", "kesulitan", "durasi", "kuota", "kontak", "genre", "penyelenggara", "sumber"];
  var AMBANG = 45;

  function labelLineup(kat, n) {
    if (kat === "komedi") return "Comic";
    if (kat === "seminar") return "Pembicara";
    if (kat === "konser" || kat === "festival") return "Line-up";
    return n > 1 ? "Line-up" : "Bintang tamu";
  }

  function kandidat(e, ctx) {
    ctx = ctx || {}; e = e || {};
    var today = ctx.today || hariIniWIB(), kat = KAT[e.category] ? e.category : "lainnya", hari = selisihHari(e.event_date, today);
    var dekat = hari != null && hari >= 0 && hari <= 7, lewat = hari != null && hari < 0, out = [];
    function tambah(key, label, value, skor, alasan, opsi) {
      value = String(value == null ? "" : value).split("\n").map(bersih).filter(Boolean).join("\n"); if (!value) return;
      if (opsi && opsi.penuh) { out.push({ key: key, label: label, value: value, skor: Math.max(0, Math.round(skor)), alasan: alasan.join("; "), penuh: true, maks: opsi.maks || 4 }); return; }
      if (value.length > 80) { value = potong(value, 80); alasan.push("teks panjang dipotong"); skor -= 16; }
      else if (value.length > 48) { skor -= 8; alasan.push("teks agak panjang"); }
      out.push({ key: key, label: label, value: value, skor: Math.max(0, Math.round(skor)), alasan: alasan.join("; ") });
    }

    /* Tanggal (+ jam digabung agar hemat tempat) */
    var jam = waktu(e.description), al = ["selalu penting"], sk = DASAR.tanggal, banyak = e.end_date && e.end_date !== e.event_date;
    var tgl = banyak ? rentang(e.event_date, e.end_date, true) : tglPanjang(e.event_date);
    if (tgl) {
      if (jam) {
        /* Hari tunggal + jam: bulan disingkat agar muat satu baris ("Minggu, 20 Des 2026 · 16.00 WIB"). */
        tgl = (banyak ? tgl : tglHariPendek(e.event_date)) + " · " + jam;
        al.push("jam " + jam + " ditemukan di deskripsi, digabung");
      }
      if (dekat) al.push("tinggal " + hari + " hari");
      tambah("tanggal", jam ? "Tanggal & jam" : "Tanggal", tgl, sk, al);
    }

    /* Tempat */
    var lok = lokasi(e, ctx.kota);
    if (lok) {
      al = ["lokasi menentukan orang datang atau tidak"]; sk = DASAR.tempat;
      if (kat === "naikgunung") { sk -= 35; al.push("naik gunung: nama gunung lebih utama"); }
      tambah("tempat", kat === "naikgunung" ? "Basecamp / kota" : "Lokasi", lok, sk, al);
    }

    /* Tiket / harga */
    var h = infoHarga(e);
    if (h) {
      al = []; sk = DASAR.harga;
      if (h.jenis === "gratis") { sk += 15; al.push("gratis = daya tarik utama"); }
      else if (h.jenis === "bayar") { sk += 8; al.push("harga jelas membantu keputusan"); }
      else if (h.jenis === "tiket") { sk -= 8; al.push("hanya ada tautan, tanpa harga"); }
      else { al.push("tiket belum dibuka, tetap jadi kabar penting"); }
      if (kat === "pameran") { sk += 10; al.push("pameran: harga masuk dicari orang"); }
      if (kat === "seminar") sk += 6;
      if (dekat) { sk += 8; al.push("event dekat, info tiket makin mendesak"); }
      if (lewat) { sk -= 30; al.push("event sudah lewat"); }
      tambah("harga", h.jenis === "gratis" ? "Tiket" : "Tiket / harga", h.teks, sk, al);
    }

    /* Line-up / pembicara. Banyak penampil = kartu lebar berisi SEMUA nama (kecuali >24 nama);
       bila Rundown memuat 2 hari atau lebih, ditampilkan per hari. */
    var nama = daftarNama(e.lineup), hariRun = rundownHari(e.rundown).filter(function (d) { return d.acts.length; });
    var totalAct = hariRun.reduce(function (a, d) { return a + d.acts.length; }, 0), pentas = kat === "konser" || kat === "festival" || kat === "komedi";
    if (kat !== "naikgunung" && hariRun.length >= 2 && totalAct >= 2) {
      al = ["rundown 2 hari atau lebih: line-up ditampilkan per hari"]; sk = DASAR.lineup + (pentas ? 18 : 0) + 6;
      var baris = hariRun.slice(0, 4).map(function (d) { return d.hari + ": " + d.acts.slice(0, 8).join(" • ") + (d.acts.length > 8 ? " • +" + (d.acts.length - 8) : ""); });
      tambah("lineup", "Line-up per hari", baris.join("\n"), sk, al, { penuh: true, maks: 5 });
    } else if (nama.length && kat !== "naikgunung") {
      al = ["nama bintang tamu menarik penggemar"]; sk = DASAR.lineup;
      if (pentas) { sk += 18; al.push("kategori ini dipilih karena penampilnya"); }
      if (kat === "seminar") { sk += 14; al.push("pembicara menentukan nilai acara"); }
      if (nama.length > 3) {
        sk += Math.min(8, nama.length); al.push(nama.length + " nama: semua ditampilkan dalam kartu lebar" + (nama.length > 24 ? " (24 pertama + sisanya)" : ""));
        var tampil = nama.slice(0, 24).join(" • ") + (nama.length > 24 ? " • +" + (nama.length - 24) + " lainnya" : "");
        tambah("lineup", labelLineup(kat, nama.length), tampil, sk, al, { penuh: true, maks: 4 });
      } else tambah("lineup", labelLineup(kat, nama.length), nama.join(", "), sk, al);
    }

    /* Naik gunung */
    if (kat === "naikgunung") {
      if (!kosong(e.mountain)) tambah("gunung", "Gunung", e.mountain, DASAR.gunung, ["tujuan pendakian"]);
      if (+e.altitude_mdpl > 0) tambah("ketinggian", "Ketinggian", ribuan(e.altitude_mdpl) + " mdpl", DASAR.ketinggian, ["angka yang sering dicari pendaki"]);
      if (DIF[e.difficulty]) tambah("kesulitan", "Level", DIF[e.difficulty], DASAR.kesulitan, ["membantu memilih sesuai kemampuan"]);
      if (!kosong(e.duration)) tambah("durasi", "Durasi", e.duration, DASAR.durasi, ["gambaran waktu perjalanan"]);
      if (+e.quota > 0) {
        al = ["jumlah peserta"]; sk = DASAR.kuota;
        if (+e.quota <= 15) { sk += 18; al.push("kuota kecil = alasan segera daftar"); }
        tambah("kuota", +e.quota <= 15 ? "Kuota terbatas" : "Kuota", e.quota + " peserta", sk, al);
      }
    }

    if (kat === "naikgunung" && noWA(e.contact_wa)) tambah("kontak", "Daftar via WA", noWA(e.contact_wa), 62, ["kontak pendaftaran dari kolom WhatsApp"]);
    if (!kosong(e.genre)) tambah("genre", "Genre", e.genre, DASAR.genre + (kat === "pameran" ? 8 : 0), ["pelengkap suasana"]);
    if (!kosong(e.organizer)) tambah("penyelenggara", "Penyelenggara", e.organizer, DASAR.penyelenggara + (kat === "meetup" ? 10 : 0), ["kredibilitas, bukan prioritas"]);
    if (!kosong(e.source_ig)) tambah("sumber", "Sumber", "@" + bersih(e.source_ig).replace(/^@/, ""), DASAR.sumber, ["kredit sumber informasi"]);

    out.sort(function (a, b) { return URUT.indexOf(a.key) - URUT.indexOf(b.key); });
    return out;
  }

  /* Pilih poin dengan skor tertinggi (maks N, skor >= ambang). Urutan tampil tetap URUT agar enak dibaca. */
  function pilih(kand, maks, ambang) {
    maks = maks || 4; ambang = ambang == null ? AMBANG : ambang;
    var top = kand.slice().sort(function (a, b) { return b.skor - a.skor || URUT.indexOf(a.key) - URUT.indexOf(b.key); })
      .filter(function (k) { return k.skor >= ambang; }).slice(0, maks).map(function (k) { return k.key; });
    kand.forEach(function (k) { k.pilih = top.indexOf(k.key) > -1; });
    return kand;
  }

  /* ---------- judul, penanda, tagline ---------- */
  function judul(e) { return bersih(e && e.title).replace(/\s*\(salinan\)\s*$/i, ""); }

  function penanda(e, ctx) {
    ctx = ctx || {}; var kat = KAT[e.category] ? e.category : "lainnya", today = ctx.today || hariIniWIB();
    var d = selisihHari(e.event_date, today), akhir = e.end_date ? selisihHari(e.end_date, today) : d, w = "";
    if (d != null) {
      if (d < 0 && akhir != null && akhir >= 0) w = "SEDANG BERLANGSUNG";
      else if (d === 0) w = "HARI INI";
      else if (d === 1) w = "BESOK";
      else if (d > 1 && d <= 30) w = d + " HARI LAGI";
    }
    return { kategori: KAT[kat].toUpperCase(), waktu: w, teks: [KAT[kat].toUpperCase(), w].filter(Boolean).join("  •  ") };
  }

  function kalimatPertama(desc) {
    var s = bersih(String(desc || "").replace(/https?:\/\/\S+/g, "")), re = /[.!?](?=\s|$)/g, m;
    while ((m = re.exec(s))) { if (m.index >= 30) return s.slice(0, m.index + 1); }
    return s.length >= 30 ? s : "";
  }

  function tagline(e, ctx) {
    ctx = ctx || {}; var today = ctx.today || hariIniWIB(), kat = KAT[e.category] ? e.category : "lainnya", kota = bersih(ctx.kota);
    var d = selisihHari(e.event_date, today), h = infoHarga(e), nama = daftarNama(e.lineup), out = [];
    var lok = !kosong(e.venue) ? bersih(e.venue).split(",")[0] : "";

    /* 1) Berita: kalimat pertama deskripsi, atau dirangkai dari data */
    var kal = kalimatPertama(e.description);
    if (kal.length >= 35) out.push({ gaya: "Berita", teks: potong(kal, 150) });
    else {
      var t = judul(e) + " digelar " + (e.end_date && e.end_date !== e.event_date ? rentang(e.event_date, e.end_date, true) : tglPanjang(e.event_date)) + (lok ? " di " + lok : kota ? " di " + kota : "") + ".";
      out.push({ gaya: "Berita", teks: potong(t, 150) });
    }

    /* 2) Hook: kalimat pembuka per kategori */
    var hook = {
      konser: nama.length ? "Siap-siap! " + sebut(nama) + " hadir" + (kota ? " di " + kota : "") + "." : "Malam penuh musik menantimu" + (kota ? " di " + kota : "") + ".",
      festival: nama.length > 1 ? sebut(nama) + " siap meramaikan festival" + (kota ? " di " + kota : "") + "." : "Festival seru menantimu" + (kota ? " di " + kota : "") + ".",
      komedi: "Siap ngakak bareng" + (kota ? " di " + kota : "") + "!",
      naikgunung: !kosong(e.mountain) ? "Waktunya mendaki! " + bersih(e.mountain) + " menantimu." : "Waktunya mendaki, siapkan langkahmu!",
      pameran: "Jelajahi pameran terbaru" + (kota ? " di " + kota : "") + ".",
      seminar: "Tambah wawasan baru" + (kota ? " di " + kota : "") + ".",
      meetup: "Kumpul bareng" + (kota ? " di " + kota : "") + ", yuk!",
      lainnya: nama.length ? sebut(nama) + " hadir" + (kota ? " di " + kota : "") + "." : "Seru-seruan bareng" + (kota ? " di " + kota : "") + "."
    }[kat];
    out.push({ gaya: "Hook", teks: hook });

    /* 3) Ajakan: dipilih dari kondisi terpenting saat ini */
    var aj;
    if (d === 0) aj = "Jangan sampai terlewat, acaranya berlangsung hari ini!";
    else if (d === 1) aj = "Jangan sampai terlewat, acaranya besok!";
    else if (kat === "naikgunung" && +e.quota > 0 && +e.quota <= 15) aj = "Kuota terbatas, daftar sebelum penuh.";
    else if (h && h.jenis === "gratis") aj = "Gratis! Ajak teman dan datang bareng.";
    else if (h && (h.jenis === "bayar" || h.jenis === "tiket")) aj = "Tiket sudah dibuka, amankan tempatmu sekarang.";
    else aj = "Catat tanggalnya dan pantau terus kabar tiketnya di gowithdme.com.";
    out.push({ gaya: "Ajakan", teks: aj });
    return out;
  }

  /* ---------- caption & tagar ---------- */
  function slugTag(s) { return bersih(s).toLowerCase().replace(/[^a-z0-9]+/g, ""); }
  function tagar(e, ctx) {
    var kat = KAT[e.category] ? e.category : "lainnya", kota = slugTag(ctx && ctx.kota), t = ["gowithdme"].concat(KATTAG[kat]);
    if (kota) t.push(kota, "event" + kota);
    daftarNama(e.lineup).slice(0, 4).forEach(function (n) { var s = slugTag(n); if (s.length >= 3) t.push(s); });
    var seen = {}; return t.filter(function (x) { if (seen[x]) return false; seen[x] = 1; return true; }).slice(0, 10);
  }

  function caption(e, ctx, tag) {
    ctx = ctx || {}; var L = [], k = kandidat(e, ctx), by = {}; k.forEach(function (x) { by[x.key] = x; });
    var jam = waktu(e.description), h = infoHarga(e), nama = daftarNama(e.lineup), lok = lokasi(e, ctx.kota);
    L.push("📣 " + judul(e));
    if (tag && bersih(tag)) L.push("", bersih(tag));
    L.push("");
    var tgl = e.end_date && e.end_date !== e.event_date ? rentang(e.event_date, e.end_date, true) : tglPanjang(e.event_date);
    if (tgl) L.push("📅 " + tgl + (jam ? " · " + jam : ""));
    if (lok) L.push("📍 " + lok);
    if (h) L.push("🎟️ " + h.teks);
    var hr = rundownHari(e.rundown).filter(function (d) { return d.acts.length; });
    if (hr.length >= 2) { L.push("🎤 Line-up:"); hr.forEach(function (d) { L.push("• " + d.hari + ": " + d.acts.join(", ")); }); }
    else if (nama.length) L.push("🎤 " + labelLineup(KAT[e.category] ? e.category : "lainnya", nama.length) + ": " + nama.join(", "));
    if (!kosong(e.mountain)) L.push("⛰️ " + bersih(e.mountain) + (+e.altitude_mdpl > 0 ? " (" + ribuan(e.altitude_mdpl) + " mdpl)" : ""));
    if (bersih(e.ticket_url)) L.push("🔗 " + bersih(e.ticket_url));
    L.push("", "Info lengkap & cari teman berangkat bareng di gowithdme.com", "", tagar(e, ctx).map(function (x) { return "#" + x; }).join(" "));
    return L.join("\n");
  }

  /* ---------- gabungan: satu panggilan untuk UI ---------- */
  function susun(e, ctx, maks) {
    ctx = ctx || {}; if (!ctx.today) ctx.today = hariIniWIB();
    var kand = pilih(kandidat(e, ctx), maks || 4), tl = tagline(e, ctx);
    return { judul: judul(e), penanda: penanda(e, ctx), tagline: tl, poin: kand, tagar: tagar(e, ctx), caption: caption(e, ctx, tl[0] && tl[0].teks) };
  }

  return {
    susun: susun, kandidat: kandidat, pilih: pilih, judul: judul, penanda: penanda, tagline: tagline, caption: caption, tagar: tagar,
    waktu: waktu, tglPanjang: tglPanjang, rentang: rentang, selisihHari: selisihHari, hariIniWIB: hariIniWIB, potong: potong, bersih: bersih,
    infoHarga: infoHarga, daftarNama: daftarNama, rundownHari: rundownHari, sebut: sebut, KAT: KAT, AMBANG: AMBANG
  };
});
