/* Uji log kerja Dea: node tests/dea-log.test.mjs */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
globalThis.window = globalThis; let calls = [];
globalThis.sb = { rpc: (n, a) => { calls.push([n, a]); return Promise.resolve(globalThis.__ret || { data: null, error: null }); } };
await import("../js/dea-log.js");
const L = globalThis.DEA_LOG;

test("tulis memanggil RPC dengan isian yang dipotong dan rahasia dibuang", async () => {
  calls = []; globalThis.__ret = null;
  const ok = await L.tulis({ aksi: "event_auto", status: "gagal", ringkas: "x".repeat(900), ms: 1234.6, detail: { token: "abc", authorization: "Bearer zzz", galat: "Bearer abc.def-ghi gagal", panjang: "y".repeat(500) } });
  assert.equal(ok, true); assert.equal(calls[0][0], "dea_log_tulis");
  const a = calls[0][1]; assert.equal(a.p_status, "gagal"); assert.ok(a.p_ringkas.length <= 601); assert.equal(a.p_ms, 1235);
  assert.ok(!("token" in a.p_detail) && !("authorization" in a.p_detail));
  assert.ok(!/abc\.def/.test(a.p_detail.galat)); assert.ok(a.p_detail.panjang.length <= 301);
});
test("status tak dikenal jadi ok; tidak pernah melempar galat", async () => {
  calls = []; await L.tulis({ aksi: "a", status: "aneh", ringkas: "r" }); assert.equal(calls[0][1].p_status, "ok");
  const sb0 = globalThis.sb; globalThis.sb = { rpc: () => { throw new Error("putus"); } };
  assert.equal(await L.tulis({ aksi: "a", ringkas: "r" }), false); globalThis.sb = sb0;
});
test("RPC ditolak -> catatan disimpan lokal dan tetap tampil di tab", async () => {
  globalThis.__ret = { data: null, error: { message: 'function dea_log_tulis does not exist' } };
  assert.equal(await L.tulis({ aksi: "artis_kirim", status: "gagal", ringkas: "contoh galat lokal" }), false);
  let r = 0; const render = () => r++; globalThis.__ret = { data: { rows: [], total: 0 }, error: null };
  L.muat(render); await new Promise(s => setTimeout(s, 10));
  const h = L.html(); assert.match(h, /contoh galat lokal/); assert.match(h, /hanya di browser ini/);
  assert.match(L.laporan(), /contoh galat lokal/);
});
test("tab Log terpasang di panel dan skrip diberi versi", () => {
  const idx = readFileSync(new URL("../index.html", import.meta.url), "utf8"), ai = readFileSync(new URL("../js/admin-ai.js", import.meta.url), "utf8");
  assert.match(idx, /data-t="log"[^>]*>Log Dea/); assert.match(idx, /js\/dea-log\.js\?v=2/);
  assert.match(ai, /DEA_LOG\.klik/); assert.match(readFileSync(new URL("../draf-artis.html", import.meta.url), "utf8"), /dea-log\.js/);
});
test("SQL: tabel tertutup, RPC khusus Pemilik", () => {
  const q = readFileSync(new URL("../supabase/dea_log.sql", import.meta.url), "utf8");
  assert.match(q, /enable row level security/); assert.match(q, /revoke all on public\.dea_log from public, anon, authenticated/);
  assert.equal((q.match(/dea_log_owner\(\)\s*then raise|not public\.dea_log_owner\(\)/g) || []).length >= 3, true);
});
