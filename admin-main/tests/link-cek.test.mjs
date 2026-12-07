import test from "node:test";
import assert from "node:assert/strict";
await import("../js/link-cek.js");
const L = globalThis.LinkCek, N = "Sal Priadi";
const resp = (status, body) => async () => ({ status, ok: status < 300, json: async () => body });

test("Instagram: nama akun cocok / tidak mirip / bukan profil", () => {
  assert.equal(L.cek("instagram", "https://www.instagram.com/salpriadi", N).status, "cocok");
  assert.equal(L.cek("instagram", "https://instagram.com/akunlain99", N).status, "ragu");
  assert.equal(L.cek("instagram", "https://instagram.com/p/ABC123", N).status, "salah");
  assert.equal(L.cek("instagram", "https://example.com/salpriadi", N).status, "salah");
});
test("Apple Music: slug nama artis harus cocok (kasus reality-club)", () => {
  assert.equal(L.cek("applemusic", "https://music.apple.com/es/artist/reality-club/1468177977", N).status, "salah");
  assert.equal(L.cek("applemusic", "https://music.apple.com/id/artist/sal-priadi/1234567", N).status, "cocok");
  assert.equal(L.cek("applemusic", "https://music.apple.com/id/artist/1234567", N).status, "ragu");
});
test("nama sangat pendek hanya cocok bila persis", () => {
  assert.equal(L.cek("instagram", "https://instagram.com/ran", "Ran").status, "cocok");
  assert.equal(L.cek("instagram", "https://instagram.com/ranmusic", "Ran").status, "ragu");
});
test("YouTube: @handle dicocokkan, channel ID tidak bisa", () => {
  assert.equal(L.cek("youtube", "https://youtube.com/@salpriadi", N).status, "cocok");
  assert.equal(L.cek("youtube", "https://youtube.com/channel/UCabc", N).status, "ragu");
});
test("Spotify lewat oEmbed: cocok, salah, tidak ditemukan, gagal jaringan", async () => {
  const u = "https://open.spotify.com/artist/2Ooa3TrmIskyBftzenv6xQ";
  assert.equal(L.cek("spotify", u, N).status, "ragu");
  assert.equal((await L.cekAsync("spotify", u, N, resp(200, { title: "Sal Priadi" }))).status, "cocok");
  assert.equal((await L.cekAsync("spotify", u, N, resp(200, { title: "Reality Club" }))).status, "salah");
  assert.equal((await L.cekAsync("spotify", u, N, resp(404, {}))).status, "salah");
  assert.equal((await L.cekAsync("spotify", u, N, async () => { throw new Error("cors"); })).status, "ragu");
  assert.equal((await L.cekAsync("spotify", "https://open.spotify.com/track/xyz", N, resp(200, {}))).status, "salah");
});

{
  const { default: t } = await import("node:test"); const { default: as } = await import("node:assert/strict");
  await import("../js/link-cek.js");
  t("gabung: server hanya menaikkan untuk Spotify/Apple, salah selalu menang", () => {
    const g = globalThis.LinkCek.gabung, s = (status, dibaca = true) => ({ status, dibaca, alasan: "s" });
    const ragu = { status: "ragu" }, cocok = { status: "cocok" }, salah = { status: "salah" };
    as.equal(g("spotify", ragu, s("cocok")).status, "cocok");
    as.equal(g("instagram", ragu, s("cocok")).status, "ragu");
    as.equal(g("instagram", cocok, s("ragu")).status, "ragu");
    as.equal(g("instagram", cocok, s("ragu", false)).status, "cocok");
    as.equal(g("instagram", cocok, s("salah")).status, "salah");
    as.equal(g("applemusic", salah, s("cocok")).status, "salah");
    as.equal(g("x", cocok, undefined).status, "cocok");
  });
}
