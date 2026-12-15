// Logika murni (tanpa jaringan) untuk push-kejadian: ubah baris database baru menjadi isi notifikasi. Diuji di tests/kejadian.test.js.
// Hanya data aman yang ditampilkan: judul event, alasan singkat, nama produk, nama panggilan publik, kota perkiraan, nama artis.
// Tidak pernah: email, nomor telepon, alamat IP, atau isi chat pengguna. (Obrolan antar-admin hanya tampil sebagai cuplikan pendek, hanya ke Pemilik.)
export const TABEL = ["events", "forum_reports", "artist_edits", "artist_reports", "tpl_orders", "word_violations",
  "profiles", "login_logs", "artist_history", "artist_photo_queue", "admin_chat_messages"];

export function bersih(t, maks = 80) {
  const s = String(t ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim();
  return s.length > maks ? s.slice(0, maks - 1) + "\u2026" : s;
}

// Nama kolom artis -> label ramah
const KOLOM = { bio: "Bio", foto: "Foto", status: "Status", genre: "Genre", asal: "Asal", origin: "Asal", label: "Label", instagram: "Instagram", website: "Situs", nama: "Nama", name: "Nama" };
const kolom = (f) => KOLOM[String(f || "").toLowerCase()] || bersih(String(f || "").replace(/_/g, " "), 24);

// -> {title, body, tag, buka, kind, urgent} atau null (tidak perlu dikabari)
export function susun(tabel, rec) {
  if (!rec || typeof rec !== "object") return null;
  const id = String(rec.id ?? "").slice(0, 60);
  const tag = (k, kunci = id) => `kejadian-${k}-${kunci || Date.now()}`;
  switch (tabel) {
    case "events":
      if (rec.status !== "pending") return null;               // hanya pengajuan publik; event buatan admin tidak dikabari
      return { kind: "event", title: "\uD83D\uDCC5 Pengajuan event baru", body: bersih(rec.title) || "Ada pengajuan event menunggu pemeriksaan.", tag: tag("event"), buka: "review" };
    case "forum_reports":
      return { kind: "forum", title: "\uD83D\uDEA9 Laporan komunitas baru", body: bersih(rec.reason) || "Ada kiriman atau balasan forum yang dilaporkan.", tag: tag("forum"), buka: "forum", urgent: true };
    case "artist_edits":
      if (rec.status && rec.status !== "pending") return null;
      return { kind: "artis", title: "\u270F\uFE0F Usulan artis baru", body: "Ada usulan perubahan data artis menunggu persetujuan.", tag: tag("artis"), buka: "artis" };
    case "artist_reports":
      if (rec.status && rec.status !== "open") return null;
      return { kind: "artis", title: "\uD83D\uDEA9 Laporan artis baru", body: bersih(rec.reason) || "Ada laporan data artis dari pengunjung.", tag: tag("artislap"), buka: "artis" };
    case "tpl_orders": {
      const p = bersih(rec.product_name, 60), n = bersih(rec.buyer_name, 40);
      return { kind: "pesanan", title: "\uD83D\uDECD\uFE0F Pesanan template baru", body: [n, p].filter(Boolean).join(" \u00B7 ") || "Ada pesanan baru masuk.", tag: tag("pesanan"), buka: "pesanan", urgent: true };
    }
    case "word_violations":
      return { kind: "kata", title: "\u26D4 Kata terlarang terdeteksi", body: "Ada percobaan memakai kata terlarang. Buka Filter Kata untuk melihat.", tag: tag("kata"), buka: "kata" };
    case "profiles": {
      const n = bersih(rec.nickname, 40);
      return { kind: "daftar", title: "\uD83D\uDC4B Pendaftar baru", body: n ? `${n} baru bergabung di GoWithDME.` : "Ada pengguna baru bergabung di GoWithDME.", tag: tag("daftar"), buka: "dash" };
    }
    case "login_logs": {
      const n = bersih(rec.nama, 40) || "Seorang pengguna", k = bersih(rec.kota, 40), d = bersih(rec.perangkat, 30);
      const lokasi = [k, d].filter(Boolean).join(" \u00B7 ");
      if (rec.flagged === true) return { kind: "login", title: "\u26A0\uFE0F Login mencurigakan", body: `${n} masuk dari tempat/perangkat tak biasa.` + (lokasi ? `\n${lokasi}` : ""), tag: tag("login"), buka: "dash", urgent: true };
      return { kind: "login", title: "\uD83D\uDD11 Login baru", body: `${n} baru masuk.` + (lokasi ? `\n${lokasi}` : ""), tag: tag("login"), buka: "dash" };
    }
    case "artist_history": {
      if (rec.edited_by_nama === "Team GoWithDME") return null;  // perubahan oleh tim sendiri tidak perlu dikabari
      const a = bersih(rec.artis, 50) || "Seorang artis";
      return { kind: "artis", title: "\uD83C\uDFA4 Data artis diubah", body: `${a}\n${kolom(rec.field)} diperbarui${rec.edited_by_nama ? " oleh " + bersih(rec.edited_by_nama, 30) : ""}.`, tag: tag("artisubah", String(rec.artist_id || id)), buka: "artis" };
    }
    case "artist_photo_queue":
      if (rec.status && rec.status !== "pending") return null;
      return { kind: "artis", title: "\uD83D\uDCF7 Foto artis menunggu", body: `${bersih(rec.artis, 50) || "Seorang artis"}\nAda foto baru dari pengunjung untuk diperiksa.`, tag: tag("artisfoto"), buka: "artis" };
    case "admin_chat_messages": {
      const n = bersih(rec.nama, 30) || "Admin", isi = bersih(rec.isi, 110);
      return { kind: "chat", title: `\uD83D\uDCAC ${n}`, body: isi || "Mengirim pesan di Obrolan Admin.", tag: "kejadian-chat", buka: "chat", urgent: true };
    }
    default:
      return null;
  }
}
