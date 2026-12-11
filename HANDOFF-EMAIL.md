# HANDOFF: Upgrade panel Email (GoWithDME Admin)

Serah-terima untuk sesi berikutnya. Dibuat 11 Des 2026, setelah sesi "Undangan admin ala GitHub".
Taruh berkas ini di akar repo (sejajar `HANDOFF-SOSMED.md`).

## 0. Prompt awal untuk Claude baru (salin ke chat)

> Baca `HANDOFF-EMAIL.md` di repo ini sampai habis, lalu kerjakan bagian 5 (Pekerjaan). Prioritas: **log email** di menu Email, lalu perbaikan fungsi yang kurang relevan. Pakai bahasa Indonesia, tampilan mobile-first. Supabase project `infobarengan` (ref `jhqkylnqvhrljpaknjcg`) sudah boleh dipakai lewat konektor Supabase; migrasi harus tambahan saja (tidak menghapus/mengubah yang ada). Tanyakan ke saya hanya bila benar-benar buntu.

## 1. Tujuan sesi berikutnya

1. Menu **Email** (khusus Pemilik) punya **log/riwayat**: siapa mengirim apa ke siapa, kapan, hasilnya apa.
2. Merapikan fungsi menu Email yang kurang relevan atau menyesatkan (daftar di bagian 4).

## 2. Konteks proyek

- Repo `calvfinka/admin`, situs statis tanpa build, hosting `admin.gowithdme.com`, bicara langsung ke Supabase (`js/config.js`).
- Gaya kode: ES5 dibungkus IIFE, teks UI bahasa Indonesia, mobile-first. Global yang tersedia di panel: `window.sb` (klien Supabase), `esc`, `toast`, `admAsk` (dialog konfirmasi), `friendlyErr`, `msg`.
- Folder `admin/` di dalam repo adalah salinan terpisah (aplikasi push); **abaikan**, bukan panel utama.
- Akses menu diatur `js/rbac-core.js` (`email:"owner"`). Pagar sebenarnya di database/Worker, bukan hanya tampilan.
- Tiap kali mengubah JS/CSS: naikkan `VERSI` di `sw.js` (sekarang `dme-admin-v23`) dan angka `?v=` pada tag script/link di `index.html`.
- Tes yang harus tetap lolos: `node tests/rbac.test.js`, `integrity.test.js`, `noindex.test.js`, `pwa.test.js`. Tambahkan tes baru untuk fitur baru.
- Jangan simpan rahasia di frontend (dicek `integrity.test.js`).

## 3. Status sesi lalu (undangan admin) yang masih menggantung

| Hal | Status |
|---|---|
| Tabel `admin_invites` + RPC (`admin_invite_create/list/revoke/accept/decline`, `my_admin_invites`, `_invite_user_state`) | **Aktif di Supabase `infobarengan`**, sudah diuji (transaksi di-rollback) |
| Edge Function `admin-invite` (daftar otomatis, verify_jwt) | **Aktif** (versi 1) |
| Frontend (`js/admin-access.js`, `css/admin-access.css`, `index.html`, `sw.js`, `README.md`) | Sudah diuji di browser dengan Supabase tiruan. Commit lokal `bfe21b2` di Codespace; **push ke GitHub tertunda** karena izin (pengguna sudah jadi collaborator dan membuat Codespace baru). Sesi baru: pastikan dulu perubahan itu sudah live (cari "Undangan" di Admin & Akses), kalau belum bantu push |
| Uji end-to-end dengan email sungguhan | **Belum**. Satu kali kirim undangan ke email milik pemilik sendiri untuk memastikan |

File sumber ada di repo: `supabase/admin_invite.sql`, `supabase/functions/admin-invite/index.ts`.

## 4. Peta email saat ini

Ada **empat jalur kirim**, semuanya tanpa catatan permanen:

| Jalur | Berkas | Cara kirim | Tercatat? |
|---|---|---|---|
| Kirim manual (menu Email) | `js/admin-mail.js` | Browser → Worker `gwm-mail` (`aksi:"kirim"`) dengan JWT Pemilik | Tidak, hanya pesan di layar |
| Tanda terima pembelian | `js/admin-transaksi.js` (`kirimResi`) | Sama, ke Worker `gwm-mail` | Tidak; gagal = harus klik Kirim ulang manual |
| Undangan admin | `js/admin-access.js` (`deliver`, `mailText`) | Sama, ke Worker `gwm-mail` | Hanya audit pembuatan undangan, bukan hasil kirim |
| Notifikasi otomatis ke Pemilik | `supabase/email_notif.sql` + `js/admin-email.js` | Trigger DB → `pg_net` → `notif_url` (rahasia di Vault) | `email_notif_log` hanya **cap waktu** untuk batas 20/jam, tanpa isi/status |

