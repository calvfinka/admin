# GoWithDME Admin

Panel admin terpisah untuk gowithdme.com. Situs statis (tanpa build) yang berbicara langsung ke Supabase.
Alamat: https://admin.gowithdme.com

> Repo ini sekarang memuat beberapa panel (DME Admin). Untuk pemilih proyek, Jurnal Koneksi, Smartphone Empire, login CAPTCHA, dan cara deploy, lihat bagian **"DME Admin: banyak proyek"** di paling bawah.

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
- Setelah mengubah banyak berkas, naikkan `VERSI` di `sw.js` agar cache lama dibuang.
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

## Undangan admin (ala kontributor GitHub)

Di **Admin & Akses** (khusus Pemilik): isi email penerima, pilih peran (bawaan **Kontributor**) atau centang izin, lalu **Kirim undangan**.

1. Undangan tersimpan di `admin_invites` (berlaku 7 hari, satu undangan tertunda per email; mengirim ulang menggantikan yang lama).
2. Email dikirim dari **info@gowithdme.com** lewat Worker `gwm-mail` (sama dengan menu Email).
3. Penerima **belum punya akun**: Edge Function `admin-invite` mendaftarkannya otomatis (email terverifikasi) dan email memuat tautan membuat kata sandi. **Sudah punya akun**: cukup masuk ke panel.
4. Setelah masuk, penerima melihat kartu **Undangan menjadi admin** dengan peran dan izinnya, lalu menekan **Terima** (atau **Tolak**). Terima = baris `admin_staff` terbuat, semua pagar izin RBAC langsung berlaku.

Keamanan: undangan hanya bisa diterima akun dengan email **terverifikasi** yang sama dengan email undangan; tabel tertutup untuk browser (semua lewat fungsi); Edge Function hanya melayani Pemilik dan hanya untuk undangan yang masih tertunda; semua langkah masuk `admin_audit` (`invite_create/accept/decline/revoke`). Pemilik bisa **Kirim ulang email**, **Batalkan**, atau **Undang lagi** dari daftar Undangan.

- Pasang: jalankan `supabase/admin_invite.sql` (setelah `schema_rbac.sql`) dan `supabase functions deploy admin-invite`. Tautan kata sandi memakai Site URL / Redirect URLs `https://admin.gowithdme.com/` yang sudah terdaftar.
- Berkas: `js/admin-access.js` (form, daftar, kartu penerima), `css/admin-access.css`, `supabase/admin_invite.sql`, `supabase/functions/admin-invite/index.ts`.

## Email (khusus Pemilik): kirim, riwayat, penerusan

Menu **Email** punya tiga tab: **Kirim** (sebagai info@gowithdme.com), **Riwayat**, dan **Penerusan** email masuk.

- Semua kiriman panel (menu Email, tanda terima pembelian, undangan admin) lewat satu modul `js/mail-client.js` (`window.IBMail.send({kind,to,subject,text,ref})`) ke Worker `gwm-mail` (Brevo).
- Riwayat tersimpan di tabel `email_log` (`supabase/email_log.sql`), tertutup untuk browser; dibaca lewat RPC khusus Pemilik `email_log_list`, `email_log_stats`, `email_log_get`, ditulis lewat `email_log_add`. Riwayat lebih dari 90 hari dihapus otomatis.
- Isi pesan hanya disimpan untuk email **manual** (agar bisa **Kirim ulang**). Isi tanda terima (kunci lisensi) dan undangan (tautan kata sandi) tidak pernah disimpan; database menolaknya.
- Status "Diserahkan" = Brevo menerima permintaan kirim, belum tentu sampai. Notifikasi otomatis (`pg_net`) ikut tercatat lewat trigger pada `email_notif_log` (tanpa judul/isi).
- Sumber Worker ada di `workers/gwm-mail/worker.js`. Versi itu mencatat sendiri ke `email_log` (memakai JWT Pemilik, tanpa kunci service role) dan mengembalikan `messageId` Brevo; panel otomatis berhenti mencatat ganda bila balasan Worker memuat `logged:true`. Sebelum Worker diperbarui, panel yang mencatat.
- **Templat ke penyelenggara** (tab Kirim): pilih templat (izin publikasi, izin liputan, tawaran media partner), cari event, lalu subjek dan isi terisi dari tabel `events` (judul, tanggal, tempat/gunung, kota, penyelenggara, IG, tautan tiket). Email penyelenggara belum ada di data, jadi panel menampilkan IG/situs/WA untuk mencarinya. Riwayat mencatat `ref = event:<id>`. Teks templat ada di `js/mail-templates.js`.
- Uji: `node tests/email-log.test.js` dan `node tests/mail-templates.test.js`.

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

