-- GWM Template v4: sistem penjualan (produk berbayar, pesanan, lisensi, kupon, bukti bayar).
-- Aman dijalankan ulang. Hanya MENAMBAH objek baru dan memperbarui tpl_download (template gratis tetap berjalan sama).
-- Butuh: is_admin() (sudah ada di proyek utama) dan schema_template.sql.

-- ========== PRODUK ==========
create table if not exists public.tpl_products(
  slug text primary key check (slug ~ '^[a-z0-9-]+$'),
  name text not null,
  tagline text not null default '',
  price_idr integer not null default 0 check (price_idr between 0 and 100000000),
  compare_price_idr integer check (compare_price_idr is null or compare_price_idr >= price_idr),
  bucket text not null default 'templates' check (bucket in ('templates','templates-paid')),
  is_active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  -- produk berbayar WAJIB menyimpan berkas di bucket yang dijaga lisensi
  constraint tpl_paid_bucket check (price_idr = 0 or bucket = 'templates-paid'));

insert into public.tpl_products(slug,name,tagline,price_idr)
values('gwm-majalah','GWM Magazine','Template Blogger bergaya majalah untuk blog berita dan opini.',0)
on conflict (slug) do nothing;

-- ========== PENGATURAN PEMBAYARAN ==========
create table if not exists public.tpl_pay_settings(key text primary key, value text not null default '');
insert into public.tpl_pay_settings(key,value) values
 ('bank_name',''),('account_no',''),('account_name',''),('qris_path',''),('whatsapp',''),
 ('instructions','Transfer sesuai total (termasuk kode unik) lalu unggah bukti bayar. Pesanan dikonfirmasi maksimal 1x24 jam.')
on conflict (key) do nothing;

-- ========== KUPON ==========
create table if not exists public.tpl_coupons(
  code text primary key check (code ~ '^[A-Z0-9_-]{3,24}$'),
  percent_off integer check (percent_off between 1 and 100),
  amount_off integer check (amount_off >= 0),
  slug text references public.tpl_products(slug),
  max_uses integer check (max_uses is null or max_uses > 0),
  used integer not null default 0,
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (percent_off is not null or amount_off is not null));

-- ========== PESANAN ==========
create sequence if not exists public.tpl_order_seq;
create table if not exists public.tpl_orders(
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique default ('GWM-'||to_char(now() at time zone 'Asia/Jakarta','YYMMDD')||'-'||lpad(nextval('public.tpl_order_seq')::text,4,'0')),
  user_id uuid references auth.users(id) on delete set null,
  slug text not null references public.tpl_products(slug),
  product_name text not null,
  price_idr integer not null,
  discount_idr integer not null default 0,
  unique_code integer not null default 0,
  total_idr integer not null,
  coupon_code text,
  method text not null check (method in ('bank_transfer','qris')),
  status text not null default 'pending' check (status in ('pending','paid','cancelled','expired','refunded')),
  buyer_name text not null,
  buyer_email text,
  blog_url text,
  proof_path text,
  proof_at timestamptz,
  admin_note text,
  paid_at timestamptz,
  confirmed_by uuid,
  gateway_ref text,                       -- cadangan untuk Midtrans/Xendit di tahap berikutnya
  expires_at timestamptz not null default now() + interval '24 hours',
  created_at timestamptz not null default now());
create unique index if not exists tpl_orders_one_pending on public.tpl_orders(user_id,slug) where status='pending';
create index if not exists tpl_orders_user on public.tpl_orders(user_id, created_at desc);
create index if not exists tpl_orders_status on public.tpl_orders(status, created_at desc);

-- ========== LISENSI ==========
create table if not exists public.tpl_licenses(
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  slug text not null references public.tpl_products(slug),
  order_id uuid unique references public.tpl_orders(id),
  license_key text not null unique,
  status text not null default 'active' check (status in ('active','revoked')),
  created_at timestamptz not null default now());
create index if not exists tpl_lic_user on public.tpl_licenses(user_id, slug) where status='active';

