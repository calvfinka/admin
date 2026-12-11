-- Riwayat email (menu Email, khusus Pemilik). Aditif + idempoten: aman dijalankan ulang.
-- Tabel tertutup untuk browser; semua akses lewat fungsi di bawah (cek is_owner()).
-- Isi pesan penuh HANYA disimpan untuk kind 'manual' (agar bisa Kirim ulang).
-- 'resi' (kunci lisensi) dan 'undangan' (tautan kata sandi) tidak pernah menyimpan isi.
-- Riwayat > 90 hari dibersihkan otomatis setiap ada catatan baru.

create table if not exists public.email_log(
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  kind text not null check (kind in ('manual','resi','undangan','notif','tes')),
  to_email text not null,
  subject text,
  status text not null default 'diserahkan' check (status in ('diserahkan','gagal','terkirim','bounce')),
  error text,
  provider_id text,
  sent_by uuid,
  ref text,
  body text,
  meta jsonb not null default '{}'::jsonb
);
create index if not exists email_log_at_idx on public.email_log(at desc, id desc);
create index if not exists email_log_status_idx on public.email_log(status, at desc);
alter table public.email_log enable row level security;
revoke all on public.email_log from anon, authenticated;

create or replace function public.email_log_add(
  p_kind text, p_to text, p_subject text, p_status text default 'diserahkan',
  p_error text default null, p_provider_id text default null, p_ref text default null,
  p_body text default null, p_meta jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v uuid;
begin
  if not is_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  if p_kind not in ('manual','resi','undangan','notif','tes') then raise exception 'Jenis email tidak dikenal.'; end if;
  if coalesce(p_status,'') not in ('diserahkan','gagal','terkirim','bounce') then raise exception 'Status tidak dikenal.'; end if;
  if coalesce(trim(p_to),'') = '' then raise exception 'Penerima kosong.'; end if;
  insert into email_log(kind,to_email,subject,status,error,provider_id,sent_by,ref,body,meta)
  values (p_kind, left(lower(trim(p_to)),320), left(p_subject,200), p_status, left(p_error,500),
          left(p_provider_id,200), auth.uid(), left(p_ref,100),
          case when p_kind = 'manual' then left(p_body,5000) else null end,
          coalesce(p_meta,'{}'::jsonb))
  returning id into v;
  delete from email_log where at < now() - interval '90 days';
  return v;
end $$;

create or replace function public.email_log_list(
  p_limit int default 30, p_kind text default null, p_status text default null,
  p_q text default null, p_before timestamptz default null, p_before_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not is_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) order by x.at desc, x.id desc) from (
    select l.id, l.at, l.kind, l.to_email, l.subject, l.status, l.error, l.provider_id, l.ref,
           (l.body is not null) as can_resend, p.nickname as sent_by_name
    from email_log l left join profiles p on p.id = l.sent_by
    where (p_kind is null or l.kind = p_kind)
      and (p_status is null or l.status = p_status)
      and (coalesce(p_q,'') = '' or l.to_email ilike '%'||p_q||'%' or l.subject ilike '%'||p_q||'%')
      and (p_before is null or (l.at, l.id) < (p_before, coalesce(p_before_id,'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
    order by l.at desc, l.id desc
    limit greatest(1, least(coalesce(p_limit,30), 100))) x), '[]'::jsonb);
end $$;

create or replace function public.email_log_get(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not is_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  return (select jsonb_build_object('id',id,'kind',kind,'to_email',to_email,'subject',subject,'body',body)
          from email_log where id = p_id);
end $$;

create or replace function public.email_log_stats()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare d0 timestamptz := date_trunc('day', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta';
begin
  if not is_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'hari_ini', (select count(*) from email_log where at >= d0 and kind <> 'notif'),
    'notif_hari_ini', (select count(*) from email_log where at >= d0 and kind = 'notif'),
    'gagal_7h', (select count(*) from email_log where at > now() - interval '7 days' and status in ('gagal','bounce')),
    'total_30h', (select count(*) from email_log where at > now() - interval '30 days'));
end $$;

-- Notifikasi otomatis (pg_net): catat tiap baris email_notif_log tanpa mengubah email_notif_kirim.
-- Isi dan judul tidak tersedia di jalur ini; status 'diserahkan' = permintaan dibuat oleh pg_net.
create or replace function public.email_log_from_notif()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  begin
    insert into email_log(at, kind, to_email, subject, status)
    select new.at, 'notif', coalesce((select email from email_notif where id = 1), '(belum diatur)'),
           'Notifikasi otomatis', 'diserahkan';
  exception when others then null; -- jangan pernah menggagalkan notifikasi karena log
  end;
  return new;
end $$;
drop trigger if exists email_log_from_notif on public.email_notif_log;
create trigger email_log_from_notif after insert on public.email_notif_log
  for each row execute function public.email_log_from_notif();

revoke all on function public.email_log_add(text,text,text,text,text,text,text,text,jsonb) from public, anon;
revoke all on function public.email_log_list(int,text,text,text,timestamptz,uuid) from public, anon;
revoke all on function public.email_log_get(uuid) from public, anon;
revoke all on function public.email_log_stats() from public, anon;
revoke all on function public.email_log_from_notif() from public, anon, authenticated;
grant execute on function public.email_log_add(text,text,text,text,text,text,text,text,jsonb) to authenticated;
grant execute on function public.email_log_list(int,text,text,text,timestamptz,uuid) to authenticated;
grant execute on function public.email_log_get(uuid) to authenticated;
grant execute on function public.email_log_stats() to authenticated;
