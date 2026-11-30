-- Email laporan untuk draf artis yang tayang otomatis (dan masalahnya). Jalankan SETELAH email_notif.sql. Aman diulang.
-- Memakai jalur yang sama: email_notif_kirim (Vault notif_url/notif_secret), tujuan dan batas 20 email/jam dari tabel email_notif.
-- Mengikuti saklar "Usulan dan laporan artis" di kartu Notifikasi Email. Dipanggil dari draf-artis.html oleh Pemilik.
create or replace function email_notif_artis_otomatis(p_judul text, p_isi text) returns void
language plpgsql security definer set search_path = public as $$
declare aktif boolean;
begin
  if not email_notif_owner() then raise exception 'Hanya pemilik.' using errcode = '42501'; end if;
  select artis into aktif from email_notif where id = 1;
  if not coalesce(aktif, false) then return; end if;
  begin
    perform email_notif_kirim('[GoWithDME] ' || left(coalesce(p_judul, ''), 120),
      left(coalesce(p_isi, ''), 1500) || E'\n\nCek di https://admin.gowithdme.com/');
  exception when others then
    raise warning 'email_notif_artis_otomatis: %', sqlerrm;  -- gagal kirim email tidak boleh mengganggu penerbitan
  end;
end $$;
revoke all on function email_notif_artis_otomatis(text, text) from public, anon;
grant execute on function email_notif_artis_otomatis(text, text) to authenticated;
