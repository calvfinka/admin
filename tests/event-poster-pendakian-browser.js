/* Uji pendakian + event mirip (jadwal berubah) di browser nyata, DB & Worker palsu: node tests/event-poster-pendakian-browser.js */
const path = require("path");
const { chromium } = require(process.env.PW || "playwright");
const root = path.join(__dirname, "..");
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log("GAGAL  " + m); } else console.log("ok     " + m); };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

async function siapkan(b, hasilWorker, lamaRows) {
  const p = await b.newPage();
  p.on("dialog", (d) => d.accept());
  p.on("pageerror", (e) => { bad++; console.log("GAGAL  galat halaman: " + e.message); });
  await p.route("**/event-poster", async (r) => {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    r.fulfill({ status: 200, headers: { ...cors, "Content-Type": "application/json" }, body: JSON.stringify(hasilWorker) });
  });
  await p.setContent(`<html><body><section id="v_ai"><div class="adm-hd" id="aiEvtHd"><div></div><div class="row"><button id="flCsv">CSV</button></div></div></section></body></html>`);
  await p.evaluate((lama) => {
    window.IB_CONFIG = { AI_WORKER_URL: "https://dme-ai.test" }; window.IB_ADMIN = { owner: true }; window.msg = () => {}; window.esc = (s) => String(s).replace(/</g, "&lt;");
    window.__upd = []; window.__ins = [];
    const q = (t) => { const o = { select() { return o; }, order() { return o; }, eq() { return o; }, single() { return Promise.resolve({ data: lama[0], error: null }); }, range() { return Promise.resolve({ data: t === "events" ? lama : [], error: null }); }, insert(row) { window.__ins.push(row); return Promise.resolve({ error: null }); }, update(x) { window.__upd.push(x); return o; }, then(f) { return Promise.resolve({ data: [{ id: 1, name: "Bandung" }, { id: 2, name: "Bogor" }], error: null }).then(f); } }; return o; };
    window.sb = { auth: { getSession: () => Promise.resolve({ data: { session: { access_token: "t".repeat(40) } } }) }, from: q, storage: { from: () => ({ upload: () => Promise.resolve({ error: null }), getPublicUrl: (x) => ({ data: { publicUrl: "https://s.test/posters/" + x } }) }) } };
  }, lamaRows);
  for (const f of ["event-auto-core.js", "admin-event-auto.js", "admin-event-poster.js"]) await p.addScriptTag({ path: path.join(root, "js", f) });
  await p.waitForSelector("#epBtn", { timeout: 5000 });
  await p.click("#epBtn");
  return p;
}
const base = { title: "Open Trip Gunung Prau", category: "naikgunung", city_id: 2, city: "Bogor", event_date: "2026-12-20", end_date: "2026-12-21", price_label: "Rp350.000", venue: "Basecamp Patak Banteng", organizer: "Pendaki Ceria", description: "Pendakian santai ke Gunung Prau bersama Pendaki Ceria, basecamp Patak Banteng, biaya Rp350.000 per orang untuk 2 hari 1 malam.", ticket_url: null, lineup: null, genre: null, posters: [], poster_from: "unggahan", catatan: [], source_ig: "pendakiceria", mountain: "Gunung Prau", altitude_mdpl: 2565, difficulty: "pemula", duration: "2 hari 1 malam", quota: 15, contact_wa: "6281234567890" };
const lama = { id: 7, title: "Bandung Night Market", city_id: 1, event_date: "2026-12-12", end_date: null, status: "published", category: "festival", description: "Deskripsi lama.", price_label: "Rp25.000", venue: "Gasibu", organizer: "Kota Hits", lineup: "Hindia", genre: "Pop", ticket_url: null, source_ig: "kotahits", poster_url: "https://s.test/p.jpg", extra_posters: [] };