Worker **`gwm-mail`** (`https://gwm-mail.calvfinka.workers.dev`):
- **Kodenya tidak ada di repo.** Dari pemakaian: terima `POST` dengan `Authorization: Bearer <JWT Supabase>` (hanya Pemilik), body `{aksi, ...}`. Aksi dikenal: `kirim` (`to`, `subject`, `text`; satu penerima, teks biasa), `daftar`, `tambah` (`from`, `to`), `ubah`, `hapus` (`id`, `enabled`). Yang terakhir itu aturan penerusan email masuk (Cloudflare Email Routing).
- Pesan sukses di UI berbunyi "Diterima Brevo untuk dikirim", jadi backend kirimnya kemungkinan **Brevo**. **Verifikasi dengan membaca kode Worker.** Konektor *Cloudflare Developer Platform* tersedia di akun ini (`workers_get_worker_code`) bila diaktifkan untuk chat. Mengedit Worker tetap lewat dashboard Cloudflare/wrangler oleh pemilik.
- Menu **Temp Mail** (`js/admin-tempmail.js`) memakai Worker lain (`tempmail-inbox1`); bukan bagian tugas ini.

### Kekurangan yang ditemukan

1. Tidak ada log/riwayat sama sekali (lihat tabel di atas).
2. Pesan sukses menyesatkan: "diterima untuk dikirim" bukan "terkirim". Tidak ada status delivered/bounce/spam.
3. Kegagalan kirim hilang begitu layar berganti (resi dan undangan hanya menampilkan pesan sesaat).
4. Menu Email memakai `confirm()` bawaan browser; panel lain sudah memakai `admAsk`.
5. Alamat tujuan penerusan di-hardcode `calvfinka@yahoo.com` di `admin-mail.js` (sementara `email_notif.email` sudah menyimpan alamat tujuan yang bisa diubah).
6. Semua email teks biasa tanpa templat; tiga jalur menulis ulang pola kirim yang sama (`fetch` + token + penanganan error) di tiga berkas.
7. Tidak ada tampilan kuota/batas harian pengirim, tidak ada pencarian atau saringan, tidak ada kirim ulang dari riwayat.

## 5. Pekerjaan yang diusulkan (urut prioritas)

**A. Log email (inti)**
- Tabel `email_log`: `id`, `at`, `kind` (`manual|resi|undangan|notif|tes`), `to_email`, `subject`, `status` (`diserahkan|gagal|terkirim|bounce`), `error`, `provider_id` (messageId Brevo bila ada), `sent_by` (uuid), `ref` (id transaksi/undangan), `meta jsonb`. RLS aktif, tabel tertutup untuk browser, akses lewat RPC khusus Pemilik: `email_log_add`, `email_log_list(p_limit, p_kind, p_status, p_q, cursor)`, `email_log_stats`.
- **Jangan simpan isi pesan penuh** untuk jenis `resi` (berisi kunci lisensi) dan `undangan` (berisi tautan pemulihan kata sandi). Simpan subjek + pratinjau aman saja, atau tidak sama sekali.
- Tempat mencatat, urut terbaik: (1) di **Worker** setelah panggil Brevo (mencakup semua pemanggil, ada status & `provider_id`; butuh akses ubah Worker dan kunci service role sebagai secret Worker, bukan di frontend); (2) cadangan: browser memanggil `email_log_add` setelah tiap kirim. Jalur notifikasi `pg_net` bisa mencatat di `email_notif_kirim` dan memperbarui status dari `net._http_response`.
- UI: tab **Riwayat** di menu Email: daftar terbaru dulu, lencana status, saringan jenis/status, pencarian penerima/subjek, tombol **Kirim ulang** untuk yang gagal (hanya bila isinya bisa dibuat ulang aman), tampil per halaman.
- Opsional: webhook Brevo (delivered, bounce, blocked, spam) → Worker → perbarui `status` di log.

**B. Satukan jalur kirim**
- Buat `js/mail-client.js` (`window.IBMail.send({kind,to,subject,text,ref})`) yang mengurus token, `fetch`, pesan galat, dan pencatatan; refactor `admin-mail.js`, `admin-transaksi.js` (`kirimResi`), `admin-access.js` (`deliver`) agar memakainya. Pastikan perilaku lama tetap sama (tes).

**C. Perbaikan fungsi menu Email**
- Teks sukses jujur ("diserahkan ke Brevo", bukan "terkirim") sampai ada status asli.
- Ganti `confirm()` dengan `admAsk`; validasi email/panjang sebelum kirim; cegah kirim ganda (tombol dikunci + pesan jelas).
- Ambil alamat tujuan penerusan bawaan dari `email_notif`, bukan hardcode.
- Tampilkan kuota/batas harian pengirim bila Worker/Brevo menyediakannya.
- Pertimbangkan: templat pesan siap pakai (pengumuman, balasan), pratinjau, ekspor CSV riwayat.

