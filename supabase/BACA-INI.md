# Berkas SQL Supabase

**Yang dipakai sekarang:** `00-setup-toola-bb.sql` (sama dengan `schema_toola.sql` di repo admin).
Semua objek berawalan `bb_` dan statistik dibaca lewat izin `stats.view` milik panel admin
(admin.gowithdme.com > Statistik > Toola). Aman dijalankan ulang di SQL Editor.

**Berkas lama (tanpa awalan bb_)**: `00-setup-semua.sql`, `analytics.sql`, `game-scores.sql`,
`typing-scores.sql`, `typing-scores-lang.sql`. Itu untuk proyek Supabase mandiri dengan panel `/admin/`
bawaan Boombastis. Situs sekarang memanggil nama `bb_...`, jadi JANGAN menjalankan berkas lama di proyek
yang dipakai situs ini, kecuali kode di `assets/*.js` juga dikembalikan ke nama tanpa awalan.
