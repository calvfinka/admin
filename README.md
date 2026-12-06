# GoWithDME Admin

Panel admin terpisah untuk gowithdme.com. Situs statis (tanpa build) yang berbicara langsung ke Supabase.
Alamat: https://admin.gowithdme.com

## Pasang

1. Buat repo GitHub baru (mis. `gowithdme-admin`), unggah seluruh isi folder ini ke root.
2. Settings > Pages > Deploy from a branch > `main` / root. Custom domain: `admin.gowithdme.com` (file `CNAME` sudah ada), lalu centang Enforce HTTPS.
3. DNS: tambah rekor CNAME `admin` mengarah ke `<akun-github>.github.io`.
4. Supabase > Authentication > URL Configuration: tambahkan `https://admin.gowithdme.com` ke Site URL atau Redirect URLs (perlu untuk "Kirim tautan masuk" dan "Lupa kata sandi?"; alamat yang dipakai tanpa query, mis. `https://admin.gowithdme.com/`).

Setiap `git push` ke `main` memperbarui situs lewat GitHub Pages (tunggu sekitar 1 menit, cek tab Actions). Bila tampilan lama masih muncul, tutup tab lalu buka lagi.

## Catatan

- Keamanan data ada di Supabase (login dan Row Level Security), bukan di kerahasiaan alamat ini. Pastikan hanya akun berperan `admin` yang boleh menulis ke tabel.
- `js/config.js` di sini harus sama dengan di repo situs utama. Kalau satu berubah, ubah keduanya.
- Aturan render tulisan di `js/admin-blog.js` harus tetap sama dengan `tools/blog.py` di repo situs utama.
- Halaman ini tidak diindeks (`noindex`, `robots.txt`).

## Pasang sebagai aplikasi (PWA)

