// node tests/balas.test.js : uji token balasan-cepat (push -> balas-chat) dan perilaku service worker
const assert = require("assert"), fs = require("fs"), vm = require("vm"), path = require("path");
(async () => {
  const { buatToken, cekToken, bersihBalasan } = await import("../supabase/functions/push-kejadian/balas-token.js");
  let n = 0; const t = async (m, f) => { await f(); n++; console.log("ok  " + m); };
  const U = "123e4567-e89b-12d3-a456-426614174000", K = "kunci-rahasia-uji";
  await t("dua salinan balas-token.js identik", () => assert.equal(
    fs.readFileSync(path.join(__dirname, "../supabase/functions/push-kejadian/balas-token.js"), "utf8"),
    fs.readFileSync(path.join(__dirname, "../supabase/functions/balas-chat/balas-token.js"), "utf8")));
  await t("token sah -> id admin", async () => assert.equal(await cekToken(K, await buatToken(K, U)), U));
  await t("kunci lain ditolak", async () => assert.equal(await cekToken("kunci-lain", await buatToken(K, U)), null));
  await t("kedaluwarsa ditolak", async () => { const tk = await buatToken(K, U, 1000, 5000); assert.equal(await cekToken(K, tk, 5999), U); assert.equal(await cekToken(K, tk, 6001), null); });
  await t("token diubah ditolak", async () => { const [a, b] = (await buatToken(K, U)).split("."); const b2 = Buffer.from(JSON.stringify({ u: "00000000-0000-0000-0000-000000000000", e: Date.now() + 1e9 })).toString("base64url"); assert.equal(await cekToken(K, b2 + "." + b), null); assert.equal(await cekToken(K, a + ".x" + b), null); });
  await t("masukan ngawur ditolak tanpa error", async () => { for (const x of [null, undefined, "", "abc", "a.b.c", 123, "x".repeat(700)]) assert.equal(await cekToken(K, x), null); assert.equal(await cekToken("", await buatToken(K, U)), null); });
  await t("uid bukan UUID ditolak", async () => assert.equal(await cekToken(K, await buatToken(K, "bukan-uuid")), null));
  await t("bersihBalasan", () => { assert.equal(bersihBalasan("  halo   dunia \u0007 "), "halo dunia"); assert.equal(bersihBalasan("   "), null); assert.equal(bersihBalasan("x".repeat(1001)), null); assert.equal(bersihBalasan("x".repeat(1000)).length, 1000); assert.equal(bersihBalasan(null), null); });

  // ---- service worker ----
  function muat() {
    const L = {}, shown = [], fetches = [], closed = [], tm = [];
    const self = { addEventListener: (k, f) => (L[k] = f), location: { origin: "https://admin.gowithdme.com" }, skipWaiting() {}, clients: { matchAll: async () => [], openWindow: async (u) => { self.opened = u; } },
      registration: { showNotification: async (ti, o) => { shown.push({ ti, o }); }, getNotifications: async () => [{ close: () => closed.push(1) }] } };
    const ctx = { self, caches: {}, fetch: async (u, o) => { fetches.push({ u, o }); return ctx._res || { ok: true }; }, URL, Response: { error() {} }, setTimeout: (f) => { tm.push(f); f(); }, Promise, Date, JSON, Object, String, Number };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../sw.js"), "utf8"), ctx);
    return { L, shown, fetches, closed, self, ctx };
  }
  const API = "https://jhqkylnqvhrljpaknjcg.supabase.co/functions/v1/balas-chat";
  const push = async (w, d) => { let p; w.L.push({ data: { json: () => d }, waitUntil: (x) => (p = x) }); await p; };
  const klik = async (w, n, action, reply) => { let p; w.L.notificationclick({ notification: Object.assign({ close() {} }, n), action, reply, waitUntil: (x) => (p = x) }); await p; };

  await t("push chat + token -> tombol Balas bertipe teks", async () => {
    const w = muat(); await push(w, { title: "💬 Rina", body: "halo", kind: "chat", tag: "kejadian-chat", url: "https://admin.gowithdme.com/?buka=chat", reply: { api: API, tok: "t.k" } });
    const o = w.shown[0].o; assert.equal(o.actions[0].action, "balas"); assert.equal(o.actions[0].type, "text"); assert(o.actions[0].placeholder); assert.equal(o.data.reply.tok, "t.k");
  });
  await t("alamat balasan palsu / bukan chat -> tombol lama (tanpa token di data)", async () => {
    let w = muat(); await push(w, { title: "x", kind: "chat", reply: { api: "https://jahat.example/functions/v1/balas-chat", tok: "t.k" } });
    assert.equal(w.shown[0].o.actions[0].action, "buka"); assert.equal(w.shown[0].o.data.reply, null);
    w = muat(); await push(w, { title: "x", kind: "event", reply: { api: API, tok: "t.k" } }); assert.equal(w.shown[0].o.actions[0].action, "buka"); assert.equal(w.shown[0].o.data.reply, null);
  });
  await t("balasan diketik -> POST ke fungsi, lalu 'Terkirim' dan ditutup", async () => {
    const w = muat(); await klik(w, { tag: "kejadian-chat", data: { url: "https://admin.gowithdme.com/?buka=chat", reply: { api: API, tok: "t.k" } } }, "balas", "  siap, saya cek  ");
    assert.equal(w.fetches.length, 1); assert.equal(w.fetches[0].u, API); assert.deepEqual(JSON.parse(w.fetches[0].o.body), { tok: "t.k", text: "siap, saya cek" });
    assert(w.shown[0].ti.startsWith("Terkirim")); assert.equal(w.shown[0].o.tag, "kejadian-chat"); assert.equal(w.closed.length, 1); assert.equal(w.self.opened, undefined);
  });
  await t("server menolak -> 'belum terkirim', tetap bisa diketuk", async () => {
    const w = muat(); w.ctx._res = { ok: false, status: 401 }; await klik(w, { tag: "kejadian-chat", data: { url: "https://admin.gowithdme.com/?buka=chat", reply: { api: API, tok: "t.k" } } }, "balas", "halo");
    assert.equal(w.shown[0].ti, "Balasan belum terkirim"); assert.equal(w.shown[0].o.data.url, "https://admin.gowithdme.com/?buka=chat");
  });
  await t("balas tanpa teks (browser tak dukung) -> buka panel, tidak kirim", async () => {
    const w = muat(); await klik(w, { tag: "kejadian-chat", data: { url: "https://admin.gowithdme.com/?buka=chat", reply: { api: API, tok: "t.k" } } }, "balas", undefined);
    assert.equal(w.fetches.length, 0); assert.equal(w.self.opened, "https://admin.gowithdme.com/?buka=chat");
  });
  console.log("\n" + n + " uji lulus");
})().catch((e) => { console.error("GAGAL", e.message); process.exit(1); });
