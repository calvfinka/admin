# HANDOFF: Generator Sosmed (GoWithDME Admin)

Serah-terima untuk sesi berikutnya. Diperbarui 9 Des 2026 (iterasi 2: desain dirombak jadi gaya berita, preset platform, artis bertingkat, caption per platform).

## 1. Status

Halaman `sosmed.html` (menu "Generator Sosmed" di sidebar) membuat gambar dari satu event: **poster + judul + satu paragraf berita**.
Tanggal, jam, lokasi, dan tiket ada DI DALAM kalimat berita (bagian penting ditebalkan dengan penanda `**...**`). Tidak ada kartu atau baris lokasi terpisah (permintaan pemilik: informasi berita saja, lokasi sudah masuk ke berita).
Kredit footer: `gowithdme.com` kiri bawah, `info@gowithdme.com` kanan bawah (bisa diubah/ditukar).

| Hal | Status |
|---|---|
| Platform: Instagram, TikTok, Facebook, dengan ukuran + zona aman | Jadi |
| Desain: Berita (default), Poster Penuh, Koran | Jadi |
| Berita 5W otomatis (lengkap/ringkas/dari deskripsi) + Hook + Ajakan | Jadi |
| Line-up bertingkat otomatis (headliner/utama/pendukung), opsional di gambar | Jadi |
| Caption per platform (IG maks 5 tagar, TikTok singkat, Facebook naratif + tautan) | Jadi |
| Supabase (hanya baca, sesi login panel yang sama) | Jadi, **belum diuji dengan login/event asli** |
| Unduh PNG/JPG, Bagikan (Web Share) | Jadi, **Bagikan belum diuji di HP asli** |
| Uji | `node tests/sosmed-core.test.js` = 36 lolos; render visual lewat `tests/sosmed-render.py` |

Belum diuji: iOS Safari / Chrome Android asli, poster asli dari Supabase Storage (CORS), event nyata. Semua uji visual memakai Chromium tanpa kepala, data tiruan, dan font cadangan (Google Fonts diblokir di sandbox, jadi huruf asli Bricolage/Plus Jakarta sedikit beda ukuran).

## 2. Peta berkas (semua di akar repo `admin-main/`)

| Berkas | Isi |
|---|---|
| `sosmed.html` | Halaman + CSS inline (mobile-first, pratinjau menempel di atas). Urutan skrip penting: core, platform, draw, templates, sosmed |
| `js/sosmed-core.js` | **Murni, tanpa DOM, diuji Node.** Berita 5W, pengelompokan artis, caption/tagar per platform, skor poin (sisa dari versi 1), tanggal terstruktur |
| `js/sosmed-platform.js` | Data murni: ukuran + zona aman per platform, tanggal pengecekan |
| `js/sosmed-draw.js` | Pembantu kanvas: tema warna, teks berita dengan **tebal**, line-up bertingkat, poster (utuh/penuh), gradien, footer |
| `js/sosmed-templates.js` | Desain: `berita`, `penuh`, `koran` + tata letak lanskap. Registri `SOSMED_TPL.daftar` |
| `js/sosmed.js` | UI, state `st`, Supabase, ekspor. Pengait uji `window.SOSMED_UI` (jangan dihapus) |
| `tests/sosmed-core.test.js` | 36 uji logika |
| `tests/sosmed-render.py` | Render PNG (Playwright). `--help` menjelaskan opsi |
| `index.html`, `css/admin-polish.css` | Tautan sidebar "Generator Sosmed" (sudah terpasang) |

Catatan struktur repo pemilik: akar repo = folder berisi `index.html`, `CNAME`, `sosmed.html`. Ada juga folder `admin/` (salinan lama bersarang) dan `repo-lain/`; jangan diedit untuk fitur ini.

## 3. Alur data

