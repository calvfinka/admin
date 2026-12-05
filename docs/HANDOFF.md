# HANDOFF: Boombastis (toola)

Dokumen serah-terima untuk melanjutkan pekerjaan (oleh kakak, atau di obrolan Claude yang baru).
Terakhir diperbarui: 6 Desember 2026 (v2.6).

## 1. Ringkasan
- Situs: https://boombastis.gowithdme.com (repo `jurkonstudio/boombastis`, GitHub Pages via Actions).
- Kumpulan 41 tool online yang jalan di browser. Statis (HTML dibangun oleh `scripts/build.mjs`), tanpa server.
- Backend opsional: Supabase, hanya untuk leaderboard (Typing, CPS, Reaction) dan statistik pengunjung.
- Panel statistik ada di admin.gowithdme.com > Statistik > Toola (repo `admin-main`).

## 2. Aturan emas
1. Edit **sumber**: `src/pages/<slug>/index.html`, `data/tools.json`, `site.config.json`, `assets/*.js|css`, `scripts/build.mjs`.
2. Jangan edit hasil build (`/<slug>/index.html`, `/id/...`, `sitemap.xml`, `sw.js`, `assets/sb-config.js`, `assets/an-config.js`). Semua dibuat ulang.
3. Setiap perubahan: `node scripts/build.mjs && node tests/check.mjs` harus lolos (tulisan `OK`).
4. Hanya kunci **publishable/anon** Supabase yang boleh ada di repo. Jangan pernah `service_role` atau `sb_secret_`.

## 3. Memasang pembaruan dari zip (satu perintah)
Upload zip ke root repo di Codespace, lalu:

    bash scripts/pasang-zip.sh nama-berkas.zip "pesan commit"

Skrip: tarik perubahan GitHub dulu, timpa dengan isi zip, build + tes, commit, push (coba ulang sekali bila ditolak).
Pertama kali (skrip belum ada di repo): `unzip -oq nama.zip -d /tmp/u && cp -a /tmp/u/*/. . && rm -rf /tmp/u nama.zip`,
lalu `git pull --no-rebase --no-edit`, `node scripts/build.mjs && node tests/check.mjs`, `git add -A && git commit -m "pesan" && git push`.

Kalau push ditolak (`rejected ... fetch first`): `git pull --no-rebase --no-edit && git push`.
Kalau muncul `CONFLICT`: untuk `assets/sb-config.js` / `an-config.js` cukup `node scripts/build.mjs` lalu `git add -A && git commit`.
Batalkan sebelum commit: `git rebase --abort` atau `git merge --abort`.

## 4. Peta berkas penting
| Lokasi | Fungsi |
|---|---|
| `src/pages/<slug>/index.html` | Isi tiap halaman. Baris pertama `<!--meta {...}-->` memuat url, title, description, JSON-LD |
| `data/tools.json` | Daftar tool untuk kartu beranda, ikon, kategori, bahasa |
| `site.config.json` | Origin, studio, URL dan kunci publishable Supabase |
| `scripts/build.mjs` | Pembuat halaman, sitemap, hreflang (`PAIRS`), footer, sw.js |
| `scripts/set-supabase.mjs` | Ganti URL + kunci Supabase di config |
| `scripts/pasang-zip.sh` | Pasang zip pembaruan dengan aman |
| `tests/check.mjs` | Pemeriksaan statis hasil build (judul unik, canonical, link rusak, JSON-LD) |
| `assets/site.css`, `assets/ui.js`, `assets/home.js` | Gaya dan perilaku umum / beranda |
| `data/lastmod.json` | Tanggal ubah per halaman untuk sitemap (diurus build) |
| `docs/` dan `supabase/` | Catatan dan SQL. Tidak ikut diterbitkan (dikecualikan di `.github/workflows/pages.yml`) |

Halaman kategori (v2.5): `/pdf-tools/`, `/image-tools/`, `/developer-tools/`, `/text-tools/`, `/security-tools/`, dibuat dari `src/pages/<hub>/index.html`, ditautkan dari kolom "Categories" di footer (`footer()` di build.mjs).

## 5. Supabase (kondisi sekarang)
- Proyek: **infobarengan** (ref `jhqkylnqvhrljpaknjcg`), sama dengan panel admin GoWithDME.
- Objek Boombastis semua berawalan `bb_`: tabel `bb_page_views`, `bb_game_scores`, `bb_typing_scores`; fungsi `bb_track_view`, `bb_analytics_summary`, `bb_analytics_recent`; view `bb_cps_leaderboard`, `bb_reaction_leaderboard`, `bb_typing_leaderboard`, `bb_typing_leaderboard_id`.
- Pengunjung umum hanya bisa mencatat tayangan dan mengirim skor. Membaca statistik butuh izin `stats.view` (login admin).
- SQL aktif: `supabase/00-setup-toola-bb.sql`. Berkas SQL lama tanpa `bb_` hanya arsip (lihat `supabase/BACA-INI.md`).
- Proyek lain: "gowithdme connect" tidak dipakai (boleh dihapus). Proyek lama `fvvkpiwvgroczgzlnnfi` bukan milik kakak, datanya tidak ikut pindah.
- Panel `/admin/` bawaan Boombastis tidak dipakai lagi (login Pemilik butuh passkey di panel utama).

## 6. Menambah tool baru (daftar periksa)
1. Buat `src/pages/<slug>/index.html` (meta + `<section id="tool" data-tool=...>` + bagian About / How to use / FAQ / Related).
2. Tambah entri di `data/tools.json` (slug, lang, cats, name, desc, ikon).
3. Tambah JS di `assets/` bila perlu, dan gambar OG `og/<slug>.jpg` (1200x630).
4. Bila ada padanan bahasa lain, daftarkan di `PAIRS` (`scripts/build.mjs`).
5. `node scripts/build.mjs && node tests/check.mjs`, lalu pasang zip / commit / push.
6. Setelah deploy: `node scripts/indexnow.mjs --new` dan minta pengindeksan di Google Search Console.

## 7. Setelah setiap deploy
- Search Console: kirim `sitemap.xml` (sekali), minta pengindeksan halaman baru.
- Cek tab Statistik > Toola di panel admin: tayangan harus bertambah setelah membuka situs.

## 8. Riwayat dan rencana
Selesai: v2.4 (SEO pass), v2.5 (halaman kategori, judul dipangkas, pindah Supabase), v2.6 (bagian "Tips and common uses" di 10 tool teratas, skrip pasang-zip, handoff).
Berikutnya, berurutan:
1. UI beranda dan kartu tool (kerjakan dalam putaran kecil dengan screenshot HP, karena tampilan tidak bisa diuji otomatis).
2. Perdalam konten 20 halaman tool yang masih tipis (di bawah 350 kata): contoh pakai, tips, penjelasan.
3. Tambah tool dan padanan bahasa Indonesia (baru 7 tool, 5 pasangan halaman).
4. Backlink dari gowithdme.com dan blog; redirect 301 dari domain lama `boombastis.my.id`.
5. Bersihkan repo: `git rm -r .bak-* apply-changes.sh` bila masih ada.

## 9. Pesan awal untuk obrolan Claude baru
> Aku melanjutkan proyek Boombastis (boombastis.gowithdme.com). Baca `docs/HANDOFF.md` di zip yang kukirim. Aturannya:
> edit hanya sumber (src/pages, data/tools.json), jalankan build dan tests/check.mjs, kirim hasil sebagai zip, dan aku pasang
> dengan `bash scripts/pasang-zip.sh`. Tugas sekarang: ...
