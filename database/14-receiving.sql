-- Event day receiving. Run once, in the Supabase SQL editor, after 13-notice-details.sql. Safe to run again.
-- Everyone with a confirmed contest gets one kit. A volunteer finds them (QR or search), checks the student
-- ID card, hands over the kit and T-shirt and marks it given. A second try shows when and where.

---------------------------------------------------------------- settings and the list of kits given

alter table app.settings add column if not exists stations int not null default 10 check (stations between 1 and 50);
alter table app.settings add column if not exists station_plan jsonb not null default '[]';   -- [{university, from, station}]
alter table app.settings add column if not exists kit_qr boolean not null default false;      -- show the QR on passes
alter table app.settings add column if not exists sizes_locked boolean not null default false;
alter table app.settings add column if not exists stations_closed_at timestamptz;             -- empty means open

create table if not exists app.kits (
  profile int primary key references app.profiles(number) on delete cascade,  -- one person, one kit
  station int not null check (station >= 0),          -- 0 is the help desk
  given_by text not null,
  given_at timestamptz not null,                      -- when the volunteer tapped (may reach us later)
  saved_at timestamptz not null default now()
);
alter table app.kits enable row level security;
revoke all on app.kits from public, anon, authenticated;

drop trigger if exists log on app.kits;
create trigger log after insert or update or delete on app.kits for each row execute function app.log_change();

---------------------------------------------------------------- roles

alter table app.staff drop constraint if exists staff_role_check;
alter table app.staff add constraint staff_role_check check (role in ('admin', 'payments', 'volunteer', 'helpdesk'));

-- What each role may do here. To give a role a new power, change this one list (in a new SQL file).
create or replace function app.permissions(role text) returns text[] language sql immutable as $$
  select case role
    when 'admin'     then array['receive', 'helpdesk', 'receiving_admin']
    when 'helpdesk'  then array['receive', 'helpdesk']
    when 'volunteer' then array['receive']
    else '{}'::text[] end $$;

-- Returns the caller's role, or refuses.
create or replace function app.require_permission(what text) returns text language plpgsql stable set search_path = '' as $$
declare r text;
begin
  select s.role into r from app.staff s where s.email = app.email();
  if r is null or not what = any(app.permissions(r)) then
    raise exception 'You do not have access to this.' using errcode = '42501';
  end if;
  return r;
end $$;

create or replace function public.add_staff(email text, role text) returns void
language plpgsql security definer set search_path = '' as $$
declare v text := lower(app.plain(email));
begin
  perform app.require_role('admin');
  if v !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then perform app.fail('Enter a valid email address.', 'email'); end if;
  if role is null or role not in ('admin', 'payments', 'volunteer', 'helpdesk') then perform app.fail('Choose a role.', 'role'); end if;
  if v = app.email() and role <> 'admin' then perform app.fail('You cannot remove your own admin access.'); end if;
  insert into app.staff as s (email, role) values (v, add_staff.role)
  on conflict on constraint staff_pkey do update set role = excluded.role;
end $$;

---------------------------------------------------------------- T-shirt size lock

-- Once locked, only the organiser can change a size.
create or replace function app.check_size_lock() returns trigger language plpgsql security definer set search_path = '' as $$
declare e text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if new.tshirt <> old.tshirt and e <> '' and (select sizes_locked from app.settings)
     and not exists (select 1 from app.staff where email = e and role = 'admin')
  then perform app.fail('T-shirt sizes are locked because the shirts are being ordered.', 'tshirt'); end if;
  return new;
end $$;

drop trigger if exists size_lock on app.profiles;
create trigger size_lock before update on app.profiles for each row execute function app.check_size_lock();

---------------------------------------------------------------- helpers

-- 'yes' = may collect (a confirmed contest), 'pending' = joined but no payment confirmed, 'no' = no contest.
create or replace function app.paid(n int) returns text language sql stable set search_path = '' as $$
  select case when bool_or(e.pay_status = 'verified') then 'yes' when count(*) > 0 then 'pending' else 'no' end
  from app.members m join app.entries e on e.id = m.entry_id
  where m.profile = n and m.status = 'accepted' $$;

-- The station this person is sent to, or null (any station). js/rules/receiving.js does the same for the demo.
create or replace function app.station_of(n int) returns int language sql stable set search_path = '' as $$
  select (x ->> 'station')::int
  from app.profiles p, app.settings s, jsonb_array_elements(s.station_plan) x
  where p.number = n and x ->> 'university' = p.university and coalesce((x ->> 'from')::int, 0) <= n
  order by coalesce((x ->> 'from')::int, 0) desc limit 1 $$;

create or replace function app.number_of(code text) returns int language sql stable set search_path = '' as $$
  select p.number from app.profiles p where app.code(p.number) = upper(replace(app.plain(code), ' ', '')) $$;

-- All a volunteer may see about one person: no phone, email or student ID.
create or replace function app.kit_person(n int) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', app.code(p.number), 'name', p.name, 'university', p.university, 'tshirt', p.tshirt,
    'paid', app.paid(p.number), 'assigned', app.station_of(p.number), 'station', k.station, 'at', k.given_at,
    'mine', coalesce(k.given_by = app.email(), false))
  from app.profiles p left join app.kits k on k.profile = p.number
  where p.number = n $$;

create or replace function app.receiving() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('stations', s.stations, 'plan', s.station_plan, 'qr', s.kit_qr,
    'sizes_locked', s.sizes_locked, 'closed_at', s.stations_closed_at)
  from app.settings s $$;

---------------------------------------------------------------- website: participants

