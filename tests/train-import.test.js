/* Jalankan: node tests/train-import.test.js. Logika murni impor chat Pelatihan (js/train-import.js). Tanpa dependensi. */
const assert = require("assert");
const T = require("../js/train-import.js");
let n = 0;
const t = (name, fn) => { try { fn(); n++; console.log("ok  " + name); } catch (e) { console.error("GAGAL " + name + "\n  " + e.message); process.exitCode = 1; } };

const ANDROID = [
  "12/31/23, 10:15 PM - Messages and calls are end-to-end encrypted. No one outside of this chat can read them.",
  "12/31/23, 10:15 PM - Kalfin Agus: Halo, rekomendasi gunung buat pemula dong. Hubungi aku di 0812-3456-7890 atau kalfin@mail.com",
  "12/31/23, 10:16 PM - Meta AI: Untuk pemula, coba Gunung Andong atau Prau.",
  "Jalurnya landai, sekitar 3 jam. Info: https://contoh.com/andong?x=1",
  "Bawa jaket ya, Kalfin.",
  "12/31/23, 10:17 PM - Kalfin Agus: <Media omitted>",
  "12/31/23, 10:18 PM - Kalfin Agus: Oke makasih",
  "12/31/23, 10:18 PM - Kalfin Agus: terus tiketnya berapa?",
  "12/31/23, 10:19 PM - Meta AI: Harga tiket biasanya di bawah Rp 50.000 per orang, cek loket resmi dulu ya.",
].join("\n");