## Ringkasan pembaruan ke HP Pemilik
Tiap malam ±20.00 WIB HP Pemilik menerima ringkasan perubahan di 8 repo (calvfinka: admin, gowithdme, search, gowithdme-blog, template-gowithdme, dea-statis, docs, gowithdme-artis); alur kerja yang gagal di cabang utama dikabari ≤15 menit. Tanpa perubahan = tidak ada kiriman. Diketuk, membuka `/?buka=push-riwayat` (panel > Notifikasi > Riwayat).
- Alur: `.github/workflows/ringkasan.yml` → `tools/ringkasan.mjs` (GitHub API, logika di `tools/ringkasan-core.js`) → Edge Function `push-ringkasan` (header `x-cron-secret` = `RINGKASAN_SECRET`) → perangkat akun Pemilik saja (`push_owner_subs`).
- Pesan commit: baris pertama, ≤60 karakter, tanpa nama berkas/alamat/email/token; commit bot dan teknis tidak dihitung. Server membersihkan ulang.
- Anti-ganda di server (`push_ringkasan_seen`): satu ringkasan per tanggal WIB, satu kabar per kegagalan (repo + nomor run).
- Pasang: `supabase/admin_push_ringkasan.sql` (jalankan SETELAH `admin_push_kelola.sql`; constraint `push_activity.source` ikut diperbarui), deploy `supabase functions deploy push-ringkasan --no-verify-jwt`, secret `RINGKASAN_SECRET` (Supabase) dan `RINGKASAN_SECRET` + `GH_PANTAU_TOKEN` (GitHub, repo admin).
- Uji: `node tests/ringkasan.test.js` dan `node tests/push-panel.test.js`. Manual: Actions > "Ringkasan pembaruan" > Run workflow (dry_run), atau tombol "Kirim contoh ringkasan ke HP saya" di panel.

## Generator Sosmed (gambar untuk Instagram, TikTok, Facebook)

Menu **Generator Sosmed** di sidebar (atau buka `/sosmed.html`) membuat gambar siap unggah dari satu event: **poster + judul + satu paragraf berita**. Tanggal, jam, lokasi, dan tiket sudah ada di dalam kalimat berita (bagian penting ditebalkan), jadi tidak ada kartu atau baris lokasi terpisah. Kredit `gowithdme.com` di kiri bawah dan `info@gowithdme.com` di kanan bawah (bisa diubah/ditukar).

- **Platform dan ukuran** (`js/sosmed-platform.js`): Instagram (Feed 4:5, 3:4, 1:1, Story/Reels 9:16), TikTok (Foto 9:16), Facebook (Feed 4:5, 1:1, Lanskap 1200x630, Story). Zona aman (area yang bisa tertutup tampilan aplikasi) dihormati secara default; bisa dimatikan. Angka dicek 9 Des 2026 dari panduan pihak ketiga; Meta/TikTok tidak menerbitkan angka resmi untuk posting biasa, jadi zona aman = perkiraan konservatif.
- **Desain** (`js/sosmed-templates.js`): *Berita* (poster di atas), *Poster Penuh* (layar penuh + gradien), *Koran* (kertas krem, judul di tengah). Menambah desain = satu fungsi `render(g, f, m, z)` lalu daftarkan di `SOSMED_TPL.daftar`.
- **Berita otomatis** (`js/sosmed-core.js`): disusun gaya 5W (siapa, kapan, di mana, tiket) dari kolom event; pilihan Berita lengkap, Berita ringkas, Dari deskripsi, Hook, Ajakan. Bisa diedit; bungkus `**seperti ini**` untuk menebalkan.
- **Line-up bertingkat** (opsional): nama artis dikelompokkan otomatis menjadi headliner / utama / pendukung dari (1) penanda di kolom Line-up, mis. `Headliner: A, B | Guest Star: C | Supporting: D`, (2) urutan tampil di Rundown (yang tampil paling malam = headliner), (3) urutan isian. Tidak ada data popularitas di database, jadi nama tidak ditebak.
- **Caption per platform**: Instagram (maks. 5 tagar), TikTok (singkat), Facebook (naratif + tautan tiket). Disalin dengan satu tombol.
- **Supabase**: memakai sesi login panel yang sama dan hanya membaca tabel `events` (+ `cities`). Belum masuk atau Supabase mati: pakai **Mulai manual**. Poster dari Storage harus mengizinkan CORS agar bisa diunduh; bila tidak, unggah file posternya.
- Uji: `node tests/sosmed-core.test.js` (logika) dan `python3 tests/sosmed-render.py --help` (render PNG untuk dilihat mata). Serah-terima dan rencana lanjutan: `HANDOFF-SOSMED.md`.

