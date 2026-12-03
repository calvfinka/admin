import test from "node:test";
import assert from "node:assert/strict";
await import("../js/draf-artis.js");
const { tahapAntrean } = globalThis.DrafArtis;
const q = { artist_id: "a", status: "queued", created_at: "2026-12-01T13:00:00Z" };
const ikon = (x) => x.map((t) => t.ikon).join("");

test("centang mengikuti keadaan nyata", () => {
  assert.equal(ikon(tahapAntrean(q, [])), "✓○○");
  assert.equal(ikon(tahapAntrean({ ...q, status: "failed", started_at: q.created_at, pesan: "x" }, [])), "✓✓✕");
  const done = { ...q, status: "done", started_at: "2026-12-01T13:10:00Z", finished_at: "2026-12-01T13:11:00Z" };
  const t = tahapAntrean(done, [{ artist_id: "a", status: "approved", created_at: "2026-12-01T13:10:30Z" }, { artist_id: "a", status: "pending", created_at: "2026-12-01T13:10:31Z" }, { artist_id: "b", status: "approved", created_at: "2026-12-01T13:10:30Z" }]);
  assert.equal(ikon(t), "✓✓✓✓");
  assert.match(t[3].teks, /1 tayang, 1 menunggu/);
  assert.equal(ikon(tahapAntrean(done, [])), "✓✓✓○");
  assert.equal(ikon(tahapAntrean(done, null)), "✓✓✓○");
});

test("tahap live, rincian terbaca, jeda kuota, hitung pencarian", () => {
  const { rincianBaris, antreanDijeda, totalCari } = globalThis.DrafArtis;
  assert.match(tahapAntrean({ ...q, status: "running", started_at: q.created_at, tahap: "Mencari di internet" }, [])[2].teks, /Mencari di internet/);
  const r = { cari: [{ label: "Umum #1", ok: true, n: 8, ms: 900, provider: "tavily" }, { label: "instagram.com", ok: false, n: 0, galat: { reason: "http", status: 429 } }],
    wiki: 2, mb: { sumber: 1, tautan: 3 }, sumber: { dipakai: 9, daftar: [{ host: "id.wikipedia.org" }] }, model: { ok: true, percobaan: 2, ms: 3000 },
    tautan: [{ platform: "instagram", url: "u", status: "ragu", alasan: "nama mirip" }], isian: [{ field: "label", hasil: "tayang", alasan: "Lolos" }, { field: "genre", hasil: "menunggu", alasan: "Satu sumber" }],
    galat: { kode: "kuota", pesan: "pencarian gagal", saran: "Tambah kuota" } };
  const teks = rincianBaris(r).map((x) => x.teks).join("\n");
  for (const re of [/1 dari 2 berhasil/, /kuota habis \(429\)/, /Wikipedia 2/, /dicoba 2x/, /Cek tautan instagram: belum pasti/, /Tayang · Label/, /Menunggu persetujuan · Genre: Satu sumber/, /Saran: Tambah kuota/]) assert.match(teks, re);
  assert.deepEqual(rincianBaris(null), []);
  const gagal = { status: "failed", finished_at: "2026-12-03T10:00:00Z", rincian: r };
  assert.equal(antreanDijeda([gagal], Date.parse("2026-12-03T11:00:00Z")).kode, "kuota");
  assert.equal(antreanDijeda([gagal], Date.parse("2026-12-03T14:00:00Z")), null);
  assert.equal(antreanDijeda([{ ...gagal, rincian: { galat: { kode: "model" } } }], Date.parse("2026-12-03T11:00:00Z")), null);
  assert.equal(totalCari([{ pencarian: 6 }, { pencarian: 0 }, {}]), 6);
});
