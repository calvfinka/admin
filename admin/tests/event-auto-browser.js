/* Uji klik tombol di browser nyata (Playwright), memakai database & Worker palsu: node tests/event-auto-browser.js  (PW=lokasi playwright bila perlu) */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PW || "playwright");
const root = path.join(__dirname, "..");
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log("GAGAL  " + m); } else console.log("ok     " + m); };
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const calls = { worker: [], img: 0 }; let inserted = [];
  await p.route("**/event-auto", async (r) => {
    const body = JSON.parse(r.request().postData() || "{}");
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    if (body.act === "img") { calls.img++; return r.fulfill({ status: 200, headers: { ...cors, "Content-Type": "image/jpeg" }, body: Buffer.alloc(3000, 1) }); }
    calls.worker.push(body);
    const ev = (t, id, st) => ({ title: t, category: "festival", city_id: id, city: "Bandung", event_date: "2026-12-12", end_date: null, price_label: "Rp 100.000", venue: "Gasibu", genre: null, lineup: null, organizer: "Org", description: "Deskripsi cukup panjang untuk event ini.", ticket_url: null, posters: ["https://x/p.jpg"], poster_from: "halaman", source_url: "https://x", catatan: [], status: st });
    r.fulfill({ status: 200, headers: { ...cors, "Content-Type": "application/json" }, body: JSON.stringify({ ok: true, sumber: 5, skipped: [{ title: "Lewat", alasan: "kota belum ada" }], events: [ev("Bandung Rock Festival", 1, "published"), ev("Event Baru Lengkap", 1, "published"), ev("Event Draft Saja", 1, "draft")] }) });
  });
  await p.setContent(`<html><body><section id="v_ai"><div class="adm-hd" id="aiEvtHd"><div><h2>Kelola</h2></div><div class="row"><button id="flCsv">CSV</button></div></div><input id="flQ"><div id="items"></div></section></body></html>`);
  const existing = [{ id: 1, title: "Bandung Rock Festival 2026", city_id: 1, event_date: "2026-12-12", end_date: null, status: "published", category: "festival", description: "Deskripsi lama yang cukup panjang untuk dijadikan contoh gaya tulis.", created_at: "2026-11-01" }];
  await p.evaluate((ex) => {
    window.IB_CONFIG = { AI_WORKER_URL: "https://dme-ai.test" }; window.IB_ADMIN = { owner: true };
    window.msg = () => {}; window.esc = (s) => String(s).replace(/</g, "&lt;");
    const q = (table) => { const o = { _t: table, select() { return o; }, order() { return o; }, range() { return Promise.resolve({ data: table === "events" ? window.__rows : [], error: null }); }, insert(row) { window.__ins.push(row); window.__rows.push({ ...row, id: 100 + window.__ins.length }); return Promise.resolve({ error: null }); }, then(f) { return Promise.resolve({ data: table === "cities" ? [{ id: 1, name: "Bandung" }] : [], error: null }).then(f); } }; return o; };
    window.__rows = ex.slice(); window.__ins = [];
    window.sb = { auth: { getSession: () => Promise.resolve({ data: { session: { access_token: "t".repeat(40) } } }) }, from: q,
      storage: { from: () => ({ upload: () => Promise.resolve({ error: null }), getPublicUrl: (p) => ({ data: { publicUrl: "https://s.test/posters/" + p } }) }) } };
  }, existing);
  await p.addScriptTag({ path: path.join(root, "js/event-auto-core.js") });
  await p.addScriptTag({ path: path.join(root, "js/admin-event-auto.js") });
  await p.addScriptTag({ content: 'document.body.insertAdjacentHTML("beforeend","<div id=\\"toast\\"></div>")' });
  await p.waitForSelector("#eaBtn", { timeout: 5000 });
  ok(true, "tombol 'Buat Event Otomatis' muncul untuk Pemilik");
  await p.click("#eaBtn");
  await p.waitForFunction(() => /Selesai|Gagal/.test(document.getElementById("eaBox").textContent), null, { timeout: 15000 });
  const txt = await p.textContent("#eaBox"); inserted = await p.evaluate(() => window.__ins);
  ok(calls.worker.length === 1, "satu klik = satu permintaan ke Worker");
  const w = calls.worker[0];
  ok(w.cities.length === 1 && w.existing.length === 1 && w.style.length === 1 && /^\d{4}-\d\d-\d\d$/.test(w.today), "mengirim kota, postingan lama, contoh gaya, tanggal WIB");
  ok(inserted.length === 2, "hanya 2 event disimpan (1 duplikat dilewati): " + inserted.map((x) => x.title).join(", "));
  ok(!inserted.some((x) => x.title === "Bandung Rock Festival"), "duplikat 'Bandung Rock Festival' tidak disimpan");
  ok(inserted.find((x) => x.title === "Event Baru Lengkap").status === "published", "yang lengkap terbit");
  ok(inserted.find((x) => x.title === "Event Draft Saja").status === "draft", "yang kurang jadi draft");
  ok(inserted.every((x) => /^https:\/\/s\.test\/posters\//.test(x.poster_url)), "poster diunduh via Worker lalu disimpan ke bucket posters");
  ok(inserted.every((x) => x.slug && /-2026-12-12$/.test(x.slug) && Array.isArray(x.extra_posters)), "slug & extra_posters sama dengan form");
  ok(/Dilewati/.test(txt) && /sudah ada/.test(txt), "ringkasan menampilkan yang dilewati");
  /* klik kedua: semua event sekarang sudah ada -> tidak ada tambahan */
  await p.click("#eaBtn");
  await p.waitForFunction(() => /Selesai/.test(document.getElementById("eaBox").textContent) && !document.getElementById("eaBtn").disabled, null, { timeout: 15000 });
  const n2 = await p.evaluate(() => window.__ins.length);
  ok(n2 === 2, "klik kedua tidak membuat postingan dobel (total tetap " + n2 + ")");
  /* centang draft */
  await b.close();
  const p2 = await (await chromium.launch()).newPage();
  await p2.setContent(`<section id="v_ai"><div class="adm-hd" id="aiEvtHd"><div class="row"></div></div></section>`);
  await p2.evaluate(() => { window.IB_ADMIN = { owner: false }; window.sb = {}; });
  await p2.addScriptTag({ path: path.join(root, "js/event-auto-core.js") }); await p2.addScriptTag({ path: path.join(root, "js/admin-event-auto.js") });
  await p2.waitForTimeout(800);
  ok((await p2.$("#eaBtn")) === null, "tombol tidak muncul untuk admin non-Pemilik");
  console.log(bad ? "\n" + bad + " GAGAL" : "\nSemua lolos."); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log("GAGAL  " + e.message); process.exit(1); });
