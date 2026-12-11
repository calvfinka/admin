-- Kelola undangan admin: hapus undangan yang gagal/dibatalkan + pencarian akun otomatis (saran saat mengetik).
-- Aditif, aman dijalankan berulang. Jalankan setelah admin_invite.sql. Semua khusus Pemilik (is_owner()).

-- Hapus undangan yang sudah tidak aktif (dibatalkan, ditolak, kedaluwarsa). Undangan tertunda dan yang sudah diterima TIDAK bisa dihapus.
create or replace function admin_invite_delete(p_ids uuid[]) returns int language plpgsql security definer set search_path=public as $$
declare n int;
begin
  if not is_owner() then raise exception 'Hanya pemilik yang boleh mengelola admin.' using errcode='42501'; end if;
  if coalesce(array_length(p_ids,1),0)=0 then return 0; end if;
  if array_length(p_ids,1)>100 then raise exception 'Maksimal 100 undangan sekali hapus.'; end if;
  delete from admin_invites where id=any(p_ids)
    and (status in ('revoked','declined') or (status='pending' and expires_at<=now()));
  get diagnostics n=row_count;
  if n>0 then perform _rbac_log('invite_delete',null,jsonb_build_object('count',n)); end if;
  return n;
end $$;

-- Cari akun terdaftar berdasarkan email atau nama (min. 2 huruf, maks. 8 hasil). Tidak menampilkan Pemilik dan admin yang sudah ada.
create or replace function admin_user_search(p_q text) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare q text:=lower(trim(coalesce(p_q,''))); pat text;
begin
  if not is_owner() then raise exception 'Hanya pemilik yang boleh mengelola admin.' using errcode='42501'; end if;
  if length(q)<2 or length(q)>100 then return '[]'::jsonb; end if;
  pat:='%'||replace(replace(replace(q,'\','\\'),'%','\%'),'_','\_')||'%';
  return coalesce((select jsonb_agg(x) from (
    select jsonb_build_object('id',u.id,'email',u.email,'nickname',p.nickname,'avatar',p.avatar_url,
      'invited',exists(select 1 from admin_invites i where i.email=lower(u.email) and i.status='pending' and i.expires_at>now())) x
    from auth.users u left join profiles p on p.id=u.id
    where (lower(u.email) like pat or lower(coalesce(p.nickname,'')) like pat)
      and coalesce(p.role,'user')<>'admin'
      and not exists(select 1 from admin_staff s where s.user_id=u.id)
    order by (lower(u.email) like q||'%' or lower(coalesce(p.nickname,'')) like q||'%') desc, u.last_sign_in_at desc nulls last
    limit 8) t),'[]'::jsonb);
end $$;

revoke all on function admin_invite_delete, admin_user_search from public, anon;
grant execute on function admin_invite_delete, admin_user_search to authenticated;
