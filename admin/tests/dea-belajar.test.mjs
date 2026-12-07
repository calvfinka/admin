/* Uji modul Dea belajar: node tests/dea-belajar.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
globalThis.window = globalThis; globalThis.toast = () => {};
let calls = [], ret = {};
globalThis.sb = { rpc: (n, a) => { calls.push([n, a]); return Promise.resolve(ret[n] || { data: null, error: null }); } };
await import("../js/dea-belajar.js");
const B = globalThis.DEA_BELAJAR;
const DATA = { total: 9, hari: 180, blokir: ["spam.com"], andalan: ["kompas.com"], ragu: ["lineup"], domain: [{ domain: "spam.com", diterima: 0, dibuang: 4, status: "blokir" }, { domain: "lain.com", diterima: 1, dibuang: 1, status: "biasa" }], kolom: [], diabaikan: ["maaf.com"] };

test("kirim: hanya blokir + andalan, dipotong 60; ragu() setelah dimuat", async () => {
  ret.dea_belajar = { data: Object.assign({}, DATA, { blokir: Array.from({ length: 80 }, (_, i) => "d" + i + ".com") }), error: null };
  const k = await B.kirim();
  assert.equal(k.blokir.length, 60); assert.deepEqual(k.andalan, ["kompas.com"]); assert.ok(!("ragu" in k));
  assert.equal(B.ragu("lineup"), true); assert.equal(B.ragu("organizer"), false);
});
test("cache 10 menit; galat RPC -> undefined, tidak melempar", async () => {
  calls = []; await B.kirim(); assert.equal(calls.length, 0); // dari cache
  B._S.data = null; B._S.at = 0; ret.dea_belajar = { data: null, error: { message: "boom" } };
  assert.equal(await B.kirim(), undefined);
  globalThis.sb = { rpc: () => { throw new Error("putus"); } };
  assert.equal(await B.kirim(), undefined);
  globalThis.sb = { rpc: (n, a) => { calls.push([n, a]); return Promise.resolve(ret[n] || { data: null, error: null }); } };
});
test("catat: domain diambil dari tautan, baris tak valid dibuang, galat tidak melempar", async () => {
  calls = [];
  const n = await B.catat([{ kolom: "organizer", sumber: "https://www.loket.com/x?y=1", diterima: true, ref: 7 }, { kolom: "genre", sumber: "bukan tautan", diterima: false }, { kolom: "", sumber: "https://a.com", diterima: true }]);
  assert.equal(n, 1); assert.equal(calls[0][0], "dea_keputusan_catat");
  assert.deepEqual(calls[0][1].p_rows, [{ aksi: "event_lengkapi", kolom: "organizer", domain: "loket.com", diterima: true, ref: "7" }]);
  assert.equal(await B.catat([]), 0);
  ret.dea_keputusan_catat = { data: null, error: { message: "tak ada" } };
  assert.equal(await B.catat([{ kolom: "a", sumber: "https://a.com", diterima: true }]), 0);
  globalThis.sb = { rpc: () => { throw new Error("putus"); } };
  assert.equal(await B.catat([{ kolom: "a", sumber: "https://a.com", diterima: true }]), 0);
  globalThis.sb = { rpc: (n, a) => { calls.push([n, a]); return Promise.resolve(ret[n] || { data: null, error: null }); } };
});
test("html: daftar dilewati/andalan/ragu/dilepas dengan tombol; pesan bila SQL belum dijalankan", async () => {
  B._S.data = DATA; B._S.fail = ""; const h = B.html();
  assert.match(h, /spam\.com/); assert.match(h, /data-lg="lepas" data-v2="spam\.com"/); assert.match(h, /kompas\.com/);
  assert.match(h, /Line-up/); assert.match(h, /data-lg="pasang" data-v2="maaf\.com"/); assert.match(h, /lain\.com/);
  B._S.data = null; B._S.fail = 'function public.dea_belajar does not exist'; assert.match(B.html(), /dea_belajar\.sql/);
  B._S.data = Object.assign({}, DATA, { total: 0 }); B._S.fail = ""; assert.match(B.html(), /Belum ada keputusan/);
  B._S.data = Object.assign({}, DATA, { blokir: ['<img onerror=x>'] }); assert.ok(!/<img onerror/.test(B.html()));
});
test("klik lepas/pasang memanggil RPC dengan arah yang benar", async () => {
  calls = []; ret.dea_belajar_lepas = { data: null, error: null }; ret.dea_belajar = { data: DATA, error: null };
  const tombol = (k, d) => ({ getAttribute: (a) => (a === "data-lg" ? k : d) });
  assert.equal(B.klik(tombol("lepas", "spam.com"), () => {}), true);
  assert.equal(B.klik(tombol("pasang", "maaf.com"), () => {}), true);
  assert.equal(B.klik(tombol("f", ""), () => {}), false);
  await new Promise((s) => setTimeout(s, 30));
  const l = calls.filter((c) => c[0] === "dea_belajar_lepas");
  assert.deepEqual(l.map((c) => [c[1].p_domain, c[1].p_lepas]), [["spam.com", true], ["maaf.com", false]]);
});
test("terpasang: skrip dimuat di panel dan draf-artis, tab Log memuatnya, SQL punya RPC Pemilik", () => {
  const rd = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
  assert.match(rd("index.html"), /js\/dea-belajar\.js\?v=1/); assert.match(rd("draf-artis.html"), /dea-belajar\.js/);
  assert.match(rd("js/dea-log.js"), /DEA_BELAJAR\.html\(\)/); assert.match(rd("js/admin-event-auto.js"), /belajar:bel/);
  assert.match(rd("js/admin-event-lengkapi.js"), /DEA_BELAJAR\.catat/); assert.match(rd("js/draf-artis.js"), /belajar: bel/);
  const q = rd("supabase/dea_belajar.sql");
  assert.match(q, /enable row level security/); assert.equal((q.match(/not public\.dea_belajar_owner\(\)/g) || []).length >= 4, true);
  assert.match(q, /revoke all on function public\.dea_domain_induk/);
});
