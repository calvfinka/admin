# Notifikasi push seketika ke aplikasi admin (langkah yang tersisa)

Sudah terpasang di Supabase oleh Claude: tabel/fungsi `admin_push_langsung`, Edge Function `push-ringkasan` v3.
Tinggal bagian yang hanya bisa dilakukan dari akunmu (semua lewat browser, tanpa CLI):

1. Repo admin: unggah isi folder `admin/` (timpa berkas dengan nama sama), lalu isi `VAPID_PUBLIC_KEY` di `js/config.js`
   (kunci PUBLIK VAPID yang sama dengan situs utama; bukan rahasia).
2. 7 repo lain: unggah `repo-lain/<nama>/.github/workflows/notif-push.yml` ke repo bernama sama (gowithdme, search, gowithdme-blog,
   template-gowithdme, dea-statis, docs, gowithdme-artis).
3. Di tiap 8 repo: Settings > Secrets and variables > Actions > New repository secret:
   nama `RINGKASAN_SECRET`, nilai sama dengan secret `RINGKASAN_SECRET` di Supabase (Edge Functions > Secrets).
4. Buka aplikasi admin di HP, login sebagai Pemilik, Notifikasi > Riwayat > "Aktifkan notifikasi di aplikasi ini" > izinkan.
5. Ketuk "Kirim contoh ringkasan ke HP saya": notifikasi [TEST] harus muncul. Lalu coba push kecil ke satu repo.
