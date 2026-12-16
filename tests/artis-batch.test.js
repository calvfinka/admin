/* Jalankan: node tests/artis-batch.test.js  (antrean Edit teks: selisih daftar dan aturan "Setujui semua"). */
const assert = require("assert"), B = require("../js/artis-batch.js"), D = require("../js/artis-diff.js");
let bad = 0; const t = (n, f) => { try { f(); console.log("ok  " + n); } catch (e) { bad++; console.error("GAGAL " + n + "\n  " + e.message); } };
const A = (id, nama) => ({ slug: id, nama_panggung: nama });
const E = (id, artist, field, lama, baru, extra) => Object.assign({ id, artist_id: artist, artists: A(artist, artist.toUpperCase()), field, nilai_lama: lama, nilai_baru: baru, alasan: "", created_at: "2026-11-29T10:00:00Z" }, extra || {});
const J = (a) => JSON.stringify(a);
const plan = (e) => B.plan(e, D.gone);

t("daftar: hanya yang ditambah/dihapus yang tampil, urutan ulang tidak dihitung", () => {
  const d = B.delta("members", J([{ nama: "Adam" }, { nama: "Bima" }]), J([{ nama: "Bima" }, { nama: "Adam" }, { nama: "Cici" }]));
  assert.deepStrictEqual(d.add, ["Cici (?–kini, aktif)"]); assert.deepStrictEqual(d.del, []);
});
t("daftar: peran berubah = baris lama hilang + baris baru muncul", () => {
  const d = B.delta("members", J([{ nama: "Adam", peran: "gitar" }]), J([{ nama: "Adam", peran: "bass" }]));
  assert.strictEqual(d.add.length, 1); assert.strictEqual(d.del.length, 1);
});
t("daftar kosong di salah satu sisi, JSON rusak, dan isian biasa", () => {
  assert.deepStrictEqual(B.delta("songs", null, J([{ judul: "A" }])), { add: ["A"], del: [] });
  assert.strictEqual(B.delta("songs", "x", "[]"), null); assert.strictEqual(B.delta("genre", "Rock", "Pop"), null);
});
t("pengelompokan per artis, urutan terlama dulu dipertahankan", () => {
  const p = plan([E(1, "feast", "genre", "", "Rock"), E(2, "perunggu", "genre", "", "Pop"), E(3, "feast", "bio_singkat", "", "Band")]);
  assert.deepStrictEqual(p.groups.map(g => g.id + ":" + g.items.length), ["feast:2", "perunggu:1"]);
  assert.strictEqual(p.safe.length, 3); assert.strictEqual(p.heldN, 0);
});
t("usulan yang MENGHAPUS item ditahan", () => {
  const p = plan([E(1, "feast", "members", J([{ nama: "Adam" }, { nama: "Bima" }]), J([{ nama: "Adam" }])), E(2, "feast", "genre", "", "Rock")]);
  assert.deepStrictEqual(p.safe.map(r => r.id), [2]); assert.strictEqual(p.hold[1], "menghapus item");
});
t("dua usulan untuk isian & artis yang sama: dua-duanya ditahan; artis lain tidak ikut terhambat", () => {
  const p = plan([E(1, "feast", "genre", "", "Rock"), E(2, "feast", "genre", "", "Pop"), E(3, "perunggu", "genre", "", "Rock")]);
  assert.deepStrictEqual(p.safe.map(r => r.id), [3]); assert.ok(p.hold[1] && p.hold[2]);
});
t("usulan [Otomatis] dan artis terhapus ditahan", () => {
  const p = plan([E(1, "feast", "genre", "", "Rock", { alasan: "[Otomatis] sumber kosong" }), Object.assign(E(2, "x", "genre", "", "Rock"), { artists: null })]);
  assert.strictEqual(p.safe.length, 0); assert.strictEqual(p.heldN, 2);
});
t("menambah item ke daftar aman", () => {
  const p = plan([E(1, "feast", "songs", J([{ judul: "A" }]), J([{ judul: "A" }, { judul: "B" }]))]);
  assert.strictEqual(p.safe.length, 1);
});
process.exitCode = bad ? 1 : 0;
/* --- diskografi di antrean --- */
{
  let bad2 = 0; const t2 = (n, f) => { try { f(); console.log("ok  " + n); } catch (e) { bad2++; console.error("GAGAL " + n + "\n  " + e.message); } };
  const a = { judul: "Lagu A", jenis: "single", tahun: 2019, catatan: null }, b = { judul: "Album B", jenis: "album", tahun: 2021, catatan: null };
  t2("delta diskografi: tambah, ubah (rinci per kolom), hapus", () => {
    const d = B.delta("discography", J([a, b]), J([{ ...a, jenis: "ep", tahun: 2020 }, { judul: "C", jenis: "single", tahun: null, catatan: null }]));
    assert.deepStrictEqual(d.add, ["C · Single"]); assert.deepStrictEqual(d.del, ["Album B · Album · 2021"]);
    assert.strictEqual(d.chg.length, 1); assert.deepStrictEqual(d.chg[0].rinci, ["jenis: Single → EP", "tahun: 2019 → 2020"]);
  });
  t2("diskografi yang menghapus rilisan ditahan; menambah saja aman", () => {
    const p1 = plan([E(1, "kale", "discography", J([a, b]), J([a]))]); assert.strictEqual(p1.hold[1], "menghapus item");
    const p2 = plan([E(2, "kale", "discography", J([a]), J([a, b]))]); assert.strictEqual(p2.safe.length, 1);
  });
  t2("data artis sudah berubah (stale): ditahan; nilai SAAT INI dipakai untuk hitung item hilang", () => {
    assert.strictEqual(plan([E(1, "kale", "genre", "Rock", "Pop", { stale: true })]).hold[1], "data artis sudah berubah sejak diajukan");
    const r = E(2, "kale", "discography", J([a]), J([a]), { lama_kini: J([a, b]), stale: true });
    assert.strictEqual(B.eff(r), J([a, b])); assert.strictEqual(plan([r]).hold[2], "menghapus item");
  });
  if (bad2) process.exitCode = 1;
}
