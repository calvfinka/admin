/* Uji inti Generator Sosmed: node tests/sosmed-core.test.js */
var assert = require("assert"), S = require("../js/sosmed-core.js"), n = 0;
function t(nama, f) { try { f(); n++; console.log("ok  " + nama); } catch (e) { console.error("GAGAL " + nama + "\n  " + e.message); process.exitCode = 1; } }

var dita = { title: "Dita 'LOOK!' Mini Fan-Meeting in Jakarta", category: "lainnya", event_date: "2026-12-20", end_date: null,
  venue: "Glitz Inclusive, Kuningan City Mall, Jakarta Selatan", price_label: "Penjualan tiket segera diumumkan", lineup: "Dita Karang", organizer: "HIGHBREED Entertainment x OSOWA",
  genre: "", source_ig: "highbreed.certifie", ticket_url: "",
  description: "Dita Karang menggelar mini fan-meeting bertajuk \"LOOK!\" di Jakarta pada Minggu, 20 Desember 2026, pukul 16.00 WIB di Glitz Inclusive, Jakarta. Acara ini diumumkan oleh HIGHBREED Entertainment bersama OSOWA lewat akun X resmi mereka." };
var ctx = { today: "2026-12-08", kota: "Jakarta" };

t("jam dari deskripsi", function () { assert.strictEqual(S.waktu(dita.description), "16.00 WIB"); assert.strictEqual(S.waktu("jam 19:30 - 22:00 WITA"), "19.30–22.00 WITA"); assert.strictEqual(S.waktu("tanpa jam"), ""); });
t("selisih hari 12", function () { assert.strictEqual(S.selisihHari("2026-12-20", ctx.today), 12); });
t("penanda 12 hari lagi", function () { assert.strictEqual(S.penanda(dita, ctx).teks, "EVENT  •  12 HARI LAGI"); });
t("penanda besok/hari ini/berlangsung", function () {
  assert.strictEqual(S.penanda({ category: "konser", event_date: "2026-12-09" }, ctx).waktu, "BESOK");
  assert.strictEqual(S.penanda({ category: "konser", event_date: "2026-12-08" }, ctx).waktu, "HARI INI");
  assert.strictEqual(S.penanda({ category: "festival", event_date: "2026-12-06", end_date: "2026-12-09" }, ctx).waktu, "SEDANG BERLANGSUNG");
  assert.strictEqual(S.penanda({ category: "festival", event_date: "2027-03-06" }, ctx).waktu, "");
});
t("poin contoh: tanggal+jam, lokasi, tiket, line-up", function () {
  var r = S.susun(dita, JSON.parse(JSON.stringify(ctx))), pil = r.poin.filter(function (p) { return p.pilih; }).map(function (p) { return p.key; });
  assert.deepStrictEqual(pil, ["tanggal", "tempat", "lineup", "harga"]);
  assert.strictEqual(r.poin[0].value, "Minggu, 20 Des 2026 · 16.00 WIB");
  /* venue sudah memuat "Jakarta", jadi kota tidak ditempel lagi */
  assert.strictEqual(r.poin.filter(function (p) { return p.key === "tempat"; })[0].value, "Glitz Inclusive, Kuningan City Mall, Jakarta Selatan");
});
t("penyelenggara tidak ikut saat maks 4", function () {
  var r = S.susun(dita, { today: ctx.today, kota: "Jakarta" }); assert.ok(!r.poin.filter(function (p) { return p.key === "penyelenggara"; })[0].pilih);
});
t("gratis naik skor dan menang", function () {
  var e = Object.assign({}, dita, { price_label: "Gratis" }), h = S.kandidat(e, ctx).filter(function (p) { return p.key === "harga"; })[0];
  assert.strictEqual(h.value, "GRATIS"); assert.ok(h.skor >= 90);
});
t("nilai kosong/menyusul tidak jadi poin", function () {
  var k = S.kandidat({ category: "konser", event_date: "2026-12-20", lineup: "Menyusul", venue: "TBA", genre: "-" }, ctx).map(function (p) { return p.key; });
  assert.deepStrictEqual(k, ["tanggal", "tempat"]); /* tempat = kota saja, karena venue "TBA" dibuang */
});
t("naik gunung: gunung, mdpl, kuota terbatas", function () {
  var k = S.susun({ category: "naikgunung", event_date: "2026-12-27", mountain: "Gunung Papandayan", altitude_mdpl: 2665, difficulty: "pemula", duration: "2 hari 1 malam", quota: 12, venue: "" }, { today: ctx.today, kota: "Garut" });
  var by = {}; k.poin.forEach(function (p) { by[p.key] = p; });
  assert.strictEqual(by.ketinggian.value, "2.665 mdpl"); assert.strictEqual(by.kuota.label, "Kuota terbatas");
  assert.ok(by.gunung.pilih && by.kuota.pilih);
});
t("rentang tanggal", function () {
  assert.strictEqual(S.rentang("2026-12-20", "2026-12-22", false), "20–22 Des 2026");
  assert.strictEqual(S.rentang("2026-12-30", "2027-01-02", true), "30 Desember 2026 – 2 Januari 2027");
});
function gaya(tl, g) { return tl.filter(function (x) { return x.gaya === g; })[0]; }
t("tagline: Berita lengkap/ringkas, Dari deskripsi, Hook, Ajakan", function () {
  var tl = S.tagline(dita, ctx); assert.deepStrictEqual(tl.map(function (x) { return x.gaya; }), ["Berita lengkap", "Berita ringkas", "Dari deskripsi", "Hook", "Ajakan"]);
  assert.ok(/^Dita Karang menggelar/.test(gaya(tl, "Dari deskripsi").teks)); assert.ok(tl.every(function (x) { return x.teks.length <= 400; }));
  assert.strictEqual(gaya(tl, "Hook").teks, "Dita Karang hadir di Jakarta.");
});
t("berita 5W: siapa, kapan, di mana, tiket ada di dalam kalimat; lokasi tidak terpisah", function () {
  var b = S.beritaTeks(dita, ctx, "lengkap");
  assert.strictEqual(b, "**Dita Karang** akan hadir pada **Minggu, 20 Desember 2026**, pukul **16.00 WIB** di **Glitz Inclusive, Kuningan City Mall, Jakarta Selatan**. Informasi penjualan **tiket akan diumumkan menyusul**.");
  assert.strictEqual(S.tanpaPenanda(b).indexOf("**"), -1);
});
t("berita tanpa nama artis: 'Festival ini akan digelar...'", function () {
  var b = S.beritaTeks({ title: "Pesta Rakyat", category: "festival", event_date: "2026-12-20", venue: "Lapangan Gasibu, Bandung", price_label: "Gratis" }, { kota: "Bandung" }, "lengkap");
  assert.strictEqual(b, "Festival ini akan digelar pada **Minggu, 20 Desember 2026** di **Lapangan Gasibu, Bandung**. Acara ini **gratis**.");
});
t("caption & tagar", function () {
  var c = S.caption(dita, ctx, "Tagline"); assert.ok(c.indexOf("📅 Minggu, 20 Desember 2026 · 16.00 WIB") > -1); assert.ok(c.indexOf("#gowithdme") > -1 && c.indexOf("#ditakarang") > -1);
  assert.ok(S.tagar(dita, ctx).length <= 10);
});
t("potong tidak memotong di tengah kata", function () { var s = S.potong("satu dua tiga empat lima enam tujuh", 20); assert.ok(s.length <= 20 && /…$/.test(s)); });

