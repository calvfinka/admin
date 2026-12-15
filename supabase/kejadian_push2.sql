-- Tambahan push ke aplikasi admin Pemilik: pendaftar baru, login baru (tandai yang mencurigakan), perubahan data artis,
-- foto artis dari pengunjung, dan pesan baru di Obrolan Admin. Aman dijalankan ulang. Butuh kejadian_push.sql dan Edge Function push-kejadian terbaru.
-- Akun Pemilik tidak dikabari tentang aktivitasnya sendiri. Hanya kolom aman yang dikirim (tanpa email, IP, koordinat).

create or replace function public.kejadian_kirim2()
returns trigger language plpgsql security definer set search_path = public, net as $$
declare s text; rec jsonb; n jsonb := to_jsonb(new); uid uuid; nm text; rl text; art text;
begin
  select secret into s from push_kejadian_cfg where id = 1;
  if s is null then return null; end if;
  if tg_table_name = 'profiles' then
    if coalesce(new.role, '') = 'admin' then return null; end if;
    rec := jsonb_build_object('id', new.id, 'nickname', new.nickname);
  elsif tg_table_name = 'login_logs' then
    select nickname, role into nm, rl from profiles where id = new.user_id;
    if rl = 'admin' then return null; end if;
    rec := jsonb_build_object('id', new.id, 'nama', nm, 'kota', new.ip_city, 'flagged', coalesce(new.flagged, false),
      'perangkat', case when new.device ~* 'iphone|ipad|ios' then 'iPhone/iPad' when new.device ~* 'android' then 'Android'
                        when new.device ~* 'windows' then 'Windows' when new.device ~* 'mac' then 'Mac' when new.device ~* 'linux' then 'Linux' else null end);
  elsif tg_table_name = 'artist_history' then
    select name into art from artists where id = new.artist_id;
    rec := jsonb_build_object('id', new.id, 'artist_id', new.artist_id, 'artis', art, 'field', new.field, 'edited_by_nama', new.edited_by_nama);
  elsif tg_table_name = 'artist_photo_queue' then
    select name into art from artists where id = new.artist_id;
    rec := jsonb_build_object('id', new.id, 'artis', art, 'status', new.status);
  elsif tg_table_name = 'admin_chat_messages' then
    select nickname, role into nm, rl from profiles where id = new.user_id;
    if rl = 'admin' then return null; end if;        -- penerima hanya Pemilik; pesan Pemilik sendiri tidak dikabari
    rec := jsonb_build_object('id', new.id, 'nama', nm, 'isi', left(new.body, 140));
  else
    return null;
  end if;
  perform net.http_post(
    url := 'https://jhqkylnqvhrljpaknjcg.supabase.co/functions/v1/push-kejadian',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-kejadian-secret', s),
    body := jsonb_build_object('type', 'INSERT', 'table', tg_table_name, 'record', rec),
    timeout_milliseconds := 5000);
  return null;
exception when others then
  return null;
end $$;
revoke all on function public.kejadian_kirim2() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['profiles', 'login_logs', 'artist_history', 'artist_photo_queue', 'admin_chat_messages'] loop
    execute format('drop trigger if exists kejadian_push_t on public.%I', t);
    execute format('create trigger kejadian_push_t after insert on public.%I for each row execute function public.kejadian_kirim2()', t);
  end loop;
end $$;
