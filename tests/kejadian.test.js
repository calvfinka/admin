// node tests/kejadian.test.js : uji logika murni push-kejadian
const assert = require("assert");
(async () => {
  const { susun, bersih, TABEL } = await import("../supabase/functions/push-kejadian/kejadian.js");
  let n = 0; const t = (m, f) => { f(); n++; console.log("ok  " + m); };
  t("event pending dikabari ke review", () => { const p = susun("events", { id: 1, status: "pending", title: "Konser A" }); assert.equal(p.buka, "review"); assert.equal(p.body, "Konser A"); });
  t("event buatan admin (published/draft) tidak dikabari", () => { assert.equal(susun("events", { id: 1, status: "published", title: "x" }), null); assert.equal(susun("events", { id: 2, status: "draft" }), null); });
  t("laporan forum memakai alasan", () => assert.equal(susun("forum_reports", { id: 3, reason: "spam" }).body, "spam"));
  t("usulan artis selain pending diabaikan", () => { assert.equal(susun("artist_edits", { id: 4, status: "approved" }), null); assert.equal(susun("artist_edits", { id: 4, status: "pending" }).buka, "artis"); });
  t("pesanan menampilkan pembeli dan produk", () => assert.equal(susun("tpl_orders", { id: 5, buyer_name: "Sari", product_name: "Tema" }).body, "Sari · Tema"));
  t("kata terlarang tidak membocorkan isi", () => { const p = susun("word_violations", { id: 6, word: "rahasia", user_id: "u1" }); assert(!JSON.stringify(p).includes("rahasia")); assert(!JSON.stringify(p).includes("u1")); });
  t("tabel asing atau rekaman kosong -> null", () => { assert.equal(susun("profiles", { id: 1 }), null); assert.equal(susun("events", null), null); });
  t("teks dibersihkan dan dipendekkan", () => { assert.equal(bersih("<b>hai</b>\n\n  dunia"), "b hai /b dunia"); assert(bersih("x".repeat(200)).length <= 80); });
  t("daftar tabel sama dengan kasus yang ditangani", () => TABEL.forEach(x => assert(susun(x, { id: 1, status: x === "artist_reports" ? "open" : "pending", title: "t" }) !== null, x)));
  console.log("\n" + n + " uji lulus");
})().catch(e => { console.error("GAGAL", e.message); process.exit(1); });
