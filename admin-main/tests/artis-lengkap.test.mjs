import test from "node:test";
import assert from "node:assert/strict";
import "../js/artis-lengkap.js";
test("hitung bagian kosong, yang paling kosong di atas, yang lengkap dibuang", () => {
  const a = [{ id: 1, slug: "a", nama_panggung: "A", bio_singkat: "x", genre: "pop", kota_asal: "Solo" }, { id: 2, slug: "b", nama_panggung: "B" }, { id: 3, slug: "c", nama_panggung: "C", bio_singkat: "x", genre: "pop", kota_asal: "Solo" }];
  const penuh = [{ artist_id: 1 }];
  const r = globalThis.ArtisLengkap.hitung(a, [penuh, penuh, penuh, penuh]);
  assert.deepEqual(r.map((x) => [x.slug, x.kosong.length]), [["b", 7], ["c", 4]]);
});
