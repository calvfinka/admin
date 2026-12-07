-- ============================================================================
-- FITUR 2 - TRANSAKSI (tabel terpisah dari tpl_orders). Aman dijalankan ulang.
-- Hanya MENAMBAH objek baru + 1 kolom di tpl_licenses. Tidak menyentuh Fitur 1 (tpl_versions dkk).
-- Syarat: schema_template.sql, schema_sales.sql, schema_license_domain.sql sudah dijalankan.
-- Alur: Menunggu Pembayaran -> Sudah Bayar (lisensi + whitelist domain otomatis) -> Selesai | Ditolak
-- ============================================================================

create sequence if not exists public.tpl_trx_seq;

create table if not exists public.tpl_transactions(
  id uuid primary key default gen_random_uuid(),
  trx_no text not null unique default ('TRX-'||to_char(now() at time zone 'Asia/Jakarta','YYMMDD')||'-'||lpad(nextval('public.tpl_trx_seq')::text,4,'0')),
  user_id uuid not null references auth.users(id) on delete restrict,
  slug text not null references public.tpl_products(slug),
  product_name text not null,
  price_idr integer not null check (price_idr > 0),
  unique_code integer not null default 0 check (unique_code between 0 and 499),
  total_idr integer not null,
  method text not null check (method in ('bank_transfer','qris')),
  buyer_name text not null check (char_length(buyer_name) between 2 and 80),
  buyer_email text not null check (buyer_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(buyer_email) <= 200),
  domain text not null check (char_length(domain) <= 253 and domain ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$'),
  status text not null default 'menunggu_pembayaran'
    check (status in ('menunggu_pembayaran','sudah_bayar','selesai','ditolak')),
  proof_path text,
  proof_at timestamptz,
  admin_note text,
  license_id uuid references public.tpl_licenses(id) on delete set null,
  paid_at timestamptz,
  finished_at timestamptz,
  handled_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());

create unique index if not exists tpl_trx_one_open on public.tpl_transactions(user_id, slug) where status = 'menunggu_pembayaran';
create index if not exists tpl_trx_status on public.tpl_transactions(status, created_at desc);
create index if not exists tpl_trx_user on public.tpl_transactions(user_id, created_at desc);

-- Tautan balik lisensi -> transaksi (tambahan saja)
alter table public.tpl_licenses add column if not exists trx_id uuid unique references public.tpl_transactions(id) on delete set null;

-- RLS: baca milik sendiri / admin; tulis HANYA lewat fungsi di bawah
alter table public.tpl_transactions enable row level security;
drop policy if exists tpl_trx_read on public.tpl_transactions;
create policy tpl_trx_read on public.tpl_transactions for select to authenticated using (user_id = auth.uid() or is_admin());
revoke all on public.tpl_transactions from anon, authenticated;
grant select on public.tpl_transactions to authenticated;

-- ========== PEMBELI: buat transaksi ==========
create or replace function public.tpl_trx_create(p_slug text, p_method text, p_name text, p_email text, p_domain text)
returns uuid language plpgsql security definer set search_path=public as $$
declare uid uuid := auth.uid(); pr public.tpl_products; d text; em text; nm text; uc integer; tot integer; tid uuid; tries integer := 0;
begin
  if uid is null then raise exception 'login_required'; end if;
  if p_method not in ('bank_transfer','qris') then raise exception 'bad_request'; end if;
  nm := btrim(coalesce(p_name,'')); em := lower(btrim(coalesce(p_email,'')));
  if char_length(nm) < 2 or char_length(nm) > 80 then raise exception 'bad_request'; end if;
  if em !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(em) > 200 then raise exception 'bad_email'; end if;
  -- normalisasi domain: buang https://, www., path, port; huruf kecil
  d := lower(btrim(coalesce(p_domain,'')));
  d := regexp_replace(d, '^[a-z]+://', ''); d := regexp_replace(d, '[/?#:].*$', ''); d := regexp_replace(d, '^www\.', '');
  if d !~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' or char_length(d) > 253 then raise exception 'bad_domain'; end if;
  select * into pr from public.tpl_products where slug=p_slug and is_active and price_idr>0;
  if not found then raise exception 'not_for_sale'; end if;
  if exists(select 1 from public.tpl_licenses where user_id=uid and slug=p_slug and status='active') then raise exception 'already_owned'; end if;
  select id into tid from public.tpl_transactions where user_id=uid and slug=p_slug and status='menunggu_pembayaran';
  if tid is not null then return tid; end if;                 -- lanjutkan transaksi yang masih berjalan
  loop                                                         -- kode unik 1..499, total tidak kembar dengan yang menunggu
    uc := 1 + floor(random()*499)::int; tot := pr.price_idr + uc; tries := tries + 1;
    exit when not exists(select 1 from public.tpl_transactions where status='menunggu_pembayaran' and total_idr=tot) or tries > 30;
  end loop;
  insert into public.tpl_transactions(user_id,slug,product_name,price_idr,unique_code,total_idr,method,buyer_name,buyer_email,domain)
  values(uid,p_slug,pr.name,pr.price_idr,uc,tot,p_method,nm,em,d) returning id into tid;
  return tid;
end $$;
revoke all on function public.tpl_trx_create(text,text,text,text,text) from public, anon;
grant execute on function public.tpl_trx_create(text,text,text,text,text) to authenticated;

-- ========== PEMBELI: kirim bukti bayar (bucket tpl-proofs yang sudah ada) ==========
create or replace function public.tpl_trx_submit_proof(p_trx uuid, p_path text) returns void
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  if p_path is null or p_path !~ ('^'||auth.uid()::text||'/[A-Za-z0-9_.-]+$') then raise exception 'bad_request'; end if;
  update public.tpl_transactions set proof_path=p_path, proof_at=now(), updated_at=now()
   where id=p_trx and user_id=auth.uid() and status='menunggu_pembayaran';
  if not found then raise exception 'order_not_found'; end if;
end $$;
revoke all on function public.tpl_trx_submit_proof(uuid,text) from public, anon;
grant execute on function public.tpl_trx_submit_proof(uuid,text) to authenticated;

-- ========== ADMIN (PEMILIK): ubah status ==========
-- menunggu_pembayaran -> sudah_bayar | ditolak ; sudah_bayar -> selesai | ditolak (lisensi dicabut)
-- sudah_bayar = buat kode lisensi + daftarkan domain ke whitelist (tpl_license_domains) + kembalikan versi terbaru.
create or replace function public.tpl_trx_admin_set_status(p_trx uuid, p_status text, p_note text default '') returns jsonb
language plpgsql security definer set search_path=public as $$
declare t public.tpl_transactions; k text; lid uuid; ver text; note text := nullif(btrim(coalesce(p_note,'')),'');
begin
  if not coalesce(is_admin(),false) then raise exception 'forbidden' using errcode='42501'; end if;
  if p_status not in ('sudah_bayar','selesai','ditolak') then raise exception 'bad_request'; end if;
  select * into t from public.tpl_transactions where id=p_trx for update;
  if not found then raise exception 'order_not_found'; end if;
  if t.status = p_status then raise exception 'status_same'; end if;
  if not ((t.status='menunggu_pembayaran' and p_status in ('sudah_bayar','ditolak'))
       or (t.status='sudah_bayar' and p_status in ('selesai','ditolak'))) then raise exception 'status_invalid'; end if;

  if p_status = 'sudah_bayar' then
    select id, license_key into lid, k from public.tpl_licenses where trx_id = t.id;
    if lid is null then
      k := 'GWM-'||upper(regexp_replace(substr(replace(gen_random_uuid()::text,'-',''),1,16),'(.{4})(?=.)','\1-','g'));
      insert into public.tpl_licenses(user_id,slug,license_key,trx_id) values(t.user_id,t.slug,k,t.id) returning id into lid;
    else
      update public.tpl_licenses set status='active' where id=lid;
    end if;
    -- whitelist: domain terkunci ke domain yang diisi pembeli (tpl_check_license membaca tabel ini)
    insert into public.tpl_license_domains(license_id,domain) values(lid,t.domain)
      on conflict (license_id) do update set domain = excluded.domain;
    update public.tpl_transactions set status='sudah_bayar', paid_at=coalesce(paid_at,now()), license_id=lid,
      handled_by=auth.uid(), admin_note=coalesce(note,admin_note), updated_at=now() where id=t.id;
  elsif p_status = 'selesai' then
    update public.tpl_transactions set status='selesai', finished_at=now(), handled_by=auth.uid(),
      admin_note=coalesce(note,admin_note), updated_at=now() where id=t.id;
  else -- ditolak
    if t.license_id is not null then
      update public.tpl_licenses set status='revoked' where id=t.license_id;
      delete from public.tpl_license_domains where license_id=t.license_id;
    end if;
    update public.tpl_transactions set status='ditolak', handled_by=auth.uid(),
      admin_note=coalesce(note,admin_note), updated_at=now() where id=t.id;
  end if;

  select license_key into k from public.tpl_licenses where id=(select license_id from public.tpl_transactions where id=t.id);
  select version into ver from public.tpl_versions where slug=t.slug and is_latest limit 1;
  return jsonb_build_object('status',p_status,'license_key',k,'domain',t.domain,'latest_version',ver);
end $$;
revoke all on function public.tpl_trx_admin_set_status(uuid,text,text) from public, anon;
grant execute on function public.tpl_trx_admin_set_status(uuid,text,text) to authenticated;

-- ========== PEMBELI: lihat transaksi + lisensi + versi terbaru (untuk link unduhan ?v=) ==========
-- Unduhan sendiri tetap lewat tpl_get_download(slug, versi) yang sudah ada: lisensi aktif milik user => boleh.
create or replace function public.tpl_trx_mine() returns table(
  id uuid, trx_no text, slug text, product_name text, total_idr integer, method text, domain text, status text,
  proof_path text, admin_note text, created_at timestamptz, paid_at timestamptz, license_key text, latest_version text)
language sql stable security definer set search_path=public as $$
  select t.id,t.trx_no,t.slug,t.product_name,t.total_idr,t.method,t.domain,t.status,t.proof_path,t.admin_note,t.created_at,t.paid_at,
    case when t.status in ('sudah_bayar','selesai') then l.license_key end,
    case when t.status in ('sudah_bayar','selesai') then (select v.version from public.tpl_versions v where v.slug=t.slug and v.is_latest limit 1) end
  from public.tpl_transactions t left join public.tpl_licenses l on l.id=t.license_id
  where t.user_id = auth.uid() order by t.created_at desc $$;
revoke all on function public.tpl_trx_mine() from public, anon;
grant execute on function public.tpl_trx_mine() to authenticated;
