/* Uji panel "Dea di latar belakang" di browser nyata (Playwright), RPC & Worker palsu: node tests/event-antrean-browser.js */
const path = require("path");
const { chromium } = require(process.env.PW || "playwright");
const root = path.join(__dirname, "..");
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log("GAGAL  " + m); } else console.log("ok     " + m); };
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 360, height: 740 } }); const errs = [], runs = [];
  p.on("pageerror", (e) => errs.push(e.message)); p.on("dialog", (d) => d.accept());
  await p.route("**/event-antrean", async (r) => {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    runs.push(r.request().headers().authorization);
    r.fulfill({ status: 202, headers: { ...cors, "Content-Type": "application/json" }, body: JSON.stringify({ ok: true }) });
  });
  await p.setContent(`<html><body><section id="v_ai"><div class="adm-hd" id="aiEvtHd"><div></div><div class="row"><button id="lkBtn">Lengkapi dengan Dea</button></div></div></section></body></html>`);
  await p.evaluate(() => {
    window.IB_CONFIG = { AI_WORKER_URL: "https://dme-ai.test" }; window.IB_ADMIN = { owner: true }; window.msg = () => {}; window.esc = (s) => String(s).replace(/</g, "&lt;");
    window.__calls = []; window.__catat = [];
    const S = { queued: 1, running: 0, menunggu: 1, gagal: 0, dipakai_hari_ini: 3, selesai_hari_ini: 2, batas: 40, terakhir: new Date().toISOString(), kandidat: 30 };
    const jobs = [
      { id: "q1", event_id: "e1", title: "Bandung Night Market", city: "Bandung", event_date: "2026-12-12", event_status: "published", status: "done", review: "menunggu", pesan: "2 isian diusulkan", finished_at: new Date().toISOString(), created_at: new Date().toISOString(), kosong: ["organizer", "price_label"], hasil: { fields: { organizer: { value: "Komunitas Kota Hits", source: "https://contoh.id/bnm" }, price_label: { value: "Rp25.000", source: "https://contoh.id/bnm" }, ticket_url: { value: "https://toko.id/x", source: "https://contoh.id/bnm" } }, catatan: ["belum terbukti di sumber: lineup"] } },
      { id: "q2", event_id: "e2", title: "Jazz Malam", city: "Jakarta", event_date: "2026-12-20", event_status: "draft", status: "queued", review: null, pesan: null, finished_at: null, created_at: new Date().toISOString(), kosong: ["organizer"], hasil: null }
    ];
    window.sb = { auth: { getSession: () => Promise.resolve({ data: { session: { access_token: "t".repeat(40) } } }) }, from: () => ({ select() { return this; }, order() { return this; }, range() { return Promise.resolve({ data: [], error: null }); } }),
      rpc: (n, a) => { window.__calls.push([n, a]);
        if (n === "event_lengkapi_ringkas") return Promise.resolve({ data: S, error: null });
        if (n === "event_lengkapi_daftar") return Promise.resolve({ data: jobs, error: null });
        if (n === "event_lengkapi_enqueue") { S.queued += a.p_jumlah; return Promise.resolve({ data: a.p_jumlah, error: null }); }
        if (n === "event_lengkapi_terapkan") return Promise.resolve({ data: { diisi: a.p_kolom, dilewati: [], ditolak: [], judul: "Bandung Night Market" }, error: null });
        if (n === "event_lengkapi_tolak" || n === "event_lengkapi_batal") return Promise.resolve({ data: 1, error: null });
        return Promise.resolve({ data: null, error: null }); } };
    window.EVT_AUTO_UI = { token: () => Promise.resolve("t".repeat(40)), WORKER: "https://dme-ai.test/event-auto", tdy: () => "2026-12-03", allEvents: () => Promise.resolve([]) };
    window.DEA_BELAJAR = { ragu: (k) => k === "ticket_url", catat: (r) => { window.__catat.push(...r); return Promise.resolve(r.length); } };
  });
  await p.addScriptTag({ path: path.join(root, "js", "admin-event-antrean.js") });
  await p.waitForSelector("#aqBtn", { timeout: 5000 });
  await p.waitForFunction(() => /\(1\)/.test(document.getElementById("aqBtn").textContent), null, { timeout: 5000 });
  ok(true, "tombol muncul di samping Lengkapi dengan Dea, dengan lencana jumlah yang menunggu (1)");
  await p.click("#aqBtn");
  await p.waitForSelector("#aqGo", { timeout: 5000 });
  const t = await p.textContent("#aqBox");
  ok(/tutup halaman ini/i.test(t) && /Menunggu persetujuanmu \(1\)/.test(t) && /Bandung Night Market/.test(t), "menjelaskan boleh ditutup; menampilkan hasil yang menunggu");
  ok(/3 dari 40 jatah/.test(t) && /30<\/b> event|30 event mendatang/.test(await p.innerHTML("#aqBox")), "menampilkan jatah harian dan jumlah kandidat");
  ok((await p.$$("#aqBox .aqC")).length === 3 && (await p.$$("#aqBox .aqC:checked")).length === 2, "kolom kosong tercentang; kolom yang sering dibuang (link tiket) tidak");
  ok(await p.isVisible("#aqRun") && await p.isVisible("#aqCancel"), "ada Jalankan sekarang dan Batalkan antrean saat ada yang antre");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= 360), "tidak ada geser samping di layar 360px");
  await p.click("#aqGo");
  await p.waitForFunction(() => window.__calls.some((c) => c[0] === "event_lengkapi_enqueue"), null, { timeout: 5000 });
  const enq = await p.evaluate(() => window.__calls.find((c) => c[0] === "event_lengkapi_enqueue")[1]);
  ok(enq.p_jumlah === 10 && enq.p_ids === null, "Serahkan: 10 event, Dea memilih sendiri (hanya event mendatang yang kolomnya kosong)");
  await p.waitForTimeout(600);
  ok(runs.length >= 1 && /^Bearer /.test(runs[0] || ""), "langsung memanggil Worker (Jalankan sekarang) dengan token login");
  await p.click(".aqApply");
  await p.waitForFunction(() => window.__calls.some((c) => c[0] === "event_lengkapi_terapkan"), null, { timeout: 5000 });
  const ap = await p.evaluate(() => window.__calls.find((c) => c[0] === "event_lengkapi_terapkan")[1]);
  ok(ap.p_id === "q1" && ap.p_kolom.slice().sort().join() === "organizer,price_label", "Isi yang dicentang: hanya kolom tercentang dikirim ke RPC");
  const cat = await p.evaluate(() => window.__catat);
  ok(cat.some((r) => r.kolom === "organizer" && r.diterima === true) && cat.some((r) => r.kolom === "ticket_url" && r.diterima === false), "Dea belajar: yang diisi = diterima, yang tidak dicentang = dibuang");
  ok(errs.length === 0, "tanpa galat JS" + (errs.length ? ": " + errs.join("; ") : ""));
  console.log(bad ? "\nAda yang gagal." : "\nSemua lolos."); await b.close(); process.exit(bad ? 1 : 0);
})();
