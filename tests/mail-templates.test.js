/* Uji templat email ke penyelenggara: node tests/mail-templates.test.js */
const T = require("../js/mail-templates.js");
let bad = 0; const ok = (c, m) => { console.log((c ? "ok     " : "GAGAL  ") + m); if (!c) bad++; };
const ev = { id: "1", title: "Jogjajanan 2027", category: "konser", venue: "Lapangan Pancasila, Yogyakarta", event_date: "2027-05-22", end_date: "2027-05-22",
  organizer: "KEMSP", source_ig: "https://instagram.com/jogjajanan/", ticket_url: "https://www.yesplis.com/event/jogjajanan2027", cities: { name: "Yogyakarta" } };
ok(T.list.length >= 3 && T.list.every((t) => t.id && t.label), "ada minimal 3 templat berlabel");
T.list.forEach((t) => {
  const m = T.build(t.id, ev);
  ok(m.subject.length > 0 && m.subject.length <= 150 && m.subject.includes("Jogjajanan 2027"), t.id + ": subjek memuat nama event, ≤150");
  ok(m.text.length <= 5000 && m.text.startsWith("Yth. Tim KEMSP,"), t.id + ": sapaan ke penyelenggara");
  ok(!/undefined|null|NaN|\{|\}/.test(m.subject + m.text), t.id + ": tanpa sisa placeholder");
  ok(m.text.includes("info@gowithdme.com"), t.id + ": ada tanda tangan");
});
ok(T.tgl("2027-05-22", "2027-05-22") === "22 Mei 2027", "tanggal satu hari");
ok(T.tgl("2027-05-28", "2027-05-30") === "28–30 Mei 2027", "rentang satu bulan");
ok(T.tgl("2026-12-30", "2027-01-02") === "30 Desember 2026 – 2 Januari 2027", "rentang lintas tahun");
ok(T.lokasi(ev) === "Lapangan Pancasila, Yogyakarta", "kota tidak diulang bila sudah ada di tempat");
ok(T.lokasi({ venue: "NICE PIK 2", cities: { name: "Tangerang" } }) === "NICE PIK 2, Tangerang", "tempat + kota");
ok(T.lokasi({ category: "naikgunung", mountain: "Gunung Prau", venue: "Basecamp Patak Banteng", cities: { name: "Wonosobo" } }) === "Gunung Prau, Wonosobo", "pendakian memakai nama gunung");
ok(T.ig(ev) === "@jogjajanan", "IG dari URL jadi @nama");
const kosong = T.build("izin", { title: "Acara X", event_date: "2027-01-05" });
ok(kosong.text.startsWith("Yth. Panitia Acara X,") && !/Penyelenggara\s*:/.test(kosong.text), "data minim tetap rapi");
ok(T.build("tidak-ada", ev) === null, "templat tak dikenal -> null");
console.log(bad ? "\n" + bad + " GAGAL" : "\nSemua pemeriksaan lolos."); process.exit(bad ? 1 : 0);
