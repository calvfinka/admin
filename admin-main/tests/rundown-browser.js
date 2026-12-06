/* node tests/rundown-browser.js  (butuh Playwright + Chromium) : uji tempel & blur pada kolom Rundown */
const { chromium } = require("playwright"), path = require("path"), fs = require("fs"), assert = require("assert");
const root = path.join(__dirname, "..");
const html = `<!doctype html><meta charset=utf-8><form id=fEv>
<input id=f_event_date type=date value=2026-12-05><input id=f_end_date type=date value=2026-12-06>
<textarea id=f_lineup></textarea>
<label class=f>Rundown<textarea id=f_rundown placeholder="x"></textarea></label><button type=submit id=go>Simpan</button></form>
<script src="file://${root}/js/rundown-core.js"></script><script src="file://${root}/js/admin-rundown.js"></script>`;
const SAMPLE = "DAY 1\n15.00\n\nOPEN GATE\n\n15.10\n\nPATRAS\n\nDay2\n15.00\nOPEN GATE";
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  const f = path.join(__dirname, ".rundown-harness.html"); fs.writeFileSync(f, html);
  await p.goto("file://" + f);
  const paste = (text) => p.evaluate((t) => { const ta = document.getElementById("f_rundown"); ta.focus();
    const dt = new DataTransfer(); dt.setData("text", t); ta.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); }, text);
  await paste(SAMPLE);
  let v = await p.inputValue("#f_rundown");
  assert.equal(v, "5 Des | 15:00 | Open Gate\n5 Des | 15:10 | Patras\n6 Des | 15:00 | Open Gate", "paste: " + v);
  assert.ok(await p.isVisible("#rundownInfo"), "info tampil");
  await p.click("#rundownInfo button");
  assert.equal(await p.inputValue("#f_rundown"), "", "kembalikan teks asli");
  // ketik manual lalu keluar kolom -> dirapikan
  await p.fill("#f_rundown", "DAY 1\n19.00\nTULUS");
  await p.evaluate(() => document.getElementById("f_rundown").blur());
  assert.equal(await p.inputValue("#f_rundown"), "5 Des | 19:00 | Tulus");
  // tempel format baku: tidak dicegat
  await p.fill("#f_rundown", "");
  await paste("5 Des | 14:00 | Open gate");
  assert.equal(await p.inputValue("#f_rundown"), "", "format baku dibiarkan browser (tidak dicegat)");
  // ganti tanggal mulai setelah tempel -> hari ikut berubah
  await p.fill("#f_rundown", ""); await paste("DAY 1\n15.00 Open gate");
  await p.fill("#f_event_date", "2026-12-12"); await p.dispatchEvent("#f_event_date", "change");
  assert.equal(await p.inputValue("#f_rundown"), "12 Des | 15:00 | Open gate");
  // submit merapikan teks mentah sebelum handler lain
  await p.fill("#f_rundown", "DAY 1\n20.00\nBand A");
  const hasil = await p.evaluate(() => new Promise((res) => { const fm = document.getElementById("fEv");
    fm.addEventListener("submit", (e) => { e.preventDefault(); res(document.getElementById("f_rundown").value); }); fm.requestSubmit(); }));
  assert.equal(hasil, "12 Des | 20:00 | Band A");
  assert.deepEqual(errs, [], errs.join("; "));
  fs.unlinkSync(f); await b.close(); console.log("ok     rundown di browser: tempel, ketik, kembalikan, ganti tanggal, submit");
})().catch((e) => { console.log("GAGAL  " + e.message); process.exit(1); });