/* ---- banyak pengisi acara & format kolom panel admin ---- */
var fest = { title: "Pestapora", category: "festival", event_date: "2026-12-05", end_date: "2026-12-06", venue: "JIExpo Kemayoran", price_label: "Mulai Rp350 rb", organizer: "Boss Creator",
  lineup: "Tulus & Friends, Hindia x Lomba Sihir, JKT48, Nadin Amizah, Sheila On 7, Feast, Kunto Aji, Bernadya, Juicy Luicy, Mahalini, Sal Priadi, Fourtwnty",
  rundown: "5 Des | 14:00 | Open gate\n5 Des | 19:30 | JKT48\n5 Des | 21:00 | Sheila On 7\n6 Des | 15:00 | Open gate\n6 Des | 20:00 | Tulus & Friends\n6 Des | 22:00 | Closing", description: "" };
t("& dan x tidak memecah nama (format koma panel)", function () {
  var n2 = S.daftarNama("Tulus & Friends, Hindia x Lomba Sihir"); assert.deepStrictEqual(n2, ["Tulus & Friends", "Hindia x Lomba Sihir"]);
});
t("banyak nama (12): satu kartu lebar, dikelompokkan 3 tingkat", function () {
  var f = Object.assign({}, fest, { rundown: "" }), k = S.kandidat(f, ctx).filter(function (p) { return p.key === "lineup"; })[0];
  assert.ok(k.penuh && k.tingkat && k.maks === 6 && k.label === "Line-up");
  var baris = k.value.split("\n"); assert.strictEqual(baris.length, 3);
  assert.deepStrictEqual(baris.map(function (b) { return b.split(" • ").length; }), [3, 4, 5]);
  assert.ok(baris[0].indexOf("Tulus & Friends") === 0); assert.ok(/urutan isian/.test(k.alasan));
});
t("30 nama: semua tampil (tidak ada yang hilang)", function () {
  var names = []; for (var i = 1; i <= 30; i++) names.push("Artis" + i);
  var k = S.kandidat({ category: "konser", event_date: "2026-12-20", lineup: names.join(", ") }, ctx).filter(function (p) { return p.key === "lineup"; })[0];
  assert.strictEqual(k.value.split(/\n| • /).length, 30);
});
t("rundown 2 hari: line-up per hari, open gate & closing dibuang", function () {
  var k = S.kandidat(fest, ctx).filter(function (p) { return p.key === "lineup"; })[0];
  assert.strictEqual(k.label, "Line-up per hari"); assert.strictEqual(k.value, "5 Des: JKT48 • Sheila On 7\n6 Des: Tulus & Friends");
});
t("festival besar: lineup lolos seleksi 4 poin", function () {
  var pil = S.susun(fest, { today: ctx.today, kota: "Jakarta" }).poin.filter(function (p) { return p.pilih; }).map(function (p) { return p.key; });
  assert.ok(pil.indexOf("lineup") > -1 && pil.indexOf("tanggal") > -1 && pil.length === 4);
});
t("hook menyebut banyak nama", function () {
  assert.strictEqual(S.sebut(["A", "B"]), "A dan B"); assert.strictEqual(S.sebut(["A", "B", "C", "D", "E"]), "A, B, dan 3 lainnya");
  assert.ok(/^Siap-siap! Tulus & Friends, Hindia x Lomba Sihir, dan 10 lainnya hadir di Jakarta\.$/.test(gaya(S.tagline(Object.assign({}, fest, { category: "konser" }), ctx), "Hook").teks));
});
t("caption memuat line-up per hari", function () { var c = S.caption(fest, ctx, "x"); assert.ok(c.indexOf("• 5 Des: JKT48, Sheila On 7") > -1); });
t("naik gunung: nomor WA diformat", function () {
  var k = S.kandidat({ category: "naikgunung", event_date: "2026-12-27", contact_wa: "6282243562960" }, ctx).filter(function (p) { return p.key === "kontak"; })[0];
  assert.strictEqual(k.value, "0822 4356 2960");
});

