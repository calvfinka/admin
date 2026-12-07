/* Uji "Lengkapi event yang sudah ada" + banyak tautan di browser nyata (Playwright), DB & Worker palsu: node tests/event-poster-lengkapi-browser.js */
const path = require("path");
const { chromium } = require(process.env.PW || "playwright");
const root = path.join(__dirname, "..");
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log("GAGAL  " + m); } else console.log("ok     " + m); };
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); const posts = [];
  p.on("dialog", (d) => d.accept());
  await p.route("**/event-poster", async (r) => {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    posts.push(JSON.parse(r.request().postData()));
    const ev = { title: "Nyanyianfest Majalengka 2026", category: "festival", city_id: 1, city: "Bandung", event_date: "2026-12-13", end_date: "2026-12-14", price_label: "Rp50.000", venue: "Lapangan Yonif 321", genre: "Pop", lineup: "Hindia, Perunggu", organizer: "Artatix", description: "Deskripsi baru yang cukup panjang untuk pengujian.", ticket_url: null, posters: [], poster_from: "unggahan", catatan: ["kota dikoreksi: Bandoeng menjadi Bandung"], status: "draft", source_ig: "nyanyianfest" };
    r.fulfill({ status: 200, headers: { ...cors, "Content-Type": "application/json" }, body: JSON.stringify({ ok: true, event: ev, teks: "NYANYIAN FEST", gambar: 2, duplikat: { title: "Nyanyianfest Majalengka 2026", event_date: "2026-12-13" } }) });
  });
  await p.setContent(`<html><body><section id="v_ai"><div class="adm-hd" id="aiEvtHd"><div></div><div class="row"><button id="flCsv">CSV</button></div></div></section></body></html>`);
  await p.evaluate(() => {
    window.IB_CONFIG = { AI_WORKER_URL: "https://dme-ai.test" }; window.IB_ADMIN = { owner: true }; window.msg = () => {}; window.esc = (s) => String(s).replace(/</g, "&lt;");
    window.__upd = []; window.__ins = []; window.__up = 0;
    /* event lama: harga & penyelenggara & poster kosong, venue sudah terisi (TIDAK boleh ditimpa), status terbit */
    const lama = { id: 7, title: "Nyanyianfest Majalengka 2026", city_id: 1, event_date: "2026-12-13", end_date: null, status: "published", category: "festival", description: "Deskripsi lama.", price_label: null, venue: "Venue Lama", organizer: null, lineup: null, genre: null, ticket_url: null, source_ig: null, poster_url: null, extra_posters: [] };
    const q = (t) => { const o = { select() { return o; }, order() { return o; }, eq() { return o; }, single() { return Promise.resolve({ data: lama, error: null }); }, range() { return Promise.resolve({ data: t === "events" ? [lama] : [], error: null }); }, insert(row) { window.__ins.push(row); return Promise.resolve({ error: null }); }, update(x) { window.__upd.push(x); return o; }, then(f) { return Promise.resolve({ data: [{ id: 1, name: "Bandung" }], error: null }).then(f); } }; return o; };
    window.sb = { auth: { getSession: () => Promise.resolve({ data: { session: { access_token: "t".repeat(40) } } }) }, from: q, storage: { from: () => ({ upload: () => { window.__up++; return Promise.resolve({ error: null }); }, getPublicUrl: (x) => ({ data: { publicUrl: "https://s.test/posters/" + x } }) }) } };
  });
  for (const f of ["event-auto-core.js", "admin-event-auto.js", "admin-event-poster.js"]) await p.addScriptTag({ path: path.join(root, "js", f) });
  await p.waitForSelector("#epBtn", { timeout: 5000 });
  await p.click("#epBtn");
  await p.fill("#epLink", "https://www.instagram.com/p/AAAAA111/\nhttps://www.instagram.com/p/BBBBB222/ https://www.instagram.com/p/CCCCC333/ https://www.instagram.com/p/DDDDD444/");
  await p.click("#epGo");
  await p.waitForSelector("#epFill", { timeout: 15000 });
  ok(posts.length === 1 && posts[0].links.length === 3 && posts[0].link === "https://www.instagram.com/p/AAAAA111/", "beberapa tautan dikirim (maks. 3) dalam satu permintaan");
  const t = await p.textContent("#epBox");
  ok(/membaca 2 gambar\/slide/.test(t), "pratinjau menyebut jumlah slide yang dibaca");
  ok(/kota dikoreksi/.test(t), "koreksi otomatis tampil di catatan");
  ok(/Bisa dilengkapi di event lama/.test(t) && /Harga/.test(t) && /Penyelenggara/.test(t) && !/Tempat,|Tempat\./.test(t.split("Bisa dilengkapi")[1] || ""), "daftar kolom kosong ditawarkan; kolom terisi (Tempat) tidak");
  ok((await p.evaluate(() => window.__ins.length)) === 0 && await p.isDisabled("#epSave"), "tetap tidak membuat event baru (duplikat)");
  await p.click("#epFill");
  await p.waitForFunction(() => /Event lama dilengkapi/.test(document.getElementById("epBox").textContent), null, { timeout: 10000 });
  const u = await p.evaluate(() => window.__upd);
  ok(u.length === 1 && u[0].price_label === "Rp50.000" && u[0].organizer === "Artatix" && u[0].end_date === "2026-12-14", "mengisi harga, penyelenggara, tanggal selesai");
  ok(!("venue" in u[0]) && !("description" in u[0]) && !("title" in u[0]) && !("status" in u[0]) && !("slug" in u[0]), "TIDAK menimpa venue/deskripsi yang sudah ada, dan tak menyentuh judul/status/slug");
  ok(!("poster_url" in u[0]) && !("extra_posters" in u[0]), "tanpa gambar terunggah: poster tidak diubah");
  console.log(bad ? "\nAda yang gagal." : "\nSemua lolos."); await b.close(); process.exit(bad ? 1 : 0);
})();
