/* Uji tombol "Event dari Poster" di browser nyata (Playwright) dengan database & Worker palsu: node tests/event-poster-browser.js */
const path = require("path");
const { chromium } = require(process.env.PW || "playwright");
const root = path.join(__dirname, "..");
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log("GAGAL  " + m); } else console.log("ok     " + m); };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); const posts = [];
  let dup = null;
  await p.route("**/event-poster", async (r) => {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    posts.push(JSON.parse(r.request().postData()));
    const ev = { title: "Bandung Night Market", category: "festival", city_id: 1, city: "Bandung", event_date: "2026-12-12", end_date: null, price_label: "Rp25.000", venue: "Gasibu", genre: null, lineup: "Hindia", organizer: "Kota Hits", description: "Deskripsi acara yang cukup panjang untuk pengujian.", ticket_url: null, posters: [], poster_from: "unggahan", catatan: ["dari poster: cek dulu"], status: "draft", source_ig: "" };
    r.fulfill({ status: 200, headers: { ...cors, "Content-Type": "application/json" }, body: JSON.stringify({ ok: true, event: ev, teks: "BANDUNG NIGHT MARKET 12 DESEMBER", duplikat: dup }) });
  });
  await p.setContent(`<html><body><section id="v_ai"><div class="adm-hd" id="aiEvtHd"><div></div><div class="row"><button id="flCsv">CSV</button></div></div></section></body></html>`);
  await p.evaluate(() => {
    window.IB_CONFIG = { AI_WORKER_URL: "https://dme-ai.test" }; window.IB_ADMIN = { owner: true }; window.msg = () => {}; window.esc = (s) => String(s).replace(/</g, "&lt;");
    window.__rows = []; window.__ins = []; window.__up = 0;
    const q = (t) => { const o = { select() { return o; }, order() { return o; }, range() { return Promise.resolve({ data: t === "events" ? window.__rows : [], error: null }); }, insert(row) { window.__ins.push(row); window.__rows.push({ ...row, id: 1 }); return Promise.resolve({ error: null }); }, then(f) { return Promise.resolve({ data: [{ id: 1, name: "Bandung" }], error: null }).then(f); } }; return o; };
    window.sb = { auth: { getSession: () => Promise.resolve({ data: { session: { access_token: "t".repeat(40) } } }) }, from: q, storage: { from: () => ({ upload: () => { window.__up++; return Promise.resolve({ error: null }); }, getPublicUrl: (x) => ({ data: { publicUrl: "https://s.test/posters/" + x } }) }) } };
  });
  for (const f of ["event-auto-core.js", "admin-event-auto.js", "admin-event-poster.js"]) await p.addScriptTag({ path: path.join(root, "js", f) });
  await p.waitForSelector("#epBtn", { timeout: 5000 });
  ok(true, "tombol 'Event dari Poster' muncul untuk Pemilik");
  await p.click("#epBtn");
  await p.click("#epGo");
  ok(/Unggah poster atau tempel/.test(await p.textContent("#epBox")), "tanpa poster/tautan -> pesan jelas, tidak memanggil Worker");
  await p.setInputFiles("#epFile", [{ name: "p.png", mimeType: "image/png", buffer: PNG }]);
  await p.fill("#epIg", "@kotahits");
  await p.click("#epGo");
  await p.waitForSelector("#epSave", { timeout: 15000 });
  ok(posts.length === 1 && posts[0].images.length === 1 && posts[0].images[0].mime === "image/jpeg" && posts[0].cities.length === 1, "mengirim 1 gambar (dikecilkan JPEG) + daftar kota");
  ok(/Pratinjau \(draft\)/.test(await p.textContent("#epBox")) && /Bandung Night Market/.test(await p.textContent("#epBox")), "menampilkan pratinjau, belum menyimpan");
  ok((await p.evaluate(() => window.__ins.length)) === 0, "sebelum disetujui TIDAK ada yang tersimpan");
  await p.click("#epSave");
  await p.waitForFunction(() => /Tersimpan sebagai draft/.test(document.getElementById("epBox").textContent), null, { timeout: 10000 });
  const ins = await p.evaluate(() => window.__ins);
  ok(ins.length === 1 && ins[0].status === "draft", "tersimpan sebagai DRAFT");
  ok(ins[0].source_ig === "kotahits", "akun IG dicatat di source_ig");
  ok(/^https:\/\/s\.test\/posters\//.test(ins[0].poster_url) && (await p.evaluate(() => window.__up)) === 1, "poster diunggah ke bucket posters");
  /* postingan yang sama lagi: Worker menandai duplikat -> tombol simpan mati */
  dup = { title: "Bandung Night Market", event_date: "2026-12-12" };
  await p.click("#epMore"); await p.setInputFiles("#epFile", [{ name: "p.png", mimeType: "image/png", buffer: PNG }]); await p.click("#epGo");
  await p.waitForSelector("#epSave", { timeout: 15000 });
  ok(await p.$eval("#epSave", (x) => x.disabled), "duplikat: tombol simpan nonaktif");
  /* Worker lolos tapi event sudah ada di database -> ditolak saat simpan */
  dup = null; await p.click("#epBack"); await p.setInputFiles("#epFile", [{ name: "p.png", mimeType: "image/png", buffer: PNG }]); await p.click("#epGo");
  await p.waitForSelector("#epSave:not([disabled])", { timeout: 15000 }); await p.click("#epSave");
  await p.waitForTimeout(800);
  ok((await p.evaluate(() => window.__ins.length)) === 1, "cek duplikat ulang di database: tidak menyimpan dobel");
  ok(/Sudah ada/.test(await p.textContent("#epBox")), "pesan 'Sudah ada' tampil");
  await b.close(); console.log(bad ? "\n" + bad + " GAGAL" : "\nSemua lolos."); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log("GAGAL  " + e.message); process.exit(1); });