-- ========== RLS ==========
alter table public.tpl_products enable row level security;
alter table public.tpl_pay_settings enable row level security;
alter table public.tpl_coupons enable row level security;
alter table public.tpl_orders enable row level security;
alter table public.tpl_licenses enable row level security;

drop policy if exists tpl_p_read on public.tpl_products;
create policy tpl_p_read on public.tpl_products for select to anon, authenticated using (is_active or is_admin());
drop policy if exists tpl_p_w on public.tpl_products;
create policy tpl_p_w on public.tpl_products for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists tpl_ps_read on public.tpl_pay_settings;
create policy tpl_ps_read on public.tpl_pay_settings for select to authenticated using (true);
drop policy if exists tpl_ps_w on public.tpl_pay_settings;
create policy tpl_ps_w on public.tpl_pay_settings for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists tpl_c_w on public.tpl_coupons;
create policy tpl_c_w on public.tpl_coupons for all to authenticated using (is_admin()) with check (is_admin());

drop policy if exists tpl_o_read on public.tpl_orders;
create policy tpl_o_read on public.tpl_orders for select to authenticated using (user_id = auth.uid() or is_admin());
drop policy if exists tpl_l_read on public.tpl_licenses;
create policy tpl_l_read on public.tpl_licenses for select to authenticated using (user_id = auth.uid() or is_admin());

-- Pesanan dan lisensi hanya berubah lewat fungsi di bawah (bukan tulis langsung dari browser).
revoke insert, update, delete on public.tpl_orders, public.tpl_licenses from anon, authenticated;
revoke all on public.tpl_orders, public.tpl_licenses, public.tpl_coupons, public.tpl_pay_settings from anon;
grant select on public.tpl_products to anon, authenticated;
grant insert, update, delete on public.tpl_products, public.tpl_coupons, public.tpl_pay_settings to authenticated;
grant select on public.tpl_coupons, public.tpl_pay_settings, public.tpl_orders, public.tpl_licenses to authenticated;

-- ========== FUNGSI ==========
create or replace function public.tpl_has_access(p_slug text) returns boolean
language sql stable security definer set search_path=public as $$
  select auth.uid() is not null and (
    is_admin() or exists(select 1 from public.tpl_licenses where user_id=auth.uid() and slug=p_slug and status='active')) $$;
revoke all on function public.tpl_has_access(text) from public, anon;
grant execute on function public.tpl_has_access(text) to authenticated;

create or replace function public.tpl_coupon_calc(p_code text, p_slug text, p_price integer) returns integer
language plpgsql stable security definer set search_path=public as $$
declare c public.tpl_coupons; d integer;
begin
  select * into c from public.tpl_coupons where code = upper(trim(p_code)) and is_active;
  if not found then raise exception 'coupon_invalid'; end if;
  if c.expires_at is not null and c.expires_at < now() then raise exception 'coupon_expired'; end if;
  if c.slug is not null and c.slug <> p_slug then raise exception 'coupon_invalid'; end if;
  if c.max_uses is not null and c.used >= c.max_uses then raise exception 'coupon_used_up'; end if;
  d := coalesce(c.amount_off,0) + case when c.percent_off is not null then floor(p_price * c.percent_off / 100.0)::int else 0 end;
  return greatest(least(d, p_price - 1000), 0);   -- sisa bayar minimal Rp 1.000
end $$;
revoke all on function public.tpl_coupon_calc(text,text,integer) from public, anon, authenticated;

create or replace function public.tpl_validate_coupon(p_code text, p_slug text) returns integer
language plpgsql stable security definer set search_path=public as $$
declare pr integer;
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  select price_idr into pr from public.tpl_products where slug=p_slug and is_active and price_idr>0;
  if pr is null then raise exception 'not_for_sale'; end if;
  return public.tpl_coupon_calc(p_code, p_slug, pr);
end $$;
revoke all on function public.tpl_validate_coupon(text,text) from public, anon;
grant execute on function public.tpl_validate_coupon(text,text) to authenticated;

