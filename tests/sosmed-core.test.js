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
t("tagline: berita dari deskripsi, 3 gaya, panjang aman", function () {
  var tl = S.tagline(dita, ctx); assert.deepStrictEqual(tl.map(function (x) { return x.gaya; }), ["Berita", "Hook", "Ajakan"]);
  assert.ok(/^Dita Karang menggelar/.test(tl[0].teks)); assert.ok(tl.every(function (x) { return x.teks.length <= 151; }));
  assert.strictEqual(tl[1].teks, "Dita Karang hadir di Jakarta.");
});
t("tagline tanpa deskripsi dirangkai dari data", function () {
  var tl = S.tagline({ title: "Pesta Rakyat", category: "festival", event_date: "2026-12-20", venue: "Lapangan Gasibu, Bandung" }, { today: ctx.today, kota: "Bandung" });
  assert.strictEqual(tl[0].teks, "Pesta Rakyat digelar Minggu, 20 Desember 2026 di Lapangan Gasibu.");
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
t("banyak nama (12): satu kartu lebar berisi semua nama", function () {
  var f = Object.assign({}, fest, { rundown: "" }), k = S.kandidat(f, ctx).filter(function (p) { return p.key === "lineup"; })[0];
  assert.ok(k.penuh && k.maks === 4 && k.label === "Line-up"); assert.strictEqual(k.value.split(" • ").length, 12); assert.ok(k.value.indexOf("Tulus & Friends") === 0);
});
t("lebih dari 24 nama: 24 pertama + sisanya", function () {
  var names = []; for (var i = 1; i <= 30; i++) names.push("Artis" + i);
  var k = S.kandidat({ category: "konser", event_date: "2026-12-20", lineup: names.join(", ") }, ctx).filter(function (p) { return p.key === "lineup"; })[0];
  assert.ok(/\+6 lainnya$/.test(k.value));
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
  assert.ok(/^Siap-siap! Tulus & Friends, Hindia x Lomba Sihir, dan 10 lainnya hadir di Jakarta\.$/.test(S.tagline(Object.assign({}, fest, { category: "konser" }), ctx)[1].teks));
});
t("caption memuat line-up per hari", function () { var c = S.caption(fest, ctx, "x"); assert.ok(c.indexOf("• 5 Des: JKT48, Sheila On 7") > -1); });
t("naik gunung: nomor WA diformat", function () {
  var k = S.kandidat({ category: "naikgunung", event_date: "2026-12-27", contact_wa: "6282243562960" }, ctx).filter(function (p) { return p.key === "kontak"; })[0];
  assert.strictEqual(k.value, "0822 4356 2960");
});
console.log(n + " uji lolos");
