-- Pemeriksaan kesehatan tab AI (Dea) di panel admin. HANYA MEMBACA. Tidak membuka isi chat atau pesan siapa pun.
-- Jalankan di Supabase > SQL Editor. Setiap blok berdiri sendiri; salin yang perlu.

-- 1. Fungsi yang dipanggil panel: harus ada, security definer, dan TIDAK boleh bisa dijalankan 'anon'.
select p.proname as fungsi, p.prosecdef as security_definer,
       has_function_privilege('anon', p.oid, 'execute') as anon_boleh,
       has_function_privilege('authenticated', p.oid, 'execute') as login_boleh
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in (
  'admin_ai_stats','admin_ai_runs','admin_ai_review_list','admin_ai_review_set',
  'admin_ai_people','admin_ai_sessions','admin_ai_person','admin_ai_person_delete','ai_chat_purge','is_owner')
order by 1;
-- Harapan: 10 baris; anon_boleh = false kecuali is_owner; ai_chat_purge login_boleh = false.

-- 2. Pekerjaan penghapus otomatis (masa simpan 90 hari). Harapan: ada 'ai_chat_purge', active = true, status_terakhir = succeeded.
select j.jobname, j.schedule, j.active,
       (select status from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1) as status_terakhir,
       (select start_time::text from cron.job_run_details d where d.jobid = j.jobid order by d.start_time desc limit 1) as terakhir_jalan
from cron.job j where j.jobname like '%purge%' order by 1;

-- 3. Pencatat obrolan hidup? Harapan: sesi_terakhir dan ai_usage_terakhir baru-baru ini. 'sesi_lewat_90hari' harus 0.
select (select count(*) from ai_chat_sessions) as sesi,
       (select count(*) from ai_chat_messages) as pesan,
       (select max(last_at) from ai_chat_sessions) as sesi_terakhir,
       (select count(*) from ai_chat_sessions where last_at < now() - interval '90 days') as sesi_lewat_90hari,
       (select max(created_at) from ai_usage) as ai_usage_terakhir;

-- 4. Kegagalan model 7 hari terakhir per penyebab (kolom err: kuota / busy / net_down / dst).
select coalesce(provider,'-') as provider, coalesce(model,'-') as model, left(coalesce(err,'-'),40) as galat,
       count(*) as jumlah, max(created_at) as terakhir
from ai_usage where ok is false and created_at > now() - interval '7 days'
group by 1,2,3 order by jumlah desc;

-- 5. Tabel dan tampilan penting tidak boleh terbaca dari browser (anon/login). Harapan: semua kolom anon_select dan login_select = false.
select c.relname, c.relkind,
       has_table_privilege('anon', c.oid, 'select') as anon_select,
       has_table_privilege('authenticated', c.oid, 'select') as login_select
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in
  ('ai_chat_sessions','ai_chat_messages','ai_usage','training_logs','training_runs',
   'training_stats','training_review','training_review_down','training_alasan')
order by 1;

-- 6. Jejak audit pemakaian tab AI (30 hari). Nol baris berarti tab Percakapan/Tinjau belum pernah dibuka, atau pencatatan audit perlu dicek.
select action, count(*) as jumlah, max(at) as terakhir
from admin_audit where action like 'ai.%' and at > now() - interval '30 days'
group by 1 order by 3 desc;

-- 7. Antrean penilaian 👍/👎. 'ditolak_tapi_masih_pending' seharusnya 0; bila > 0, baris yang ditolak lewat training_reject() masih tampil sebagai menunggu di tab Tinjau.
select count(*) filter (where rating = 1 and not approved and exported_at is null) as menunggu,
       count(*) filter (where rating = 1 and approved) as disetujui,
       count(*) filter (where rating = -1) as tidak_suka,
       count(*) filter (where rating = 1 and not approved and exported_at is null and coalesce(rejected,false)) as ditolak_tapi_masih_pending
from training_logs;