-- Pesanan pending tanpa bukti bayar yang lewat batas waktu → expired (kupon dikembalikan)
create or replace function public.tpl_sweep_orders() returns void
language plpgsql security definer set search_path=public as $$
begin
  with x as (update public.tpl_orders set status='expired'
             where status='pending' and proof_path is null and expires_at < now() returning coupon_code)
  update public.tpl_coupons c set used = greatest(c.used - n.cnt,0)
    from (select coupon_code, count(*)::int cnt from x where coupon_code is not null group by 1) n where c.code = n.coupon_code;
end $$;
revoke all on function public.tpl_sweep_orders() from public, anon, authenticated;

create or replace function public.tpl_create_order(p_slug text, p_method text, p_name text, p_blog text default '', p_coupon text default '')
returns uuid language plpgsql security definer set search_path=public as $$
declare uid uuid := auth.uid(); pr public.tpl_products; disc integer := 0; ccode text := nullif(upper(trim(coalesce(p_coupon,''))),'');
        uc integer; tot integer; oid uuid; mail text; tries integer := 0;
begin
  if uid is null then raise exception 'login_required'; end if;
  if p_method not in ('bank_transfer','qris') then raise exception 'bad_request'; end if;
  p_name := btrim(coalesce(p_name,'')); p_blog := btrim(coalesce(p_blog,''));
  if char_length(p_name) < 2 or char_length(p_name) > 80 or char_length(p_blog) > 200 then raise exception 'bad_request'; end if;
  perform public.tpl_sweep_orders();
  select * into pr from public.tpl_products where slug=p_slug and is_active and price_idr>0;
  if not found then raise exception 'not_for_sale'; end if;
  if exists(select 1 from public.tpl_licenses where user_id=uid and slug=p_slug and status='active') then raise exception 'already_owned'; end if;
  select id into oid from public.tpl_orders where user_id=uid and slug=p_slug and status='pending';
  if oid is not null then return oid; end if;                -- lanjutkan pesanan yang masih berjalan
  if ccode is not null then disc := public.tpl_coupon_calc(ccode, p_slug, pr.price_idr); end if;
  loop                                                        -- kode unik 1..499, total tidak boleh kembar dengan pesanan pending lain
    uc := 1 + floor(random()*499)::int; tot := pr.price_idr - disc + uc; tries := tries + 1;
    exit when not exists(select 1 from public.tpl_orders where status='pending' and total_idr=tot) or tries > 30;
  end loop;
  select email into mail from auth.users where id=uid;
  insert into public.tpl_orders(user_id,slug,product_name,price_idr,discount_idr,unique_code,total_idr,coupon_code,method,buyer_name,buyer_email,blog_url)
  values(uid,p_slug,pr.name,pr.price_idr,disc,uc,tot,ccode,p_method,p_name,mail,nullif(p_blog,'')) returning id into oid;
  if ccode is not null then update public.tpl_coupons set used = used + 1 where code = ccode; end if;
  return oid;
end $$;
revoke all on function public.tpl_create_order(text,text,text,text,text) from public, anon;
grant execute on function public.tpl_create_order(text,text,text,text,text) to authenticated;

create or replace function public.tpl_submit_proof(p_order uuid, p_path text) returns void
language plpgsql security definer set search_path=public as $$
declare n integer;
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  if p_path is null or p_path !~ ('^'||auth.uid()::text||'/[A-Za-z0-9_.-]+$') then raise exception 'bad_request'; end if;
  update public.tpl_orders set proof_path=p_path, proof_at=now(), expires_at=greatest(expires_at, now()+interval '3 days')
   where id=p_order and user_id=auth.uid() and status in ('pending','expired');
  get diagnostics n = row_count;
  if n = 0 then raise exception 'order_not_found'; end if;
  update public.tpl_orders set status='pending' where id=p_order and status='expired';
end $$;
revoke all on function public.tpl_submit_proof(uuid,text) from public, anon;
grant execute on function public.tpl_submit_proof(uuid,text) to authenticated;

