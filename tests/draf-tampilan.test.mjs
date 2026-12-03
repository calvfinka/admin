import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
await import("../js/draf-artis.js");
const { pecahAlasan, ringkasLink, labelKirim, aman } = globalThis.DrafArtis;

const KAPAN = "https://musik.kapanlagi.com/berita/fakta-fakta-perjalanan-karir-for-revenge-band-dengan-narasi-patah-hati-paling-berpengaruh-di-indonesia-4eeaba.html";
const INI = "https://inimusik.com/profil-lengkap-band-for-revenge-dari-awal-pembentukan-hingga-karya-terkini";

test("alasan Anggota For Revenge dipisah: peringatan, sumber lain, basa-basi dibuang", () => {
  const t = "Draf Dea dari pencarian internet. Peran yang sama disebut untuk Arief Ismail (gitar) dan Hagie Juliandri (gitar): bisa pergantian personel, cek siapa yang aktif. Periksa peran tiap anggota. Sumber lain: " + KAPAN + " " + INI;
  const o = pecahAlasan(t);
  assert.equal(o.peringatan.length, 2);
  assert.match(o.peringatan[0], /Peran yang sama.*Hagie Juliandri \(gitar\)/);
  assert.equal(o.peringatan[1], "Periksa peran tiap anggota.");
  assert.deepEqual(o.sumber, [KAPAN, INI]);
  assert.deepEqual(o.catatan, []);
  assert.equal(o.baru, false);
});
test("biografi: peringatan WAJIB dibandingkan; sumber kosong", () => {
  const o = pecahAlasan("Draf Dea dari pencarian internet. Biografi diringkas AI: WAJIB dibandingkan dengan sumber.");
  assert.equal(o.peringatan.length, 1);
  assert.match(o.peringatan[0], /WAJIB/);
  assert.deepEqual(o.sumber, []);
});
test("isian biasa tanpa catatan: tidak ada peringatan sama sekali", () => {
  const o = pecahAlasan("Draf Dea dari pencarian internet.");
  assert.deepEqual([o.peringatan, o.catatan, o.sumber, o.baru], [[], [], [], false]);
});
test("tautan: peringatan 'buka satu per satu'; judul 'Draf Dea: tautan dari hasil pencarian' dibuang", () => {
  const o = pecahAlasan("Draf Dea: tautan dari hasil pencarian. Buka satu per satu, pastikan akun resmi.");
  assert.equal(o.peringatan.length, 1);
  assert.deepEqual(o.catatan, []);
});
test("mode Perbaikan: penanda sumber baru, catatan anggota baru, peringatan pergantian", () => {
  const o = pecahAlasan("Sumber baru, lebih kuat dari yang pernah ditolak. Perbaikan: gabungan dengan data profil, isi lama tetap. Anggota baru: Abie Nugraha. Peran yang sama dengan Izha (bass): cek apakah pergantian personel. Draf Dea dari pencarian internet.");
  assert.equal(o.baru, true);
  assert.deepEqual(o.catatan, ["Anggota baru: Abie Nugraha."]);
  assert.equal(o.peringatan.length, 1);
});
test("tautan ganda tidak diulang; titik di ujung tautan dibuang; teks kosong aman", () => {
  assert.deepEqual(pecahAlasan("Sumber lain: https://a.id/x. https://a.id/x").sumber, ["https://a.id/x"]);
  assert.deepEqual(pecahAlasan(undefined), { baru: false, peringatan: [], catatan: [], sumber: [] });
});
test("ringkasLink: satu baris, tanpa www, dipotong dengan …", () => {
  const r = ringkasLink(KAPAN);
  assert.equal(r.host, "musik.kapanlagi.com");
  assert.ok(r.teks.length <= "musik.kapanlagi.com".length + 34);
  assert.ok(r.teks.endsWith("…"));
  assert.equal(ringkasLink("https://www.sonymusic.id/artist/for-revenge").teks, "sonymusic.id/artist/for-revenge");
  assert.equal(ringkasLink("https://www.sonymusic.id/").teks, "sonymusic.id");
  assert.equal(ringkasLink("bukan url").teks, "bukan url");
  assert.equal(ringkasLink("").teks, "");
});
test("hanya http(s) yang dijadikan tautan (javascript: ditolak)", () => {
  assert.ok(aman("https://a.id") && aman("http://a.id"));
  assert.ok(!aman("javascript:alert(1)") && !aman("data:text/html,x") && !aman("") && !aman(null));
});
test("label tombol kirim mengikuti jumlah centang", () => {
  assert.equal(labelKirim(0, 0), "Tidak ada isian yang bisa dikirim");
  assert.equal(labelKirim(0, 3), "Centang isian dulu");
  assert.equal(labelKirim(2, 3), "Kirim 2 isian ke antrean");
});
test("halaman: bar kirim ada, tombol mulai nonaktif, hasil kirim tampil di bar (bukan di atas halaman)", () => {
  const h = readFileSync(new URL("../draf-artis.html", import.meta.url), "utf8");
  const j = readFileSync(new URL("../js/draf-artis.js", import.meta.url), "utf8");
  assert.match(h, /id="bar"[^>]*hidden/);
  assert.match(h, /id="send" disabled/);
  assert.match(h, /#bar\{position:sticky;bottom:0/);
  assert.match(h, /min-width:900px/);
  assert.match(j, /setelahKirim\(ok, gagal/);
  assert.doesNotMatch(j, /say\(ok \+/);
});

test("selisihY: gerak kecil diabaikan, gerak besar dibulatkan", () => {
  const { selisihY } = globalThis.DrafArtis;
  assert.equal(selisihY(300, 300), 0);
  assert.equal(selisihY(301, 300), 0);
  assert.equal(selisihY(310.4, 16), 294);
  assert.equal(selisihY(16, 310), -294);
});
test("halaman: mulai di mode awal (form tengah), hormati kurangi-animasi", () => {
  const h = readFileSync(new URL("../draf-artis.html", import.meta.url), "utf8");
  assert.match(h, /<body class="awal">/);
  assert.match(h, /body\.awal #stage\{min-height:calc\(100dvh/);
  assert.match(h, /prefers-reduced-motion:reduce/);
});

test("anti basi: skrip draf diberi versi (cache HP), teks tidak diperbesar otomatis browser", () => {
  const h = readFileSync(new URL("../draf-artis.html", import.meta.url), "utf8");
  assert.match(h, /src="js\/draf-saring\.js\?v=[0-9a-z]+"/);
  assert.match(h, /src="js\/draf-artis\.js\?v=[0-9a-z]+"/);
  assert.match(h, /text-size-adjust:100%/);
});

test("setelah kirim: semua berhasil -> pindah ke beranda admin; gagal/nol -> tetap", () => {
  const { setelahKirim } = globalThis.DrafArtis;
  assert.equal(setelahKirim(3, "").pindah, true);
  assert.match(setelahKirim(3, "").pesan, /^3 usulan masuk antrean\. Mengalihkan/);
  assert.equal(setelahKirim(2, "Batas 20 usulan per jam tercapai.").pindah, false);
  assert.match(setelahKirim(2, "Batas 20 usulan per jam tercapai.").pesan, /Berhenti: Batas 20/);
  assert.equal(setelahKirim(0, "x").pindah, false);
  assert.equal(setelahKirim(0, "").pindah, false);
  assert.equal(setelahKirim(0, "").pesan, "Belum ada yang terkirim.");
});
test("pindah ke beranda admin lewat ./ dan ada tombol batal; skrip diberi versi baru", () => {
  const j = readFileSync(new URL("../js/draf-artis.js", import.meta.url), "utf8");
  const h = readFileSync(new URL("../draf-artis.html", import.meta.url), "utf8");
  assert.match(j, /location\.assign\("\.\/"\)/);
  assert.match(j, /clearTimeout\(id\)/);
  assert.match(h, /draf-artis\.js\?v=20261203d/);
});

test("panel antrean punya banner jeda, pemakaian pencarian, rincian dan Coba lagi", async () => {
  const { readFileSync } = await import("node:fs");
  const h = readFileSync(new URL("../draf-artis.html", import.meta.url), "utf8"), j = readFileSync(new URL("../js/draf-artis.js", import.meta.url), "utf8");
  assert.match(h, /id="jeda"/); assert.match(h, /id="pakai"/);
  assert.match(j, /artist_draft_retry/); assert.match(j, /rincian,/); assert.match(j, /pencarian/);
});

test("kolom nama artis punya saran otomatis (datalist) dari tabel artists", async () => {
  const { readFileSync } = await import("node:fs");
  const h = readFileSync(new URL("../draf-artis.html", import.meta.url), "utf8"), j = readFileSync(new URL("../js/draf-artis.js", import.meta.url), "utf8");
  assert.match(h, /id="slug"[^>]*list="saran"/); assert.match(h, /<datalist id="saran">/);
  assert.match(j, /ilike/); assert.match(j, /petaSaran\[slugTeks\]/);
});
