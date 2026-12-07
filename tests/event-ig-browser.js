/* Uji tombol "Event dari Instagram" di browser nyata (Playwright) dengan database & Worker palsu: node tests/event-ig-browser.js */
const path = require("path");
const { chromium } = require(process.env.PW || "playwright");
const root = path.join(__dirname, "..");
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log("GAGAL  " + m); } else console.log("ok     " + m); };
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); const posts = []; let mode = "ok";
  await p.route("**/event-ig", async (r) => {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    posts.push(JSON.parse(r.request().postData()));
    if (mode === "config") return r.fulfill({ status: 503, headers: { ...cors, "Content-Type": "application/json" }, body: JSON.stringify({ ok: false, code: "config", message: "Instagram resmi belum disambungkan." }) });
    const ev = (t, dupe) => ({ permalink: "https://www.instagram.com/p/" + t.replace(/\W/g, "") + "/", username: "kotahits", poster_url: "https://cdn.ig/x.jpg", teks: "x", duplikat: dupe ? { title: t, event_date: "2026-12-12" } : null,
      event: { title: t, category: "festival", city_id: 1, city: "Bandung", event_date: "2026-12-12", end_date: null, price_label: "Rp25.000", venue: "Gasibu", genre: null, lineup: null, organizer: "Kota Hits", description: "Deskripsi acara yang cukup panjang untuk pengujian.", ticket_url: null, posters: [], catatan: ["dari poster: cek dulu"], status: "draft", source_ig: "kotahits" } });
    r.fulfill({ status: 200, headers: { ...cors, "Content-Type": "application/json" }, body: JSON.stringify({ ok: true, ditemukan: 4, dibaca: 3, hasil: [ev("Night Market A"), ev("Night Market B"), ev("Sudah Ada Fest", true)], dilewati: [{ permalink: "https://www.instagram.com/p/Z/", alasan: "bukan event" }], gagalAkun: [{ akun: "privat", alasan: "bukan akun Business/Creator publik" }] }) });
  });
  await p.route("**/event-poster", (r) => r.fulfill({ status: 200, headers: { "Access-Control-Allow-Origin": "*" }, body: "" }));
  await p.route("https://admin.test/", (r) => r.fulfill({ contentType: "text/html", body: `<html><body><section id="v_ai"><div class="adm-hd" id="aiEvtHd"><div></div><div class="row"><button id="flCsv">CSV</button></div></div></section></body></html>` }));
  await p.goto("https://admin.test/");
  await p.evaluate(() => {
    window.IB_CONFIG = { AI_WORKER_URL: "https://dme-ai.test" }; window.IB_ADMIN = { owner: true }; window.msg = () => {}; window.esc = (s) => String(s).replace(/</g, "&lt;");
    window.__rows = [{ id: 9, title: "Sudah Ada Fest", city_id: 1, event_date: "2026-12-12", status: "published", category: "festival", description: "x".repeat(60), created_at: "2026-11-01" }]; window.__ins = [];
    const q = (t) => { const o = { select() { return o; }, order() { return o; }, range() { return Promise.resolve({ data: t === "events" ? window.__rows : [], error: null }); }, insert(row) { window.__ins.push(row); window.__rows.push({ ...row, id: 100 + window.__ins.length }); return Promise.resolve({ error: null }); }, then(f) { return Promise.resolve({ data: [{ id: 1, name: "Bandung" }], error: null }).then(f); } }; return o; };
    window.sb = { auth: { getSession: () => Promise.resolve({ data: { session: { access_token: "t".repeat(40) } } }) }, from: q, storage: { from: () => ({ upload: () => Promise.resolve({ error: null }), getPublicUrl: (x) => ({ data: { publicUrl: "https://s.test/posters/" + x } }) }) } };
    window.fetch = ((orig) => (u, o) => (String(u).endsWith("/event-auto") && o && o.body && /"act":"img"/.test(o.body)) ? Promise.resolve(new Response(new Blob([new Uint8Array(3000)], { type: "image/jpeg" }), { status: 200 })) : orig(u, o))(window.fetch.bind(window));
  });
  for (const f of ["event-auto-core.js", "admin-event-auto.js", "admin-event-ig.js"]) await p.addScriptTag({ path: path.join(root, "js", f) });
  await p.waitForSelector("#igBtn", { timeout: 5000 }); ok(true, "tombol 'Event dari Instagram' muncul untuk Pemilik");
  await p.click("#igBtn"); await p.waitForSelector("#igAkun");
  ok(true, "form tampil");
  await p.fill("#igAkun", "@kotahits\nakun.lain"); await p.click("#igGo");
  await p.waitForSelector("#igSave", { timeout: 10000 });
  ok(posts.length === 1 && posts[0].accounts.join() === "kotahits,akun.lain" && posts[0].tags === true && Array.isArray(posts[0].seen), "mengirim akun, status tag, dan daftar sudah-dibaca");
  ok((await p.evaluate(() => window.__ins.length)) === 0, "sebelum disetujui TIDAK ada yang tersimpan");
  ok(await p.$eval('.igPick[data-i="2"]', (x) => x.disabled), "event duplikat tidak bisa dicentang");
  ok(/bukan akun Business/.test(await p.textContent("#igBox")), "akun bermasalah dilaporkan");
  await p.uncheck('.igPick[data-i="1"]'); await p.click("#igSave");
  await p.waitForFunction(() => /draft tersimpan/.test(document.getElementById("igBox").textContent), null, { timeout: 10000 });
  const ins = await p.evaluate(() => window.__ins);
  ok(ins.length === 1 && ins[0].title === "Night Market A" && ins[0].status === "draft" && ins[0].source_ig === "kotahits", "hanya yang dicentang disimpan: 1 draft, source_ig = akun");
  ok(/^https:\/\/s\.test\/posters\//.test(ins[0].poster_url), "poster IG diunduh via Worker lalu disimpan ke bucket posters");
  const seen = await p.evaluate(() => JSON.parse(localStorage.getItem("gwm_ig_seen")));
  ok(seen.length === 4, "postingan yang sudah dibaca dicatat agar tidak dibaca dua kali (" + seen.length + ")");
  ok((await p.evaluate(() => localStorage.getItem("gwm_ig_akun"))) === "kotahits\nakun.lain", "daftar akun diingat di browser");
  mode = "config"; await p.click("#igAgain"); await p.click("#igGo");
  await p.waitForFunction(() => /belum disambungkan/.test(document.getElementById("igBox").textContent), null, { timeout: 8000 });
  ok(/IG_ACCESS_TOKEN/.test(await p.textContent("#igBox")), "belum dikonfigurasi -> panduan sambungan ditampilkan");
  await b.close(); console.log(bad ? "\n" + bad + " GAGAL" : "\nSemua lolos."); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log("GAGAL  " + e.message); process.exit(1); });
