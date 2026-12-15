// Logika murni (tanpa jaringan) untuk push-kejadian: ubah baris database baru menjadi isi notifikasi. Diuji di tests/kejadian.test.js.
// Hanya data aman yang ditampilkan (judul event, alasan singkat, nama produk). Tidak ada email, nomor telepon, atau isi chat.
export const TABEL = ["events", "forum_reports", "artist_edits", "artist_reports", "tpl_orders", "word_violations"];

export function bersih(t, maks = 80) {
  const s = String(t ?? "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim();
  return s.length > maks ? s.slice(0, maks - 1) + "…" : s;
}

// -> {title, body, tag, buka} atau null (tidak perlu dikabari)
export function susun(tabel, rec) {
  if (!rec || typeof rec !== "object") return null;
  const id = String(rec.id ?? "").slice(0, 60);
  const tag = (k) => `kejadian-${k}-${id || Date.now()}`;
  switch (tabel) {
    case "events":
      if (rec.status !== "pending") return null;               // hanya pengajuan publik; event buatan admin tidak dikabari
      return { title: "Pengajuan event baru", body: bersih(rec.title) || "Ada pengajuan event menunggu pemeriksaan.", tag: tag("event"), buka: "review" };
    case "forum_reports":
      return { title: "Laporan komunitas baru", body: bersih(rec.reason) || "Ada kiriman atau balasan forum yang dilaporkan.", tag: tag("forum"), buka: "forum" };
    case "artist_edits":
      if (rec.status && rec.status !== "pending") return null;
      return { title: "Usulan artis baru", body: "Ada usulan perubahan data artis menunggu persetujuan.", tag: tag("artis"), buka: "artis" };
    case "artist_reports":
      if (rec.status && rec.status !== "open") return null;
      return { title: "Laporan artis baru", body: bersih(rec.reason) || "Ada laporan data artis dari pengunjung.", tag: tag("artislap"), buka: "artis" };
    case "tpl_orders": {
      const p = bersih(rec.product_name, 60), n = bersih(rec.buyer_name, 40);
      return { title: "Pesanan template baru", body: [n, p].filter(Boolean).join(" · ") || "Ada pesanan baru masuk.", tag: tag("pesanan"), buka: "pesanan" };
    }
    case "word_violations":
      return { title: "Kata terlarang terdeteksi", body: "Ada percobaan memakai kata terlarang. Buka Filter Kata untuk melihat.", tag: tag("kata"), buka: "kata" };
    default:
      return null;
  }
}
