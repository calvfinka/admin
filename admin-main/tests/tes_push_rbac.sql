-- ============================================================================
-- TES IZIN PUSH (jalankan di Supabase > SQL Editor SETELAH schema_rbac.sql TERBARU, push_pengukuran.sql, admin_push.sql, admin_push_stats.sql).
-- Semua data uji DIBATALKAN (rollback). Hasil: baris "LULUS ..." di tab Messages; jika gagal muncul error "GAGAL: ...".
-- Menguji identitas: akun biasa, Pemilik, staf Editor (tanpa izin push), staf Pengelola Notifikasi, staf kustom push.view.
-- ============================================================================
begin;
do $$
declare
  o uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); e uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); v uuid:=gen_random_uuid();
  n int; ok boolean; j jsonb;
  procedure_dummy int;
begin
  insert into auth.users(id,email,aud,role) values
    (o,'t-own-'||o||'@test.local','authenticated','authenticated'),(r,'t-rand-'||r||'@test.local','authenticated','authenticated'),
    (e,'t-edit-'||e||'@test.local','authenticated','authenticated'),(p,'t-push-'||p||'@test.local','authenticated','authenticated'),
    (v,'t-view-'||v||'@test.local','authenticated','authenticated');
  insert into profiles(id,nickname) values (o,'T-Own'),(r,'T-Rand'),(e,'T-Edit'),(p,'T-Push'),(v,'T-View') on conflict (id) do nothing;
  update profiles set role='admin' where id=o;

  perform set_config('request.jwt.claim.sub',o::text,true); perform set_config('request.jwt.claims',json_build_object('sub',o,'role','authenticated')::text,true); execute 'set local role authenticated';
  perform admin_staff_set(e,'editor'); perform admin_staff_set(p,'notifikasi'); perform admin_staff_set(v,'custom',array['push.view']);
  execute 'reset role';

  -- ===== Akun biasa: semua ditolak =====
  perform set_config('request.jwt.claim.sub',r::text,true); perform set_config('request.jwt.claims',json_build_object('sub',r,'role','authenticated')::text,true); execute 'set local role authenticated';
  ok:=false; begin perform admin_push_overview(); exception when others then ok:=true; end; if not ok then raise exception 'GAGAL: akun biasa bisa admin_push_overview'; end if;
  ok:=false; begin perform admin_push_stats(7); exception when others then ok:=true; end; if not ok then raise exception 'GAGAL: akun biasa bisa admin_push_stats'; end if;
  ok:=false; begin perform admin_push_delete_subs(array[1]::bigint[]); exception when others then ok:=true; end; if not ok then raise exception 'GAGAL: akun biasa bisa hapus langganan'; end if;
  ok:=false; begin perform admin_push_delete_tests(array['test-x']); exception when others then ok:=true; end; if not ok then raise exception 'GAGAL: akun biasa bisa hapus event uji'; end if;
  ok:=false; begin perform admin_push_lock(); exception when others then ok:=true; end; if not ok then raise exception 'GAGAL: akun biasa bisa kunci langganan'; end if;
  execute 'reset role';
  raise notice 'LULUS akun biasa ditolak di semua fungsi push';

  -- ===== Staf Editor (tanpa izin push): ditolak =====
  perform set_config('request.jwt.claim.sub',e::text,true); perform set_config('request.jwt.claims',json_build_object('sub',e,'role','authenticated')::text,true); execute 'set local role authenticated';
  ok:=false; begin perform admin_push_overview(); exception when others then ok:=true; end; if not ok then raise exception 'GAGAL: Editor bisa lihat push'; end if;
  ok:=false; begin perform admin_push_lock(); exception when others then ok:=true; end; if not ok then raise exception 'GAGAL: Editor bisa kunci langganan'; end if;
  execute 'reset role';
  raise notice 'LULUS staf Editor tanpa izin push ditolak';

  -- ===== Staf kustom push.view: lihat boleh, ubah ditolak =====
  perform set_config('request.jwt.claim.sub',v::text,true); perform set_config('request.jwt.claims',json_build_object('sub',v,'role','authenticated')::text,true); execute 'set local role authenticated';
  j:=admin_push_overview(); if j->>'total' is null then raise exception 'GAGAL: push.view tidak bisa lihat ringkasan'; end if;
  j:=admin_push_stats(7); if jsonb_array_length(j->'days')<>7 then raise exception 'GAGAL: statistik 7 hari tidak lengkap'; end if;
  ok:=false; begin perform admin_push_delete_subs(array[1]::bigint[]); exception when others then ok:=true; end; if not ok then raise exception 'GAGAL: push.view bisa hapus langganan'; end if;
  ok:=false; begin perform admin_push_lock(); exception when others then ok:=true; end; if not ok then raise exception 'GAGAL: push.view bisa kunci langganan'; end if;
  execute 'reset role';
  raise notice 'LULUS push.view: hanya baca';

  -- ===== Pengelola Notifikasi & Pemilik: semua boleh =====
  foreach procedure_dummy in array array[1,2] loop
    perform set_config('request.jwt.claim.sub',(case procedure_dummy when 1 then p else o end)::text,true);
    perform set_config('request.jwt.claims',json_build_object('sub',(case procedure_dummy when 1 then p else o end),'role','authenticated')::text,true); execute 'set local role authenticated';
    perform admin_push_overview(); perform admin_push_stats(14); n:=admin_push_delete_subs(array[-1]::bigint[]); n:=admin_push_delete_tests(array['test-tidak-ada']); n:=admin_push_lock();
    execute 'reset role';
  end loop;
  raise notice 'LULUS Pengelola Notifikasi dan Pemilik boleh semua';

  -- ===== admin_push_can (dipakai Edge Function) =====
  if not admin_push_can(o,'push.test') or not admin_push_can(p,'push.test') or admin_push_can(v,'push.test') or admin_push_can(e,'push.test') or admin_push_can(r,'push.test') or admin_push_can(null,'push.test') then
    raise exception 'GAGAL: admin_push_can salah'; end if;
  raise notice 'LULUS admin_push_can: Pemilik dan Pengelola Notifikasi ya; view-saja, Editor, akun biasa, null tidak';

  -- ===== Nonaktif memutus akses =====
  update admin_staff set active=false where user_id=p;
  if admin_push_can(p,'push.test') then raise exception 'GAGAL: staf nonaktif masih bisa tes'; end if;
  perform set_config('request.jwt.claim.sub',p::text,true); perform set_config('request.jwt.claims',json_build_object('sub',p,'role','authenticated')::text,true); execute 'set local role authenticated';
  ok:=false; begin perform admin_push_overview(); exception when others then ok:=true; end; if not ok then raise exception 'GAGAL: staf nonaktif masih bisa lihat push'; end if;
  execute 'reset role';
  raise notice 'LULUS nonaktif memutus akses push seketika';
  raise notice '=== SEMUA TES PUSH LULUS ===';
end $$;
rollback;
