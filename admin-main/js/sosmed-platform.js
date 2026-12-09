/* Preset platform Generator Sosmed (data murni, bisa diuji di Node).
   Ukuran dan zona aman DICEK 9 Des 2026 dari panduan pihak ketiga yang saling cocok. Meta dan TikTok TIDAK menerbitkan satu angka resmi
   untuk posting biasa (organik), jadi zona aman = perkiraan konservatif. Periksa ulang bila tampilan aplikasi berubah.
   zona = area (px, pada kanvas penuh) yang bisa tertutup tampilan aplikasi: atas/bawah/kiri/kanan. */
(function (root, factory) { if (typeof module === "object" && module.exports) module.exports = factory(); else root.SOSMED_PLATFORM = factory(); })(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var Z0 = { atas: 0, bawah: 0, kiri: 0, kanan: 0 };
  var P = {
    dicek: "2026-12-09",
    instagram: {
      nama: "Instagram", tagarMaks: 5, caption: "instagram",
      ukuran: [
        { id: "feed", label: "Feed 4:5", w: 1080, h: 1350, zona: Z0, catatan: "Ukuran utama feed. Grid profil memotong ke 3:4, jadi isi penting dijaga ±34px dari tepi kiri/kanan." },
        { id: "feed34", label: "Feed 3:4", w: 1080, h: 1440, zona: Z0, catatan: "Rasio baru yang sama dengan pratinjau grid profil." },
        { id: "kotak", label: "Kotak 1:1", w: 1080, h: 1080, zona: Z0, catatan: "Aman di mana saja, tetapi grid profil memotong sisi atas dan bawahnya." },
        { id: "story", label: "Story / Reels 9:16", w: 1080, h: 1920, zona: { atas: 250, bawah: 250, kiri: 48, kanan: 48 }, catatan: "Sekitar 250px atas dan bawah bisa tertutup tampilan aplikasi." }
      ]
    },
    tiktok: {
      nama: "TikTok", tagarMaks: 5, caption: "tiktok",
      ukuran: [
        { id: "foto", label: "Foto 9:16 (Photo Mode)", w: 1080, h: 1920, zona: { atas: 250, bawah: 320, kiri: 60, kanan: 180 }, catatan: "Keterangan di bawah dan tombol di kanan menutupi layar. Angka zona aman TikTok untuk posting biasa tidak dipublikasikan (perkiraan konservatif)." }
      ]
    },
    facebook: {
      nama: "Facebook", tagarMaks: 3, caption: "facebook",
      ukuran: [
        { id: "feed", label: "Feed 4:5", w: 1080, h: 1350, zona: Z0, catatan: "Ukuran foto posting yang paling disarankan di ponsel." },
        { id: "kotak", label: "Kotak 1:1", w: 1080, h: 1080, zona: Z0, catatan: "Aman di desktop dan ponsel." },
        { id: "lanskap", label: "Lanskap 1.91:1", w: 1200, h: 630, zona: Z0, catatan: "Ukuran pratinjau tautan/gambar bagikan (1200×630)." },
        { id: "story", label: "Story 9:16", w: 1080, h: 1920, zona: { atas: 250, bawah: 250, kiri: 48, kanan: 48 }, catatan: "Sama seperti Story Instagram." }
      ]
    }
  };
  function daftar() { return ["instagram", "tiktok", "facebook"]; }
  function ukuran(platform, id) {
    var pl = P[platform] || P.instagram, u = pl.ukuran, i;
    for (i = 0; i < u.length; i++) if (u[i].id === id) return u[i];
    return u[0];
  }
  return { data: P, daftar: daftar, ukuran: ukuran, ZONA_KOSONG: Z0 };
});