(async () => {
  const b = await chromium.launch();

  /* 1. pendakian: pratinjau memuat kolom gunung dan info bacaan; simpan draft membawa kolom pendakian */
  let p = await siapkan(b, { ok: true, event: base, teks: "OPEN TRIP GUNUNG PRAU", gambar: 2, duplikat: null, baca: { gambar: 2, caption: 420, dari: ["halaman", "embed"] } }, [lama]);
  await p.fill("#epLink", "https://www.instagram.com/p/DgKZupKBRma/?dmpr=Y3BhYTBzYzkwMHlu");
  await p.click("#epGo");
  await p.waitForSelector("#epSave", { timeout: 15000 });
  let t = await p.textContent("#epBox");
  ok(/Dea membaca:\s*2 gambar \+ caption 420 karakter/.test(t) && /halaman postingan, halaman embed Instagram/.test(t), "pratinjau menampilkan apa yang dibaca Dea (gambar, caption, sumber)");
  ok(/Gunung Prau/.test(t) && /2565 mdpl/.test(t) && /Pemula/.test(t) && /2 hari 1 malam/.test(t) && /15 peserta/.test(t) && /6281234567890/.test(t) && /Basecamp \/ titik kumpul/.test(t), "pratinjau pendakian: gunung, mdpl, kesulitan, durasi, kuota, WA, basecamp");
  ok(!/Line-up/.test(t), "pendakian tidak menampilkan line-up");
  await p.click("#epSave");
  await p.waitForFunction(() => /Tersimpan sebagai draft/.test(document.getElementById("epBox").textContent), null, { timeout: 10000 });
  const row = await p.evaluate(() => window.__ins[0]);
  ok(row && row.category === "naikgunung" && row.mountain === "Gunung Prau" && row.altitude_mdpl === 2565 && row.difficulty === "pemula" && row.quota === 15 && row.contact_wa === "6281234567890" && row.lineup === null && row.genre === null && row.status === "draft", "tersimpan sebagai draft dengan kolom pendakian lengkap");
  await p.close();

  /* 2. acara yang diundur: mirip tetapi tanggal beda -> peringatan, perbarui event lama termasuk tanggal */
  const undur = { ...base, title: "Bandung Night Market", category: "festival", city_id: 1, city: "Bandung", event_date: "2026-12-26", end_date: null, venue: "Gasibu", price_label: "Rp25.000", organizer: "Kota Hits", lineup: "Hindia", genre: "Pop", description: "Deskripsi baru jadwal diundur.", mountain: null, altitude_mdpl: null, difficulty: null, duration: null, quota: null, contact_wa: null, source_ig: "kotahits" };
  p = await siapkan(b, { ok: true, event: undur, teks: "NIGHT MARKET", gambar: 1, duplikat: null, baca: { gambar: 1, caption: 50, dari: ["unggahan"] } }, [lama]);
  await p.setInputFiles("#epFile", [{ name: "p.png", mimeType: "image/png", buffer: PNG }]);
  await p.click("#epGo");
  await p.waitForSelector(".epSoft", { timeout: 15000 });
  t = await p.textContent("#epBox");
  ok(/Mirip event yang sudah ada, tetapi tanggalnya berbeda/.test(t) && /2026-12-12/.test(t), "event mirip dengan tanggal berbeda diperingatkan (bukan dibuat dobel)");
  await p.click(".epSoft");
  await p.waitForSelector("#epUpd", { state: "attached", timeout: 5000 });
  ok(await p.$eval("#epSave", (x) => x.disabled) && await p.$eval("#epPub", (x) => x.disabled), "mode perbarui: tombol simpan sebagai event baru dinonaktifkan");
  ok(await p.$eval('.epUp[data-k="event_date"]', (x) => x.checked), "tanggal mulai baru sudah tercentang");
  ok(!(await p.$$eval(".epUp", (a) => a.map((x) => x.getAttribute("data-k")))).includes("title"), "judul tidak ditawarkan untuk diganti");
  await p.click("#epUpd");
  await p.waitForFunction(() => /Event lama diperbarui/.test(document.getElementById("epBox").textContent), null, { timeout: 10000 });
  const u = await p.evaluate(() => ({ upd: window.__upd, ins: window.__ins }));
  ok(u.ins.length === 0 && u.upd.length === 1 && u.upd[0].event_date === "2026-12-26" && !("title" in u.upd[0]) && !("slug" in u.upd[0]) && !("status" in u.upd[0]), "hanya tanggal yang diganti; tidak ada event baru; judul/slug/status tak tersentuh");
  await p.close();

  /* 3. mode 'langsung simpan draft' TIDAK boleh menyimpan diam-diam bila ada event mirip */
  p = await siapkan(b, { ok: true, event: undur, teks: "NIGHT MARKET", gambar: 1, duplikat: null, baca: { gambar: 1, caption: 50, dari: ["unggahan"] } }, [lama]);
  await p.setInputFiles("#epFile", [{ name: "p.png", mimeType: "image/png", buffer: PNG }]);
  await p.check("#epAuto");
  await p.click("#epGo");
  await p.waitForSelector(".epSoft", { timeout: 15000 });
  await p.waitForTimeout(400);
  ok((await p.evaluate(() => window.__ins.length)) === 0, "auto-draft menunggu keputusan bila ada event mirip");
  await p.close();

  console.log(bad ? "\nAda yang gagal." : "\nSemua lolos."); await b.close(); process.exit(bad ? 1 : 0);
})();
