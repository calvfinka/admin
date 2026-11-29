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

test("menu: tab Artis di panel menaut ke halaman draf Dea, dan halaman itu menaut balik", () => {
  const idx = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const sec = idx.slice(idx.indexOf('<section id="v_artis"'), idx.indexOf('<section id="v_sponsor"'));
  assert.ok(sec.length > 100);
  assert.match(sec, /<a [^>]*href="draf-artis\.html"[^>]*>[^<]*Draf[^<]*<\/a>/);
  assert.match(sec, /Pemilik/);
  const h = readFileSync(new URL("../draf-artis.html", import.meta.url), "utf8");
  assert.match(h, /href="\.\/?(index\.html)?(#[^"]*)?"|href="index\.html/);
});
