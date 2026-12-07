/* node tests/rundown.test.js  (tanpa dependensi) */
const assert = require("assert"), fs = require("fs"), path = require("path");
const R = require("../js/rundown-core.js");
let bad = 0; const t = (n, f) => { try { f(); console.log("ok     " + n); } catch (e) { bad++; console.log("GAGAL  " + n + "\n       " + e.message); } };
const root = path.join(__dirname, "..");

/* pemeriksaan yang sama dengan admin.js saat simpan */
const lolosAdmin = (teks) => teks.split(/\n/).map((x) => x.trim()).filter(Boolean).every((x) => {
  const p = x.split("|").map((y) => y.trim());
  return !(p.length < 3 || !p[0] || !/^\d{1,2}[.:]\d{2}(\s*[-–]\s*(\d{1,2}[.:]\d{2}|selesai))?$/i.test(p[1]) || !p.slice(2).join("|").trim());
});

const CONTOH = `DAY 1
15.00

OPEN GATE

15.10

PATRAS

16.05

MENTARI NOVEL

COWBOY FESTIVAL

17.05

GANGGA

18.25

BANDA NEIRA

19.35

LOMBA SIHIR

20.45

JKT48

21.45

DNA

15.00

Day2
OPEN GATE

15.10

MATTER HALO

16.05

FOR REVENGE

FESTIVAL

17.05

ARASH BUANA

18.20

TULUS

19.40

.FEAST

20.55

HINDIA

21.55

BRAVY`;
const O = { mulai: "2026-12-05", selesai: "2026-12-06" };