Panel bisa dipasang di layar utama HP/PC tanpa membuka browser.
- Android (Chrome/Samsung Internet): buka https://admin.gowithdme.com, ketuk tombol **Pasang** yang muncul di bawah, atau menu ⋮ > **Tambahkan ke layar utama / Instal aplikasi**.
- iPhone (Safari): tombol Bagikan > **Tambah ke Layar Utama**.
- Berkas: `manifest.json`, `sw.js`, `js/pwa.js`, `assets/icon-*.png`. Service worker hanya menyimpan berkas situs ini (jaringan dulu, cache cadangan). Data Supabase dan login tidak pernah di-cache.
- Setelah mengubah banyak berkas, naikkan `VERSI` di `sw.js` agar cache lama dibuang (sekarang `dme-admin-v23`). Aplikasi yang sudah terpasang memeriksa versi baru tiap dibuka dan memuat ulang sekali.
- Ikon: `assets/icons/icon-192|512|1024.png` (logo 85% dari kotak, latar hijau logo #0E5A46) dan `icon-maskable-512.png` (logo ~74%, aman dari pemotongan bentuk bulat Samsung).

### Notifikasi pesanan baru
- Menu **Pengaturan > Notifikasi Pesanan**: Aktifkan / Matikan / Test Notifikasi. Izin ditanyakan sekali lewat tombol, tidak dipaksa.
- Sumber: tabel `tpl_orders` dan `tpl_transactions` lewat Supabase Realtime (cadangan: cek ulang tiap 60 detik). Jalankan `supabase/pwa_notif_pesanan.sql` sekali.
- Ketuk notifikasi membuka PWA ke Template > Pesanan (atau Transaksi).
- Batas: notifikasi muncul selama PWA terbuka atau masih hidup di latar belakang. Saat PWA benar-benar ditutup butuh server Web Push (belum dipasang); `sw.js` sudah siap menerimanya.
- Supabase khusus panel ini bisa diganti di `js/supabase-config.js` (kosong = pakai `js/config.js`). Jangan pernah memasukkan `service_role` key.
- Uji: `node tests/pwa.test.js`

## SQL yang dibutuhkan (Supabase > SQL Editor)

Semua aman dijalankan ulang. Sebelum SQL-nya dijalankan, menu terkait menampilkan petunjuk pemasangan, bagian lain tetap jalan.

| Menu | Berkas | Asal repo |
|---|---|---|
| Dasar, peran, izin | `schema_rbac.sql` (jalankan lebih dulu) | situs utama |
| Statistik > Browser | `schema_browser.sql` | browser |
| Statistik > Moderasi | `schema_moderasi.sql` (setelah `schema_browser.sql`) | browser |
| Iklan & Lencana | `schema_iklan.sql` | situs utama |
| Statistik > Toola | `schema_toola.sql` | boombastis (toola) |
| AI (Dea) > Ringkasan, Tinjau jawaban, Pelatihan | `admin_ai.sql` (setelah `schema.sql` dan `learning.sql`) | Dea |
| Penjualan Template (pesanan, produk, kupon, rekening) | `supabase/schema_sales.sql` (setelah `supabase/schema_template.sql`) | repo ini |
| AI (Dea) > Percakapan | `supabase/admin_ai_chat.sql` (setelah `schema_rbac.sql` dan `admin_ai.sql`) | repo ini |
| AI (Dea) > Log Dea | `supabase/dea_log.sql` | repo ini |
| Kelola Postingan > Dea di latar belakang | `supabase/event_lengkapi_queue.sql` (setelah `schema_rbac.sql`) | repo ini |
| AI (Dea) > Log Dea > Yang sudah dipelajari Dea | `supabase/dea_belajar.sql` (Dea mencatat centang/buang usulan dan menghindari sumber yang sering ditolak; membaca `artist_edits` bila ada) | repo ini |

## Login langkah kedua: Passkey atau PIN (khusus Pemilik)

- Layar langkah kedua punya tab **Passkey** dan **PIN** (hanya metode yang sudah terdaftar yang tampil; metode terakhir diingat). Tombol "Pilih passkey lain" menampilkan semua passkey akun (Samsung Pass, Google, dll.) bila pilihan otomatis gagal (`NotAllowedError`).
- PIN 6-8 angka, disimpan sebagai hash PBKDF2-SHA256 + salt; 5 kali salah = terkunci 15 menit (dihitung di database, tahan serangan paralel). PIN yang mudah ditebak (111111, 123456) ditolak.
- Pasang: (1) jalankan `supabase/admin_pin.sql`; (2) `supabase functions deploy admin-passkey`; (3) opsional `supabase secrets set ADMIN_PIN_PEPPER=<acak panjang>`. Tanpa langkah 1-2 login lama tetap jalan, opsi PIN belum muncul.
- Mengatur PIN/passkey: menu **Keamanan** di header panel (`js/admin-security.js`). Membuat PIN pertama kali butuh sesi yang sudah lolos passkey, atau izin sekali pakai di `admin_passkey_grants` (sama seperti daftar passkey).
- Bila `require_owner_passkey` menyala, metode terakhir (passkey atau PIN) tidak bisa dihapus.

## Admin tambahan & batas akses

Halaman **Admin & Akses** (khusus Pemilik) menambah admin baru dengan peran/izin terbatas. Jalankan `schema_rbac.sql` (repo situs utama) lebih dulu; panduan lengkap di `AKSES-ADMIN.md` repo situs.

- `js/rbac-core.js` = katalog izin & preset (harus sama dengan `schema_rbac.sql`); `js/admin-access.js` = gerbang menu + halaman kelola admin.
- Uji: `node tests/rbac.test.js` (cek logika dan kecocokan dengan `tests/schema_rbac.sql`; salin ulang berkas SQL itu bila SQL berubah).

## Tampilan HP

- Layar <= 899px (dan HP yang membuka "Situs desktop", 900-1023px berjari): sidebar jadi laci geser dengan tombol hamburger di kiri atas; konten selebar layar; statistik 2 kolom; di Event Terdekat tiap event punya satu tombol "Kelola" yang membuka Edit / Tarik / Duplikat / Hapus. Laptop/PC tidak berubah.
- Berkas: `css/admin-mobile.css` (dimuat paling akhir), `js/admin-mobile.js` (hanya buka/tutup laci & Kelola), `assets/kontur-soft.svg`.
- Uji: `node tests/mobile-360.js` (Playwright; set `PW=` bila lokasinya beda). Tangkapan layar masuk `tests/shots/`.

## Statistik > Browser (lalu lintas browser.gowithdme.com)

Tab **Browser** di Statistik menampilkan kunjungan, situs yang dibuka, mode proxy/langsung, situs bermasalah, kinerja proxy, dan aliran peristiwa langsung (menyegar tiap 15 detik). Izin: `stats.view` (tidak ada izin baru). Hapus data lama: khusus Pemilik.

- Berkas: `js/admin-stats.js` (fungsi `browserView`, `loadBrowser`), tombol tab di `index.html`.

## Statistik > Moderasi (kelola daftar blokir browser)

Tab **Moderasi** di Statistik: tambah/hapus situs di daftar blokir atau peringatan, tindak lanjuti laporan pengguna browser, dan lihat jumlah penolakan. Kartu **Pop-up iklan diblokir** menampilkan tujuan iklan teratas (tombol Blokir) dan situs yang paling sering memicunya (tombol Izinkan pop-up = kecualikan dari pemblokir pop-up sentuhan). Membaca: `stats.view`; mengubah, menutup laporan, dan menghapus: khusus Pemilik (ditegakkan di database).

- Berkas: `js/admin-moderasi.js` (dihubungkan lewat `window.ADM_MOD`), perubahan kecil di `js/admin-stats.js` (cabang `tab==="mod"`), tombol tab di `index.html`.

## Iklan & Lencana

Menu **Iklan & Lencana** (izin `sponsor.view` melihat, `sponsor.manage` mengubah): peta penempatan di situs, formulir dengan pratinjau yang sama persis dengan situs, jadwal, target kota, bobot, aktif/nonaktif, hitungan klik. Kartu Lead Sponsor punya tombol **Buat lencana iklan** (terisi sesuai paket).

- `js/ads-core.js` harus identik dengan repo situs. Uji: `node tests/ads.test.js` (salin ulang `tests/schema_iklan.sql` bila SQL berubah) dan `node tests/ads-browser.js`.

## AI (Dea)

Menu **AI (Dea)** (khusus Pemilik, ditegakkan di database lewat `is_owner()`) memantau asisten di ai.gowithdme.com. Lima tab:

| Tab | Isi |
|---|---|
| Ringkasan | angka dan pola pemakaian (permintaan, chat baru, jam ramai, kegagalan, per model) |
| Percakapan | isi chat per orang (lihat di bawah) |
| Tinjau jawaban | pasangan tanya-jawab yang sengaja dinilai pengguna (👍/👎); **Setujui** atau **Tolak** |
| Pelatihan | jumlah contoh siap diekspor dan riwayat ekspor / fine-tune |
| Status model | pemeriksaan kesehatan Worker dan model |

Berkas: `js/admin-ai.js` (tab), `js/ai-core.js` (label dan logika murni), `tests/ai-core.test.js`.

### Percakapan (isi chat per orang)

Susunannya mengikuti web Dea:

1. **Daftar orang**: foto, nama, kota, jumlah chat/pesan, cari nama atau kota. Tamu yang belum login tampil sebagai "Tamu" per perangkat.
2. **Profil satu orang**: ringkasan dan daftar obrolan seperti bilah samping Dea (judul = pesan pertama, suasana Ceria/Galak/Manja, mode, jumlah pesan, "3 jam lalu"), dengan filter Ngobrol / Gunung / Konser / Trip. Ada tombol **Hapus riwayat orang ini**.
3. **Isi satu obrolan**: gelembung pesan, dengan tombol "Muat pesan lebih lama".

Pemasangan:

1. Jalankan `supabase/admin_ai_chat.sql`. Menjalankan ulang aman: menambah kolom `persona`, fungsi `admin_ai_sessions`, dan mengganti `admin_ai_person` (kini punya `p_session`).
2. Pencatat chat ada di repo Dea (`worker/chatlog.js`), dan `PATCH-worker-chat-log.md` di repo ini adalah cara lama (usang). Jangan dipasang bersamaan, nanti chat tercatat dua kali.
3. Pengguna harus setuju lebih dulu di ai.gowithdme.com (kotak persetujuan atau saklar **Catat obrolan saya** di profil). Tanpa itu, tidak ada chat yang dicatat dan tab ini kosong.

Privasi dan kontrol:

- Setiap membuka daftar atau riwayat tercatat di `admin_audit` (`ai.people.list`, `ai.sessions.list`, `ai.chat.view`, `ai.chat.delete`) dan log itu tidak bisa diubah.
- Masa simpan 90 hari (`ai_chat_purge`). Jadwalkan lewat pg_cron; baris perintahnya ada di akhir `admin_ai_chat.sql` (aktifkan dulu Database > Extensions > pg_cron). Di produksi pekerjaan `ai_chat_purge` sudah terpasang (tiap hari 03.00 WIB). Untuk memeriksa kesehatan semua bagian tab AI (fungsi, jadwal, data, kegagalan model) jalankan `supabase/cek_ai.sql` (hanya membaca, tidak membuka isi chat).
- Tabel tertutup untuk browser; hanya Worker (service key) yang menulis dan hanya fungsi khusus Pemilik yang membaca.
- Sebelum dipakai: perbarui halaman Privasi di gowithdme.com. Permintaan hapus data lewat `personal@gowithdme.com` dilayani dengan tombol **Hapus riwayat orang ini**.
- Tombol X di bilah samping Dea hanya menghapus obrolan dari tampilan pengguna. Salinan di panel ini tetap ada sampai masa simpan habis atau dihapus lewat tombol di atas.

Bila tab menampilkan "Percakapan belum dipasang di Supabase", jalankan `admin_ai_chat.sql` lalu muat ulang. Bila daftar kosong padahal SQL sudah jalan, periksa bahwa Worker Dea sudah ter-deploy, pengguna sudah menyalakan saklar, dan secret `SUPABASE_SERVICE_KEY` di Worker terisi dengan kunci service_role.

## Dea di latar belakang (Kelola Postingan > Dea di latar belakang)

Serahkan 10/25/50 event ke Dea, lalu **tutup halaman**. Pekerjaan tersimpan di Supabase (`event_lengkapi_queue`) dan dikerjakan Worker Dea lewat cron 10 menit (sekitar 2 event per jalan; tombol **Jalankan sekarang** memulai tanpa menunggu). Buka panel lagi kapan saja: tombolnya menampilkan lencana jumlah hasil yang menunggu persetujuan.

- Aturan sama dengan Lengkapi dengan Dea: hanya kolom kosong, sumber harus memuat judul + tanggal, yang tidak terbukti dikosongkan. Worker TIDAK menulis ke `events`; kamu menyetujui di panel (RPC `event_lengkapi_terapkan` membaca ulang event dan tidak pernah menimpa isian yang sudah ada; tiap penerapan masuk `admin_audit`: `event.lengkapi.apply`).
- Dipilih otomatis: event mendatang (bukan naik gunung) dengan kolom kosong, terbit dulu lalu yang paling dekat. Dilewati: yang sudah antre, punya hasil menunggu, atau dicoba 3 hari terakhir. Batas harian 40 event (`LENGKAPI_PER_HARI` di Worker).
- Gagal sementara (pencarian/model) dicoba ulang otomatis sampai 2 kali; pekerjaan macet > 15 menit dikembalikan ke antrean.
- Pasang: jalankan `supabase/event_lengkapi_queue.sql` (setelah `schema_rbac.sql`), deploy Worker Dea (`worker/event-antrean.js`), pastikan secret `SUPABASE_SERVICE_KEY` terisi (sama dengan antrean artis). Menyetujui/menolak butuh passkey Pemilik.
- Berkas: `js/admin-event-antrean.js`. Uji: `node tests/event-antrean-browser.js` (Playwright). Uji Worker ada di repo Dea: `node --test tests/event-antrean.test.mjs`.

## Artis > Edit teks: Setujui semua

Antrean dikelompokkan per artis. Tombol **Setujui semua (N)** di tiap artis dan **Setujui semua yang aman** di atas menyetujui berurutan lewat RPC `artist_review_edit` yang sama dengan tombol Setujui biasa. Yang TIDAK ikut (ditandai "cek manual"): usulan yang menghapus item daftar, dua usulan untuk isian dan artis yang sama, usulan `[Otomatis]`. Berhenti di kegagalan pertama; sisanya tetap di antrean. Daftar (link/anggota/nama lain/lagu) tampil sebagai selisih `+`/`−`, daftar lengkap dilipat.

- Berkas: `js/artis-batch.js` (logika murni), `js/admin-artis.js`, `css/admin-artis.css`.
- Uji: `node tests/artis-batch.test.js` dan `node tests/artis-semua-browser.js` (Playwright).

## Uji

```
node tests/ai-core.test.js      # menu AI
node tests/rbac.test.js         # peran dan izin
node tests/ads.test.js          # iklan
node tests/integrity.test.js
node tests/noindex.test.js
```

Uji browser (Playwright): `tests/mobile-360.js`, `tests/ads-browser.js`, `tests/browser-smoke.js`.

## Catatan pembaruan

### 2026-12-06 — PWA versi final (cache `dme-admin-v23`)

- **Tampilan aplikasi:** `manifest.json` standalone (tanpa address bar), `background_color` dan `theme_color` `#0E5A46` (hijau logo). Di PWA, tampilan selalu mobile dan tidak mengikuti "Situs Desktop" Chrome (`js/pwa.js`).
- **Pembaruan otomatis:** aplikasi terpasang memeriksa versi baru tiap dibuka lalu memuat ulang sekali. Data pesanan dan `data/riwayat.json` tidak diubah.
- **Ikon:** `assets/icons/icon-192`, `icon-512`, `icon-1024` dibuat ulang, logo 85% dari kotak, latar `#0E5A46` (hijau logo), desain logo tetap. `icon-maskable-512.png` berkas terpisah (logo sekitar 74%) supaya tidak kepotong di Samsung. Ditambah `badge-96.png` untuk ikon kecil notifikasi.
- **Notifikasi pesanan baru:** menu Pengaturan > Notifikasi Pesanan (Aktifkan, Matikan, Test). Izin ditanya sekali lewat tombol. Ketuk notifikasi membuka Template > Pesanan. Berkas: `js/pwa-notif.js`, `sw.js`.
- **Supabase:** panel tetap memakai `js/config.js`. `js/supabase-config.js` (kosong) bisa diisi bila panel ini perlu URL/key sendiri. Jangan pernah mengisi `service_role` key. Bila Supabase kosong atau galat, panel tetap jalan.
- **SQL:** `supabase/pwa_notif_pesanan.sql` mengaktifkan Realtime untuk `tpl_orders` dan `tpl_transactions`. RLS sudah menyala di kedua tabel dan tidak diubah.
- **Batas:** notifikasi muncul selama PWA terbuka atau hidup di latar belakang. Saat benar-benar ditutup butuh server Web Push (belum dipasang).
- **Uji:** `node tests/pwa.test.js` dan `node tests/integrity.test.js`.

### 2026-12-06 (susulan) — ikon & pemasangan lebih ringan (cache `dme-admin-v23`)

- Latar ikon dan `theme_color` memakai hijau logo `#0E5A46`; bentuk G tidak diubah.
- Ikon dikompres (palet warna) sehingga jauh lebih kecil; `icon-1024.png` dikeluarkan dari `manifest.json` (berkasnya tetap ada) supaya unduhan saat pemasangan berkurang.
- Kecepatan "Instal aplikasi" sebagian besar ditentukan Chrome (membuat paket aplikasi), jadi hanya bagian milik situs yang bisa dipercepat.

### 2026-12-06 (susulan 2) — ikon PWA memakai logo lengkap (cache `dme-admin-v23`)

- Ikon PWA kini memakai logo merek lengkap (kotak hijau + tulisan GoWithDME) di latar putih, mengisi sekitar 88% kotak. Ini sengaja dibedakan dari logo kecil di halaman login/favicon (`assets/favicon.svg`), yang tidak diubah.
- Versi maskable (`icon-maskable-512.png`) memakai logo sekitar 68% supaya aman dari pemotongan bentuk Samsung.
- `background_color` jadi putih (layar pembuka), `theme_color` tetap hijau `#0E5A46`.
