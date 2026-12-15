-- Pemantauan pengguna, log terpadu, dan pencarian chat resmi. Jalankan di Supabase SQL Editor (proyek infobarengan)
-- SETELAH schema_rbac.sql, official_account.sql, dan admin_perluas.sql. Aman dijalankan ulang. SUDAH dijalankan di proyek infobarengan.
-- Gerbang: public._can(izin) = Pemilik ATAU staf dengan izin itu (lihat admin_perluas.sql).
--   admin_activity_summary / admin_user_activity : users.view   (IP lengkap butuh users.full)
--   admin_logs                                   : logs.view    (laporan chat butuh chat.moderate)
--   admin_official_find                          : official.chat

drop function if exists public.admin_official_send(uuid[], text);
drop function if exists public.admin_verified_users(text, int);

drop function if exists public.admin_official_find(text);
create or replace function public.admin_official_find(p_q text) returns table(id uuid, nickname text, avatar_url text, verified boolean)
language plpgsql stable security definer set search_path=public as $$
#variable_conflict use_column
declare q text:=trim(coalesce(p_q,''));
begin
  if not public._can('official.chat') then raise exception 'Tidak punya izin memakai akun resmi.' using errcode='42501'; end if;
  if length(q)<2 or length(q)>60 then return; end if;
  return query select p.id,p.nickname,p.avatar_url,coalesce(p.verified,false) from profiles p
    where p.nickname ilike '%'||replace(replace(q,'%','\%'),'_','\_')||'%' and p.id<>coalesce(official_uid(),'00000000-0000-0000-0000-000000000000'::uuid)
    order by coalesce(p.verified,false) desc, (p.nickname ilike q||'%') desc, p.created_at desc limit 12;
end $$;
revoke all on function public.admin_official_find(text) from public, anon;
grant execute on function public.admin_official_find(text) to authenticated;

