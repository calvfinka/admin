-- Uji manual usulan "discography" lewat panel admin (Artis > Edit teks). BUKAN migrasi; jalankan per bagian di SQL Editor.
-- Memakai artis percobaan "zz-uji-diskografi". Jangan arahkan ke artis asli (mis. kale).

-- 1) SIAPKAN: artis uji dengan 2 rilisan + 2 usulan (A untuk disetujui, B untuk ditolak)
insert into artists(name, slug, nama_panggung, kind) values ('ZZ Uji Diskografi', 'zz-uji-diskografi', 'ZZ Uji Diskografi', 'belum');
insert into artist_discography(artist_id, judul, jenis, tahun, catatan)
  select a.id, x.j, x.k, x.t, x.c from artists a,
  (values ('Lagu Uji A','single',2019,null),('Album Uji B','album',2021,'catatan lama')) x(j,k,t,c) where a.slug = 'zz-uji-diskografi';
insert into artist_edits(artist_id, field, nilai_baru, alasan)
  select id, 'discography',
   '[{"judul":"Lagu Uji A","jenis":"ep","tahun":2019,"catatan":null},{"judul":"Single Uji C","jenis":"single","tahun":2026,"catatan":"baru"}]',
   'Uji A: setujui (diubah, dihapus, ditambah)' from artists where slug = 'zz-uji-diskografi';
insert into artist_edits(artist_id, field, nilai_baru, alasan)
  select id, 'discography',
   '[{"judul":"<b>Tolak</b> Uji","jenis":"lainnya","tahun":null,"catatan":null}]',
   'Uji B: tolak' from artists where slug = 'zz-uji-diskografi';

-- 2) PERIKSA di panel: kartu menampilkan "+ Single Uji C", "~ Lagu Uji A jenis: Single → EP", "− Album Uji B", tanpa JSON mentah;
--    judul "<b>Tolak</b> Uji" tampil sebagai teks biasa. Dua usulan untuk isian yang sama = ditahan dari "Setujui semua".
--    Uji stale: SEBELUM menyetujui A, jalankan ini lalu muat ulang panel; kartu A harus bertanda "data berubah":
--    update artist_discography set tahun = 2020 where judul = 'Lagu Uji A' and artist_id = (select id from artists where slug='zz-uji-diskografi');
--    (kembalikan ke 2019 bila ingin uji tanpa stale)
--    Lalu: Setujui A -> cek (3). Tolak B dengan catatan -> cek (4). Di tab Riwayat: Kembalikan A -> cek (5).

-- 3) CEK setelah Setujui A: harus 'Lagu Uji A|ep' dan 'Single Uji C|single'; 'Album Uji B' hilang; riwayat tercatat
select judul, jenis, tahun, catatan from artist_discography where artist_id = (select id from artists where slug='zz-uji-diskografi') order by judul;
select field, status, catatan_admin from artist_edits where artist_id = (select id from artists where slug='zz-uji-diskografi') order by created_at;
select field, nilai_lama, nilai_baru, alasan from artist_history where artist_id = (select id from artists where slug='zz-uji-diskografi') order by created_at;
-- 4) CEK setelah Tolak B: status 'rejected', catatan_admin terisi, daftar rilisan tidak berubah dari hasil (3)
-- 5) CEK setelah Kembalikan A: daftar kembali ke 'Lagu Uji A|single|2019' dan 'Album Uji B|album|2021|catatan lama'

-- 6) BERSIHKAN (urutan penting karena kunci asing)
delete from artist_history where artist_id = (select id from artists where slug = 'zz-uji-diskografi');
delete from artist_edits where artist_id = (select id from artists where slug = 'zz-uji-diskografi');
delete from artist_discography where artist_id = (select id from artists where slug = 'zz-uji-diskografi');
delete from artists where slug = 'zz-uji-diskografi';
select count(*) as sisa_artis_uji from artists where slug like 'zz-uji%';
