-- Notifikasi email ke Pemilik. Jalankan di Supabase > SQL Editor. Aman diulang.
create extension if not exists pg_net with schema extensions;

create table if not exists email_notif(
  id int primary key default 1 check (id = 1),
  email text not null default 'calvfinka@yahoo.com',
  event boolean not null default true,
  artis boolean not null default true,
  blog boolean not null default true);
insert into email_notif(id) values (1) on conflict do nothing;
alter table email_notif enable row level security;
create table if not exists email_notif_log(at timestamptz not null default now());
alter table email_notif_log enable row level security;

create or replace function email_notif_owner() returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin')
$$;

create or replace function email_notif_kirim(p_judul text, p_isi text) returns void
language plpgsql security definer set search_path = public, extensions, vault as $$
declare u text; s text; tujuan text;
begin
  select decrypted_secret into u from vault.decrypted_secrets where name = 'notif_url';
  select decrypted_secret into s from vault.decrypted_secrets where name = 'notif_secret';
  select email into tujuan from email_notif where id = 1;
  if u is null or s is null then raise exception 'notif_url / notif_secret belum disimpan di Vault'; end if;
  -- batas 20 email per jam supaya kotak masuk tidak kebanjiran
  if (select count(*) from email_notif_log where at > now() - interval '1 hour') >= 20 then return; end if;
  insert into email_notif_log default values;
  perform net.http_post(url := u,
    headers := jsonb_build_object('content-type', 'application/json', 'x-notif-secret', s),
    body := jsonb_build_object('to', tujuan, 'subject', p_judul, 'text', p_isi));
end $$;

create or replace function email_notif_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare v jsonb := to_jsonb(new); jenis text := tg_argv[0]; label text := tg_argv[1]; aktif boolean;
begin
  begin
    if email_notif_owner() then return null; end if;  -- aksi Pemilik sendiri: tidak dikirim
    if tg_table_name = 'events' then
      if v->>'status' is distinct from 'pending' then return null; end if;
      if tg_op = 'UPDATE' then
        if to_jsonb(old)->>'status' = 'pending' then return null; end if;
      end if;
    elsif tg_table_name = 'blog_posts' and v->>'status' is distinct from 'draft' then return null;
    end if;
    select case jenis when 'event' then event when 'artis' then artis else blog end into aktif from email_notif where id = 1;
    if not coalesce(aktif, false) then return null; end if;
    perform email_notif_kirim('[GoWithDME] ' || label,
      label || E'\n' || left(coalesce(v->>'title', v->>'keterangan', v->>'field', v->>'caption', ''), 200)
      || E'\n\nCek di https://admin.gowithdme.com/');
  exception when others then
    raise warning 'email_notif: %', sqlerrm;  -- gagal kirim tidak boleh menggagalkan pengajuan
  end;
  return null;
end $$;

do $$
declare r record;
begin
  for r in select * from (values
      ('events', 'insert or update of status', 'event', 'Pengajuan event menunggu persetujuan'),
      ('artist_edits', 'insert', 'artis', 'Usulan edit artis'),
      ('artist_photo_queue', 'insert', 'artis', 'Foto artis menunggu persetujuan'),
      ('artist_reports', 'insert', 'artis', 'Laporan halaman artis'),
      ('blog_posts', 'insert', 'blog', 'Draf blog baru')) as t(tabel, kapan, jenis, label)
  loop
    if to_regclass('public.' || r.tabel) is null then continue; end if;
    execute format('drop trigger if exists email_notif_t on public.%I', r.tabel);
    execute format('create trigger email_notif_t after %s on public.%I for each row execute function email_notif_trigger(%L, %L)',
      r.kapan, r.tabel, r.jenis, r.label);
  end loop;
end $$;

create or replace function email_notif_get() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not email_notif_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  return (select to_jsonb(n) from email_notif n where id = 1);
end $$;

create or replace function email_notif_set(p_email text, p_event boolean, p_artis boolean, p_blog boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not email_notif_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  if p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Alamat email tidak valid.'; end if;
  update email_notif set email = p_email, event = p_event, artis = p_artis, blog = p_blog where id = 1;
end $$;

create or replace function email_notif_test() returns void
language plpgsql security definer set search_path = public as $$
begin
  if not email_notif_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  perform email_notif_kirim('[GoWithDME] Tes notifikasi', 'Kalau email ini sampai, notifikasi sudah jalan.');
end $$;

revoke all on function email_notif_owner(), email_notif_kirim(text, text), email_notif_trigger() from public, anon, authenticated;
revoke all on function email_notif_get(), email_notif_set(text, boolean, boolean, boolean), email_notif_test() from public, anon;
grant execute on function email_notif_get(), email_notif_set(text, boolean, boolean, boolean), email_notif_test() to authenticated;
