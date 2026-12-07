import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
await import("../js/draf-artis.js");
const { alasanTahan, tampil } = globalThis.DrafArtis;

test("isian yang sudah ada atau antre ditahan", () => {
  assert.equal(alasanTahan("genre", { genre: null }, []), "");
  assert.equal(alasanTahan("members", { members: [] }, []), "");
  assert.ok(alasanTahan("members", { members: [{}] }, []));
  assert.ok(alasanTahan("genre", { genre: "Rock" }, []));
  assert.ok(alasanTahan("genre", {}, ["genre"]));
});
test("daftar ditampilkan terbaca", () => {
  assert.equal(tampil("members", '[{"nama":"A","peran":"vokal"},{"nama":"B"}]'), "A (vokal)\nB");
});
test("halaman noindex, tanpa kunci rahasia, hanya menulis ke antrean", () => {
  const h = readFileSync(new URL("../draf-artis.html", import.meta.url), "utf8");
  const j = readFileSync(new URL("../js/draf-artis.js", import.meta.url), "utf8");
  assert.match(h, /name="robots" content="noindex, nofollow/);
  assert.doesNotMatch(h + j, /service_role|sb_secret_/);
  assert.deepEqual([...j.matchAll(/from\("(\w+)"\)\s*\.(insert|update|delete|upsert)/g)].map((m) => m[1]), ["artist_edits"]);
});
test("nama biasa jadi slug", () => {
  const { keSlug } = globalThis.DrafArtis;
  for (const [a, b] of [["For Revenge", "for-revenge"], [" .Feast ", "feast"], ["reality-club", "reality-club"], ["Maliq & D'Essentials", "maliq-d-essentials"]]) assert.equal(keSlug(a), b);
});

test("menu: halaman DEA-AI di panel menaut ke halaman draf Dea, dan halaman itu menaut balik", () => {
  const idx = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const sec = idx.slice(idx.indexOf('<section id="v_ai"'), idx.indexOf('<section id="v_admins"'));
  assert.ok(sec.length > 100);
  assert.match(sec, /<a [^>]*href="draf-artis\.html"[^>]*>[^<]*Draf[^<]*<\/a>/);
  assert.match(sec, /Pemilik/);
  const h = readFileSync(new URL("../draf-artis.html", import.meta.url), "utf8");
  assert.match(h, /href="\.\/?(index\.html)?(#[^"]*)?"|href="index\.html/);
});

/* ---- Terbit otomatis: hanya isian baru, pasti, bersumber kuat, tanpa peringatan ---- */
import { test as tOto } from "node:test";
import assertOto from "node:assert/strict";
tOto("amanOtomatis: hanya isian baru bersumber kuat tanpa peringatan", async () => {
  await import("../js/draf-saring.js");
  const D = globalThis.DrafArtis, wiki = "https://id.wikipedia.org/wiki/Dewa_19", blog = "https://blograndom.example/x";
  assertOto.equal(D.amanOtomatis({ field: "genre", nilai_baru: "Rock", bukti_link: wiki, dukungan: 2, alasan: "Draf Dea." }, "Dewa 19"), true);
  assertOto.equal(D.amanOtomatis({ field: "genre", bukti_link: wiki, dukungan: 1, alasan: "" }, "Dewa 19"), false);
  assertOto.equal(D.amanOtomatis({ field: "genre", nilai_baru: "Rock", bukti_link: blog, alasan: "" }, "Dewa 19"), false);
  assertOto.equal(D.amanOtomatis({ field: "genre", bukti_link: wiki, perbaikan: true, alasan: "" }, "Dewa 19"), false);
  assertOto.equal(D.amanOtomatis({ field: "links", satu: true, belum: true, bukti_link: wiki, alasan: "" }, "Dewa 19"), false);
  assertOto.equal(D.amanOtomatis({ field: "members", bukti_link: wiki, alasan: "WAJIB cek pergantian personel." }, "Dewa 19"), false);
  assertOto.equal(D.setelahKirim(3, "", true, 1).pindah, false);
});

