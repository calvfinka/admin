/* Uji pemilih templat + event di menu Email: node tests/mail-picker.test.js
   Perilaku penuh (urutan, pencarian, isi otomatis, ref) diuji di browser; di sini penjaga statis supaya tidak mundur lagi. */
const fs = require("fs");
let bad = 0; const ok = (c, m) => { console.log((c ? "ok     " : "GAGAL  ") + m); if (!c) bad++; };
const js = fs.readFileSync("js/admin-mail.js", "utf8"), css = fs.readFileSync("css/admin-mail.css", "utf8"), html = fs.readFileSync("index.html", "utf8");
ok(!/<select data-f=\\?"(tpl|ev)\\?"/.test(js), "templat dan event bukan dropdown lagi (sulit dicari di HP)");
ok(/data-tp/.test(js) && /data-evfind/.test(js) && /type="search" data-f="evq"/.test(js), "templat berupa tombol dan event punya kolom cari");
ok(/select\("id,title,category,venue,mountain,event_date,end_date,organizer,source_ig,ticket_url,status,cities\(name\)"\)/.test(js) && !/select\("\*,cities\(name\)"\)\.order\("event_date",\{ascending:false\}\)\.limit\(300\)/.test(js), "event diambil dengan kolom seperlunya (tanpa deskripsi/rundown), bukan 300 baris terjauh");
ok(/function urut\(/.test(js) && /lewat\(/.test(js), "urutan: berlangsung/terdekat dulu, yang lewat di bawah");
ok(/ref:\(selTpl&&selEv\?selEv\.id:null\)/.test(js), "kiriman dari templat membawa ref event ke riwayat");
ok(/ask\("Ganti isi pesan\?"/.test(js), "tulisan sendiri tidak ditimpa templat tanpa bertanya");
ok(!/innerHTML\s*[+]?=\s*[^;]*(e\.title|selEv)/.test(js), "judul event tidak disisipkan lewat innerHTML (aman dari XSS)");
["ml-tps", "ml-tp", "ml-evres", "ml-ev", "ml-evpick", "ml-step"].forEach((c) => ok(css.includes("." + c), "css memuat ." + c));
const v = (re) => (html.match(re) || [])[1];
ok(v(/js\/admin-mail\.js\?v=(\d+)/) >= "7" && v(/css\/admin-mail\.css\?v=(\d+)/) >= "4", "versi js/css dinaikkan di index.html (cache baru terpakai)");
console.log(bad ? "\n" + bad + " GAGAL" : "\nSemua pemeriksaan lolos."); process.exit(bad ? 1 : 0);
