/* node tests/event-auto.test.js  (tanpa dependensi) */
const assert = require("assert"), fs = require("fs"), path = require("path");
const C = require("../js/event-auto-core.js");
let bad = 0; const t = (n, f) => { try { f(); console.log("ok     " + n); } catch (e) { bad++; console.log("GAGAL  " + n + "\n       " + e.message); } };

t("duplikat: judul sama beda tahun/akhiran, kota & tanggal sama", () => {
  assert.ok(C.sameEvent({ title: "Java Jazz Festival 2026", city_id: 1, event_date: "2026-12-05" }, { title: "Java Jazz Festival", city_id: "1", event_date: "2026-12-05" }));
});
t("duplikat: aturan lama admin (10 huruf pertama) tetap tertangkap", () => {
  assert.ok(C.sameEvent({ title: "Bandung Rock Festival Vol 2", city_id: 1, event_date: "2026-12-12" }, { title: "Bandung Rock Fest", city_id: 1, event_date: "2026-12-12" }));
});
t("duplikat: tanggal bertumpuk (event multi-hari)", () => {
  assert.ok(C.sameEvent({ title: "Pameran Batik Nusantara", city_id: 2, event_date: "2026-12-18", end_date: "2026-12-22" }, { title: "Pameran Batik Nusantara", city_id: 2, event_date: "2026-12-20" }));
});
t("bukan duplikat: tanggal beda / judul beda", () => {
  assert.ok(!C.sameEvent({ title: "Java Jazz Festival", city_id: 1, event_date: "2026-12-05" }, { title: "Java Jazz Festival", city_id: 1, event_date: "2027-03-05" }));
  assert.ok(!C.sameEvent({ title: "Pameran Lukisan", city_id: 1, event_date: "2026-12-05" }, { title: "Festival Kuliner", city_id: 1, event_date: "2026-12-05" }));
});
t("duplikat lintas-kota hanya bila judul & tanggal sama persis", () => {
  assert.ok(C.sameEvent({ title: "Java Jazz Festival", city_id: 1, event_date: "2026-12-05" }, { title: "JAVA JAZZ FESTIVAL", city_id: 9, event_date: "2026-12-05" }));
  assert.ok(!C.sameEvent({ title: "Festival Kuliner", city_id: 1, event_date: "2026-12-05" }, { title: "Festival Seni", city_id: 9, event_date: "2026-12-05" }));
});
t("slug sama dengan form event admin.js", () => {
  const src = fs.readFileSync(path.join(__dirname, "../js/admin.js"), "utf8");
  assert.ok(/function slug\(t,d\)\{return t\.toLowerCase\(\)\.normalize\("NFD"\)\.replace\(\/\[\\u0300-\\u036f\]\/g,""\)\.replace\(\/\[\^a-z0-9\]\+\/g,"-"\)\.replace\(\/\^-\|-\$\/g,""\)\+"-"\+d\}/.test(src), "rumus slug di admin.js berubah");
  assert.equal(C.slug("Jazz Ké Festival!", "2026-12-05"), "jazz-ke-festival-2026-12-05");
});
t("pilihGaya: contoh dari postingan terbit terbaru, bukan pendakian/komunitas", () => {
  const d = "Deskripsi yang cukup panjang untuk dijadikan contoh gaya penulisan postingan event.";
  const g = C.pilihGaya([
    { title: "A", status: "published", category: "konser", description: d, created_at: "2026-01-01" },
    { title: "B", status: "published", category: "naikgunung", description: d, created_at: "2026-02-01" },
    { title: "C", status: "draft", category: "festival", description: d, created_at: "2026-03-01" },
    { title: "D", status: "published", category: "festival", description: d, created_at: "2026-04-01", is_community: true },
    { title: "E", status: "published", category: "pameran", description: "pendek", created_at: "2026-05-01" }
  ], 3);
  assert.deepEqual(g.map((x) => x.title), ["A", "C"]);
});
t("buatBaris: kolom sama dengan form event; pameran tanpa genre/line-up", () => {
  const ev = { title: "Pameran Batik", city_id: "2", city: "Yogyakarta", event_date: "2026-12-20", category: "pameran", genre: "x", lineup: "y", organizer: "DKD", status: "published", price_label: "Gratis", venue: "JEC", description: "d", ticket_url: null };
  const d = C.buatBaris(ev, "https://p/x.jpg");
  assert.equal(d.status, "published"); assert.equal(d.city_id, 2); assert.equal(C.buatBaris({ ...ev, source_ig: "@akun" }, "").source_ig, "akun"); assert.equal(d.genre, null); assert.equal(d.lineup, null);
  assert.deepEqual(d.extra_posters, []); assert.equal(d.slug, "pameran-batik-yogyakarta-2026-12-20");
  const src = fs.readFileSync(path.join(__dirname, "../js/admin.js"), "utf8"), keys = /var KEYS=\[([^\]]+)\]/.exec(src)[1].replace(/"/g, "").split(",");
  const dipakai = keys.filter((k) => k in d), liar = Object.keys(d).filter((k) => !keys.includes(k) && !["category", "status", "slug", "extra_posters"].includes(k));
  assert.deepEqual(liar, [], "kolom yang tidak dikenal form event: " + liar);
  assert.ok(dipakai.includes("title") && dipakai.includes("poster_url"));
});
t("buatBaris: tanpa poster / tanpa penyelenggara / 'semua draft' -> draft", () => {
  const ev = { title: "X Fest", city_id: 1, event_date: "2026-12-20", category: "festival", organizer: "O", status: "published" };
  assert.equal(C.buatBaris(ev, "").status, "draft");
  assert.equal(C.buatBaris({ ...ev, organizer: null }, "https://p").status, "draft");
  assert.equal(C.buatBaris(ev, "https://p", { semuaDraft: true }).status, "draft");
  assert.equal(C.buatBaris(ev, "https://p").status, "published");
});
t("integrasi: titik pasang ada di panel (index.html, admin.js)", () => {
  const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
  assert.ok(/id="v_list"/.test(html) && /<div class="adm-hd">[\s\S]*?class="row"/.test(html.slice(html.indexOf('id="v_list"'))), "daftar event berubah");
  assert.ok(/event-auto-core\.js/.test(html) && /admin-event-auto\.js/.test(html), "skrip belum dipasang di index.html");
  assert.ok(html.indexOf("event-auto-core.js") < html.indexOf("admin-event-auto.js"));
  assert.ok(/admin-event-poster\.js/.test(html) && html.indexOf("admin-event-auto.js") < html.indexOf("admin-event-poster.js"), "skrip poster belum dipasang");
});
console.log(bad ? "\n" + bad + " GAGAL" : "\nSemua lolos."); process.exit(bad ? 1 : 0);
