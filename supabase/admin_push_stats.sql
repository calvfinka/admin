-- Panel Admin > Notifikasi: statistik kirim dan ketuk (Sesi 2). Aman dijalankan ulang.
-- Jalankan di Supabase > SQL Editor SETELAH push_pengukuran.sql (repo situs utama) dan admin_push.sql.
-- Pemilik atau staf dengan izin push.view (has_perm), ditolak di database, bukan cuma disembunyikan di tampilan. Hari dihitung menurut WIB.

create or replace function admin_push_stats(p_days int default 14) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d int := greatest(1, least(coalesce(p_days, 14), 90)); today date := (now() at time zone 'Asia/Jakarta')::date; r jsonb;
begin
  if not has_perm('push.view') then raise exception 'Tidak punya izin push.view.' using errcode = '42501'; end if;
  with g as (
    select gs::date as day from generate_series((today - (d - 1))::timestamp, today::timestamp, interval '1 day') gs
  ), l as (
    select (created_at at time zone 'Asia/Jakarta')::date as day,
           sum(sent) as sent, sum(failed) as failed, sum(dead) as dead, count(*) as runs
      from push_log where created_at >= now() - make_interval(days => d + 1) group by 1
  ), t as (
    select day, count(*) as taps from push_tap_seen where day >= today - (d - 1) group by 1
  )
  select jsonb_build_object(
    'since', (select min(created_at) from push_log),
    'days', coalesce(jsonb_agg(jsonb_build_object(
              'day', g.day, 'sent', coalesce(l.sent, 0), 'failed', coalesce(l.failed, 0), 'dead', coalesce(l.dead, 0),
              'runs', coalesce(l.runs, 0), 'taps', coalesce(t.taps, 0)) order by g.day desc), '[]'::jsonb)
  ) into r
  from g left join l on l.day = g.day left join t on t.day = g.day;
  return r;
end $$;
revoke all on function admin_push_stats(int) from public, anon;
grant execute on function admin_push_stats(int) to authenticated;
