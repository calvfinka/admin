import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
await import("../js/draf-foto.js");
const F = globalThis.DrafFoto;
const f = (type, size, name = "a") => ({ type, size, name });

test("berkas: format dan ukuran", () => {
  assert.equal(F.cekBerkas(f("image/jpeg", 1000)), "");
  assert.equal(F.cekBerkas(f("image/webp", 5242880)), "");
  assert.ok(F.cekBerkas(f("image/gif", 1000)));
  assert.ok(F.cekBerkas(f("image/png", 5242881)));
  assert.ok(F.cekBerkas(f("image/png", 0)));
  assert.ok(F.cekBerkas(null));
});
test("path unggahan: folder akun + ekstensi sesuai tipe", () => {
  assert.equal(F.susunPath("u1", "i1", "image/png"), "u1/i1.png");
  assert.equal(F.susunPath("u1", "i1", "image/webp"), "u1/i1.webp");
  assert.equal(F.susunPath("u1", "i1", "image/jpeg"), "u1/i1.jpg");
});
test("validasi: sumber dan hak foto wajib, maks 5 berkas", () => {
  const ok = [f("image/jpeg", 10)];
  assert.equal(F.validasi(ok, true, "IG @x"), "");
  assert.ok(F.validasi([], true, "IG"));
  assert.ok(F.validasi(ok, true, "  "));
  assert.ok(F.validasi(ok, false, "IG"));
  assert.ok(F.validasi(Array(6).fill(ok[0]), true, "IG"));
  assert.match(F.validasi([f("image/gif", 10, "x.gif")], true, "IG"), /x\.gif/);
});
test("baris antrean: sumber dipangkas, keterangan kosong jadi null", () => {
  const b = F.baris("A", "u/p.jpg", " ", " IG ");
  assert.deepEqual(b, { artist_id: "A", storage_path_private: "u/p.jpg", caption: null, sumber: "IG" });
  assert.equal(F.baris("A", "p", "x".repeat(500), "s").caption.length, 200);
});
test("pesan galat ramah", () => {
  assert.match(F.pesanGalat(new Error("e_terlalu_banyak_antrean")), /Terlalu banyak/);
  assert.match(F.pesanGalat({ message: "new row violates row-level security policy" }), /belum boleh/);
  assert.match(F.pesanGalat(new Error("Failed to fetch")), /Koneksi/);
});
test("halaman memuat panel foto, skrip, dan sinyal dari draf-artis", () => {
  const h = readFileSync(new URL("../draf-artis.html", import.meta.url), "utf8");
  const j = readFileSync(new URL("../js/draf-artis.js", import.meta.url), "utf8");
  for (const id of ["foto", "ft-file", "ft-sumber", "ft-ket", "ft-milik", "ft-kirim", "ft-pv", "ft-st", "ft-judul"]) assert.ok(h.includes('id="' + id + '"'), id);
  assert.match(h, /js\/draf-foto\.js/);
  assert.match(j, /dispatchEvent\(new CustomEvent\("draf:artis"/);
});

/* ---- Penilai kualitas ---- */
const bagus = { w: 1600, h: 1200, bytes: 600000, tajam: 120, mean: 120, std: 55, warna: 900 };
const papan = (w, h, fn) => Array.from({ length: w * h }, (_, i) => fn(i % w, Math.floor(i / w)));

test("ketajaman: papan catur tinggi, rata/gradasi nol", () => {
  assert.ok(F.ketajaman(papan(32, 32, (x, y) => ((x + y) % 2 ? 255 : 0)), 32, 32) > 1000);
  assert.equal(F.ketajaman(papan(32, 32, () => 100), 32, 32), 0);
  assert.ok(F.ketajaman(papan(32, 32, (x) => x * 4), 32, 32) < 1);
  assert.equal(F.ketajaman([], 0, 0), 0);
});
test("cahaya: rata-rata dan simpangan", () => {
  const s = F.statCahaya([0, 255, 0, 255]);
  assert.equal(Math.round(s.mean), 128); assert.ok(s.std > 120);
  assert.deepEqual(F.statCahaya([]), { mean: 0, std: 0 });
});
test("sidik dan jarak: foto sama = 0, kebalikan = 64", () => {
  const a = F.sidik(Array.from({ length: 64 }, (_, i) => i)), b = F.sidik(Array.from({ length: 64 }, (_, i) => 63 - i));
  assert.equal(F.jarak(a, a), 0); assert.equal(F.jarak(a, b), 64);
});
test("foto bagus: layak skor tinggi", () => {
  const n = F.nilaiFoto(bagus);
  assert.equal(n.putus, "layak"); assert.ok(n.skor >= 90); assert.equal(n.kunci, false);
});
test("resolusi kecil: dikunci tolak", () => {
  const n = F.nilaiFoto({ ...bagus, w: 300, h: 300, bytes: 40000 });
  assert.equal(n.putus, "tolak"); assert.equal(n.kunci, true); assert.match(n.alasan.join(" "), /Resolusi/);
});
test("buram, gelap, poster, kompresi, bentuk: terdeteksi", () => {
  assert.match(F.nilaiFoto({ ...bagus, tajam: 8 }).alasan.join(" "), /buram/i);
  assert.match(F.nilaiFoto({ ...bagus, mean: 20 }).alasan.join(" "), /gelap/i);
  assert.match(F.nilaiFoto({ ...bagus, mean: 240 }).alasan.join(" "), /terang/i);
  assert.match(F.nilaiFoto({ ...bagus, warna: 12 }).alasan.join(" "), /poster|logo|layar/i);
  assert.match(F.nilaiFoto({ ...bagus, bytes: 20000 }).alasan.join(" "), /Terkompresi/);
  assert.match(F.nilaiFoto({ ...bagus, w: 3000, h: 900 }).alasan.join(" "), /panjang|lebar/i);
});
test("satu kekurangan sedang = perlu dicek, beberapa = tolak", () => {
  assert.equal(F.nilaiFoto({ ...bagus, tajam: 30, mean: 45 }).putus, "cek");
  assert.equal(F.nilaiFoto({ ...bagus, tajam: 8, mean: 20, std: 10 }).putus, "tolak");
  assert.ok(F.nilaiFoto({ ...bagus, tajam: 8, mean: 20, std: 10, warna: 5 }).skor >= 0);
});
test("kembar: skor lebih rendah ditolak, yang terbaik tetap", () => {
  const s = F.sidik(Array.from({ length: 64 }, (_, i) => i % 7));
  const d = [{ nama: "a.jpg", nilai: F.nilaiFoto(bagus), sidik: s }, { nama: "b.jpg", nilai: F.nilaiFoto({ ...bagus, tajam: 30 }), sidik: s.slice() }, { nama: "c.jpg", nilai: F.nilaiFoto(bagus), sidik: s.map((v) => 1 - v) }];
  F.tandaiKembar(d);
  assert.equal(d[0].nilai.putus, "layak"); assert.equal(d[1].nilai.putus, "tolak"); assert.match(d[1].nilai.alasan[0], /a\.jpg/); assert.equal(d[2].nilai.putus, "layak");
});
test("foto utama: skor tertinggi di antara yang layak", () => {
  const L = (skor) => ({ nilai: { skor, putus: "layak" } });
  assert.equal(F.sarankanUtama([L(80), L(95), L(90)]), 1);
  assert.equal(F.sarankanUtama([L(80), L(80)]), 0);
  assert.equal(F.sarankanUtama([{ nilai: { skor: 60, putus: "cek" } }, { nilai: null }]), -1);
  assert.equal(F.sarankanUtama([]), -1);
});
test("halaman: pilihan per foto, lencana, dan peringatan tanpa pengenalan wajah", () => {
  const h = readFileSync(new URL("../draf-artis.html", import.meta.url), "utf8");
  const j = readFileSync(new URL("../js/draf-foto.js", import.meta.url), "utf8");
  assert.match(h, /draf-foto\.js\?v=20261201b/); assert.match(h, /tidak mengenali wajah/i);
  assert.match(j, /createImageBitmap/); assert.match(j, /Disarankan utama/);
  assert.doesNotMatch(j, /fetch\(/);   /* penilaian lokal: foto tidak dikirim ke server mana pun selain antrean Supabase */
});
