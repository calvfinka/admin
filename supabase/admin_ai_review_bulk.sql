-- Panel Admin > AI > Tinjau jawaban: aksi massal (Setujui / Tolak terpilih). Hanya Pemilik (_ai_owner_only). Aman diulang.
-- approve: approved=true, rejected=false (patuh training_logs_not_both_chk). delete: sama seperti tombol Tolak satuan.
create or replace function public.admin_ai_review_bulk(p_ids uuid[], p_action text)
returns integer language plpgsql security definer set search_path to 'public' as $function$
declare n int := 0;
begin
  perform public._ai_owner_only();
  if p_ids is null or coalesce(array_length(p_ids, 1), 0) = 0 then return 0; end if;
  if array_length(p_ids, 1) > 200 then raise exception 'maksimal 200 baris per permintaan'; end if;
  if p_action = 'approve' then
    update public.training_logs set approved = true, rejected = false, reviewed_at = now()
      where id = any(p_ids) and rating = 1;
  elsif p_action = 'delete' then
    delete from public.training_logs where id = any(p_ids) and exported_at is null;
  else
    raise exception 'aksi tidak valid';
  end if;
  get diagnostics n = row_count;
  if to_regprocedure('public._rbac_log(text,uuid,jsonb)') is not null then
    perform public._rbac_log('ai.review.bulk.' || p_action, null, jsonb_build_object('count', n));
  end if;
  return n;
end $function$;
revoke all on function public.admin_ai_review_bulk(uuid[], text) from public, anon;
grant execute on function public.admin_ai_review_bulk(uuid[], text) to authenticated;
