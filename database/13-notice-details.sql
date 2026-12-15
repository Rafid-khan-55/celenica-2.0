-- Notices get a heading and details. Run once, in the Supabase SQL editor, after 12-notices.sql. Safe to run again.
-- The heading (up to 80 characters) shows on the home page and in the yellow banner. The details (up to 600 characters,
-- several lines, links allowed) show on the Notices page. A notice written before this file keeps working:
-- its line becomes the heading (cut to 80 characters), and a longer one is also kept in full as the details.
-- If you ever run 12-notices.sql again, run this file again after it.

alter table app.notices add column if not exists heading text;
alter table app.notices drop constraint if exists notices_body_check;   -- the old rule wanted 1 to 300 characters

update app.notices set
  heading = case when length(body) <= 80 then body else left(body, 77) || '...' end,
  body    = case when length(body) <= 80 then '' else body end
where heading is null;

alter table app.notices alter column heading set not null;
alter table app.notices alter column body set default '';
alter table app.notices drop constraint if exists notices_heading_length;
alter table app.notices drop constraint if exists notices_body_length;
alter table app.notices add constraint notices_heading_length check (length(heading) between 1 and 80);
alter table app.notices add constraint notices_body_length check (length(body) <= 600);

-- Same as 12-notices.sql, with the heading and details. "text" is the heading again, so the older page still reads it.
create or replace function public.public_info() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'settings', (select to_jsonb(s) - 'only_row' from app.settings s),
    'universities', (select coalesce(jsonb_agg(name order by name), '[]') from app.universities where approved),
    'contests', (select coalesce(jsonb_agg(to_jsonb(c) order by c.sort, c.name), '[]') from app.contests c),
    'notices', (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'text', n.heading, 'heading', n.heading, 'body', n.body,
                  'important', n.important, 'made_at', n.made_at) order by n.id desc), '[]')
                from (select * from app.notices order by id desc limit 30) n))
$$;

drop function if exists public.admin_add_notice(text, boolean);
create or replace function public.admin_add_notice(heading text, body text, important boolean) returns int
language plpgsql security definer set search_path = '' as $$
declare
  h text := app.plain(heading);
  -- details keep their line breaks; spaces at line ends and runs of blank lines are tidied
  d text := btrim(regexp_replace(regexp_replace(replace(coalesce(body, ''), E'\r', ''), E'[ \t]+\n', E'\n', 'g'), E'\n{3,}', E'\n\n', 'g'));
  n int;
begin
  perform app.require_role('admin');
  if length(h) not between 1 and 80 then perform app.fail('Write a heading, up to 80 characters.', 'heading'); end if;
  if length(d) > 600 then perform app.fail('Details can be up to 600 characters.', 'body'); end if;
  insert into app.notices (heading, body, important) values (h, d, coalesce(important, false)) returning id into n;
  return n;
end $$;

---------------------------------------------------------------- who may call what

do $$
declare f text;
begin
  foreach f in array array[
    'public.admin_add_notice(text, text, boolean)'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- The full backup (10-backup.sql) already holds every notice column. Only the version number changes.
create or replace function public.admin_backup() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare data jsonb;
begin
  perform app.require_role('admin');
  select jsonb_build_object(
    'format', 'celenica-backup', 'schema', 13, 'made_at', now(),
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
