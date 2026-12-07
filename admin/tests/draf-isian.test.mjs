import test from "node:test";
import assert from "node:assert/strict";
await import("../js/draf-saring.js");
await import("../js/draf-artis.js");
const { saring } = globalThis.DrafSaring, { kartuKandidat, pecahTautan, susunTautan, urut, tampil } = globalThis.DrafArtis;
const WIKI = "https://id.wikipedia.org/wiki/Hindia";
const D = (field, v, extra) => Object.assign({ field, nilai_baru: typeof v === "string" ? v : JSON.stringify(v), bukti_link: WIKI, alasan: "Draf Dea." }, extra || {});
const A = (o) => Object.assign({ nama_panggung: "Hindia", pending: [], members: [], songs: [], links: [], alias: [] }, o || {});

test("isian baru (nama asli, aktif sampai) lolos bila profil kosong; disembunyikan bila sudah terisi", () => {
  assert.equal(saring([D("nama_asli", "Baskara Putra"), D("tahun_aktif_selesai", "2019")], A(), [], "Hindia").tampil.length, 2);
  const s = saring([D("nama_asli", "Baskara Putra")], A({ nama_asli: "Baskara" }), [], "Hindia");
  assert.equal(s.tampil.length, 0); assert.match(s.sembunyi[0].alasan, /terisi/i);
});
test("nama panggung: hanya perbedaan penulisan jadi Perbaikan; selain itu disembunyikan", () => {
  const ok = saring([D("nama_panggung", "HINDIA")], A(), [], "Hindia");
  assert.equal(ok.tampil.length, 1); assert.equal(ok.tampil[0].perbaikan, true); assert.equal(ok.tampil[0].lama, "Hindia");
  assert.equal(saring([D("nama_panggung", "Hindia")], A(), [], "Hindia").tampil.length, 0);
  assert.equal(saring([D("nama_panggung", "Nama Lain Sekali")], A(), [], "Hindia").tampil.length, 0);
});
test("nama lain: digabung dengan yang lama, duplikat dan nama artis sendiri dibuang", () => {
  const cur = A({ alias: [{ nama_lain: "Baskara", keterangan: null }] });
  const s = saring([D("alias", [{ nama_lain: "baskara" }, { nama_lain: "Hindia" }, { nama_lain: "Doggo", keterangan: "nama lama" }])], cur, [], "Hindia");
  assert.equal(s.tampil.length, 1);
  assert.deepEqual(JSON.parse(s.tampil[0].nilai_baru), [{ nama_lain: "Baskara", keterangan: null }, { nama_lain: "Doggo", keterangan: "nama lama" }]);
  assert.equal(saring([D("alias", [{ nama_lain: "Baskara" }])], cur, [], "Hindia").tampil.length, 0);
});
test("tampil(): nama lain dengan keterangan terbaca", () => assert.equal(tampil("alias", JSON.stringify([{ nama_lain: "Doggo", keterangan: "nama lama" }])), "Doggo (nama lama)"));

const IG = { platform: "instagram", url: "https://www.instagram.com/hindia/", is_primary: false }, SP = { platform: "spotify", url: "https://open.spotify.com/artist/abc", is_primary: false }, YT = { platform: "youtube", url: "https://www.youtube.com/@hindia", is_primary: false };
test("tautan dipecah jadi satu kartu per platform baru; platform yang sudah ada tidak ditawarkan", () => {
  const k = pecahTautan([D("links", [IG, SP, YT])], [{ platform: "spotify", url: "https://open.spotify.com/artist/lama", is_primary: true }]);
  assert.deepEqual(k.map((x) => x.baru.platform), ["instagram", "youtube"]);
  assert.ok(k.every((x) => x.satu && x.bukti_link === x.baru.url));
});
test("tautan: hanya https/http; item bukan tautan dibiarkan", () => {
  assert.equal(pecahTautan([D("links", [{ platform: "instagram", url: "javascript:alert(1)" }])], []).length, 0);
  assert.equal(pecahTautan([D("genre", "Rock")], []).length, 1);
});
test("susunTautan: tautan lama tetap utuh + yang dicentang ditambahkan jadi satu usulan", () => {
  const cur = [{ platform: "spotify", url: "https://open.spotify.com/artist/lama", is_primary: true }];
  const u = susunTautan(cur, [{ baru: IG }, { baru: YT }]);
  assert.deepEqual(JSON.parse(u.nilai_baru).map((x) => x.platform), ["spotify", "instagram", "youtube"]);
  assert.equal(JSON.parse(u.nilai_baru)[0].is_primary, true);
  assert.equal(u.bukti_link, IG.url); assert.match(u.alasan, /Instagram, YouTube/);
});
test("urutan kartu mengikuti urutan pilihan di formulir artis", () => {
  const o = urut([D("songs", []), D("alias", []), D("genre", "x"), D("bio_singkat", "y"), D("nama_asli", "z"), D("links", [])]).map((d) => d.field);
  assert.deepEqual(o, ["bio_singkat", "genre", "nama_asli", "links", "alias", "songs"]);
});
test("kandidat belum pasti: tidak mengulang platform yang sudah ada/sudah pasti, bukan tautan aman dibuang", () => {
  const pasti = pecahTautan([D("links", [IG])], []);
  const k = kartuKandidat([{ platform: "instagram", url: "https://www.instagram.com/lain/" }, { platform: "tiktok", url: "https://www.tiktok.com/@lain" }, { platform: "x", url: "javascript:1" }, { platform: "spotify", url: "https://open.spotify.com/artist/zz" }], [{ platform: "spotify", url: "u" }], pasti);
  assert.deepEqual(k.map((x) => x.baru.platform), ["tiktok"]);
  assert.ok(k[0].satu && k[0].belum && /Belum pasti/.test(k[0].alasan));
});