t("baca: format Android, pesan multi-baris, sistem dan media dibuang, AI terdeteksi", () => {
  const p = T.baca(ANDROID);
  assert.strictEqual(p.format, "whatsapp");
  assert.strictEqual(p.ai, "Meta AI");
  assert.strictEqual(p.entries.length, 6);
  assert.ok(p.entries[1].text.includes("Bawa jaket ya, Kalfin."));
  assert.deepStrictEqual(p.senders.map(s => s.name).sort(), ["Kalfin Agus", "Meta AI"]);
});
t("baca: format iOS dengan kurung siku dan spasi sempit sebelum PM", () => {
  const p = T.baca("[31/12/23 22.15.10] Budi: tanya dong\n[31/12/23 22.15.40] Meta AI: jawaban lengkap di sini ya");
  assert.strictEqual(p.entries.length, 2);
  assert.strictEqual(p.ai, "Meta AI");
  const q = T.baca("\u200e[12/31/23, 10:15:10\u202fPM] Budi: hai\n[12/31/23, 10:15:40\u202fPM] Meta AI: halo juga");
  assert.strictEqual(q.entries.length, 2);
});
t("baca: pesan biasa yang memuat kata 'left' tidak dianggap sistem", () => {
  const p = T.baca("12/31/23, 10:15 PM - Budi: I left my bag at the hut\n12/31/23, 10:16 PM - Meta AI: Semoga ketemu ya, coba hubungi basecamp.");
  assert.strictEqual(p.entries.length, 2);
});
t("baca: tanpa cap waktu -> format label Saya / Meta AI", () => {
  const p = T.baca("Saya: apa kabar?\nMeta AI: baik, ada yang bisa dibantu hari ini?\nSaya: cuaca?\nMeta AI: cek BMKG ya.");
  assert.strictEqual(p.format, "label");
  assert.strictEqual(p.entries.length, 4);
  assert.strictEqual(p.ai, "Meta AI");
});
t("bersihkan: tautan, email, telepon, angka panjang, nama, @mention", () => {
  const r = T.bersihkan("Halo Kalfin! Telp +62 812-3456-7890, 081234567890, mail a.b@x.co.id, https://x.com/a?b=1 www.y.com/z NIK 3374010101010001 @budi_77", ["Kalfin"]);
  assert.strictEqual(r.text, "Halo [nama]! Telp [telepon], [telepon], mail [email], [tautan] [tautan] NIK [angka] [nama]");
  assert.deepStrictEqual(r.c, { tautan: 2, email: 1, telepon: 2, angka: 1, nama: 2 });
});
t("bersihkan: nama hanya kata utuh dan tak peka huruf besar; harga Rp tidak ikut", () => {
  const r = T.bersihkan("kalfinawati pergi, KALFIN ikut. Tiket Rp 50.000 dan 3 jam", ["Kalfin"]);
  assert.strictEqual(r.text, "kalfinawati pergi, [nama] ikut. Tiket Rp 50.000 dan 3 jam");
});
t("daftarNama: pecah koma dan bagian nama, buang yang < 3 huruf, tanpa dobel", () => {
  assert.deepStrictEqual(T.daftarNama("Kalfin Agus, Di, kalfin"), ["Kalfin Agus", "Kalfin", "Agus"]);
  assert.strictEqual(T.nameDefault([{ name: "Kalfin Agus" }, { name: "Meta AI" }], "Meta AI"), "Kalfin Agus");
});
t("susun: pasangan benar, pesan beruntun digabung, data pribadi hilang dari hasil", () => {
  const p = T.baca(ANDROID), names = T.daftarNama(T.nameDefault(p.senders, p.ai));
  const r = T.susun(p, { names });
  assert.strictEqual(r.pairs.length, 2);
  assert.strictEqual(r.pairs[0].p, "Halo, rekomendasi gunung buat pemula dong. Hubungi aku di [telepon] atau [email]");
  assert.ok(r.pairs[0].a.includes("[tautan]") && r.pairs[0].a.includes("Bawa jaket ya, [nama]."));
  assert.strictEqual(r.pairs[1].p, "Oke makasih\nterus tiketnya berapa?");
  const all = JSON.stringify(r.pairs);
  assert.ok(!/0812|kalfin@|contoh\.com|Kalfin/i.test(all));
});
t("susun: jawaban pendek, dobel, kebanyakan, dan batas maks dihitung", () => {
  const e = [];
  for (let i = 0; i < 5; i++) { e.push({ sender: "U", text: "pertanyaan nomor " + i }); e.push({ sender: "Meta AI", text: "jawaban panjang yang cukup untuk nomor " + i }); }
  e.push({ sender: "U", text: "pendek?" }); e.push({ sender: "Meta AI", text: "ya" });
  e.push({ sender: "U", text: "x".repeat(4001) }); e.push({ sender: "Meta AI", text: "jawaban panjang yang cukup" });
  e.push({ sender: "U", text: "pertanyaan nomor 0" }); e.push({ sender: "Meta AI", text: "jawaban panjang yang cukup untuk nomor 0" });
  const r = T.susun({ entries: e, ai: "Meta AI" }, { maks: 3 });
  assert.strictEqual(r.pairs.length, 3);
  assert.strictEqual(r.stat.pendek, 1);
  assert.strictEqual(r.stat.panjang, 1);
  assert.strictEqual(r.stat.dobel, 1);
  assert.strictEqual(r.stat.terpotongMaks, 2);
});
t("susun: AI yang bicara duluan tanpa pertanyaan tidak jadi pasangan; tanpa AI tidak ada pasangan", () => {
  const e = [{ sender: "Meta AI", text: "selamat datang di layanan kami hari ini" }, { sender: "U", text: "halo" }, { sender: "Meta AI", text: "halo juga, ada yang bisa dibantu?" }];
  assert.strictEqual(T.susun({ entries: e, ai: "Meta AI" }).pairs.length, 1);
  assert.strictEqual(T.susun({ entries: e, ai: "" }).pairs.length, 0);
});
t("susun: pertanyaan yang tinggal tautan saja dibuang", () => {
  const e = [{ sender: "U", text: "https://x.com/a" }, { sender: "Meta AI", text: "itu tautan ke sebuah situs, saya tidak bisa membukanya" }];
  const r = T.susun({ entries: e, ai: "Meta AI" });
  assert.strictEqual(r.pairs.length, 0); assert.strictEqual(r.stat.tanyaKosong, 1);
});
t("kinerja: file ~5 MB terbaca dan dipasangkan cepat", () => {
  const lines = [];
  for (let i = 0; i < 14000; i++) {
    lines.push("12/31/23, 10:15 PM - Kalfin Agus: pertanyaan nomor " + i + " tentang jalur pendakian dan perlengkapan yang perlu dibawa");
    lines.push("12/31/23, 10:16 PM - Meta AI: jawaban nomor " + i + " yang cukup panjang berisi saran perlengkapan, jalur, dan waktu terbaik untuk mendaki gunung itu.");
  }
  const raw = lines.join("\n"); assert.ok(raw.length > 3.5e6);
  const t0 = Date.now(), p = T.baca(raw), r = T.susun(p, { names: ["Kalfin"], maks: 1000 });
  assert.strictEqual(p.entries.length, 28000); assert.strictEqual(r.pairs.length, 1000);
  assert.ok(Date.now() - t0 < 5000, "terlalu lambat: " + (Date.now() - t0) + " md");
});
console.log(n + " tes lulus");
