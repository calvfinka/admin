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
/* --- diskografi: tambah / ubah / hapus per item, dan deteksi data berubah (stale) --- */
{
  const D2 = require("../js/artis-diff.js"), J = JSON.stringify;
  const a = { judul: "Lagu A", jenis: "single", tahun: 2019, catatan: null }, b = { judul: "Album B", jenis: "album", tahun: 2021, catatan: "debut" };
  let bad2 = 0; const t2 = (n, f) => { try { f(); console.log("ok  " + n); } catch (e) { bad2++; console.error("GAGAL " + n + "\n  " + e.message); } };
  t2("diskografi: ditambah, diubah, dihapus dibedakan", () => {
    const d = D2.diff("discography", J([a, b]), J([{ ...a, jenis: "ep" }, { judul: "Baru", jenis: "single", tahun: null, catatan: null }]));
    assert.strictEqual(d.add.length, 1); assert.strictEqual(d.chg.length, 1); assert.strictEqual(d.del.length, 1);
    assert.strictEqual(d.del[0].judul, "Album B"); assert.strictEqual(d.chg[0].to.jenis, "ep");
  });
  t2("diskografi: urutan ulang saja = tidak ada perubahan", () => {
    const d = D2.diff("discography", J([a, b]), J([b, a])); assert.deepStrictEqual([d.add.length, d.chg.length, d.del.length, d.same], [0, 0, 0, 2]);
  });
  t2("diskografi: judul kembar beda jenis, satu dibuang = terdeteksi hilang", () => {
    const x = { judul: "Hindia", jenis: "single", tahun: 2020 }, y = { judul: "Hindia", jenis: "album", tahun: 2020 };
    assert.strictEqual(D2.gone("discography", J([x, y]), J([x])).length, 1);
  });
  t2("diskografi: gone memberi label terbaca; tahun angka vs teks tidak dianggap beda", () => {
    assert.deepStrictEqual(D2.gone("discography", J([b]), "[]"), ["Album B (Album, 2021)"]);
    assert.deepStrictEqual(D2.gone("discography", J([{ ...b, tahun: "2021" }]), J([b])), []);
  });
  t2("same: urutan diabaikan kecuali lagu; null = kosong; teks dirapikan", () => {
    assert.ok(D2.same("discography", J([a, b]), J([b, a])));
    assert.ok(!D2.same("songs", J([{ judul: "X" }, { judul: "Y" }]), J([{ judul: "Y" }, { judul: "X" }])));
    assert.ok(D2.same("discography", null, "[]")); assert.ok(D2.same("genre", null, "")); assert.ok(D2.same("genre", "Rock ", "Rock"));
    assert.ok(!D2.same("discography", J([a]), J([{ ...a, tahun: 2020 }])));
    assert.ok(D2.same("discography", J([{ judul: "Z", jenis: "", tahun: "", catatan: "" }]), J([{ judul: "Z", jenis: "single", tahun: null, catatan: null }])));
  });
  if (bad2) process.exitCode = 1;
}
