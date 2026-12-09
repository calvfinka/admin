-- Panel Admin > AI > Pelatihan: impor chat (TXT / salin-tempel) ke training_logs yang SUDAH ADA. Tidak ada tabel baru.
-- Jalankan di Supabase > SQL Editor. Aman diulang. Syarat: learning.sql (scrub_pii, training_logs) dan is_owner() sudah ada.
--
-- Keamanan:
--   * Browser memanggil fungsi ini dengan login admin (JWT). Tidak ada Worker dan tidak ada Service Key.
--   * Hanya Pemilik (is_owner(), ditegakkan di database). Tabel training_logs tetap tertutup (RLS aktif, tanpa policy).
--   * Semua baris masuk dengan approved = false dan rating = 1: muncul di Tinjau jawaban > Menunggu 👍, dan BARU dipakai Dea setelah kamu Setujui.
--   * Data pribadi disamarkan lagi di sini (email, telepon, angka panjang, tautan), walau browser sudah membersihkan.
--   * Baris dobel (teks sama persis, pemilik sama) dilewati. Maks 200 baris per panggilan.
-- Catatan: baris yang belum disetujui dihapus otomatis oleh purge_training_logs setelah 90 hari (privasi_v5.sql).

create or replace function public.scrub_tautan(t text) returns text
language sql immutable set search_path = public as $$
  select regexp_replace(t, '(https?://|www\.)[^]\s<>")]+', '[tautan]', 'gi')
$$;

create or replace function public.admin_ai_import(p_mode text, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  r jsonb; q text; a text;
  masuk int := 0; dobel int := 0; lewat int := 0;
begin
  if uid is null or not is_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  if p_mode is null or p_mode not in ('ngobrol', 'gunung', 'konser', 'trip') then raise exception 'mode tidak valid'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'data harus berupa daftar'; end if;
  if jsonb_array_length(p_rows) > 200 then raise exception 'maksimal 200 baris per panggilan'; end if;

  for r in select value from jsonb_array_elements(p_rows) loop
    q := btrim(scrub_tautan(scrub_pii(coalesce(r->>'p', ''))));
    a := btrim(scrub_tautan(scrub_pii(coalesce(r->>'a', ''))));
    if char_length(q) not between 1 and 4000 or char_length(a) not between 1 and 4000 then lewat := lewat + 1; continue; end if;
    if exists (select 1 from public.training_logs t where t.user_id = uid and t.prompt = q and t.response = a) then
      dobel := dobel + 1; continue;
    end if;
    insert into public.training_logs (user_id, message_id, mode, prompt, response, rating, reason, approved)
    values (uid, gen_random_uuid(), p_mode, q, a, 1, null, false);
    masuk := masuk + 1;
  end loop;

  if to_regprocedure('public._rbac_log(text,uuid,jsonb)') is not null then
    perform public._rbac_log('ai.import', null, jsonb_build_object('mode', p_mode, 'masuk', masuk, 'dobel', dobel, 'lewat', lewat));
  end if;
  return jsonb_build_object('masuk', masuk, 'dobel', dobel, 'lewat', lewat);
end $$;
revoke all on function public.admin_ai_import(text, jsonb) from public, anon;
grant execute on function public.admin_ai_import(text, jsonb) to authenticated;
revoke all on function public.scrub_tautan(text) from public, anon;
grant execute on function public.scrub_tautan(text) to authenticated;