create or replace function public.my_kit() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare n int; s app.settings; k app.kits;
begin
  select p.number into n from app.profiles p where p.email = app.email();
  if n is null then return null; end if;
  select * into s from app.settings;
  select * into k from app.kits where profile = n;
  return jsonb_build_object('qr', s.kit_qr, 'paid', app.paid(n), 'assigned', app.station_of(n),
    'station', k.station, 'at', k.given_at, 'closed', s.stations_closed_at is not null, 'sizes_locked', s.sizes_locked);
end $$;

---------------------------------------------------------------- website: volunteers, help desk and organiser

-- Everyone, so a phone can carry on when the signal is weak.
create or replace function public.kit_list() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r text := app.require_permission('receive');
begin
  return jsonb_build_object('role', r, 'settings', app.receiving(),
    'people', (select coalesce(jsonb_agg(app.kit_person(p.number) order by p.name), '[]') from app.profiles p));
end $$;

-- One person, fresh, after a scan.
create or replace function public.kit_check(code text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform app.require_permission('receive');
  return jsonb_build_object('settings', app.receiving(), 'person', app.kit_person(app.number_of(code)));
end $$;

-- result: 'given', 'again' (someone already gave it) or 'refused' (why: unknown, unpaid, closed).
create or replace function public.give_kit(code text, at_station int, tapped_at timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r text := app.require_permission('receive');
  n int := app.number_of(code);
  s app.settings; k app.kits;
  v_at timestamptz := greatest(least(coalesce(tapped_at, now()), now()), now() - interval '2 days');
begin
  select * into s from app.settings;
  if at_station is null or at_station < 0 or at_station > s.stations
    then perform app.fail('Choose your station.', 'station'); end if;
  if at_station = 0 and not 'helpdesk' = any(app.permissions(r))
    then perform app.fail('Only the help desk can give kits there.', 'station'); end if;
  if n is null then return jsonb_build_object('result', 'refused', 'why', 'unknown', 'person', null); end if;

  select * into k from app.kits where profile = n;
  if k.profile is null then
    -- a mark tapped before the stations closed still counts, even if it arrives later
    if at_station <> 0 and v_at >= s.stations_closed_at
      then return jsonb_build_object('result', 'refused', 'why', 'closed', 'person', app.kit_person(n)); end if;
    if app.paid(n) <> 'yes'
      then return jsonb_build_object('result', 'refused', 'why', 'unpaid', 'person', app.kit_person(n)); end if;
    insert into app.kits (profile, station, given_by, given_at) values (n, at_station, app.email(), v_at)
    on conflict (profile) do nothing;
    select * into k from app.kits where profile = n;
  end if;
  -- the same phone sending its mark twice is not a second collection
  return jsonb_build_object('result', case when k.given_by = app.email() and k.station = at_station then 'given' else 'again' end,
    'person', app.kit_person(n));
end $$;

-- A volunteer can take back their own mark for 2 minutes. After that, only the organiser.
create or replace function public.undo_kit(code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r text := app.require_permission('receive'); n int := app.number_of(code); k app.kits;
begin
  if n is null then perform app.fail('This ID does not exist.'); end if;
  select * into k from app.kits where profile = n for update;
  if k.profile is not null then
    if r <> 'admin' and (k.given_by <> app.email() or k.saved_at < now() - interval '2 minutes')
      then perform app.fail('Only the organiser can undo this now.'); end if;
    delete from app.kits where profile = n;
  end if;
  return jsonb_build_object('person', app.kit_person(n));
end $$;

-- changes may hold any of: stations, plan, qr, sizes_locked, closed
create or replace function public.admin_set_receiving(changes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_stations int; v_plan jsonb;
begin
  perform app.require_permission('receiving_admin');
  select coalesce((changes ->> 'stations')::int, s.stations), coalesce(changes -> 'plan', s.station_plan)
    into v_stations, v_plan from app.settings s;
  if v_stations not between 1 and 50 then perform app.fail('Stations can be 1 to 50.', 'stations'); end if;
  if jsonb_typeof(v_plan) <> 'array' then perform app.fail('The station split is not valid.', 'plan'); end if;
  -- fewer stations: forget the parts of the split that pointed past the last one
  select coalesce(jsonb_agg(jsonb_build_object('university', x ->> 'university', 'from', coalesce((x ->> 'from')::int, 0),
           'station', (x ->> 'station')::int)), '[]')
    into v_plan from jsonb_array_elements(v_plan) x
    where x ->> 'university' is not null and (x ->> 'station')::int between 1 and v_stations;
  update app.settings set stations = v_stations, station_plan = v_plan,
    kit_qr = coalesce((changes ->> 'qr')::boolean, kit_qr),
    sizes_locked = coalesce((changes ->> 'sizes_locked')::boolean, sizes_locked),
    stations_closed_at = case when changes ->> 'closed' is null then stations_closed_at
                              when (changes ->> 'closed')::boolean then coalesce(stations_closed_at, now()) end
  where only_row;
end $$;

---------------------------------------------------------------- backup, now with the kits

create or replace function public.admin_backup() returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare data jsonb;
begin
  perform app.require_role('admin');
  select jsonb_build_object(
    'format', 'celenica-backup', 'schema', 14, 'made_at', now(),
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
      'kits',         (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from app.kits x),
      'audit_log',    (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]') from app.audit_log x)))
  into data;
  insert into app.backups (who) values (app.email());
  return data;
end $$;

---------------------------------------------------------------- permissions

revoke all on all functions in schema app from public, anon, authenticated;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('my_kit', 'kit_list', 'kit_check', 'give_kit', 'undo_kit', 'admin_set_receiving')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
