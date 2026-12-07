/* Uji mode "Perbarui" (lama -> baru, centang) di browser nyata, DB & Worker palsu: node tests/event-poster-perbarui-browser.js */
const path = require("path");
const { chromium } = require(process.env.PW || "playwright");
const root = path.join(__dirname, "..");
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log("GAGAL  " + m); } else console.log("ok     " + m); };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  p.on("dialog", (d) => d.accept());
  await p.route("**/event-poster", async (r) => {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    const ev = { title: "Nyanyianfest Majalengka 2026", category: "festival", city_id: 1, city: "Majalengka", event_date: "2026-12-13", end_date: "2026-12-14", price_label: "Rp75.000", venue: "Lapangan Yonif 321, Tenjolayar", genre: "Pop", lineup: "Hindia, Perunggu, Radioska", organizer: "Artatix", description: "Deskripsi baru versi Dea yang cukup panjang.", ticket_url: null, posters: [], poster_from: "unggahan", catatan: [], status: "draft", source_ig: "nyanyianfest" };
    r.fulfill({ status: 200, headers: { ...cors, "Content-Type": "application/json" }, body: JSON.stringify({ ok: true, event: ev, teks: "NYANYIAN FEST", gambar: 1, duplikat: { title: ev.title, event_date: ev.event_date } }) });
  });
  await p.setContent(`<html><body><section id="v_ai"><div class="adm-hd" id="aiEvtHd"><div></div><div class="row"><button id="flCsv">CSV</button></div></div></section></body></html>`);
  await p.evaluate(() => {
    window.IB_CONFIG = { AI_WORKER_URL: "https://dme-ai.test" }; window.IB_ADMIN = { owner: true }; window.msg = () => {}; window.esc = (s) => String(s).replace(/</g, "&lt;");
    window.__upd = []; window.__ins = []; window.__up = 0;
    /* event lama: harga lama, venue SAMA (selain ejaan), line-up lama kurang 2 nama, sudah terisi lengkap lain-lain */
    const lama = { id: 7, title: "Nyanyianfest Majalengka 2026", city_id: 1, event_date: "2026-12-13", end_date: "2026-12-14", status: "published", category: "festival", description: "Deskripsi lama.", price_label: "Rp50.000", venue: "Lapangan Yonif 321 Tenjolayar", organizer: "Artatix", lineup: "Hindia", genre: "Pop", ticket_url: "https://t.test/x", source_ig: "nyanyianfest", poster_url: "https://s.test/posters/lama.jpg", extra_posters: [] };
    const q = (t) => { const o = { select() { return o; }, order() { return o; }, eq() { return o; }, single() { return Promise.resolve({ data: lama, error: null }); }, range() { return Promise.resolve({ data: t === "events" ? [lama] : [], error: null }); }, insert(row) { window.__ins.push(row); return Promise.resolve({ error: null }); }, update(x) { window.__upd.push(x); return o; }, then(f) { return Promise.resolve({ data: [{ id: 1, name: "Majalengka" }], error: null }).then(f); } }; return o; };
    window.sb = { auth: { getSession: () => Promise.resolve({ data: { session: { access_token: "t".repeat(40) } } }) }, from: q, storage: { from: () => ({ upload: () => { window.__up++; return Promise.resolve({ error: null }); }, getPublicUrl: (x) => ({ data: { publicUrl: "https://s.test/posters/" + x } }) }) } };
  });
  for (const f of ["event-auto-core.js", "admin-event-auto.js", "admin-event-poster.js"]) await p.addScriptTag({ path: path.join(root, "js", f) });
  await p.waitForSelector("#epBtn", { timeout: 5000 });
  await p.click("#epBtn");
  await p.fill("#epLink", "https://www.instagram.com/p/AAAAA111/");
  await p.click("#epGo");
  await p.waitForSelector("#epUpd", { state: "attached", timeout: 15000 });
  const ks = await p.$$eval(".epUp", (a) => a.map((x) => x.getAttribute("data-k")));
  ok(ks.includes("price_label") && ks.includes("lineup") && ks.includes("description"), "isian yang berbeda terdaftar (harga, line-up, deskripsi)");
  ok(!ks.includes("venue") && !ks.includes("organizer") && !ks.includes("genre") && !ks.includes("end_date"), "isian yang sama/tak beda (tempat hanya beda tanda baca, penyelenggara, genre, tanggal selesai) tidak ditawarkan");
  ok(!ks.includes("poster_url"), "tanpa gambar terunggah: tidak ada opsi ganti poster");
  await p.click("details summary");
  const teks = await p.textContent("#epBox");
  ok(/Rp50\.000/.test(teks) && /Rp75\.000/.test(teks) && /Hindia, Perunggu, Radioska/.test(teks), "menampilkan nilai lama dan baru; line-up digabung");
  await p.click("#epUpd");
  ok((await p.evaluate(() => window.__upd.length)) === 0, "tanpa centang: tidak ada yang diubah");
  await p.check('.epUp[data-k="price_label"]'); await p.check('.epUp[data-k="lineup"]');
  await p.click("#epUpd");
  await p.waitForFunction(() => /Event lama diperbarui/.test(document.getElementById("epBox").textContent), null, { timeout: 10000 });
  const u = await p.evaluate(() => window.__upd);
  ok(u.length === 1 && u[0].price_label === "Rp75.000" && u[0].lineup === "Hindia, Perunggu, Radioska", "hanya harga dan line-up yang dicentang yang diganti");
  ok(Object.keys(u[0]).length === 2 && !("description" in u[0]) && !("title" in u[0]) && !("status" in u[0]) && !("slug" in u[0]), "deskripsi tak dicentang tetap; judul/status/slug tak tersentuh");

  /* skenario 2: ada gambar unggahan -> opsi ganti poster */
  await p.click("#epMore");
  await p.setInputFiles("#epFile", [{ name: "p.png", mimeType: "image/png", buffer: PNG }]);
  await p.click("#epGo");
  await p.waitForSelector("#epUpd", { state: "attached", timeout: 15000 });
  ok((await p.$$eval(".epUp", (a) => a.map((x) => x.getAttribute("data-k")))).includes("poster_url"), "dengan gambar: opsi 'Poster utama' muncul");
  await p.click("details summary");
  await p.check('.epUp[data-k="poster_url"]');
  await p.click("#epUpd");
  await p.waitForFunction(() => /Event lama diperbarui/.test(document.getElementById("epBox").textContent), null, { timeout: 10000 });
  const u2 = await p.evaluate(() => ({ upd: window.__upd, up: window.__up }));
  ok(u2.upd.length === 2 && /^https:\/\/s\.test\/posters\//.test(u2.upd[1].poster_url) && u2.up === 1 && Object.keys(u2.upd[1]).length === 1, "poster baru diunggah dan hanya poster_url yang diganti");
  console.log(bad ? "\nAda yang gagal." : "\nSemua lolos."); await b.close(); process.exit(bad ? 1 : 0);
})();