create or replace function public.tpl_cancel_order(p_order uuid) returns void
language plpgsql security definer set search_path=public as $$
declare o public.tpl_orders;
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  update public.tpl_orders set status='cancelled' where id=p_order and user_id=auth.uid() and status='pending' returning * into o;
  if not found then raise exception 'order_not_found'; end if;
  if o.coupon_code is not null then update public.tpl_coupons set used=greatest(used-1,0) where code=o.coupon_code; end if;
end $$;
revoke all on function public.tpl_cancel_order(uuid) from public, anon;
grant execute on function public.tpl_cancel_order(uuid) to authenticated;

-- Inti "lunas": dipakai konfirmasi admin sekarang, dan webhook payment gateway (service_role) nanti.
create or replace function public.tpl_mark_paid(p_order uuid, p_by uuid) returns text
language plpgsql security definer set search_path=public as $$
declare o public.tpl_orders; k text;
begin
  select * into o from public.tpl_orders where id=p_order for update;
  if not found then raise exception 'order_not_found'; end if;
  if o.status = 'refunded' then raise exception 'order_refunded'; end if;
  if o.status <> 'paid' then
    update public.tpl_orders set status='paid', paid_at=now(), confirmed_by=p_by where id=p_order;
    if o.status in ('cancelled','expired') and o.coupon_code is not null then
      update public.tpl_coupons set used=used+1 where code=o.coupon_code; end if;
  end if;
  select license_key into k from public.tpl_licenses where order_id=p_order;
  if k is null then
    k := upper(regexp_replace(substr(replace(gen_random_uuid()::text,'-',''),1,16),'(.{4})(?=.)','\1-','g'));
    insert into public.tpl_licenses(user_id,slug,order_id,license_key) values(o.user_id,o.slug,o.id,'GWM-'||k);
    k := 'GWM-'||k;
  else
    update public.tpl_licenses set status='active' where order_id=p_order;
  end if;
  return k;
end $$;
revoke all on function public.tpl_mark_paid(uuid,uuid) from public, anon, authenticated;

create or replace function public.tpl_admin_confirm(p_order uuid) returns text
language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return public.tpl_mark_paid(p_order, auth.uid());
end $$;
revoke all on function public.tpl_admin_confirm(uuid) from public, anon;
grant execute on function public.tpl_admin_confirm(uuid) to authenticated;

create or replace function public.tpl_admin_reject(p_order uuid, p_note text default '') returns void
language plpgsql security definer set search_path=public as $$
declare o public.tpl_orders;
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  update public.tpl_orders set status='cancelled', admin_note=nullif(btrim(coalesce(p_note,'')),'')
   where id=p_order and status in ('pending','expired') returning * into o;
  if not found then raise exception 'order_not_found'; end if;
  if o.coupon_code is not null then update public.tpl_coupons set used=greatest(used-1,0) where code=o.coupon_code; end if;
end $$;
revoke all on function public.tpl_admin_reject(uuid,text) from public, anon;
grant execute on function public.tpl_admin_reject(uuid,text) to authenticated;

create or replace function public.tpl_admin_refund(p_order uuid, p_note text default '') returns void
language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  update public.tpl_orders set status='refunded', admin_note=nullif(btrim(coalesce(p_note,'')),'') where id=p_order and status='paid';
  if not found then raise exception 'order_not_found'; end if;
  update public.tpl_licenses set status='revoked' where order_id=p_order;
end $$;
revoke all on function public.tpl_admin_refund(uuid,text) from public, anon;
grant execute on function public.tpl_admin_refund(uuid,text) to authenticated;

create or replace function public.tpl_admin_sweep() returns void
language plpgsql security definer set search_path=public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  perform public.tpl_sweep_orders();
end $$;
revoke all on function public.tpl_admin_sweep() from public, anon;
grant execute on function public.tpl_admin_sweep() to authenticated;

