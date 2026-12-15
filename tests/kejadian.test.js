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
  t("pendaftar baru", () => { const p = susun("profiles", { id: "u", nickname: "Sari" }); assert(p.body.includes("Sari")); assert.equal(p.buka, "dash"); });
  t("login biasa vs mencurigakan, tanpa IP", () => { const a = susun("login_logs", { id: 1, nama: "Budi", kota: "Bandung", perangkat: "Android", ip: "1.2.3.4" }); assert(a.title.includes("Login baru")); assert(!JSON.stringify(a).includes("1.2.3.4")); assert(!a.urgent); const b = susun("login_logs", { id: 2, flagged: true }); assert(b.title.includes("mencurigakan")); assert(b.urgent); });
  t("perubahan artis oleh tim sendiri diabaikan", () => { assert.equal(susun("artist_history", { id: 1, edited_by_nama: "Team GoWithDME" }), null); const p = susun("artist_history", { id: 2, artist_id: "a1", artis: "Raisa", field: "bio", edited_by_nama: "Dina" }); assert(p.body.includes("Raisa") && p.body.includes("Bio")); assert.equal(p.tag, "kejadian-artisubah-a1"); });
  t("foto artis pending", () => { assert(susun("artist_photo_queue", { id: 1, artis: "Sore", status: "pending" })); assert.equal(susun("artist_photo_queue", { id: 1, status: "approved" }), null); });
  t("chat admin: tag tetap, penting, isi dipendekkan", () => { const p = susun("admin_chat_messages", { id: 9, nama: "Rina", isi: "x".repeat(300) }); assert.equal(p.tag, "kejadian-chat"); assert(p.urgent); assert(p.body.length <= 110); assert.equal(p.buka, "chat"); });
  t("tabel asing atau rekaman kosong -> null", () => { assert.equal(susun("tabel_asing", { id: 1 }), null); assert.equal(susun("events", null), null); });
  t("teks dibersihkan dan dipendekkan", () => { assert.equal(bersih("<b>hai</b>\n\n  dunia"), "b hai /b dunia"); assert(bersih("x".repeat(200)).length <= 80); });
  t("daftar tabel sama dengan kasus yang ditangani", () => TABEL.forEach(x => assert(susun(x, { id: 1, status: x === "artist_reports" ? "open" : "pending", title: "t" }) !== null, x)));
  console.log("\n" + n + " uji lulus");
})().catch(e => { console.error("GAGAL", e.message); process.exit(1); });
