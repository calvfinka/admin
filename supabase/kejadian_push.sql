-- Push seketika ke aplikasi admin Pemilik saat ada kejadian baru (pengajuan event, laporan forum, usulan/laporan artis, pesanan template, kata terlarang).
-- Aman dijalankan ulang. Butuh: pg_net, push_owner_subs() (admin_push_langsung.sql), Edge Function push-kejadian.
-- Rahasia pemanggil dibuat otomatis dan HANYA ada di database (tabel tertutup); fungsi memeriksanya lewat kejadian_cek().

create table if not exists public.push_kejadian_cfg (
  id int primary key default 1 check (id = 1),
  secret text not null
);
alter table public.push_kejadian_cfg enable row level security;      -- tanpa kebijakan: tak terbaca dari browser
revoke all on public.push_kejadian_cfg from public, anon, authenticated;
insert into public.push_kejadian_cfg (id, secret)
  values (1, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
  on conflict (id) do nothing;

create or replace function public.kejadian_cek(p_secret text)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from push_kejadian_cfg where id = 1 and secret = p_secret and length(coalesce(p_secret, '')) >= 32)
$$;
revoke all on function public.kejadian_cek(text) from public, anon, authenticated;
grant execute on function public.kejadian_cek(text) to service_role;

-- Pemicu: kirim hanya kolom yang dibutuhkan, tidak pernah menggagalkan INSERT aslinya.
create or replace function public.kejadian_kirim()
returns trigger language plpgsql security definer set search_path = public, net as $$
declare s text; rec jsonb;
begin
  select secret into s from push_kejadian_cfg where id = 1;
  if s is null then return null; end if;
  select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into rec
    from jsonb_each(to_jsonb(new)) where key in ('id', 'status', 'title', 'reason', 'buyer_name', 'product_name');
  perform net.http_post(
    url := 'https://jhqkylnqvhrljpaknjcg.supabase.co/functions/v1/push-kejadian',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-kejadian-secret', s),
    body := jsonb_build_object('type', 'INSERT', 'table', tg_table_name, 'record', rec),
    timeout_milliseconds := 5000);
  return null;
exception when others then
  return null;
end $$;
revoke all on function public.kejadian_kirim() from public, anon, authenticated;

drop trigger if exists kejadian_push_t on public.events;
create trigger kejadian_push_t after insert on public.events
  for each row when (new.status = 'pending') execute function public.kejadian_kirim();
do $$
declare t text;
begin
  foreach t in array array['forum_reports', 'artist_edits', 'artist_reports', 'tpl_orders', 'word_violations'] loop
    execute format('drop trigger if exists kejadian_push_t on public.%I', t);
    execute format('create trigger kejadian_push_t after insert on public.%I for each row execute function public.kejadian_kirim()', t);
  end loop;
end $$;