-- ========== UNDUHAN (gratis tetap seperti semula; berbayar wajib punya lisensi aktif) ==========
create or replace function public.tpl_download(p_slug text, p_version text) returns text
language plpgsql security definer set search_path=public as $$
declare pth text; pr integer;
begin
  if auth.uid() is null then raise exception 'login_required'; end if;
  if p_slug !~ '^[a-z0-9-]+$' or p_version !~ '^[0-9A-Za-z.-]+$' then raise exception 'bad_request'; end if;
  select price_idr into pr from public.tpl_products where slug=p_slug;
  if coalesce(pr,0) > 0 and not public.tpl_has_access(p_slug) then raise exception 'purchase_required'; end if;
  select file_path into pth from public.tpl_versions where slug=p_slug and version=p_version;
  if pth is null then pth := p_slug||'/v'||p_version||'.xml'; end if;
  if not exists(select 1 from storage.objects where bucket_id=case when coalesce(pr,0)>0 then 'templates-paid' else 'templates' end and name=pth) then raise exception 'file_not_found'; end if;
  insert into public.tpl_downloads(user_id,slug,version) values(auth.uid(),p_slug,p_version);
  return pth;
end $$;
revoke all on function public.tpl_download(text,text) from public, anon;
grant execute on function public.tpl_download(text,text) to authenticated;

-- Versi baru yang dipakai browser: mengembalikan bucket + path agar produk berbayar memakai bucket terjaga.
create or replace function public.tpl_get_download(p_slug text, p_version text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare pth text; bk text;
begin
  pth := public.tpl_download(p_slug, p_version);
  select case when coalesce(price_idr,0)>0 then 'templates-paid' else 'templates' end into bk from public.tpl_products where slug=p_slug;
  return jsonb_build_object('bucket', coalesce(bk,'templates'), 'path', pth);
end $$;
revoke all on function public.tpl_get_download(text,text) from public, anon;
grant execute on function public.tpl_get_download(text,text) to authenticated;

-- ========== STORAGE ==========
insert into storage.buckets(id,name,public,file_size_limit) values('templates-paid','templates-paid',false,20971520)
  on conflict (id) do update set public=false;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('tpl-proofs','tpl-proofs',false,3145728,array['image/jpeg','image/png','image/webp','application/pdf'])
  on conflict (id) do update set public=false, file_size_limit=3145728, allowed_mime_types=array['image/jpeg','image/png','image/webp','application/pdf'];

-- berkas template berbayar: hanya pemilik lisensi aktif (folder pertama = slug) atau admin
drop policy if exists tplp_read on storage.objects;
create policy tplp_read on storage.objects for select to authenticated
  using (bucket_id='templates-paid' and (is_admin() or public.tpl_has_access((storage.foldername(name))[1])));
drop policy if exists tplp_ins on storage.objects;
create policy tplp_ins on storage.objects for insert to authenticated with check (bucket_id='templates-paid' and is_admin());
drop policy if exists tplp_upd on storage.objects;
create policy tplp_upd on storage.objects for update to authenticated using (bucket_id='templates-paid' and is_admin());
drop policy if exists tplp_del on storage.objects;
create policy tplp_del on storage.objects for delete to authenticated using (bucket_id='templates-paid' and is_admin());

-- bukti bayar: pembeli unggah ke folder miliknya sendiri; dibaca pemilik + admin
drop policy if exists tplx_ins on storage.objects;
create policy tplx_ins on storage.objects for insert to authenticated
  with check (bucket_id='tpl-proofs' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists tplx_read on storage.objects;
create policy tplx_read on storage.objects for select to authenticated
  using (bucket_id='tpl-proofs' and ((storage.foldername(name))[1] = auth.uid()::text or is_admin()));
drop policy if exists tplx_del on storage.objects;
create policy tplx_del on storage.objects for delete to authenticated using (bucket_id='tpl-proofs' and is_admin());

-- Ringkasan: select * from tpl_orders where status='pending' and proof_path is not null;  (menunggu konfirmasi)