```
Supabase events(+cities) -> SOSMED.susun(e, {today,kota}, 4, platform)
   -> penanda, tagline[] (Berita lengkap/ringkas/Dari deskripsi/Hook/Ajakan), caption, tgl terstruktur
isi(e) mengisi form -> model() -> SOSMED_TPL.render(desain, g, {w,h}, model, zona) di <canvas id="cv">
model = {img, fit, kick, head, tag(dengan **), lineup (satu baris = satu tingkat), lineupOn, fl, fr, logo, logoOn, th}
```
Preferensi: `localStorage` kunci `gwm_sosmed_pref_v2` (platform, ukuran, desain, tema, fit, zona, footer, logo, ext). Naikkan versi kunci bila skema berubah. Bermigrasi dari v1 (`fmt`).

## 4. Algoritma

- **Berita 5W** (`beritaTeks(e, ctx, "lengkap"|"ringkas")`): kalimat 1 = headliner (atau "Acara ini") + kerja ("akan tampil/hadir") + tanggal + jam + lokasi; kalimat 2 = "Turut meramaikan ..." atau "Penampil per hari" dari Rundown; kalimat 3 = tiket (gratis / segera diumumkan / online / harga). Naik gunung: gunung (mdpl), jadwal, durasi, level, kuota, WhatsApp. Kolom event dipakai apa adanya; data kosong/"menyusul"/TBA dilewati.
- **Artis bertingkat** (`kelompokLineup(e)`): sumber berurutan (a) penanda eksplisit `Headliner: A, B | Guest Star: C | Supporting: D` (juga `Bintang Utama`, `Pendukung`, dst.), (b) urutan tampil di Rundown (dipakai bila cocok >= 60% nama; makin malam = makin besar), (c) urutan isian. Ukuran tingkat `ukuranTingkat(n)`: n<=3 satu tingkat; 6 -> 2/4; 12 -> 3/4/5; 22 -> 4/9/9. Tidak ada data popularitas di database `artists` (hanya nama, genre, kota asal), jadi nama TIDAK ditebak.
- **Format kolom panel**: Line-up dipisah **koma** (`&` dan `x` bukan pemisah). Rundown `Hari | Jam | Acara`; slot open gate/closing dll. dibuang dari penampil (`BUKAN_ACARA`).
- **Caption**: `caption(e, ctx, tag, platform)`; `tagar(e, ctx, platform)` batas `TAGAR_MAKS` (instagram 5, tiktok 5, facebook 3), urutan prioritas: gowithdme, kategori, kota, headliner, dst.
- **Skor poin** (`kandidat/pilih`) masih ada di core dan teruji, tetapi UI versi 2 tidak lagi menampilkannya (desain sekarang hanya berita). Bisa dipakai lagi untuk desain berbasis kartu.

## 5. Penggambar (ringkas)

- Setiap desain: `render(g, f, m, z)`; `z` = zona aman (px) yang diterapkan sebagai margin teks dan batas bawah footer.
- Berita: poster atas (rasio mencoba 62% ke 38%; Story 66% ke 42%), kecilkan huruf sampai 84% sebelum memendekkan poster. Poster Penuh: selalu `cover`, gradien pekat di bawah teks. Koran: warna krem tetap, poster berbingkai fleksibel. Lanskap (W>H): poster kiri 40%, berita kanan.
- Pantangan: tanpa `ctx.filter` (iOS Safari), `wrap()` hanya memecah di spasi biasa (NBSP menjaga nama artis utuh), tanpa `localStorage` selain pref, kanvas harus bebas CORS untuk ekspor.

## 6. Spesifikasi platform (dicek 9 Des 2026, sumber pihak ketiga yang saling cocok; BUKAN dokumen resmi)

| Platform | Ukuran | Zona aman dipakai |
|---|---|---|
| Instagram Feed | 1080x1350 (4:5), 1080x1440 (3:4, cocok grid profil), 1080x1080 | tidak ada; grid memotong ke 3:4 jadi isi penting jauh dari tepi |
| Instagram Story/Reels | 1080x1920 | atas 250, bawah 250, kiri/kanan 48 |
| TikTok Foto | 1080x1920 | atas 250, bawah 320, kiri 60, kanan 180 (perkiraan konservatif; angka resmi untuk posting biasa tidak dipublikasikan, sumber berbeda-beda) |
| Facebook | Feed 1080x1350, Kotak 1080x1080, Lanskap 1200x630, Story 1080x1920 | Story sama seperti IG |
| Tagar | IG maks 5, TikTok 3-5, FB 1-3 | sesuai panduan pihak ketiga; periksa ulang bila kebijakan berubah |

