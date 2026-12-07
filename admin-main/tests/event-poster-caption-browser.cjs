/* Uji caption + simpan otomatis sebagai draft (Event dari Poster): node tests/event-poster-caption-browser.cjs */
const path = require("path");
const { chromium } = require(process.env.PW || "playwright");
const root = path.join(__dirname, "..");
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log("GAGAL  " + m); } else console.log("ok     " + m); };
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); const posts = [];
  await p.route("**/event-poster", async (r) => {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    posts.push(JSON.parse(r.request().postData()));
    const ev = { title: "Konser Tulus Jakarta", category: "konser", city_id: 1, city: "Jakarta", event_date: "2027-02-14", end_date: null, price_label: "Rp350.000", venue: "Istora", genre: "Pop", lineup: "Tulus", organizer: "Plan B", description: "Konser Tulus di Istora Senayan, Jakarta, dengan deskripsi cukup panjang.", ticket_url: null, posters: [], catatan: [], status: "draft", source_ig: "" };
    r.fulfill({ status: 200, headers: { ...cors, "Content-Type": "application/json" }, body: JSON.stringify({ ok: true, event: ev, teks: "TULUS 14 FEB", duplikat: null }) });
  });
  await p.route("**/image-*", (r) => r.abort());
  await p.setContent(`<html><body><section id="v_ai"><div class="adm-hd" id="aiEvtHd"><div></div><div class="row"><button id="flCsv">CSV</button></div></div></section></body></html>`);
  await p.evaluate(() => {
    window.IB_CONFIG = { AI_WORKER_URL: "https://dme-ai.test" }; window.IB_ADMIN = { owner: true }; window.msg = () => {}; window.esc = (s) => String(s).replace(/</g, "&lt;");
    window.__rows = []; window.__ins = [];
    const q = (t) => { const o = { select() { return o; }, order() { return o; }, range() { return Promise.resolve({ data: t === "events" ? window.__rows : [], error: null }); }, insert(row) { window.__ins.push(row); window.__rows.push({ ...row, id: 1 }); return Promise.resolve({ error: null }); }, then(f) { return Promise.resolve({ data: [{ id: 1, name: "Jakarta" }], error: null }).then(f); } }; return o; };
    window.sb = { auth: { getSession: () => Promise.resolve({ data: { session: { access_token: "t".repeat(40) } } }) }, from: q, storage: { from: () => ({ upload: () => Promise.resolve({ error: null }), getPublicUrl: (x) => ({ data: { publicUrl: "https://s.test/posters/" + x } }) }) } };
  });
  for (const f of ["event-auto-core.js", "admin-event-auto.js", "admin-event-poster.js"]) await p.addScriptTag({ path: path.join(root, "js", f) });
  await p.waitForSelector("#epBtn", { timeout: 5000 }); await p.click("#epBtn");
  ok(!!(await p.$("#epCap")) && !!(await p.$("#epAuto")), "kolom Caption dan opsi simpan otomatis tersedia");
  await p.check("#epAuto");
  await p.fill("#epCap", "Tulus live in Jakarta 14 Feb di Istora. Tiket mulai Rp350.000");
  await p.fill("#epLink", "https://www.instagram.com/planbconcert/p/ABC123/");
  await p.click("#epGo");
  await p.waitForFunction(() => /Tersimpan sebagai draft/.test(document.getElementById("epBox").textContent), null, { timeout: 15000 });
  ok(posts.length === 1 && posts[0].link.includes("instagram.com") && /Istora/.test(posts[0].caption), "link + caption dikirim ke Worker");
  const ins = await p.evaluate(() => window.__ins);
  ok(ins.length === 1 && ins[0].status === "draft", "tersimpan otomatis sebagai DRAFT (tanpa klik simpan)");
  ok(ins[0].source_ig === "planbconcert", "akun IG diambil dari tautan postingan");
  await b.close(); console.log(bad ? "\n" + bad + " GAGAL" : "\nSemua lolos."); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log("GAGAL  " + e.message); process.exit(1); });