tOto("ringkasEmail: laporan sukses dan laporan masalah", () => {
  const D = globalThis.DrafArtis;
  const a = D.ringkasEmail("Dewa 19", ["Genre", "Tautan Instagram"], 0, "");
  assertOto.match(a.judul, /tayang otomatis: Dewa 19/); assertOto.match(a.isi, /Genre, Tautan Instagram/);
  const b = D.ringkasEmail("Dewa 19", [], 2, "Batas 20 usulan per jam tercapai.");
  assertOto.match(b.judul, /^Masalah draf artis/); assertOto.match(b.isi, /2 isian gagal/); assertOto.match(b.isi, /Batas 20/);
});

tOto("pilihBerikut: lewati yang baru dicoba, batasi jumlah", () => {
  const D = globalThis.DrafArtis, now = 1e12, rows = [{ slug: "a" }, { slug: "b" }, { slug: "c" }, { slug: "d" }];
  const hasil = D.pilihBerikut(rows, { a: now - 1000, b: now - 8 * 864e5 }, now, 2).map((r) => r.slug);
  assertOto.deepEqual(hasil, ["b", "c"]);
});
tOto("ringkasBatch: ringkasan sukses dan masalah", () => {
  const D = globalThis.DrafArtis;
  const a = D.ringkasBatch({ diproses: 3, tayang: 7, menunggu: 0, masalah: [], detail: ["Dewa 19: Genre, Kota asal"] });
  assertOto.match(a.judul, /selesai: 3 artis/); assertOto.match(a.isi, /7 isian tayang/); assertOto.match(a.isi, /Dewa 19/);
  const b = D.ringkasBatch({ diproses: 1, tayang: 0, menunggu: 2, masalah: ["x: Batas 20 usulan per jam tercapai."], detail: [] });
  assertOto.match(b.judul, /^Masalah isi artis massal/); assertOto.match(b.isi, /2 menunggu/);
});

tOto("amanOtomatis: tautan hanya bila logika LinkCek bilang cocok", () => {
  const D = globalThis.DrafArtis, d = { field: "links", satu: true, belum: true, baru: { platform: "applemusic", url: "u" }, bukti_link: "u", alasan: "Buka tautannya, pastikan akun resmi." };
  assertOto.equal(D.amanOtomatis(d, "Sal Priadi", { status: "cocok" }), true);
  assertOto.equal(D.amanOtomatis(d, "Sal Priadi", { status: "ragu" }), false);
  assertOto.equal(D.amanOtomatis(d, "Sal Priadi", { status: "salah" }), false);
  assertOto.equal(D.amanOtomatis(d, "Sal Priadi"), false);
});
tOto("sudahTerbit: cek hasil baca ulang database", () => {
  const D = globalThis.DrafArtis, snap = { artist: { genre: "Pop", bio_singkat: "" }, links: [{ url: "https://instagram.com/salpriadi/" }], songs: [] };
  assertOto.equal(D.sudahTerbit({ satu: true, baru: { url: "https://instagram.com/SalPriadi" } }, snap), true);
  assertOto.equal(D.sudahTerbit({ satu: true, baru: { url: "https://instagram.com/lain" } }, snap), false);
  assertOto.equal(D.sudahTerbit({ field: "genre" }, snap), true);
  assertOto.equal(D.sudahTerbit({ field: "bio_singkat" }, snap), false);
  assertOto.equal(D.sudahTerbit({ field: "songs" }, snap), false);
  assertOto.match(D.ringkasEmail("X", ["Genre"], 0, "", 1).isi, /1 isian tidak terbaca/);
});

tOto("pisahTautan: hanya cocok yang boleh terbit", () => {
  const x = (url) => ({ d: { baru: { url } } });
  const r = globalThis.DrafArtis.pisahTautan([x("a"), x("b"), x("c")], { a: { status: "cocok" }, b: { status: "ragu" } });
  assertOto.deepEqual([r.pasti.length, r.ragu.length], [1, 2]);
});