Periksa ulang ke dokumentasi resmi Meta/TikTok sebelum menganggapnya final; ubah di satu tempat saja: `js/sosmed-platform.js`.

## 7. Cara uji

```bash
node tests/sosmed-core.test.js                 # logika, harus lolos semua
pip install playwright pillow && playwright install chromium   # sekali
python3 tests/sosmed-render.py --kasus dita --desain berita --keluar /tmp/a.png
python3 tests/sosmed-render.py --kasus hari --platform tiktok --ukuran foto --desain penuh --lineup
python3 tests/sosmed-render.py --kasus banyak --desain koran --lineup
python3 tests/sosmed-render.py --kasus dita --platform facebook --ukuran lanskap
# --poster poster-asli.png memakai poster sungguhan; --online memuat font Google asli
```
Lihat PNG dengan mata (tidak ada uji piksel). Uji repo lain: `for t in tests/*.test.js; do node $t; done`.

**Kondisi awal repo pemilik:** `tests/rundown.test.js` gagal SEBELUM fitur ini: `js/rundown-core.js` dan `js/admin-rundown.js` ada tetapi belum dipasang (`<script>`) di `index.html`. Bukan bagian Generator Sosmed; ditandai ke pemilik, belum diubah.

## 8. Rencana lanjutan (urut saran)

1. **Uji nyata**: login panel, event asli, poster dari Storage (CORS), Bagikan di HP, font asli. Perbaiki yang ditemukan.
2. **Carousel multi-slide** (IG/TikTok): sampul, info, line-up, ajakan; ekspor beberapa PNG atau ZIP (penulis ZIP "store" kecil tanpa pustaka cukup).
3. Desain lain: Kartu Foto, Minimal, Rekap "Event minggu ini" (banyak event).
4. Pengelompokan artis dari data: gabungkan genre dari tabel `artists` (cocokkan nama/`nama_panggung`) untuk label per genre pada festival besar.
5. Versi bahasa Inggris (situs punya `/en/`).
6. Opsional: simpan riwayat hasil ke Storage (butuh SQL + RLS; saat ini sengaja hanya baca).

## 9. Aturan yang dijaga

- Hanya baca dari Supabase; tanpa menulis ke tabel apa pun tanpa persetujuan.
- `sosmed-core.js` dan `sosmed-platform.js` tetap murni (tanpa DOM).
- Teks antarmuka bahasa Indonesia, nada ramah.
- Tanpa langkah build; CDN hanya yang dipakai panel.
- Naikkan `?v=` pada tag skrip/CSS yang berubah; sinkronkan README dan dokumen ini.
- Footer default tetap `gowithdme.com` (kiri) dan `info@gowithdme.com` (kanan).

## 10. Pertanyaan terbuka untuk pemilik

1. Desain mana yang paling cocok untuk feed @gowithdme (Berita / Poster Penuh / Koran), atau perlu gaya lain?
2. Ada akun resmi (IG/TikTok/FB) yang perlu muncul sebagai kredit selain domain dan email?
3. Ada font/palet/logo resmi yang menggantikan hijau + oranye sekarang?
4. Perlu carousel dan/atau bahasa Inggris dulu?

## 11. Prompt pembuka sesi berikutnya

```
Lanjutkan Generator Sosmed di panel admin GoWithDME. Baca HANDOFF-SOSMED.md di akar repo dulu.
Kerjakan bagian 8 sesuai urutan (mulai dari hal yang saya laporkan setelah uji nyata). Jaga aturan bagian 9,
jalankan tests/sosmed-core.test.js dan tests/sosmed-render.py, dan tunjukkan hasil PNG sebelum menyatakan selesai.
```