create or replace function public.admin_logs(p_source text default 'all', p_q text default null, p_limit int default 100, p_before timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare f boolean := public._can('users.full'); src text := coalesce(nullif(trim(p_source),''),'all'); lim int := least(greatest(coalesce(p_limit,100),1),300);
        q text := nullif(trim(coalesce(p_q,'')),''); pat text; bf timestamptz := coalesce(p_before, now() + interval '1 day'); res jsonb; cm boolean := public._can('chat.moderate');
begin
  if not public._can('logs.view') then raise exception 'Tidak punya izin melihat log.' using errcode='42501'; end if;
  if src not in ('all','login','audit','words','email','push','dea','chat_reports') then raise exception 'Sumber log tidak dikenal.'; end if;
  pat := case when q is null then null else '%'||replace(replace(replace(q,'\','\\'),'%','\%'),'_','\_')||'%' end;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.at desc), '[]'::jsonb) into res from (
    select * from (
      select l.created_at as at, 'login'::text as source, coalesce(nullif(l.ip_city,''),'Masuk') as title,
             concat_ws(' · ', case when f then host(l.ip) else regexp_replace(host(l.ip), '[0-9a-f]+$', '*') end, l.device, case when l.flagged then 'DITANDAI' end) as detail,
             l.user_id, (select nickname from profiles where id = l.user_id) as who
      from login_logs l where src in ('all','login') and l.created_at < bf
      union all
      select a.at, 'audit', a.action, coalesce(a.detail::text,''), a.actor, (select nickname from profiles where id = a.actor)
      from admin_audit a where src in ('all','audit') and a.at < bf
      union all
      select w.created_at, 'words', coalesce(w.context,'')||' · '||coalesce(w.category,''), coalesce(w.matched_words,'')||' — '||coalesce(left(w.excerpt,200),''), w.user_id, (select nickname from profiles where id = w.user_id)
      from word_violations w where src in ('all','words') and w.created_at < bf
      union all
      select e.at, 'email', coalesce(e.kind,'email')||' · '||coalesce(e.status,''), coalesce(e.subject,'')||' → '||case when f then e.to_email else left(split_part(e.to_email,'@',1),2)||'***@'||split_part(e.to_email,'@',2) end||coalesce(' · '||e.error,''), e.sent_by, (select nickname from profiles where id = e.sent_by)
      from email_log e where src in ('all','email') and e.at < bf
      union all
      select g.created_at, 'push', 'Kirim push', 'jatuh tempo '||coalesce(g.due,0)||' · terkirim '||coalesce(g.sent,0)||' · mati '||coalesce(g.dead,0)||' · gagal '||coalesce(g.failed,0)||coalesce(' · via '||g.mark_via,''), null::uuid, null::text
      from push_log g where src in ('all','push') and g.created_at < bf
      union all
      select d.created_at, 'dea', coalesce(d.aksi,'dea')||' · '||coalesce(d.status,''), coalesce(d.ringkas,''), d.user_id, (select nickname from profiles where id = d.user_id)
      from dea_log d where src in ('all','dea') and d.created_at < bf
      union all
      select r.created_at, 'chat_reports', 'Laporan chat · '||coalesce(r.reason,''), coalesce(left(r.body,200),'['||coalesce(r.kind,'')||']'), r.reporter, (select nickname from profiles where id = r.reporter)
      from chat_reports r where src in ('all','chat_reports') and r.created_at < bf and cm
    ) s
    where pat is null or s.title ilike pat or s.detail ilike pat or coalesce(s.who,'') ilike pat
    order by s.at desc limit lim) r;
  return res;
end $$;

create or replace function public.admin_user_activity(p_user uuid default null, p_limit int default 80, p_before timestamptz default null, p_kind text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare f boolean := public._can('users.full'); lim int := least(greatest(coalesce(p_limit,80),1),200); bf timestamptz := coalesce(p_before, now() + interval '1 day'); res jsonb;
begin
  if not public._can('users.view') then raise exception 'Tidak punya izin melihat pengguna.' using errcode='42501'; end if;
  if p_user is not null then perform _rbac_log('user.activity', p_user, '{}'::jsonb); end if;
  select coalesce(jsonb_agg(to_jsonb(r) order by r.at desc), '[]'::jsonb) into res from (
    select * from (
      select l.created_at as at, 'login'::text as kind, l.user_id, 'Masuk akun'::text as title,
             concat_ws(' · ', nullif(l.ip_city,''), case when f then host(l.ip) else regexp_replace(host(l.ip), '[0-9a-f]+$', '*') end, left(l.device,70), case when l.flagged then 'DITANDAI' end) as detail
      from login_logs l where (p_user is null or l.user_id=p_user) and l.created_at < bf
      union all
      select x.created_at, 'post', x.author_id, 'Kiriman forum', left(coalesce(x.title,''),120) from forum_posts x where (p_user is null or x.author_id=p_user) and x.created_at < bf
      union all
      select x.created_at, 'reply', x.author_id, 'Balasan forum', left(coalesce(x.body,''),160) from forum_replies x where (p_user is null or x.author_id=p_user) and x.created_at < bf
      union all
      select x.created_at, 'invite', x.host_id, 'Membuat ajakan', left(coalesce(x.title,''),120) from invitations x where (p_user is null or x.host_id=p_user) and x.created_at < bf
      union all
      select x.created_at, 'join', x.user_id, 'Minta ikut ajakan · '||coalesce(x.status,''), coalesce((select i.title from invitations i where i.id=x.invitation_id),'') from invitation_members x where (p_user is null or x.user_id=p_user) and x.created_at < bf
      union all
      select x.created_at, 'interest', x.user_id, 'Tertarik pada event', coalesce((select e.title from events e where e.id=x.event_id),'') from event_interests x where (p_user is null or x.user_id=p_user) and x.created_at < bf
      union all
      select x.created_at, 'saved', x.user_id, 'Menyimpan event', coalesce((select e.title from events e where e.id=x.event_id),'') from event_saved x where (p_user is null or x.user_id=p_user) and x.created_at < bf
      union all
      select x.created_at, 'words', x.user_id, 'Kata terlarang · '||coalesce(x.context,''), left(coalesce(x.matched_words,''),120) from word_violations x where (p_user is null or x.user_id=p_user) and x.created_at < bf
      union all
      select x.started_at, 'dea', x.user_id, 'Memakai Dea · '||coalesce(x.mode,''), concat_ws(' · ', x.city, x.device) from ai_chat_sessions x where x.user_id is not null and (p_user is null or x.user_id=p_user) and x.started_at < bf
      union all
      select x.created_at, 'signup', x.id, 'Mendaftar', coalesce(x.nickname,'') from profiles x where (p_user is null or x.id=p_user) and x.created_at < bf
    ) s
    where p_kind is null or s.kind = p_kind
    order by s.at desc limit lim) r;
  select coalesce(jsonb_agg(e || jsonb_build_object('who', (select nickname from profiles where id = (e->>'user_id')::uuid)) order by e->>'at' desc), '[]'::jsonb) into res from jsonb_array_elements(res) e;
  return res;
end $$;

create or replace function public.admin_activity_summary() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public._can('users.view') then raise exception 'Tidak punya izin melihat pengguna.' using errcode='42501'; end if;
  return jsonb_build_object(
    'online_now', (select count(*) from chat_presence where last_seen > now() - interval '5 minutes'),
    'users_total', (select count(*) from profiles),
    'verified_total', (select count(*) from profiles where coalesce(verified,false)),
    'd1', jsonb_build_object(
      'signups', (select count(*) from profiles where created_at > now() - interval '1 day'),
      'active', (select count(distinct user_id) from login_logs where created_at > now() - interval '1 day'),
      'logins', (select count(*) from login_logs where created_at > now() - interval '1 day'),
      'posts', (select count(*) from forum_posts where created_at > now() - interval '1 day'),
      'replies', (select count(*) from forum_replies where created_at > now() - interval '1 day'),
      'invites', (select count(*) from invitations where created_at > now() - interval '1 day'),
      'violations', (select count(*) from word_violations where created_at > now() - interval '1 day'),
      'flagged_logins', (select count(*) from login_logs where flagged and created_at > now() - interval '1 day')),
    'd7', jsonb_build_object(
      'signups', (select count(*) from profiles where created_at > now() - interval '7 days'),
      'active', (select count(distinct user_id) from login_logs where created_at > now() - interval '7 days'),
      'logins', (select count(*) from login_logs where created_at > now() - interval '7 days'),
      'posts', (select count(*) from forum_posts where created_at > now() - interval '7 days'),
      'replies', (select count(*) from forum_replies where created_at > now() - interval '7 days'),
      'invites', (select count(*) from invitations where created_at > now() - interval '7 days'),
      'violations', (select count(*) from word_violations where created_at > now() - interval '7 days'),
      'flagged_logins', (select count(*) from login_logs where flagged and created_at > now() - interval '7 days')));
end $$;

revoke all on function public.admin_logs(text,text,int,timestamptz), public.admin_user_activity(uuid,int,timestamptz,text), public.admin_activity_summary() from public, anon;
grant execute on function public.admin_logs(text,text,int,timestamptz), public.admin_user_activity(uuid,int,timestamptz,text), public.admin_activity_summary() to authenticated;