/* ---- pengelompokan artis (tingkat) ---- */
t("ukuran tingkat: 3 nama=1 tingkat, 6=2/4/0, 12=3/4/5, 22=4/9/9", function () {
  var f = function (n) { var nm = []; for (var i = 1; i <= n; i++) nm.push("N" + i); return S.kelompokLineup({ lineup: nm.join(", ") }).tingkat.map(function (t) { return t.nama.length; }); };
  assert.deepStrictEqual(f(3), [3]); assert.deepStrictEqual(f(6), [2, 4]); assert.deepStrictEqual(f(12), [3, 4, 5]); assert.deepStrictEqual(f(22), [4, 9, 9]);
});
t("penanda eksplisit: Headliner / Guest / Supporting", function () {
  var k = S.kelompokLineup({ lineup: "Headliner: Dewa 19, Slank | Guest Star: Naff | Supporting: Radja, Pasto, Element" });
  assert.strictEqual(k.sumber, "penanda di kolom Line-up");
  assert.deepStrictEqual(k.tingkat.map(function (t) { return t.kelas + ":" + t.nama.join("/"); }), ["1:Dewa 19/Slank", "2:Naff", "3:Radja/Pasto/Element"]);
});
t("penanda eksplisit lewat baris baru & label Indonesia", function () {
  var k = S.kelompokLineup({ lineup: "Bintang Utama: A, B\nPendukung: C, D" }); assert.deepStrictEqual(k.tingkat.map(function (t) { return t.kelas; }), [1, 3]);
});
t("urutan rundown: yang tampil paling malam jadi headliner", function () {
  var e = { lineup: "A1, B2, C3, D4, E5, F6, G7", rundown: "5 Des | 16:00 | G7\n5 Des | 17:00 | F6\n5 Des | 18:00 | E5\n5 Des | 19:00 | D4\n5 Des | 20:00 | C3\n5 Des | 21:00 | B2\n5 Des | 22:00 | A1" };
  var k = S.kelompokLineup(e); assert.strictEqual(k.sumber, "urutan tampil di Rundown"); assert.strictEqual(k.tingkat[0].nama[0], "A1"); assert.strictEqual(k.tingkat[0].nama[1], "B2");
});
t("rundown hanya dipakai bila cocok >= 60% dengan Line-up", function () {
  var e = { lineup: "A1, B2, C3, D4", rundown: "5 Des | 20:00 | Z9\n5 Des | 21:00 | Y8" }; assert.strictEqual(S.kelompokLineup(e).sumber, "urutan isian");
});
t("&, x, dan titik dua dalam nama tidak merusak pengelompokan", function () {
  var k = S.kelompokLineup({ lineup: "Tulus & Friends, Hindia x Lomba Sihir, A, B, C" }); assert.strictEqual(k.tingkat[0].nama[0], "Tulus & Friends");
});
/* ---- caption & tagar per platform ---- */
t("tagar: Instagram maks 5, TikTok maks 5, Facebook maks 3, selalu #gowithdme", function () {
  assert.strictEqual(S.tagar(fest, ctx, "instagram").length, 5); assert.strictEqual(S.tagar(fest, ctx, "tiktok").length, 5); assert.strictEqual(S.tagar(fest, ctx, "facebook").length, 3);
  ["instagram", "tiktok", "facebook"].forEach(function (p) { assert.strictEqual(S.tagar(fest, ctx, p)[0], "gowithdme"); });
});
t("caption TikTok singkat, Facebook naratif dengan tautan, Instagram beremoji", function () {
  var ig = S.caption(dita, ctx, "Tagline", "instagram"), tt = S.caption(dita, ctx, "Tagline", "tiktok"), fb = S.caption(Object.assign({}, dita, { ticket_url: "https://tiket.example/dita" }), ctx, "Tagline", "facebook");
  assert.ok(tt.length < ig.length); assert.ok(tt.indexOf("gowithdme.com") > -1); assert.ok(fb.indexOf("Tiket dan info: https://tiket.example/dita") > -1 && fb.indexOf("Lokasi:") > -1);
  assert.ok(ig.indexOf("📍") > -1); assert.ok((ig.match(/#/g) || []).length <= 5); assert.ok((fb.match(/#/g) || []).length <= 3);
});
t("caption tanpa platform = Instagram (kompatibel)", function () { assert.strictEqual(S.caption(dita, ctx, "x"), S.caption(dita, ctx, "x", "instagram")); });
t("tanggal terstruktur untuk blok tanggal", function () {
  assert.deepStrictEqual(S.tglStruktur(dita), { multi: false, hari: "MINGGU", d: "20", bln: "DES", thn: "2026" });
  assert.deepStrictEqual(S.tglStruktur(fest), { multi: true, hari: "SAB–MIN", d: "5–6", bln: "DES", thn: "2026" });
  assert.strictEqual(S.tglStruktur({ event_date: "2026-12-30", end_date: "2027-01-02" }).bln, "DES–JAN"); assert.strictEqual(S.tglStruktur({}), null);
});
t("berita festival: headliner di kalimat pertama, sisanya 'turut meramaikan'", function () {
  var b = S.beritaTeks(Object.assign({}, fest, { rundown: "" }), { kota: "Jakarta" }, "lengkap");
  assert.ok(/^\*\*Tulus & Friends, Hindia x Lomba Sihir, dan JKT48\*\* akan tampil pada \*\*5–6 Desember 2026\*\* di \*\*JIExpo Kemayoran, Jakarta\*\*\./.test(b));
  assert.ok(b.indexOf("Turut meramaikan Nadin Amizah") > -1 && b.indexOf("Harga tiket: **Mulai Rp350 rb**.") > -1);
  assert.ok(S.beritaTeks(fest, { kota: "Jakarta" }, "ringkas").indexOf("Turut meramaikan") === -1);
});
t("berita festival 2 hari: penampil per hari dari rundown", function () {
  assert.ok(S.beritaTeks(fest, { kota: "Jakarta" }, "lengkap").indexOf("Penampil **5 Des**: JKT48, Sheila On 7; **6 Des**: Tulus & Friends.") > -1);
});
t("berita naik gunung: gunung, mdpl, level, kuota, WA", function () {
  var b = S.beritaTeks({ category: "naikgunung", event_date: "2026-12-27", end_date: "2026-12-28", mountain: "Gunung Papandayan", altitude_mdpl: 2665, difficulty: "pemula", duration: "2 hari 1 malam", quota: 12, price_label: "Rp450 rb", contact_wa: "6282243562960" }, { kota: "Garut" }, "lengkap");
  assert.ok(b.indexOf("**Gunung Papandayan** (2.665 mdpl)") === 9 + 0 || b.indexOf("**Gunung Papandayan** (2.665 mdpl)") > -1); assert.ok(b.indexOf("Level pemula, kuota **12 peserta**.") > -1 && b.indexOf("**0822 4356 2960**") > -1);
});
console.log(n + " uji lolos");
