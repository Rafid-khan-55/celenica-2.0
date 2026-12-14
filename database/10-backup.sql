-- Full backup for the admin. Run once, in the Supabase SQL editor, after 9-clubs.sql. Safe to run again.
-- Free Supabase keeps no backups of its own. The organiser page downloads everything in one file, and
-- tools/restore.html turns that file back into SQL for a new, empty project (see notes/Backup.md).
--
-- A new table in "app" must be added to admin_backup() below AND to tools/restore.js.
-- The database test fails if one is missing.

create table if not exists app.backups (      -- only remembers when backups were taken
  id int generated always as identity primary key,
  made_at timestamptz not null default now(),
  who text not null
);
alter table app.backups enable row level security;
revoke all on app.backups from public, anon, authenticated;

-- Everything in one value. It is a single select on purpose: all tables are read at the same moment,
-- so a registration arriving during the backup cannot leave a half-saved entry.
create or replace function public.admin_backup() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare data jsonb;
begin
  perform app.require_role('admin');
  select jsonb_build_object(
    'format', 'celenica-backup', 'schema', 10, 'made_at', now(),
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
      'audit_log',    (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from app.audit_log x)))
  into data;
  insert into app.backups (who) values (app.email());
  return data;
end $$;

create or replace function public.admin_last_backup() returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_role('admin');
  return (select max(made_at) from app.backups);
end $$;

revoke all on function public.admin_backup(), public.admin_last_backup() from public, anon, authenticated;
grant execute on function public.admin_backup(), public.admin_last_backup() to authenticated;