## DME Admin: banyak proyek

Satu situs admin untuk beberapa proyek. Tiap proyek punya login dan database Supabase sendiri.

### Struktur
- `index.html` : halaman pemilih proyek. Kartu dikelompokkan per database (`db`), lalu urut sesuai `proyek.json`.
- `proyek.json` : daftar proyek. Satu-satunya tempat yang diubah untuk menambah proyek.
- `gowithdme.html` + `js/` : panel GoWithDME (database `infobarengan`).
- `jurnal-koneksi/` : panel Jurnal Koneksi (database `infoproject`): `index.html`, `css/admin.css`, `js/admin.js`, `js/supabase.js`, `assets/`.
- `js/admin-proyek.js` dan `jurnal-koneksi/js/admin-proyek.js` : pengalih proyek di menu samping. **Dua salinan ini harus selalu sama.** Kalau satu diubah, salin ke satunya.

### Menambah atau mengaktifkan proyek (`proyek.json`)
Kolom: `id`, `nama`, `ket` (teks kecil di menu), `db` (nama grup/database), `desk` (teks kartu), `path` (awalan alamat, contoh `/jurnal-koneksi/`), `url` (tautan kartu), `warna`, `ikon`, dan opsional `segera`.
- `ikon` bisa satu huruf, `"logo"`, atau alamat gambar (`.png/.svg/.jpg/.webp`).
- `"segera": true` : kartu dan menu tampil pudar dengan lencana "Segera", belum bisa dibuka.
- Entri dengan `db` yang sama otomatis masuk satu grup.

### Smartphone Empire (status: belum dimigrasi)
Sudah ada di `proyek.json` sebagai `segera` di grup `infoproject`. Setelah dimigrasi ke Supabase `infoproject` dan panelnya jadi:
1. Buat foldernya (contoh `smartphone-empire/`) dan sesuaikan `path` serta `url` di `proyek.json`.
2. Hapus `"segera": true`.
3. Pastikan login adminnya memakai tabel `admins` yang sama di `infoproject`.

### Jurnal Koneksi: login dan CAPTCHA
- Supabase: project `infoproject` (ref `tpgxwybhhdnclsnkmjpx`). Admin dicek lewat tabel `public.admins` (kolom `user_id`).
- CAPTCHA memakai Cloudflare Turnstile.
  - **Site Key** (publik) ada di `jurnal-koneksi/js/supabase.js`, konstanta `TURNSTILE_SITE_KEY`.
  - **Secret Key** (rahasia) hanya disimpan di Supabase: Authentication > Attack Protection > Captcha. Jangan ditaruh di repo.
  - Hostname widget di Cloudflare harus memuat `jurkon.my.id`, `www.jurkon.my.id`, dan `admin.gowithdme.com`.
- Gejala "Verifikasi CAPTCHA belum selesai" padahal kotak sudah muncul biasanya berarti Secret di Supabase tidak cocok dengan widget. Buktinya di Supabase > Logs > Auth: error `captcha protection: request disallowed (invalid-input-secret)`. Perbaikan: tempel ulang Secret dari widget yang sama (Rotate bila perlu), simpan, muat ulang.
- Kalau widget tidak muncul sama sekali (kotak abu-abu bergambar file rusak), periksa daftar hostname widget dan `Content-Security-Policy` di `jurnal-koneksi/index.html` (harus mengizinkan `challenges.cloudflare.com` untuk script dan frame).

### Tampilan responsif (`jurnal-koneksi/css/admin.css`)
- `<=720px` (HP): menu jadi bar bawah, pengalih proyek pindah ke tombol huruf di bar atas.
- `721-1100px` (tablet / mode desktop di HP): menu samping ringkas (ikon saja), proyek tampil sebagai kotak huruf.
- `>=1440px` dan `>=1800px` (PC lebar): menu samping dan area isi melebar.
Aturannya ada di blok "penyesuaian layar" di akhir berkas.

### Logo Jurnal Koneksi
Ikon "Let's Connect" (tanpa tulisan): `jurnal-koneksi/assets/ikon.png` (dipakai di kartu, menu samping, layar login/kunci) dan `jurnal-koneksi/assets/favicon-32.png`.

### Deploy dari HP (Codespace)
1. Unggah zip hasil kerja dan `deploy.sh` ke folder repo di Codespace.
2. Jalankan: `bash deploy.sh nama.zip "pesan commit"` (tanpa argumen = memakai zip terbaru).
3. Skrip melakukan: unzip menimpa file, `git add -A` (zip ikut), commit, `git pull --rebase`, `git push`.
Kalau push ditolak (`rejected`): `git pull --rebase && git push`.
