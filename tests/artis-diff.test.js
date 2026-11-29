/* Jalankan: node tests/artis-diff.test.js  (mode admin: peringatan usulan yang menghapus item). */
const assert = require("assert"), D = require("../js/artis-diff.js");
let bad = 0; const t = (n, f) => { try { f(); console.log("ok  " + n); } catch (e) { bad++; console.error("GAGAL " + n + "\n  " + e.message); } };
const ig = { platform: "instagram", url: "https://instagram.com/perunggu_", is_primary: true };
const yt = { platform: "youtube", url: "https://youtube.com/@perunggu", is_primary: false };
t("Instagram diganti YouTube: Instagram terdeteksi hilang", () => assert.deepStrictEqual(D.gone("links", JSON.stringify([ig]), JSON.stringify([yt])), ["instagram: https://instagram.com/perunggu_"]));
t("menambah YouTube tanpa membuang Instagram: aman", () => assert.deepStrictEqual(D.gone("links", JSON.stringify([ig]), JSON.stringify([ig, yt])), []));
t("huruf besar/kecil pada url tidak dianggap beda", () => assert.deepStrictEqual(D.gone("links", JSON.stringify([ig]), JSON.stringify([{ ...ig, url: "https://INSTAGRAM.com/Perunggu_" }])), []));
t("field non-daftar dan JSON rusak tidak error", () => { assert.deepStrictEqual(D.gone("genre", "Rock", "Pop"), []); assert.deepStrictEqual(D.gone("links", "x", "y"), []); });
t("anggota dan lagu", () => { assert.deepStrictEqual(D.gone("members", JSON.stringify([{ nama: "Adam" }, { nama: "Bima" }]), JSON.stringify([{ nama: "Adam" }])), ["Bima"]); assert.deepStrictEqual(D.gone("songs", JSON.stringify([{ judul: "A" }]), "[]"), ["A"]); });
process.exitCode = bad ? 1 : 0;
