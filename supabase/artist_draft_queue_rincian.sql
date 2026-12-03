-- Rincian antrean Dea draft (sudah diterapkan di produksi lewat migrasi artist_draft_queue_rincian). Aman dijalankan ulang.
alter table artist_draft_queue add column if not exists tahap text, add column if not exists rincian jsonb, add column if not exists pencarian int not null default 0;

create or replace function public.artist_draft_retry(p_id uuid) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  if not coalesce(public.artist_owner_ok(), false) then raise exception 'Hanya Pemilik (dengan passkey).' using errcode = '42501'; end if;
  update artist_draft_queue q set status='queued', pesan=null, tahap=null, rincian=null, percobaan=0, finished_at=null
   where q.id = p_id and q.status in ('failed','skipped')
     and not exists (select 1 from artist_edits e where e.artist_id = q.artist_id and e.status='pending')
     and not exists (select 1 from artist_draft_queue x where x.artist_id = q.artist_id and x.id <> q.id and x.status in ('queued','running'));
  get diagnostics n = row_count;
  return n > 0;
end $$;
-- artist_draft_claim: sekarang juga mengisi tahap='Diambil server' dan mengosongkan rincian (lihat definisi di database).
