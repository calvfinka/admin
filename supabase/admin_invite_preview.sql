-- Pratinjau undangan admin untuk halaman "Terima undangan" (dibuka dari tautan email, sebelum login), ala undangan kontributor GitHub.
-- Aditif dan aman dijalankan berulang. Hanya membaca. Dijalankan setelah admin_invite.sql.
-- Yang dibuka: peran, daftar izin, nama pengundang, masa berlaku. EMAIL penerima TIDAK dikembalikan.
-- Tautan memuat UUID acak sebagai penanda; menerima undangan tetap hanya bisa oleh akun dengan email terverifikasi yang sama (admin_invite_accept).
create or replace function admin_invite_preview(p_id uuid) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare i admin_invites; r admin_roles;
begin
  select * into i from admin_invites where id=p_id;
  if not found then return jsonb_build_object('status','notfound'); end if;
  select * into r from admin_roles where key=i.role_key;
  if i.status<>'pending' or i.expires_at<=now() then
    return jsonb_build_object('status',case when i.status='pending' then 'expired' else i.status end);
  end if;
  return jsonb_build_object('status','pending','label',r.label,'role',i.role_key,
    'perms',to_jsonb(case when i.role_key='custom' then i.custom_perms else rbac_expand(r.perms) end),
    'access_expires_at',i.access_expires_at,'expires_at',i.expires_at,
    'invited_by',(select nickname from profiles where id=i.invited_by));
end $$;
revoke all on function admin_invite_preview(uuid) from public;
grant execute on function admin_invite_preview(uuid) to anon, authenticated;