**D. Dokumentasi**: tambah bagian di `README.md` dan perbarui berkas ini.

## 6. Cara kerja yang terbukti berhasil

- **Supabase** (konektor): `list_projects` → project `infobarengan`, id `jhqkylnqvhrljpaknjcg`. Inspeksi dulu dengan SQL baca saja; terapkan lewat `apply_migration` (aditif, idempoten); simpan juga SQL-nya sebagai berkas di `supabase/`. Edge Function: `deploy_edge_function` (simpan sumbernya di `supabase/functions/<nama>/index.ts`).
- **Uji SQL** tanpa meninggalkan data: satu `execute_sql` berisi `begin; do $$ ... $$; rollback;`, pakai `set_config('request.jwt.claim.sub', '<uuid>', true)` dan `set_config('role','authenticated',true)` untuk meniru pengguna, akhiri `raise exception 'HASIL: %'` supaya semua dibatalkan. Setelahnya hitung ulang baris untuk memastikan tidak ada sisa.
- **Uji tampilan**: Playwright (Python, Chromium) dengan `window.supabase.createClient` tiruan dan rute jaringan palsu untuk Worker/Edge Function; muat `rbac-core.js` lalu berkas yang diuji pada halaman HTML minimal. Contoh sudah dipakai untuk `admin-access.js`.
- Tanpa akses jaringan dari sandbox: email nyata dan Worker tidak bisa diuji dari sana; minta pemilik mencoba satu kirim ke emailnya sendiri.

## 7. Hal yang perlu ditanyakan atau dikonfirmasi ke pemilik

1. Boleh membaca/mengubah kode Worker `gwm-mail` (aktifkan konektor Cloudflare, atau tempel kodenya ke chat)? Tanpa itu, log hanya bisa dicatat dari sisi browser.
2. Penyedia email memang Brevo? Paket dan batas hariannya?
3. Berapa lama riwayat disimpan (usulan 90 hari, dibersihkan otomatis)?
4. Apakah isi pesan boleh disimpan untuk email manual (bukan resi/undangan)?

---

## 8. Hasil sesi 11 Des 2026 (log email)

**Sudah dikerjakan**
- Kode Worker `gwm-mail` dibaca lewat konektor Cloudflare: memang **Brevo** (`/v3/smtp/email`), tidak mencatat apa pun, dan membuang `messageId`. Sumber versi baru ada di `workers/gwm-mail/worker.js`.
- Migrasi `email_log` **sudah diterapkan** di `infobarengan` (berkas `supabase/email_log.sql`, aditif): tabel + `email_log_add/list/get/stats` + trigger notifikasi pada `email_notif_log`. Diuji dengan transaksi yang di-rollback (pemilik bisa, non-pemilik ditolak, tabel tertutup, isi resi tidak tersimpan); tidak ada sisa baris.
- `js/mail-client.js` (`IBMail.send`) dipakai menu Email, `kirimResi`, dan `deliver` undangan. Mencatat dari browser kecuali Worker membalas `logged:true`.
- Menu Email: tab Kirim / Riwayat / Penerusan, teks sukses jujur ("diserahkan"), `admAsk` menggantikan `confirm()`, validasi + cegah kirim ganda, tujuan penerusan bawaan dari `email_notif`, ringkasan harian, saringan, pencarian, Muat lagi, Kirim ulang (manual saja), Unduh CSV.
- Versi: `sw.js` `dme-admin-v24`; `?v=` dinaikkan untuk berkas yang berubah. Tes baru `tests/email-log.test.js`; empat tes lama tetap lolos.
- Perubahan undangan admin (sesi lalu) sudah ada di `main` (zip repo memuat `admin-access.js?v=invite1`).

**Keputusan sementara (ubah bila pemilik tidak setuju)**: riwayat 90 hari; isi email manual disimpan; batas harian ditampilkan 300/hari (paket gratis Brevo, konstanta `BATAS` di `admin-mail.js`).

**Belum**
- Pemilik memasang `workers/gwm-mail/worker.js` di Cloudflare (dashboard > Workers > gwm-mail > Edit code, tempel, Deploy). Tanpa ini log tetap jalan dari browser, hanya tanpa `messageId`.
- Webhook Brevo (delivered/bounce/spam) untuk status `terkirim`/`bounce`.
- Uji nyata: kirim satu email ke alamat sendiri, cek muncul di Riwayat.

**Tambahan 11 Des 2026**: detail riwayat bisa dibuka (isi manual, ID Brevo, Salin alamat, Pakai sebagai draf); CSV riwayat lewat kartu Unduh data; templat email ke penyelenggara (`js/mail-templates.js`, 3 templat) dengan pencarian event dari tabel `events`. Kolom email penyelenggara belum ada di `events` (usulan berikutnya: kolom `organizer_email` aditif + isian di form event).
