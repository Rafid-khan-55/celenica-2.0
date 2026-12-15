-- Notice board. Run once, in the Supabase SQL editor, after 11-event-name.sql. Safe to run again.
-- Anyone can read the newest notices (they come with the rest of the public information).
-- Only the admin can add or remove one. An "important" notice also shows as a yellow banner on every page.
-- (13-notice-details.sql then gives each notice a heading and details. If you run this file again later, run 13 again after it.)

create table if not exists app.notices (
  id int generated always as identity primary key,
  body text not null check (length(body) between 1 and 300),
  important boolean not null default false,
  made_at timestamptz not null default now()
);
alter table app.notices enable row level security;
revoke all on app.notices from public, anon, authenticated;

drop trigger if exists log on app.notices;
create trigger log after insert or update or delete on app.notices for each row execute function app.log_change();

-- Same as before (7-universities.sql), plus the newest 30 notices.
create or replace function public.public_info() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'settings', (select to_jsonb(s) - 'only_row' from app.settings s),
    'universities', (select coalesce(jsonb_agg(name order by name), '[]') from app.universities where approved),
    'contests', (select coalesce(jsonb_agg(to_jsonb(c) order by c.sort, c.name), '[]') from app.contests c),
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'text', n.body, 'important', n.important,
                  'made_at', n.made_at) order by n.id desc), '[]')
                from (select * from app.notices order by id desc limit 30) n))
$$;

create or replace function public.admin_add_notice(body text, important boolean) returns int
language plpgsql security definer set search_path = '' as $$
declare v text := app.plain(body); n int;
begin
  perform app.require_role('admin');
  if length(v) not between 1 and 300 then perform app.fail('Type the notice, up to 300 characters.', 'notice'); end if;
  insert into app.notices (body, important) values (v, coalesce(important, false)) returning id into n;
  return n;
end $$;

create or replace function public.admin_remove_notice(notice int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform app.require_role('admin');
  delete from app.notices where id = notice;
  if not found then perform app.fail('That notice is already gone.'); end if;
end $$;

---------------------------------------------------------------- who may call what

do $$
declare f text;
begin
  foreach f in array array[
    'public.admin_add_notice(text, boolean)',
    'public.admin_remove_notice(int)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- The full backup (10-backup.sql) must include the new table.
create or replace function public.admin_backup() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare data jsonb;
begin
  perform app.require_role('admin');
  select jsonb_build_object(
    'format', 'celenica-backup', 'schema', 12, 'made_at', now(),
    'tables', jsonb_build_object(
      'settings',     (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.settings x),
      'universities', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.universities x),
      'contests',     (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.contests x),
      'profiles',     (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.profiles x),
      'entries',      (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from app.entries x),
      'members',      (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.members x),
      'ambassadors',  (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.ambassadors x),
      'submissions',  (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.submissions x),
      'staff',        (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.staff x),
      'notices',      (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from app.notices x),
      'audit_log',    (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from app.audit_log x)))
  into data;
  insert into app.backups (who) values (app.email());
  return data;
end $$;