t("contoh Kalfin: 18 slot, hari 5 & 6 Des, lolos pemeriksaan admin.js", () => {
  const r = R.rapikan(CONTOH, O);
  assert.equal(r.slot.length, 18);
  assert.ok(lolosAdmin(r.teks));
  assert.equal(r.teks.split("\n")[0], "5 Des | 15:00 | Open Gate");
  assert.equal(r.teks.split("\n")[9], "6 Des | 15:00 | Open Gate");
  assert.equal(r.teks.split("\n")[17], "6 Des | 21:55 | Bravy");
});
t("jam yang tertinggal sebelum 'Day2' menjadi jam acara pertama hari 2", () => {
  const r = R.rapikan(CONTOH, O);
  assert.ok(r.teks.includes("5 Des | 21:45 | DNA\n6 Des | 15:00 | Open Gate"));
});
t("huruf besar semua -> Title Case; singkatan/angka tetap; kata umum pendek ikut Title Case", () => {
  const r = R.rapikan(CONTOH, O).teks;
  assert.ok(r.includes("| JKT48") && r.includes("| DNA") && r.includes("| .Feast") && r.includes("| For Revenge"));
});
t("ejaan di kolom Line-up didahulukan", () => {
  const r = R.rapikan("DAY 1\n19.00\nLOMBA SIHIR\n20.00\nDNA", { mulai: "2026-12-05", lineup: "Lomba Sihir, .Feast, DNA" });
  assert.ok(r.teks.includes("| Lomba Sihir") && r.teks.includes("| DNA"));
});
t("dua nama pada jam sama: dipisah jadi baris sendiri + peringatan", () => {
  const r = R.rapikan(CONTOH, O);
  assert.equal(r.peringatan.length, 2);
  assert.ok(/16:05/.test(r.peringatan[0]));
});
t("tanpa tanggal mulai: 'Hari 1', 'Hari 2' + peringatan, tetap lolos", () => {
  const r = R.rapikan(CONTOH, {});
  assert.ok(r.teks.startsWith("Hari 1 | 15:00 | Open Gate") && r.teks.includes("Hari 2 | 15:00 | Open Gate"));
  assert.ok(lolosAdmin(r.teks) && r.peringatan.some((w) => /Tanggal mulai belum diisi/.test(w)));
});
t("jam dan acara satu baris: '14.00 Open gate', '19:30 - JKT48', '20.00-21.00 Band A'", () => {
  const r = R.rapikan("DAY 1\n14.00 Open gate\n19:30 - JKT48\n20.00-21.00 Band A\n21.30 – selesai Closing", O);
  assert.deepEqual(r.slot.map((s) => s.jam + "|" + s.acara), ["14:00|Open gate", "19:30|JKT48", "20:00 - 21:00|Band A", "21:30 - selesai|Closing"]);
  assert.ok(lolosAdmin(r.teks));
});
t("acara lalu jam di belakang: 'Open gate (14.00)'", () => {
  const r = R.rapikan("Sabtu, 5 Desember\nOpen gate (14.00)\nHeadliner 21.30", O);
  assert.deepEqual(r.slot.map((s) => s.hari + "|" + s.jam + "|" + s.acara), ["5 Des|14:00|Open gate", "5 Des|21:30|Headliner"]);
});
t("judul hari bertanggal: 'Day 1 - 5 Desember 2026' dan 'Hari ke-2 (6 Des)'", () => {
  const r = R.rapikan("Day 1 - 5 Desember 2026\n15.00 Open gate\nHari ke-2 (6 Des)\n15.00 Open gate", {});
  assert.deepEqual(r.slot.map((s) => s.hari), ["5 Des", "6 Des"]);
});
t("tanggal polos jadi pemisah hari", () => {
  const r = R.rapikan("5 Des\n15.00 Open gate\n6 Des\n15.00 Open gate", {});
  assert.deepEqual(r.slot.map((s) => s.hari), ["5 Des", "6 Des"]);
});
t("tanpa judul hari: semua masuk hari pertama (tanggal mulai)", () => {
  const r = R.rapikan("15.00\nOpen gate\n16.00\nBand A", { mulai: "2026-12-05" });
  assert.deepEqual(r.slot.map((s) => s.hari), ["5 Des", "5 Des"]);
});
t("format baku tidak diubah (hanya spasi dirapikan)", () => {
  const baku = "5 Des|14:00|Open gate\n5 Des | 19:30 |  JKT48";
  const r = R.rapikan(baku, O);
  assert.equal(r.teks, "5 Des | 14:00 | Open gate\n5 Des | 19:30 | JKT48");
  assert.ok(R.sudahBaku(baku));
});
t("baris tanpa jam & jam tanpa acara: dilewati dengan peringatan, tidak menggagalkan", () => {
  const r = R.rapikan("Catatan penting\nDAY 1\n15.00\n16.00\nBand A\n17.00", O);
  assert.deepEqual(r.slot.map((s) => s.jam), ["16:00"]);
  assert.equal(r.peringatan.length, 3);
});
t("jam tidak masuk akal (25.99) dianggap teks, bukan jam", () => {
  assert.equal(R.jamBaku(25, 99), null);
  assert.equal(R.rapikan("DAY 1\n25.99\nBand A", O).slot.length, 0);
});
t("Windows (CRLF), spasi ganda, nama berisi '|' tidak merusak kolom", () => {
  const r = R.rapikan("DAY 1\r\n15.00\r\n  Band   A  \r\n", O);
  assert.equal(r.teks, "5 Des | 15:00 | Band A");
});
t("kosong -> kosong", () => { assert.equal(R.rapikan("  \n ", O).teks, ""); assert.equal(R.rapikan(null, O).slot.length, 0); });
t("hari lebih banyak dari rentang tanggal: ada peringatan", () => {
  const r = R.rapikan(CONTOH, { mulai: "2026-12-05", selesai: "2026-12-05" });
  assert.ok(r.peringatan.some((w) => /hanya 1 hari/.test(w)));
});
t("lintas bulan: hari ke-2 dari 31 Des = 1 Jan", () => {
  const r = R.rapikan("DAY 1\n20.00 A\nDAY 2\n20.00 B", { mulai: "2026-12-31" });
  assert.deepEqual(r.slot.map((s) => s.hari), ["31 Des", "1 Jan"]);
});
t("terpasang: index.html memuat rundown-core sebelum admin-rundown, dan admin.js tetap memeriksa format baku", () => {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const a = html.indexOf("js/rundown-core.js"), b = html.indexOf("js/admin-rundown.js");
  assert.ok(a > 0 && b > a, "urutan skrip salah / tidak terpasang");
  assert.ok(html.indexOf("js/admin.js") < b, "admin-rundown harus dimuat setelah admin.js");
  const src = fs.readFileSync(path.join(root, "js/admin.js"), "utf8");
  assert.ok(src.includes("Rundown baris ") && src.includes("Format: Hari | Jam | Acara"), "pemeriksaan di admin.js berubah");
});
console.log(bad ? "\n" + bad + " tes GAGAL." : "\nSemua lolos.");
process.exit(bad ? 1 : 0);
